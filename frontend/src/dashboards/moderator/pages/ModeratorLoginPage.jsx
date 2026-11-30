"use strict";

/* =========================================================
   SJR CROWNIA
   MODERATOR LOGIN PAGE

   FILE:
   src/pages/moderator/ModeratorLoginPage.jsx
========================================================= */

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate, useSearchParams } from "react-router-dom";

import {
  loginModerator,
  hydrateModeratorAuth,
  clearAuthError,
  clearAuthMessage,
  selectModeratorLoginLoading,
  selectModeratorAuthError,
  selectModeratorAuthMessage,
  selectIsModeratorAuthenticated,
  selectModeratorAuthStatus,
  selectModeratorHydrated,
} from "../../../redux/moderator/slices/moderatorAuthSlice";

/* =========================================================
   CONSTANTS
========================================================= */

const PASSWORD_MIN = 8;
const PASSWORD_MAX = 128;
const DEFAULT_POST_LOGIN_PATH = "/moderator/dashboard";

// Dev-only flag — Vite exposes import.meta.env.DEV; fall back gracefully.
const IS_DEV =
  typeof import.meta !== "undefined" && import.meta.env
    ? Boolean(import.meta.env.DEV)
    : typeof process !== "undefined" && process.env
      ? process.env.NODE_ENV !== "production"
      : false;

/* =========================================================
   ICONS
========================================================= */

const CrownIcon = ({ className = "h-6 w-6" }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 7l4 4 5-6 5 6 4-4-1.5 12h-15L3 7z" />
    <path d="M5 19h14" />
  </svg>
);

const MailIcon = ({ className = "h-5 w-5" }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3" y="5" width="18" height="14" rx="3" />
    <path d="M4 7l8 6 8-6" />
  </svg>
);

const LockIcon = ({ className = "h-5 w-5" }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="5" y="11" width="14" height="9" rx="2.5" />
    <path d="M8 11V8a4 4 0 118 0v3" />
  </svg>
);

const EyeIcon = ({ className = "h-5 w-5" }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

const EyeOffIcon = ({ className = "h-5 w-5" }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 3l18 18" />
    <path d="M10.6 10.6a3 3 0 004.2 4.2" />
    <path d="M9.9 5.2A10.6 10.6 0 0112 5c6.5 0 10 7 10 7a18.6 18.6 0 01-3.4 4.1" />
    <path d="M6.6 6.6A18.9 18.9 0 002 12s3.5 7 10 7a10.4 10.4 0 004.1-.8" />
  </svg>
);

const ShieldCheckIcon = ({ className = "h-5 w-5" }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 3l7 3v5c0 5-3.5 8.5-7 10-3.5-1.5-7-5-7-10V6l7-3z" />
    <path d="M9 12l2 2 4-4" />
  </svg>
);

const AlertIcon = ({ className = "h-5 w-5" }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="9" />
    <path d="M12 8v5" />
    <path d="M12 16h.01" />
  </svg>
);

const Spinner = ({ className = "h-5 w-5" }) => (
  <svg className={`animate-spin ${className}`} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
    <path d="M21 12a9 9 0 00-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
  </svg>
);

const RoyalAccessIcon = ({ className = "h-3.5 w-3.5" }) => (
  <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M12 2l2.6 6.5L21 9l-5 4.2L17.2 20 12 16.6 6.8 20 8 13.2 3 9l6.4-.5L12 2z" />
  </svg>
);

/* =========================================================
   VALIDATION & SANITIZATION
========================================================= */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const validate = ({ email, password }) => {
  const errors = {};
  const trimmedEmail = String(email || "").trim();

  if (!trimmedEmail) {
    errors.email = "Email is required.";
  } else if (!EMAIL_RE.test(trimmedEmail)) {
    errors.email = "Enter a valid email address.";
  }

  if (!password) {
    errors.password = "Password is required.";
  } else if (password.length < PASSWORD_MIN) {
    errors.password = `Password must be at least ${PASSWORD_MIN} characters.`;
  } else if (password.length > PASSWORD_MAX) {
    errors.password = `Password must be at most ${PASSWORD_MAX} characters.`;
  }

  return errors;
};

function safeNextPath(raw, fallback = DEFAULT_POST_LOGIN_PATH) {
  if (typeof raw !== "string" || !raw) return fallback;
  if (!raw.startsWith("/") || raw.startsWith("//")) return fallback;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(raw)) return fallback;
  if (raw.startsWith("/moderator/login")) return fallback;
  return raw;
}

/* =========================================================
   PAGE COMPONENT
========================================================= */

