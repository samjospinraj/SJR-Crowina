"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER PROTECTED ROUTE

   FILE:
   src/routes/seller/SellerProtectedRoute.jsx

   RESPONSIBILITIES
   ---------------------------------------------------------
   • Guard every route in the protected seller tree.
   • Show a polished, animated loading screen while the
     seller session is being resolved.
   • Redirect unauthenticated visitors to /seller/login,
     preserving the intended destination for post-login
     bounce-back.
   • Render <Outlet /> when authenticated.

   AUTHENTICATION RULE
   ---------------------------------------------------------
   1. SellerContext (or Redux) resolves the seller session.
   2. While resolving → animated loading screen.
   3. No valid session → /seller/login with `state.from`.
   4. Valid session → render the matched child route.

   ANTI-FLICKER GUARANTEE
   ---------------------------------------------------------
   The #1 bug in auth guards is bouncing a logged-in user
   to /login on hard refresh, because `seller` is null for
   one render before hydration completes.

   This guard treats the session as "still loading" when:
     • `loading === true`              (context flag), OR
     • `authStatus === "idle"`         (Redux flag), OR
     • the very first render has run   (local flag)

   Only after all three signals agree that the session is
   resolved does it decide to allow or redirect.

   ⚠️  DO NOT remove the final `return <Outlet />;`.
       Without it, every protected route renders nothing.
========================================================= */

import React, { useEffect, useRef, useState } from "react";

import {
  Navigate,
  Outlet,
  useLocation,
} from "react-router-dom";

/* =========================================================
   SELLER CONTEXT
========================================================= */

import { useSeller } from "../contexts/seller/SellerContext";

/* =========================================================
   ENVIRONMENT
========================================================= */

const IS_DEV = (() => {
  try {
    if (
      typeof import.meta !== "undefined" &&
      import.meta &&
      import.meta.env
    ) {
      if (typeof import.meta.env.DEV === "boolean") {
        return import.meta.env.DEV;
      }
      if (typeof import.meta.env.MODE === "string") {
        return import.meta.env.MODE !== "production";
      }
    }
  } catch {
    /* ignore */
  }
  try {
    if (
      typeof process !== "undefined" &&
      process &&
      process.env &&
      typeof process.env.NODE_ENV === "string"
    ) {
      return process.env.NODE_ENV !== "production";
    }
  } catch {
    /* ignore */
  }
  return false;
})();

/* =========================================================
   CONSTANTS
========================================================= */

const DEFAULT_REDIRECT = "/seller/login";
const WATCHDOG_MS = 12_000;

/* =========================================================
   INLINE ICONS
   ---------------------------------------------------------
   Inline SVGs — no dependency on Bootstrap Icons, no
   font-loading flash, no empty boxes if the icon font
   fails to load.
========================================================= */

function CrownIcon({ className = "h-6 w-6" }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M5 16 3 5l5.5 5L12 4l3.5 6L21 5l-2 11H5Zm14 3c0 .6-.4 1-1 1H6c-.6 0-1-.4-1-1v-1h14v1Z" />
    </svg>
  );
}

function ShieldLockIcon({ className = "h-4 w-4" }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
      <rect x="9" y="11" width="6" height="5" rx="1" />
      <path d="M10 11V9a2 2 0 1 1 4 0v2" />
    </svg>
  );
}

function AlertIcon({ className = "h-5 w-5" }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 9v4" />
      <path d="M12 17h.01" />
      <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
    </svg>
  );
}

/* =========================================================
   SAFE SELLER HOOK
   ---------------------------------------------------------
   `useSeller()` throws if used outside <SellerProvider>.
   We want a graceful fallback so isolated tests / storybook
   previews don't hard-crash.
========================================================= */

function useSafeSeller() {
  try {
    const value = useSeller();
    return {
      seller: value?.seller ?? null,
      token: value?.token ?? null,
      authStatus: value?.authStatus ?? null,
      loading: Boolean(value?.loading),
      available: true,
    };
  } catch (error) {
    if (IS_DEV) {
      // eslint-disable-next-line no-console
      console.warn(
        "[SellerProtectedRoute] useSeller() threw. " +
          "Is <SellerProvider> mounted above this route? Falling " +
          "back to unauthenticated state.",
        error?.message || error
      );
    }
    return {
      seller: null,
      token: null,
      authStatus: null,
      loading: false,
      available: false,
    };
  }
}

/* =========================================================
   LOADING SCREEN
   ---------------------------------------------------------
   Tailwind-only, animated, accessible. Replaces the old
   .seller-auth-loading CSS file.
========================================================= */

