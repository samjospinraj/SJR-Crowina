import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import { Link, useLocation, useNavigate } from "react-router-dom";
import "bootstrap-icons/font/bootstrap-icons.css";

import { useSeller } from "../../../../contexts/seller/SellerContext";
import sellerAuthApi from "../../../../api/seller/sellerAuthApi";

/* =========================================================
   SJR CROWNIA
   SELLER LOGIN (2026 IMMERSIVE MODEL)
   FILE: src/pages/seller/auth/SellerLogin.jsx

   ✅ 2026 DESIGN SPEC
   ---------------------------------------------------------
   • Immersive, fully light-mode background.
   • Glassmorphic floating card.
   • Pill segmented control for verification.
   • Fluid, responsive layout without rigid split panels.
   • Ultra-soft shadows and micro-interactions.
   • ✅ Added Forgot Password routing to SellerResetPassword
========================================================= */

const EMAIL_MAX_LENGTH = 150;
const PASSWORD_MIN_LENGTH = 6;
const PASSWORD_MAX_LENGTH = 100;
const PENDING_LOGIN_KEY = "sjr_crownia_seller_pending_login";

const OTP_ROUTE = "/seller/login/verify-otp";
const DASHBOARD_ROUTE = "/seller/dashboard";
const REGISTER_ROUTE = "/seller/register";
// ✅ Corrected to point to the new Reset Password page
const FORGOT_PASSWORD_ROUTE = "/seller/reset-password"; 

const VERIFICATION_METHODS = [
  { value: "email", label: "Email", icon: "bi-envelope-fill" },
  { value: "sms", label: "SMS", icon: "bi-chat-left-text-fill" },
  { value: "telegram", label: "Telegram", icon: "bi-telegram" },
];

const SUPPORTED_VERIFICATION_METHODS = ["sms", "email", "telegram"];
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const normalizeVerificationMethod = (value) =>
  String(value || "").trim().toLowerCase();

const Spinner = ({ className = "" }) => (
  <span aria-hidden="true" className={`inline-block h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white ${className}`} />
);

