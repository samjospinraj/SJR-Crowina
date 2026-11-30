import React, { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import "bootstrap-icons/font/bootstrap-icons.css";

import {
  requestPasswordReset,
  resendPasswordReset,
  verifyResetToken,
  verifyResetOtp,
  resetPassword,
  cancelPasswordReset,
  resetPasswordResetState,
  clearPasswordResetError,
  selectPasswordResetSnapshot,
  selectPasswordResetLoading,
  selectPasswordResetError,
  selectPasswordResetMessage,
  selectPasswordResetCooldownSeconds,
  selectPasswordResetIsLocked,
  selectPasswordResetLockRemainingSeconds,
  selectPasswordResetTokenVerified,
  selectPasswordResetOtpVerified,
  selectPasswordResetCompleted,
  selectPasswordResetResetLoading,
  selectPasswordResetRequestLoading,
  selectPasswordResetVerifyOtpLoading,
  selectPasswordResetVerifyTokenLoading,
} from "../../../../redux/seller/slices/sellerPasswordResetSlice";

/* =========================================================
   SJR CROWNIA
   SELLER RESET PASSWORD
   FILE: src/pages/seller/auth/SellerResetPassword.jsx

   FIXES:
   - Fixed OTP inputs stretching
   - Separated Email (Link) vs Telegram (OTP) flow
   - Auto-verifies Email Token from URL
========================================================= */

const Spinner = ({ className = "" }) => (
  <span aria-hidden="true" className={`inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent ${className}`} />
);

const getPasswordStrength = (password) => {
  if (!password) return { score: 0, label: "", color: "bg-seller-border" };
  let score = 0;
  if (password.length >= 8) score++;
  if (/[A-Z]/.test(password)) score++;
  if (/[a-z]/.test(password)) score++;
  if (/[0-9]/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;

  if (score <= 2) return { score, label: "Weak", color: "bg-seller-danger-500" };
  if (score === 3) return { score, label: "Fair", color: "bg-seller-warning-500" };
  if (score === 4) return { score, label: "Good", color: "bg-seller-success-400" };
  return { score, label: "Strong", color: "bg-seller-success-500" };
};

const OtpInput = ({ value, onChange, disabled, error }) => {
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
      return;
    }
    const newValue = value.split("");
    newValue[index] = val;
    onChange(newValue.join("").slice(0, OTP_LENGTH));
    if (index < OTP_LENGTH - 1) inputsRef.current[index + 1]?.focus();
  };

  const handleKeyDown = (index, e) => {
    if (e.key === "Backspace" && !value[index] && index > 0) {
      inputsRef.current[index - 1]?.focus();
    }
  };

  return (
    <div className={`flex w-full items-center justify-center gap-2 sm:gap-3 ${error ? "animate-seller-shake" : ""}`}>
      {Array.from({ length: OTP_LENGTH }).map((_, index) => (
        <input
          key={index}
          ref={(el) => (inputsRef.current[index] = el)}
          type="text"
          inputMode="numeric"
          maxLength={1}
          value={value[index] || ""}
          disabled={disabled}
          onChange={(e) => handleChange(index, e)}
          onKeyDown={(e) => handleKeyDown(index, e)}
          onFocus={(e) => e.target.select()}
          className={`flex h-14 w-11 shrink-0 items-center justify-center rounded-xl border text-center text-xl font-bold text-seller-navy outline-none transition-all duration-150 sm:h-16 sm:w-14 sm:text-2xl focus:ring-0 focus:outline-none ${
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

const SellerResetPassword = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const snapshot = useSelector(selectPasswordResetSnapshot);
  const loading = useSelector(selectPasswordResetLoading);
  const error = useSelector(selectPasswordResetError);
  const message = useSelector(selectPasswordResetMessage);
  const completed = useSelector(selectPasswordResetCompleted);
  const cooldownSeconds = useSelector(selectPasswordResetCooldownSeconds);
  const isLocked = useSelector(selectPasswordResetIsLocked);
  const lockRemainingSeconds = useSelector(selectPasswordResetLockRemainingSeconds);
  const tokenVerified = useSelector(selectPasswordResetTokenVerified);
  const otpVerified = useSelector(selectPasswordResetOtpVerified);
  const isTokenVerifying = useSelector(selectPasswordResetVerifyTokenLoading);
  const isOtpVerifying = useSelector(selectPasswordResetVerifyOtpLoading);
  const isRequesting = useSelector(selectPasswordResetRequestLoading);
  const isResetting = useSelector(selectPasswordResetResetLoading);

  // Local UI State
  const [step, setStep] = useState("request"); // request | verify_email | verify_telegram | reset | success
  const [email, setEmail] = useState("");
  const [channel, setChannel] = useState("email"); 
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [localError, setLocalError] = useState("");

  const tokenFromUrl = searchParams.get("token");

  // 1. Cleanup on unmount
  useEffect(() => {
    return () => dispatch(resetPasswordResetState());
  }, [dispatch]);

  // 2. Handle URL token auto-verification (Email Link flow)
  useEffect(() => {
    if (tokenFromUrl) {
      setStep("verify_email");
      dispatch(verifyResetToken({ token: tokenFromUrl }))
        .unwrap()
        .then(() => setStep("reset"))
        .catch(() => setStep("request")); // Fallback to request if token invalid
    }
  }, [tokenFromUrl, dispatch]);

  // 3. Handle successful Telegram OTP verification
  useEffect(() => {
    if (otpVerified) {
      setStep("reset");
    }
  }, [otpVerified]);

  // 4. Handle successful completion
  useEffect(() => {
    if (completed) {
      setStep("success");
      setTimeout(() => navigate("/seller/login", { replace: true }), 3000);
    }
  }, [completed, navigate]);

  const handleRequest = async (e) => {
    e.preventDefault();
    setLocalError("");
    dispatch(clearPasswordResetError());

    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return setLocalError("Please enter a valid email address.");
    }

    try {
      await dispatch(requestPasswordReset({ email: email.trim().toLowerCase(), channel })).unwrap();
      
      // Route based on channel
      if (channel === "email") {
        setStep("verify_email");
      } else {
        setStep("verify_telegram");
      }
    } catch (err) {
      // Error handled by Redux state
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setLocalError("");
    dispatch(clearPasswordResetError());

    if (otp.length !== 6) return setLocalError("Please enter the 6-digit code.");
    if (!snapshot.resetId) return setLocalError("Reset session lost. Please request a new reset.");

    try {
      await dispatch(verifyResetOtp({ resetId: snapshot.resetId, otp })).unwrap();
    } catch (err) {
      // Error handled by Redux state
    }
  };

  const handleResend = async () => {
    if (cooldownSeconds > 0 || loading) return;
    setLocalError("");
    dispatch(clearPasswordResetError());
    try {
      await dispatch(resendPasswordReset({ resetId: snapshot.resetId, channel: snapshot.channel || channel })).unwrap();
    } catch (err) {}
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setLocalError("");
    dispatch(clearPasswordResetError());

    const strength = getPasswordStrength(newPassword);
    if (strength.score < 3) return setLocalError("Please choose a stronger password.");
    if (newPassword !== confirmPassword) return setLocalError("Passwords do not match.");

    const payload = {
      newPassword,
      confirmPassword,
      ...(tokenVerified ? { token: tokenFromUrl } : { resetId: snapshot.resetId, otp }),
    };

    try {
      await dispatch(resetPassword(payload)).unwrap();
    } catch (err) {
      // Error handled by Redux state
    }
  };

  const handleCancel = async () => {
    if (snapshot.resetId && !completed) {
      try { await dispatch(cancelPasswordReset({ resetId: snapshot.resetId })).unwrap(); } catch (err) {}
    }
    dispatch(resetPasswordResetState());
    navigate("/seller/login");
  };

  const passwordStrength = getPasswordStrength(newPassword);
  const displayError = localError || error;

  /* =======================================================
     RENDER HELPERS
  ======================================================= */
  const renderHeader = () => {
    let title = "Reset Password";
    let subtitle = "Enter your email to receive a secure reset link or code.";
    let icon = "bi-shield-lock-fill";

    if (step === "verify_email") {
      title = "Check Your Email";
      subtitle = "We sent a secure password reset link to your email.";
      icon = "bi-envelope-check-fill";
    } else if (step === "verify_telegram") {
      title = "Verify Telegram";
      subtitle = "Enter the 6-digit code sent to your Telegram.";
      icon = "bi-telegram";
    } else if (step === "reset") {
      title = "Create New Password";
      subtitle = "Your new password must be strong and unique.";
      icon = "bi-lock-fill";
    } else if (step === "success") {
      title = "Password Reset!";
      subtitle = "You can now log in with your new password. Redirecting...";
      icon = "bi-check-circle-fill";
    }

    return (
      <div className="mb-8 text-center animate-seller-fade-up">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-seller-gold-200 bg-seller-gold-50 text-seller-gold-600 shadow-sm">
          <i className={`bi ${icon} text-2xl`} />
        </div>
        <h1 className="text-2xl font-semibold text-seller-navy sm:text-3xl">{title}</h1>
        <p className="mt-2 text-sm text-seller-muted">{subtitle}</p>
      </div>
    );
  };

  const renderAlerts = () => (
    <div className="mb-6 space-y-3">
      {displayError && (
        <div role="alert" className="flex items-start gap-3 rounded-xl border border-seller-danger-200 bg-seller-danger-50 p-3 text-sm text-seller-danger-700 animate-seller-shake">
          <i className="bi bi-exclamation-triangle-fill mt-0.5 shrink-0" />
          <span className="flex-1">{displayError}</span>
        </div>
      )}
      {message && step !== "success" && !displayError && (
        <div role="status" className="flex items-start gap-3 rounded-xl border border-seller-success-200 bg-seller-success-50 p-3 text-sm text-seller-success-700 animate-seller-slide-down">
          <i className="bi bi-check-circle-fill mt-0.5 shrink-0" />
          <span>{message}</span>
        </div>
      )}
      {isLocked && (
        <div className="flex items-center gap-3 rounded-xl border border-seller-danger-200 bg-seller-danger-50 p-3 text-sm text-seller-danger-700">
          <i className="bi bi-lock-fill shrink-0" />
          <span>Too many attempts. Try again in {lockRemainingSeconds}s.</span>
        </div>
      )}
    </div>
  );

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-seller-cream px-4 py-12 sm:px-6">
      {/* BACKGROUND */}
      <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute -left-[10%] -top-[10%] h-[40rem] w-[40rem] rounded-full bg-seller-gold-200/40 blur-[100px] animate-seller-bg-one" />
        <div className="absolute -bottom-[10%] -right-[10%] h-[30rem] w-[30rem] rounded-full bg-seller-navy/5 blur-[80px] animate-seller-bg-two" />
      </div>

      {/* CARD */}
      <div className="w-full max-w-md overflow-hidden rounded-3xl border border-white/60 bg-white/80 shadow-[0_8px_40px_rgb(0,0,0,0.04)] backdrop-blur-xl animate-seller-fade-up">
        <div className="p-6 sm:p-10">
          
          {renderHeader()}
          {renderAlerts()}

          {/* STEP 1: REQUEST */}
          {step === "request" && (
            <form onSubmit={handleRequest} className="space-y-5 animate-seller-form-reveal">
              <div className="space-y-1.5">
                <label htmlFor="email" className="text-sm font-medium text-seller-text-secondary">Email Address</label>
                <div className="flex min-h-[52px] items-center gap-3 rounded-xl border border-seller-border bg-white px-4 py-3 transition-all focus-within:border-seller-gold-500 focus-within:ring-1 focus-within:ring-seller-gold-500">
                  <i className="bi bi-envelope-fill text-seller-text-faint" />
                  <input
                    id="email"
                    type="email"
                    placeholder="seller@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={loading}
                    className="w-full bg-transparent text-sm text-seller-navy outline-none placeholder:text-seller-text-faint focus:outline-none"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-medium text-seller-text-secondary">Delivery Method</label>
                <div className="grid grid-cols-2 gap-2 rounded-xl bg-seller-ivory-dark/50 p-1.5">
                  <button
                    type="button"
                    onClick={() => setChannel("email")}
                    className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium transition-all ${
                      channel === "email" ? "bg-white text-seller-navy shadow-sm ring-1 ring-seller-border/50" : "text-seller-muted hover:text-seller-navy"
                    }`}
                  >
                    <i className="bi bi-envelope-fill" /> Email Link
                  </button>
                  <button
                    type="button"
                    onClick={() => setChannel("telegram")}
                    className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium transition-all ${
                      channel === "telegram" ? "bg-white text-seller-navy shadow-sm ring-1 ring-seller-border/50" : "text-seller-muted hover:text-seller-navy"
                    }`}
                  >
                    <i className="bi bi-telegram" /> Telegram OTP
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-seller-navy px-5 py-3.5 text-sm font-semibold text-white shadow-seller-button transition-all hover:bg-seller-navy-hover disabled:opacity-60"
              >
                {isRequesting ? <><Spinner /> Sending...</> : <>Send Reset Request <i className="bi bi-arrow-right" /></>}
              </button>
            </form>
          )}

          {/* STEP 2A: VERIFY EMAIL LINK (PENDING) */}
          {step === "verify_email" && (
            <div className="flex flex-col items-center justify-center py-6 text-center animate-seller-fade-up">
              <div className="flex h-24 w-24 items-center justify-center rounded-full bg-seller-gold-50 text-seller-gold-500 mb-6">
                <i className="bi bi-envelope-paper-heart-fill text-4xl" />
              </div>
              <h3 className="text-lg font-semibold text-seller-navy mb-2">Link Sent!</h3>
              <p className="text-sm text-seller-muted mb-6">
                Click the secure link sent to <strong className="text-seller-navy">{email || snapshot.email || "your email"}</strong> to reset your password.
              </p>
              <div className="w-full rounded-xl border border-seller-border-light bg-seller-ivory p-4 text-xs text-seller-muted">
                <i className="bi bi-info-circle-fill text-seller-gold-500 mr-1" />
                If you don't see it, please check your spam folder.
              </div>
              <button
                type="button"
                onClick={() => setStep("request")}
                className="mt-6 text-sm font-semibold text-seller-gold-700 hover:text-seller-gold-800 hover:underline"
              >
                Didn't get the email? Try again.
              </button>
            </div>
          )}

          {/* STEP 2B: VERIFY TELEGRAM OTP */}
          {step === "verify_telegram" && (
            <div className="space-y-6 animate-seller-form-reveal">
              <form onSubmit={handleVerifyOtp} className="space-y-6">
                <OtpInput value={otp} onChange={setOtp} disabled={loading || isLocked} error={!!displayError} />
                
                <button
                  type="submit"
                  disabled={loading || otp.length !== 6 || isLocked}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-seller-navy px-5 py-3.5 text-sm font-semibold text-white shadow-seller-button transition-all hover:bg-seller-navy-hover disabled:opacity-60"
                >
                  {isOtpVerifying ? <><Spinner /> Verifying...</> : <>Verify Code <i className="bi bi-shield-check" /></>}
                </button>

                <div className="flex items-center justify-between text-xs text-seller-muted">
                  <span>Didn't receive the code?</span>
                  <button
                    type="button"
                    onClick={handleResend}
                    disabled={cooldownSeconds > 0 || loading}
                    className="font-semibold text-seller-gold-700 transition hover:text-seller-gold-800 disabled:text-seller-text-faint"
                  >
                    {cooldownSeconds > 0 ? `Resend in ${cooldownSeconds}s` : "Resend Code"}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* STEP 3: RESET PASSWORD */}
          {step === "reset" && (
            <form onSubmit={handleResetPassword} className="space-y-5 animate-seller-form-reveal">
              <div className="space-y-1.5">
                <label htmlFor="newPassword" className="text-sm font-medium text-seller-text-secondary">New Password</label>
                <div className="flex min-h-[52px] items-center gap-3 rounded-xl border border-seller-border bg-white px-4 py-3 transition-all focus-within:border-seller-gold-500 focus-within:ring-1 focus-within:ring-seller-gold-500">
                  <i className="bi bi-lock-fill text-seller-text-faint" />
                  <input
                    id="newPassword"
                    type={showPassword ? "text" : "password"}
                    placeholder="Create a strong password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    disabled={loading}
                    className="w-full bg-transparent text-sm text-seller-navy outline-none placeholder:text-seller-text-faint focus:outline-none"
                    required
                  />
                  <button type="button" onClick={() => setShowPassword(!showPassword)} className="text-seller-text-faint hover:text-seller-navy">
                    <i className={`bi ${showPassword ? "bi-eye-slash-fill" : "bi-eye-fill"}`} />
                  </button>
                </div>
                
                {/* Strength Bar */}
                {newPassword && (
                  <div className="mt-2.5 rounded-xl border border-seller-border-light bg-seller-ivory p-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-seller-muted">Password strength</span>
                      <strong className="text-seller-navy">{passwordStrength.label}</strong>
                    </div>
                    <div className="mt-2 flex gap-1">
                      {[1, 2, 3, 4, 5].map((bar) => (
                        <span key={bar} className={`h-1.5 flex-1 rounded-full transition-colors ${bar <= passwordStrength.score ? passwordStrength.color : "bg-seller-ivory-dark"}`} />
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="confirmPassword" className="text-sm font-medium text-seller-text-secondary">Confirm Password</label>
                <div className="flex min-h-[52px] items-center gap-3 rounded-xl border border-seller-border bg-white px-4 py-3 transition-all focus-within:border-seller-gold-500 focus-within:ring-1 focus-within:ring-seller-gold-500">
                  <i className="bi bi-shield-lock-fill text-seller-text-faint" />
                  <input
                    id="confirmPassword"
                    type={showConfirmPassword ? "text" : "password"}
                    placeholder="Re-enter your password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    disabled={loading}
                    className="w-full bg-transparent text-sm text-seller-navy outline-none placeholder:text-seller-text-faint focus:outline-none"
                    required
                  />
                  <button type="button" onClick={() => setShowConfirmPassword(!showConfirmPassword)} className="text-seller-text-faint hover:text-seller-navy">
                    <i className={`bi ${showConfirmPassword ? "bi-eye-slash-fill" : "bi-eye-fill"}`} />
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading || isLocked || !newPassword || !confirmPassword}
                className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-seller-navy px-5 py-3.5 text-sm font-semibold text-white shadow-seller-button transition-all hover:bg-seller-navy-hover disabled:opacity-60"
              >
                {isResetting ? <><Spinner /> Resetting Password...</> : <>Save New Password <i className="bi bi-check2-circle" /></>}
              </button>
            </form>
          )}

          {/* STEP 4: SUCCESS */}
          {step === "success" && (
            <div className="flex flex-col items-center justify-center py-8 text-center animate-seller-fade-up">
              <div className="flex h-20 w-20 items-center justify-center rounded-full bg-seller-success-100 text-seller-success-600 shadow-inner">
                <i className="bi bi-check-lg text-4xl" />
              </div>
              <h2 className="mt-6 text-xl font-bold text-seller-navy">Password Updated</h2>
              <p className="mt-2 text-sm text-seller-muted">Redirecting you to the login page...</p>
              <Spinner className="mt-6 h-6 w-6 text-seller-gold-600" />
            </div>
          )}

          {/* FOOTER ACTIONS */}
          {step !== "success" && (
            <div className="mt-8 flex flex-col items-center justify-center gap-4 border-t border-seller-border-light pt-6 text-sm">
              <button
                type="button"
                onClick={handleCancel}
                disabled={loading}
                className="flex items-center gap-1.5 font-medium text-seller-text-faint transition hover:text-seller-navy disabled:opacity-50"
              >
                <i className="bi bi-arrow-left" /> Back to Login
              </button>
            </div>
          )}

        </div>
      </div>
    </main>
  );
};

export default SellerResetPassword;