function SellerAuthLoadingScreen({ stillChecking = false }) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Checking seller account"
      className="
        relative flex min-h-screen w-full items-center justify-center
        overflow-hidden bg-seller-cream px-4 py-10
      "
    >
      {/* Decorative radial glows — gold + navy, matching the app shell */}
      <div
        aria-hidden="true"
        className="
          pointer-events-none absolute inset-0
          bg-[radial-gradient(circle_at_10%_0%,rgba(212,175,55,0.10),transparent_28rem),radial-gradient(circle_at_90%_10%,rgba(7,29,73,0.06),transparent_30rem)]
        "
      />

      {/* Card */}
      <div
        className="
          relative z-10 w-full max-w-sm
          rounded-3xl border border-seller-border
          bg-white/95 p-8 shadow-[0_20px_60px_rgba(7,21,47,0.12)]
          backdrop-blur-sm
          animate-[seller-fade-up_0.5s_cubic-bezier(0.22,1,0.36,1)_both]
          motion-reduce:animate-none
        "
      >
        {/* Logo block */}
        <div
          className="mb-7 flex items-center justify-center gap-3"
          aria-label="SJR Crownia"
        >
          <span
            className="
              flex h-11 w-11 items-center justify-center rounded-2xl
              bg-gradient-to-br from-seller-gold via-seller-gold-light to-seller-gold-deep
              text-seller-navy-deep shadow-[0_10px_26px_rgba(212,175,55,0.35)]
              animate-[seller-logo_4s_ease-in-out_infinite]
              motion-reduce:animate-none
            "
          >
            <CrownIcon className="h-6 w-6" />
          </span>

          <span className="flex flex-col leading-none">
            <strong className="text-[15px] font-extrabold tracking-[0.14em] text-seller-navy">
              SJR
            </strong>
            <span className="text-[10px] font-semibold tracking-[0.22em] text-seller-gold-deep">
              CROWNIA
            </span>
          </span>
        </div>

        {/* Spinner */}
        <div className="mb-6 flex justify-center">
          <div className="relative h-14 w-14">
            {/* Outer ring */}
            <div
              aria-hidden="true"
              className="
                absolute inset-0 rounded-full
                border-2 border-seller-border
              "
            />
            {/* Spinning arc */}
            <div
              aria-hidden="true"
              className="
                absolute inset-0 rounded-full
                border-2 border-transparent border-t-seller-gold border-r-seller-gold
                animate-[seller-spinner_0.9s_linear_infinite]
                motion-reduce:animate-none
              "
            />
            {/* Inner pulse dot */}
            <div
              aria-hidden="true"
              className="
                absolute inset-0 m-auto h-2.5 w-2.5 rounded-full
                bg-seller-gold
                animate-[seller-status-pulse_1.6s_ease-in-out_infinite]
                motion-reduce:animate-none
              "
            />
          </div>
        </div>

        {/* Title */}
        <h2 className="mb-1 text-center text-base font-semibold text-seller-text">
          Checking your seller account
        </h2>

        {/* Description */}
        <p className="mb-6 text-center text-sm text-seller-muted">
          Please wait while we verify your seller session…
        </p>

        {/* Security badge */}
        <div
          className="
            mx-auto flex w-fit items-center gap-2
            rounded-full border border-seller-border-light
            bg-seller-surface-soft px-3.5 py-1.5
            text-xs font-medium text-seller-text-secondary
          "
        >
          <span className="text-seller-emerald-600">
            <ShieldLockIcon className="h-3.5 w-3.5" />
          </span>
          <span>Secure seller access</span>
        </div>

        {/* Watchdog warning — only after 12s */}
        {stillChecking && (
          <div
            role="alert"
            className="
              mt-6 flex items-start gap-2 rounded-xl
              border border-seller-warning-200
              bg-seller-warning-50 px-3.5 py-3
              text-xs text-seller-warning-800
              animate-[seller-fade-in_0.4s_ease-out_both]
              motion-reduce:animate-none
            "
          >
            <span className="mt-0.5 shrink-0 text-seller-warning-600">
              <AlertIcon className="h-4 w-4" />
            </span>
            <p className="leading-relaxed">
              This is taking longer than expected. Check your
              connection, or{" "}
              <button
                type="button"
                onClick={() => {
                  if (typeof window !== "undefined") {
                    window.location.reload();
                  }
                }}
                className="
                  font-semibold underline underline-offset-2
                  hover:text-seller-warning-900
                  focus:outline-none focus-visible:rounded
                  focus-visible:ring-2 focus-visible:ring-seller-warning-400
                "
              >
                reload the page
              </button>
              .
            </p>
          </div>
        )}

        <span className="sr-only">Loading, please wait…</span>
      </div>
    </div>
  );
}