/* =========================================================
   COMPONENT
========================================================= */
const SellerLogin = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { seller, loading } = useSeller();

  const [formData, setFormData] = useState({
    email: "",
    password: "",
    verificationMethod: "email",
    rememberMe: false,
  });

  const [fieldErrors, setFieldErrors] = useState({
    email: "",
    password: "",
    verificationMethod: "",
  });

  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const abortRef = useRef(null);

  useEffect(() => {
    return () => {
      if (abortRef.current) try { abortRef.current.abort(); } catch {}
    };
  }, []);

  const isBusy = loading || submitting;

  useEffect(() => {
    if (loading || !seller) return;
    const from = location.state?.from;
    if (from?.pathname && from.pathname !== "/seller/login") {
      const target = `${from.pathname}${from.search || ""}${from.hash || ""}`;
      navigate(target, { replace: true });
      return;
    }
    navigate(DASHBOARD_ROUTE, { replace: true });
  }, [seller, loading, location.state, navigate]);

  const validateEmail = useCallback((email) => {
    const value = String(email || "").trim();
    if (!value) return "Email address is required.";
    if (value.length > EMAIL_MAX_LENGTH) return `Email cannot exceed ${EMAIL_MAX_LENGTH} characters.`;
    if (!EMAIL_REGEX.test(value)) return "Please enter a valid email address.";
    return "";
  }, []);

  const validatePassword = useCallback((password) => {
    if (!password) return "Password is required.";
    if (password.length < PASSWORD_MIN_LENGTH) return `Minimum ${PASSWORD_MIN_LENGTH} characters.`;
    if (password.length > PASSWORD_MAX_LENGTH) return `Maximum ${PASSWORD_MAX_LENGTH} characters.`;
    return "";
  }, []);

  const validateForm = useCallback(() => {
    const emailError = validateEmail(formData.email);
    const passwordError = validatePassword(formData.password);
    setFieldErrors({ email: emailError, password: passwordError, verificationMethod: "" });
    return !emailError && !passwordError;
  }, [formData, validateEmail, validatePassword]);

  const handleChange = (event) => {
    const { name, value, type, checked } = event.target;
    const nextValue = name === "email" ? value.trimStart() : value;
    const finalValue = type === "checkbox" ? checked : nextValue;

    setFormData((prev) => ({ ...prev, [name]: finalValue }));
    if (error) setError("");
    if (success) setSuccess("");

    if (name === "email") setFieldErrors((prev) => ({ ...prev, email: nextValue ? validateEmail(nextValue) : "" }));
    else if (name === "password") setFieldErrors((prev) => ({ ...prev, password: nextValue ? validatePassword(nextValue) : "" }));
  };

  const handleBlur = (event) => {
    const { name, value } = event.target;
    if (name === "email") {
      const normalizedEmail = value.trim();
      if (normalizedEmail !== value) setFormData((prev) => ({ ...prev, email: normalizedEmail }));
      setFieldErrors((prev) => ({ ...prev, email: validateEmail(normalizedEmail) }));
    } else if (name === "password") {
      setFieldErrors((prev) => ({ ...prev, password: validatePassword(value) }));
    }
  };

  const handleVerificationMethodChange = (method) => {
    if (isBusy) return;
    setFormData((prev) => ({ ...prev, verificationMethod: method }));
    setError(""); setSuccess("");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (isBusy) return;
    setError(""); setSuccess("");

    if (!validateForm()) {
      setError("Please correct the highlighted fields.");
      return;
    }

    try { sessionStorage.removeItem(PENDING_LOGIN_KEY); } catch {}

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      setSubmitting(true);
      const email = formData.email.trim();
      const password = formData.password;
      const verificationMethod = normalizeVerificationMethod(formData.verificationMethod);

      const data = await sellerAuthApi.loginSeller(
        { email, password, verificationMethod, rememberMe: Boolean(formData.rememberMe) },
        { signal: controller.signal }
      );

      if (data?.success !== true) throw new Error(data?.message || "Unable to login.");
      if (!data.loginId || !data.sellerId || !data.email) throw new Error("Incomplete login response.");

      const serverMethod = normalizeVerificationMethod(data.verificationMethod || verificationMethod);
      if (serverMethod !== verificationMethod) throw new Error("Verification method does not match.");

      if (serverMethod === "sms" && (data.firebasePhoneAuth !== true || !data.firebasePhoneNumber)) {
        throw new Error("Firebase SMS authentication missing.");
      }

      const pendingLogin = {
        loginId: data.loginId, sellerId: data.sellerId, email: data.email,
        verificationMethod: serverMethod,
        otpExpiresIn: data.otpExpiresIn ?? null, otpExpiresAt: data.otpExpiresAt ?? null,
        resendCooldown: data.resendCooldown ?? null, resendAllowedAt: data.resendAllowedAt ?? null,
        maxAttempts: data.maxAttempts ?? 5, lockMinutes: data.lockMinutes ?? 5,
        firebasePhoneAuth: data.firebasePhoneAuth === true, firebasePhoneNumber: data.firebasePhoneNumber || "",
        rememberMe: Boolean(formData.rememberMe), createdAt: new Date().toISOString(),
      };

      try { sessionStorage.setItem(PENDING_LOGIN_KEY, JSON.stringify(pendingLogin)); } catch {
        throw new Error("Unable to create the temporary session.");
      }

      setSuccess("Password verified. Redirecting...");
      navigate(OTP_ROUTE, { replace: true, state: { from: location.state?.from || null } });
    } catch (loginError) {
      if (loginError?.name === "AbortError") return;
      let msg = loginError?.message || "Unable to login. Please try again.";
      if (loginError?.code === "NETWORK_ERROR") msg = "Unable to connect to the server.";
      if (loginError?.code === "INVALID_CREDENTIALS" || loginError?.status === 401) msg = "Invalid seller email or password.";
      setError(msg);
    } finally {
      setSubmitting(false);
      abortRef.current = null;
    }
  };

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-seller-cream px-4 py-12 sm:px-6">
      
      {/* 2026 IMMERSIVE BACKGROUND */}
      <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute -left-[10%] -top-[10%] h-[40rem] w-[40rem] rounded-full bg-seller-gold-200/40 blur-[100px] animate-seller-bg-one" />
        <div className="absolute -bottom-[10%] -right-[10%] h-[30rem] w-[30rem] rounded-full bg-seller-navy/5 blur-[80px] animate-seller-bg-two" />
        <div aria-hidden="true" className="absolute inset-0 opacity-[0.02] seller-grid-background" />
      </div>

      {/* TOP BRAND (Floating) */}
      <div className="mb-10 flex flex-col items-center justify-center animate-seller-fade-up">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-seller-gold-200 bg-white p-2 shadow-sm">
          <img src="/images/sjr-crownia.png" alt="Logo" className="h-full w-full object-contain" onError={(e) => { e.target.style.display = 'none'; e.target.nextSibling.style.display = 'block'; }} />
          <i className="bi bi-crown-fill hidden text-2xl text-seller-gold-500" />
        </div>
        <h1 className="mt-4 text-lg font-bold tracking-widest text-seller-navy">SJR CROWNIA</h1>
        <span className="text-[10px] font-semibold tracking-[0.2em] text-seller-gold-600">SELLER PORTAL</span>
      </div>

      {/* GLASSMORPHIC CARD */}
      <div className="w-full max-w-md overflow-hidden rounded-3xl border border-white/60 bg-white/80 shadow-[0_8px_40px_rgb(0,0,0,0.04)] backdrop-blur-xl animate-seller-fade-up" style={{ animationDelay: "100ms" }}>
        <div className="p-6 sm:p-8">
          
          <div className="mb-8 text-center">
            <h2 className="text-2xl font-semibold text-seller-navy">Welcome back</h2>
            <p className="mt-1 text-sm text-seller-muted">Sign in to access your seller dashboard.</p>
          </div>

          {/* ALERTS */}
          {error && (
            <div role="alert" className="mb-6 flex items-start gap-3 rounded-xl border border-seller-danger-200 bg-seller-danger-50 px-4 py-3 text-sm text-seller-danger-700 animate-seller-shake">
              <i className="bi bi-exclamation-triangle-fill mt-0.5 shrink-0" />
              <span className="flex-1">{error}</span>
              <button type="button" onClick={() => setError("")} className="shrink-0 text-seller-danger-400 hover:text-seller-danger-600">
                <i className="bi bi-x text-base" />
              </button>
            </div>
          )}

          {success && (
            <div role="status" className="mb-6 flex items-start gap-3 rounded-xl border border-seller-success-200 bg-seller-success-50 px-4 py-3 text-sm text-seller-success-700 animate-seller-slide-down">
              <i className="bi bi-check-circle-fill mt-0.5 shrink-0" />
              <span>{success}</span>
            </div>
          )}

          <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-5">
            
            {/* EMAIL */}
            <div>
              <label htmlFor="seller-login-email" className="mb-1.5 block text-sm font-medium text-seller-text-secondary">
                Email Address <span className="text-seller-danger-500">*</span>
              </label>
              <div className={`flex min-h-[48px] items-center gap-2.5 rounded-xl border bg-white px-3.5 py-2.5 transition-all duration-200 focus-within:ring-1 focus-within:ring-offset-0 ${
                fieldErrors.email ? "border-seller-danger-300 focus-within:border-seller-danger-500 focus-within:ring-seller-danger-500" : "border-seller-border focus-within:border-seller-gold-500 focus-within:ring-seller-gold-500"
              }`}>
                <i className="bi bi-envelope-fill shrink-0 text-seller-text-faint" />
                <input
                  id="seller-login-email" type="email" name="email" value={formData.email}
                  onChange={handleChange} onBlur={handleBlur} placeholder="seller@example.com"
                  autoComplete="email" inputMode="email" maxLength={EMAIL_MAX_LENGTH} disabled={isBusy} required
                  className="w-full bg-transparent text-sm text-seller-navy outline-none placeholder:text-seller-text-faint focus:ring-0 focus:outline-none disabled:opacity-60"
                />
              </div>
              {fieldErrors.email && <small className="mt-1.5 flex items-center gap-1.5 text-xs text-seller-danger-600"><i className="bi bi-exclamation-circle-fill" />{fieldErrors.email}</small>}
            </div>

            {/* PASSWORD */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor="seller-login-password" className="text-sm font-medium text-seller-text-secondary">
                  Password <span className="text-seller-danger-500">*</span>
                </label>
                <button type="button" onClick={() => !isBusy && navigate(FORGOT_PASSWORD_ROUTE)} disabled={isBusy} className="text-xs font-semibold text-seller-gold-600 hover:text-seller-gold-700 transition disabled:opacity-50">
                  Forgot?
                </button>
              </div>
              <div className={`flex min-h-[48px] items-center gap-2.5 rounded-xl border bg-white px-3.5 py-2.5 transition-all duration-200 focus-within:ring-1 focus-within:ring-offset-0 ${
                fieldErrors.password ? "border-seller-danger-300 focus-within:border-seller-danger-500 focus-within:ring-seller-danger-500" : "border-seller-border focus-within:border-seller-gold-500 focus-within:ring-seller-gold-500"
              }`}>
                <i className="bi bi-lock-fill shrink-0 text-seller-text-faint" />
                <input
                  id="seller-login-password" type={showPassword ? "text" : "password"} name="password"
                  value={formData.password} onChange={handleChange} onBlur={handleBlur}
                  placeholder="••••••••" autoComplete="current-password" maxLength={PASSWORD_MAX_LENGTH} disabled={isBusy} required
                  className="w-full bg-transparent text-sm text-seller-navy outline-none placeholder:text-seller-text-faint focus:ring-0 focus:outline-none disabled:opacity-60"
                />
                <button type="button" onClick={() => !isBusy && setShowPassword(!showPassword)} disabled={isBusy} className="shrink-0 text-seller-text-faint transition hover:text-seller-navy disabled:cursor-not-allowed focus:outline-none">
                  <i className={showPassword ? "bi bi-eye-slash-fill" : "bi bi-eye-fill"} />
                </button>
              </div>
              {fieldErrors.password && <small className="mt-1.5 flex items-center gap-1.5 text-xs text-seller-danger-600"><i className="bi bi-exclamation-circle-fill" />{fieldErrors.password}</small>}
            </div>

            {/* VERIFICATION METHOD (2026 PILL SWITCHER) */}
            <div className="mt-2">
              <label className="mb-1.5 block text-sm font-medium text-seller-text-secondary">
                Verification Method
              </label>
              <div className="grid grid-cols-3 gap-1 rounded-xl bg-seller-ivory-dark/60 p-1.5" role="radiogroup">
                {VERIFICATION_METHODS.map((method) => {
                  const selected = formData.verificationMethod === method.value;
                  return (
                    <button
                      key={method.value} type="button" onClick={() => handleVerificationMethodChange(method.value)}
                      disabled={isBusy} role="radio" aria-checked={selected}
                      className={`flex items-center justify-center gap-2 rounded-lg px-2 py-2.5 text-sm font-medium transition-all duration-200 disabled:cursor-not-allowed disabled:opacity-60 focus:outline-none ${
                        selected ? "bg-white text-seller-navy shadow-sm ring-1 ring-black/5" : "text-seller-muted hover:text-seller-navy"
                      }`}
                    >
                      <i className={`bi ${method.icon} ${selected ? "text-seller-gold-600" : "text-seller-text-faint"}`} />
                      <span className="hidden sm:inline">{method.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* REMEMBER ME */}
            <div className="mt-1">
              <label className="flex cursor-pointer items-center gap-3 text-sm text-seller-muted">
                <input type="checkbox" name="rememberMe" checked={formData.rememberMe} onChange={handleChange} disabled={isBusy} className="peer sr-only" />
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-seller-border-medium text-transparent transition-colors peer-checked:border-seller-gold-500 peer-checked:bg-seller-gold-500 peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-seller-gold-200">
                  <i className="bi bi-check text-sm" />
                </span>
                <span>Remember me for 30 days</span>
              </label>
            </div>

            {/* SUBMIT BUTTON */}
            <button
              type="submit" disabled={isBusy}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-seller-navy px-5 py-3.5 text-sm font-semibold text-white shadow-[0_4px_14px_0_rgb(7,29,73,0.2)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-seller-navy-hover hover:shadow-[0_6px_20px_rgb(7,29,73,0.3)] active:translate-y-0 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0 focus:outline-none focus:ring-2 focus:ring-seller-navy focus:ring-offset-2"
            >
              {isBusy ? <><Spinner /> Sending OTP...</> : <>Continue to Verification <i className="bi bi-arrow-right" /></>}
            </button>
          </form>

          {/* REGISTER LINK */}
          <div className="mt-8 text-center text-sm text-seller-muted">
            Don't have a seller account?{" "}
            <Link to={REGISTER_ROUTE} className="font-semibold text-seller-gold-700 transition hover:text-seller-gold-800">
              Sign up
            </Link>
          </div>
        </div>
      </div>
      
      {/* FOOTER */}
      <div className="mt-10 flex w-full max-w-md items-center justify-between text-xs text-seller-text-faint animate-seller-fade-up" style={{ animationDelay: "200ms" }}>
        <Link to="/" className="flex items-center gap-1.5 transition hover:text-seller-navy">
          <i className="bi bi-arrow-left" /> Back to Store
        </Link>
        <span>© {new Date().getFullYear()} SJR CROWNIA</span>
      </div>
      
    </main>
  );
};

export default SellerLogin;