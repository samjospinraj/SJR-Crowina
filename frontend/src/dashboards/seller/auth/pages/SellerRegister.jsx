import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import "bootstrap-icons/font/bootstrap-icons.css";

import { useSeller } from "../../../../contexts/seller/SellerContext";

import {
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signOut,
} from "firebase/auth";

import { firebaseAuth } from "../../../../config/firebase";

import "../../../../styles/seller/auth/SellerRegister.css";

/* =========================================================
   SJR CROWNIA
   SELLER REGISTER

   VERIFICATION FLOW
   ---------------------------------------------------------
   EMAIL:
      Register
        ↓
      validate
        ↓
      POST /api/seller/send-otp
        ↓
      Email OTP
        ↓
      /seller/register/verify-otp

   TELEGRAM:
      Register
        ↓
      POST /api/seller/send-otp
        ↓
      Secure Telegram link
        ↓
      User presses START
        ↓
      Telegram linked
        ↓
      OTP sent
        ↓
      /seller/register/verify-otp

   SMS:
      Register
        ↓
      POST /api/seller/send-otp
        ↓
      Pending registration
        ↓
      Firebase Phone Auth
        ↓
      Firebase SMS OTP
        ↓
      Firebase ID token
        ↓
      POST /api/seller/verify-firebase-phone
        ↓
      Firebase phone verified
        ↓
      /seller/register/verify-otp

   SECURITY
   ---------------------------------------------------------
   - Password is NEVER stored in sessionStorage.
   - Firebase OTP is NEVER sent to backend.
   - Backend receives registrationId + Firebase ID token.
   - Telegram chat ID is NOT accepted from frontend.
   ========================================================= */


/* =========================================================
   STORAGE KEYS
========================================================= */

export const SELLER_PENDING_REGISTRATION_KEY =
  "sjr_crownia_seller_pending_registration";

export const SELLER_SMS_REGISTRATION_KEY =
  "sjr_crownia_seller_sms_registration";


/* =========================================================
   ROUTES
========================================================= */

const ROUTES = {
  dashboard: "/seller/dashboard",
  otp: "/seller/register/verify-otp",
  login: "/seller/login",
  terms: "/seller/terms",
  privacy: "/privacy",
  home: "/",
};


/* =========================================================
   API
========================================================= */

const API_BASE_URL = import.meta.env.VITE_API_URL || "";


/* =========================================================
   LIMITS
========================================================= */

const LIMITS = {
  firstName: 50,
  lastName: 50,
  storeName: 100,
  email: 150,
  phone: 10,
  password: 64,
  confirmPassword: 64,
  otp: 6,
};


/* =========================================================
   MINIMUM LIMITS
========================================================= */

const MIN_LIMITS = {
  firstName: 2,
  lastName: 2,
  storeName: 3,
  password: 8,
};


/* =========================================================
   SUPPORTED VERIFICATION METHODS
========================================================= */

const VERIFICATION_METHODS = [
  "email",
  "sms",
  "telegram",
];


/* =========================================================
   REGEX
========================================================= */