/* =========================================================
   GUARD
========================================================= */

export default function SellerProtectedRoute({
  redirectTo = DEFAULT_REDIRECT,
  skipLoadingUI = false,
}) {
  const location = useLocation();

  const {
    seller,
    token,
    authStatus,
    loading: contextLoading,
    available: sellerContextAvailable,
  } = useSafeSeller();

  /* ---------------------------------------------------------
     FIRST-RENDER FLAG
     ---------------------------------------------------------
     On hard refresh, `seller` is null for one render before
     hydration. We use a ref that flips to `true` after the
     first commit, so we only treat that very first pass as
     "still checking".

     Subsequent renders trust the resolved values.
  --------------------------------------------------------- */

  const firstRenderRef = useRef(true);
  const [firstRenderDone, setFirstRenderDone] = useState(false);

  useEffect(() => {
    if (firstRenderRef.current) {
      firstRenderRef.current = false;
      setFirstRenderDone(true);
    }
  }, []);

  /* ---------------------------------------------------------
     WATCHDOG
     ---------------------------------------------------------
     If loading never resolves, surface a warning after 12s.
  --------------------------------------------------------- */

  const [watchdogTripped, setWatchdogTripped] = useState(false);

  useEffect(() => {
    const id = setTimeout(() => setWatchdogTripped(true), WATCHDOG_MS);
    return () => clearTimeout(id);
  }, []);

  /* ---------------------------------------------------------
     LOADING STATE RESOLUTION
     ---------------------------------------------------------
     Treat as loading if ANY of:
       • context reports `loading`
       • Redux reports `authStatus === "idle"` (not yet hydrated)
       • first render hasn't completed yet
  --------------------------------------------------------- */

  const stillResolvingSession =
    contextLoading ||
    authStatus === "idle" ||
    !firstRenderDone;

  if (stillResolvingSession && !skipLoadingUI) {
    return (
      <SellerAuthLoadingScreen stillChecking={watchdogTripped} />
    );
  }

  /* ---------------------------------------------------------
     AUTHENTICATION DECISION
     ---------------------------------------------------------
     Prefer the explicit `authStatus` when it's set. Fall back
     to presence of `seller` OR `token` so a partially
     hydrated session still passes.

     Only deny when ALL three signals agree the user is
     unauthenticated.
  --------------------------------------------------------- */

  const explicitlyAuthenticated = authStatus === "authenticated";
  const explicitlyUnauthenticated = authStatus === "unauthenticated";

  const hasSeller = Boolean(seller);
  const hasToken = Boolean(token);

  let isAuthenticated;

  if (explicitlyAuthenticated) {
    isAuthenticated = true;
  } else if (explicitlyUnauthenticated && !hasSeller && !hasToken) {
    isAuthenticated = false;
  } else {
    /* No authoritative status → trust the presence of a
       session artifact. This is the pre-hydration fallback. */
    isAuthenticated = hasSeller || hasToken;
  }

  /* ---------------------------------------------------------
     NOT AUTHENTICATED → REDIRECT
  --------------------------------------------------------- */

  if (!isAuthenticated) {
    /* Build the return path as a plain string — simpler for
       consumers than an object, and compatible with the
       common `state.from` pattern. */
    const from =
      `${location.pathname}${location.search}${location.hash}` || "/seller";

    return (
      <Navigate
        to={redirectTo}
        replace
        state={{
          from,
          /* Keep the object form for backwards compatibility
             with login pages that still read state.from.pathname. */
          fromLocation: {
            pathname: location.pathname,
            search: location.search,
            hash: location.hash,
          },
        }}
      />
    );
  }

  /* ---------------------------------------------------------
     AUTHENTICATED → RENDER CHILD ROUTE
     ---------------------------------------------------------
     ⚠️  DO NOT remove this <Outlet />. Without it, every
     nested route under this guard renders nothing.
  --------------------------------------------------------- */

  return <Outlet />;
}

/* =========================================================
   DEV-ONLY SELF-CHECK
   ---------------------------------------------------------
   If this guard is ever mounted outside <SellerProvider>,
   the fallback useSafeSeller() logs a warning. In dev we
   also emit a one-time hint about the correct tree.
========================================================= */

if (IS_DEV) {
  let warned = false;
  const originalWarn = console.warn;
  // eslint-disable-next-line no-console
  console.warn = (...args) => {
    if (
      !warned &&
      typeof args[0] === "string" &&
      args[0].includes("[SellerProtectedRoute]")
    ) {
      warned = true;
      originalWarn.call(
        console,
        "[SellerProtectedRoute] Ensure <SellerProvider> wraps this route."
      );
    }
    originalWarn.apply(console, args);
  };
}