const ModeratorLoginPage = ({ onSuccess }) => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const loginLoading = useSelector(selectModeratorLoginLoading);
  const authError = useSelector(selectModeratorAuthError);
  const authMessage = useSelector(selectModeratorAuthMessage);
  const isAuthenticated = useSelector(selectIsModeratorAuthenticated);
  const authStatus = useSelector(selectModeratorAuthStatus);
  const hydrated = useSelector(selectModeratorHydrated);

  const [form, setForm] = useState({ email: "", password: "" });
  const [fieldErrors, setFieldErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [showPassword, setShowPassword] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [submitAttempted, setSubmitAttempted] = useState(false);

  const emailRef = useRef(null);
  const passwordRef = useRef(null);
  const hasRedirectedRef = useRef(false);

  const nextPath = useMemo(
    () => safeNextPath(searchParams.get("next")),
    [searchParams]
  );

  /* Hydrate on mount */
  useEffect(() => {
    if (!hydrated) dispatch(hydrateModeratorAuth());
  }, [hydrated, dispatch]);

  /* Redirect Logic */
  const redirectAfterLogin = useCallback(
    (payload) => {
      if (hasRedirectedRef.current) return;
      hasRedirectedRef.current = true;
      if (typeof onSuccess === "function") {
        onSuccess(payload, nextPath);
        return;
      }
      navigate(nextPath, { replace: true });
    },
    [onSuccess, navigate, nextPath]
  );

  /* Auto-redirect if already logged in */
  useEffect(() => {
    if (isAuthenticated && authStatus === "authenticated") {
      redirectAfterLogin();
    }
  }, [isAuthenticated, authStatus, redirectAfterLogin]);

  /* Clear stale errors (not messages — those may be intentional, e.g. "session expired") */
  useEffect(() => {
    dispatch(clearAuthError());
    // Only clear the message if it wasn't just set by a redirect flow.
    // We intentionally keep authMessage so users see context like "Please sign in again".
    // If you want to clear it, uncomment the next line:
    // dispatch(clearAuthMessage());
  }, [dispatch]);

  /* Autofocus */
  useEffect(() => {
    const id = window.setTimeout(() => {
      emailRef.current?.focus({ preventScroll: true });
    }, 350);
    return () => window.clearTimeout(id);
  }, []);

  const errors = useMemo(() => validate(form), [form]);
  const hasErrors = Object.keys(errors).length > 0;

  /* Handlers */
  const handleChange = useCallback(
    (e) => {
      const { name, value } = e.target;
      setForm((prev) => ({ ...prev, [name]: value }));
      if (touched[name] || submitAttempted) {
        setFieldErrors((prev) => ({ ...prev, [name]: undefined }));
      }
      if (authError) dispatch(clearAuthError());
    },
    [touched, submitAttempted, authError, dispatch]
  );

  const handleBlur = useCallback(
    (e) => {
      const { name } = e.target;
      setTouched((prev) => ({ ...prev, [name]: true }));
      setFieldErrors((prev) => ({ ...prev, [name]: errors[name] }));
      if (name === "password") setCapsLock(false);
    },
    [errors]
  );

  const handleKeyDown = useCallback((e) => {
    if (typeof e.getModifierState === "function") {
      setCapsLock(e.getModifierState("CapsLock"));
    }
  }, []);

  const handleSubmit = useCallback(
    async (e) => {
      e.preventDefault();
      setSubmitAttempted(true);

      if (hasErrors) {
        setFieldErrors(errors);
        if (errors.email) emailRef.current?.focus();
        else if (errors.password) passwordRef.current?.focus();
        return;
      }

      setFieldErrors({});
      try {
        const result = await dispatch(
          loginModerator({
            email: form.email.trim(),
            password: form.password,
          })
        ).unwrap();

        // Do NOT reset hasRedirectedRef here — leave it true so we don't
        // double-navigate if the auth effect fires after state updates.
        redirectAfterLogin(result);
      } catch {
        // Allow retry on failure.
        hasRedirectedRef.current = false;
      }
    },
    [dispatch, form, hasErrors, errors, redirectAfterLogin]
  );

  /* DEV SHORTCUT (only rendered in development) */
  const fillDevCredentials = () => {
    setForm({
      email: "moderator@sjr-crownia.local",
      password: "Password123!", // Use the actual password from your backend seed
    });
  };

  const displayError = authError || null;
  const emailError = fieldErrors.email;
  const passwordError = fieldErrors.password;

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-seller-cream text-seller-text animate-[seller-fade-in_0.5s_ease-out_both]">
      {/* Background */}
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <div className="absolute inset-0 seller-grid-background opacity-60" />
        <div className="absolute -top-40 -left-32 h-[28rem] w-[28rem] rounded-full bg-seller-gold/10 blur-3xl animate-[seller-bg-one_12s_ease-in-out_infinite]" />
        <div className="absolute -top-24 right-[-8rem] h-[22rem] w-[22rem] rounded-full bg-seller-navy/5 blur-3xl animate-[seller-bg-two_14s_ease-in-out_infinite]" />
        <div className="absolute bottom-[-10rem] left-1/3 h-[24rem] w-[24rem] rounded-full bg-seller-gold-soft/40 blur-3xl animate-[seller-bg-pulse_6s_ease-in-out_infinite]" />
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-seller-gold/50 to-transparent" />
      </div>

      <main className="relative z-10 mx-auto flex min-h-screen w-full max-w-xl flex-col items-center justify-center px-4 py-10 sm:px-6 sm:py-14 md:py-16">
        {/* Header */}
        <header className="mb-8 w-full text-center animate-[seller-fade-up_0.6s_cubic-bezier(.22,1,.36,1)_both] sm:mb-10">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-seller-navy text-seller-gold shadow-seller-royal animate-[seller-logo_5s_ease-in-out_infinite] sm:h-[4.5rem] sm:w-[4.5rem]">
            <CrownIcon className="h-8 w-8 sm:h-9 sm:w-9" />
          </div>
          <p className="text-[0.7rem] font-bold uppercase tracking-[0.42em] text-seller-gold-deep sm:text-xs sm:tracking-[0.5em]">
            SJR Crownia
          </p>
          <h1 className="mt-2 font-sans text-3xl font-extrabold tracking-tight text-seller-navy sm:text-4xl">
            Moderator <span className="seller-gold-shimmer">Console</span>
          </h1>
          <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-seller-text-secondary sm:text-[0.95rem]">
            Sign in to review sellers, moderate products, and keep the catalog pristine.
          </p>
          <div className="seller-royal-divider mx-auto mt-6 max-w-xs sm:max-w-sm" />
        </header>

        {/* Card */}
        <section className="seller-luxury-card w-full animate-[seller-form-reveal_0.65s_cubic-bezier(.22,1,.36,1)_both] p-6 sm:p-8">
          <h2 id="moderator-login-heading" className="sr-only">Moderator sign in</h2>

          {displayError && (
            <div role="alert" className="mb-5 flex items-start gap-3 rounded-xl border border-seller-danger-200 bg-seller-danger-50 px-4 py-3 text-seller-danger-700 animate-[seller-shake_0.45s_ease-in-out]">
              <AlertIcon className="mt-0.5 h-5 w-5 shrink-0" />
              <p className="text-sm font-semibold leading-snug">{displayError}</p>
            </div>
          )}

          {!displayError && authMessage && (
            <div role="status" className="mb-5 flex items-start gap-3 rounded-xl border border-seller-gold-200 bg-seller-gold-50 px-4 py-3 text-seller-gold-deep animate-[seller-alert_0.4s_ease-out_both]">
              <ShieldCheckIcon className="mt-0.5 h-5 w-5 shrink-0" />
              <p className="text-sm font-semibold leading-snug">{authMessage}</p>
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            noValidate
            autoComplete="on"
            aria-labelledby="moderator-login-heading"
            className="space-y-5"
          >
            {/* Email */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label htmlFor="moderator-email" className="block text-[0.7rem] font-bold uppercase tracking-[0.18em] text-seller-text-secondary sm:text-xs">
                  Email
                </label>
                {IS_DEV && (
                  <button
                    type="button"
                    onClick={fillDevCredentials}
                    className="text-xs text-seller-gold-600 hover:text-seller-gold-800 transition-colors"
                  >
                    Auto-fill Dev
                  </button>
                )}
              </div>

              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-0 flex w-11 items-center justify-center text-seller-text-light">
                  <MailIcon className="h-[1.15rem] w-[1.15rem]" />
                </span>
                <input
                  ref={emailRef}
                  id="moderator-email"
                  name="email"
                  type="email"
                  inputMode="email"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck="false"
                  placeholder="you@sjrcrownia.com"
                  value={form.email}
                  onChange={handleChange}
                  onBlur={handleBlur}
                  onKeyDown={handleKeyDown}
                  disabled={loginLoading}
                  aria-invalid={Boolean(emailError) || undefined}
                  aria-describedby={emailError ? "moderator-email-error" : undefined}
                  className={`peer h-12 w-full rounded-xl border bg-white pl-11 pr-4 text-[0.95rem] font-medium text-seller-text placeholder:text-seller-text-faint transition-all duration-200 focus:outline-none disabled:cursor-not-allowed disabled:bg-seller-gray-50 disabled:opacity-70 ${
                    emailError
                      ? "border-seller-danger-300 focus:border-seller-danger-400 focus:shadow-[0_0_0_3px_rgba(239,68,68,0.15)]"
                      : "border-seller-border hover:border-seller-border-medium focus:border-seller-gold-deep focus:shadow-[0_0_0_3px_rgba(212,175,55,0.18)]"
                  }`}
                />
              </div>
              {emailError && (
                <p id="moderator-email-error" className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-seller-danger-600 animate-[seller-alert_0.3s_ease-out_both]">
                  <AlertIcon className="h-3.5 w-3.5" /> {emailError}
                </p>
              )}
            </div>

            {/* Password */}
            <div>
              <label htmlFor="moderator-password" className="mb-2 block text-[0.7rem] font-bold uppercase tracking-[0.18em] text-seller-text-secondary sm:text-xs">
                Password
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-0 flex w-11 items-center justify-center text-seller-text-light">
                  <LockIcon className="h-[1.15rem] w-[1.15rem]" />
                </span>
                <input
                  ref={passwordRef}
                  id="moderator-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="••••••••"
                  value={form.password}
                  onChange={handleChange}
                  onBlur={handleBlur}
                  onKeyDown={handleKeyDown}
                  disabled={loginLoading}
                  aria-invalid={Boolean(passwordError) || undefined}
                  aria-describedby={
                    passwordError
                      ? "moderator-password-error"
                      : "moderator-password-hint"
                  }
                  className={`peer h-12 w-full rounded-xl border bg-white pl-11 pr-12 text-[0.95rem] font-medium text-seller-text placeholder:text-seller-text-faint transition-all duration-200 focus:outline-none disabled:cursor-not-allowed disabled:bg-seller-gray-50 disabled:opacity-70 ${
                    passwordError
                      ? "border-seller-danger-300 focus:border-seller-danger-400 focus:shadow-[0_0_0_3px_rgba(239,68,68,0.15)]"
                      : "border-seller-border hover:border-seller-border-medium focus:border-seller-gold-deep focus:shadow-[0_0_0_3px_rgba(212,175,55,0.18)]"
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  disabled={loginLoading}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-xl text-seller-text-light transition-colors hover:text-seller-gold-deep focus:outline-none focus-visible:text-seller-gold-deep disabled:opacity-50"
                >
                  {showPassword ? <EyeOffIcon /> : <EyeIcon />}
                </button>
              </div>
              {passwordError && (
                <p id="moderator-password-error" className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-seller-danger-600 animate-[seller-alert_0.3s_ease-out_both]">
                  <AlertIcon className="h-3.5 w-3.5" /> {passwordError}
                </p>
              )}
              {!passwordError && (
                <p id="moderator-password-hint" className="mt-1.5 text-[0.7rem] font-medium text-seller-text-light">
                  At least {PASSWORD_MIN} characters.
                </p>
              )}
              {capsLock && !passwordError && (
                <p className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-seller-warning-600">
                  <AlertIcon className="h-3.5 w-3.5" /> Caps Lock is on.
                </p>
              )}
            </div>

            {/* Submit */}
            <button
              type="submit"
              disabled={loginLoading}
              aria-busy={loginLoading}
              className="seller-royal-button group w-full !min-h-[3rem] !rounded-xl !text-base !font-extrabold tracking-wide transition-all duration-200 hover:-translate-y-px hover:!shadow-[0_14px_32px_rgba(7,29,73,0.28)] active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-70 disabled:hover:translate-y-0"
            >
              <span className="flex items-center justify-center gap-2.5">
                {loginLoading ? (
                  <><Spinner className="h-[1.15rem] w-[1.15rem]" /><span>Signing in…</span></>
                ) : (
                  <><ShieldCheckIcon className="h-[1.2rem] w-[1.2rem]" /><span>Sign in securely</span></>
                )}
              </span>
            </button>
          </form>
        </section>

        {/* Footer */}
        <footer className="mt-8 flex w-full flex-col items-center gap-3 animate-[seller-fade-up_0.7s_cubic-bezier(.22,1,.36,1)_both] sm:mt-10">
          <span className="seller-royal-badge animate-[seller-badge-pop_0.5s_cubic-bezier(.34,1.56,.64,1)_both]">
            <RoyalAccessIcon className="text-seller-gold-deep" /> Moderator Access
          </span>
          <p className="text-center text-[0.7rem] font-medium tracking-wide text-seller-text-light sm:text-xs">
            © {new Date().getFullYear()} SJR Crownia — All rights reserved.
          </p>
        </footer>
      </main>
    </div>
  );
};

export default ModeratorLoginPage;