"use strict";

/* =========================================================
   SJR CROWNIA
   ADMIN LOGIN PAGE (with error modal)

   FILE:
   src/dashboards/admin/auth/pages/AdminLogin.jsx

   RESPONSIBILITY
   ---------------------------------------------------------
   • Render the admin sign-in form (royal / premium theme).
   • Call `loginWithCredentials` from AdminContext.
   • Show errors in a MODAL POPUP for:
       - invalid credentials       (401)
       - account locked            (423 + locked_until)
       - rate limited              (429 + retry_after)
       - network / server errors   (0 / 5xx)
       - client-side validation    (empty / too long)
   • Redirect to ?next=... or state.from on success.
   • Disable the submit button while in-flight.
   • Respect `useAdmin().authenticated` — if already logged
     in (e.g. user navigated back), bounce to dashboard.

   ERROR-SHAPE TOLERANCE
   ---------------------------------------------------------
   AdminContext MAY:
     • reject with a normalized error (preferred), OR
     • resolve with a raw envelope { success:false, code, message }.
   The submit handler below covers BOTH so the modal opens
   regardless of which contract the context implements.

   IMPORT PATH
   ---------------------------------------------------------
   `useAdmin` lives in `src/contexts/admin/AdminContext.jsx`
   (SINGULAR). Importing from `./AdminContexts` (PLURAL)
   yields `undefined`, which makes useAdmin throw
   "must be used inside <AdminProvider>".

   Keep this path in sync with AdminProviderGate.jsx.

   SECURITY
   ---------------------------------------------------------
   • `next` is validated to be a same-origin relative path.
     "//evil.com" and "https://evil.com" are rejected to
     prevent open redirects.
   • The password is never logged, never persisted, and is
     cleared from state on success.
========================================================= */

import React, {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";

import { createPortal } from "react-dom";

import {
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router-dom";

/* ---------------------------------------------------------
   CORRECT IMPORT — SINGULAR "AdminContext"
   The previous path "./AdminContexts" (plural) did not
   resolve, so useAdmin was undefined and threw.
--------------------------------------------------------- */
import { useAdmin } from "../../../../contexts/admin/AdminContext";

/* =========================================================
   CONSTANTS
========================================================= */

const DEFAULT_REDIRECT = "/admin/dashboard";

const EMAIL_MAX = 180;
const PASSWORD_MAX = 128;

/* =========================================================
   HELPERS
========================================================= */

function isSafeRedirect(value) {
  if (typeof value !== "string" || !value) return false;
  if (!value.startsWith("/")) return false;
  if (/^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(value)) return false;
  return true;
}

function resolveRedirectTarget(location, searchParams) {
  const next = searchParams.get("next");
  if (isSafeRedirect(next)) return next;

  const stateFrom = location.state?.from;
  if (isSafeRedirect(stateFrom)) return stateFrom;

  return DEFAULT_REDIRECT;
}

/**
 * Build the modal descriptor from any error-ish input.
 * Accepts:
 *   - normalized { code, message, status, locked_until, retry_after }
 *   - raw envelope { success:false, code, message }
 *   - plain Error
 *   - string
 */
function describeError(err) {
  if (!err) {
    return {
      title: "Sign-in failed",
      message: "Please try again.",
      detail: null,
      kind: "danger",
    };
  }

  const raw =
    typeof err === "object" && err.success === false
      ? err
      : typeof err === "object"
      ? err
      : null;

  const status = Number.isInteger(raw?.status) ? raw.status : 0;
  const code = raw?.code || "";
  const backendMessage =
    typeof raw?.message === "string" ? raw.message : "";

  if (status === 423 || code === "ADMIN_ACCOUNT_LOCKED") {
    const until = raw?.locked_until
      ? new Date(raw.locked_until).toLocaleString(undefined, {
          dateStyle: "medium",
          timeStyle: "short",
        })
      : null;
    return {
      title: "Account temporarily locked",
      message:
        backendMessage ||
        "Your account is locked due to repeated failed sign-ins.",
      detail: until ? `Try again after ${until}.` : null,
      kind: "warning",
    };
  }

  if (status === 429 || code === "ADMIN_RATE_LIMITED") {
    const seconds = Number.isFinite(raw?.retry_after)
      ? raw.retry_after
      : null;
    return {
      title: "Too many attempts",
      message:
        backendMessage || "Please wait a moment before trying again.",
      detail: seconds
        ? `Try again in ${seconds} second${seconds === 1 ? "" : "s"}.`
        : null,
      kind: "warning",
    };
  }

  if (status === 401 || code === "ADMIN_INVALID_CREDENTIALS") {
    return {
      title: "Invalid credentials",
      message:
        backendMessage || "The email or password you entered is incorrect.",
      detail: "Check for typos and try again.",
      kind: "danger",
    };
  }

  if (status === 0 || code === "ADMIN_NETWORK_ERROR") {
    return {
      title: "Connection problem",
      message: "We couldn't reach the server.",
      detail: "Check your internet connection and try again.",
      kind: "danger",
    };
  }

  if (code === "ADMIN_REQUEST_TIMEOUT") {
    return {
      title: "Request timed out",
      message: "The server took too long to respond.",
      detail: "Please try again.",
      kind: "danger",
    };
  }

  return {
    title: "Sign-in failed",
    message:
      backendMessage || "Something went wrong. Please try again.",
    detail: null,
    kind: "danger",
  };
}

/* =========================================================
   INLINE SVG ICONS
========================================================= */

function IconCrown({ className }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M3 8l3.5 3L12 5l5.5 6L21 8l-1.6 10H4.6L3 8z" />
      <path d="M4.6 18h14.8" />
    </svg>
  );
}

function IconMail({ className }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <rect x="3" y="5" width="18" height="14" rx="2.5" />
      <path d="M4 7l8 6 8-6" />
    </svg>
  );
}

