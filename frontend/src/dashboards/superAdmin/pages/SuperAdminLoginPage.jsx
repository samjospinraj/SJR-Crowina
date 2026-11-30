import React, { useEffect, useRef, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import "bootstrap-icons/font/bootstrap-icons.css";
import QRCode from "react-qr-code";

import {
  loginSuperAdmin,
  clearAuthError,
  clearAuthMessage,
  selectSuperAdminLoginLoading,
  selectSuperAdminAuthError,
  selectSuperAdminAuthMessage,
  selectIsSuperAdminAuthenticated,
  selectMfaRequired,
  selectMfaSetupRequired,
  selectMfaEnrollment,
  selectMfaConfirmLoading,
  selectMfaEnrollLoading,
  confirmSuperAdminMfa,
  enrollSuperAdminMfa,
  hydrateSuperAdminAuth,
  selectSuperAdminHydrated,
  selectLastAuthError,
  setMfaRequired,
  setMfaSetupRequired,
  setMfaEnrollment,
  setMfaPendingToken,
  logout,
} from "../../../redux/super_admin/slices/superAdminAuthSlice";

/* =========================================================
   CONSTANTS
========================================================= */
const HYDRATION_TIMEOUT_MS = 3000;
const OTP_AUTOSUBMIT_DEBOUNCE_MS = 120;

/* =========================================================
   SPINNER
========================================================= */
const Spinner = ({ className = "" }) => (
  <span
    aria-hidden="true"
    className={`inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent ${className}`}
  />
);

/* =========================================================
   RECOVERY KEY NORMALIZER
   Strip whitespace + dashes, uppercase, regroup every 4.
========================================================= */
const normalizeRecoveryKey = (raw) => {
  const flat = String(raw ?? "")
    .toUpperCase()
    .replace(/[^A-Z2-7]/g, "");
  if (!flat) return "";
  return flat.match(/.{1,4}/g).join("-");
};

/* =========================================================
   OTP INPUT
   Responsive sizing for 320px viewports.
========================================================= */
const OtpInput = ({
  value,
  onChange,
  disabled,
  error,
  shakeKey = 0,
  onComplete,
}) => {
  const inputsRef = useRef([]);
  const OTP_LENGTH = 6;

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
      inputsRef.current[Math.min(pasted.length, OTP_LENGTH - 1)]?.focus();
      if (pasted.length === OTP_LENGTH && typeof onComplete === "function") {
        onComplete(pasted);
      }
      return;
    }
    const newValue = value.split("");
    newValue[index] = val;
    const next = newValue.join("").slice(0, OTP_LENGTH);
    onChange(next);
    if (index < OTP_LENGTH - 1) inputsRef.current[index + 1]?.focus();
    if (next.length === OTP_LENGTH && typeof onComplete === "function") {
      onComplete(next);
    }
  };

  const handleKeyDown = (index, e) => {
    if (e.key === "Backspace" && !value[index] && index > 0) {
      inputsRef.current[index - 1]?.focus();
    }
    if (e.key === "ArrowLeft" && index > 0) {
      e.preventDefault();
      inputsRef.current[index - 1]?.focus();
    }
    if (e.key === "ArrowRight" && index < OTP_LENGTH - 1) {
      e.preventDefault();
      inputsRef.current[index + 1]?.focus();
    }
  };

  return (
    <div
      key={shakeKey}
      role="group"
      aria-label="6-digit verification code"
      className={`flex w-full items-center justify-between gap-1.5 xs:gap-2 sm:justify-center sm:gap-3 ${
        error ? "animate-seller-shake" : ""
      }`}
    >
      {Array.from({ length: OTP_LENGTH }).map((_, index) => (
        <input
          key={index}
          ref={(el) => (inputsRef.current[index] = el)}
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={1}
          value={value[index] || ""}
          disabled={disabled}
          aria-label={`Digit ${index + 1} of ${OTP_LENGTH}`}
          aria-invalid={error ? "true" : "false"}
          onChange={(e) => handleChange(index, e)}
          onKeyDown={(e) => handleKeyDown(index, e)}
          onFocus={(e) => e.target.select()}
          className={`flex h-12 w-9 shrink-0 items-center justify-center rounded-lg border text-center text-lg font-bold text-seller-navy outline-none transition-all duration-150 xs:h-13 xs:w-10 xs:text-xl smd:h-14 smd:w-12 smd:text-xl md:h-16 md:w-14 md:rounded-xl md:text-2xl focus:ring-0 focus:outline-none ${
            error
              ? "border-seller-danger-300 bg-seller-danger-50"
              : value[index]
              ? "border-seller-navy bg-seller-navy/5"
              : "border-seller-border bg-white focus:border-seller-navy"
          } disabled:cursor-not-allowed disabled:opacity-60`}
        />
      ))}
    </div>
  );
};

