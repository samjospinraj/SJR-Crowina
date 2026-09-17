
"use strict";

import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  useLocation,
  useNavigate,
} from "react-router-dom";

import "bootstrap-icons/font/bootstrap-icons.css";

import {
  RecaptchaVerifier,
  signInWithPhoneNumber,
} from "firebase/auth";

import {
  firebaseAuth,
} from "../../../../config/firebase";

import {
  useSeller,
} from "../../../../contexts/seller/SellerContext";

import "../../../../styles/seller/auth/SellerLoginOtp.css";


/* =========================================================
   CONSTANTS
========================================================= */

const PENDING_LOGIN_KEY =
  "sjr_crownia_seller_pending_login";

const FIREBASE_SMS_STARTED_KEY =
  "sjr_crownia_seller_firebase_sms_started";

const OTP_LENGTH = 6;

const SMS_RESEND_COOLDOWN_SECONDS = 60;


/* =========================================================
   COMPONENT
========================================================= */

const SellerLoginOtp = () => {

  const navigate = useNavigate();

  const location = useLocation();


  /* =======================================================
     SELLER CONTEXT
  ======================================================= */

  const {
    loginSeller,
  } = useSeller();


  /* =======================================================
     STATE
  ======================================================= */

  const [
    pendingLogin,
    setPendingLogin,
  ] = useState(null);


  const [
    otp,
    setOtp,
  ] = useState("");


  const [
    error,
    setError,
  ] = useState("");


  const [
    success,
    setSuccess,
  ] = useState("");


  const [
    verifying,
    setVerifying,
  ] = useState(false);


  const [
    resending,
    setResending,
  ] = useState(false);


  const [
    smsSending,
    setSmsSending,
  ] = useState(false);


  const [
    remainingSeconds,
    setRemainingSeconds,
  ] = useState(0);


  const [
    otpRemainingSeconds,
    setOtpRemainingSeconds,
  ] = useState(0);


  const [
    attempts,
    setAttempts,
  ] = useState(0);


  const [
    maxAttempts,
    setMaxAttempts,
  ] = useState(5);


  /* =======================================================
     FIREBASE REFS
  ======================================================= */

  const confirmationResultRef =
    useRef(null);


  const recaptchaVerifierRef =
    useRef(null);


  const smsSendingRef =
    useRef(false);


  /* =======================================================
     NORMALIZED VERIFICATION METHOD
  ======================================================= */

  const normalizedMethod =
    String(
      pendingLogin?.verificationMethod ||
      "email"
    )
      .trim()
      .toLowerCase();


  const isSms =
    normalizedMethod === "sms";


  const isTelegram =
    normalizedMethod === "telegram";


  /* =======================================================
     FIREBASE ERROR MESSAGE
  ======================================================= */

  const getFirebaseErrorMessage = useCallback(
    (firebaseError) => {

      switch (
        firebaseError?.code
      ) {

        case "auth/invalid-verification-code":

          return (
            "Invalid SMS verification code. Please check the code and try again."
          );


        case "auth/code-expired":

          return (
            "The Firebase SMS code has expired. Please request a new code."
          );


        case "auth/too-many-requests":

          return (
            "Too many SMS verification attempts. Please wait and try again later."
          );


        case "auth/quota-exceeded":

          return (
            "Firebase SMS quota has been exceeded. Please try again later."
          );


        case "auth/missing-verification-code":

          return (
            "Please enter the SMS verification code."
          );


        case "auth/invalid-phone-number":

          return (
            "The seller mobile number is not valid for Firebase SMS verification."
          );


        case "auth/captcha-check-failed":

          return (
            "reCAPTCHA verification failed. Please send the SMS again."
          );


        case "auth/network-request-failed":

          return (
            "Network error while contacting Firebase. Please check your internet connection."
          );


        case "auth/session-expired":

          return (
            "Firebase verification session expired. Please request a new SMS code."
          );


        case "auth/missing-phone-number":

          return (
            "Seller mobile number is missing."
          );


        case "auth/operation-not-allowed":

          return (
            "Firebase Phone Authentication is not enabled for this Firebase project."
          );


        default:

          return (
            firebaseError?.message ||
            "Unable to complete Firebase SMS verification."
          );

      }

    },
    []
  );


  /* =======================================================
     CLEAR RECAPTCHA
  ======================================================= */

  const clearRecaptcha =
    useCallback(() => {

      if (
        recaptchaVerifierRef.current
      ) {

        try {

          recaptchaVerifierRef.current.clear();

        } catch (recaptchaError) {

          console.warn(
            "Firebase reCAPTCHA cleanup warning:",
            recaptchaError
          );

        }

        recaptchaVerifierRef.current =
          null;

      }

    }, []);


  /* =======================================================
     GET FIREBASE RECAPTCHA VERIFIER
  ======================================================= */

  const getRecaptchaVerifier =
    useCallback(async () => {

      if (
        recaptchaVerifierRef.current
      ) {

        return (
          recaptchaVerifierRef.current
        );

      }


      const verifier =
        new RecaptchaVerifier(
          firebaseAuth,
          "seller-login-recaptcha-container",
          {

            size: "invisible",

            callback: () => {

              console.log(
                "Firebase reCAPTCHA verified."
              );

            },

            "expired-callback": () => {

              console.warn(
                "Firebase reCAPTCHA expired."
              );

              clearRecaptcha();

              setError(
                "reCAPTCHA expired. Please send the SMS OTP again."
              );

            },

          }
        );


      recaptchaVerifierRef.current =
        verifier;


      await verifier.render();


      return verifier;

    }, [
      clearRecaptcha,
    ]);


  /* =======================================================
     UPDATE BACKEND OTP TIMER
     -------------------------------------------------------
     Email / Telegram ONLY.
========================================================= */

  const updateOtpTimer =
    useCallback((expiresAt) => {

      if (!expiresAt) {

        setOtpRemainingSeconds(0);

        return;

      }


      const expires =
        new Date(
          expiresAt
        ).getTime();


      if (
        Number.isNaN(expires)
      ) {

        setOtpRemainingSeconds(0);

        return;

      }


      const remaining =
        Math.max(
          0,
          Math.ceil(
            (
              expires -
              Date.now()
            ) / 1000
          )
        );


      setOtpRemainingSeconds(
        remaining
      );

    }, []);


  /* =======================================================
     UPDATE RESEND TIMER
========================================================= */

  const updateResendTimer =
    useCallback((allowedAt) => {

      if (!allowedAt) {

        setRemainingSeconds(0);

        return;

      }


      const allowed =
        new Date(
          allowedAt
        ).getTime();


      if (
        Number.isNaN(allowed)
      ) {

        setRemainingSeconds(0);

        return;

      }


      const remaining =
        Math.max(
          0,
          Math.ceil(
            (
              allowed -
              Date.now()
            ) / 1000
          )
        );


      setRemainingSeconds(
        remaining
      );

    }, []);


  /* =======================================================
     LOAD PENDING LOGIN SESSION
========================================================= */

  useEffect(() => {

    try {

      const stored =
        sessionStorage.getItem(
          PENDING_LOGIN_KEY
        );


      if (!stored) {

        navigate(
          "/seller/login",
          {
            replace: true,
          }
        );

        return;

      }


      const parsed =
        JSON.parse(
          stored
        );


      if (
        !parsed?.sellerId ||
        !parsed?.email ||
        !parsed?.verificationMethod
      ) {

        sessionStorage.removeItem(
          PENDING_LOGIN_KEY
        );

        sessionStorage.removeItem(
          FIREBASE_SMS_STARTED_KEY
        );


        navigate(
          "/seller/login",
          {
            replace: true,
          }
        );

        return;

      }


      setPendingLogin(
        parsed
      );


      setMaxAttempts(
        Number(
          parsed.maxAttempts
        ) || 5
      );


      /* ================================================
         EMAIL / TELEGRAM OTP EXPIRY
      ================================================ */

      if (
        parsed.otpExpiresAt
      ) {

        updateOtpTimer(
          parsed.otpExpiresAt
        );

      } else {

        setOtpRemainingSeconds(0);

      }


      /* ================================================
         EMAIL / TELEGRAM RESEND
      ================================================ */

      if (
        parsed.resendAllowedAt
      ) {

        updateResendTimer(
          parsed.resendAllowedAt
        );

      }


      /* ================================================
         FIREBASE SMS RESEND
      ================================================ */

      if (
        String(
          parsed.verificationMethod
        )
          .trim()
          .toLowerCase() === "sms" &&
        parsed.firebaseSmsResendAllowedAt
      ) {

        updateResendTimer(
          parsed.firebaseSmsResendAllowedAt
        );

      }

    } catch (loadError) {

      console.error(
        "Pending seller login load error:",
        loadError
      );


      sessionStorage.removeItem(
        PENDING_LOGIN_KEY
      );

      sessionStorage.removeItem(
        FIREBASE_SMS_STARTED_KEY
      );


      navigate(
        "/seller/login",
        {
          replace: true,
        }
      );

    }

  }, [
    navigate,
    updateOtpTimer,
    updateResendTimer,
  ]);


  /* =======================================================
     COUNTDOWN TIMER
========================================================= */

  useEffect(() => {

    if (
      !pendingLogin
    ) {

      return undefined;

    }


    const timer =
      setInterval(() => {

        /* ================================================
           SMS

           Firebase controls SMS verification.
           Backend OTP expiry is NOT used.
        ================================================ */

        if (isSms) {

          if (
            pendingLogin.firebaseSmsResendAllowedAt
          ) {

            updateResendTimer(
              pendingLogin.firebaseSmsResendAllowedAt
            );

          } else {

            setRemainingSeconds(0);

          }

          return;

        }


        /* ================================================
           EMAIL / TELEGRAM OTP EXPIRY
        ================================================ */

        if (
          pendingLogin.otpExpiresAt
        ) {

          updateOtpTimer(
            pendingLogin.otpExpiresAt
          );

        }


        /* ================================================
           EMAIL / TELEGRAM RESEND
        ================================================ */

        if (
          pendingLogin.resendAllowedAt
        ) {

          updateResendTimer(
            pendingLogin.resendAllowedAt
          );

        }

      }, 1000);


    return () => {

      clearInterval(
        timer
      );

    };

  }, [
    pendingLogin,
    isSms,
    updateOtpTimer,
    updateResendTimer,
  ]);


  /* =======================================================
     FORMAT TIME
========================================================= */

  const formatSeconds = (
    seconds
  ) => {

    const minutes =
      Math.floor(
        seconds / 60
      );


    const remaining =
      seconds % 60;


    return (
      `${String(minutes).padStart(2, "0")}:` +
      `${String(remaining).padStart(2, "0")}`
    );

  };


  /* =======================================================
     MASK EMAIL
========================================================= */

  const displayEmail =
    pendingLogin?.email || "";


  const maskedEmail =
    displayEmail.replace(
      /^(.{2})(.*)(@.*)$/,
      (
        _match,
        first,
        middle,
        domain
      ) => {

        return (
          `${first}` +
          `${"*".repeat(
            Math.min(
              middle.length,
              5
            )
          )}` +
          `${domain}`
        );

      }
    );


  /* =======================================================
     MASK PHONE
========================================================= */

  const maskPhone = (
    phone
  ) => {

    const value =
      String(
        phone || ""
      ).trim();


    if (!value) {

      return "your mobile number";

    }


    const digits =
      value.replace(
        /\D/g,
        ""
      );


    if (
      digits.length < 7
    ) {

      return value;

    }


    /* ================================================
       Indian E.164 number

       +919876543210
       ↓
       +91 ******3210
    ================================================ */

    if (
      value.startsWith("+91") &&
      digits.length >= 10
    ) {

      return (
        `+91 ******${digits.slice(-4)}`
      );

    }


    return (
      `${value.slice(0, 3)}******${digits.slice(-4)}`
    );

  };


  /* =======================================================
     START FIREBASE SMS
========================================================= */

  const startFirebaseSms =
    useCallback(async ({
      resend = false,
    } = {}) => {

      if (
        smsSendingRef.current
      ) {

        return false;

      }


      if (
        !pendingLogin
      ) {

        setError(
          "Login session expired. Please login again."
        );

        return false;

      }


      if (
        !isSms
      ) {

        return false;

      }


      if (
        pendingLogin.firebasePhoneAuth !== true
      ) {

        setError(
          "Firebase SMS authentication is not enabled for this login."
        );

        return false;

      }


      const phoneNumber =
        String(
          pendingLogin.firebasePhoneNumber ||
          ""
        ).trim();


      if (!phoneNumber) {

        setError(
          "Firebase phone number is missing. Please login again."
        );

        return false;

      }


      /* ===================================================
         RESEND COOLDOWN
      =================================================== */

      if (
        resend &&
        remainingSeconds > 0
      ) {

        setError(
          `Please wait ${remainingSeconds} seconds before requesting another SMS.`
        );

        return false;

      }


      try {

        smsSendingRef.current =
          true;

        setSmsSending(true);

        if (resend) {

          setResending(true);

        }

        setError("");

        setSuccess("");


        /* =================================================
           CLEAR PREVIOUS FIREBASE VERIFICATION SESSION
        ================================================= */

        if (resend) {

          confirmationResultRef.current =
            null;

          clearRecaptcha();

        }


        /* =================================================
           GET reCAPTCHA
        ================================================= */

        const appVerifier =
          await getRecaptchaVerifier();


        /* =================================================
           SEND FIREBASE SMS
        ================================================= */

        console.log(
          "Sending Firebase SMS to:",
          phoneNumber
        );


        const confirmationResult =
          await signInWithPhoneNumber(
            firebaseAuth,
            phoneNumber,
            appVerifier
          );


        /* =================================================
           STORE CONFIRMATION RESULT

           NEVER store this in sessionStorage.
        ================================================= */

        confirmationResultRef.current =
          confirmationResult;


        /* =================================================
           FIREBASE RESEND COOLDOWN
        ================================================= */

        const resendAllowedAt =
          new Date(
            Date.now() +
            (
              SMS_RESEND_COOLDOWN_SECONDS *
              1000
            )
          ).toISOString();


        const updatedLogin = {

          ...pendingLogin,

          firebaseSmsSentAt:
            new Date().toISOString(),

          firebaseSmsResendAllowedAt:
            resendAllowedAt,

          firebaseSmsStarted:
            true,

        };


        setPendingLogin(
          updatedLogin
        );


        sessionStorage.setItem(
          PENDING_LOGIN_KEY,
          JSON.stringify(
            updatedLogin
          )
        );


        sessionStorage.setItem(
          FIREBASE_SMS_STARTED_KEY,
          String(
            pendingLogin.loginId
          )
        );


        setRemainingSeconds(
          SMS_RESEND_COOLDOWN_SECONDS
        );


        setOtp("");

        setAttempts(0);


        setSuccess(
          resend
            ? "A new Firebase SMS verification code has been sent."
            : "Firebase SMS verification code sent to your mobile number."
        );


        return true;

      } catch (firebaseError) {

        console.error(
          "Firebase SMS send error:",
          firebaseError
        );


        confirmationResultRef.current =
          null;


        clearRecaptcha();


        /* ==============================================
           Allow initial SMS retry
        ============================================== */

        if (
          !resend &&
          pendingLogin?.loginId
        ) {

          sessionStorage.removeItem(
            FIREBASE_SMS_STARTED_KEY
          );

        }


        setError(
          getFirebaseErrorMessage(
            firebaseError
          )
        );


        return false;

      } finally {

        smsSendingRef.current =
          false;

        setSmsSending(false);

        setResending(false);

      }

    }, [
      pendingLogin,
      isSms,
      remainingSeconds,
      clearRecaptcha,
      getRecaptchaVerifier,
      getFirebaseErrorMessage,
    ]);


  /* =======================================================
     AUTO START FIREBASE SMS
========================================================= */

  useEffect(() => {

    if (
      !pendingLogin ||
      !isSms
    ) {

      return;

    }


    if (
      pendingLogin.firebasePhoneAuth !== true
    ) {

      setError(
        "Firebase SMS authentication is not enabled for this login."
      );

      return;

    }


    if (
      !pendingLogin.firebasePhoneNumber
    ) {

      setError(
        "Seller mobile number is missing for Firebase verification."
      );

      return;

    }


    const alreadyStarted =
      sessionStorage.getItem(
        FIREBASE_SMS_STARTED_KEY
      );


    if (
      alreadyStarted ===
      String(
        pendingLogin.loginId
      )
    ) {

      return;

    }


    /*
      Mark before sending to prevent duplicate
      React StrictMode calls.
    */

    sessionStorage.setItem(
      FIREBASE_SMS_STARTED_KEY,
      String(
        pendingLogin.loginId
      )
    );


    startFirebaseSms({
      resend: false,
    });

  }, [
    pendingLogin,
    isSms,
    startFirebaseSms,
  ]);


  /* =======================================================
     OTP INPUT CHANGE
========================================================= */

  const handleOtpChange = (
    event
  ) => {

    const value =
      event.target.value
        .replace(
          /\D/g,
          ""
        )
        .slice(
          0,
          OTP_LENGTH
        );


    setOtp(
      value
    );


    if (error) {

      setError("");

    }


    if (success) {

      setSuccess("");

    }

  };


  /* =======================================================
     VERIFY OTP
========================================================= */

  const handleVerify = async (
    event
  ) => {

    event.preventDefault();


    if (
      verifying
    ) {

      return;

    }


    setError("");

    setSuccess("");


    /* =====================================================
       SESSION CHECK
    ===================================================== */

    if (!pendingLogin) {

      setError(
        "Login session expired. Please login again."
      );

      return;

    }


    /* =====================================================
       OTP FORMAT
    ===================================================== */

    if (
      !/^\d{6}$/.test(
        otp
      )
    ) {

      setError(
        "Please enter the 6-digit OTP."
      );

      return;

    }


    /* =====================================================
       EMAIL / TELEGRAM EXPIRY

       SMS does NOT use backend OTP expiry.
    ===================================================== */

    if (
      !isSms &&
      otpRemainingSeconds <= 0
    ) {

      setError(
        "OTP has expired. Please request a new OTP."
      );

      return;

    }


    /* =====================================================
       FIREBASE SMS SESSION
    ===================================================== */

    if (
      isSms &&
      !confirmationResultRef.current
    ) {

      setError(
        "Firebase SMS verification session is not available. Please request a new SMS code."
      );

      return;

    }


    try {

      setVerifying(true);


      let requestBody = null;


      /* ===================================================
         FIREBASE SMS
      =================================================== */

      if (isSms) {

        try {

          const confirmationResult =
            confirmationResultRef.current;


          if (
            !confirmationResult
          ) {

            throw new Error(
              "Firebase verification session is not available."
            );

          }


          /* ==============================================
             VERIFY SMS CODE WITH FIREBASE
          ============================================== */

          const firebaseResult =
            await confirmationResult.confirm(
              otp
            );


          if (
            !firebaseResult?.user
          ) {

            throw new Error(
              "Firebase user was not returned after SMS verification."
            );

          }


          /* ==============================================
             GET FRESH FIREBASE ID TOKEN
          ============================================== */

          const firebaseIdToken =
            await firebaseResult.user.getIdToken(
              true
            );


          if (
            !firebaseIdToken
          ) {

            throw new Error(
              "Firebase ID token was not received."
            );

          }


          /* ==============================================
             BACKEND VERIFICATION
          ============================================== */

          requestBody = {

            sellerId:
              pendingLogin.sellerId,

            email:
              pendingLogin.email,

            verificationMethod:
              "sms",

            firebaseIdToken,

          };

        } catch (firebaseVerifyError) {

          console.error(
            "Firebase SMS OTP verification error:",
            firebaseVerifyError
          );


          /* ==============================================
             Firebase code expired
          ============================================== */

          if (
            firebaseVerifyError?.code ===
            "auth/code-expired"
          ) {

            confirmationResultRef.current =
              null;

            clearRecaptcha();

          }


          throw firebaseVerifyError;

        }

      }


      /* ===================================================
         EMAIL / TELEGRAM
      =================================================== */

      else {

        requestBody = {

          sellerId:
            pendingLogin.sellerId,

          email:
            pendingLogin.email,

          otp,

          verificationMethod:
            pendingLogin.verificationMethod,

        };

      }


      /* ===================================================
         BACKEND REQUEST
      =================================================== */

      const response =
        await fetch(
          "/api/seller/login/verify-otp",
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
                requestBody
              ),

          }
        );


      /* ===================================================
         RESPONSE JSON
      =================================================== */

      let data = null;


      try {

        data =
          await response.json();

      } catch {

        data = null;

      }


      /* ===================================================
         BACKEND HTTP ERROR
      =================================================== */

      if (
        !response.ok
      ) {

        const backendError =
          new Error(
            data?.message ||
            "OTP verification failed."
          );


        backendError.code =
          data?.code;


        backendError.data =
          data;


        throw backendError;

      }


      /* ===================================================
         SUCCESS CHECK
      =================================================== */

      if (
        data?.success !== true
      ) {

        throw new Error(
          data?.message ||
          "OTP verification failed."
        );

      }


      /* ===================================================
         JWT CHECK
      =================================================== */

      if (
        !data.token
      ) {

        throw new Error(
          "Authentication token was not received from the server."
        );

      }


      /* ===================================================
         SELLER CHECK
      =================================================== */

      if (
        !data.seller
      ) {

        throw new Error(
          "Seller information was not received from the server."
        );

      }


      /* ===================================================
         ROLE CHECK
      =================================================== */

      const role =
        String(
          data.seller.role || ""
        )
          .trim()
          .toLowerCase();


      if (
        ![
          "seller",
          "admin",
          "super_admin",
        ].includes(role)
      ) {

        throw new Error(
          "This account does not have seller portal access."
        );

      }


      /* ===================================================
         SELLER ID CHECK
      =================================================== */

      const sellerId =
        data.seller.id ||
        data.seller._id ||
        data.seller.sellerId;


      if (!sellerId) {

        throw new Error(
          "Seller account ID was not received."
        );

      }


      /* ===================================================
         CREATE AUTHENTICATED SELLER SESSION
      =================================================== */

      const contextResult =
        await Promise.resolve(
          loginSeller(
            data.seller,
            data.token
          )
        );


      if (
        contextResult &&
        contextResult.success === false
      ) {

        throw new Error(
          contextResult.message ||
          "Unable to create seller session."
        );

      }


      /* ===================================================
         REMOVE TEMP LOGIN DATA
      =================================================== */

      sessionStorage.removeItem(
        PENDING_LOGIN_KEY
      );


      sessionStorage.removeItem(
        FIREBASE_SMS_STARTED_KEY
      );


      confirmationResultRef.current =
        null;


      clearRecaptcha();


      /* ===================================================
         SUCCESS
      =================================================== */

      setSuccess(
        "OTP verified successfully. Redirecting..."
      );


      /* ===================================================
         REDIRECT
      =================================================== */

      const from =
        location.state?.from;


      setTimeout(() => {

        if (
          from?.pathname &&
          from.pathname !==
            "/seller/login" &&
          from.pathname !==
            "/seller/login/verify-otp"
        ) {

          navigate(
            `${from.pathname}` +
            `${from.search || ""}` +
            `${from.hash || ""}`,
            {
              replace: true,
            }
          );

          return;

        }


        navigate(
          data.redirectTo ||
          "/seller/dashboard",
          {
            replace: true,
          }
        );

      }, 400);

    } catch (verifyError) {

      console.error(
        "Seller OTP verification error:",
        verifyError
      );


      /* ===================================================
         FIREBASE ERROR
      =================================================== */

      if (
        String(
          verifyError?.code ||
          ""
        ).startsWith(
          "auth/"
        )
      ) {

        setError(
          getFirebaseErrorMessage(
            verifyError
          )
        );

        return;

      }


      /* ===================================================
         BACKEND ERROR
      =================================================== */

      switch (
        verifyError?.code
      ) {

        case "INVALID_OTP":

          setAttempts(
            Number(
              verifyError.data?.attempts
            ) || 0
          );


          setMaxAttempts(
            Number(
              verifyError.data?.maxAttempts
            ) || 5
          );


          setError(
            verifyError.message ||
            "Invalid OTP."
          );

          break;


        case "OTP_MAX_ATTEMPTS":

        case "OTP_LOCKED":

          setError(
            verifyError.message ||
            "Too many incorrect attempts. Please try again later."
          );

          break;


        case "OTP_EXPIRED":

          setError(
            "OTP has expired. Please request a new OTP."
          );

          break;


        case "LOGIN_SESSION_EXPIRED":

          sessionStorage.removeItem(
            PENDING_LOGIN_KEY
          );

          sessionStorage.removeItem(
            FIREBASE_SMS_STARTED_KEY
          );


          confirmationResultRef.current =
            null;


          setError(
            "Login session expired. Please login again."
          );

          break;


        case "SELLER_SESSION_MISMATCH":

        case "EMAIL_SESSION_MISMATCH":

        case "VERIFICATION_METHOD_MISMATCH":

          setError(
            verifyError.message ||
            "Invalid login verification session."
          );

          break;


        case "FIREBASE_ID_TOKEN_REQUIRED":

        case "FIREBASE_ID_TOKEN_INVALID":

        case "FIREBASE_PHONE_PROVIDER_REQUIRED":

        case "FIREBASE_PHONE_NOT_FOUND":

        case "FIREBASE_PHONE_INVALID":

        case "FIREBASE_PHONE_MISMATCH":

          setError(
            verifyError.message ||
            "Firebase phone verification failed."
          );

          break;


        default:

          setError(
            verifyError?.message ||
            "Unable to verify OTP. Please try again."
          );

      }

    } finally {

      setVerifying(false);

    }

  };


  /* =======================================================
     RESEND
========================================================= */

  const handleResend = async () => {

    if (
      resending ||
      verifying ||
      smsSending
    ) {

      return;

    }


    if (
      !pendingLogin
    ) {

      setError(
        "Login session expired. Please login again."
      );

      return;

    }


    /* =====================================================
       SMS

       Firebase owns SMS sending.

       DO NOT call:
       /api/seller/login/resend-otp
    ===================================================== */

    if (isSms) {

      if (
        remainingSeconds > 0
      ) {

        setError(
          `Please wait ${remainingSeconds} seconds before requesting another SMS.`
        );

        return;

      }


      await startFirebaseSms({
        resend: true,
      });


      return;

    }


    /* =====================================================
       EMAIL / TELEGRAM
    ===================================================== */

    if (
      remainingSeconds > 0
    ) {

      setError(
        `Please wait ${remainingSeconds} seconds before requesting another OTP.`
      );

      return;

    }


    try {

      setResending(true);

      setError("");

      setSuccess("");


      const response =
        await fetch(
          "/api/seller/login/resend-otp",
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
              JSON.stringify({}),

          }
        );


      let data = null;


      try {

        data =
          await response.json();

      } catch {

        data = null;

      }


      if (
        !response.ok
      ) {

        const resendError =
          new Error(
            data?.message ||
            "Unable to resend OTP."
          );


        resendError.code =
          data?.code;


        resendError.data =
          data;


        throw resendError;

      }


      if (
        data?.success !== true
      ) {

        throw new Error(
          data?.message ||
          "Unable to resend OTP."
        );

      }


      /* ===================================================
         UPDATE LOGIN SESSION
      =================================================== */

      const updatedLogin = {

        ...pendingLogin,

        otpExpiresIn:
          data.otpExpiresIn ??
          pendingLogin.otpExpiresIn,

        otpExpiresAt:
          data.otpExpiresAt ??
          pendingLogin.otpExpiresAt,

        resendCooldown:
          data.resendCooldown ??
          pendingLogin.resendCooldown,

        resendAllowedAt:
          data.resendAllowedAt ??
          pendingLogin.resendAllowedAt,

      };


      setPendingLogin(
        updatedLogin
      );


      sessionStorage.setItem(
        PENDING_LOGIN_KEY,
        JSON.stringify(
          updatedLogin
        )
      );


      if (
        data.otpExpiresAt
      ) {

        updateOtpTimer(
          data.otpExpiresAt
        );

      }


      if (
        data.resendAllowedAt
      ) {

        updateResendTimer(
          data.resendAllowedAt
        );

      }


      setOtp("");

      setAttempts(0);


      setSuccess(
        isTelegram
          ? "A new Telegram OTP has been sent."
          : "A new Email OTP has been sent."
      );

    } catch (resendError) {

      console.error(
        "Seller OTP resend error:",
        resendError
      );


      if (
        resendError?.code ===
        "OTP_RESEND_COOLDOWN"
      ) {

        if (
          resendError.data?.resendAllowedAt
        ) {

          const updatedLogin = {

            ...pendingLogin,

            resendAllowedAt:
              resendError.data
                .resendAllowedAt,

          };


          setPendingLogin(
            updatedLogin
          );


          sessionStorage.setItem(
            PENDING_LOGIN_KEY,
            JSON.stringify(
              updatedLogin
            )
          );


          updateResendTimer(
            resendError.data
              .resendAllowedAt
          );

        }


        setError(
          resendError.message ||
          "Please wait before requesting another OTP."
        );

        return;

      }


      if (
        resendError?.code ===
        "OTP_LOCKED"
      ) {

        setError(
          resendError.message ||
          "OTP verification is temporarily locked."
        );

        return;

      }


      if (
        resendError?.code ===
        "LOGIN_SESSION_EXPIRED"
      ) {

        sessionStorage.removeItem(
          PENDING_LOGIN_KEY
        );

        sessionStorage.removeItem(
          FIREBASE_SMS_STARTED_KEY
        );


        setError(
          "Login session expired. Please login again."
        );

        return;

      }


      setError(
        resendError?.message ||
        "Unable to resend OTP."
      );

    } finally {

      setResending(false);

    }

  };


  /* =======================================================
     BACK TO LOGIN
========================================================= */

  const handleBackToLogin = () => {

    if (
      verifying ||
      resending ||
      smsSending
    ) {

      return;

    }


    sessionStorage.removeItem(
      PENDING_LOGIN_KEY
    );


    sessionStorage.removeItem(
      FIREBASE_SMS_STARTED_KEY
    );


    confirmationResultRef.current =
      null;


    clearRecaptcha();


    navigate(
      "/seller/login",
      {
        replace: true,
      }
    );

  };


  /* =======================================================
     FIREBASE CLEANUP
========================================================= */

  useEffect(() => {

    return () => {

      confirmationResultRef.current =
        null;

      clearRecaptcha();

    };

  }, [
    clearRecaptcha,
  ]);


  /* =======================================================
     NO SESSION
========================================================= */

  if (
    !pendingLogin
  ) {

    return (

      <main className="seller-login-otp-page">

        <section className="seller-login-otp-card">

          <div className="seller-login-otp-icon">

            <i className="bi bi-shield-lock-fill" />

          </div>


          <h1>
            Login Session Expired
          </h1>


          <p>
            Please login again to continue.
          </p>


          <button
            type="button"
            onClick={handleBackToLogin}
          >
            Back to Login
          </button>

        </section>

      </main>

    );

  }


  /* =======================================================
     DISPLAY METHOD
========================================================= */

  const methodLabel =
    isSms
      ? "SMS"
      : isTelegram
        ? "Telegram"
        : "Email";


  const methodIcon =
    isSms
      ? "bi bi-phone-fill"
      : isTelegram
        ? "bi bi-telegram"
        : "bi bi-envelope-fill";


  const destinationValue =
    isSms
      ? maskPhone(
          pendingLogin.firebasePhoneNumber
        )
      : isTelegram
        ? "Your linked Telegram account"
        : maskedEmail;


  const destinationClass =
    isSms
      ? "sms"
      : isTelegram
        ? "telegram"
        : "email";


  /* =======================================================
     SMS READY STATE
========================================================= */

  const firebaseSmsReady =
    isSms &&
    pendingLogin.firebasePhoneAuth === true &&
    Boolean(
      pendingLogin.firebasePhoneNumber
    );


  /* =======================================================
     PAGE
========================================================= */

  return (

    <main className="seller-login-otp-page">

      {/* =================================================
          BACKGROUND
      ================================================= */}

      <div
        className="seller-login-otp-background"
        aria-hidden="true"
      >

        <div className="seller-login-otp-circle-one" />

        <div className="seller-login-otp-circle-two" />

      </div>


      {/* =================================================
          CARD
      ================================================= */}

      <section
        className="seller-login-otp-card"
        aria-label="Seller login OTP verification"
      >

        {/* =================================================
            BRAND
        ================================================= */}

        <div className="seller-login-otp-brand">

          <div className="seller-login-otp-brand-icon">

            <i className="bi bi-crown-fill" />

          </div>


          <div>

            <strong>
              SJR CROWNIA
            </strong>

            <span>
              SELLER PORTAL
            </span>

          </div>

        </div>


        {/* =================================================
            HEADER
        ================================================= */}

        <div className="seller-login-otp-header">

          <div className="seller-login-otp-main-icon">

            <i className="bi bi-shield-check" />

          </div>


          <span>
            SECURITY VERIFICATION
          </span>


          <h1>
            Verify Your Login
          </h1>


          <p>

            Enter the 6-digit verification code sent
            via{" "}

            <strong>
              {methodLabel}
            </strong>.

          </p>

        </div>


        {/* =================================================
            DESTINATION
        ================================================= */}

        <div
          className={
            `seller-login-otp-destination ${destinationClass}`
          }
        >

          <i
            className={
              methodIcon
            }
          />


          <div>

            <small>
              Verification via
            </small>


            <strong>
              {methodLabel}
            </strong>


            <span>
              {destinationValue}
            </span>

          </div>

        </div>


        {/* =================================================
            SMS STATUS
        ================================================= */}

        {isSms && (

          <div
            className={
              `seller-login-otp-alert ${
                firebaseSmsReady
                  ? "success"
                  : "error"
              }`
            }
            role={
              firebaseSmsReady
                ? "status"
                : "alert"
            }
          >

            <i
              className={
                firebaseSmsReady
                  ? "bi bi-phone-fill"
                  : "bi bi-exclamation-triangle-fill"
              }
            />


            <span>

              {firebaseSmsReady

                ? "Firebase SMS verification is active. Enter the 6-digit code received on your mobile."

                : "Firebase SMS verification is not available for this login session."
              }

            </span>

          </div>

        )}


        {/* =================================================
            ERROR
        ================================================= */}

        {error && (

          <div
            className="seller-login-otp-alert error"
            role="alert"
          >

            <i className="bi bi-exclamation-triangle-fill" />

            <span>
              {error}
            </span>

          </div>

        )}


        {/* =================================================
            SUCCESS
        ================================================= */}

        {success && !isSms && (

          <div
            className="seller-login-otp-alert success"
            role="status"
          >

            <i className="bi bi-check-circle-fill" />

            <span>
              {success}
            </span>

          </div>

        )}


        {/* =================================================
            FORM
        ================================================= */}

        <form
          className="seller-login-otp-form"
          onSubmit={
            handleVerify
          }
          noValidate
        >

          <label
            htmlFor="seller-login-otp"
          >
            Enter 6-digit verification code
          </label>


          <div
            className="seller-login-otp-input-wrapper"
          >

            <i className="bi bi-key-fill" />


            <input
              id="seller-login-otp"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              value={otp}
              onChange={
                handleOtpChange
              }
              placeholder="000000"
              maxLength={
                OTP_LENGTH
              }
              disabled={
                verifying ||
                (
                  isSms
                    ? (
                        !firebaseSmsReady ||
                        !confirmationResultRef.current
                      )
                    : otpRemainingSeconds <= 0
                )
              }
              autoFocus
              aria-label="Enter 6 digit OTP"
            />

          </div>


          {/* =================================================
              TIMER
          ================================================= */}

          <div
            className="seller-login-otp-timer"
          >

            {isSms ? (

              remainingSeconds > 0 ? (

                <span>

                  <i className="bi bi-clock" />

                  New SMS available in{" "}

                  <strong>
                    {remainingSeconds}s
                  </strong>

                </span>

              ) : (

                <span>

                  <i className="bi bi-check-circle" />

                  You can request a new SMS code.

                </span>

              )

            ) : (

              otpRemainingSeconds > 0 ? (

                <span>

                  <i className="bi bi-clock" />

                  OTP expires in{" "}

                  <strong>
                    {
                      formatSeconds(
                        otpRemainingSeconds
                      )
                    }
                  </strong>

                </span>

              ) : (

                <span className="expired">

                  <i className="bi bi-clock-history" />

                  OTP expired

                </span>

              )

            )}

          </div>


          {/* =================================================
              ATTEMPTS
          ================================================= */}

          {!isSms &&
            attempts > 0 && (

              <div
                className="seller-login-otp-attempts"
              >

                <i
                  className="bi bi-info-circle-fill"
                />


                <span>

                  Attempts used:

                  {" "}

                  <strong>
                    {attempts}
                  </strong>

                  {" / "}

                  <strong>
                    {maxAttempts}
                  </strong>

                </span>

              </div>

            )}


          {/* =================================================
              VERIFY BUTTON
          ================================================= */}

          <button
            type="submit"
            className="seller-login-otp-submit"
            disabled={
              verifying ||
              otp.length !== OTP_LENGTH ||
              (
                isSms
                  ? (
                      !firebaseSmsReady ||
                      !confirmationResultRef.current
                    )
                  : otpRemainingSeconds <= 0
              )
            }
          >

            {verifying ? (

              <>

                <span
                  className="seller-login-otp-spinner"
                />

                <span>
                  Verifying...
                </span>

              </>

            ) : (

              <>

                <span>
                  Verify & Continue
                </span>

                <i
                  className="bi bi-arrow-right"
                />

              </>

            )}

          </button>

        </form>


        {/* =================================================
            INVISIBLE FIREBASE reCAPTCHA
        ================================================= */}

        <div
          id="seller-login-recaptcha-container"
          aria-hidden="true"
        />


        {/* =================================================
            RESEND
        ================================================= */}

        <div
          className="seller-login-otp-resend"
        >

          <span>
            Didn't receive the code?
          </span>


          {remainingSeconds > 0 ? (

            <span
              className="resend-countdown"
            >

              Resend in{" "}

              <strong>
                {remainingSeconds}s
              </strong>

            </span>

          ) : (

            <button
              type="button"
              onClick={
                handleResend
              }
              disabled={
                resending ||
                verifying ||
                smsSending ||
                (
                  isSms &&
                  !firebaseSmsReady
                )
              }
            >

              {resending ||
              smsSending ? (

                "Sending..."

              ) : (

                isSms
                  ? "Resend SMS"
                  : "Resend OTP"

              )}

            </button>

          )}

        </div>


        {/* =================================================
            BACK TO LOGIN
        ================================================= */}

        <button
          type="button"
          className="seller-login-otp-back"
          onClick={
            handleBackToLogin
          }
          disabled={
            verifying ||
            resending ||
            smsSending
          }
        >

          <i
            className="bi bi-arrow-left"
          />

          Back to Login

        </button>


        {/* =================================================
            SECURITY
        ================================================= */}

        <div
          className="seller-login-otp-security"
        >

          <i
            className="bi bi-shield-lock-fill"
          />


          <div>

            <strong>
              Secure Verification
            </strong>

            <span>
              Never share your verification code with anyone.
            </span>

          </div>

        </div>

      </section>

    </main>

  );

};


export default SellerLoginOtp;