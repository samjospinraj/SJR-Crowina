import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { Link, useNavigate } from "react-router-dom";
import "bootstrap-icons/font/bootstrap-icons.css";

import {
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signOut,
} from "firebase/auth";

import { firebaseAuth } from "../../../../config/firebase";
import { useSeller } from "../../../../contexts/seller/SellerContext";
import sellerAuthApi from "../../../../api/seller/sellerAuthApi";

/* =========================================================
   SJR CROWNIA
   SELLER REGISTRATION OTP
   FILE: src/pages/seller/auth/SellerRegisterOtp.jsx

   ✅ FIXED OTP BOXES & FULLY RESPONSIVE
   ---------------------------------------------------------
   • OTP boxes are now perfect rounded rectangles.
   • Fixed circle/distortion issue caused by flex/global CSS.
   • Right panel stacks nicely on mobile.
   • Hidden reCAPTCHA challenge container (no cut-off popups).
   • Wiped innerHTML on resend to prevent "already rendered".
========================================================= */

const SELLER_PENDING_REGISTRATION_KEY = "sjr_crownia_seller_pending_registration";

const OTP_LENGTH = 6;
const DEFAULT_OTP_VALIDITY_SECONDS = 10 * 60;
const DEFAULT_RESEND_SECONDS = 60;
const FIREBASE_SMS_RESEND_SECONDS = 60;

const IS_DEV = Boolean(import.meta.env?.DEV);
const devWarn = (...args) => IS_DEV && console.warn(...args);
const devError = (...args) => IS_DEV && console.error(...args);

/* =========================================================
   HELPERS
========================================================= */

const unwrapResponseData = (response) => {
  if (!response || typeof response !== "object") return null;
  if (response.data !== undefined) {
    if (response.data && typeof response.data === "object" && response.data.data !== undefined && response.data.message === undefined) {
      return response.data.data;
    }
    return response.data;
  }
  return response;
};

const getFirebaseErrorMessage = (error) => {
  const code = error?.code || "";
  switch (code) {
    case "auth/invalid-verification-code": return "The verification code is incorrect. Please check and try again.";
    case "auth/code-expired": return "This verification code has expired. Please request a new code.";
    case "auth/too-many-requests": return "Too many attempts. Please wait a while before trying again.";
    case "auth/quota-exceeded": return "SMS verification limit reached. Please try again later.";
    case "auth/invalid-phone-number": return "The mobile number is invalid.";
    case "auth/missing-phone-number": return "Mobile number is missing.";
    case "auth/captcha-check-failed": return "Security verification failed. Please try again.";
    case "auth/network-request-failed": return "Network error. Check your connection.";
    case "auth/invalid-app-credential": return "Firebase security verification failed.";
    case "auth/session-expired": return "The verification session expired.";
    default: return error?.message || "Unable to complete Firebase SMS verification.";
  }
};

const Spinner = ({ className = "" }) => (
  <span aria-hidden="true" className={`inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent ${className}`} />
);

