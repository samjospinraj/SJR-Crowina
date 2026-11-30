import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import { useLocation, useNavigate } from "react-router-dom";
import "bootstrap-icons/font/bootstrap-icons.css";

import { RecaptchaVerifier, signInWithPhoneNumber } from "firebase/auth";
import { firebaseAuth } from "../../../../config/firebase";
import { useSeller } from "../../../../contexts/seller/SellerContext";
import sellerAuthApi from "../../../../api/seller/sellerAuthApi";

/* =========================================================
   SJR CROWNIA
   SELLER LOGIN OTP VERIFICATION
   FILE: src/pages/seller/auth/SellerLoginOtp.jsx

   ✅ FIXES IN THIS REVISION
   ---------------------------------------------------------
   • Fixed OTP inputs stretching into circles on mobile.
   • Hidden reCAPTCHA challenge container (no cut-off popups).
   • Wiped innerHTML on resend to prevent "already rendered".
========================================================= */

const PENDING_LOGIN_KEY = "sjr_crownia_seller_pending_login";
const FIREBASE_SMS_STARTED_KEY = "sjr_crownia_seller_firebase_sms_started";
const OTP_LENGTH = 6;
const SMS_RESEND_COOLDOWN_SECONDS = 60;

const ALLOWED_SELLER_ROLES = ["seller", "admin", "super_admin"];

const IS_DEV = Boolean(import.meta.env?.DEV);
const devLog = (...args) => IS_DEV && console.log(...args);
const devError = (...args) => IS_DEV && console.error(...args);

const Spinner = ({ className = "" }) => (
  <span aria-hidden="true" className={`inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent ${className}`} />
);

/* =========================================================
   HELPERS
========================================================= */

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

const extractToken = (response) => {
  const data = unwrapResponseData(response);
  if (!data) return null;
  return data.token || data.accessToken || data.sellerToken || data.sellerAccessToken || null;
};

const extractSeller = (response) => {
  const data = unwrapResponseData(response);
  if (!data) return null;
  return data.seller || data.user || data.sellerInfo || null;
};

