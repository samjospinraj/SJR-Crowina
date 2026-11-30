"use strict";

/* =========================================================
   SJR CROWNIA
   ADMIN PROTECTED ROUTE

   FILE:
   src/routes/AdminProtectedRoute.jsx

   RESPONSIBILITY
   ---------------------------------------------------------
   • Guard every route in the protected admin tree.
   • Redirect unauthenticated admins to /admin/login and
     preserve the intended destination.
   • Enforce optional role and permission requirements.
   • Render a loading fallback while auth state hydrates.
   • Render <Outlet /> on the success path — REQUIRED.

   CONTRACT WITH AdminContext
   ---------------------------------------------------------
   Destructures:
       const { admin, token, authStatus, loading,
               hasRole, hasPermission } = useAdmin();

   AUTH STATUS SEMANTICS
   ---------------------------------------------------------
     "idle"            → boot, not yet hydrated   → HOLD
     "pending"         → MFA/OTP in flight        → REDIRECT
     "authenticated"   → token + admin present    → RENDER
     "unauthenticated" → explicitly signed out    → REDIRECT

   CRITICAL — NAVIGATION CONTRACT
   ---------------------------------------------------------
   `loginPath` MUST be an APP ROUTE (`/admin/login`), never
   an HTTP endpoint (`/api/admin/login`). Mixing the two
   produces a URL like `/api/admin/login?next=...` which
   React Router happily "navigates" to but no route matches,
   so the user lands on a blank page.

   Rule of thumb:
     • `/api/admin/...`  → belongs to Axios / adminApiClient
     • `/admin/...`      → belongs to the router
========================================================= */

import React, { useEffect, useRef, useState } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";

import { useAdmin } from "../contexts/admin/AdminContext";

/* =========================================================
   CONSTANTS
========================================================= */

const DEFAULT_LOGIN_PATH = "/admin/login";
const MAX_RESOLVE_MS = 8000;

/* =========================================================
   GUARD: reject accidental API paths
========================================================= */

function sanitizeLoginPath(candidate) {
  if (typeof candidate !== "string") return DEFAULT_LOGIN_PATH;
  const p = candidate.trim();
  if (!p) return DEFAULT_LOGIN_PATH;
  if (!p.startsWith("/")) return DEFAULT_LOGIN_PATH;
  if (p.startsWith("/api/")) {
    if (typeof console !== "undefined") {
      // eslint-disable-next-line no-console
      console.warn(
        "[AdminProtectedRoute] loginPath looks like an API endpoint:",
        p,
        "— falling back to",
        DEFAULT_LOGIN_PATH
      );
    }
    return DEFAULT_LOGIN_PATH;
  }
  return p;
}

/* =========================================================
   FALLBACKS
========================================================= */

function DefaultLoading() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Checking admin session"
      className="flex min-h-screen items-center justify-center bg-seller-cream"
    >
      <div className="flex flex-col items-center gap-4">
        <div className="relative h-12 w-12" aria-hidden="true">
          <div className="absolute inset-0 rounded-full border-2 border-seller-border" />
          <div className="absolute inset-0 animate-spin rounded-full border-2 border-transparent border-t-seller-navy border-r-seller-gold motion-reduce:animate-none" />
          <div className="absolute inset-0 m-auto h-2 w-2 animate-pulse rounded-full bg-seller-gold motion-reduce:animate-none" />
        </div>

        <p className="text-sm font-semibold text-seller-muted">
          Checking admin session…
        </p>

        <span className="sr-only">Loading, please wait…</span>
      </div>
    </div>
  );
}

function DefaultForbidden() {
  return (
    <div
      role="alert"
      className="flex min-h-screen flex-col items-center justify-center gap-3 bg-seller-cream px-4 text-center"
    >
      <span
        aria-hidden="true"
        className="flex h-14 w-14 items-center justify-center rounded-2xl bg-seller-danger-50 text-seller-danger-600"
      >
        <i className="bi bi-shield-lock text-2xl" />
      </span>

      <h2 className="text-xl font-extrabold text-seller-navy">
        Access denied
      </h2>

      <p className="max-w-md text-sm text-seller-muted">
        Your admin account does not have permission to view this page.
        If you believe this is a mistake, contact a super admin.
      </p>
    </div>
  );
}