function IconLock({ className }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <rect x="4.5" y="10.5" width="15" height="9.5" rx="2.5" />
      <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
      <circle cx="12" cy="15" r="1.25" fill="currentColor" stroke="none" />
    </svg>
  );
}

function IconEye({ className }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M2.5 12s3.6-6.5 9.5-6.5S21.5 12 21.5 12s-3.6 6.5-9.5 6.5S2.5 12 2.5 12z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function IconEyeOff({ className }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M3 3l18 18" />
      <path d="M10.6 6.1A10.9 10.9 0 0 1 12 6c5.9 0 9.5 6 9.5 6a15.4 15.4 0 0 1-3.6 4.2" />
      <path d="M6.5 6.6C4 8.3 2.5 12 2.5 12s3.6 6 9.5 6a9.7 9.7 0 0 0 4-.8" />
      <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
    </svg>
  );
}

function IconAlert({ className }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
      <path d="M12 9v4" />
      <path d="M12 17h.01" />
    </svg>
  );
}

function IconShield({ className }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 3l7 3v5c0 5-3.5 8.5-7 10-3.5-1.5-7-5-7-10V6l7-3z" />
      <path d="M9.5 12l1.8 1.8L15 10.3" />
    </svg>
  );
}

function IconSpinner({ className }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <circle
        cx="12"
        cy="12"
        r="9"
        stroke="currentColor"
        strokeOpacity="0.25"
        strokeWidth="3"
      />
      <path
        d="M21 12a9 9 0 0 0-9-9"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
}

function IconClose({ className }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M6 6l12 12" />
      <path d="M18 6L6 18" />
    </svg>
  );
}

/* =========================================================
   ERROR MODAL
========================================================= */

