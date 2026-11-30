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

import sellerAuthApi from "../../../../api/seller/sellerAuthApi";

import "../../../../styles/seller/auth/SellerRegister.css";

/* =========================================================
   SJR CROWNIA
   SELLER REGISTER
   FILE: src/pages/seller/auth/SellerRegister.jsx

   ✅ FIXED INPUT RINGS & BACKGROUNDS
   ✅ INVISIBLE + HIDDEN reCAPTCHA (fixed forced challenge popup)
   ✅ FIXED "reCAPTCHA has already been rendered" on resend
========================================================= */

const LOGO_SRC = "/images/sjr-crownia.png";

export const SELLER_PENDING_REGISTRATION_KEY = "sjr_crownia_seller_pending_registration";
export const SELLER_SMS_REGISTRATION_KEY = "sjr_crownia_seller_sms_registration";

const ROUTES = {
  dashboard: "/seller/dashboard",
  otp: "/seller/register/verify-otp",
  login: "/seller/login",
  terms: "/seller/terms",
  privacy: "/privacy",
  home: "/",
};

const LIMITS = {
  firstName: 50, lastName: 50, storeName: 100, email: 150, phone: 10, password: 64, confirmPassword: 64, otp: 6,
};

const MIN_LIMITS = {
  firstName: 2, lastName: 2, storeName: 3, password: 8,
};

const VERIFICATION_METHODS = ["email", "sms", "telegram"];