/* =========================================================
   URL HELPERS
========================================================= */

/**
 * Build the `next` redirect target from the current location.
 * Returns `null` when there is nothing safe to return to.
 */
function buildRedirectTarget(location) {
  const raw = `${location.pathname}${location.search}${location.hash}`;

  if (!raw || raw === "/" || raw === DEFAULT_LOGIN_PATH) return null;

  /* Reject absolute URLs and protocol-relative URLs. */
  if (/^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(raw)) return null;

  /* Only same-origin relative paths. */
  if (!raw.startsWith("/")) return null;

  /* Never send the user to another API path. */
  if (raw.startsWith("/api/")) return null;

  return raw;
}

/* =========================================================
   COMPONENT
========================================================= */

export default function AdminProtectedRoute({
  requiredRole = null,
  requiredPermission = null,
  loginPath = DEFAULT_LOGIN_PATH,
  loadingFallback = null,
  forbiddenFallback = null,
}) {
  const location = useLocation();

  const {
    admin,
    token,
    authStatus,
    loading,
    hasRole,
    hasPermission,
  } = useAdmin();

  const safeLoginPath = sanitizeLoginPath(loginPath);

  /* -------------------------------------------------------
     DEFENSIVE RESOLVE TIMEOUT
     -------------------------------------------------------
     If AdminContext takes too long to hydrate (network
     stall, hung /auth/me), stop showing the spinner and
     treat the request as unauthenticated. The user gets
     the login page instead of an infinite spinner.
  ------------------------------------------------------- */
  const [resolveTimedOut, setResolveTimedOut] = useState(false);
  const timeoutRef = useRef(null);

  useEffect(() => {
    /* "idle" is the ONLY status we hold on — it means
       hydration hasn't produced a decision yet. "pending"
       is an MFA-in-flight state, which for a protected
       route means "not authenticated yet" → redirect. */
    const stillResolving =
      Boolean(loading) || authStatus === "idle";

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
  }, [loading, authStatus]);

  const stillResolving =
    !resolveTimedOut &&
    (Boolean(loading) || authStatus === "idle");

  if (stillResolving) {
    return loadingFallback || <DefaultLoading />;
  }

  /* -------------------------------------------------------
     AUTHENTICATION CHECK
     -------------------------------------------------------
     Requires ALL:
       • authStatus === "authenticated"
       • a non-empty token
       • a non-empty admin record

     "pending" (MFA in-flight) is treated as unauthenticated
     for a protected route. The user must complete MFA to
     get here; the login page handles the MFA challenge.
  ------------------------------------------------------- */
  const isAuthenticated =
    authStatus === "authenticated" &&
    Boolean(token) &&
    Boolean(admin);

  if (!isAuthenticated) {
    const from = buildRedirectTarget(location);
    const search = from ? `?next=${encodeURIComponent(from)}` : "";

    return (
      <Navigate
        to={`${safeLoginPath}${search}`}
        replace
        state={from ? { from } : undefined}
      />
    );
  }

  /* -------------------------------------------------------
     ROLE CHECK
     -------------------------------------------------------
     `requiredRole` may be a string or an array. If an array
     is passed, ANY matching role grants access (union
     semantics), which matches "admin OR super_admin".
  ------------------------------------------------------- */
  if (requiredRole) {
    const roles = Array.isArray(requiredRole)
      ? requiredRole
      : [requiredRole];

    const ok = roles.some((r) => {
      if (typeof r !== "string" || !r.trim()) return false;
      return hasRole(r);
    });

    if (!ok) return forbiddenFallback || <DefaultForbidden />;
  }

  /* -------------------------------------------------------
     PERMISSION CHECK
     -------------------------------------------------------
     `requiredPermission` may be a string or an array. If an
     array is passed, ALL listed permissions are required
     (intersection semantics), which matches "has every
     capability this page needs".
  ------------------------------------------------------- */
  if (requiredPermission) {
    const perms = Array.isArray(requiredPermission)
      ? requiredPermission
      : [requiredPermission];

    const ok = perms.every((p) => {
      if (typeof p !== "string" || !p.trim()) return false;
      return hasPermission(p);
    });

    if (!ok) return forbiddenFallback || <DefaultForbidden />;
  }

  return <Outlet />;
}

AdminProtectedRoute.displayName = "AdminProtectedRoute";