function AdminErrorModal({ open, descriptor, onClose }) {
  const titleId = useId();
  const descId = useId();

  const dialogRef = useRef(null);
  const previouslyFocusedRef = useRef(null);
  const confirmButtonRef = useRef(null);

  useEffect(() => {
    if (open) {
      previouslyFocusedRef.current =
        typeof document !== "undefined" ? document.activeElement : null;
    }
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const t = setTimeout(() => {
      confirmButtonRef.current?.focus();
    }, 0);
    return () => clearTimeout(t);
  }, [open]);

  useEffect(() => {
    if (open) return;
    const el = previouslyFocusedRef.current;
    if (el && typeof el.focus === "function") {
      try {
        el.focus();
      } catch {
        /* ignore */
      }
    }
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== "Tab") return;

      const root = dialogRef.current;
      if (!root) return;

      const focusables = root.querySelectorAll(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      if (focusables.length === 0) return;

      const first = focusables[0];
      const last = focusables[focusables.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;

  const palette =
    descriptor?.kind === "warning"
      ? {
          ring: "ring-seller-warning-200",
          chipBg: "bg-seller-warning-50",
          chipText: "text-seller-warning-700",
          chipBorder: "border-seller-warning-200",
          accentGradient:
            "from-seller-warning-300 via-seller-warning-400 to-seller-warning-500",
        }
      : descriptor?.kind === "info"
      ? {
          ring: "ring-seller-navy/20",
          chipBg: "bg-seller-navy-soft",
          chipText: "text-seller-navy",
          chipBorder: "border-seller-navy/25",
          accentGradient:
            "from-seller-sapphire-300 via-seller-sapphire-400 to-seller-navy",
        }
      : {
          ring: "ring-seller-danger-200",
          chipBg: "bg-seller-danger-50",
          chipText: "text-seller-danger-700",
          chipBorder: "border-seller-danger-200",
          accentGradient:
            "from-seller-burgundy-300 via-seller-burgundy-500 to-seller-burgundy-700",
        };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center px-4 py-6 seller-safe-top seller-safe-bottom"
      role="presentation"
    >
      <div
        aria-hidden="true"
        onClick={onClose}
        className="absolute inset-0 bg-seller-navy-deep/55 backdrop-blur-sm animate-seller-fade-in"
      />

      <div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        className={[
          "relative w-full max-w-md overflow-hidden",
          "rounded-seller-xl border border-seller-border bg-seller-surface",
          "shadow-seller-luxury ring-1",
          palette.ring,
          "animate-seller-pop-in",
        ].join(" ")}
      >
        <span
          aria-hidden="true"
          className={[
            "absolute inset-x-0 top-0 h-1 bg-gradient-to-r",
            palette.accentGradient,
          ].join(" ")}
        />

        <button
          type="button"
          onClick={onClose}
          aria-label="Dismiss"
          className="absolute right-3 top-3 z-10 inline-flex h-8 w-8 items-center justify-center rounded-full text-seller-text-light transition-colors hover:bg-seller-surface-hover hover:text-seller-navy focus:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold"
        >
          <IconClose className="h-4 w-4" />
        </button>

        <div className="flex items-start gap-4 p-6 sm:p-7">
          <span
            className={[
              "mt-0.5 flex h-11 w-11 flex-none items-center justify-center rounded-full border",
              palette.chipBg,
              palette.chipText,
              palette.chipBorder,
              "animate-seller-pulse-soft",
            ].join(" ")}
          >
            <IconAlert className="h-5 w-5" />
          </span>

          <div className="min-w-0 flex-1">
            <h2
              id={titleId}
              className="text-base font-extrabold tracking-tight text-seller-navy-deep sm:text-lg"
            >
              {descriptor?.title || "Something went wrong"}
            </h2>

            <p
              id={descId}
              className="mt-1.5 text-sm leading-relaxed text-seller-text-secondary"
            >
              {descriptor?.message || "Please try again."}
            </p>

            {descriptor?.detail && (
              <p className="mt-2 rounded-seller-md border border-seller-border-light bg-seller-champagne-50 px-3 py-2 text-xs text-seller-gold-deep">
                {descriptor.detail}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-seller-border-light bg-seller-surface-soft px-6 py-4 sm:px-7">
          <button
            ref={confirmButtonRef}
            type="button"
            onClick={onClose}
            className="seller-royal-button rounded-seller-md px-5 py-2 text-sm font-bold"
          >
            <span className="relative z-10">Got it</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

/* =========================================================
   COMPONENT
========================================================= */

export default function AdminLogin() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const { loginWithCredentials, authenticated, loading } = useAdmin();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [errorModal, setErrorModal] = useState(null);

  const emailRef = useRef(null);
  const passwordRef = useRef(null);

  const redirectTo = useMemo(
    () => resolveRedirectTarget(location, searchParams),
    [location, searchParams]
  );

  useEffect(() => {
    if (authenticated) {
      navigate(redirectTo, { replace: true });
    }
  }, [authenticated, navigate, redirectTo]);

  useEffect(() => {
    if (!email && emailRef.current) {
      emailRef.current.focus();
    } else if (email && passwordRef.current) {
      passwordRef.current.focus();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleKeyEvent = useCallback((event) => {
    if (typeof event.getModifierState !== "function") return;
    try {
      setCapsLock(event.getModifierState("CapsLock"));
    } catch {
      /* ignore */
    }
  }, []);

  const openErrorModal = useCallback((descriptor) => {
    setErrorModal(descriptor);
  }, []);

  const closeErrorModal = useCallback(() => {
    setErrorModal(null);
    setTimeout(() => {
      if (passwordRef.current) passwordRef.current.focus();
    }, 0);
  }, []);

  const handleSubmit = useCallback(
    async (event) => {
      event.preventDefault();

      if (submitting) return;

      const trimmedEmail = email.trim();
      const trimmedPassword = password;

      /* ------------------- Client-side guards ------------------- */
      if (!trimmedEmail) {
        openErrorModal({
          title: "Email is required",
          message: "Please enter your email address to continue.",
          detail: null,
          kind: "warning",
        });
        emailRef.current?.focus();
        return;
      }
      if (trimmedEmail.length > EMAIL_MAX) {
        openErrorModal({
          title: "Email is too long",
          message: `Email must be at most ${EMAIL_MAX} characters.`,
          detail: null,
          kind: "warning",
        });
        emailRef.current?.focus();
        return;
      }
      if (!trimmedPassword) {
        openErrorModal({
          title: "Password is required",
          message: "Please enter your password to continue.",
          detail: null,
          kind: "warning",
        });
        passwordRef.current?.focus();
        return;
      }
      if (trimmedPassword.length > PASSWORD_MAX) {
        openErrorModal({
          title: "Password is too long",
          message: `Password must be at most ${PASSWORD_MAX} characters.`,
          detail: null,
          kind: "warning",
        });
        passwordRef.current?.focus();
        return;
      }

      setSubmitting(true);

      try {
        const result = await loginWithCredentials({
          email: trimmedEmail.toLowerCase(),
          password: trimmedPassword,
        });

        if (
          result &&
          typeof result === "object" &&
          result.success === false
        ) {
          openErrorModal(describeError(result));
          return;
        }

        setPassword("");
        navigate(redirectTo, { replace: true });
      } catch (err) {
        openErrorModal(describeError(err));
      } finally {
        setSubmitting(false);
      }
    },
    [
      email,
      password,
      submitting,
      loginWithCredentials,
      navigate,
      redirectTo,
      openErrorModal,
    ]
  );

  const busy = submitting || loading;

  /* =========================================================
     RENDER
  ========================================================= */

  return (
    <div className="relative min-h-screen overflow-hidden bg-seller-cream text-seller-text">
      {/* Decorative background */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 seller-grid-background opacity-60"
      />

      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-40 -top-40 h-96 w-96 rounded-full bg-seller-navy/10 blur-3xl animate-seller-bg-one"
      />

      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-40 bottom-[-10rem] h-[28rem] w-[28rem] rounded-full bg-seller-gold/20 blur-3xl animate-seller-bg-two"
      />

      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/3 h-72 w-72 -translate-x-1/2 rounded-full bg-seller-champagne-300/30 blur-3xl animate-seller-bg-pulse"
      />

      <div className="relative z-10 flex min-h-screen items-center justify-center px-4 py-10 seller-safe-top seller-safe-bottom sm:px-6">
        <div className="w-full max-w-md">
          {/* Brand */}
          <header className="mb-8 flex flex-col items-center text-center animate-seller-fade-up">
            <div className="relative mb-4">
              <span
                aria-hidden="true"
                className="absolute inset-0 -z-10 rounded-2xl bg-seller-gold/25 blur-xl animate-seller-logo-glow"
              />
              <span className="relative inline-flex h-14 w-14 items-center justify-center rounded-2xl border border-seller-gold/50 bg-gradient-to-br from-seller-navy-deep via-seller-navy to-seller-navy-light shadow-seller-royal animate-seller-logo">
                <IconCrown className="h-7 w-7 text-seller-gold-light" />
              </span>
            </div>

            <p className="mb-1 text-[0.7rem] font-bold uppercase tracking-[0.28em] text-seller-gold-deep animate-seller-eyebrow">
              SJR Crownia
            </p>
            <h1 className="text-2xl font-extrabold tracking-tight text-seller-navy-deep sm:text-3xl">
              Admin{" "}
              <span className="seller-gold-shimmer">Console</span>
            </h1>
            <p className="mt-2 max-w-xs text-sm text-seller-text-light">
              Sign in to manage sellers, products, categories, and audit
              activity.
            </p>

            <div className="seller-royal-divider mt-6 w-40" />
          </header>

          {/* Card */}
          <div className="seller-royal-card relative overflow-hidden p-6 sm:p-8 animate-seller-form-reveal">
            <span
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-transparent via-seller-gold to-transparent"
            />

            <form
              onSubmit={handleSubmit}
              noValidate
              aria-busy={busy}
              className="relative space-y-5"
            >
              {/* Email */}
              <div className="space-y-1.5">
                <label
                  htmlFor="admin-email"
                  className="block text-xs font-semibold uppercase tracking-wider text-seller-text-secondary"
                >
                  Email
                </label>

                <div className="group relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center text-seller-text-light transition-colors group-focus-within:text-seller-gold-deep">
                    <IconMail className="h-4 w-4" />
                  </span>

                  <input
                    ref={emailRef}
                    id="admin-email"
                    type="email"
                    name="email"
                    autoComplete="username"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    inputMode="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    onKeyDown={handleKeyEvent}
                    onKeyUp={handleKeyEvent}
                    maxLength={EMAIL_MAX}
                    disabled={busy}
                    placeholder="you@sjrcrownia.com"
                    required
                    className={[
                      "w-full rounded-seller-md border border-seller-border bg-seller-surface py-3 pl-10 pr-3 text-sm text-seller-text shadow-seller-xs",
                      "placeholder:text-seller-text-faint",
                      "transition-all duration-200",
                      "focus:border-seller-gold focus:outline-none focus:ring-2 focus:ring-seller-gold/25 focus-visible:outline-none",
                      "disabled:cursor-not-allowed disabled:bg-seller-surface-muted disabled:opacity-70",
                    ].join(" ")}
                  />
                </div>
              </div>

              {/* Password */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="admin-password"
                    className="block text-xs font-semibold uppercase tracking-wider text-seller-text-secondary"
                  >
                    Password
                  </label>

                  {capsLock && (
                    <span
                      role="status"
                      className="inline-flex items-center gap-1 rounded-full border border-seller-warning-200 bg-seller-warning-50 px-2 py-0.5 text-[0.65rem] font-semibold uppercase tracking-wider text-seller-warning-700 animate-seller-fade-in"
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-seller-warning-500 animate-seller-status-pulse" />
                      Caps Lock
                    </span>
                  )}
                </div>

                <div className="group relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center text-seller-text-light transition-colors group-focus-within:text-seller-gold-deep">
                    <IconLock className="h-4 w-4" />
                  </span>

                  <input
                    ref={passwordRef}
                    id="admin-password"
                    type={showPassword ? "text" : "password"}
                    name="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onKeyDown={handleKeyEvent}
                    onKeyUp={handleKeyEvent}
                    maxLength={PASSWORD_MAX}
                    disabled={busy}
                    placeholder="••••••••"
                    required
                    className={[
                      "w-full rounded-seller-md border border-seller-border bg-seller-surface py-3 pl-10 pr-11 text-sm text-seller-text shadow-seller-xs",
                      "placeholder:text-seller-text-faint",
                      "transition-all duration-200",
                      "focus:border-seller-gold focus:outline-none focus:ring-2 focus:ring-seller-gold/25 focus-visible:outline-none",
                      "disabled:cursor-not-allowed disabled:bg-seller-surface-muted disabled:opacity-70",
                    ].join(" ")}
                  />

                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    disabled={busy}
                    aria-label={
                      showPassword ? "Hide password" : "Show password"
                    }
                    aria-pressed={showPassword}
                    className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-seller-text-light transition-colors hover:bg-seller-surface-hover hover:text-seller-navy focus:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {showPassword ? (
                      <IconEyeOff className="h-4 w-4" />
                    ) : (
                      <IconEye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              {/* Submit */}
              <button
                type="submit"
                disabled={busy}
                className="seller-royal-button group relative w-full overflow-hidden rounded-seller-md text-sm font-bold tracking-wide animate-seller-button-glow disabled:cursor-not-allowed disabled:opacity-70 disabled:animate-none"
              >
                <span className="relative z-10 flex items-center justify-center gap-2">
                  {busy ? (
                    <>
                      <IconSpinner className="h-4 w-4 animate-seller-spinner text-seller-gold-light" />
                      <span>Signing in…</span>
                    </>
                  ) : (
                    <>
                      <IconShield className="h-4 w-4 text-seller-gold-light transition-transform duration-300 group-hover:scale-110" />
                      <span>Sign in securely</span>
                    </>
                  )}
                </span>
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-700 group-hover:translate-x-full"
                />
              </button>

              {/* Footnote */}
              <p className="flex items-center justify-center gap-1.5 pt-1 text-center text-[0.7rem] text-seller-text-light">
                <IconShield className="h-3.5 w-3.5 text-seller-gold-deep" />
                Protected admin area — activity is audited.
              </p>
            </form>
          </div>

          {/* Footer */}
          <footer className="mt-6 flex flex-col items-center gap-2 text-center animate-seller-fade-in">
            <span className="seller-royal-badge inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-seller-gold animate-seller-pulse-soft" />
              Royal Access
            </span>

            <p className="text-[0.7rem] text-seller-text-faint">
              © {new Date().getFullYear()} SJR Crownia — All rights reserved.
            </p>
          </footer>
        </div>
      </div>

      {/* Error modal */}
      <AdminErrorModal
        open={Boolean(errorModal)}
        descriptor={errorModal}
        onClose={closeErrorModal}
      />
    </div>
  );
}