/* =========================================================
   MAIN COMPONENT
========================================================= */
const SuperAdminLogin = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();

  /* ---- Redux selectors ---- */
  const isLoading = useSelector(selectSuperAdminLoginLoading);
  const isMfaConfirming = useSelector(selectMfaConfirmLoading);
  const isMfaEnrolling = useSelector(selectMfaEnrollLoading);
  const error = useSelector(selectSuperAdminAuthError);
  const message = useSelector(selectSuperAdminAuthMessage);
  const isAuthenticated = useSelector(selectIsSuperAdminAuthenticated);
  const mfaRequired = useSelector(selectMfaRequired);
  const mfaSetupRequired = useSelector(selectMfaSetupRequired);
  const mfaEnrollment = useSelector(selectMfaEnrollment);
  const isHydrated = useSelector(selectSuperAdminHydrated);
  const lastAuthError = useSelector(selectLastAuthError);

  /* ---- Local state ---- */
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState("");
  const [copied, setCopied] = useState(false);
  const [recoveryKey, setRecoveryKey] = useState("");
  const [shakeKey, setShakeKey] = useState(0);
  const [hydrationTimedOut, setHydrationTimedOut] = useState(false);
  const [retryOptIn, setRetryOptIn] = useState(false);

  /* ---- Hydration ---- */
  useEffect(() => {
    if (!isHydrated) {
      dispatch(hydrateSuperAdminAuth());
    }
  }, [isHydrated, dispatch]);

  useEffect(() => {
    if (isHydrated) return undefined;
    const t = setTimeout(
      () => setHydrationTimedOut(true),
      HYDRATION_TIMEOUT_MS
    );
    return () => clearTimeout(t);
  }, [isHydrated]);

  /* ---- Redirect on authenticated ---- */
  useEffect(() => {
    if (isHydrated && isAuthenticated) {
      navigate("/super-admin/dashboard", { replace: true });
    }
  }, [isHydrated, isAuthenticated, navigate]);

  /* ---- Clear stale errors on unmount ---- */
  useEffect(() => {
    return () => {
      dispatch(clearAuthError());
      dispatch(clearAuthMessage());
    };
  }, [dispatch]);

  /* ---- Password lifecycle.
     🔴 FIX: only wipe the password when the account has moved
     into the MFA-SETUP branch (it is authenticated by the
     pending token and no longer needs the password). Do NOT
     wipe it on `mfaRequired` — the second-stage login re-uses
     it. Do NOT wipe the totpCode either — the user may still
     be typing it. */
  useEffect(() => {
    if (mfaSetupRequired) {
      setPassword("");
    }
  }, [mfaSetupRequired]);

  /* ---- Reset totpCode when transitioning INTO an MFA state ---- */
  useEffect(() => {
    if (mfaRequired || mfaSetupRequired) {
      setTotpCode("");
      setLocalError("");
    }
  }, [mfaRequired, mfaSetupRequired]);

  /* ---- Auto-trigger enrollment once for setup flow ---- */
  const enrollAttemptedRef = useRef(false);
  useEffect(() => {
    if (!mfaSetupRequired) {
      enrollAttemptedRef.current = false;
      return;
    }
    if (mfaEnrollment || isMfaEnrolling) return;
    if (enrollAttemptedRef.current) return;

    enrollAttemptedRef.current = true;
    dispatch(enrollSuperAdminMfa())
      .unwrap()
      .catch((err) => {
        // eslint-disable-next-line no-console
        console.error("Failed to start MFA enrollment:", err);
      });
  }, [mfaSetupRequired, mfaEnrollment, isMfaEnrolling, dispatch]);

  /* ---- Copy secret ---- */
  const handleCopyKey = useCallback(() => {
    if (!mfaEnrollment?.secret) return;
    navigator.clipboard
      .writeText(mfaEnrollment.secret)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      })
      .catch((err) => {
        // eslint-disable-next-line no-console
        console.error("Failed to copy key:", err);
      });
  }, [mfaEnrollment]);

  /* ---- Bump shake key on every new error ---- */
  useEffect(() => {
    if (error) setShakeKey((k) => k + 1);
  }, [error]);

  /* ---- Debounced auto-submit for OTP ---- */
  const autoSubmitTimerRef = useRef(null);
  const scheduleAutoSubmit = useCallback(
    (code) => {
      if (autoSubmitTimerRef.current) {
        clearTimeout(autoSubmitTimerRef.current);
      }
      autoSubmitTimerRef.current = setTimeout(() => {
        autoSubmitTimerRef.current = null;
        // No-op — actual submit is handled by the form
        // The callback is exposed for tests / future use.
        void code;
      }, OTP_AUTOSUBMIT_DEBOUNCE_MS);
    },
    []
  );

  useEffect(() => {
    return () => {
      if (autoSubmitTimerRef.current) {
        clearTimeout(autoSubmitTimerRef.current);
      }
    };
  }, []);

  /* =========================================================
     LOGIN (email + password [+ totp_code])
     ---------------------------------------------------------
     If the account has MFA enabled, the server responds
     `SUPER_ADMIN_MFA_REQUIRED`. We detect that on the
     `lastAuthError.code` and reveal the OTP field so the
     user can submit once with all three fields.
     ========================================================= */
  const handleLogin = async (e) => {
    e.preventDefault();
    setLocalError("");
    dispatch(clearAuthError());

    if (!email.trim()) {
      return setLocalError("Please enter your email address.");
    }
    if (!password) {
      return setLocalError("Please enter your password.");
    }
    if (needsOtpForLogin && totpCode.length !== 6) {
      return setLocalError("Please enter the 6-digit code.");
    }

    const payload = {
      email: email.trim().toLowerCase(),
      password,
    };
    if (needsOtpForLogin && totpCode.length === 6) {
      payload.totp_code = totpCode;
    }

    try {
      await dispatch(loginSuperAdmin(payload)).unwrap();
    } catch {
      /* Redux state holds the error */
    }
  };

  /* =========================================================
     MFA VERIFY (mfaRequired branch — existing account)
     ========================================================= */
  const handleVerifyMfa = useCallback(
    async (overrideCode) => {
      const code = (overrideCode ?? totpCode).trim();
      setLocalError("");
      dispatch(clearAuthError());

      if (code.length !== 6) {
        return setLocalError("Please enter the 6-digit code.");
      }

      try {
        if (mfaSetupRequired) {
          await dispatch(confirmSuperAdminMfa({ totp_code: code })).unwrap();
        } else {
          /* 🔴 FIX: fall back to a friendly message if the
             email / password were cleared by a previous flow
             — otherwise the server returns 401 with no
             actionable hint. */
          if (!email.trim() || !password) {
            return setLocalError(
              "Session expired. Please enter your email and password again."
            );
          }
          await dispatch(
            loginSuperAdmin({
              email: email.trim().toLowerCase(),
              password,
              totp_code: code,
            })
          ).unwrap();
        }
      } catch {
        /* Redux state holds the error */
      }
    },
    [dispatch, mfaSetupRequired, totpCode, email, password]
  );

  const handleVerifyMfaSubmit = (e) => {
    e.preventDefault();
    return handleVerifyMfa();
  };

  /* =========================================================
     RETRY ENROLLMENT (with recovery key)
     ========================================================= */
  const handleRetryEnroll = async (e) => {
    e.preventDefault();
    const normalized = normalizeRecoveryKey(recoveryKey);
    if (!normalized) {
      return setLocalError("Please enter a valid recovery key.");
    }
    setLocalError("");
    dispatch(clearAuthError());

    try {
      await dispatch(
        enrollSuperAdminMfa({ recovery_key: normalized })
      ).unwrap();
      setRecoveryKey("");
    } catch {
      /* Redux state holds the error */
    }
  };

  /* =========================================================
     BACK TO LOGIN
     ========================================================= */
  const handleBackToLogin = useCallback(() => {
    setLocalError("");
    setTotpCode("");
    setRecoveryKey("");
    setPassword("");
    setEmail("");
    setRetryOptIn(false);
    dispatch(clearAuthError());
    dispatch(clearAuthMessage());
    dispatch(setMfaRequired(false));
    dispatch(setMfaSetupRequired(false));
    dispatch(setMfaEnrollment(null));
    dispatch(setMfaPendingToken(null));
    dispatch(logout());
    navigate("/super-admin/login", { replace: true });
  }, [dispatch, navigate]);

  /* =========================================================
     DERIVED FLAGS
     ========================================================= */
  const recoveryKeyRequired =
    lastAuthError?.code === "SUPER_ADMIN_RECOVERY_KEY_MISSING" ||
    lastAuthError?.recovery_key_required === true;

  /* When the server says "I need a code" (either from a
     successful credential check OR because the login attempt
     returned SUPER_ADMIN_MFA_REQUIRED), reveal the OTP field
     on the same form. */
  const needsOtpForLogin =
    mfaRequired || lastAuthError?.code === "SUPER_ADMIN_MFA_REQUIRED";

  const showEnrollRetryForm =
    mfaSetupRequired && !mfaEnrollment && !isMfaEnrolling;

  const retryEnabled =
    recoveryKeyRequired || retryOptIn || Boolean(recoveryKey.trim());

  const mfaInvalidError =
    lastAuthError?.code === "SUPER_ADMIN_MFA_INVALID" ||
    (error &&
      /mfa|code/i.test(error) &&
      /invalid|incorrect|wrong/i.test(error));

  const displayError = localError || error;

  const showMessageBanner =
    Boolean(message) && !displayError && !mfaRequired && !mfaSetupRequired;

  /* =========================================================
     HEADER
     ========================================================= */
  const renderHeader = () => {
    let title = "Super Admin Access";
    let subtitle =
      "Authorized personnel only. Please verify your credentials.";
    let icon = "bi-shield-lock-fill";

    if (mfaRequired) {
      title = "Two-Factor Auth";
      subtitle = "Enter the 6-digit code from your authenticator app.";
      icon = "bi-shield-check";
    } else if (mfaSetupRequired) {
      title = "MFA Setup Required";
      subtitle = mfaEnrollment
        ? "Scan the QR code below to secure your account."
        : "A recovery key is required to start MFA setup.";
      icon = "bi-qr-code";
    }

    return (
      <div className="mb-8 text-center animate-seller-fade-up">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-seller-gold-200 bg-seller-gold-50 text-seller-gold-600 shadow-sm">
          <i className={`bi ${icon} text-2xl`} />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-seller-navy sm:text-3xl">
          {title}
        </h1>
        <p className="mt-2 text-sm text-seller-muted">{subtitle}</p>
      </div>
    );
  };

  /* ---- Loading gate ---- */
  if (!isHydrated && !hydrationTimedOut) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-seller-cream">
        <div className="flex flex-col items-center gap-4 text-seller-navy">
          <Spinner className="h-8 w-8 text-seller-navy" />
          <p className="text-sm font-medium">Loading session...</p>
        </div>
      </div>
    );
  }

  /* =========================================================
     RENDER
     ========================================================= */
  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-seller-cream px-3 py-8 2xs:px-4 2xs:py-10 sm:px-6 sm:py-12">
      {/* Decorative background */}
      <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute -left-[10%] -top-[10%] h-[30rem] w-[30rem] sm:h-[40rem] sm:w-[40rem] rounded-full bg-seller-gold-200/40 blur-[100px] animate-seller-bg-one" />
        <div className="absolute -bottom-[10%] -right-[10%] h-[22rem] w-[22rem] sm:h-[30rem] sm:w-[30rem] rounded-full bg-seller-navy/10 blur-[80px] animate-seller-bg-two" />
        <div
          aria-hidden="true"
          className="absolute inset-0 opacity-[0.03] seller-grid-background"
        />
      </div>

      <div className="w-full max-w-md overflow-hidden rounded-2xl xs:rounded-3xl border border-white/60 bg-white/90 shadow-[0_8px_40px_rgb(0,0,0,0.08)] backdrop-blur-xl animate-seller-fade-up">
        <div className="p-4 2xs:p-5 xs:p-6 sm:p-8 md:p-10">
          {renderHeader()}

          {displayError && (
            <div
              role="alert"
              className="mb-6 flex items-start gap-3 rounded-xl border border-seller-danger-200 bg-seller-danger-50 p-3.5 text-sm text-seller-danger-700 animate-seller-shake"
            >
              <i className="bi bi-exclamation-triangle-fill mt-0.5 shrink-0" />
              <span className="flex-1 break-words">{displayError}</span>
            </div>
          )}
          {showMessageBanner && (
            <div
              role="status"
              className="mb-6 flex items-start gap-3 rounded-xl border border-seller-success-200 bg-seller-success-50 p-3.5 text-sm text-seller-success-700 animate-seller-slide-down"
            >
              <i className="bi bi-info-circle-fill mt-0.5 shrink-0" />
              <span>{message}</span>
            </div>
          )}

          {/* ==============================================
              STEP 1: LOGIN
              ---------------------------------------------------------
              When the server signals MFA is required for this
              account, the OTP field is revealed on the SAME form
              so the user submits once with all three fields.
             ============================================== */}
          {!mfaSetupRequired && (
            <form
              onSubmit={handleLogin}
              className="space-y-5 animate-seller-form-reveal"
            >
              <div className="space-y-1.5">
                <label
                  htmlFor="email"
                  className="text-sm font-medium text-seller-text-secondary"
                >
                  Email Address
                </label>
                <div className="flex min-h-[52px] items-center gap-3 rounded-xl border border-seller-border bg-white px-3 xs:px-4 py-3 transition-all focus-within:border-seller-navy focus-within:ring-1 focus-within:ring-seller-navy">
                  <i className="bi bi-envelope-fill text-seller-text-faint shrink-0" />
                  <input
                    id="email"
                    type="email"
                    placeholder="admin@sjrcrownia.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={isLoading}
                    autoComplete="email"
                    spellCheck="false"
                    className="w-full bg-transparent text-sm text-seller-navy outline-none placeholder:text-seller-text-faint focus:ring-0 focus:outline-none"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="password"
                  className="text-sm font-medium text-seller-text-secondary"
                >
                  Password
                </label>
                <div className="flex min-h-[52px] items-center gap-3 rounded-xl border border-seller-border bg-white px-3 xs:px-4 py-3 transition-all focus-within:border-seller-navy focus-within:ring-1 focus-within:ring-seller-navy">
                  <i className="bi bi-lock-fill text-seller-text-faint shrink-0" />
                  <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={isLoading}
                    autoComplete="current-password"
                    className="w-full bg-transparent text-sm text-seller-navy outline-none placeholder:text-seller-text-faint focus:ring-0 focus:outline-none"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="shrink-0 text-seller-text-faint hover:text-seller-navy focus:outline-none"
                  >
                    <i
                      className={`bi ${
                        showPassword ? "bi-eye-slash-fill" : "bi-eye-fill"
                      }`}
                    />
                  </button>
                </div>
              </div>

              {/* 🔴 NEW: OTP field revealed on the SAME form
                  when the server says "MFA required". */}
              {needsOtpForLogin && (
                <div className="space-y-2 animate-seller-slide-down">
                  <label className="text-sm font-medium text-seller-text-secondary">
                    Authenticator Code
                  </label>
                  <OtpInput
                    value={totpCode}
                    onChange={setTotpCode}
                    disabled={isLoading}
                    error={mfaInvalidError}
                    shakeKey={shakeKey}
                    onComplete={(code) => scheduleAutoSubmit(code)}
                  />
                  <p className="text-[11px] text-seller-text-faint text-center">
                    Enter the 6-digit code from your authenticator app.
                  </p>
                </div>
              )}

              <button
                type="submit"
                disabled={
                  isLoading || (needsOtpForLogin && totpCode.length !== 6)
                }
                className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-seller-navy px-5 py-3.5 text-sm font-semibold text-white shadow-seller-button transition-all hover:bg-seller-navy-hover disabled:opacity-60"
              >
                {isLoading ? (
                  <>
                    <Spinner /> Authenticating...
                  </>
                ) : needsOtpForLogin ? (
                  <>
                    Verify & Sign In <i className="bi bi-shield-check" />
                  </>
                ) : (
                  <>
                    Sign In <i className="bi bi-arrow-right" />
                  </>
                )}
              </button>

              {needsOtpForLogin && (
                <div className="text-center">
                  <button
                    type="button"
                    onClick={handleBackToLogin}
                    className="text-xs font-semibold text-seller-gold-700 hover:underline"
                  >
                    Use a different account
                  </button>
                </div>
              )}
            </form>
          )}

          {/* ==============================================
              STEP 2: MFA VERIFY (dedicated screen)
              ---------------------------------------------------------
              Only used when the server actually returned
              `mfa_required: true` WITHOUT giving us a login
              form to fill in (rare but supported).
             ============================================== */}
          {mfaRequired && !mfaSetupRequired && !needsOtpForLogin && (
            <form
              onSubmit={handleVerifyMfaSubmit}
              className="space-y-6 animate-seller-form-reveal"
            >
              <OtpInput
                value={totpCode}
                onChange={setTotpCode}
                disabled={isMfaConfirming}
                error={mfaInvalidError}
                shakeKey={shakeKey}
                onComplete={handleVerifyMfa}
              />

              <button
                type="submit"
                disabled={isMfaConfirming || totpCode.length !== 6}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-seller-navy px-5 py-3.5 text-sm font-semibold text-white shadow-seller-button transition-all hover:bg-seller-navy-hover disabled:opacity-60"
              >
                {isMfaConfirming ? (
                  <>
                    <Spinner /> Verifying...
                  </>
                ) : (
                  <>
                    Verify Code <i className="bi bi-shield-check" />
                  </>
                )}
              </button>

              <div className="text-center">
                <button
                  type="button"
                  onClick={handleBackToLogin}
                  className="text-xs font-semibold text-seller-gold-700 hover:underline"
                >
                  Back to standard login
                </button>
              </div>
            </form>
          )}

          {/* ==============================================
              STEP 3: MFA SETUP
             ============================================== */}
          {mfaSetupRequired && (
            <div className="space-y-6 text-center animate-seller-form-reveal">
              {/* Recovery-key prompt */}
              {showEnrollRetryForm && (
                <form
                  onSubmit={handleRetryEnroll}
                  className="space-y-4 rounded-xl border border-seller-border bg-seller-ivory p-4 2xs:p-5 sm:p-6 shadow-sm text-left"
                >
                  <div className="rounded-lg bg-yellow-50 p-3 text-sm text-yellow-800 mb-4">
                    <i className="bi bi-info-circle-fill mr-2" />
                    {recoveryKeyRequired
                      ? "A recovery key is required to start the MFA setup."
                      : "If your enrollment was interrupted, paste your recovery key to retry."}
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="recoveryKey"
                      className="text-sm font-medium text-seller-text-secondary"
                    >
                      Recovery Key
                    </label>
                    <div className="flex min-h-[52px] items-center gap-3 rounded-xl border border-seller-border bg-white px-3 xs:px-4 py-3 focus-within:border-seller-navy focus-within:ring-1 focus-within:ring-seller-navy">
                      <i className="bi bi-key-fill text-seller-text-faint shrink-0" />
                      <input
                        id="recoveryKey"
                        type="text"
                        placeholder="Paste your recovery key here"
                        value={recoveryKey}
                        onChange={(e) => setRecoveryKey(e.target.value)}
                        autoComplete="off"
                        spellCheck="false"
                        className="w-full bg-transparent font-mono text-sm text-seller-navy outline-none focus:ring-0"
                        required={recoveryKeyRequired}
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={isMfaEnrolling || !retryEnabled}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-seller-navy px-5 py-3 text-sm font-semibold text-white transition-all hover:bg-seller-navy-hover disabled:opacity-60"
                  >
                    {isMfaEnrolling ? (
                      <>
                        <Spinner /> Checking...
                      </>
                    ) : (
                      "Submit Recovery Key"
                    )}
                  </button>
                  {!recoveryKeyRequired && (
                    <div className="text-center">
                      <button
                        type="button"
                        onClick={() => {
                          setRetryOptIn(true);
                          dispatch(enrollSuperAdminMfa()).catch(() => {});
                        }}
                        className="text-xs font-semibold text-seller-gold-700 hover:underline"
                      >
                        Retry without a recovery key
                      </button>
                    </div>
                  )}
                </form>
              )}

              {/* QR + secret */}
              {(mfaEnrollment || isMfaEnrolling) && (
                <div className="rounded-xl border border-seller-border bg-white p-4 2xs:p-5 sm:p-6 shadow-sm">
                  <div className="mx-auto flex h-40 w-40 xs:h-44 xs:w-44 items-center justify-center rounded-lg bg-white p-2">
                    {isMfaEnrolling ? (
                      <div className="flex flex-col items-center justify-center text-seller-muted">
                        <Spinner className="h-8 w-8 text-seller-navy" />
                        <p className="mt-2 text-xs font-medium">
                          Generating QR Code...
                        </p>
                      </div>
                    ) : mfaEnrollment?.otpauth_url ? (
                      <QRCode
                        size={160}
                        style={{
                          height: "auto",
                          maxWidth: "100%",
                          width: "100%",
                        }}
                        value={mfaEnrollment.otpauth_url}
                        viewBox="0 0 160 160"
                      />
                    ) : (
                      <div className="flex flex-col items-center justify-center text-center text-seller-muted">
                        <i className="bi bi-qr-code text-3xl text-seller-text-faint mb-2" />
                        <p className="text-xs font-medium">
                          QR unavailable — enter the key manually below.
                        </p>
                      </div>
                    )}
                  </div>

                  <p className="mt-4 text-sm text-seller-muted">
                    Scan this QR code with your authenticator app (e.g.,
                    Google Authenticator or Authy).
                  </p>

                  {mfaEnrollment?.secret && (
                    <div className="mt-4 text-left">
                      <p className="text-[10px] uppercase tracking-wider text-seller-text-faint mb-1">
                        Or enter this key manually:
                      </p>
                      <div className="flex items-center justify-between gap-2 rounded-lg bg-seller-ivory p-2.5">
                        <span className="font-mono text-xs xs:text-sm tracking-widest text-seller-navy select-all break-all">
                          {mfaEnrollment.secret}
                        </span>
                        <button
                          type="button"
                          onClick={handleCopyKey}
                          aria-label="Copy recovery secret to clipboard"
                          className="shrink-0 rounded-md p-1.5 text-seller-text-faint transition hover:bg-white hover:text-seller-navy focus:outline-none"
                          title="Copy to clipboard"
                        >
                          <i
                            className={`bi ${
                              copied
                                ? "bi-check2 text-seller-success-600"
                                : "bi-clipboard"
                            }`}
                          />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Verify step */}
              {(mfaEnrollment || isMfaEnrolling) && (
                <form onSubmit={handleVerifyMfaSubmit} className="space-y-4">
                  <OtpInput
                    value={totpCode}
                    onChange={setTotpCode}
                    disabled={isMfaConfirming || !mfaEnrollment}
                    error={mfaInvalidError}
                    shakeKey={shakeKey}
                    onComplete={handleVerifyMfa}
                  />
                  <button
                    type="submit"
                    disabled={
                      isMfaConfirming ||
                      totpCode.length !== 6 ||
                      !mfaEnrollment
                    }
                    className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-seller-navy px-5 py-3.5 text-sm font-semibold text-white shadow-seller-button transition-all hover:bg-seller-navy-hover disabled:opacity-60"
                  >
                    {isMfaConfirming ? (
                      <>
                        <Spinner /> Confirming...
                      </>
                    ) : (
                      <>
                        Confirm Setup <i className="bi bi-check-circle-fill" />
                      </>
                    )}
                  </button>
                </form>
              )}

              <div className="text-center">
                <button
                  type="button"
                  onClick={handleBackToLogin}
                  className="text-xs font-semibold text-seller-gold-700 hover:underline"
                >
                  Cancel setup
                </button>
              </div>
            </div>
          )}

          <div className="mt-8 text-center text-xs text-seller-text-faint">
            <p>© {new Date().getFullYear()} SJR CROWNIA. All rights reserved.</p>
            <p className="mt-1">
              Restricted Access. Unauthorized attempts are logged.
            </p>
          </div>
        </div>
      </div>

      <style>{`
        input:-webkit-autofill,
        input:-webkit-autofill:hover,
        input:-webkit-autofill:focus,
        input:-webkit-autofill:active {
          -webkit-box-shadow: 0 0 0 30px white inset !important;
          -webkit-text-fill-color: #071529 !important;
          transition: background-color 5000s ease-in-out 0s;
          caret-color: #071529;
        }
      `}</style>
    </main>
  );
};

export default SuperAdminLogin;