/* =========================================================
   OTP INPUT COMPONENT
   ---------------------------------------------------------
   Uses strict fixed width/height to prevent browser
   stretching (which caused the circle issue).
========================================================= */
const VisualOtpInput = ({ value, onChange, disabled, error, onKeyDown }) => {
  const inputsRef = useRef([]);

  const handleChange = (index, e) => {
    const val = e.target.value.replace(/[^0-9]/g, "");
    if (!val) {
      const newValue = value.split("");
      newValue[index] = "";
      onChange(newValue.join(""));
      return;
    }

    if (val.length > 1) {
      const pasted = val.slice(0, OTP_LENGTH);
      onChange(pasted);
      const nextFocus = Math.min(pasted.length, OTP_LENGTH - 1);
      inputsRef.current[nextFocus]?.focus();
      return;
    }

    const newValue = value.split("");
    newValue[index] = val;
    onChange(newValue.join("").slice(0, OTP_LENGTH));

    if (index < OTP_LENGTH - 1) {
      inputsRef.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index, e) => {
    if (e.key === "Backspace" && !value[index] && index > 0) {
      inputsRef.current[index - 1]?.focus();
    }
    if (onKeyDown) onKeyDown(e);
  };

  return (
    <div className={`flex w-full items-center justify-between gap-2 sm:justify-center sm:gap-3 ${error ? "animate-seller-shake" : ""}`}>
      {Array.from({ length: OTP_LENGTH }).map((_, index) => (
        <input
          key={index}
          ref={(el) => (inputsRef.current[index] = el)}
          type="text"
          inputMode="numeric"
          autoComplete={index === 0 ? "one-time-code" : "off"}
          maxLength={1}
          value={value[index] || ""}
          disabled={disabled}
          onChange={(e) => handleChange(index, e)}
          onKeyDown={(e) => handleKeyDown(index, e)}
          onFocus={(e) => e.target.select()}
          className={`appearance-none flex h-12 w-10 shrink-0 items-center justify-center rounded-xl border text-center text-lg font-bold text-seller-navy outline-none transition-all duration-150 sm:h-14 sm:w-12 sm:text-xl focus:ring-0 focus:outline-none ${
            error
              ? "border-seller-danger-300 bg-seller-danger-50"
              : value[index]
              ? "border-seller-gold-500 bg-seller-gold-50"
              : "border-seller-border bg-white focus:border-seller-gold-500"
          } disabled:cursor-not-allowed disabled:opacity-60`}
        />
      ))}
    </div>
  );
};

/* =========================================================
   MAIN COMPONENT
========================================================= */
const SellerRegisterOtp = () => {
  const navigate = useNavigate();
  const { seller, loading } = useSeller();

  const [pendingRegistration, setPendingRegistration] = useState(null);
  const [pageChecking, setPageChecking] = useState(true);

  const [otp, setOtp] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [sending, setSending] = useState(false);
  const [creatingAccount, setCreatingAccount] = useState(false);

  const [otpError, setOtpError] = useState("");
  const [otpSuccess, setOtpSuccess] = useState("");
  const [registrationComplete, setRegistrationComplete] = useState(false);

  const [smsModalOpen, setSmsModalOpen] = useState(false);
  const [smsOtp, setSmsOtp] = useState("");
  const [smsVerifying, setSmsVerifying] = useState(false);
  const [smsError, setSmsError] = useState("");
  const [smsSuccess, setSmsSuccess] = useState("");
  const [smsResendSeconds, setSmsResendSeconds] = useState(0);

  const recaptchaVerifierRef = useRef(null);
  const recaptchaContainerRef = useRef(null);
  const smsConfirmationResultRef = useRef(null);

  const verifyAbortRef = useRef(null);
  const resendAbortRef = useRef(null);
  const registerAbortRef = useRef(null);
  const firebasePhoneAbortRef = useRef(null);

  const [otpSeconds, setOtpSeconds] = useState(DEFAULT_OTP_VALIDITY_SECONDS);
  const [resendSeconds, setResendSeconds] = useState(DEFAULT_RESEND_SECONDS);

  const calculateSeconds = (dateValue, fallback) => {
    if (!dateValue) return fallback;
    const target = new Date(dateValue).getTime();
    if (Number.isNaN(target)) return fallback;
    return Math.max(0, Math.ceil((target - Date.now()) / 1000));
  };

  const updatePendingRegistration = useCallback((updates) => {
    setPendingRegistration((previous) => {
      if (!previous) return previous;
      const updated = { ...previous, ...updates };
      try {
        sessionStorage.setItem(SELLER_PENDING_REGISTRATION_KEY, JSON.stringify(updated));
      } catch (storageError) {
        devWarn("Unable to persist registration update:", storageError);
      }
      return updated;
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    const loadPendingRegistration = () => {
      try {
        const saved = sessionStorage.getItem(SELLER_PENDING_REGISTRATION_KEY);
        if (!saved) {
          navigate("/seller/register", { replace: true });
          return;
        }
        const parsed = JSON.parse(saved);
        if (!parsed || !parsed.registrationId || !parsed.email || !parsed.phone || !parsed.verificationMethod) {
          sessionStorage.removeItem(SELLER_PENDING_REGISTRATION_KEY);
          navigate("/seller/register", { replace: true });
          return;
        }

        if (parsed.verificationMethod !== "sms") {
          const calculatedOtpSeconds = calculateSeconds(parsed.otpExpiresAt, DEFAULT_OTP_VALIDITY_SECONDS);
          if (calculatedOtpSeconds <= 0 && parsed.otpExpiresAt) {
            sessionStorage.removeItem(SELLER_PENDING_REGISTRATION_KEY);
            navigate("/seller/register", { replace: true, state: { otpExpired: true } });
            return;
          }
          if (!cancelled) {
            setOtpSeconds(calculatedOtpSeconds);
            setResendSeconds(calculateSeconds(parsed.resendAllowedAt, DEFAULT_RESEND_SECONDS));
          }
        }
        if (!cancelled) setPendingRegistration(parsed);
      } catch (error) {
        sessionStorage.removeItem(SELLER_PENDING_REGISTRATION_KEY);
        navigate("/seller/register", { replace: true });
      } finally {
        if (!cancelled) setPageChecking(false);
      }
    };
    loadPendingRegistration();
    return () => { cancelled = true; };
  }, [navigate]);

  useEffect(() => {
    if (!loading && !pageChecking && seller) navigate("/seller/dashboard", { replace: true });
  }, [seller, loading, pageChecking, navigate]);

  useEffect(() => {
    if (pendingRegistration?.verificationMethod === "sms" || otpSeconds <= 0) return;
    const timer = window.setInterval(() => setOtpSeconds((p) => (p > 0 ? p - 1 : 0)), 1000);
    return () => window.clearInterval(timer);
  }, [otpSeconds, pendingRegistration]);

  useEffect(() => {
    if (pendingRegistration?.verificationMethod === "sms" || resendSeconds <= 0) return;
    const timer = window.setInterval(() => setResendSeconds((p) => (p > 0 ? p - 1 : 0)), 1000);
    return () => window.clearInterval(timer);
  }, [resendSeconds, pendingRegistration]);

  useEffect(() => {
    if (smsResendSeconds <= 0) return;
    const timer = window.setInterval(() => setSmsResendSeconds((p) => (p > 0 ? p - 1 : 0)), 1000);
    return () => window.clearInterval(timer);
  }, [smsResendSeconds]);

  /* ✅ FIX: Wipe the container's innerHTML to avoid "already rendered" on resend */
  const disposeFirebase = useCallback(() => {
    if (recaptchaVerifierRef.current) {
      try { recaptchaVerifierRef.current.clear(); } catch (error) {}
      recaptchaVerifierRef.current = null;
    }
    smsConfirmationResultRef.current = null;
    if (recaptchaContainerRef.current) {
      recaptchaContainerRef.current.innerHTML = "";
    }
    signOut(firebaseAuth).catch(() => {});
  }, []);

  useEffect(() => {
    return () => {
      [verifyAbortRef, resendAbortRef, registerAbortRef, firebasePhoneAbortRef].forEach((ref) => {
        if (ref.current) try { ref.current.abort(); } catch {}
      });
      disposeFirebase();
    };
  }, [disposeFirebase]);

  const formatTime = (totalSeconds) => {
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  };

  const otpExpired = pendingRegistration?.verificationMethod !== "sms" && otpSeconds <= 0;
  const otpTimerPercentage = Math.min(100, Math.max(0, (otpSeconds / DEFAULT_OTP_VALIDITY_SECONDS) * 100));

  const destination = useMemo(() => {
    if (!pendingRegistration) return "";
    if (pendingRegistration.verificationMethod === "email") return pendingRegistration.email;
    if (pendingRegistration.verificationMethod === "telegram" && pendingRegistration.telegramChatId) return `Telegram Chat ID ${pendingRegistration.telegramChatId}`;
    if (pendingRegistration.phone) return `+91 ${pendingRegistration.phone}`;
    return "";
  }, [pendingRegistration]);

  const verificationLabel = useMemo(() => {
    const labels = { email: "Email", sms: "SMS", telegram: "Telegram" };
    return labels[pendingRegistration?.verificationMethod] || "Verification";
  }, [pendingRegistration]);

  const verificationIcon = useMemo(() => {
    const icons = { email: "bi-envelope-fill", sms: "bi-chat-left-text-fill", telegram: "bi-telegram" };
    return icons[pendingRegistration?.verificationMethod] || "bi-shield-check";
  }, [pendingRegistration]);

  const maskedPhone = useMemo(() => {
    const phone = String(pendingRegistration?.phone || "");
    if (phone.length < 4) return `+91 ${phone}`;
    return `+91 ••••••${phone.slice(-4)}`;
  }, [pendingRegistration]);

  const isBusy = verifying || sending || creatingAccount || smsVerifying;

  const createSellerAccount = async () => {
    if (!pendingRegistration) return;
    if (registerAbortRef.current) try { registerAbortRef.current.abort(); } catch {}
    const controller = new AbortController();
    registerAbortRef.current = controller;

    try {
      setCreatingAccount(true);
      setOtpError("");
      const response = await sellerAuthApi.registerSeller({ registrationId: pendingRegistration.registrationId }, { signal: controller.signal });
      const unwrapped = unwrapResponseData(response) || response || {};

      if (pendingRegistration.verificationMethod === "sms") {
        updatePendingRegistration({ firebasePhoneVerified: true, firebasePhoneVerifiedAt: new Date().toISOString() });
      }
      setRegistrationComplete(true);
      setOtpSuccess(unwrapped?.message || "Seller account created successfully.");
      sessionStorage.removeItem(SELLER_PENDING_REGISTRATION_KEY);

      window.setTimeout(() => {
        navigate("/seller/login", { replace: true, state: { registered: true, email: pendingRegistration.email } });
      }, 1500);
      return true;
    } catch (registerError) {
      if (registerError?.name === "AbortError") return false;
      setOtpError(registerError?.message || "Verification succeeded, but the account could not be created.");
      return false;
    } finally {
      setCreatingAccount(false);
      registerAbortRef.current = null;
    }
  };

  const handleVerifyOtp = async () => {
    setOtpError(""); setOtpSuccess("");
    if (!pendingRegistration) return navigate("/seller/register", { replace: true });
    if (pendingRegistration.verificationMethod === "sms") return;
    if (otpExpired) return setOtpError("This code has expired. Please request a new code.");
    if (otp.length !== OTP_LENGTH) return setOtpError("Please enter the 6-digit code.");
    
    if (verifyAbortRef.current) try { verifyAbortRef.current.abort(); } catch {}
    const controller = new AbortController();
    verifyAbortRef.current = controller;

    try {
      setVerifying(true);
      const requestBody = {
        registrationId: pendingRegistration.registrationId, email: pendingRegistration.email, phone: pendingRegistration.phone,
        otp, verificationMethod: pendingRegistration.verificationMethod,
        ...(pendingRegistration.verificationMethod === "telegram" ? { telegramChatId: pendingRegistration.telegramChatId } : {}),
      };
      
      const response = await sellerAuthApi.verifyOtp(requestBody, { signal: controller.signal });
      const unwrapped = unwrapResponseData(response) || response || {};
      setOtpSuccess(unwrapped?.message || "OTP verified successfully.");
      await createSellerAccount();
    } catch (verifyError) {
      if (verifyError?.name === "AbortError") return;
      if (verifyError?.code === "OTP_EXPIRED") setOtpSeconds(0);
      setOtpError(verifyError?.message || "Unable to verify code.");
    } finally {
      setVerifying(false);
      verifyAbortRef.current = null;
    }
  };

  const createRecaptchaVerifier = useCallback(() => {
    if (recaptchaVerifierRef.current) return recaptchaVerifierRef.current;
    if (!recaptchaContainerRef.current) throw new Error("reCAPTCHA container not found.");
    
    // Ensure container is clean before creating a new verifier
    recaptchaContainerRef.current.innerHTML = "";

    const verifier = new RecaptchaVerifier(firebaseAuth, recaptchaContainerRef.current, {
      size: "invisible",
      "expired-callback": () => { 
        try { recaptchaVerifierRef.current?.clear(); } catch {} 
        recaptchaVerifierRef.current = null; 
        if (recaptchaContainerRef.current) recaptchaContainerRef.current.innerHTML = "";
      },
    });
    recaptchaVerifierRef.current = verifier;
    return verifier;
  }, []);

  const handleSendFirebaseSms = async () => {
    if (!pendingRegistration || pendingRegistration.verificationMethod !== "sms" || sending || smsVerifying || creatingAccount) return;
    try {
      setSending(true); setOtpError(""); setSmsError(""); setSmsSuccess("");
      const phone = String(pendingRegistration.phone || "").replace(/\D/g, "");
      if (!/^[6-9]\d{9}$/.test(phone)) throw new Error("The registered mobile number is invalid.");

      const appVerifier = createRecaptchaVerifier();
      const confirmationResult = await signInWithPhoneNumber(firebaseAuth, `+91${phone}`, appVerifier);
      
      smsConfirmationResultRef.current = confirmationResult;
      setSmsOtp(""); setSmsError(""); setSmsSuccess(`Code sent to ${maskedPhone}.`);
      setSmsResendSeconds(FIREBASE_SMS_RESEND_SECONDS);
      setSmsModalOpen(true);
    } catch (error) {
      setSmsError(getFirebaseErrorMessage(error));
      if (error?.code === "auth/captcha-check-failed" || error?.code === "auth/invalid-app-credential") {
        disposeFirebase();
      }
    } finally {
      setSending(false);
    }
  };

  const handleVerifyFirebaseSms = async () => {
    setSmsError(""); setSmsSuccess("");
    if (!pendingRegistration) return;
    if (smsOtp.length !== OTP_LENGTH) return setSmsError("Enter the 6-digit code.");
    
    const confirmationResult = smsConfirmationResultRef.current;
    if (!confirmationResult) return setSmsError("Session expired. Request a new code.");

    let firebaseVerificationSucceeded = false;
    if (firebasePhoneAbortRef.current) try { firebasePhoneAbortRef.current.abort(); } catch {}
    const controller = new AbortController();
    firebasePhoneAbortRef.current = controller;

    try {
      setSmsVerifying(true);
      const credential = await confirmationResult.confirm(smsOtp);
      if (!credential?.user) throw new Error("Firebase could not verify the mobile number.");
      firebaseVerificationSucceeded = true;
      
      const firebaseIdToken = await credential.user.getIdToken(true);
      const response = await sellerAuthApi.verifyFirebasePhone({ registrationId: pendingRegistration.registrationId, firebaseIdToken }, { signal: controller.signal });
      const unwrapped = unwrapResponseData(response) || response || {};

      setSmsSuccess(unwrapped?.message || "Mobile verified.");
      setOtpSuccess(unwrapped?.message || "Mobile verified.");
      
      await signOut(firebaseAuth).catch(() => {});
      smsConfirmationResultRef.current = null;
      setSmsModalOpen(false);
      
      await createSellerAccount();
    } catch (error) {
      if (error?.name === "AbortError") return;
      if (error?.code === "auth/invalid-verification-code") setSmsError("Incorrect code. Please check and try again.");
      else setSmsError(getFirebaseErrorMessage(error));
    } finally {
      if (firebaseVerificationSucceeded) await signOut(firebaseAuth).catch(() => {});
      setSmsVerifying(false);
      firebasePhoneAbortRef.current = null;
    }
  };

  const handleResendFirebaseSms = async () => {
    if (smsResendSeconds > 0 || sending || smsVerifying || creatingAccount || !pendingRegistration) return;
    try {
      setSending(true); setSmsError(""); setSmsSuccess("");
      const phone = String(pendingRegistration.phone || "").replace(/\D/g, "");
      if (!/^[6-9]\d{9}$/.test(phone)) throw new Error("Invalid mobile number.");
      
      // Clear old verifier before creating a new one
      disposeFirebase();

      const appVerifier = createRecaptchaVerifier();
      const confirmationResult = await signInWithPhoneNumber(firebaseAuth, `+91${phone}`, appVerifier);
      smsConfirmationResultRef.current = confirmationResult;
      
      setSmsOtp(""); setSmsResendSeconds(FIREBASE_SMS_RESEND_SECONDS);
      setSmsSuccess(`New code sent to ${maskedPhone}.`);
    } catch (error) {
      setSmsError(getFirebaseErrorMessage(error));
      if (error?.code === "auth/captcha-check-failed" || error?.code === "auth/invalid-app-credential") {
        disposeFirebase();
      }
    } finally {
      setSending(false);
    }
  };

  const handleResendOtp = async () => {
    if (pendingRegistration?.verificationMethod === "sms" || resendSeconds > 0 || sending || verifying || creatingAccount || registrationComplete || !pendingRegistration) return;
    if (resendAbortRef.current) try { resendAbortRef.current.abort(); } catch {}
    const controller = new AbortController();
    resendAbortRef.current = controller;

    try {
      setSending(true); setOtpError(""); setOtpSuccess("");
      const requestBody = { registrationId: pendingRegistration.registrationId, email: pendingRegistration.email, phone: pendingRegistration.phone, verificationMethod: pendingRegistration.verificationMethod };
      const response = await sellerAuthApi.resendOtp(requestBody, { signal: controller.signal });
      const unwrapped = unwrapResponseData(response) || response || {};
      
      const otpSentAt = unwrapped?.otpSentAt || new Date().toISOString();
      const otpExpiresAt = unwrapped?.otpExpiresAt || new Date(Date.now() + DEFAULT_OTP_VALIDITY_SECONDS * 1000).toISOString();
      const resendAllowedAt = unwrapped?.resendAllowedAt || new Date(Date.now() + DEFAULT_RESEND_SECONDS * 1000).toISOString();
      
      updatePendingRegistration({ otpSentAt, otpExpiresAt, resendAllowedAt });
      setOtp(""); setOtpSeconds(calculateSeconds(otpExpiresAt, DEFAULT_OTP_VALIDITY_SECONDS)); setResendSeconds(calculateSeconds(resendAllowedAt, DEFAULT_RESEND_SECONDS));
      setOtpSuccess(unwrapped?.message || `New code sent to ${destination}.`);
    } catch (err) {
      if (err?.name === "AbortError") return;
      setOtpError(err?.message || "Unable to resend code.");
    } finally {
      setSending(false);
      resendAbortRef.current = null;
    }
  };

  const handleChangeDetails = () => {
    if (isBusy) return;
    if (smsModalOpen) setSmsModalOpen(false);
    disposeFirebase();
    sessionStorage.removeItem(SELLER_PENDING_REGISTRATION_KEY);
    navigate("/seller/register", { replace: true });
  };

  /* =======================================================
     RENDER
  ======================================================= */
  if (pageChecking || !pendingRegistration) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-seller-cream">
        <div className="flex flex-col items-center gap-4 text-seller-navy animate-seller-fade-up">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white shadow-seller-md">
            <i className="bi bi-crown-fill text-2xl text-seller-gold-500" />
          </div>
          <Spinner className="h-6 w-6 text-seller-navy" />
          <p className="text-sm font-medium">Preparing verification...</p>
        </div>
      </main>
    );
  }

  return (
    <main className="relative min-h-screen overflow-x-hidden bg-seller-cream py-8 sm:py-12 lg:py-20">
      {/* BACKGROUND */}
      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="absolute -left-32 -top-32 h-72 w-72 rounded-full bg-seller-gold-200/40 blur-3xl animate-seller-bg-one sm:h-96 sm:w-96" />
        <div className="absolute -bottom-32 -right-32 h-72 w-72 rounded-full bg-seller-navy/5 blur-3xl animate-seller-bg-two sm:h-96 sm:w-96" />
      </div>

      {/* CARD CONTAINER */}
      <div className="mx-auto w-full max-w-4xl px-4 sm:px-6">
        <div className="overflow-hidden rounded-3xl border border-seller-border bg-white shadow-seller-xl shadow-seller-navy/5 animate-seller-fade-up">
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px]">
            
            {/* LEFT: MAIN FORM */}
            <div className="flex flex-col px-5 py-8 sm:px-10 sm:py-10">
              
              {/* HEADER */}
              <div className="mb-8 text-center sm:text-left">
                <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-seller-gold-200 bg-seller-gold-50 text-seller-gold-600 shadow-sm sm:mx-0">
                  <i className="bi bi-shield-lock-fill text-2xl" />
                </div>
                <span className="text-[10px] font-bold tracking-[0.22em] text-seller-gold-600">VERIFY YOUR ACCOUNT</span>
                <h1 className="mt-1.5 text-2xl font-semibold text-seller-navy sm:text-3xl">Enter Verification Code</h1>
                <p className="mt-2 text-sm text-seller-muted">
                  We've sent a 6-digit code via <strong className="text-seller-navy">{verificationLabel}</strong> to <strong className="text-seller-navy">{destination}</strong>
                </p>
              </div>

              {/* ALERTS */}
              {otpError && (
                <div role="alert" className="mb-6 flex items-start gap-3 rounded-xl border border-seller-danger-200 bg-seller-danger-50 px-4 py-3 text-sm text-seller-danger-700 animate-seller-shake">
                  <i className="bi bi-exclamation-triangle-fill mt-0.5 shrink-0" />
                  <span className="flex-1">{otpError}</span>
                  <button type="button" onClick={() => setOtpError("")} aria-label="Close error" className="shrink-0 rounded-md p-0.5 text-seller-danger-400 transition hover:bg-seller-danger-100 hover:text-seller-danger-600">
                    <i className="bi bi-x text-base" />
                  </button>
                </div>
              )}
              {otpSuccess && (
                <div role="status" className="mb-6 flex items-start gap-3 rounded-xl border border-seller-success-200 bg-seller-success-50 px-4 py-3 text-sm text-seller-success-700 animate-seller-slide-down">
                  <i className="bi bi-check-circle-fill mt-0.5 shrink-0" />
                  <span>{otpSuccess}</span>
                </div>
              )}

              {/* SMS ACTION PANEL */}
              {pendingRegistration.verificationMethod === "sms" && (
                <div className="rounded-2xl border border-seller-border bg-seller-ivory p-5 sm:p-6 animate-seller-form-reveal">
                  <div className="mb-4 flex items-start justify-between">
                    <div>
                      <span className="text-[10px] font-bold tracking-[0.18em] text-seller-gold-600">FIREBASE SMS</span>
                      <h2 className="text-lg font-semibold text-seller-navy">Verify your mobile</h2>
                    </div>
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white shadow-sm text-seller-navy">
                      <i className="bi bi-phone-fill" />
                    </div>
                  </div>

                  <div className="mb-6 flex items-center gap-3 rounded-xl border border-seller-border-light bg-white p-4">
                    <i className="bi bi-shield-check text-seller-success-500 text-xl" />
                    <div>
                      <strong className="block text-sm text-seller-navy">Secure verification</strong>
                      <span className="text-xs text-seller-muted">Firebase will send a code to <strong className="text-seller-navy">{maskedPhone}</strong></span>
                    </div>
                  </div>

                  <button type="button" onClick={handleSendFirebaseSms} disabled={isBusy || registrationComplete} className="flex w-full items-center justify-center gap-2 rounded-xl bg-seller-navy px-5 py-3.5 text-sm font-semibold text-white shadow-seller-button transition-all hover:bg-seller-navy-hover disabled:opacity-60">
                    {sending ? <><Spinner /> Sending SMS...</> : <><i className="bi bi-chat-left-text-fill" /> Send SMS Verification Code <i className="bi bi-arrow-right" /></>}
                  </button>
                  {smsError && <div className="mt-4 flex items-start gap-2 text-xs text-seller-danger-600"><i className="bi bi-exclamation-circle-fill mt-0.5" /> <span>{smsError}</span></div>}
                </div>
              )}

              {/* EMAIL / TELEGRAM OTP PANEL */}
              {pendingRegistration.verificationMethod !== "sms" && (
                <div className="rounded-2xl border border-seller-border bg-seller-ivory p-5 sm:p-6 animate-seller-form-reveal">
                  
                  {/* TIMER */}
                  <div className="mb-6 flex items-center justify-between">
                    <div className="flex items-center gap-2 text-sm">
                      <i className={`bi ${otpExpired ? "bi-clock-history text-seller-danger-500" : "bi-clock-fill text-seller-gold-500"}`} />
                      <span className={`font-medium ${otpExpired ? "text-seller-danger-600" : "text-seller-navy"}`}>
                        {otpExpired ? "Code Expired" : `Expires in ${formatTime(otpSeconds)}`}
                      </span>
                    </div>
                    <span className="text-xs font-medium text-seller-muted">{otp.length} / {OTP_LENGTH}</span>
                  </div>
                  <div className="mb-6 h-1.5 w-full overflow-hidden rounded-full bg-seller-ivory-dark">
                    <div className={`h-full rounded-full transition-all duration-1000 ${otpExpired ? "bg-seller-danger-400" : "bg-seller-gold-500"}`} style={{ width: `${otpTimerPercentage}%` }} />
                  </div>

                  <VisualOtpInput value={otp} onChange={setOtp} disabled={isBusy || registrationComplete || otpExpired} error={!!otpError} onKeyDown={(e) => e.key === "Enter" && otp.length === OTP_LENGTH && !isBusy && !otpExpired && handleVerifyOtp()} />

                  <button type="button" onClick={handleVerifyOtp} disabled={isBusy || otp.length !== OTP_LENGTH || registrationComplete || otpExpired} className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-seller-navy px-5 py-3.5 text-sm font-semibold text-white shadow-seller-button transition-all hover:bg-seller-navy-hover disabled:opacity-60">
                    {verifying ? <><Spinner /> Verifying Code...</> : creatingAccount ? <><Spinner /> Creating Account...</> : registrationComplete ? <><i className="bi bi-check-circle-fill" /> Account Created</> : otpExpired ? <><i className="bi bi-clock-history" /> Code Expired</> : <>Verify & Create Account <i className="bi bi-arrow-right" /></>}
                  </button>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-seller-muted">
                    <span>Didn't receive the code?</span>
                    <button type="button" onClick={handleResendOtp} disabled={resendSeconds > 0 || isBusy || registrationComplete} className="font-semibold text-seller-gold-700 transition hover:text-seller-gold-800 disabled:text-seller-text-faint">
                      {sending ? "Sending..." : resendSeconds > 0 ? `Resend in ${resendSeconds}s` : "Resend Code"}
                    </button>
                  </div>
                </div>
              )}

              {/* FOOTER ACTIONS */}
              <div className="mt-8 flex flex-col items-center justify-between gap-4 border-t border-seller-border-light pt-6 text-sm text-seller-muted sm:flex-row">
                <button type="button" onClick={handleChangeDetails} disabled={isBusy} className="flex items-center gap-1.5 font-medium transition hover:text-seller-navy disabled:opacity-50">
                  <i className="bi bi-arrow-left" /> Change details
                </button>
                <Link to="/seller/login" className="flex items-center gap-1.5 font-medium transition hover:text-seller-navy">
                  Already have an account? <strong className="text-seller-navy">Sign In</strong>
                </Link>
              </div>

            </div>

            {/* RIGHT: SUMMARY PANEL */}
            <aside className="flex flex-col border-t border-seller-border-light bg-seller-ivory p-6 lg:border-l lg:border-t-0">
              <div className="mb-6 flex items-center gap-2 text-xs font-bold tracking-[0.15em] text-seller-gold-600">
                <i className="bi bi-person-vcard-fill text-base" /> REGISTRATION DETAILS
              </div>
              <div className="space-y-4 text-sm">
                <div className="rounded-xl border border-seller-border bg-white p-3.5 shadow-sm">
                  <span className="mb-1 block text-[10px] font-semibold text-seller-text-faint">REGISTRATION ID</span>
                  <strong className="font-mono text-seller-navy">#{pendingRegistration.registrationId}</strong>
                </div>
                <div>
                  <span className="mb-0.5 block text-xs text-seller-muted">Email</span>
                  <strong className="truncate block text-seller-navy">{pendingRegistration.email}</strong>
                </div>
                <div>
                  <span className="mb-0.5 block text-xs text-seller-muted">Mobile</span>
                  <strong className="flex items-center gap-1.5 text-seller-navy"><i className="bi bi-phone-fill text-seller-text-faint" /> +91 {pendingRegistration.phone}</strong>
                </div>
                <div>
                  <span className="mb-0.5 block text-xs text-seller-muted">Method</span>
                  <strong className="flex items-center gap-1.5 text-seller-navy"><i className={`bi ${verificationIcon} text-seller-text-faint`} /> {verificationLabel}</strong>
                </div>
              </div>

              <div className="mt-auto pt-6">
                <div className="rounded-xl border border-seller-gold-200 bg-seller-gold-50 p-4 text-xs text-seller-gold-800">
                  <i className="bi bi-shield-check mb-2 block text-lg text-seller-gold-600" />
                  <strong className="mb-1 block">Safe & Secure</strong>
                  <span>SJR CROWNIA will never ask for your OTP over the phone or email.</span>
                </div>
              </div>
            </aside>

          </div>
        </div>
      </div>

      {/* ✅ HIDDEN RECAPTCHA CONTAINER */}
      {/* It needs a physical size to render the invisible challenge, but visibility:hidden keeps it out of sight */}
      <div 
        ref={recaptchaContainerRef} 
        id="seller-register-recaptcha" 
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
          zIndex: -1
        }}
      />

      {/* FIREBASE SMS MODAL */}
      {smsModalOpen && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-end justify-center bg-seller-navy-deep/70 p-0 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="relative max-h-[94vh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-seller-border bg-white p-5 shadow-seller-xl animate-seller-sheet-up sm:max-h-[calc(100vh-2rem)] sm:rounded-3xl sm:p-8 sm:animate-seller-modal-in">
            
            <div className="mb-6 flex items-start justify-between">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-seller-gold-50 text-seller-gold-600">
                <i className="bi bi-phone-fill text-xl" />
              </div>
              <button type="button" onClick={() => setSmsModalOpen(false)} disabled={smsVerifying || creatingAccount} className="flex h-8 w-8 items-center justify-center rounded-full bg-seller-ivory-dark text-seller-muted transition hover:bg-seller-ivory-dark hover:text-seller-navy disabled:opacity-50">
                <i className="bi bi-x-lg" />
              </button>
            </div>

            <div className="mb-6 text-center">
              <span className="text-[10px] font-bold tracking-[0.2em] text-seller-gold-600">FIREBASE SECURE VERIFICATION</span>
              <h2 className="mt-1 text-xl font-semibold text-seller-navy">Verify your mobile</h2>
              <p className="mt-1 text-sm text-seller-muted">Enter the 6-digit code sent to <strong className="text-seller-navy">{maskedPhone}</strong></p>
            </div>

            {smsError && (
              <div className="mb-4 flex items-start gap-2 rounded-xl border border-seller-danger-200 bg-seller-danger-50 p-3 text-sm text-seller-danger-700 animate-seller-shake">
                <i className="bi bi-exclamation-triangle-fill mt-0.5 shrink-0" /><span>{smsError}</span>
              </div>
            )}
            {smsSuccess && (
              <div className="mb-4 flex items-start gap-2 rounded-xl border border-seller-success-200 bg-seller-success-50 p-3 text-sm text-seller-success-700">
                <i className="bi bi-check-circle-fill mt-0.5 shrink-0" /><span>{smsSuccess}</span>
              </div>
            )}

            <VisualOtpInput value={smsOtp} onChange={setSmsOtp} disabled={smsVerifying || creatingAccount} error={!!smsError} onKeyDown={(e) => e.key === "Enter" && smsOtp.length === OTP_LENGTH && !smsVerifying && handleVerifyFirebaseSms()} />

            <button type="button" onClick={handleVerifyFirebaseSms} disabled={smsOtp.length !== OTP_LENGTH || smsVerifying || creatingAccount} className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-seller-navy px-5 py-3.5 text-sm font-semibold text-white shadow-seller-button transition-all hover:bg-seller-navy-hover disabled:opacity-60">
              {smsVerifying ? <><Spinner /> Verifying...</> : <><i className="bi bi-shield-check" /> Verify Mobile Number</>}
            </button>

            <div className="mt-4 flex items-center justify-between text-xs text-seller-muted">
              <span>Didn't receive the SMS?</span>
              <button type="button" onClick={handleResendFirebaseSms} disabled={smsResendSeconds > 0 || sending || smsVerifying} className="font-semibold text-seller-gold-700 transition hover:text-seller-gold-800 disabled:text-seller-text-faint">
                {sending ? "Sending..." : smsResendSeconds > 0 ? `Resend in ${smsResendSeconds}s` : "Resend code"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
};

export default SellerRegisterOtp;