const REGEX = {
  firstName: /^[A-Za-z][A-Za-z\s'-]*$/,
  lastName: /^[A-Za-z][A-Za-z\s'-]*$/,
  storeName: /^[A-Za-z0-9][A-Za-z0-9\s&.'-]*$/,
  email: /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/,
  indianPhone: /^[6-9][0-9]{9}$/,
};


/* =========================================================
   SMALL HELPERS
========================================================= */

const normalizeVerificationMethod = (value) =>
  String(value || "").trim().toLowerCase();


const getFirstError = (errors) => {
  const first = Object.values(errors).find(Boolean);
  return first || "";
};


/* =========================================================
   SPINNER
========================================================= */

const Spinner = ({ className = "" }) => (
  <span
    aria-hidden="true"
    className={`inline-block h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white ${className}`}
  />
);


/* =========================================================
   INPUT WRAPPER
========================================================= */

const inputWrapperClasses = (state) => {
  const base =
    "flex min-h-[48px] items-center gap-2.5 rounded-xl border bg-white px-3.5 py-3 transition-all duration-200 focus-within:ring-2 focus-within:ring-offset-0";

  if (state === "is-invalid") {
    return `${base} border-rose-300 bg-rose-50/30 focus-within:border-rose-400 focus-within:ring-rose-100`;
  }

  if (state === "is-valid") {
    return `${base} border-emerald-300 bg-emerald-50/20 focus-within:border-emerald-400 focus-within:ring-emerald-100`;
  }

  return `${base} border-stone-200 focus-within:border-seller-gold-400 focus-within:ring-seller-gold-100`;
};


/* =========================================================
   OTP INPUT
========================================================= */

const OtpInput = ({
  id,
  length = 6,
  value,
  onChange,
  disabled,
  error,
}) => {
  const inputsRef = useRef([]);

  const digits = Array.from(
    { length },
    (_, index) => value[index] || ""
  );


  const focusInput = (index) => {
    const target = inputsRef.current[index];

    if (target) {
      target.focus();
    }
  };


  const handleDigitChange = (index, rawValue) => {
    const clean = rawValue
      .replace(/[^0-9]/g, "")
      .slice(0, length);

    if (!clean) {
      const next = digits.slice();
      next[index] = "";

      onChange(next.join(""));

      return;
    }


    if (clean.length > 1) {
      const merged = (
        value.slice(0, index) + clean
      ).slice(0, length);

      onChange(merged);

      focusInput(
        Math.min(merged.length, length - 1)
      );

      return;
    }


    const next = digits.slice();

    next[index] = clean;

    onChange(
      next.join("").slice(0, length)
    );

    if (index < length - 1) {
      focusInput(index + 1);
    }
  };


  const handleKeyDown = (index, event) => {
    if (
      event.key === "Backspace" &&
      !digits[index] &&
      index > 0
    ) {
      focusInput(index - 1);
    }

    if (
      event.key === "ArrowLeft" &&
      index > 0
    ) {
      event.preventDefault();
      focusInput(index - 1);
    }

    if (
      event.key === "ArrowRight" &&
      index < length - 1
    ) {
      event.preventDefault();
      focusInput(index + 1);
    }
  };


  const handlePaste = (event) => {
    event.preventDefault();

    const pasted = event.clipboardData
      .getData("text")
      .replace(/[^0-9]/g, "")
      .slice(0, length);

    if (!pasted) return;

    onChange(pasted);

    focusInput(
      Math.min(pasted.length, length - 1)
    );
  };


  return (
    <div
      className={`flex justify-center gap-2 sm:gap-2.5 ${
        error
          ? "animate-seller-shake motion-reduce:animate-none"
          : ""
      }`}
      onPaste={handlePaste}
    >
      {digits.map((digit, index) => (
        <input
          key={index}
          id={index === 0 ? id : undefined}
          ref={(element) => {
            inputsRef.current[index] = element;
          }}
          type="text"
          inputMode="numeric"
          autoComplete={
            index === 0
              ? "one-time-code"
              : "off"
          }
          maxLength={1}
          value={digit}
          disabled={disabled}
          aria-label={`Verification digit ${index + 1}`}
          onChange={(event) =>
            handleDigitChange(
              index,
              event.target.value
            )
          }
          onKeyDown={(event) =>
            handleKeyDown(index, event)
          }
          onFocus={(event) =>
            event.target.select()
          }
          className={`h-12 w-10 rounded-xl border text-center text-lg font-bold text-seller-navy outline-none transition-all duration-150 sm:h-14 sm:w-12 sm:text-xl ${
            error
              ? "border-rose-300 bg-rose-50 focus:border-rose-400 focus:ring-2 focus:ring-rose-100"
              : digit
                ? "border-seller-gold-400 bg-seller-gold-50/60 focus:ring-2 focus:ring-seller-gold-100"
                : "border-stone-200 bg-white focus:border-seller-gold-400 focus:ring-2 focus:ring-seller-gold-100"
          } disabled:cursor-not-allowed disabled:opacity-60`}
        />
      ))}
    </div>
  );
};


/* =========================================================
   MAIN COMPONENT
========================================================= */

const SellerRegister = () => {
  const navigate = useNavigate();

  const { seller, loading } = useSeller();


  /* =======================================================
     FORM
  ======================================================= */

  const [formData, setFormData] = useState({
    firstName: "",
    lastName: "",
    storeName: "",
    email: "",
    phone: "",
    password: "",
    confirmPassword: "",
    terms: false,
  });


  /* =======================================================
     VALIDATION
  ======================================================= */

  const [touched, setTouched] = useState({});
  const [errors, setErrors] = useState({});


  /* =======================================================
     PASSWORD UI
  ======================================================= */

  const [showPassword, setShowPassword] =
    useState(false);

  const [showConfirmPassword, setShowConfirmPassword] =
    useState(false);


  /* =======================================================
     MAIN STATUS
  ======================================================= */

  const [otpSending, setOtpSending] =
    useState(false);

  const [error, setError] =
    useState("");

  const [success, setSuccess] =
    useState("");


  /* =======================================================
     VERIFICATION METHOD
  ======================================================= */

  const [verificationMethod, setVerificationMethod] =
    useState("email");


  /* =======================================================
     TELEGRAM
  ======================================================= */

  const [telegramLink, setTelegramLink] =
    useState("");

  const [telegramRegistrationId, setTelegramRegistrationId] =
    useState("");

  const [telegramLinked, setTelegramLinked] =
    useState(false);

  const [telegramChecking, setTelegramChecking] =
    useState(false);

  const [telegramLinkExpiresAt, setTelegramLinkExpiresAt] =
    useState(null);


  /* =======================================================
     SMS
  ======================================================= */

  const [smsModalOpen, setSmsModalOpen] =
    useState(false);

  const [smsOtp, setSmsOtp] =
    useState("");

  const [smsSending, setSmsSending] =
    useState(false);

  const [smsVerifying, setSmsVerifying] =
    useState(false);

  const [smsVerified, setSmsVerified] =
    useState(false);

  const [smsCooldown, setSmsCooldown] =
    useState(0);

  const [smsError, setSmsError] =
    useState("");

  const [smsSuccess, setSmsSuccess] =
    useState("");


  /* =======================================================
     FIREBASE REFS
  ======================================================= */

  const recaptchaVerifierRef =
    useRef(null);

  const confirmationResultRef =
    useRef(null);

  const recaptchaContainerRef =
    useRef(null);


  /* =======================================================
     REDIRECT IF ALREADY LOGGED IN
  ======================================================= */

  useEffect(() => {
    if (loading) return;

    if (seller) {
      navigate(
        ROUTES.dashboard,
        { replace: true }
      );
    }
  }, [
    seller,
    loading,
    navigate,
  ]);


  /* =======================================================
     SMS COOLDOWN
  ======================================================= */

  useEffect(() => {
    if (smsCooldown <= 0) return;

    const timer = setInterval(() => {
      setSmsCooldown((previous) =>
        previous > 0
          ? previous - 1
          : 0
      );
    }, 1000);

    return () => clearInterval(timer);
  }, [smsCooldown]);


  /* =======================================================
     FIREBASE CLEANUP
  ======================================================= */

  useEffect(() => {
    return () => {
      try {
        recaptchaVerifierRef.current?.clear();
      } catch (cleanupError) {
        console.warn(
          "Firebase reCAPTCHA cleanup warning:",
          cleanupError
        );
      }

      recaptchaVerifierRef.current = null;
      confirmationResultRef.current = null;
    };
  }, []);


  /* =======================================================
     PASSWORD RULES
  ======================================================= */

  const passwordRules = useMemo(() => {
    const password = formData.password;

    return {
      minLength:
        password.length >= 8,

      uppercase:
        /[A-Z]/.test(password),

      lowercase:
        /[a-z]/.test(password),

      number:
        /[0-9]/.test(password),

      special:
        /[^A-Za-z0-9]/.test(password),
    };
  }, [formData.password]);


  /* =======================================================
     PASSWORD STRENGTH
  ======================================================= */

  const passwordStrength = useMemo(() => {
    const score =
      Object.values(passwordRules)
        .filter(Boolean)
        .length;

    if (!formData.password) {
      return {
        score: 0,
        label: "",
      };
    }

    if (score <= 2) {
      return {
        score,
        label: "Weak",
      };
    }

    if (score === 3) {
      return {
        score,
        label: "Fair",
      };
    }

    if (score === 4) {
      return {
        score,
        label: "Good",
      };
    }

    return {
      score,
      label: "Strong",
    };
  }, [
    formData.password,
    passwordRules,
  ]);


  /* =======================================================
     PASSWORD STRENGTH COLOR
  ======================================================= */

  const strengthBarColor = (score) => {
    if (score <= 2) {
      return "bg-rose-400";
    }

    if (score === 3) {
      return "bg-seller-gold-400";
    }

    if (score === 4) {
      return "bg-lime-500";
    }

    return "bg-emerald-500";
  };


  /* =======================================================
     VALIDATE FIELD
     
     IMPORTANT:
     values parameter lets us validate confirmPassword
     against the NEW password value during onChange.
  ======================================================= */

  const validateField = (
    name,
    value = formData[name],
    values = formData
  ) => {
    const trimmed =
      typeof value === "string"
        ? value.trim()
        : value;


    switch (name) {

      /* -----------------------------------------------
         FIRST NAME
      ----------------------------------------------- */

      case "firstName":

        if (!trimmed) {
          return "First name is required.";
        }

        if (
          trimmed.length <
          MIN_LIMITS.firstName
        ) {
          return "First name must contain at least 2 characters.";
        }

        if (
          trimmed.length >
          LIMITS.firstName
        ) {
          return "First name cannot exceed 50 characters.";
        }

        if (!REGEX.firstName.test(trimmed)) {
          return "Please enter a valid first name.";
        }

        return "";


      /* -----------------------------------------------
         LAST NAME
      ----------------------------------------------- */

      case "lastName":

        if (!trimmed) {
          return "Last name is required.";
        }

        if (
          trimmed.length <
          MIN_LIMITS.lastName
        ) {
          return "Last name must contain at least 2 characters.";
        }

        if (
          trimmed.length >
          LIMITS.lastName
        ) {
          return "Last name cannot exceed 50 characters.";
        }

        if (!REGEX.lastName.test(trimmed)) {
          return "Please enter a valid last name.";
        }

        return "";


      /* -----------------------------------------------
         STORE NAME
      ----------------------------------------------- */

      case "storeName":

        if (!trimmed) {
          return "Store name is required.";
        }

        if (
          trimmed.length <
          MIN_LIMITS.storeName
        ) {
          return "Store name must contain at least 3 characters.";
        }

        if (
          trimmed.length >
          LIMITS.storeName
        ) {
          return "Store name cannot exceed 100 characters.";
        }

        if (!REGEX.storeName.test(trimmed)) {
          return "Please enter a valid store name.";
        }

        return "";


      /* -----------------------------------------------
         EMAIL
      ----------------------------------------------- */

      case "email":

        if (!trimmed) {
          return "Email address is required.";
        }

        if (
          trimmed.length >
          LIMITS.email
        ) {
          return "Email address cannot exceed 150 characters.";
        }

        if (!REGEX.email.test(trimmed)) {
          return "Please enter a valid email address.";
        }

        return "";


      /* -----------------------------------------------
         PHONE
      ----------------------------------------------- */

      case "phone":

        if (!trimmed) {
          return "Indian mobile number is required.";
        }

        if (!/^[0-9]+$/.test(trimmed)) {
          return "Mobile number must contain digits only.";
        }

        if (trimmed.length !== 10) {
          return "Mobile number must contain exactly 10 digits.";
        }

        if (!REGEX.indianPhone.test(trimmed)) {
          return "Enter a valid 10-digit Indian mobile number.";
        }

        return "";


      /* -----------------------------------------------
         PASSWORD
      ----------------------------------------------- */

      case "password":

        if (!value) {
          return "Password is required.";
        }

        if (
          value.length >
          LIMITS.password
        ) {
          return "Password cannot exceed 64 characters.";
        }

        if (
          value.length <
          MIN_LIMITS.password
        ) {
          return "Password must contain at least 8 characters.";
        }

        if (!/[A-Z]/.test(value)) {
          return "Password must contain at least one uppercase letter.";
        }

        if (!/[a-z]/.test(value)) {
          return "Password must contain at least one lowercase letter.";
        }

        if (!/[0-9]/.test(value)) {
          return "Password must contain at least one number.";
        }

        if (!/[^A-Za-z0-9]/.test(value)) {
          return "Password must contain at least one special character.";
        }

        return "";


      /* -----------------------------------------------
         CONFIRM PASSWORD
      ----------------------------------------------- */

      case "confirmPassword":

        if (!value) {
          return "Please confirm your password.";
        }

        if (
          value.length >
          LIMITS.confirmPassword
        ) {
          return "Confirm password cannot exceed 64 characters.";
        }

        if (
          value !== values.password
        ) {
          return "Passwords do not match.";
        }

        return "";


      /* -----------------------------------------------
         TERMS
      ----------------------------------------------- */

      case "terms":

        if (!value) {
          return "You must accept the seller terms.";
        }

        return "";


      default:
        return "";
    }
  };


  /* =======================================================
     HANDLE CHANGE
  ======================================================= */

  const handleChange = (event) => {
    const {
      name,
      value,
      type,
      checked,
    } = event.target;


    let nextValue =
      type === "checkbox"
        ? checked
        : value;


    /* -----------------------------------------------
       FIRST / LAST NAME
    ----------------------------------------------- */

    if (
      name === "firstName" ||
      name === "lastName"
    ) {
      nextValue = value
        .replace(/[^A-Za-z\s'-]/g, "")
        .slice(0, LIMITS[name]);
    }


    /* -----------------------------------------------
       STORE NAME
    ----------------------------------------------- */

    if (name === "storeName") {
      nextValue = value
        .replace(
          /[^A-Za-z0-9\s&.'-]/g,
          ""
        )
        .slice(0, LIMITS.storeName);
    }


    /* -----------------------------------------------
       EMAIL
    ----------------------------------------------- */

    if (name === "email") {
      nextValue = value
        .replace(/\s/g, "")
        .toLowerCase()
        .slice(0, LIMITS.email);
    }


    /* -----------------------------------------------
       PHONE
    ----------------------------------------------- */

    if (name === "phone") {
      nextValue = value
        .replace(/[^0-9]/g, "")
        .slice(0, LIMITS.phone);
    }


    /* -----------------------------------------------
       PASSWORD
       
       DO NOT TRIM PASSWORD.
    ----------------------------------------------- */

    if (name === "password") {
      nextValue = value.slice(
        0,
        LIMITS.password
      );
    }


    /* -----------------------------------------------
       CONFIRM PASSWORD
    ----------------------------------------------- */

    if (name === "confirmPassword") {
      nextValue = value.slice(
        0,
        LIMITS.confirmPassword
      );
    }


    /* -----------------------------------------------
       CREATE NEXT FORM STATE
    ----------------------------------------------- */

    const nextFormData = {
      ...formData,
      [name]: nextValue,
    };


    setFormData(nextFormData);


    /* -----------------------------------------------
       MARK TOUCHED
    ----------------------------------------------- */

    setTouched((previous) => ({
      ...previous,
      [name]: true,
    }));


    /* -----------------------------------------------
       AUTOMATIC VALIDATION
    ----------------------------------------------- */

    setErrors((previous) => {
      const nextErrors = {
        ...previous,
        [name]: validateField(
          name,
          nextValue,
          nextFormData
        ),
      };


      /* ---------------------------------------------
         PASSWORD CHANGED
         
         Revalidate confirm password against NEW
         password, not the previous password.
      --------------------------------------------- */

      if (name === "password") {
        nextErrors.confirmPassword =
          validateField(
            "confirmPassword",
            nextFormData.confirmPassword,
            nextFormData
          );
      }


      /* ---------------------------------------------
         CONFIRM PASSWORD CHANGED
      --------------------------------------------- */

      if (name === "confirmPassword") {
        nextErrors.confirmPassword =
          validateField(
            "confirmPassword",
            nextValue,
            nextFormData
          );
      }


      return nextErrors;
    });


    setError("");
    setSuccess("");
  };


  /* =======================================================
     HANDLE BLUR
  ======================================================= */

  const handleBlur = (event) => {
    const { name } = event.target;

    setTouched((previous) => ({
      ...previous,
      [name]: true,
    }));


    setErrors((previous) => ({
      ...previous,
      [name]: validateField(
        name,
        formData[name],
        formData
      ),
    }));
  };


  /* =======================================================
     FIELD STATE
  ======================================================= */

  const getFieldState = (field) => {
    if (!touched[field]) {
      return "";
    }

    return errors[field]
      ? "is-invalid"
      : "is-valid";
  };


  /* =======================================================
     VALIDATE COMPLETE FORM
  ======================================================= */

  const validateForm = () => {
    const fields = [
      "firstName",
      "lastName",
      "storeName",
      "email",
      "phone",
      "password",
      "confirmPassword",
      "terms",
    ];


    const newTouched = {};
    const newErrors = {};


    fields.forEach((field) => {
      newTouched[field] = true;

      const fieldError =
        validateField(
          field,
          formData[field],
          formData
        );

      if (fieldError) {
        newErrors[field] = fieldError;
      }
    });


    setTouched(newTouched);
    setErrors(newErrors);


    if (
      Object.keys(newErrors).length > 0
    ) {
      setError(
        getFirstError(newErrors)
      );

      return false;
    }


    return true;
  };


  /* =======================================================
     VERIFICATION METHOD CHANGE
  ======================================================= */

  const handleVerificationMethodChange = (
    method
  ) => {
    if (
      otpSending ||
      telegramChecking ||
      smsSending ||
      smsVerifying
    ) {
      return;
    }


    if (
      !VERIFICATION_METHODS.includes(
        method
      )
    ) {
      setError(
        "Please choose Email, SMS or Telegram."
      );

      return;
    }


    /* -----------------------------------------------
       LEAVING SMS
    ----------------------------------------------- */

    if (method !== "sms") {
      confirmationResultRef.current = null;

      try {
        recaptchaVerifierRef.current?.clear();
      } catch (cleanupError) {
        console.warn(
          "reCAPTCHA cleanup warning:",
          cleanupError
        );
      }

      recaptchaVerifierRef.current = null;

      setSmsModalOpen(false);
      setSmsOtp("");
      setSmsError("");
      setSmsSuccess("");
      setSmsCooldown(0);

      sessionStorage.removeItem(
        SELLER_SMS_REGISTRATION_KEY
      );
    }


    /* -----------------------------------------------
       LEAVING TELEGRAM
    ----------------------------------------------- */

    if (method !== "telegram") {
      setTelegramLink("");
      setTelegramRegistrationId("");
      setTelegramLinked(false);
      setTelegramChecking(false);
      setTelegramLinkExpiresAt(null);
    }


    setVerificationMethod(method);

    setError("");
    setSuccess("");
  };


  /* =======================================================
     SAVE PENDING REGISTRATION
     
     IMPORTANT:
     password is intentionally NOT included.
  ======================================================= */

  const savePendingRegistration = (
    data,
    requestData,
    extra = {}
  ) => {
    const pendingRegistration = {
      registrationId:
        data?.registrationId ||
        data?.pendingRegistrationId ||
        data?.id ||
        extra?.registrationId ||
        null,

      email:
        requestData?.email ||
        extra?.email ||
        "",

      phone:
        requestData?.phone ||
        extra?.phone ||
        "",

      verificationMethod:
        requestData?.verificationMethod ||
        extra?.verificationMethod ||
        null,

      otpSentAt:
        data?.otpSentAt ||
        null,

      otpExpiresAt:
        data?.otpExpiresAt ||
        null,

      resendAllowedAt:
        data?.resendAllowedAt ||
        null,

      ...extra,
    };


    sessionStorage.setItem(
      SELLER_PENDING_REGISTRATION_KEY,
      JSON.stringify(
        pendingRegistration
      )
    );
  };


  /* =======================================================
     GO TO OTP PAGE
  ======================================================= */

  const goToOtpPage = (
    state = undefined
  ) => {
    navigate(
      ROUTES.otp,
      {
        replace: true,
        ...(state
          ? { state }
          : {}),
      }
    );
  };


  /* =======================================================
     TELEGRAM STATUS CHECK
  ======================================================= */

  const checkTelegramLinkStatus = async (
    registrationId,
    shouldRedirect = true
  ) => {
    if (!registrationId) {
      return false;
    }


    try {
      setTelegramChecking(true);


      const response = await fetch(
        `${API_BASE_URL}/api/seller/telegram-link-status?registrationId=${encodeURIComponent(
          registrationId
        )}`,
        {
          method: "GET",
          headers: {
            Accept:
              "application/json",
          },
          credentials: "include",
        }
      );


      let data = null;

      try {
        data = await response.json();
      } catch {
        data = null;
      }


      if (!response.ok) {
        const statusError =
          new Error(
            data?.message ||
              "Unable to check Telegram connection."
          );

        statusError.code =
          data?.code || null;

        throw statusError;
      }


      const linked =
        data?.linked === true ||
        data?.telegramLinked === true;


      if (linked) {
        setTelegramLinked(true);

        setTelegramChecking(false);

        setSuccess(
          data?.message ||
            "Telegram connected successfully. Your OTP has been sent."
        );


        if (shouldRedirect) {
          setTimeout(() => {
            goToOtpPage();
          }, 700);
        }


        return true;
      }


      setTelegramLinked(false);

      return false;

    } catch (statusError) {
      console.error(
        "Telegram link status error:",
        statusError
      );

      setError(
        statusError?.message ||
          "Unable to check Telegram connection."
      );

      return false;

    } finally {
      setTelegramChecking(false);
    }
  };


  /* =======================================================
     TELEGRAM POLLING
  ======================================================= */

  useEffect(() => {
    if (
      verificationMethod !==
      "telegram"
    ) {
      return;
    }

    if (!telegramRegistrationId) {
      return;
    }

    if (telegramLinked) {
      return;
    }


    let cancelled = false;
    let intervalId = null;


    const poll = async () => {
      if (cancelled) return;

      const linked =
        await checkTelegramLinkStatus(
          telegramRegistrationId,
          true
        );


      if (
        (linked || cancelled) &&
        intervalId
      ) {
        clearInterval(intervalId);
      }
    };


    poll();

    intervalId = setInterval(
      poll,
      2000
    );


    return () => {
      cancelled = true;

      if (intervalId) {
        clearInterval(intervalId);
      }
    };
  }, [
    verificationMethod,
    telegramRegistrationId,
    telegramLinked,
  ]);


  /* =======================================================
     FIREBASE ERROR MESSAGES
  ======================================================= */

  const getFirebaseSmsErrorMessage = (
    firebaseError
  ) => {
    const code =
      firebaseError?.code || "";


    switch (code) {

      case "auth/invalid-phone-number":
        return "The mobile number is invalid. Please enter a valid Indian mobile number.";

      case "auth/too-many-requests":
        return "Too many SMS requests. Please wait and try again later.";

      case "auth/quota-exceeded":
        return "Firebase SMS quota has been exceeded. Please try again later.";

      case "auth/operation-not-allowed":
        return "Firebase Phone Authentication is not enabled in your Firebase project.";

      case "auth/invalid-app-credential":
        return "Firebase could not verify this application. Please check reCAPTCHA and authorized domain settings.";

      case "auth/billing-not-enabled":
        return "Firebase billing must be enabled for this SMS configuration.";

      case "auth/captcha-check-failed":
        return "reCAPTCHA verification failed. Please try again.";

      case "auth/network-request-failed":
        return "Network error while sending SMS. Please check your internet connection.";

      case "auth/code-expired":
        return "The verification code has expired. Please request a new code.";

      case "auth/invalid-verification-code":
        return "Invalid verification code. Please check the OTP and try again.";

      case "auth/session-expired":
        return "The verification session has expired. Please request a new OTP.";

      default:
        return (
          firebaseError?.message ||
          "Unable to send SMS verification code."
        );
    }
  };


  /* =======================================================
     CLEAR FIREBASE RECAPTCHA
  ======================================================= */

  const clearFirebaseRecaptcha = () => {
    try {
      recaptchaVerifierRef.current?.clear();
    } catch (cleanupError) {
      console.warn(
        "Firebase reCAPTCHA cleanup warning:",
        cleanupError
      );
    }

    recaptchaVerifierRef.current = null;
  };


  /* =======================================================
     WAIT FOR RECAPTCHA
  ======================================================= */

  const waitForRecaptchaContainer = () => {
    return new Promise(
      (resolve, reject) => {
        let attempts = 0;

        const maxAttempts = 50;


        const check = () => {
          const container =
            recaptchaContainerRef.current;


          if (container) {
            resolve(container);
            return;
          }


          attempts += 1;


          if (
            attempts >=
            maxAttempts
          ) {
            reject(
              new Error(
                "Firebase reCAPTCHA container was not found. Please close the window and try again."
              )
            );

            return;
          }


          setTimeout(
            check,
            50
          );
        };


        check();
      }
    );
  };


  /* =======================================================
     CREATE RECAPTCHA
  ======================================================= */

  const createRecaptcha = () => {
    clearFirebaseRecaptcha();


    const recaptchaContainer =
      recaptchaContainerRef.current;


    if (!recaptchaContainer) {
      throw new Error(
        "Firebase reCAPTCHA container was not found. Please try again."
      );
    }


    const verifier =
      new RecaptchaVerifier(
        firebaseAuth,
        recaptchaContainer,
        {
          size: "invisible",

          callback: () => {
            setSmsError("");
          },

          "expired-callback": () => {
            setSmsError(
              "reCAPTCHA expired. Please try again."
            );

            clearFirebaseRecaptcha();
          },
        }
      );


    recaptchaVerifierRef.current =
      verifier;


    return verifier;
  };


  /* =======================================================
     SEND FIREBASE SMS CODE
  ======================================================= */

  const sendFirebaseSmsCode =
    async () => {

      const phone =
        formData.phone.trim();


      if (
        !REGEX.indianPhone.test(
          phone
        )
      ) {
        throw new Error(
          "Enter a valid 10-digit Indian mobile number."
        );
      }


      const firebasePhone =
        `+91${phone}`;


      setSmsModalOpen(true);


      await waitForRecaptchaContainer();


      const appVerifier =
        createRecaptcha();


      const confirmationResult =
        await signInWithPhoneNumber(
          firebaseAuth,
          firebasePhone,
          appVerifier
        );


      confirmationResultRef.current =
        confirmationResult;


      setSmsCooldown(60);


      setSmsSuccess(
        `Verification code sent to +91 ${phone}.`
      );

      setSmsError("");
    };


  /* =======================================================
     CREATE PENDING SMS REGISTRATION
  ======================================================= */

  const createPendingSmsRegistration =
    async () => {

      const requestData = {
        firstName:
          formData.firstName.trim(),

        lastName:
          formData.lastName.trim(),

        storeName:
          formData.storeName.trim(),

        email:
          formData.email
            .trim()
            .toLowerCase(),

        phone:
          formData.phone.trim(),

        verificationMethod:
          "sms",

        password:
          formData.password,

        confirmPassword:
          formData.confirmPassword,
      };


      const response =
        await fetch(
          `${API_BASE_URL}/api/seller/send-otp`,
          {
            method: "POST",

            headers: {
              "Content-Type":
                "application/json",

              Accept:
                "application/json",
            },

            credentials: "include",

            body:
              JSON.stringify(
                requestData
              ),
          }
        );


      let data = null;


      try {
        data =
          await response.json();
      } catch {
        data = null;
      }


      if (!response.ok) {
        const serverError =
          new Error(
            data?.message ||
              data?.error ||
              "Unable to start SMS verification."
          );

        serverError.code =
          data?.code || null;

        serverError.field =
          data?.field || null;

        serverError.cooldownSeconds =
          data?.cooldownSeconds ||
          null;

        throw serverError;
      }


      if (
        data?.success === false
      ) {
        const serverError =
          new Error(
            data?.message ||
              "Unable to start SMS verification."
          );

        serverError.code =
          data?.code || null;

        serverError.field =
          data?.field || null;

        throw serverError;
      }


      const registrationId =
        data?.registrationId ||
        data?.pendingRegistrationId ||
        data?.id;


      if (!registrationId) {
        throw new Error(
          "SMS verification started, but registration ID was not returned by the server."
        );
      }


      savePendingRegistration(
        data,
        requestData
      );


      sessionStorage.setItem(
        SELLER_SMS_REGISTRATION_KEY,
        JSON.stringify({
          registrationId:
            String(
              registrationId
            ),

          phone:
            requestData.phone,

          email:
            requestData.email,

          verificationMethod:
            "sms",

          firebaseVerified:
            false,
        })
      );


      return {
        data,
        requestData,
        registrationId:
          String(
            registrationId
          ),
      };
    };


  /* =======================================================
     SEND FIREBASE SMS OTP
  ======================================================= */

  const sendFirebaseSmsOtp =
    async () => {

      setSmsError("");
      setSmsSuccess("");
      setError("");
      setSuccess("");


      const phone =
        formData.phone.trim();


      if (
        !REGEX.indianPhone.test(
          phone
        )
      ) {
        setTouched(
          (previous) => ({
            ...previous,
            phone: true,
          })
        );


        setErrors(
          (previous) => ({
            ...previous,

            phone:
              "Enter a valid 10-digit Indian mobile number.",
          })
        );


        setError(
          "Enter a valid 10-digit Indian mobile number."
        );

        return;
      }


      try {
        setSmsSending(true);


        await createPendingSmsRegistration();


        confirmationResultRef.current =
          null;


        clearFirebaseRecaptcha();


        setSmsOtp("");
        setSmsError("");
        setSmsSuccess("");


        await sendFirebaseSmsCode();

      } catch (smsSendError) {

        console.error(
          "Firebase SMS send error:",
          smsSendError
        );


        if (
          smsSendError?.code ===
          "SELLER_EMAIL_EXISTS"
        ) {
          setErrors(
            (previous) => ({
              ...previous,
              email:
                smsSendError.message,
            })
          );

          setTouched(
            (previous) => ({
              ...previous,
              email: true,
            })
          );
        }


        if (
          smsSendError?.code ===
          "SELLER_PHONE_EXISTS"
        ) {
          setErrors(
            (previous) => ({
              ...previous,
              phone:
                smsSendError.message,
            })
          );

          setTouched(
            (previous) => ({
              ...previous,
              phone: true,
            })
          );
        }


        if (
          smsSendError?.code ===
          "SELLER_STORE_EXISTS"
        ) {
          setErrors(
            (previous) => ({
              ...previous,
              storeName:
                smsSendError.message,
            })
          );

          setTouched(
            (previous) => ({
              ...previous,
              storeName: true,
            })
          );
        }


        const message =
          smsSendError?.code?.startsWith?.(
            "auth/"
          )
            ? getFirebaseSmsErrorMessage(
                smsSendError
              )
            : smsSendError?.message ||
              "Unable to send SMS verification code.";


        setSmsError(message);

        setError(message);


        confirmationResultRef.current =
          null;


        clearFirebaseRecaptcha();


        sessionStorage.removeItem(
          SELLER_SMS_REGISTRATION_KEY
        );


        setSmsModalOpen(false);

      } finally {
        setSmsSending(false);
      }
    };


  /* =======================================================
     RESEND FIREBASE SMS OTP
  ======================================================= */

  const resendFirebaseSmsOtp =
    async () => {

      if (
        smsCooldown > 0 ||
        smsSending ||
        smsVerifying
      ) {
        return;
      }


      try {
        setSmsSending(true);
        setSmsError("");
        setSmsSuccess("");
        setSmsOtp("");


        const smsSessionRaw =
          sessionStorage.getItem(
            SELLER_SMS_REGISTRATION_KEY
          );


        if (!smsSessionRaw) {
          throw new Error(
            "SMS verification session was not found. Please start registration again."
          );
        }


        let smsSession = null;


        try {
          smsSession =
            JSON.parse(
              smsSessionRaw
            );
        } catch {
          smsSession = null;
        }


        if (
          !smsSession?.registrationId
        ) {
          throw new Error(
            "SMS registration session is invalid. Please start registration again."
          );
        }


        confirmationResultRef.current =
          null;


        clearFirebaseRecaptcha();


        await sendFirebaseSmsCode();

      } catch (resendError) {

        console.error(
          "Firebase SMS resend error:",
          resendError
        );


        setSmsError(
          resendError?.code?.startsWith?.(
            "auth/"
          )
            ? getFirebaseSmsErrorMessage(
                resendError
              )
            : resendError?.message ||
              "Unable to resend Firebase SMS verification code."
        );

      } finally {
        setSmsSending(false);
      }
    };


  /* =======================================================
     VERIFY FIREBASE SMS OTP
  ======================================================= */

  const verifyFirebaseSmsOtp =
    async () => {

      setSmsError("");
      setSmsSuccess("");


      if (
        !confirmationResultRef.current
      ) {
        setSmsError(
          "Verification session is missing. Please request a new OTP."
        );

        return;
      }


      const cleanOtp =
        smsOtp
          .replace(/[^0-9]/g, "")
          .trim();


      if (
        !/^[0-9]{6}$/.test(
          cleanOtp
        )
      ) {
        setSmsError(
          "Enter the 6-digit verification code."
        );

        return;
      }


      try {
        setSmsVerifying(true);


        const result =
          await confirmationResultRef.current.confirm(
            cleanOtp
          );


        if (!result?.user) {
          throw new Error(
            "Firebase verification did not return a user."
          );
        }


        const firebaseIdToken =
          await result.user.getIdToken(
            true
          );


        const smsSessionRaw =
          sessionStorage.getItem(
            SELLER_SMS_REGISTRATION_KEY
          );


        let smsSession = null;


        try {
          smsSession =
            smsSessionRaw
              ? JSON.parse(
                  smsSessionRaw
                )
              : null;
        } catch {
          smsSession = null;
        }


        const registrationId =
          smsSession?.registrationId;


        if (!registrationId) {
          throw new Error(
            "Registration session was not found. Please start registration again."
          );
        }


        const response =
          await fetch(
            `${API_BASE_URL}/api/seller/verify-firebase-phone`,
            {
              method: "POST",

              headers: {
                "Content-Type":
                  "application/json",

                Accept:
                  "application/json",
              },

              credentials:
                "include",

              body:
                JSON.stringify({
                  registrationId:
                    String(
                      registrationId
                    ),

                  firebaseIdToken,
                }),
            }
          );


        let data = null;


        try {
          data =
            await response.json();
        } catch {
          data = null;
        }


        if (!response.ok) {
          const serverError =
            new Error(
              data?.message ||
                data?.error ||
                "Unable to verify Firebase phone number."
            );

          serverError.code =
            data?.code || null;

          throw serverError;
        }


        if (
          data?.success === false
        ) {
          const serverError =
            new Error(
              data?.message ||
                "Firebase phone verification failed."
            );

          serverError.code =
            data?.code || null;

          throw serverError;
        }


        setSmsVerified(true);


        setSmsSuccess(
          data?.message ||
            "Mobile number verified successfully."
        );


        setSuccess(
          data?.message ||
            "Mobile number verified successfully."
        );


        const pendingRaw =
          sessionStorage.getItem(
            SELLER_PENDING_REGISTRATION_KEY
          );


        let pending = {};


        try {
          pending =
            pendingRaw
              ? JSON.parse(
                  pendingRaw
                )
              : {};
        } catch {
          pending = {};
        }


        const safeEmail =
          formData.email
            .trim()
            .toLowerCase();


        const safePhone =
          formData.phone.trim();


        sessionStorage.setItem(
          SELLER_PENDING_REGISTRATION_KEY,
          JSON.stringify({
            ...pending,

            registrationId:
              String(
                registrationId
              ),

            email:
              pending?.email ||
              safeEmail,

            phone:
              pending?.phone ||
              safePhone,

            verificationMethod:
              "sms",

            firebaseVerified:
              true,

            firebaseVerifiedAt:
              new Date().toISOString(),
          })
        );


        sessionStorage.setItem(
          SELLER_SMS_REGISTRATION_KEY,
          JSON.stringify({
            registrationId:
              String(
                registrationId
              ),

            phone:
              safePhone,

            email:
              safeEmail,

            verificationMethod:
              "sms",

            firebaseVerified:
              true,

            firebaseVerifiedAt:
              new Date().toISOString(),
          })
        );


        try {
          await signOut(
            firebaseAuth
          );
        } catch (signOutError) {
          console.warn(
            "Firebase sign-out warning after phone verification:",
            signOutError
          );
        }


        confirmationResultRef.current =
          null;


        clearFirebaseRecaptcha();


        setTimeout(() => {
          goToOtpPage({
            registrationId:
              String(
                registrationId
              ),

            verificationMethod:
              "sms",

            firebaseVerified:
              true,
          });
        }, 500);

      } catch (verifyError) {

        console.error(
          "Firebase phone verification error:",
          verifyError
        );


        const message =
          verifyError?.code?.startsWith?.(
            "auth/"
          )
            ? getFirebaseSmsErrorMessage(
                verifyError
              )
            : verifyError?.message ||
              "Unable to verify mobile number.";


        setSmsError(message);
        setError(message);


        try {
          if (
            firebaseAuth.currentUser
          ) {
            await signOut(
              firebaseAuth
            );
          }
        } catch (signOutError) {
          console.warn(
            "Firebase cleanup warning:",
            signOutError
          );
        }

      } finally {
        setSmsVerifying(false);
      }
    };


  /* =======================================================
     CLOSE SMS MODAL
  ======================================================= */

  const closeSmsModal = () => {

    if (
      smsSending ||
      smsVerifying
    ) {
      return;
    }


    setSmsModalOpen(false);
    setSmsOtp("");
    setSmsError("");
    setSmsSuccess("");


    confirmationResultRef.current =
      null;


    clearFirebaseRecaptcha();
  };


  /* =======================================================
     MAIN SEND OTP
  ======================================================= */

  const handleSendOtp =
    async () => {

      setError("");
      setSuccess("");


      /* -----------------------------------------------
         COMPLETE VALIDATION
      ----------------------------------------------- */

      const isValid =
        validateForm();


      if (!isValid) {
        return;
      }


      /* -----------------------------------------------
         SMS
      ----------------------------------------------- */

      if (
        verificationMethod ===
        "sms"
      ) {
        await sendFirebaseSmsOtp();

        return;
      }


      /* -----------------------------------------------
         EMAIL / TELEGRAM ONLY
      ----------------------------------------------- */

      if (
        verificationMethod !==
          "email" &&
        verificationMethod !==
          "telegram"
      ) {
        setError(
          "Please choose Email, SMS or Telegram."
        );

        return;
      }


      const requestData = {
        firstName:
          formData.firstName.trim(),

        lastName:
          formData.lastName.trim(),

        storeName:
          formData.storeName.trim(),

        email:
          formData.email
            .trim()
            .toLowerCase(),

        phone:
          formData.phone.trim(),

        verificationMethod,

        password:
          formData.password,

        confirmPassword:
          formData.confirmPassword,
      };


      try {
        setOtpSending(true);


        const response =
          await fetch(
            `${API_BASE_URL}/api/seller/send-otp`,
            {
              method: "POST",

              headers: {
                "Content-Type":
                  "application/json",

                Accept:
                  "application/json",
              },

              credentials:
                "include",

              body:
                JSON.stringify(
                  requestData
                ),
            }
          );


        let data = null;


        try {
          data =
            await response.json();
        } catch {
          data = null;
        }


        if (!response.ok) {
          const serverError =
            new Error(
              data?.message ||
                data?.error ||
                "Unable to start verification."
            );

          serverError.code =
            data?.code || null;

          serverError.field =
            data?.field || null;

          serverError.cooldownSeconds =
            data?.cooldownSeconds ||
            null;

          throw serverError;
        }


        if (
          data?.success === false
        ) {
          const serverError =
            new Error(
              data?.message ||
                "Unable to start verification."
            );

          serverError.code =
            data?.code || null;

          serverError.field =
            data?.field || null;

          throw serverError;
        }


        /* ---------------------------------------------
           TELEGRAM
        --------------------------------------------- */

        if (
          verificationMethod ===
          "telegram"
        ) {

          const registrationId =
            data?.registrationId ||
            data?.pendingRegistrationId ||
            data?.id;


          const returnedTelegramLink =
            data?.telegramLink;


          if (!registrationId) {
            throw new Error(
              "Telegram verification started, but registration ID was not returned by the server."
            );
          }


          if (
            !returnedTelegramLink
          ) {
            throw new Error(
              "Telegram verification started, but the Telegram verification link was not returned by the server."
            );
          }


          setTelegramRegistrationId(
            String(
              registrationId
            )
          );


          setTelegramLink(
            returnedTelegramLink
          );


          setTelegramLinked(false);


          setTelegramLinkExpiresAt(
            data?.telegramLinkExpiresAt ||
              null
          );


          savePendingRegistration(
            data,
            requestData
          );


          setSuccess(
            data?.message ||
              "Open Telegram and press Start to continue."
          );


          return;
        }


        /* ---------------------------------------------
           EMAIL
        --------------------------------------------- */

        const registrationId =
          data?.registrationId ||
          data?.pendingRegistrationId ||
          data?.id;


        if (!registrationId) {
          throw new Error(
            "OTP was sent, but registration ID was not returned by the server."
          );
        }


        savePendingRegistration(
          data,
          requestData
        );


        setSuccess(
          data?.message ||
            "Verification code sent successfully."
        );


        setTimeout(() => {
          goToOtpPage();
        }, 500);

      } catch (sendError) {

        console.error(
          "Seller registration verification error:",
          sendError
        );


        if (
          sendError?.code ===
          "SELLER_EMAIL_EXISTS"
        ) {
          setErrors(
            (previous) => ({
              ...previous,
              email:
                sendError.message,
            })
          );

          setTouched(
            (previous) => ({
              ...previous,
              email: true,
            })
          );
        }


        if (
          sendError?.code ===
          "SELLER_PHONE_EXISTS"
        ) {
          setErrors(
            (previous) => ({
              ...previous,
              phone:
                sendError.message,
            })
          );

          setTouched(
            (previous) => ({
              ...previous,
              phone: true,
            })
          );
        }


        if (
          sendError?.code ===
          "SELLER_STORE_EXISTS"
        ) {
          setErrors(
            (previous) => ({
              ...previous,
              storeName:
                sendError.message,
            })
          );

          setTouched(
            (previous) => ({
              ...previous,
              storeName: true,
            })
          );
        }


        setError(
          sendError?.message ||
            "Unable to start verification."
        );

      } finally {
        setOtpSending(false);
      }
    };


  /* =======================================================
     OPEN TELEGRAM
  ======================================================= */

  const handleOpenTelegram = () => {
    if (!telegramLink) {
      return;
    }


    window.open(
      telegramLink,
      "_blank",
      "noopener,noreferrer"
    );
  };


  /* =======================================================
     CHECK TELEGRAM
  ======================================================= */

  const handleCheckTelegram =
    async () => {

      setError("");
      setSuccess("");


      if (!telegramRegistrationId) {
        setError(
          "Telegram verification session was not found. Please start registration again."
        );

        return;
      }


      const linked =
        await checkTelegramLinkStatus(
          telegramRegistrationId,
          true
        );


      if (!linked) {
        setSuccess(
          "Telegram is not connected yet. Open the Telegram link and press Start."
        );
      }
    };


  /* =======================================================
     CLOSE TELEGRAM MODAL
  ======================================================= */

  const closeTelegramModal = () => {

    if (telegramChecking) {
      return;
    }


    setTelegramLink("");
    setTelegramRegistrationId("");
    setTelegramLinked(false);
    setTelegramLinkExpiresAt(null);
    setSuccess("");
  };


  /* =======================================================
     BUSY
  ======================================================= */

  const isBusy =
    loading ||
    otpSending ||
    telegramChecking ||
    smsSending ||
    smsVerifying;


  /* =======================================================
     RENDER
  ======================================================= */

  return (
    <main className="relative min-h-screen overflow-x-hidden bg-stone-50">

      {/* =====================================================
          BACKGROUND
      ===================================================== */}

      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">

        <div className="absolute -left-32 -top-32 h-72 w-72 rounded-full bg-seller-gold-200/30 blur-3xl sm:h-96 sm:w-96" />

        <div className="absolute -bottom-32 -right-32 h-72 w-72 rounded-full bg-seller-navy/10 blur-3xl sm:h-96 sm:w-96" />

        <div
          className="absolute inset-0 opacity-[0.03]"
          style={{
            backgroundImage:
              "radial-gradient(circle, #0b1730 1px, transparent 1px)",
            backgroundSize:
              "26px 26px",
          }}
        />
      </div>


      {/* =====================================================
          MAIN CONTAINER
      ===================================================== */}

      <section className="mx-auto flex min-h-screen w-full max-w-7xl flex-col lg:grid lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">


        {/* ===================================================
            BRAND PANEL
        =================================================== */}

        <aside className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-seller-navy via-seller-navy-light to-seller-navy px-12 py-14 text-white lg:flex xl:px-16">

          <div>

            {/* LOGO */}

            <div className="flex items-center gap-3">

              <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-seller-gold-400/30 bg-seller-gold-400/10 text-seller-gold-300">

                <i className="bi bi-crown-fill text-lg" />

              </div>


              <div className="leading-tight">

                <strong className="block text-base font-bold tracking-wide">
                  SJR
                </strong>

                <span className="block text-xs font-semibold tracking-[0.2em] text-seller-gold-300">
                  CROWNIA
                </span>

              </div>

            </div>


            {/* BRAND COPY */}

            <div className="mt-16">

              <span className="text-xs font-bold tracking-[0.2em] text-seller-gold-300">
                BECOME A SELLER
              </span>

              <h1 className="mt-4 max-w-sm text-4xl font-semibold leading-[1.15] xl:text-[2.6rem]">
                Build your business with us.
              </h1>

              <p className="mt-5 max-w-sm text-sm leading-relaxed text-white/70">
                Create your seller account and start managing products,
                inventory and orders from one powerful dashboard.
              </p>

            </div>


            {/* BENEFITS */}

            <div className="mt-14 flex flex-col gap-6">

              {[
                {
                  icon: "bi-shop-window",
                  title: "Your own store",
                  copy: "Build and manage your seller presence.",
                },
                {
                  icon: "bi-box-seam-fill",
                  title: "Product management",
                  copy: "Add, edit and manage your products.",
                },
                {
                  icon: "bi-shield-check",
                  title: "Verified seller",
                  copy: "Secure contact verification before registration.",
                },
              ].map((benefit) => (

                <div
                  key={benefit.title}
                  className="flex items-start gap-4"
                >

                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-seller-gold-300">

                    <i
                      className={`bi ${benefit.icon}`}
                    />

                  </div>


                  <div>

                    <strong className="block text-sm font-semibold">
                      {benefit.title}
                    </strong>

                    <span className="mt-0.5 block text-sm text-white/60">
                      {benefit.copy}
                    </span>

                  </div>

                </div>

              ))}

            </div>

          </div>


          {/* FOOTER */}

          <div className="flex items-center justify-between border-t border-white/10 pt-6 text-xs text-white/50">

            <span>
              © {new Date().getFullYear()} SJR CROWNIA
            </span>

            <span>
              Seller Portal
            </span>

          </div>

        </aside>


        {/* ===================================================
            FORM PANEL
        =================================================== */}

        <div className="flex flex-1 items-center justify-center px-4 py-8 sm:px-8 sm:py-10 lg:px-14 xl:px-20">

          <div className="w-full max-w-xl">


            {/* =================================================
                MOBILE BRAND
            ================================================= */}

            <div className="mb-8 flex items-center gap-3 lg:hidden">

              <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-seller-gold-300/50 bg-seller-gold-50 text-seller-gold-600">

                <i className="bi bi-crown-fill text-lg" />

              </div>


              <div className="leading-tight">

                <strong className="block text-sm font-bold text-seller-navy">
                  SJR CROWNIA
                </strong>

                <span className="block text-xs font-semibold tracking-[0.15em] text-stone-400">
                  SELLER PORTAL
                </span>

              </div>

            </div>


            {/* =================================================
                HEADER
            ================================================= */}

            <div className="mb-8 flex items-start gap-4">

              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-seller-navy text-seller-gold-300">

                <i className="bi bi-person-plus-fill text-xl" />

              </div>


              <div>

                <span className="text-xs font-bold tracking-[0.2em] text-seller-gold-600">
                  GET STARTED
                </span>

                <h2 className="mt-1 text-2xl font-semibold text-seller-navy sm:text-[1.7rem]">
                  Create seller account
                </h2>

                <p className="mt-1 text-sm text-stone-500">
                  Enter your details to create your seller account.
                </p>

              </div>

            </div>


            {/* =================================================
                ERROR
            ================================================= */}

            {error && (

              <div
                role="alert"
                className="mb-5 flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
              >

                <i className="bi bi-exclamation-triangle-fill mt-0.5" />

                <span className="flex-1">
                  {error}
                </span>

                <button
                  type="button"
                  onClick={() =>
                    setError("")
                  }
                  aria-label="Close error"
                  className="rounded-md p-0.5 text-rose-400 transition hover:bg-rose-100 hover:text-rose-600"
                >
                  <i className="bi bi-x text-base" />
                </button>

              </div>

            )}


            {/* =================================================
                SUCCESS
            ================================================= */}

            {success && (

              <div
                role="status"
                className="mb-5 flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700"
              >

                <i className="bi bi-check-circle-fill mt-0.5" />

                <span>
                  {success}
                </span>

              </div>

            )}


            {/* =================================================
                FORM
            ================================================= */}

            <form
              noValidate
              onSubmit={(event) => {
                event.preventDefault();

                if (!isBusy) {
                  handleSendOtp();
                }
              }}
              className="flex flex-col gap-7"
            >


              {/* =================================================
                  SECTION 01
              ================================================= */}

              <SectionTitle
                index="01"
                title="Personal information"
                subtitle="Tell us about yourself"
              />


              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">

                {/* FIRST NAME */}

                <Field
                  label="First name"
                  htmlFor="seller-first-name"
                  error={
                    touched.firstName &&
                    errors.firstName
                  }
                  required
                  counter={`${formData.firstName.length}/${LIMITS.firstName}`}
                >

                  <div
                    className={inputWrapperClasses(
                      getFieldState(
                        "firstName"
                      )
                    )}
                  >

                    <i className="bi bi-person-fill shrink-0 text-stone-400" />

                    <input
                      id="seller-first-name"
                      name="firstName"
                      type="text"
                      value={formData.firstName}
                      onChange={handleChange}
                      onBlur={handleBlur}
                      placeholder="Enter first name"
                      autoComplete="given-name"
                      maxLength={
                        LIMITS.firstName
                      }
                      minLength={
                        MIN_LIMITS.firstName
                      }
                      disabled={isBusy}
                      required
                      aria-required="true"
                      aria-invalid={
                        Boolean(
                          touched.firstName &&
                          errors.firstName
                        )
                      }
                      className="w-full bg-transparent text-sm text-seller-navy outline-none placeholder:text-stone-400 disabled:cursor-not-allowed disabled:opacity-60"
                    />

                    {touched.firstName &&
                      !errors.firstName &&
                      formData.firstName && (
                        <i className="bi bi-check-circle-fill shrink-0 text-emerald-500" />
                      )}

                  </div>

                </Field>


                {/* LAST NAME */}

                <Field
                  label="Last name"
                  htmlFor="seller-last-name"
                  error={
                    touched.lastName &&
                    errors.lastName
                  }
                  required
                  counter={`${formData.lastName.length}/${LIMITS.lastName}`}
                >

                  <div
                    className={inputWrapperClasses(
                      getFieldState(
                        "lastName"
                      )
                    )}
                  >

                    <i className="bi bi-person-fill shrink-0 text-stone-400" />

                    <input
                      id="seller-last-name"
                      name="lastName"
                      type="text"
                      value={formData.lastName}
                      onChange={handleChange}
                      onBlur={handleBlur}
                      placeholder="Enter last name"
                      autoComplete="family-name"
                      maxLength={
                        LIMITS.lastName
                      }
                      minLength={
                        MIN_LIMITS.lastName
                      }
                      disabled={isBusy}
                      required
                      aria-required="true"
                      aria-invalid={
                        Boolean(
                          touched.lastName &&
                          errors.lastName
                        )
                      }
                      className="w-full bg-transparent text-sm text-seller-navy outline-none placeholder:text-stone-400 disabled:cursor-not-allowed disabled:opacity-60"
                    />

                    {touched.lastName &&
                      !errors.lastName &&
                      formData.lastName && (
                        <i className="bi bi-check-circle-fill shrink-0 text-emerald-500" />
                      )}

                  </div>

                </Field>

              </div>


              {/* =================================================
                  SECTION 02
              ================================================= */}

              <SectionTitle
                index="02"
                title="Store information"
                subtitle="Set up your seller store"
              />


              {/* STORE NAME */}

              <Field
                label="Store name"
                htmlFor="seller-store-name"
                error={
                  touched.storeName &&
                  errors.storeName
                }
                required
                counter={`${formData.storeName.length}/${LIMITS.storeName}`}
              >

                <div
                  className={inputWrapperClasses(
                    getFieldState(
                      "storeName"
                    )
                  )}
                >

                  <i className="bi bi-shop shrink-0 text-stone-400" />

                  <input
                    id="seller-store-name"
                    name="storeName"
                    type="text"
                    value={formData.storeName}
                    onChange={handleChange}
                    onBlur={handleBlur}
                    placeholder="Enter your store name"
                    autoComplete="organization"
                    maxLength={
                      LIMITS.storeName
                    }
                    minLength={
                      MIN_LIMITS.storeName
                    }
                    disabled={isBusy}
                    required
                    aria-required="true"
                    aria-invalid={
                      Boolean(
                        touched.storeName &&
                        errors.storeName
                      )
                    }
                    className="w-full bg-transparent text-sm text-seller-navy outline-none placeholder:text-stone-400 disabled:cursor-not-allowed disabled:opacity-60"
                  />

                  {touched.storeName &&
                    !errors.storeName &&
                    formData.storeName && (
                      <i className="bi bi-check-circle-fill shrink-0 text-emerald-500" />
                    )}

                </div>

                <div className="mt-1.5 flex justify-between gap-2 text-xs text-stone-400">

                  <span>
                    Choose a name customers can easily remember.
                  </span>

                  <span className="shrink-0">
                    {formData.storeName.length}/
                    {LIMITS.storeName}
                  </span>

                </div>

              </Field>


              {/* EMAIL + PHONE */}

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">

                {/* EMAIL */}

                <Field
                  label="Email address"
                  htmlFor="seller-email"
                  error={
                    touched.email &&
                    errors.email
                  }
                  required
                  counter={`${formData.email.length}/${LIMITS.email}`}
                >

                  <div
                    className={inputWrapperClasses(
                      getFieldState(
                        "email"
                      )
                    )}
                  >

                    <i className="bi bi-envelope-fill shrink-0 text-stone-400" />

                    <input
                      id="seller-email"
                      name="email"
                      type="email"
                      value={formData.email}
                      onChange={handleChange}
                      onBlur={handleBlur}
                      placeholder="seller@example.com"
                      autoComplete="email"
                      inputMode="email"
                      maxLength={
                        LIMITS.email
                      }
                      disabled={isBusy}
                      required
                      aria-required="true"
                      aria-invalid={
                        Boolean(
                          touched.email &&
                          errors.email
                        )
                      }
                      spellCheck={false}
                      className="w-full min-w-0 bg-transparent text-sm text-seller-navy outline-none placeholder:text-stone-400 disabled:cursor-not-allowed disabled:opacity-60"
                    />

                    {touched.email &&
                      !errors.email &&
                      formData.email && (
                        <i className="bi bi-check-circle-fill shrink-0 text-emerald-500" />
                      )}

                  </div>

                  <div className="mt-1.5 flex justify-end text-xs text-stone-400">
                    {formData.email.length}/
                    {LIMITS.email}
                  </div>

                </Field>


                {/* PHONE */}

                <Field
                  label="Indian mobile number"
                  htmlFor="seller-phone"
                  error={
                    touched.phone &&
                    errors.phone
                  }
                  required
                  counter={`${formData.phone.length}/10`}
                >

                  <div
                    className={`flex min-h-[48px] items-center gap-2 rounded-xl border bg-white pl-3 pr-3.5 py-3 transition-all duration-200 focus-within:ring-2 focus-within:ring-offset-0 ${
                      getFieldState(
                        "phone"
                      ) === "is-invalid"
                        ? "border-rose-300 bg-rose-50/30 focus-within:border-rose-400 focus-within:ring-rose-100"
                        : getFieldState(
                            "phone"
                          ) === "is-valid"
                          ? "border-emerald-300 bg-emerald-50/20 focus-within:border-emerald-400 focus-within:ring-emerald-100"
                          : "border-stone-200 focus-within:border-seller-gold-400 focus-within:ring-seller-gold-100"
                    }`}
                  >

                    <span className="flex shrink-0 items-center gap-1.5 border-r border-stone-200 pr-2.5 text-sm font-semibold text-seller-navy">
                      🇮🇳 +91
                    </span>

                    <input
                      id="seller-phone"
                      name="phone"
                      type="tel"
                      value={formData.phone}
                      onChange={handleChange}
                      onBlur={handleBlur}
                      placeholder="9876543210"
                      autoComplete="tel-national"
                      maxLength={
                        LIMITS.phone
                      }
                      inputMode="numeric"
                      pattern="[6-9][0-9]{9}"
                      disabled={isBusy}
                      required
                      aria-required="true"
                      aria-invalid={
                        Boolean(
                          touched.phone &&
                          errors.phone
                        )
                      }
                      className="w-full min-w-0 bg-transparent text-sm text-seller-navy outline-none placeholder:text-stone-400 disabled:cursor-not-allowed disabled:opacity-60"
                    />

                    {touched.phone &&
                      !errors.phone &&
                      formData.phone.length === 10 && (
                        <i className="bi bi-check-circle-fill shrink-0 text-emerald-500" />
                      )}

                  </div>

                  <div className="mt-1.5 flex justify-between text-xs text-stone-400">

                    <span>
                      Indian mobile numbers only.
                    </span>

                    <span>
                      {formData.phone.length}/10
                    </span>

                  </div>

                </Field>

              </div>


              {/* =================================================
                  SECTION 03
              ================================================= */}

              <SectionTitle
                index="03"
                title="Account security"
                subtitle="Protect your seller account"
              />


              {/* PASSWORD */}

              <Field
                label="Password"
                htmlFor="seller-password"
                error={
                  touched.password &&
                  errors.password
                }
                required
                counter={`${formData.password.length}/${LIMITS.password}`}
              >

                <div
                  className={inputWrapperClasses(
                    getFieldState(
                      "password"
                    )
                  )}
                >

                  <i className="bi bi-lock-fill shrink-0 text-stone-400" />

                  <input
                    id="seller-password"
                    name="password"
                    type={
                      showPassword
                        ? "text"
                        : "password"
                    }
                    value={formData.password}
                    onChange={handleChange}
                    onBlur={handleBlur}
                    placeholder="Create a strong password"
                    autoComplete="new-password"
                    maxLength={
                      LIMITS.password
                    }
                    minLength={
                      MIN_LIMITS.password
                    }
                    disabled={isBusy}
                    required
                    aria-required="true"
                    aria-invalid={
                      Boolean(
                        touched.password &&
                        errors.password
                      )
                    }
                    className="w-full min-w-0 bg-transparent text-sm text-seller-navy outline-none placeholder:text-stone-400 disabled:cursor-not-allowed disabled:opacity-60"
                  />


                  <button
                    type="button"
                    onClick={() =>
                      setShowPassword(
                        (previous) =>
                          !previous
                      )
                    }
                    disabled={isBusy}
                    aria-label={
                      showPassword
                        ? "Hide password"
                        : "Show password"
                    }
                    className="shrink-0 rounded-md p-1 text-stone-400 transition hover:bg-stone-100 hover:text-stone-600 disabled:cursor-not-allowed"
                  >

                    <i
                      className={
                        showPassword
                          ? "bi bi-eye-slash-fill"
                          : "bi bi-eye-fill"
                      }
                    />

                  </button>

                </div>


                {/* PASSWORD STRENGTH */}

                {formData.password && (

                  <div className="mt-3 rounded-xl border border-stone-100 bg-stone-50 p-3">

                    <div className="flex items-center justify-between text-xs">

                      <span className="text-stone-500">
                        Password strength
                      </span>

                      <strong className="text-seller-navy">
                        {passwordStrength.label}
                      </strong>

                    </div>


                    <div className="mt-2 flex gap-1">

                      {[1, 2, 3, 4, 5].map(
                        (bar) => (

                          <span
                            key={bar}
                            className={`h-1.5 flex-1 rounded-full transition-colors ${
                              bar <=
                              passwordStrength.score
                                ? strengthBarColor(
                                    passwordStrength.score
                                  )
                                : "bg-stone-200"
                            }`}
                          />

                        )
                      )}

                    </div>


                    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs">

                      {[
                        {
                          key: "minLength",
                          label: "8+ characters",
                        },
                        {
                          key: "uppercase",
                          label: "Uppercase",
                        },
                        {
                          key: "lowercase",
                          label: "Lowercase",
                        },
                        {
                          key: "number",
                          label: "Number",
                        },
                        {
                          key: "special",
                          label: "Special",
                        },
                      ].map((rule) => (

                        <span
                          key={rule.key}
                          className={`flex items-center gap-1.5 ${
                            passwordRules[
                              rule.key
                            ]
                              ? "text-emerald-600"
                              : "text-stone-400"
                          }`}
                        >

                          <i
                            className={
                              passwordRules[
                                rule.key
                              ]
                                ? "bi bi-check-circle-fill"
                                : "bi bi-circle"
                            }
                          />

                          {rule.label}

                        </span>

                      ))}

                    </div>

                  </div>

                )}

              </Field>


              {/* CONFIRM PASSWORD */}

              <Field
                label="Confirm password"
                htmlFor="seller-confirm-password"
                error={
                  touched.confirmPassword &&
                  errors.confirmPassword
                }
                required
                counter={`${formData.confirmPassword.length}/${LIMITS.confirmPassword}`}
              >

                <div
                  className={inputWrapperClasses(
                    getFieldState(
                      "confirmPassword"
                    )
                  )}
                >

                  <i className="bi bi-shield-lock-fill shrink-0 text-stone-400" />

                  <input
                    id="seller-confirm-password"
                    name="confirmPassword"
                    type={
                      showConfirmPassword
                        ? "text"
                        : "password"
                    }
                    value={
                      formData.confirmPassword
                    }
                    onChange={handleChange}
                    onBlur={handleBlur}
                    placeholder="Re-enter your password"
                    autoComplete="new-password"
                    maxLength={
                      LIMITS.confirmPassword
                    }
                    disabled={isBusy}
                    required
                    aria-required="true"
                    aria-invalid={
                      Boolean(
                        touched.confirmPassword &&
                        errors.confirmPassword
                      )
                    }
                    className="w-full min-w-0 bg-transparent text-sm text-seller-navy outline-none placeholder:text-stone-400 disabled:cursor-not-allowed disabled:opacity-60"
                  />


                  <button
                    type="button"
                    onClick={() =>
                      setShowConfirmPassword(
                        (previous) =>
                          !previous
                      )
                    }
                    disabled={isBusy}
                    aria-label={
                      showConfirmPassword
                        ? "Hide confirm password"
                        : "Show confirm password"
                    }
                    className="shrink-0 rounded-md p-1 text-stone-400 transition hover:bg-stone-100 hover:text-stone-600 disabled:cursor-not-allowed"
                  >

                    <i
                      className={
                        showConfirmPassword
                          ? "bi bi-eye-slash-fill"
                          : "bi bi-eye-fill"
                      }
                    />

                  </button>

                </div>

              </Field>


              {/* =================================================
                  SECTION 04
              ================================================= */}

              <SectionTitle
                index="04"
                title="Verify your account"
                subtitle="Choose how you want to receive your OTP"
              />


              {/* VERIFICATION METHODS */}

              <div
                role="radiogroup"
                aria-label="Verification method"
                aria-required="true"
                className="grid grid-cols-1 gap-3 sm:grid-cols-2"
              >

                <MethodButton
                  selected={
                    verificationMethod ===
                    "email"
                  }
                  onClick={() =>
                    handleVerificationMethodChange(
                      "email"
                    )
                  }
                  disabled={isBusy}
                  icon="bi-envelope-fill"
                  iconClass="bg-sky-50 text-sky-600"
                  title="Email"
                  subtitle={`Receive OTP at ${
                    formData.email ||
                    "your email"
                  }`}
                />


                <MethodButton
                  selected={
                    verificationMethod ===
                    "sms"
                  }
                  onClick={() =>
                    handleVerificationMethodChange(
                      "sms"
                    )
                  }
                  disabled={isBusy}
                  icon="bi-chat-left-text-fill"
                  iconClass="bg-seller-gold-50 text-seller-gold-600"
                  title="SMS"
                  subtitle="Verify using Firebase SMS"
                />


                <MethodButton
                  selected={false}
                  disabled
                  icon="bi-whatsapp"
                  iconClass="bg-emerald-50 text-emerald-500"
                  title="WhatsApp"
                  subtitle="Coming soon"
                  trailingIcon="bi-lock-fill"
                />


                <MethodButton
                  selected={
                    verificationMethod ===
                    "telegram"
                  }
                  onClick={() =>
                    handleVerificationMethodChange(
                      "telegram"
                    )
                  }
                  disabled={isBusy}
                  icon="bi-telegram"
                  iconClass="bg-sky-50 text-sky-500"
                  title="Telegram"
                  subtitle="Connect Telegram and receive OTP"
                />

              </div>


              {/* =================================================
                  TELEGRAM INSTRUCTIONS
              ================================================= */}

              {verificationMethod ===
                "telegram" &&
                !telegramLink && (

                  <div className="animate-seller-slide-down rounded-2xl border border-stone-200 bg-white p-5 motion-reduce:animate-none">

                    <div className="flex gap-3 text-sm text-stone-600">

                      <i className="bi bi-telegram mt-0.5 text-sky-500" />

                      <div>

                        <strong className="block text-seller-navy">
                          Telegram verification
                        </strong>

                        <ol className="mt-2 list-decimal space-y-1 pl-4">

                          <li>
                            Click Continue to Verification below.
                          </li>

                          <li>
                            We will generate a secure Telegram link.
                          </li>

                          <li>
                            Open the link and press{" "}
                            <b>Start</b>.
                          </li>

                          <li>
                            Your Telegram account will be connected automatically.
                          </li>

                        </ol>

                      </div>

                    </div>

                  </div>

                )}


              {/* TELEGRAM CONNECTED */}

              {verificationMethod ===
                "telegram" &&
                telegramLinked && (

                  <ConnectedBanner
                    title="Telegram connected"
                    copy="Your verification code has been sent to Telegram."
                  />

                )}


              {/* SMS VERIFIED */}

              {verificationMethod ===
                "sms" &&
                smsVerified && (

                  <ConnectedBanner
                    title="Mobile number verified"
                    copy="Your Firebase phone verification was completed successfully."
                  />

                )}


              {/* =================================================
                  TERMS
              ================================================= */}

              <div>

                <label className="flex cursor-pointer items-start gap-3 text-sm text-stone-600">

                  <input
                    type="checkbox"
                    name="terms"
                    checked={
                      formData.terms
                    }
                    onChange={
                      handleChange
                    }
                    disabled={isBusy}
                    required
                    aria-required="true"
                    className="peer sr-only"
                  />


                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-stone-300 text-transparent transition-colors peer-checked:border-seller-gold-500 peer-checked:bg-seller-gold-500 peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-seller-gold-200">

                    <i className="bi bi-check text-sm" />

                  </span>


                  <span>

                    I agree to the{" "}

                    <Link
                      to={ROUTES.terms}
                      target="_blank"
                      className="font-medium text-seller-gold-700 underline-offset-2 hover:underline"
                    >
                      Seller Terms
                    </Link>

                    {" "}and{" "}

                    <Link
                      to={ROUTES.privacy}
                      target="_blank"
                      className="font-medium text-seller-gold-700 underline-offset-2 hover:underline"
                    >
                      Privacy Policy
                    </Link>

                    <b className="text-rose-500">
                      {" "}*
                    </b>

                  </span>

                </label>


                {touched.terms &&
                  errors.terms && (

                    <small className="mt-1.5 block text-xs text-rose-600">
                      {errors.terms}
                    </small>

                  )}

              </div>


              {/* =================================================
                  SUBMIT
              ================================================= */}

              <button
                type="submit"
                disabled={
                  isBusy ||
                  telegramLinked ||
                  smsVerified
                }
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-seller-navy px-5 py-3.5 text-sm font-semibold text-white shadow-seller-button transition-all duration-200 hover:bg-seller-navy-hover hover:shadow-seller-button-hover active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
              >

                {otpSending ? (
                  <>
                    <Spinner />
                    Sending Verification...
                  </>
                ) : smsSending ? (
                  <>
                    <Spinner />
                    Sending SMS Code...
                  </>
                ) : smsVerifying ? (
                  <>
                    <Spinner />
                    Verifying Mobile...
                  </>
                ) : telegramChecking ? (
                  <>
                    <Spinner />
                    Waiting for Telegram...
                  </>
                ) : telegramLinked ? (
                  <>
                    Telegram Connected
                    <i className="bi bi-check-circle-fill" />
                  </>
                ) : smsVerified ? (
                  <>
                    Mobile Verified
                    <i className="bi bi-check-circle-fill" />
                  </>
                ) : (
                  <>
                    Continue to Verification
                    <i className="bi bi-arrow-right" />
                  </>
                )}

              </button>

            </form>


            {/* =================================================
                LOGIN
            ================================================= */}

            <div className="mt-6 flex flex-wrap items-center justify-center gap-1.5 text-sm text-stone-500">

              <span>
                Already have a seller account?
              </span>

              <Link
                to={ROUTES.login}
                className="flex items-center gap-1 font-semibold text-seller-navy transition hover:text-seller-gold-700"
              >
                Sign in
                <i className="bi bi-arrow-up-right" />
              </Link>

            </div>


            {/* =================================================
                SECURITY
            ================================================= */}

            <div className="mt-6 flex items-start gap-3 rounded-xl border border-seller-gold-200/60 bg-seller-gold-50/60 p-4">

              <i className="bi bi-shield-lock-fill mt-0.5 text-seller-gold-600" />

              <div className="text-sm">

                <strong className="block text-seller-navy">
                  Secure seller registration
                </strong>

                <span className="text-stone-500">
                  Your registration information is temporarily protected during verification.
                </span>

              </div>

            </div>


            {/* =================================================
                BACK
            ================================================= */}

            <Link
              to={ROUTES.home}
              className="mt-6 flex items-center justify-center gap-2 text-sm font-medium text-stone-400 transition hover:text-stone-600"
            >

              <i className="bi bi-arrow-left" />

              Back to store

            </Link>

          </div>

        </div>

      </section>


      {/* =====================================================
          SMS MODAL
      ===================================================== */}

      {smsModalOpen && (

        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="seller-register-sms-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-seller-navy-deep/70 p-0 backdrop-blur-sm animate-seller-fade-in motion-reduce:animate-none sm:items-center sm:p-4"
        >

          <div className="relative max-h-[94vh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-seller-gold-200/40 bg-gradient-to-b from-white to-seller-gold-50/40 p-6 shadow-seller-modal sm:max-h-[calc(100vh-2rem)] sm:rounded-3xl sm:p-8">

            {/* ACCENT */}

            <div className="absolute inset-x-0 top-0 h-1.5 rounded-t-3xl bg-gradient-to-r from-seller-gold-300 via-seller-gold-500 to-seller-gold-300" />


            {/* CLOSE */}

            <button
              type="button"
              onClick={closeSmsModal}
              disabled={
                smsSending ||
                smsVerifying
              }
              aria-label="Close SMS verification"
              className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-lg bg-stone-100 text-stone-500 transition hover:bg-stone-200 hover:text-seller-navy disabled:cursor-not-allowed disabled:opacity-60"
            >
              <i className="bi bi-x-lg" />
            </button>


            {/* HEADER */}

            <div className="pr-8 text-center">

              <div className="relative mx-auto flex h-16 w-16 items-center justify-center">

                <span className="absolute inset-0 -z-10 rounded-2xl bg-seller-gold-300/30 blur-lg" />

                <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-seller-gold-200 bg-seller-gold-50 text-2xl text-seller-gold-600 shadow-sm">

                  <i className="bi bi-phone-fill" />

                </div>

              </div>


              <span className="mt-3 block text-[11px] font-bold tracking-[0.2em] text-seller-gold-600">
                MOBILE VERIFICATION
              </span>


              <h3
                id="seller-register-sms-title"
                className="mt-1 text-xl font-semibold text-seller-navy"
              >
                Verify your mobile number
              </h3>


              <p className="mx-auto mt-2 max-w-xs text-sm text-stone-500">

                Enter the 6-digit code sent to{" "}

                <strong className="text-seller-navy">
                  +91 {formData.phone}
                </strong>

              </p>

            </div>


            {/* SUCCESS */}

            {smsSuccess && (

              <div
                role="status"
                className="mt-5 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-700"
              >

                <i className="bi bi-check-circle-fill mt-0.5" />

                <span>
                  {smsSuccess}
                </span>

              </div>

            )}


            {/* ERROR */}

            {smsError && (

              <div
                role="alert"
                className="mt-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700"
              >

                <i className="bi bi-exclamation-triangle-fill mt-0.5" />

                <span>
                  {smsError}
                </span>

              </div>

            )}


            {/* OTP */}

            <div className="mt-6">

              <label
                htmlFor="seller-sms-otp"
                className="mb-3 block text-center text-xs font-semibold text-stone-600"
              >
                Enter verification code
              </label>


              <OtpInput
                id="seller-sms-otp"
                length={LIMITS.otp}
                value={smsOtp}
                onChange={(nextValue) => {
                  setSmsOtp(nextValue);

                  if (smsError) {
                    setSmsError("");
                  }
                }}
                disabled={
                  smsVerifying
                }
                error={
                  Boolean(smsError)
                }
              />

            </div>


            {/* INVISIBLE RECAPTCHA */}

            <div
              ref={
                recaptchaContainerRef
              }
              id="seller-register-recaptcha"
              className="h-0 w-0 overflow-hidden"
              aria-hidden="true"
            />


            {/* VERIFY */}

            <button
              type="button"
              onClick={
                verifyFirebaseSmsOtp
              }
              disabled={
                smsVerifying ||
                smsSending ||
                smsOtp.length !== 6
              }
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-seller-navy px-5 py-3.5 text-sm font-semibold text-white shadow-seller-button transition-all hover:bg-seller-navy-hover hover:shadow-seller-button-hover disabled:cursor-not-allowed disabled:opacity-60"
            >

              {smsVerifying ? (
                <>
                  <Spinner />
                  Verifying...
                </>
              ) : (
                <>
                  Verify mobile number
                  <i className="bi bi-check-circle-fill" />
                </>
              )}

            </button>


            {/* RESEND */}

            <div className="mt-5 flex flex-wrap items-center justify-center gap-2 text-xs text-stone-500">

              <span>
                Didn't receive the code?
              </span>

              <button
                type="button"
                onClick={
                  resendFirebaseSmsOtp
                }
                disabled={
                  smsCooldown > 0 ||
                  smsSending ||
                  smsVerifying
                }
                className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-semibold text-seller-gold-700 transition hover:bg-seller-gold-50 hover:text-seller-gold-800 disabled:cursor-not-allowed disabled:bg-transparent disabled:text-stone-400"
              >

                {smsCooldown > 0 ? (
                  <>
                    <i className="bi bi-clock-history" />
                    Resend in {smsCooldown}s
                  </>
                ) : (
                  <>
                    <i className="bi bi-arrow-repeat" />
                    Resend OTP
                  </>
                )}

              </button>

            </div>


            {/* SECURITY */}

            <div className="mt-5 flex items-start gap-2 text-xs text-stone-400">

              <i className="bi bi-shield-check mt-0.5" />

              <span>
                Your OTP is securely verified by Firebase. The OTP itself is never sent to our server.
              </span>

            </div>


            {/* RECAPTCHA */}

            <p className="mt-3 text-center text-[11px] leading-relaxed text-stone-400">

              This site is protected by reCAPTCHA and the Google{" "}

              <a
                href="https://policies.google.com/privacy"
                target="_blank"
                rel="noopener noreferrer"
                className="underline hover:text-stone-600"
              >
                Privacy Policy
              </a>

              {" "}and{" "}

              <a
                href="https://policies.google.com/terms"
                target="_blank"
                rel="noopener noreferrer"
                className="underline hover:text-stone-600"
              >
                Terms of Service
              </a>

              {" "}apply.

            </p>

          </div>

        </div>

      )}


      {/* =====================================================
          TELEGRAM MODAL
      ===================================================== */}

      {verificationMethod ===
        "telegram" &&
        telegramLink && (

          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="seller-register-telegram-title"
            className="fixed inset-0 z-50 flex items-end justify-center bg-seller-navy-deep/70 p-0 backdrop-blur-sm animate-seller-fade-in motion-reduce:animate-none sm:items-center sm:p-4"
          >

            <div className="relative max-h-[94vh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-sky-200/50 bg-gradient-to-b from-white to-sky-50/40 p-6 shadow-seller-modal sm:max-h-[calc(100vh-2rem)] sm:rounded-3xl sm:p-8">

              {/* ACCENT */}

              <div className="absolute inset-x-0 top-0 h-1.5 rounded-t-3xl bg-gradient-to-r from-sky-300 via-sky-500 to-sky-300" />


              {/* CLOSE */}

              <button
                type="button"
                onClick={
                  closeTelegramModal
                }
                disabled={
                  telegramChecking
                }
                aria-label="Close Telegram verification"
                className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-lg bg-stone-100 text-stone-500 transition hover:bg-stone-200 hover:text-seller-navy disabled:cursor-not-allowed disabled:opacity-60"
              >
                <i className="bi bi-x-lg" />
              </button>


              {!telegramLinked ? (
                <>

                  {/* HEADER */}

                  <div className="pr-8 text-center">

                    <div className="relative mx-auto flex h-16 w-16 items-center justify-center">

                      <span className="absolute inset-0 -z-10 rounded-2xl bg-sky-300/30 blur-lg" />

                      <span className="absolute inset-0 animate-ping rounded-2xl bg-sky-300/40 motion-reduce:animate-none" />

                      <div className="relative flex h-16 w-16 items-center justify-center rounded-2xl border border-sky-200 bg-sky-50 text-2xl text-sky-500 shadow-sm">

                        <i className="bi bi-telegram" />

                      </div>

                    </div>


                    <span className="mt-3 block text-[11px] font-bold tracking-[0.2em] text-sky-600">
                      TELEGRAM VERIFICATION
                    </span>


                    <h3
                      id="seller-register-telegram-title"
                      className="mt-1 text-xl font-semibold text-seller-navy"
                    >
                      Connect your Telegram account
                    </h3>


                    <p className="mx-auto mt-2 max-w-xs text-sm text-stone-500">

                      Open Telegram, tap{" "}

                      <strong className="text-seller-navy">
                        Start
                      </strong>

                      {" "}in the SJR CROWNIA bot, then come back here.

                    </p>

                  </div>


                  {/* STEPS */}

                  <ol className="mt-5 space-y-2.5 text-sm text-stone-600">

                    <li className="flex items-start gap-2.5">

                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sky-100 text-[11px] font-bold text-sky-700">
                        1
                      </span>

                      Tap{" "}
                      <b className="mx-1">
                        Open Telegram
                      </b>{" "}
                      below.

                    </li>


                    <li className="flex items-start gap-2.5">

                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sky-100 text-[11px] font-bold text-sky-700">
                        2
                      </span>

                      Press{" "}
                      <b className="mx-1">
                        Start
                      </b>{" "}
                      in the bot chat.

                    </li>


                    <li className="flex items-start gap-2.5">

                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sky-100 text-[11px] font-bold text-sky-700">
                        3
                      </span>

                      We'll detect the connection automatically — no need to refresh.

                    </li>

                  </ol>


                  {/* OPEN TELEGRAM */}

                  <button
                    type="button"
                    onClick={
                      handleOpenTelegram
                    }
                    disabled={
                      telegramChecking
                    }
                    className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-3.5 text-sm font-semibold text-white transition hover:bg-sky-600 disabled:cursor-not-allowed disabled:opacity-60"
                  >

                    <i className="bi bi-telegram" />

                    Open Telegram

                    <i className="bi bi-box-arrow-up-right" />

                  </button>


                  {/* STATUS */}

                  <div className="mt-4 flex items-center justify-center gap-2 text-xs text-stone-500">

                    {telegramChecking ? (
                      <>
                        <Spinner className="border-stone-300 border-t-stone-600" />
                        Checking Telegram connection...
                      </>
                    ) : (
                      <>
                        <span className="relative flex h-2 w-2">

                          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-sky-400 opacity-75 motion-reduce:animate-none" />

                          <span className="relative inline-flex h-2 w-2 rounded-full bg-sky-500" />

                        </span>

                        Waiting for you to press Start in Telegram...
                      </>
                    )}

                  </div>


                  {/* CHECK */}

                  <button
                    type="button"
                    onClick={
                      handleCheckTelegram
                    }
                    disabled={
                      telegramChecking
                    }
                    className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-stone-200 px-4 py-2.5 text-sm font-medium text-stone-600 transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-60"
                  >

                    <i className="bi bi-arrow-clockwise" />

                    I pressed Start — Check Now

                  </button>


                  {/* EXPIRY */}

                  {telegramLinkExpiresAt && (

                    <small className="mt-4 flex items-center justify-center gap-1.5 text-center text-xs text-stone-400">

                      <i className="bi bi-clock" />

                      Verification link expires at{" "}

                      {new Date(
                        telegramLinkExpiresAt
                      ).toLocaleString()}

                    </small>

                  )}


                  {/* SECURITY */}

                  <p className="mt-5 flex items-start gap-2 text-xs text-stone-400">

                    <i className="bi bi-shield-check mt-0.5" />

                    <span>
                      Your OTP is delivered privately through Telegram. We never post or share anything on your account.
                    </span>

                  </p>

                </>

              ) : (

                /* TELEGRAM SUCCESS */

                <div className="py-4 text-center">

                  <div className="relative mx-auto flex h-16 w-16 items-center justify-center">

                    <span className="absolute inset-0 -z-10 rounded-full bg-emerald-300/40 blur-lg" />

                    <div className="animate-seller-check-bounce flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500 text-3xl text-white shadow-lg shadow-emerald-500/30 motion-reduce:animate-none">

                      <i className="bi bi-check-lg" />

                    </div>

                  </div>


                  <h3 className="mt-4 text-xl font-semibold text-seller-navy">
                    Telegram connected!
                  </h3>


                  <p className="mt-2 text-sm text-stone-500">
                    Your verification code has been sent to Telegram. Redirecting…
                  </p>

                </div>

              )}

            </div>

          </div>

        )}

    </main>
  );
};


/* =========================================================
   SECTION TITLE
========================================================= */

const SectionTitle = ({
  index,
  title,
  subtitle,
}) => (

  <div className="flex items-center gap-3 border-b border-stone-200 pb-3">

    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-seller-navy text-xs font-bold text-seller-gold-300">
      {index}
    </span>


    <div>

      <strong className="block text-sm font-semibold text-seller-navy">
        {title}
      </strong>

      <small className="text-xs text-stone-400">
        {subtitle}
      </small>

    </div>

  </div>
);


/* =========================================================
   FIELD
========================================================= */

const Field = ({
  label,
  htmlFor,
  children,
  error,
  required = false,
  counter,
}) => (

  <div className="min-w-0">

    <div className="mb-1.5 flex items-center justify-between gap-2">

      <label
        htmlFor={htmlFor}
        className="text-sm font-medium text-stone-700"
      >

        {label}

        {required && (
          <span
            className="ml-0.5 text-rose-500"
            aria-hidden="true"
          >
            *
          </span>
        )}

      </label>


      {counter && (
        <span className="shrink-0 text-[11px] text-stone-400">
          {counter}
        </span>
      )}

    </div>


    {children}


    {error && (

      <small
        className="mt-1.5 block text-xs leading-relaxed text-rose-600"
        role="alert"
      >
        {error}
      </small>

    )}

  </div>
);


/* =========================================================
   VERIFICATION METHOD BUTTON
========================================================= */

const MethodButton = ({
  selected,
  onClick,
  disabled,
  icon,
  iconClass,
  title,
  subtitle,
  trailingIcon,
}) => (

  <button
    type="button"
    role="radio"
    aria-checked={selected}
    onClick={onClick}
    disabled={disabled}
    className={`flex min-w-0 items-center gap-3 rounded-xl border px-4 py-3.5 text-left transition-all duration-200 disabled:cursor-not-allowed disabled:opacity-60 ${
      selected
        ? "border-seller-gold-400 bg-seller-gold-50/60 ring-1 ring-seller-gold-300 shadow-sm"
        : "border-stone-200 bg-white hover:border-stone-300 hover:shadow-sm"
    }`}
  >

    <span
      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-lg ${iconClass}`}
    >

      <i className={`bi ${icon}`} />

    </span>


    <span className="min-w-0 flex-1">

      <strong className="block text-sm font-semibold text-seller-navy">
        {title}
      </strong>

      <small className="block truncate text-xs text-stone-500">
        {subtitle}
      </small>

    </span>


    <span
      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px] ${
        selected
          ? "border-seller-gold-500 bg-seller-gold-500 text-white"
          : "border-stone-300 text-transparent"
      }`}
    >

      <i
        className={`bi ${
          trailingIcon ||
          "bi-check"
        }`}
      />

    </span>

  </button>
);


/* =========================================================
   CONNECTED BANNER
========================================================= */

const ConnectedBanner = ({
  title,
  copy,
}) => (

  <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4">

    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white">

      <i className="bi bi-check-circle-fill" />

    </div>


    <div className="text-sm">

      <strong className="block text-emerald-800">
        {title}
      </strong>

      <span className="text-emerald-700">
        {copy}
      </span>

    </div>

  </div>
);


export default SellerRegister;