/* =========================================================
   VISUAL OTP INPUT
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
    <div className={`flex w-full items-center justify-center gap-1.5 sm:gap-3 ${error ? "animate-seller-shake" : ""}`}>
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
          className={`appearance-none flex h-14 w-10 shrink-0 items-center justify-center rounded-xl border text-center text-xl font-bold text-seller-navy outline-none transition-all duration-150 sm:h-16 sm:w-12 sm:text-2xl focus:ring-0 focus:outline-none ${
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
const SellerLoginOtp = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { loginSeller } = useSeller();

  const [pendingLogin, setPendingLogin] = useState(null);
  const [otp, setOtp] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [smsSending, setSmsSending] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [otpRemainingSeconds, setOtpRemainingSeconds] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const [maxAttempts, setMaxAttempts] = useState(5);

  const confirmationResultRef = useRef(null);
  const recaptchaVerifierRef = useRef(null);
  const smsSendingRef = useRef(false);

  const verifyAbortRef = useRef(null);
  const resendAbortRef = useRef(null);

  const normalizedMethod = String(pendingLogin?.verificationMethod || "email").trim().toLowerCase();
  const isSms = normalizedMethod === "sms";
  const isTelegram = normalizedMethod === "telegram";

  const getFirebaseErrorMessage = useCallback((firebaseError) => {
    switch (firebaseError?.code) {
      case "auth/invalid-verification-code": return "Invalid SMS verification code. Please check and try again.";
      case "auth/code-expired": return "The Firebase SMS code has expired. Please request a new code.";
      case "auth/too-many-requests": return "Too many SMS attempts. Please wait and try again later.";
      case "auth/quota-exceeded": return "Firebase SMS quota exceeded. Try again later.";
      case "auth/missing-verification-code": return "Please enter the SMS verification code.";
      case "auth/invalid-phone-number": return "The seller mobile number is not valid for Firebase SMS.";
      case "auth/captcha-check-failed": return "reCAPTCHA verification failed. Please send the SMS again.";
      case "auth/network-request-failed": return "Network error while contacting Firebase.";
      case "auth/session-expired": return "Firebase verification session expired.";
      case "auth/missing-phone-number": return "Seller mobile number is missing.";
      case "auth/operation-not-allowed": return "Firebase Phone Auth is not enabled.";
      default: return firebaseError?.message || "Unable to complete Firebase SMS verification.";
    }
  }, []);

  /* ✅ FIX: Wipe the container's innerHTML to avoid "already rendered" on resend */
  const disposeFirebase = useCallback(() => {
    confirmationResultRef.current = null;
    if (recaptchaVerifierRef.current) {
      try { recaptchaVerifierRef.current.clear(); } catch (err) { devError(err); }
      recaptchaVerifierRef.current = null;
    }
    const container = document.getElementById("seller-login-recaptcha-container");
    if (container) {
      container.innerHTML = "";
    }
  }, []);

  const getRecaptchaVerifier = useCallback(async () => {
    if (recaptchaVerifierRef.current) return recaptchaVerifierRef.current;
    
    // Ensure container is clean before creating a new verifier
    const container = document.getElementById("seller-login-recaptcha-container");
    if (container) {
      container.innerHTML = "";
    }

    const verifier = new RecaptchaVerifier(firebaseAuth, "seller-login-recaptcha-container", {
      size: "invisible",
      callback: () => devLog("Firebase reCAPTCHA verified."),
      "expired-callback": () => {
        disposeFirebase();
        setError("reCAPTCHA expired. Please send the SMS OTP again.");
      },
    });
    recaptchaVerifierRef.current = verifier;
    await verifier.render();
    return verifier;
  }, [disposeFirebase]);

  const updateOtpTimer = useCallback((expiresAt) => {
    if (!expiresAt) return setOtpRemainingSeconds(0);
    const expires = new Date(expiresAt).getTime();
    if (Number.isNaN(expires)) return setOtpRemainingSeconds(0);
    setOtpRemainingSeconds(Math.max(0, Math.ceil((expires - Date.now()) / 1000)));
  }, []);

  const updateResendTimer = useCallback((allowedAt) => {
    if (!allowedAt) return setRemainingSeconds(0);
    const allowed = new Date(allowedAt).getTime();
    if (Number.isNaN(allowed)) return setRemainingSeconds(0);
    setRemainingSeconds(Math.max(0, Math.ceil((allowed - Date.now()) / 1000)));
  }, []);

  useEffect(() => {
    try {
      const stored = sessionStorage.getItem(PENDING_LOGIN_KEY);
      if (!stored) {
        navigate("/seller/login", { replace: true });
        return;
      }
      const parsed = JSON.parse(stored);
      if (!parsed?.sellerId || !parsed?.email || !parsed?.verificationMethod) {
        sessionStorage.removeItem(PENDING_LOGIN_KEY);
        sessionStorage.removeItem(FIREBASE_SMS_STARTED_KEY);
        navigate("/seller/login", { replace: true });
        return;
      }
      setPendingLogin(parsed);
      setMaxAttempts(Number(parsed.maxAttempts) || 5);

      if (parsed.otpExpiresAt) updateOtpTimer(parsed.otpExpiresAt);
      else setOtpRemainingSeconds(0);

      if (parsed.resendAllowedAt) updateResendTimer(parsed.resendAllowedAt);

      if (String(parsed.verificationMethod).trim().toLowerCase() === "sms" && parsed.firebaseSmsResendAllowedAt) {
        updateResendTimer(parsed.firebaseSmsResendAllowedAt);
      }
    } catch (loadError) {
      devError("Pending seller login load error:", loadError);
      sessionStorage.removeItem(PENDING_LOGIN_KEY);
      sessionStorage.removeItem(FIREBASE_SMS_STARTED_KEY);
      navigate("/seller/login", { replace: true });
    }
  }, [navigate, updateOtpTimer, updateResendTimer]);

  useEffect(() => {
    if (!pendingLogin) return undefined;
    const timer = setInterval(() => {
      if (isSms) {
        if (pendingLogin.firebaseSmsResendAllowedAt) updateResendTimer(pendingLogin.firebaseSmsResendAllowedAt);
        else setRemainingSeconds(0);
        return;
      }
      if (pendingLogin.otpExpiresAt) updateOtpTimer(pendingLogin.otpExpiresAt);
      if (pendingLogin.resendAllowedAt) updateResendTimer(pendingLogin.resendAllowedAt);
    }, 1000);
    return () => clearInterval(timer);
  }, [pendingLogin, isSms, updateOtpTimer, updateResendTimer]);

  const formatSeconds = (seconds) => {
    const minutes = Math.floor(seconds / 60);
    const remaining = seconds % 60;
    return `${String(minutes).padStart(2, "0")}:${String(remaining).padStart(2, "0")}`;
  };

  const maskedEmail = String(pendingLogin?.email || "").replace(/^(.{2})(.*)(@.*)$/, (_match, first, middle, domain) => {
    return `${first}${"*".repeat(Math.min(middle.length, 5))}${domain}`;
  });

  const maskPhone = (phone) => {
    const value = String(phone || "").trim();
    if (!value) return "your mobile number";
    const digits = value.replace(/\D/g, "");
    if (digits.length < 7) return value;
    if (value.startsWith("+91") && digits.length >= 10) return `+91 ******${digits.slice(-4)}`;
    return `${value.slice(0, 3)}******${digits.slice(-4)}`;
  };

  const startFirebaseSms = useCallback(async ({ resend = false } = {}) => {
    if (smsSendingRef.current || !pendingLogin || !isSms) return false;
    if (pendingLogin.firebasePhoneAuth !== true) {
      setError("Firebase SMS authentication is not enabled for this login.");
      return false;
    }
    const phoneNumber = String(pendingLogin.firebasePhoneNumber || "").trim();
    if (!phoneNumber) {
      setError("Firebase phone number is missing. Please login again.");
      return false;
    }
    if (resend && remainingSeconds > 0) {
      setError(`Please wait ${remainingSeconds} seconds before requesting another SMS.`);
      return false;
    }

    try {
      smsSendingRef.current = true;
      setSmsSending(true);
      if (resend) setResending(true);
      setError(""); setSuccess("");
      if (resend) disposeFirebase();

      const appVerifier = await getRecaptchaVerifier();
      const confirmationResult = await signInWithPhoneNumber(firebaseAuth, phoneNumber, appVerifier);
      confirmationResultRef.current = confirmationResult;

      const resendAllowedAt = new Date(Date.now() + SMS_RESEND_COOLDOWN_SECONDS * 1000).toISOString();
      const updatedLogin = { ...pendingLogin, firebaseSmsSentAt: new Date().toISOString(), firebaseSmsResendAllowedAt: resendAllowedAt, firebaseSmsStarted: true };

      setPendingLogin(updatedLogin);
      sessionStorage.setItem(PENDING_LOGIN_KEY, JSON.stringify(updatedLogin));
      sessionStorage.setItem(FIREBASE_SMS_STARTED_KEY, String(pendingLogin.loginId));

      setRemainingSeconds(SMS_RESEND_COOLDOWN_SECONDS);
      setOtp(""); setAttempts(0);
      setSuccess(resend ? "A new SMS code has been sent." : "SMS code sent to your mobile number.");
      return true;
    } catch (firebaseError) {
      devError("Firebase SMS send error:", firebaseError);
      disposeFirebase();
      if (!resend && pendingLogin?.loginId) sessionStorage.removeItem(FIREBASE_SMS_STARTED_KEY);
      setError(getFirebaseErrorMessage(firebaseError));
      return false;
    } finally {
      smsSendingRef.current = false;
      setSmsSending(false);
      setResending(false);
    }
  }, [pendingLogin, isSms, remainingSeconds, disposeFirebase, getRecaptchaVerifier, getFirebaseErrorMessage]);

  useEffect(() => {
    if (!pendingLogin || !isSms) return;
    if (pendingLogin.firebasePhoneAuth !== true) return setError("Firebase SMS authentication is not enabled.");
    if (!pendingLogin.firebasePhoneNumber) return setError("Seller mobile number is missing.");

    const alreadyStarted = sessionStorage.getItem(FIREBASE_SMS_STARTED_KEY);
    if (alreadyStarted === String(pendingLogin.loginId)) return;

    sessionStorage.setItem(FIREBASE_SMS_STARTED_KEY, String(pendingLogin.loginId));
    startFirebaseSms({ resend: false });
  }, [pendingLogin, isSms, startFirebaseSms]);

  const handleVerify = async (event) => {
    event.preventDefault();
    if (verifying) return;
    setError(""); setSuccess("");

    if (!pendingLogin) return setError("Login session expired. Please login again.");
    if (!/^\d{6}$/.test(otp)) return setError("Please enter the 6-digit OTP.");
    if (!isSms && otpRemainingSeconds <= 0) return setError("OTP has expired. Please request a new OTP.");
    if (isSms && !confirmationResultRef.current) return setError("Firebase SMS session is not available. Request a new code.");

    const controller = new AbortController();
    verifyAbortRef.current = controller;

    try {
      setVerifying(true);
      let requestBody = null;

      if (isSms) {
        try {
          const confirmationResult = confirmationResultRef.current;
          if (!confirmationResult) throw new Error("Firebase session not available.");
          const firebaseResult = await confirmationResult.confirm(otp);
          if (!firebaseResult?.user) throw new Error("Firebase user not returned.");
          const firebaseIdToken = await firebaseResult.user.getIdToken(true);
          if (!firebaseIdToken) throw new Error("Firebase ID token not received.");
          requestBody = { sellerId: pendingLogin.sellerId, email: pendingLogin.email, verificationMethod: "sms", firebaseIdToken };
        } catch (firebaseVerifyError) {
          devError("Firebase SMS OTP verification error:", firebaseVerifyError);
          if (firebaseVerifyError?.code === "auth/code-expired") disposeFirebase();
          throw firebaseVerifyError;
        }
      } else {
        requestBody = { sellerId: pendingLogin.sellerId, email: pendingLogin.email, otp, verificationMethod: pendingLogin.verificationMethod };
      }

      const response = await sellerAuthApi.verifyLoginOtp(requestBody, { signal: controller.signal });
      if (response?.success !== true) throw new Error(response?.message || "OTP verification failed.");

      const token = extractToken(response);
      const seller = extractSeller(response);
      if (!token) throw new Error("Auth token not received.");
      if (!seller) throw new Error("Seller info not received.");

      const role = String(seller.role || "").trim().toLowerCase();
      if (!ALLOWED_SELLER_ROLES.includes(role)) throw new Error("This account does not have seller portal access.");

      const sellerId = seller.id || seller._id || seller.sellerId;
      if (!sellerId) throw new Error("Seller account ID not received.");

      const contextResult = await Promise.resolve(loginSeller(seller, token));
      if (contextResult && contextResult.success === false) throw new Error(contextResult.message || "Unable to create session.");

      sessionStorage.removeItem(PENDING_LOGIN_KEY);
      sessionStorage.removeItem(FIREBASE_SMS_STARTED_KEY);
      disposeFirebase();

      setSuccess("OTP verified successfully. Redirecting...");
      const from = location.state?.from;
      const unwrapped = unwrapResponseData(response) || {};

      setTimeout(() => {
        if (from?.pathname && from.pathname !== "/seller/login" && from.pathname !== "/seller/login/verify-otp") {
          navigate(`${from.pathname}${from.search || ""}${from.hash || ""}`, { replace: true });
          return;
        }
        navigate(unwrapped.redirectTo || "/seller/dashboard", { replace: true });
      }, 800);
    } catch (verifyError) {
      if (verifyError?.name === "AbortError") return;
      devError("Seller OTP verification error:", verifyError);

      if (String(verifyError?.code || "").startsWith("auth/")) return setError(getFirebaseErrorMessage(verifyError));
      if (verifyError?.code === "REQUEST_TIMEOUT") return setError("Request timed out. Try again.");
      if (verifyError?.code === "NETWORK_ERROR") return setError("Network error. Check your connection.");

      switch (verifyError?.code) {
        case "INVALID_OTP":
          setAttempts(Number(verifyError.data?.attempts) || 0);
          setMaxAttempts(Number(verifyError.data?.maxAttempts) || 5);
          setError(verifyError.message || "Invalid OTP.");
          break;
        case "OTP_MAX_ATTEMPTS":
        case "OTP_LOCKED":
          setError(verifyError.message || "Too many attempts. Try again later.");
          break;
        case "OTP_EXPIRED":
          setError("OTP has expired. Please request a new OTP.");
          break;
        case "LOGIN_SESSION_EXPIRED":
          sessionStorage.removeItem(PENDING_LOGIN_KEY);
          sessionStorage.removeItem(FIREBASE_SMS_STARTED_KEY);
          disposeFirebase();
          setError("Login session expired. Please login again.");
          break;
        default:
          setError(verifyError?.message || "Unable to verify OTP. Please try again.");
      }
    } finally {
      setVerifying(false);
      verifyAbortRef.current = null;
    }
  };

  const handleResend = async () => {
    if (resending || verifying || smsSending || !pendingLogin) return;
    
    if (isSms) {
      if (remainingSeconds > 0) return setError(`Wait ${remainingSeconds}s before requesting another SMS.`);
      await startFirebaseSms({ resend: true });
      return;
    }

    if (remainingSeconds > 0) return setError(`Wait ${remainingSeconds}s before requesting another OTP.`);

    const controller = new AbortController();
    resendAbortRef.current = controller;

    try {
      setResending(true); setError(""); setSuccess("");
      const response = await sellerAuthApi.resendLoginOtp({ signal: controller.signal });
      if (response?.success !== true) throw new Error(response?.message || "Unable to resend OTP.");

      const unwrapped = unwrapResponseData(response) || {};
      const updatedLogin = {
        ...pendingLogin,
        otpExpiresIn: unwrapped.otpExpiresIn ?? pendingLogin.otpExpiresIn,
        otpExpiresAt: unwrapped.otpExpiresAt ?? pendingLogin.otpExpiresAt,
        resendCooldown: unwrapped.resendCooldown ?? pendingLogin.resendCooldown,
        resendAllowedAt: unwrapped.resendAllowedAt ?? pendingLogin.resendAllowedAt,
      };

      setPendingLogin(updatedLogin);
      sessionStorage.setItem(PENDING_LOGIN_KEY, JSON.stringify(updatedLogin));

      if (unwrapped.otpExpiresAt) updateOtpTimer(unwrapped.otpExpiresAt);
      if (unwrapped.resendAllowedAt) updateResendTimer(unwrapped.resendAllowedAt);

      setOtp(""); setAttempts(0);
      setSuccess(isTelegram ? "A new Telegram OTP has been sent." : "A new Email OTP has been sent.");
    } catch (resendError) {
      if (resendError?.name === "AbortError") return;
      devError("Seller OTP resend error:", resendError);

      if (resendError?.code === "OTP_RESEND_COOLDOWN") {
        if (resendError.data?.resendAllowedAt) {
          const updatedLogin = { ...pendingLogin, resendAllowedAt: resendError.data.resendAllowedAt };
          setPendingLogin(updatedLogin);
          sessionStorage.setItem(PENDING_LOGIN_KEY, JSON.stringify(updatedLogin));
          updateResendTimer(resendError.data.resendAllowedAt);
        }
        setError(resendError.message || "Please wait before requesting another OTP.");
        return;
      }
      if (resendError?.code === "LOGIN_SESSION_EXPIRED") {
        sessionStorage.removeItem(PENDING_LOGIN_KEY);
        sessionStorage.removeItem(FIREBASE_SMS_STARTED_KEY);
        setError("Login session expired. Please login again.");
        return;
      }
      setError(resendError?.message || "Unable to resend OTP.");
    } finally {
      setResending(false);
      resendAbortRef.current = null;
    }
  };

  const handleBackToLogin = () => {
    if (verifying || resending || smsSending) return;
    sessionStorage.removeItem(PENDING_LOGIN_KEY);
    sessionStorage.removeItem(FIREBASE_SMS_STARTED_KEY);
    disposeFirebase();
    navigate("/seller/login", { replace: true });
  };

  useEffect(() => {
    return () => {
      if (verifyAbortRef.current) try { verifyAbortRef.current.abort(); } catch {}
      if (resendAbortRef.current) try { resendAbortRef.current.abort(); } catch {}
      disposeFirebase();
    };
  }, [disposeFirebase]);

  /* =======================================================
     RENDER
  ======================================================= */
  if (!pendingLogin) {
    return (
      <main className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-seller-cream px-4 py-12">
        <div className="w-full max-w-md rounded-3xl border border-seller-border bg-white p-8 text-center shadow-seller-xl shadow-seller-navy/5">
          <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-seller-danger-50 text-seller-danger-600">
            <i className="bi bi-shield-lock-fill text-2xl" />
          </div>
          <h1 className="text-xl font-semibold text-seller-navy">Login Session Expired</h1>
          <p className="mt-2 text-sm text-seller-muted">Please login again to continue.</p>
          <button type="button" onClick={handleBackToLogin} className="mt-6 w-full rounded-xl bg-seller-navy px-5 py-3.5 text-sm font-semibold text-white shadow-seller-button transition-all hover:bg-seller-navy-hover">
            Back to Login
          </button>
        </div>
      </main>
    );
  }

  const methodLabel = isSms ? "SMS" : isTelegram ? "Telegram" : "Email";
  const methodIcon = isSms ? "bi-phone-fill" : isTelegram ? "bi-telegram" : "bi-envelope-fill";
  const destinationValue = isSms ? maskPhone(pendingLogin.firebasePhoneNumber) : isTelegram ? "Your linked Telegram account" : maskedEmail;
  const firebaseSmsReady = isSms && pendingLogin.firebasePhoneAuth === true && Boolean(pendingLogin.firebasePhoneNumber);

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-seller-cream px-4 py-8 sm:px-6 sm:py-12">
      
      {/* BACKGROUND */}
      <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute -left-[10%] -top-[10%] h-[40rem] w-[40rem] rounded-full bg-seller-gold-200/40 blur-[100px] animate-seller-bg-one" />
        <div className="absolute -bottom-[10%] -right-[10%] h-[30rem] w-[30rem] rounded-full bg-seller-navy/5 blur-[80px] animate-seller-bg-two" />
        <div aria-hidden="true" className="absolute inset-0 opacity-[0.02] seller-grid-background" />
      </div>

      {/* BRAND */}
      <div className="mb-6 sm:mb-8 flex flex-col items-center justify-center animate-seller-fade-up">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-seller-gold-200 bg-white p-2 shadow-sm">
          <img src="/images/sjr-crownia.png" alt="Logo" className="h-full w-full object-contain" onError={(e) => { e.target.style.display = 'none'; e.target.nextSibling.style.display = 'block'; }} />
          <i className="bi bi-crown-fill hidden text-xl text-seller-gold-500" />
        </div>
        <h1 className="mt-3 text-base font-bold tracking-widest text-seller-navy">SJR CROWNIA</h1>
      </div>

      {/* CARD */}
      <div className="w-full max-w-md overflow-hidden rounded-3xl border border-white/60 bg-white/80 shadow-[0_8px_40px_rgb(0,0,0,0.04)] backdrop-blur-xl animate-seller-fade-up" style={{ animationDelay: "100ms" }}>
        <div className="p-5 sm:p-8">
          
          <div className="mb-6 text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-seller-gold-50 text-seller-gold-600 border border-seller-gold-200">
              <i className="bi bi-shield-check text-xl" />
            </div>
            <h2 className="text-xl sm:text-2xl font-semibold text-seller-navy">Verify Your Login</h2>
            <p className="mt-1 text-sm text-seller-muted">
              Enter the 6-digit code sent via <strong className="text-seller-navy">{methodLabel}</strong>
            </p>
          </div>

          {/* DESTINATION BOX */}
          <div className="mb-6 flex items-center gap-3 rounded-xl border border-seller-border bg-seller-ivory p-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white shadow-sm text-seller-navy">
              <i className={`bi ${methodIcon}`} />
            </div>
            <div className="min-w-0 flex-1">
              <span className="block text-[10px] font-bold tracking-wider text-seller-gold-600 uppercase">Code sent to</span>
              <strong className="block truncate text-sm text-seller-navy">{destinationValue}</strong>
            </div>
          </div>

          {/* ALERTS */}
          {isSms && !firebaseSmsReady && (
            <div className="mb-4 flex items-start gap-2 rounded-xl border border-seller-danger-200 bg-seller-danger-50 p-3 text-sm text-seller-danger-700">
              <i className="bi bi-exclamation-triangle-fill mt-0.5 shrink-0" />
              <span>Firebase SMS verification is not available for this session.</span>
            </div>
          )}
          {error && (
            <div role="alert" className="mb-4 flex items-start gap-2 rounded-xl border border-seller-danger-200 bg-seller-danger-50 p-3 text-sm text-seller-danger-700 animate-seller-shake">
              <i className="bi bi-exclamation-triangle-fill mt-0.5 shrink-0" />
              <span className="flex-1">{error}</span>
            </div>
          )}
          {success && (
            <div role="status" className="mb-4 flex items-start gap-2 rounded-xl border border-seller-success-200 bg-seller-success-50 p-3 text-sm text-seller-success-700 animate-seller-slide-down">
              <i className="bi bi-check-circle-fill mt-0.5 shrink-0" />
              <span>{success}</span>
            </div>
          )}

          {/* FORM */}
          <form onSubmit={handleVerify} noValidate className="flex flex-col gap-5">
            
            {/* OTP INPUT */}
            <div>
              <VisualOtpInput 
                value={otp} 
                onChange={(val) => { setOtp(val); if (error) setError(""); if (success) setSuccess(""); }} 
                disabled={verifying || (isSms ? !firebaseSmsReady || !confirmationResultRef.current : otpRemainingSeconds <= 0)} 
                error={!!error}
                onKeyDown={(e) => e.key === "Enter" && otp.length === OTP_LENGTH && !verifying && handleVerify(e)}
              />
            </div>

            {/* TIMER & ATTEMPTS */}
            <div className="flex flex-col items-center gap-2 text-xs text-seller-muted">
              {isSms ? (
                remainingSeconds > 0 ? (
                  <span className="flex items-center gap-1.5"><i className="bi bi-clock text-seller-gold-500" /> New SMS available in <strong className="text-seller-navy">{remainingSeconds}s</strong></span>
                ) : (
                  <span className="flex items-center gap-1.5"><i className="bi bi-check-circle text-seller-success-500" /> You can request a new SMS code.</span>
                )
              ) : otpRemainingSeconds > 0 ? (
                <span className="flex items-center gap-1.5"><i className="bi bi-clock text-seller-gold-500" /> OTP expires in <strong className="text-seller-navy">{formatSeconds(otpRemainingSeconds)}</strong></span>
              ) : (
                <span className="flex items-center gap-1.5 text-seller-danger-600"><i className="bi bi-clock-history" /> OTP expired</span>
              )}

              {!isSms && attempts > 0 && (
                <span className="flex items-center gap-1.5 text-seller-danger-600"><i className="bi bi-info-circle-fill" /> Attempts used: <strong>{attempts} / {maxAttempts}</strong></span>
              )}
            </div>

            {/* SUBMIT */}
            <button
              type="submit"
              disabled={verifying || otp.length !== OTP_LENGTH || (isSms ? !firebaseSmsReady || !confirmationResultRef.current : otpRemainingSeconds <= 0)}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-seller-navy px-5 py-3.5 text-sm font-semibold text-white shadow-[0_4px_14px_0_rgb(7,29,73,0.2)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-seller-navy-hover hover:shadow-[0_6px_20px_rgb(7,29,73,0.3)] active:translate-y-0 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0 focus:outline-none focus:ring-2 focus:ring-seller-navy focus:ring-offset-2"
            >
              {verifying ? <><Spinner /> Verifying...</> : <>Verify & Continue <i className="bi bi-arrow-right" /></>}
            </button>
          </form>

          {/* ✅ HIDDEN RECAPTCHA CONTAINER */}
          {/* It needs a physical size to render the invisible challenge, but visibility:hidden keeps it out of sight */}
          <div 
            id="seller-login-recaptcha-container" 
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

          {/* RESEND */}
          <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-2 text-sm text-seller-muted">
            <span>Didn't receive the code?</span>
            {remainingSeconds > 0 ? (
              <span className="font-medium text-seller-text-faint">Resend in {remainingSeconds}s</span>
            ) : (
              <button type="button" onClick={handleResend} disabled={resending || verifying || smsSending || (isSms && !firebaseSmsReady)} className="font-semibold text-seller-gold-700 transition hover:text-seller-gold-800 disabled:opacity-50">
                {resending || smsSending ? "Sending..." : isSms ? "Resend SMS" : "Resend OTP"}
              </button>
            )}
          </div>

        </div>
      </div>

      {/* FOOTER ACTIONS */}
      <div className="mt-8 flex w-full max-w-md flex-col items-center gap-4 text-sm animate-seller-fade-up" style={{ animationDelay: "200ms" }}>
        <button type="button" onClick={handleBackToLogin} disabled={verifying || resending || smsSending} className="flex items-center gap-1.5 font-medium text-seller-text-faint transition hover:text-seller-navy disabled:opacity-50">
          <i className="bi bi-arrow-left" /> Back to Login
        </button>
        <div className="flex items-center gap-1.5 text-xs text-seller-text-faint">
          <i className="bi bi-shield-lock-fill" /> Secure Verification
        </div>
      </div>

    </main>
  );
};

export default SellerLoginOtp;