const REGEX = {
  firstName: /^[A-Za-z][A-Za-z\s'-]*$/,
  lastName: /^[A-Za-z][A-Za-z\s'-]*$/,
  storeName: /^[A-Za-z0-9][A-Za-z0-9\s&.'-]*$/,
  email: /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/,
  indianPhone: /^[6-9][0-9]{9}$/,
};

const IS_DEV = Boolean(import.meta.env?.DEV);
const devWarn = (...args) => IS_DEV && console.warn(...args);

const getFirstError = (errors) => Object.values(errors).find(Boolean) || "";

const unwrapResponseData = (response) => {
  if (!response || typeof response !== "object") return null;
  if (response.data !== undefined) {
    if (response.data && typeof response.data === "object" && response.data.data !== undefined && response.data.token === undefined && response.data.seller === undefined) {
      return response.data.data;
    }
    return response.data;
  }
  return response;
};

const Spinner = ({ className = "" }) => (
  <span aria-hidden="true" className={`inline-block h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white ${className}`} />
);

const inputWrapperClasses = (state) => {
  const base = "flex min-h-[52px] items-center gap-3 rounded-xl border bg-white px-4 py-3 transition-all duration-200 outline-none";
  if (state === "is-invalid") {
    return `${base} border-seller-danger-300 ring-1 ring-seller-danger-300 focus-within:border-seller-danger-500 focus-within:ring-1 focus-within:ring-seller-danger-500`;
  }
  if (state === "is-valid") {
    return `${base} border-seller-success-300 focus-within:border-seller-success-500 focus-within:ring-1 focus-within:ring-seller-success-500`;
  }
  return `${base} border-seller-border focus-within:border-seller-gold-500 focus-within:ring-1 focus-within:ring-seller-gold-500`;
};

const OtpInput = ({ id, length = 6, value, onChange, disabled, error }) => {
  const inputsRef = useRef([]);
  const digits = Array.from({ length }, (_, i) => value[i] || "");

  const focusInput = (index) => {
    const target = inputsRef.current[index];
    if (target) target.focus();
  };

  const handleDigitChange = (index, rawValue) => {
    const clean = rawValue.replace(/[^0-9]/g, "").slice(0, length);
    if (!clean) {
      const next = digits.slice(); next[index] = ""; onChange(next.join("")); return;
    }
    if (clean.length > 1) {
      const merged = (value.slice(0, index) + clean).slice(0, length);
      onChange(merged); focusInput(Math.min(merged.length, length - 1)); return;
    }
    const next = digits.slice(); next[index] = clean; onChange(next.join("").slice(0, length));
    if (index < length - 1) focusInput(index + 1);
  };

  const handleKeyDown = (index, event) => {
    if (event.key === "Backspace" && !digits[index] && index > 0) focusInput(index - 1);
    if (event.key === "ArrowLeft" && index > 0) { event.preventDefault(); focusInput(index - 1); }
    if (event.key === "ArrowRight" && index < length - 1) { event.preventDefault(); focusInput(index + 1); }
  };

  const handlePaste = (event) => {
    event.preventDefault();
    const pasted = event.clipboardData.getData("text").replace(/[^0-9]/g, "").slice(0, length);
    if (!pasted) return;
    onChange(pasted); focusInput(Math.min(pasted.length, length - 1));
  };

  return (
    <div className={`flex justify-center gap-2 sm:gap-3 ${error ? "animate-seller-shake" : ""}`} onPaste={handlePaste}>
      {digits.map((digit, index) => (
        <input
          key={index} id={index === 0 ? id : undefined} ref={(el) => (inputsRef.current[index] = el)}
          type="text" inputMode="numeric" autoComplete={index === 0 ? "one-time-code" : "off"}
          maxLength={1} value={digit} disabled={disabled} aria-label={`Verification digit ${index + 1}`}
          onChange={(e) => handleDigitChange(index, e.target.value)}
          onKeyDown={(e) => handleKeyDown(index, e)}
          onFocus={(e) => e.target.select()}
          className={`h-12 w-10 rounded-xl border text-center text-lg font-bold text-seller-navy outline-none transition-all duration-150 sm:h-14 sm:w-12 sm:text-xl focus:ring-0 focus:outline-none ${
            error ? "border-seller-danger-300 bg-seller-danger-50"
            : digit ? "border-seller-gold-500 bg-seller-gold-50"
            : "border-seller-border bg-white focus:border-seller-gold-500"
          } disabled:cursor-not-allowed disabled:opacity-60`}
        />
      ))}
    </div>
  );
};

const SellerRegister = () => {
  const navigate = useNavigate();
  const { seller, loading } = useSeller();

  const [formData, setFormData] = useState({
    firstName: "", lastName: "", storeName: "", email: "", phone: "", password: "", confirmPassword: "", terms: false,
  });

  const [touched, setTouched] = useState({});
  const [errors, setErrors] = useState({});
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [otpSending, setOtpSending] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [verificationMethod, setVerificationMethod] = useState("email");
  const [telegramLink, setTelegramLink] = useState("");
  const [telegramRegistrationId, setTelegramRegistrationId] = useState("");
  const [telegramLinked, setTelegramLinked] = useState(false);
  const [telegramChecking, setTelegramChecking] = useState(false);
  const [telegramLinkExpiresAt, setTelegramLinkExpiresAt] = useState(null);

  const [smsModalOpen, setSmsModalOpen] = useState(false);
  const [smsOtp, setSmsOtp] = useState("");
  const [smsSending, setSmsSending] = useState(false);
  const [smsVerifying, setSmsVerifying] = useState(false);
  const [smsVerified, setSmsVerified] = useState(false);
  const [smsCooldown, setSmsCooldown] = useState(0);
  const [smsError, setSmsError] = useState("");
  const [smsSuccess, setSmsSuccess] = useState("");

  const recaptchaVerifierRef = useRef(null);
  const confirmationResultRef = useRef(null);
  const recaptchaContainerRef = useRef(null);
  const otpAbortRef = useRef(null);
  const telegramAbortRef = useRef(null);
  const verifyAbortRef = useRef(null);

  /* =========================================================
     ✅ reCAPTCHA RESET (fixes "already rendered" on resend)
  ========================================================= */
  const resetRecaptchaContainer = () => {
    try {
      recaptchaVerifierRef.current?.clear();
    } catch (e) {
      devWarn("recaptcha clear error:", e);
    }
    recaptchaVerifierRef.current = null;
    confirmationResultRef.current = null;
    if (recaptchaContainerRef.current) {
      try {
        recaptchaContainerRef.current.innerHTML = "";
      } catch (e) {
        devWarn("recaptcha container reset error:", e);
      }
    }
  };

  // ✅ Hide Firebase's injected floating badge globally
  useEffect(() => {
    const style = document.createElement("style");
    style.innerHTML = `
      .grecaptcha-badge { 
        visibility: hidden !important; 
        opacity: 0 !important; 
        pointer-events: none !important;
      }
    `;
    document.head.appendChild(style);
    return () => {
      if (document.head.contains(style)) {
        document.head.removeChild(style);
      }
    };
  }, []);

  useEffect(() => {
    if (!loading && seller) navigate(ROUTES.dashboard, { replace: true });
  }, [seller, loading, navigate]);

  useEffect(() => {
    if (smsCooldown <= 0) return;
    const timer = setInterval(() => setSmsCooldown((p) => (p > 0 ? p - 1 : 0)), 1000);
    return () => clearInterval(timer);
  }, [smsCooldown]);

  useEffect(() => {
    return () => {
      resetRecaptchaContainer();
      if (otpAbortRef.current) otpAbortRef.current.abort();
      if (telegramAbortRef.current) telegramAbortRef.current.abort();
      if (verifyAbortRef.current) verifyAbortRef.current.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const passwordRules = useMemo(() => {
    const p = formData.password;
    return { minLength: p.length >= 8, uppercase: /[A-Z]/.test(p), lowercase: /[a-z]/.test(p), number: /[0-9]/.test(p), special: /[^A-Za-z0-9]/.test(p) };
  }, [formData.password]);

  const passwordStrength = useMemo(() => {
    const score = Object.values(passwordRules).filter(Boolean).length;
    if (!formData.password) return { score: 0, label: "" };
    if (score <= 2) return { score, label: "Weak" };
    if (score === 3) return { score, label: "Fair" };
    if (score === 4) return { score, label: "Good" };
    return { score, label: "Strong" };
  }, [formData.password, passwordRules]);

  const strengthBarColor = (score) => {
    if (score <= 2) return "bg-seller-danger-400";
    if (score === 3) return "bg-seller-warning-400";
    if (score === 4) return "bg-seller-success-400";
    return "bg-seller-success-500";
  };

  const validateField = (name, value = formData[name], values = formData) => {
    const trimmed = typeof value === "string" ? value.trim() : value;
    switch (name) {
      case "firstName":
        if (!trimmed) return "First name is required.";
        if (trimmed.length < MIN_LIMITS.firstName) return "Minimum 2 characters.";
        if (trimmed.length > LIMITS.firstName) return "Maximum 50 characters.";
        if (!REGEX.firstName.test(trimmed)) return "Invalid characters.";
        return "";
      case "lastName":
        if (!trimmed) return "Last name is required.";
        if (trimmed.length < MIN_LIMITS.lastName) return "Minimum 2 characters.";
        if (trimmed.length > LIMITS.lastName) return "Maximum 50 characters.";
        if (!REGEX.lastName.test(trimmed)) return "Invalid characters.";
        return "";
      case "storeName":
        if (!trimmed) return "Store name is required.";
        if (trimmed.length < MIN_LIMITS.storeName) return "Minimum 3 characters.";
        if (trimmed.length > LIMITS.storeName) return "Maximum 100 characters.";
        if (!REGEX.storeName.test(trimmed)) return "Invalid characters.";
        return "";
      case "email":
        if (!trimmed) return "Email address is required.";
        if (trimmed.length > LIMITS.email) return "Maximum 150 characters.";
        if (!REGEX.email.test(trimmed)) return "Invalid email address.";
        return "";
      case "phone":
        if (!trimmed) return "Indian mobile number is required.";
        if (!/^[0-9]+$/.test(trimmed)) return "Digits only.";
        if (trimmed.length !== 10) return "Must be exactly 10 digits.";
        if (!REGEX.indianPhone.test(trimmed)) return "Invalid Indian mobile number.";
        return "";
      case "password":
        if (!value) return "Password is required.";
        if (value.length > LIMITS.password) return "Maximum 64 characters.";
        if (value.length < MIN_LIMITS.password) return "Minimum 8 characters.";
        if (!/[A-Z]/.test(value)) return "Requires uppercase letter.";
        if (!/[a-z]/.test(value)) return "Requires lowercase letter.";
        if (!/[0-9]/.test(value)) return "Requires a number.";
        if (!/[^A-Za-z0-9]/.test(value)) return "Requires a special character.";
        return "";
      case "confirmPassword":
        if (!value) return "Please confirm your password.";
        if (value !== values.password) return "Passwords do not match.";
        return "";
      case "terms":
        if (!value) return "You must accept the terms.";
        return "";
      default: return "";
    }
  };

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    let nextValue = type === "checkbox" ? checked : value;

    if (name === "firstName" || name === "lastName") nextValue = value.replace(/[^A-Za-z\s'-]/g, "").slice(0, LIMITS[name]);
    if (name === "storeName") nextValue = value.replace(/[^A-Za-z0-9\s&.'-]/g, "").slice(0, LIMITS.storeName);
    if (name === "email") nextValue = value.replace(/\s/g, "").toLowerCase().slice(0, LIMITS.email);
    if (name === "phone") nextValue = value.replace(/[^0-9]/g, "").slice(0, LIMITS.phone);
    if (name === "password") nextValue = value.slice(0, LIMITS.password);
    if (name === "confirmPassword") nextValue = value.slice(0, LIMITS.confirmPassword);

    const nextFormData = { ...formData, [name]: nextValue };
    setFormData(nextFormData);
    setTouched((prev) => ({ ...prev, [name]: true }));

    setErrors((prev) => {
      const nextErrors = { ...prev, [name]: validateField(name, nextValue, nextFormData) };
      if (name === "password") nextErrors.confirmPassword = validateField("confirmPassword", nextFormData.confirmPassword, nextFormData);
      if (name === "confirmPassword") nextErrors.confirmPassword = validateField("confirmPassword", nextValue, nextFormData);
      return nextErrors;
    });

    setError(""); setSuccess("");
  };

  const handleBlur = (e) => {
    const { name } = e.target;
    setTouched((prev) => ({ ...prev, [name]: true }));
    setErrors((prev) => ({ ...prev, [name]: validateField(name, formData[name], formData) }));
  };

  const getFieldState = (field) => {
    if (!touched[field]) return "";
    return errors[field] ? "is-invalid" : "is-valid";
  };

  const validateForm = () => {
    const fields = ["firstName", "lastName", "storeName", "email", "phone", "password", "confirmPassword", "terms"];
    const newTouched = {}; const newErrors = {};
    fields.forEach((field) => {
      newTouched[field] = true;
      const fieldError = validateField(field, formData[field], formData);
      if (fieldError) newErrors[field] = fieldError;
    });
    setTouched(newTouched); setErrors(newErrors);
    if (Object.keys(newErrors).length > 0) { setError(getFirstError(newErrors)); return false; }
    return true;
  };

  const handleVerificationMethodChange = (method) => {
    if (otpSending || telegramChecking || smsSending || smsVerifying) return;
    if (!VERIFICATION_METHODS.includes(method)) return;

    if (method !== "sms") {
      resetRecaptchaContainer();
      setSmsModalOpen(false); setSmsOtp(""); setSmsError(""); setSmsSuccess(""); setSmsCooldown(0);
      sessionStorage.removeItem(SELLER_SMS_REGISTRATION_KEY);
    }
    if (method !== "telegram") {
      setTelegramLink(""); setTelegramRegistrationId(""); setTelegramLinked(false); setTelegramChecking(false); setTelegramLinkExpiresAt(null);
    }
    setVerificationMethod(method); setError(""); setSuccess("");
  };

  const savePendingRegistration = (data, requestData, extra = {}) => {
    const registrationId = data?.registrationId || data?.pendingRegistrationId || data?.id || extra?.registrationId || null;
    const pendingRegistration = {
      registrationId, email: requestData?.email || extra?.email || "", phone: requestData?.phone || extra?.phone || "",
      verificationMethod: requestData?.verificationMethod || extra?.verificationMethod || null,
      otpSentAt: data?.otpSentAt || null, otpExpiresAt: data?.otpExpiresAt || null, resendAllowedAt: data?.resendAllowedAt || null, ...extra,
    };
    sessionStorage.setItem(SELLER_PENDING_REGISTRATION_KEY, JSON.stringify(pendingRegistration));
    return registrationId;
  };

  const goToOtpPage = (state = undefined) => { navigate(ROUTES.otp, { replace: true, ...(state ? { state } : {}) }); };

  const checkTelegramLinkStatus = async (registrationId, shouldRedirect = true) => {
    if (!registrationId) return false;
    if (telegramAbortRef.current) try { telegramAbortRef.current.abort(); } catch (e) {}
    const controller = new AbortController();
    telegramAbortRef.current = controller;
    try {
      setTelegramChecking(true);
      const response = await sellerAuthApi.checkTelegramLinkStatus({ signal: controller.signal, registrationId });
      const unwrapped = unwrapResponseData(response) || response || {};
      const linked = unwrapped?.linked === true || unwrapped?.telegramLinked === true;
      if (linked) {
        setTelegramLinked(true); setTelegramChecking(false); setSuccess(unwrapped?.message || "Telegram connected successfully. Your OTP has been sent.");
        if (shouldRedirect) setTimeout(() => goToOtpPage(), 700);
        return true;
      }
      setTelegramLinked(false); return false;
    } catch (statusError) {
      if (statusError?.name === "AbortError") return false;
      setError(statusError?.message || "Unable to check Telegram connection."); return false;
    } finally {
      setTelegramChecking(false); telegramAbortRef.current = null;
    }
  };

  useEffect(() => {
    if (verificationMethod !== "telegram" || !telegramRegistrationId || telegramLinked) return;
    let cancelled = false; let intervalId = null;
    const poll = async () => {
      if (cancelled) return;
      const linked = await checkTelegramLinkStatus(telegramRegistrationId, true);
      if ((linked || cancelled) && intervalId) clearInterval(intervalId);
    };
    poll(); intervalId = setInterval(poll, 2000);
    return () => { cancelled = true; if (intervalId) clearInterval(intervalId); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [verificationMethod, telegramRegistrationId, telegramLinked]);

  const getFirebaseSmsErrorMessage = (err) => {
    const code = err?.code || "";
    switch (code) {
      case "auth/invalid-phone-number": return "Invalid Indian mobile number.";
      case "auth/too-many-requests": return "Too many requests. Try again later.";
      case "auth/quota-exceeded": return "SMS quota exceeded.";
      case "auth/operation-not-allowed": return "Phone Auth is not enabled.";
      case "auth/invalid-app-credential": return "App verification failed.";
      case "auth/billing-not-enabled": return "Billing required for SMS.";
      case "auth/captcha-check-failed": return "reCAPTCHA failed.";
      case "auth/network-request-failed": return "Network error.";
      case "auth/code-expired": return "Code expired.";
      case "auth/invalid-verification-code": return "Invalid code.";
      case "auth/session-expired": return "Session expired.";
      default: return err?.message || "Unable to send code.";
    }
  };

  const waitForRecaptchaContainer = () => new Promise((resolve, reject) => {
    let attempts = 0;
    const check = () => {
      if (recaptchaContainerRef.current) return resolve(recaptchaContainerRef.current);
      if (++attempts >= 50) return reject(new Error("Firebase reCAPTCHA container not found."));
      setTimeout(check, 50);
    };
    check();
  });

  const createRecaptcha = () => {
    if (!recaptchaContainerRef.current) throw new Error("Firebase reCAPTCHA container not found.");
    try { recaptchaContainerRef.current.innerHTML = ""; } catch (e) {}
    const verifier = new RecaptchaVerifier(firebaseAuth, recaptchaContainerRef.current, {
      size: "invisible",
      callback: () => setSmsError(""),
      "expired-callback": () => {
        setSmsError("reCAPTCHA expired.");
        resetRecaptchaContainer();
      },
    });
    recaptchaVerifierRef.current = verifier;
    return verifier;
  };

  const sendFirebaseSmsCode = async () => {
    const phone = formData.phone.trim();
    if (!REGEX.indianPhone.test(phone)) throw new Error("Enter a valid 10-digit Indian mobile number.");
    const firebasePhone = `+91${phone}`;
    setSmsModalOpen(true);

    resetRecaptchaContainer();

    await waitForRecaptchaContainer();
    const appVerifier = createRecaptcha();
    const confirmationResult = await signInWithPhoneNumber(firebaseAuth, firebasePhone, appVerifier);
    confirmationResultRef.current = confirmationResult;
    setSmsCooldown(60); setSmsSuccess(`Code sent to +91 ${phone}.`); setSmsError("");
  };

  const createPendingSmsRegistration = async () => {
    const requestData = {
      firstName: formData.firstName.trim(), lastName: formData.lastName.trim(), storeName: formData.storeName.trim(),
      email: formData.email.trim().toLowerCase(), phone: formData.phone.trim(), verificationMethod: "sms",
      password: formData.password, confirmPassword: formData.confirmPassword,
    };
    if (otpAbortRef.current) try { otpAbortRef.current.abort(); } catch (e) {}
    const controller = new AbortController(); otpAbortRef.current = controller;
    try {
      const response = await sellerAuthApi.sendOtp(requestData, { signal: controller.signal });
      if (response?.success === false) {
        const serverError = new Error(response?.message || "Unable to start SMS verification.");
        serverError.code = response?.code || null; serverError.field = response?.field || null; throw serverError;
      }
      const unwrapped = unwrapResponseData(response) || response || {};
      const registrationId = unwrapped?.registrationId || unwrapped?.pendingRegistrationId || unwrapped?.id;
      if (!registrationId) throw new Error("SMS verification started, but registration ID was not returned.");

      savePendingRegistration(unwrapped, requestData);
      sessionStorage.setItem(SELLER_SMS_REGISTRATION_KEY, JSON.stringify({
        registrationId: String(registrationId), phone: requestData.phone, email: requestData.email,
        verificationMethod: "sms", firebaseVerified: false,
        firebaseSmsResendAllowedAt: unwrapped?.firebaseSmsResendAllowedAt || new Date(Date.now() + 60000).toISOString(),
      }));
      return { data: unwrapped, requestData, registrationId: String(registrationId) };
    } finally { otpAbortRef.current = null; }
  };

  const sendFirebaseSmsOtp = async () => {
    setSmsError(""); setSmsSuccess(""); setError(""); setSuccess("");
    const phone = formData.phone.trim();
    if (!REGEX.indianPhone.test(phone)) {
      setTouched((p) => ({ ...p, phone: true })); setErrors((p) => ({ ...p, phone: "Enter a valid 10-digit Indian mobile number." }));
      setError("Enter a valid 10-digit Indian mobile number."); return;
    }
    try {
      setSmsSending(true);
      await createPendingSmsRegistration();
      setSmsOtp(""); setSmsError(""); setSmsSuccess("");
      await sendFirebaseSmsCode();
    } catch (err) {
      if (err?.code === "SELLER_EMAIL_EXISTS") { setErrors((p) => ({ ...p, email: err.message })); setTouched((p) => ({ ...p, email: true })); }
      if (err?.code === "SELLER_PHONE_EXISTS") { setErrors((p) => ({ ...p, phone: err.message })); setTouched((p) => ({ ...p, phone: true })); }
      if (err?.code === "SELLER_STORE_EXISTS") { setErrors((p) => ({ ...p, storeName: err.message })); setTouched((p) => ({ ...p, storeName: true })); }
      const message = err?.code?.startsWith?.("auth/") ? getFirebaseSmsErrorMessage(err) : err?.message || "Unable to send code.";
      setSmsError(message); setError(message);
      resetRecaptchaContainer();
      sessionStorage.removeItem(SELLER_SMS_REGISTRATION_KEY);
      setSmsModalOpen(false);
    } finally { setSmsSending(false); }
  };

  const resendFirebaseSmsOtp = async () => {
    if (smsCooldown > 0 || smsSending || smsVerifying) return;
    try {
      setSmsSending(true); setSmsError(""); setSmsSuccess(""); setSmsOtp("");
      const smsSessionRaw = sessionStorage.getItem(SELLER_SMS_REGISTRATION_KEY);
      if (!smsSessionRaw) throw new Error("SMS verification session not found.");
      let smsSession = null; try { smsSession = JSON.parse(smsSessionRaw); } catch { smsSession = null; }
      if (!smsSession?.registrationId) throw new Error("SMS registration session invalid.");

      resetRecaptchaContainer();
      await sendFirebaseSmsCode();
    } catch (err) {
      setSmsError(err?.code?.startsWith?.("auth/") ? getFirebaseSmsErrorMessage(err) : err?.message || "Unable to resend code.");
    } finally { setSmsSending(false); }
  };

  const verifyFirebaseSmsOtp = async () => {
    setSmsError(""); setSmsSuccess("");
    if (!confirmationResultRef.current) { setSmsError("Verification session missing. Request a new OTP."); return; }
    const cleanOtp = smsOtp.replace(/[^0-9]/g, "").trim();
    if (!/^[0-9]{6}$/.test(cleanOtp)) { setSmsError("Enter the 6-digit code."); return; }
    if (verifyAbortRef.current) try { verifyAbortRef.current.abort(); } catch (e) {}
    const controller = new AbortController(); verifyAbortRef.current = controller;
    try {
      setSmsVerifying(true);
      const result = await confirmationResultRef.current.confirm(cleanOtp);
      if (!result?.user) throw new Error("Verification did not return a user.");
      const firebaseIdToken = await result.user.getIdToken(true);

      const smsSessionRaw = sessionStorage.getItem(SELLER_SMS_REGISTRATION_KEY);
      let smsSession = null; try { smsSession = smsSessionRaw ? JSON.parse(smsSessionRaw) : null; } catch { smsSession = null; }
      const registrationId = smsSession?.registrationId;
      if (!registrationId) throw new Error("Registration session not found.");

      const response = await sellerAuthApi.verifyFirebasePhone({ registrationId: String(registrationId), firebaseIdToken }, { signal: controller.signal });
      if (response?.success === false) {
        const serverError = new Error(response?.message || "Firebase phone verification failed.");
        serverError.code = response?.code || null; throw serverError;
      }

      const unwrapped = unwrapResponseData(response) || response || {};
      setSmsVerified(true); setSmsSuccess(unwrapped?.message || "Mobile verified."); setSuccess(unwrapped?.message || "Mobile verified.");

      const pendingRaw = sessionStorage.getItem(SELLER_PENDING_REGISTRATION_KEY);
      let pending = {}; try { pending = pendingRaw ? JSON.parse(pendingRaw) : {}; } catch { pending = {}; }
      const safeEmail = formData.email.trim().toLowerCase(); const safePhone = formData.phone.trim();

      sessionStorage.setItem(SELLER_PENDING_REGISTRATION_KEY, JSON.stringify({ ...pending, registrationId: String(registrationId), email: pending?.email || safeEmail, phone: pending?.phone || safePhone, verificationMethod: "sms", firebaseVerified: true, firebaseVerifiedAt: new Date().toISOString() }));
      sessionStorage.setItem(SELLER_SMS_REGISTRATION_KEY, JSON.stringify({ registrationId: String(registrationId), phone: safePhone, email: safeEmail, verificationMethod: "sms", firebaseVerified: true, firebaseVerifiedAt: new Date().toISOString() }));

      try { await signOut(firebaseAuth); } catch (e) {}
      resetRecaptchaContainer();
      setTimeout(() => goToOtpPage({ registrationId: String(registrationId), verificationMethod: "sms", firebaseVerified: true }), 500);
    } catch (err) {
      if (err?.name === "AbortError") return;
      const message = err?.code?.startsWith?.("auth/") ? getFirebaseSmsErrorMessage(err) : err?.message || "Unable to verify mobile number.";
      setSmsError(message); setError(message);
      try { if (firebaseAuth.currentUser) await signOut(firebaseAuth); } catch (e) {}
    } finally { setSmsVerifying(false); verifyAbortRef.current = null; }
  };

  const closeSmsModal = () => {
    if (smsSending || smsVerifying) return;
    setSmsModalOpen(false); setSmsOtp(""); setSmsError(""); setSmsSuccess("");
    resetRecaptchaContainer();
  };

  const handleSendOtp = async () => {
    setError(""); setSuccess("");
    if (!validateForm()) return;
    if (verificationMethod === "sms") return sendFirebaseSmsOtp();
    if (verificationMethod !== "email" && verificationMethod !== "telegram") return setError("Please choose Email, SMS or Telegram.");

    const requestData = {
      firstName: formData.firstName.trim(), lastName: formData.lastName.trim(), storeName: formData.storeName.trim(),
      email: formData.email.trim().toLowerCase(), phone: formData.phone.trim(), verificationMethod,
      password: formData.password, confirmPassword: formData.confirmPassword,
    };

    if (otpAbortRef.current) try { otpAbortRef.current.abort(); } catch (e) {}
    const controller = new AbortController(); otpAbortRef.current = controller;

    try {
      setOtpSending(true);
      const response = await sellerAuthApi.sendOtp(requestData, { signal: controller.signal });
      if (response?.success === false) {
        const err = new Error(response?.message || "Unable to start verification.");
        err.code = response?.code || null; err.field = response?.field || null; throw err;
      }
      const unwrapped = unwrapResponseData(response) || response || {};

      if (verificationMethod === "telegram") {
        const registrationId = unwrapped?.registrationId || unwrapped?.pendingRegistrationId || unwrapped?.id;
        const returnedTelegramLink = unwrapped?.telegramLink;
        if (!registrationId) throw new Error("Telegram verification started, but registration ID was not returned.");
        if (!returnedTelegramLink) throw new Error("Telegram verification started, but the link was not returned.");

        setTelegramRegistrationId(String(registrationId)); setTelegramLink(returnedTelegramLink); setTelegramLinked(false);
        setTelegramLinkExpiresAt(unwrapped?.telegramLinkExpiresAt || null);
        savePendingRegistration(unwrapped, requestData);
        setSuccess(unwrapped?.message || "Open Telegram and press Start to continue.");
        return;
      }

      const registrationId = unwrapped?.registrationId || unwrapped?.pendingRegistrationId || unwrapped?.id;
      if (!registrationId) throw new Error("OTP sent, but registration ID was not returned.");

      savePendingRegistration(unwrapped, requestData);
      setSuccess(unwrapped?.message || "Verification code sent successfully.");
      setTimeout(() => goToOtpPage(), 500);
    } catch (err) {
      if (err?.name === "AbortError") return;
      if (err?.code === "SELLER_EMAIL_EXISTS") { setErrors((p) => ({ ...p, email: err.message })); setTouched((p) => ({ ...p, email: true })); }
      if (err?.code === "SELLER_PHONE_EXISTS") { setErrors((p) => ({ ...p, phone: err.message })); setTouched((p) => ({ ...p, phone: true })); }
      if (err?.code === "SELLER_STORE_EXISTS") { setErrors((p) => ({ ...p, storeName: err.message })); setTouched((p) => ({ ...p, storeName: true })); }
      setError(err?.message || "Unable to start verification.");
    } finally { setOtpSending(false); otpAbortRef.current = null; }
  };

  const handleOpenTelegram = () => { if (telegramLink) window.open(telegramLink, "_blank", "noopener,noreferrer"); };
  const handleCheckTelegram = async () => {
    setError(""); setSuccess("");
    if (!telegramRegistrationId) return setError("Telegram session not found.");
    const linked = await checkTelegramLinkStatus(telegramRegistrationId, true);
    if (!linked) setSuccess("Telegram is not connected yet. Open the link and press Start.");
  };
  const closeTelegramModal = () => {
    if (telegramChecking) return;
    setTelegramLink(""); setTelegramRegistrationId(""); setTelegramLinked(false); setTelegramLinkExpiresAt(null); setSuccess("");
  };

  const isBusy = loading || otpSending || telegramChecking || smsSending || smsVerifying;

  return (
    <main className="relative min-h-screen overflow-x-hidden bg-seller-cream py-8 sm:py-12 lg:py-20">
      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="absolute -left-32 -top-32 h-72 w-72 rounded-full bg-seller-gold-200/40 blur-3xl animate-seller-bg-one sm:h-96 sm:w-96" />
        <div className="absolute -bottom-32 -right-32 h-72 w-72 rounded-full bg-seller-navy/5 blur-3xl animate-seller-bg-two sm:h-96 sm:w-96" />
        <div aria-hidden="true" className="absolute inset-0 opacity-[0.03] seller-grid-background" />
      </div>

      <div className="mx-auto w-full max-w-2xl px-4 sm:px-6">
        <div className="overflow-hidden rounded-3xl border border-seller-border bg-white shadow-seller-xl shadow-seller-navy/5">

          <div className="flex flex-col px-5 py-8 sm:px-10 sm:py-10">

            <div className="mb-8 flex flex-col items-center text-center animate-seller-fade-up">
              <div className="mb-4 flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl border border-seller-gold-200 bg-seller-gold-50 p-2 shadow-sm">
                <img src={LOGO_SRC} alt="SJR Crownia logo" className="h-full w-full object-contain" loading="eager" decoding="async" />
              </div>
              <span className="text-[10px] font-bold tracking-[0.22em] text-seller-gold-600">GET STARTED</span>
              <h2 className="mt-1.5 text-2xl font-semibold text-seller-navy sm:text-[1.75rem]">Create seller account</h2>
              <p className="mt-1 text-sm text-seller-muted">Enter your details to create your seller account.</p>
            </div>

            {error && (
              <div role="alert" className="mb-6 flex items-start gap-3 rounded-xl border border-seller-danger-200 bg-seller-danger-50 px-4 py-3 text-sm text-seller-danger-700 animate-seller-alert">
                <i className="bi bi-exclamation-triangle-fill mt-0.5 shrink-0" />
                <span className="flex-1">{error}</span>
                <button type="button" onClick={() => setError("")} aria-label="Close error" className="shrink-0 rounded-md p-0.5 text-seller-danger-400 transition hover:bg-seller-danger-100 hover:text-seller-danger-600">
                  <i className="bi bi-x text-base" />
                </button>
              </div>
            )}
            {success && (
              <div role="status" className="mb-6 flex items-start gap-3 rounded-xl border border-seller-success-200 bg-seller-success-50 px-4 py-3 text-sm text-seller-success-700 animate-seller-alert">
                <i className="bi bi-check-circle-fill mt-0.5 shrink-0" />
                <span>{success}</span>
              </div>
            )}

            <form noValidate onSubmit={(e) => { e.preventDefault(); if (!isBusy) handleSendOtp(); }} className="flex flex-col gap-6 animate-seller-form-reveal">

              <FormSection index="01" title="Personal information" subtitle="Tell us about yourself">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Field label="First name" htmlFor="seller-first-name" error={touched.firstName && errors.firstName} required>
                    <div className={inputWrapperClasses(getFieldState("firstName"))}>
                      <i className="bi bi-person-fill shrink-0 text-seller-text-faint" />
                      <input id="seller-first-name" name="firstName" type="text" value={formData.firstName} onChange={handleChange} onBlur={handleBlur} placeholder="Enter first name" autoComplete="given-name" maxLength={LIMITS.firstName} minLength={MIN_LIMITS.firstName} disabled={isBusy} required aria-required="true" aria-invalid={Boolean(touched.firstName && errors.firstName)} className="w-full bg-transparent text-sm text-seller-navy outline-none placeholder:text-seller-text-faint focus:ring-0 focus:outline-none disabled:opacity-60" />
                      {touched.firstName && !errors.firstName && formData.firstName && <i className="bi bi-check-circle-fill shrink-0 text-seller-success-500" />}
                    </div>
                  </Field>
                  <Field label="Last name" htmlFor="seller-last-name" error={touched.lastName && errors.lastName} required>
                    <div className={inputWrapperClasses(getFieldState("lastName"))}>
                      <i className="bi bi-person-fill shrink-0 text-seller-text-faint" />
                      <input id="seller-last-name" name="lastName" type="text" value={formData.lastName} onChange={handleChange} onBlur={handleBlur} placeholder="Enter last name" autoComplete="family-name" maxLength={LIMITS.lastName} minLength={MIN_LIMITS.lastName} disabled={isBusy} required aria-required="true" aria-invalid={Boolean(touched.lastName && errors.lastName)} className="w-full bg-transparent text-sm text-seller-navy outline-none placeholder:text-seller-text-faint focus:ring-0 focus:outline-none disabled:opacity-60" />
                      {touched.lastName && !errors.lastName && formData.lastName && <i className="bi bi-check-circle-fill shrink-0 text-seller-success-500" />}
                    </div>
                  </Field>
                </div>
              </FormSection>

              <FormSection index="02" title="Store information" subtitle="Set up your seller store">
                <Field label="Store name" htmlFor="seller-store-name" error={touched.storeName && errors.storeName} required>
                  <div className={inputWrapperClasses(getFieldState("storeName"))}>
                    <i className="bi bi-shop shrink-0 text-seller-text-faint" />
                    <input id="seller-store-name" name="storeName" type="text" value={formData.storeName} onChange={handleChange} onBlur={handleBlur} placeholder="Enter your store name" autoComplete="organization" maxLength={LIMITS.storeName} minLength={MIN_LIMITS.storeName} disabled={isBusy} required aria-required="true" aria-invalid={Boolean(touched.storeName && errors.storeName)} className="w-full bg-transparent text-sm text-seller-navy outline-none placeholder:text-seller-text-faint focus:ring-0 focus:outline-none disabled:opacity-60" />
                    {touched.storeName && !errors.storeName && formData.storeName && <i className="bi bi-check-circle-fill shrink-0 text-seller-success-500" />}
                  </div>
                  <div className="mt-1.5 flex justify-between gap-2 text-xs text-seller-text-faint">
                    <span>Choose a name customers can easily remember.</span>
                    <span className="shrink-0">{formData.storeName.length}/{LIMITS.storeName}</span>
                  </div>
                </Field>

                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Field label="Email address" htmlFor="seller-email" error={touched.email && errors.email} required>
                    <div className={inputWrapperClasses(getFieldState("email"))}>
                      <i className="bi bi-envelope-fill shrink-0 text-seller-text-faint" />
                      <input id="seller-email" name="email" type="email" value={formData.email} onChange={handleChange} onBlur={handleBlur} placeholder="seller@example.com" autoComplete="email" inputMode="email" maxLength={LIMITS.email} disabled={isBusy} required aria-required="true" aria-invalid={Boolean(touched.email && errors.email)} spellCheck={false} className="w-full min-w-0 bg-transparent text-sm text-seller-navy outline-none placeholder:text-seller-text-faint focus:ring-0 focus:outline-none disabled:opacity-60" />
                      {touched.email && !errors.email && formData.email && <i className="bi bi-check-circle-fill shrink-0 text-seller-success-500" />}
                    </div>
                  </Field>
                  <Field label="Indian mobile number" htmlFor="seller-phone" error={touched.phone && errors.phone} required>
                    <div className={inputWrapperClasses(getFieldState("phone"))}>
                      <span className="flex shrink-0 items-center gap-1.5 border-r border-seller-border pr-2.5 text-sm font-semibold text-seller-navy">🇮🇳 +91</span>
                      <input id="seller-phone" name="phone" type="tel" value={formData.phone} onChange={handleChange} onBlur={handleBlur} placeholder="9876543210" autoComplete="tel-national" maxLength={LIMITS.phone} inputMode="numeric" pattern="[6-9][0-9]{9}" disabled={isBusy} required aria-required="true" aria-invalid={Boolean(touched.phone && errors.phone)} className="w-full min-w-0 bg-transparent text-sm text-seller-navy outline-none placeholder:text-seller-text-faint focus:ring-0 focus:outline-none disabled:opacity-60" />
                      {touched.phone && !errors.phone && formData.phone.length === 10 && <i className="bi bi-check-circle-fill shrink-0 text-seller-success-500" />}
                    </div>
                    <div className="mt-1.5 flex justify-between text-xs text-seller-text-faint">
                      <span>Indian mobile numbers only.</span>
                      <span>{formData.phone.length}/10</span>
                    </div>
                  </Field>
                </div>
              </FormSection>

              <FormSection index="03" title="Account security" subtitle="Protect your seller account">
                <Field label="Password" htmlFor="seller-password" error={touched.password && errors.password} required>
                  <div className={inputWrapperClasses(getFieldState("password"))}>
                    <i className="bi bi-lock-fill shrink-0 text-seller-text-faint" />
                    <input id="seller-password" name="password" type={showPassword ? "text" : "password"} value={formData.password} onChange={handleChange} onBlur={handleBlur} placeholder="Create a strong password" autoComplete="new-password" maxLength={LIMITS.password} minLength={MIN_LIMITS.password} disabled={isBusy} required aria-required="true" aria-invalid={Boolean(touched.password && errors.password)} className="w-full min-w-0 bg-transparent text-sm text-seller-navy outline-none placeholder:text-seller-text-faint focus:ring-0 focus:outline-none disabled:opacity-60" />
                    <button type="button" onClick={() => setShowPassword((p) => !p)} disabled={isBusy} aria-label={showPassword ? "Hide password" : "Show password"} className="shrink-0 rounded-md p-1 text-seller-text-faint transition hover:bg-seller-ivory-dark hover:text-seller-navy disabled:cursor-not-allowed focus:outline-none">
                      <i className={showPassword ? "bi bi-eye-slash-fill" : "bi bi-eye-fill"} />
                    </button>
                  </div>

                  {formData.password && (
                    <div className="mt-2.5 rounded-xl border border-seller-border-light bg-seller-ivory p-3">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-seller-muted">Password strength</span>
                        <strong className="text-seller-navy">{passwordStrength.label}</strong>
                      </div>
                      <div className="mt-2 flex gap-1">
                        {[1, 2, 3, 4, 5].map((bar) => (
                          <span key={bar} className={`h-1.5 flex-1 rounded-full transition-colors ${bar <= passwordStrength.score ? strengthBarColor(passwordStrength.score) : "bg-seller-ivory-dark"}`} />
                        ))}
                      </div>
                      <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
                        {[
                          { key: "minLength", label: "8+ characters" }, { key: "uppercase", label: "Uppercase" },
                          { key: "lowercase", label: "Lowercase" }, { key: "number", label: "Number" }, { key: "special", label: "Special" },
                        ].map((rule) => (
                          <span key={rule.key} className={`flex items-center gap-1.5 ${passwordRules[rule.key] ? "text-seller-success-600" : "text-seller-text-faint"}`}>
                            <i className={passwordRules[rule.key] ? "bi bi-check-circle-fill" : "bi bi-circle"} />{rule.label}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </Field>

                <Field label="Confirm password" htmlFor="seller-confirm-password" error={touched.confirmPassword && errors.confirmPassword} required className="mt-4">
                  <div className={inputWrapperClasses(getFieldState("confirmPassword"))}>
                    <i className="bi bi-shield-lock-fill shrink-0 text-seller-text-faint" />
                    <input id="seller-confirm-password" name="confirmPassword" type={showConfirmPassword ? "text" : "password"} value={formData.confirmPassword} onChange={handleChange} onBlur={handleBlur} placeholder="Re-enter your password" autoComplete="new-password" maxLength={LIMITS.confirmPassword} disabled={isBusy} required aria-required="true" aria-invalid={Boolean(touched.confirmPassword && errors.confirmPassword)} className="w-full min-w-0 bg-transparent text-sm text-seller-navy outline-none placeholder:text-seller-text-faint focus:ring-0 focus:outline-none disabled:opacity-60" />
                    <button type="button" onClick={() => setShowConfirmPassword((p) => !p)} disabled={isBusy} aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"} className="shrink-0 rounded-md p-1 text-seller-text-faint transition hover:bg-seller-ivory-dark hover:text-seller-navy disabled:cursor-not-allowed focus:outline-none">
                      <i className={showConfirmPassword ? "bi bi-eye-slash-fill" : "bi bi-eye-fill"} />
                    </button>
                  </div>
                </Field>
              </FormSection>

              <FormSection index="04" title="Verify your account" subtitle="Choose how you want to receive your OTP">
                <div role="radiogroup" aria-label="Verification method" aria-required="true" className="grid grid-cols-3 gap-1 rounded-xl bg-seller-ivory-dark/50 p-1.5">
                  <MethodButton selected={verificationMethod === "email"} onClick={() => handleVerificationMethodChange("email")} disabled={isBusy} icon="bi-envelope-fill" title="Email" />
                  <MethodButton selected={verificationMethod === "sms"} onClick={() => handleVerificationMethodChange("sms")} disabled={isBusy} icon="bi-chat-left-text-fill" title="SMS" />
                  <MethodButton selected={verificationMethod === "telegram"} onClick={() => handleVerificationMethodChange("telegram")} disabled={isBusy} icon="bi-telegram" title="Telegram" />
                </div>

                {verificationMethod === "telegram" && !telegramLink && (
                  <div className="mt-3 animate-seller-slide-down rounded-xl border border-seller-border bg-seller-ivory p-4">
                    <div className="flex gap-3 text-sm text-seller-muted">
                      <i className="bi bi-telegram mt-0.5 shrink-0 text-seller-sapphire-500" />
                      <div>
                        <strong className="block text-seller-navy">Telegram verification</strong>
                        <ol className="mt-2 list-decimal space-y-1 pl-4">
                          <li>Click Continue to Verification below.</li>
                          <li>We will generate a secure Telegram link.</li>
                          <li>Open the link and press <b>Start</b>.</li>
                          <li>Your Telegram account will be connected automatically.</li>
                        </ol>
                      </div>
                    </div>
                  </div>
                )}

                {verificationMethod === "telegram" && telegramLinked && <ConnectedBanner title="Telegram connected" copy="Your verification code has been sent to Telegram." />}
                {verificationMethod === "sms" && smsVerified && <ConnectedBanner title="Mobile number verified" copy="Your Firebase phone verification was completed successfully." />}

                {/* ✅ Hidden reCAPTCHA container */}
                <div
                  ref={recaptchaContainerRef}
                  id="seller-register-recaptcha"
                  inert
                  style={{
                    position: "fixed",
                    bottom: 0,
                    right: 0,
                    width: "320px",
                    height: "480px",
                    visibility: "hidden",
                    opacity: 0,
                    pointerEvents: "none",
                    overflow: "hidden",
                    zIndex: -1,
                  }}
                />
                <p className="mt-2 text-center text-[10px] text-seller-text-faint">
                  Protected by reCAPTCHA —{" "}
                  <a href="https://policies.google.com/privacy" target="_blank" rel="noreferrer" className="underline">Privacy</a>{" "}
                  &amp;{" "}
                  <a href="https://policies.google.com/terms" target="_blank" rel="noreferrer" className="underline">Terms</a>
                </p>
              </FormSection>

              <div>
                <label className="flex cursor-pointer items-start gap-3 text-sm text-seller-muted">
                  <input type="checkbox" name="terms" checked={formData.terms} onChange={handleChange} disabled={isBusy} required aria-required="true" className="peer sr-only" />
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-seller-border-medium text-transparent transition-colors peer-checked:border-seller-gold-500 peer-checked:bg-seller-gold-500 peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-seller-gold-200">
                    <i className="bi bi-check text-sm" />
                  </span>
                  <span>
                    I agree to the <Link to={ROUTES.terms} target="_blank" className="font-medium text-seller-gold-700 underline-offset-2 hover:underline">Seller Terms</Link> and <Link to={ROUTES.privacy} target="_blank" className="font-medium text-seller-gold-700 underline-offset-2 hover:underline">Privacy Policy</Link><b className="text-seller-danger-500"> *</b>
                  </span>
                </label>
                {touched.terms && errors.terms && <small className="mt-1.5 block text-xs text-seller-danger-600">{errors.terms}</small>}
              </div>

              <button type="submit" disabled={isBusy || telegramLinked || smsVerified} className="flex w-full items-center justify-center gap-2 rounded-xl bg-seller-navy px-5 py-3.5 text-sm font-semibold text-white shadow-seller-button transition-all duration-200 hover:bg-seller-navy-hover hover:shadow-seller-button-hover active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-seller-navy focus:ring-offset-2">
                {otpSending ? ( <><Spinner /> Sending Verification...</> )
                : smsSending ? ( <><Spinner /> Sending SMS Code...</> )
                : smsVerifying ? ( <><Spinner /> Verifying Mobile...</> )
                : telegramChecking ? ( <><Spinner /> Waiting for Telegram...</> )
                : telegramLinked ? ( <>Telegram Connected <i className="bi bi-check-circle-fill" /></> )
                : smsVerified ? ( <>Mobile Verified <i className="bi bi-check-circle-fill" /></> )
                : ( <>Continue to Verification <i className="bi bi-arrow-right" /></> )}
              </button>
            </form>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-1.5 text-sm text-seller-muted">
              <span>Already have a seller account?</span>
              <Link to={ROUTES.login} className="flex items-center gap-1 font-semibold text-seller-navy transition hover:text-seller-gold-700">
                Sign in <i className="bi bi-arrow-up-right" />
              </Link>
            </div>

            <Link to={ROUTES.home} className="mt-4 flex items-center justify-center gap-2 text-sm font-medium text-seller-text-faint transition hover:text-seller-navy">
              <i className="bi bi-arrow-left" /> Back to store
            </Link>

          </div>
        </div>
      </div>

      {smsModalOpen && (
        <div role="dialog" aria-modal="true" aria-labelledby="seller-register-sms-title" className="fixed inset-0 z-50 flex items-end justify-center bg-seller-navy-deep/70 p-0 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="relative max-h-[94vh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-seller-gold-200/40 bg-gradient-to-b from-white to-seller-gold-50/40 p-5 shadow-seller-modal animate-seller-sheet-up sm:max-h-[calc(100vh-2rem)] sm:rounded-3xl sm:p-8 sm:animate-seller-modal-in">
            <div className="absolute inset-x-0 top-0 h-1.5 rounded-t-3xl bg-gradient-to-r from-seller-gold-300 via-seller-gold-500 to-seller-gold-300" />
            <button type="button" onClick={closeSmsModal} disabled={smsSending || smsVerifying} aria-label="Close SMS verification" className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-lg bg-seller-ivory-dark text-seller-muted transition hover:bg-seller-ivory-dark hover:text-seller-navy disabled:opacity-60 focus:outline-none">
              <i className="bi bi-x-lg" />
            </button>
            <div className="pr-8 text-center">
              <div className="relative mx-auto flex h-14 w-14 items-center justify-center sm:h-16 sm:w-16">
                <span className="absolute inset-0 -z-10 rounded-2xl bg-seller-gold-300/30 blur-lg" />
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-seller-gold-200 bg-seller-gold-50 text-xl text-seller-gold-600 shadow-sm sm:h-16 sm:w-16 sm:text-2xl"><i className="bi bi-phone-fill" /></div>
              </div>
              <span className="mt-3 block text-[11px] font-bold tracking-[0.2em] text-seller-gold-600">MOBILE VERIFICATION</span>
              <h3 id="seller-register-sms-title" className="mt-1 text-lg font-semibold text-seller-navy sm:text-xl">Verify your mobile number</h3>
              <p className="mx-auto mt-2 max-w-xs text-sm text-seller-muted">Enter the 6-digit code sent to <strong className="text-seller-navy">+91 {formData.phone}</strong></p>
            </div>
            {smsSuccess && <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-seller-success-200 bg-seller-success-50 px-3.5 py-2.5 text-sm text-seller-success-700 animate-seller-slide-down"><i className="bi bi-check-circle-fill mt-0.5" /><span>{smsSuccess}</span></div>}
            {smsError && <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-seller-danger-200 bg-seller-danger-50 px-3.5 py-2.5 text-sm text-seller-danger-700 animate-seller-shake"><i className="bi bi-exclamation-triangle-fill mt-0.5" /><span>{smsError}</span></div>}
            <div className="mt-6">
              <label htmlFor="seller-sms-otp" className="mb-3 block text-center text-xs font-semibold text-seller-navy">Enter verification code</label>
              <OtpInput id="seller-sms-otp" length={LIMITS.otp} value={smsOtp} onChange={(v) => { setSmsOtp(v); if (smsError) setSmsError(""); }} disabled={smsVerifying} error={Boolean(smsError)} />
            </div>
            <button type="button" onClick={verifyFirebaseSmsOtp} disabled={smsVerifying || smsSending || smsOtp.length !== 6} className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-seller-navy px-5 py-3.5 text-sm font-semibold text-white shadow-seller-button transition-all hover:bg-seller-navy-hover disabled:opacity-60 focus:outline-none">
              {smsVerifying ? <><Spinner /> Verifying...</> : <>Verify mobile number <i className="bi bi-check-circle-fill" /></>}
            </button>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2 text-xs text-seller-muted">
              <span>Didn't receive the code?</span>
              <button type="button" onClick={resendFirebaseSmsOtp} disabled={smsCooldown > 0 || smsSending || smsVerifying} className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-semibold text-seller-gold-700 transition hover:bg-seller-gold-50 hover:text-seller-gold-800 disabled:text-seller-text-faint disabled:bg-transparent focus:outline-none">
                {smsCooldown > 0 ? <><i className="bi bi-clock-history" /> Resend in {smsCooldown}s</> : <><i className="bi bi-arrow-repeat" /> Resend OTP</>}
              </button>
            </div>
            <p className="mt-4 text-center text-[10px] text-seller-text-faint">
              Protected by reCAPTCHA —{" "}
              <a href="https://policies.google.com/privacy" target="_blank" rel="noreferrer" className="underline">Privacy</a>{" "}
              &amp;{" "}
              <a href="https://policies.google.com/terms" target="_blank" rel="noreferrer" className="underline">Terms</a>
            </p>
          </div>
        </div>
      )}

      {verificationMethod === "telegram" && telegramLink && (
        <div role="dialog" aria-modal="true" aria-labelledby="seller-register-telegram-title" className="fixed inset-0 z-50 flex items-end justify-center bg-seller-navy-deep/70 p-0 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="relative max-h-[94vh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-seller-sapphire-200/50 bg-gradient-to-b from-white to-seller-sapphire-50/40 p-5 shadow-seller-modal animate-seller-sheet-up sm:max-h-[calc(100vh-2rem)] sm:rounded-3xl sm:p-8 sm:animate-seller-modal-in">
            <div className="absolute inset-x-0 top-0 h-1.5 rounded-t-3xl bg-gradient-to-r from-seller-sapphire-300 via-seller-sapphire-500 to-seller-sapphire-300" />
            <button type="button" onClick={closeTelegramModal} disabled={telegramChecking} aria-label="Close Telegram verification" className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-lg bg-seller-ivory-dark text-seller-muted transition hover:bg-seller-ivory-dark hover:text-seller-navy disabled:opacity-60 focus:outline-none">
              <i className="bi bi-x-lg" />
            </button>
            {!telegramLinked ? (
              <>
                <div className="pr-8 text-center">
                  <div className="relative mx-auto flex h-14 w-14 items-center justify-center sm:h-16 sm:w-16">
                    <span className="absolute inset-0 -z-10 rounded-2xl bg-seller-sapphire-300/30 blur-lg" />
                    <span className="absolute inset-0 animate-ping rounded-2xl bg-seller-sapphire-300/40 motion-reduce:animate-none" />
                    <div className="relative flex h-14 w-14 items-center justify-center rounded-2xl border border-seller-sapphire-200 bg-seller-sapphire-50 text-xl text-seller-sapphire-500 shadow-sm sm:h-16 sm:w-16 sm:text-2xl"><i className="bi bi-telegram" /></div>
                  </div>
                  <span className="mt-3 block text-[11px] font-bold tracking-[0.2em] text-seller-sapphire-600">TELEGRAM VERIFICATION</span>
                  <h3 id="seller-register-telegram-title" className="mt-1 text-lg font-semibold text-seller-navy sm:text-xl">Connect your Telegram account</h3>
                  <p className="mx-auto mt-2 max-w-xs text-sm text-seller-muted">Open Telegram, tap <strong className="text-seller-navy">Start</strong> in the SJR CROWNIA bot, then come back here.</p>
                </div>
                <ol className="mt-5 space-y-2.5 text-sm text-seller-muted">
                  <li className="flex items-start gap-2.5"><span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-seller-sapphire-100 text-[11px] font-bold text-seller-sapphire-700">1</span>Tap <b className="mx-1">Open Telegram</b> below.</li>
                  <li className="flex items-start gap-2.5"><span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-seller-sapphire-100 text-[11px] font-bold text-seller-sapphire-700">2</span>Press <b className="mx-1">Start</b> in the bot chat.</li>
                  <li className="flex items-start gap-2.5"><span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-seller-sapphire-100 text-[11px] font-bold text-seller-sapphire-700">3</span>We'll detect the connection automatically.</li>
                </ol>
                <button type="button" onClick={handleOpenTelegram} disabled={telegramChecking} className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-seller-sapphire-500 px-4 py-3.5 text-sm font-semibold text-white transition hover:bg-seller-sapphire-600 disabled:opacity-60 focus:outline-none">
                  <i className="bi bi-telegram" /> Open Telegram <i className="bi bi-box-arrow-up-right" />
                </button>
                <div className="mt-4 flex items-center justify-center gap-2 text-xs text-seller-muted">
                  {telegramChecking ? <><Spinner className="border-seller-border border-t-seller-navy" /> Checking connection...</> : <><span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-seller-sapphire-400 opacity-75" /><span className="relative inline-flex h-2 w-2 rounded-full bg-seller-sapphire-500" /></span> Waiting for Start...</>}
                </div>
                <button type="button" onClick={handleCheckTelegram} disabled={telegramChecking} className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-seller-border bg-white px-4 py-2.5 text-sm font-medium text-seller-navy transition hover:bg-seller-ivory disabled:opacity-60 focus:outline-none">
                  <i className="bi bi-arrow-clockwise" /> I pressed Start — Check Now
                </button>
                {telegramLinkExpiresAt && <small className="mt-4 flex items-center justify-center gap-1.5 text-center text-xs text-seller-text-faint"><i className="bi bi-clock" /> Link expires at {new Date(telegramLinkExpiresAt).toLocaleString()}</small>}
              </>
            ) : (
              <div className="py-4 text-center">
                <div className="relative mx-auto flex h-14 w-14 items-center justify-center sm:h-16 sm:w-16">
                  <span className="absolute inset-0 -z-10 rounded-full bg-seller-success-300/40 blur-lg" />
                  <div className="animate-seller-check-bounce flex h-14 w-14 items-center justify-center rounded-full bg-seller-success-500 text-2xl text-white shadow-lg shadow-seller-success-500/30 sm:h-16 sm:w-16 sm:text-3xl"><i className="bi bi-check-lg" /></div>
                </div>
                <h3 className="mt-4 text-lg font-semibold text-seller-navy sm:text-xl">Telegram connected!</h3>
                <p className="mt-2 text-sm text-seller-muted">Your verification code has been sent to Telegram. Redirecting…</p>
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
};

const FormSection = ({ index, title, subtitle, children }) => (
  <section className="rounded-2xl border border-seller-border bg-white p-4 sm:p-5">
    <div className="mb-4 flex items-center gap-3 border-b border-seller-border-light pb-3">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-seller-navy text-[11px] font-bold text-seller-gold-300">{index}</span>
      <div>
        <strong className="block text-sm font-semibold text-seller-navy">{title}</strong>
        <small className="text-xs text-seller-text-faint">{subtitle}</small>
      </div>
    </div>
    {children}
  </section>
);

const Field = ({ label, htmlFor, children, error, required = false, className = "" }) => (
  <div className={`min-w-0 ${className}`}>
    <div className="mb-1.5 flex items-center justify-between gap-2">
      <label htmlFor={htmlFor} className="text-sm font-medium text-seller-text-secondary">
        {label}
        {required && <span className="ml-0.5 text-seller-danger-500" aria-hidden="true">*</span>}
      </label>
    </div>
    {children}
    {error && <small className="mt-1.5 block text-xs leading-relaxed text-seller-danger-600" role="alert">{error}</small>}
  </div>
);

const MethodButton = ({ selected, onClick, disabled, icon, title }) => (
  <button
    type="button" role="radio" aria-checked={selected} onClick={onClick} disabled={disabled}
    className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium transition-all duration-200 disabled:cursor-not-allowed disabled:opacity-60 focus:outline-none ${
      selected ? "bg-white text-seller-navy shadow-sm ring-1 ring-seller-border/50" : "text-seller-muted hover:text-seller-navy"
    }`}
  >
    <i className={`bi ${icon} ${selected ? "text-seller-gold-600" : "text-seller-text-faint"}`} />
    <span>{title}</span>
  </button>
);

const ConnectedBanner = ({ title, copy }) => (
  <div className="mt-3 flex items-start gap-3 rounded-xl border border-seller-success-200 bg-seller-success-50 p-3.5 animate-seller-slide-down">
    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-seller-success-500 text-white"><i className="bi bi-check-circle-fill text-sm" /></div>
    <div className="text-sm">
      <strong className="block text-seller-success-800">{title}</strong>
      <span className="text-seller-success-700">{copy}</span>
    </div>
  </div>
);

export default SellerRegister;