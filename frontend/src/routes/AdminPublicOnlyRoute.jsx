"use strict";

/* =========================================================
   SJR CROWNIA
   ADMIN PUBLIC-ONLY ROUTE

   FILE:
   src/routes/AdminPublicOnlyRoute.jsx

   RESPONSIBILITY
   ---------------------------------------------------------
   • Guard pages that should only be visible to
     UNAUTHENTICATED visitors (login, forgot-password,
     reset-password, MFA challenge).
   • When an authenticated admin hits one of these, bounce
     them to the dashboard (or the ?next= target).

   AUTH STATUS SEMANTICS
   ---------------------------------------------------------
     "idle"            → boot, not yet hydrated   → HOLD
     "pending"         → MFA/OTP in flight        → RENDER
     "authenticated"   → token + admin present    → REDIRECT
     "unauthenticated" → explicitly signed out    → RENDER

   CRITICAL — NAVIGATION CONTRACT
   ---------------------------------------------------------
   `redirectTo` and the resolved `next` target MUST both be
   APP ROUTES (`/admin/dashboard`), never HTTP endpoints
   (`/api/admin/dashboard`).
========================================================= */

import React, { useEffect, useRef, useState } from "react";
import {
  Navigate,
  Outlet,
  useLocation,
  useSearchParams,
} from "react-router-dom";

import { useAdmin } from "../contexts/admin/AdminContext";

/* =========================================================
   CONSTANTS
========================================================= */

const DEFAULT_REDIRECT = "/admin/dashboard";
const MAX_RESOLVE_MS = 8000;

/* =========================================================
   URL SAFETY
========================================================= */

function isSafeRedirect(value) {
  if (typeof value !== "string" || !value) return false;
  if (!value.startsWith("/")) return false;

  /* Reject any "scheme://" prefix, including protocol-relative. */
  if (/^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(value)) return false;

  /* Reject API endpoints — they live in a different namespace. */
  if (value.startsWith("/api/")) return false;

  return true;
}

function sanitizeRedirectTo(candidate) {
  if (isSafeRedirect(candidate)) return candidate;

  if (candidate !== DEFAULT_REDIRECT && typeof console !== "undefined") {
    // eslint-disable-next-line no-console
    console.warn(
      "[AdminPublicOnlyRoute] unsafe redirectTo prop:",
      candidate,
      "— falling back to",
      DEFAULT_REDIRECT
    );
  }

  return DEFAULT_REDIRECT;
}

/* =========================================================
   LOADING FALLBACK
========================================================= */

function DefaultLoading() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading"
      className="flex min-h-screen items-center justify-center bg-seller-cream"
    >
      <div className="flex flex-col items-center gap-4">
        <div className="relative h-12 w-12" aria-hidden="true">
          <div className="absolute inset-0 rounded-full border-2 border-seller-border" />
          <div className="absolute inset-0 animate-spin rounded-full border-2 border-transparent border-t-seller-navy border-r-seller-gold motion-reduce:animate-none" />
          <div className="absolute inset-0 m-auto h-2 w-2 animate-pulse rounded-full bg-seller-gold motion-reduce:animate-none" />
        </div>

        <p className="text-sm font-semibold text-seller-muted">Loading…</p>

        <span className="sr-only">Loading, please wait…</span>
      </div>
    </div>
  );
}

/* =========================================================
   COMPONENT
========================================================= */

export default function AdminPublicOnlyRoute({
  redirectTo = DEFAULT_REDIRECT,
  loadingFallback = null,
}) {
  const {
    admin,
    token,
    authStatus,
    loading: authLoading,
  } = useAdmin();

  const location = useLocation();
  const [searchParams] = useSearchParams();

  const safeRedirectTo = sanitizeRedirectTo(redirectTo);

  /* -------------------------------------------------------
     DEFENSIVE RESOLVE TIMEOUT
     -------------------------------------------------------
     If AdminContext takes too long to hydrate, stop showing
     "Loading…" and render the public page. This is the
     safer failure mode for a public-only route.
  ------------------------------------------------------- */
  const [resolveTimedOut, setResolveTimedOut] = useState(false);
  const timeoutRef = useRef(null);

  useEffect(() => {
    const stillResolving =
      Boolean(authLoading) || authStatus === "idle";

    if (!stillResolving) {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
      return undefined;
    }

    timeoutRef.current = setTimeout(() => {
      setResolveTimedOut(true);
    }, MAX_RESOLVE_MS);

    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
    };
  }, [authLoading, authStatus]);

  const stillResolving =
    !resolveTimedOut &&
    (Boolean(authLoading) || authStatus === "idle");

  /* -------------------------------------------------------
     HOLD — still hydrating
  ------------------------------------------------------- */
  if (stillResolving) {
    return loadingFallback || <DefaultLoading />;
  }

  /* -------------------------------------------------------
     AUTHENTICATED CHECK
     -------------------------------------------------------
     "pending" (MFA in flight) is NOT authenticated, so the
     public page renders — the login flow will take over.
  ------------------------------------------------------- */
  const isAuthenticated =
    authStatus === "authenticated" &&
    Boolean(token) &&
    Boolean(admin);

  /* -------------------------------------------------------
     REDIRECT — authenticated visitors should not see
     login / forgot-password / etc.
  ------------------------------------------------------- */
  if (isAuthenticated) {
    const next = searchParams.get("next");
    const stateFrom = location.state?.from;

    const target = isSafeRedirect(next)
      ? next
      : isSafeRedirect(stateFrom)
      ? stateFrom
      : safeRedirectTo;

    /* Never bounce back to the same public-only route. */
    const currentPath = location.pathname;
    const finalTarget = target === currentPath ? safeRedirectTo : target;

    return <Navigate to={finalTarget} replace />;
  }

  /* -------------------------------------------------------
     RENDER — unauthenticated visitor, show the page
  ------------------------------------------------------- */
  return <Outlet />;
}

AdminPublicOnlyRoute.displayName = "AdminPublicOnlyRoute";