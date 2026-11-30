"use strict";

/* =========================================================
   SJR CROWNIA
   MODERATOR ROUTES

   FILE:
   src/routes/ModeratorRoutes.jsx

   AUTH FLOW
   ---------------------------------------------------------
   • Not authenticated + hydrated  → /moderator/login?next=...
   • Authenticated + hydrated      → render the shell
   • Hydrating                     → splash (no flash)
   • Logout                        → slice clears → this gate
                                     bounces back to /login
   ========================================================= */

import { Suspense, lazy } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useSelector } from "react-redux";

import ModeratorLayout from "../dashboards/moderator/ModeratorLayout";
import {
  selectIsModeratorAuthenticated,
  selectModeratorAuthStatus,
  selectModeratorHydrated,
} from "../redux/moderator/slices/moderatorAuthSlice";

/* =========================================================
   LAZY PAGES
========================================================= */

const ModeratorLoginPage = lazy(() =>
  import("../dashboards/moderator/pages/ModeratorLoginPage")
);
const ModeratorDashboardPage = lazy(() =>
  import("../dashboards/moderator/ModeratorDashboard")
);
const ModeratorSellersPage = lazy(() =>
  import("../dashboards/moderator/seller/ModeratorSellersPage")
);

/* NEW: seller detail page (route: /moderator/sellers/:id) */
const ModeratorSellerDetailPage = lazy(() =>
  import("../dashboards/moderator/seller/ModeratorSellerDetailPage")
);

const ModeratorProductsPage = lazy(() =>
  import("../dashboards/moderator/pages/ModeratorProductsPage.jsx")
);
const ModeratorCategoriesPage = lazy(() =>
  import("../dashboards/moderator/pages/ModeratorCategoriesPage")
);
const ModeratorOrdersPage = lazy(() =>
  import("../dashboards/moderator/pages/ModeratorOrdersPage")
);
const ModeratorReviewsPage = lazy(() =>
  import("../dashboards/moderator/pages/ModeratorReviewsPage")
);
const ModeratorAuditPage = lazy(() =>
  import("../dashboards/moderator/pages/ModeratorAuditPage")
);
const ModeratorProfilePage = lazy(() =>
  import("../dashboards/moderator/pages/ModeratorProfilePage")
);

/* =========================================================
   FALLBACK SPLASH
========================================================= */

function ModeratorRouteFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-screen items-center justify-center bg-seller-cream"
    >
      <div className="flex flex-col items-center gap-3 animate-seller-fade-in">
        <span
          aria-hidden="true"
          className="
            flex h-12 w-12 items-center justify-center rounded-2xl
            bg-gradient-to-br from-seller-navy to-seller-navy-light
            text-seller-gold font-extrabold
            ring-1 ring-seller-gold/40 shadow-seller-royal
            animate-seller-logo
          "
        >
          SJR
        </span>
        <p className="text-xs font-semibold text-seller-navy">
          Loading moderator console…
        </p>
      </div>
    </div>
  );
}

/* =========================================================
   AUTH GATE
   ---------------------------------------------------------
   This is the single source of truth for "can I see the
   moderator app?". It does NOT rely on ModeratorLayout —
   it wraps it. That means even if the layout forgets to
   redirect, this gate will.
========================================================= */

function RequireModeratorAuth({ children }) {
  const location = useLocation();
  const isAuthenticated = useSelector(selectIsModeratorAuthenticated);
  const authStatus = useSelector(selectModeratorAuthStatus);
  const hydrated = useSelector(selectModeratorHydrated);

  // 1) Still hydrating — show splash, never flash the login page.
  if (!hydrated) {
    return <ModeratorRouteFallback />;
  }

  // 2) Hydrated but not authenticated — bounce to login with next=.
  const authenticated =
    isAuthenticated && authStatus === "authenticated";
  if (!authenticated) {
    const next = `${location.pathname}${location.search}`;
    const loginUrl = `/moderator/login?next=${encodeURIComponent(next)}`;
    return <Navigate to={loginUrl} replace />;
  }

  // 3) OK to render.
  return children;
}

/* =========================================================
   LOGIN GATE
   ---------------------------------------------------------
   If an authenticated user hits /moderator/login, send
   them straight to the dashboard (or ?next= if present).
========================================================= */

function RedirectIfAuthenticated({ children }) {
  const isAuthenticated = useSelector(selectIsModeratorAuthenticated);
  const authStatus = useSelector(selectModeratorAuthStatus);
  const hydrated = useSelector(selectModeratorHydrated);
  const location = useLocation();

  // Wait for hydration before deciding — otherwise a hard
  // refresh on /login would always show the form even when
  // the user has a valid session.
  if (!hydrated) {
    return <ModeratorRouteFallback />;
  }

  const authenticated =
    isAuthenticated && authStatus === "authenticated";

  if (authenticated) {
    const params = new URLSearchParams(location.search);
    const rawNext = params.get("next");
    const next =
      rawNext && rawNext.startsWith("/") && !rawNext.startsWith("//")
        ? rawNext
        : "/moderator/dashboard";
    return <Navigate to={next} replace />;
  }

  return children;
}

/* =========================================================
   ROUTES
========================================================= */

export default function ModeratorRoutes() {
  return (
    <Suspense fallback={<ModeratorRouteFallback />}>
      <Routes>
        {/* ---------- PUBLIC: LOGIN ---------- */}
        <Route
          path="login"
          element={
            <RedirectIfAuthenticated>
              <ModeratorLoginPage />
            </RedirectIfAuthenticated>
          }
        />

        {/* ---------- PROTECTED SHELL ---------- */}
        <Route
          element={
            <RequireModeratorAuth>
              <ModeratorLayout />
            </RequireModeratorAuth>
          }
        >
          <Route index element={<Navigate to="dashboard" replace />} />

          <Route path="dashboard" element={<ModeratorDashboardPage />} />

          {/* Sellers list */}
          <Route path="sellers" element={<ModeratorSellersPage />} />

          {/* NEW: seller detail — must be declared after the
              list route. React Router v6 matches by specificity,
              so `sellers/:id` wins over `sellers` for URLs that
              have a segment after the slash. */}
          <Route path="sellers/:id" element={<ModeratorSellerDetailPage />} />

          <Route path="products" element={<ModeratorProductsPage />} />
          <Route path="categories" element={<ModeratorCategoriesPage />} />
          <Route path="orders" element={<ModeratorOrdersPage />} />
          <Route path="reviews" element={<ModeratorReviewsPage />} />
          <Route path="audit" element={<ModeratorAuditPage />} />
          <Route path="profile" element={<ModeratorProfilePage />} />

          <Route path="*" element={<ModeratorNotFound />} />
        </Route>

        {/* ---------- ROOT REDIRECT ---------- */}
        <Route
          path="*"
          element={<Navigate to="/moderator/dashboard" replace />}
        />
      </Routes>
    </Suspense>
  );
}

/* =========================================================
   INLINE 404
========================================================= */

function ModeratorNotFound() {
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col items-center gap-3 py-16 text-center">
      <span
        aria-hidden="true"
        className="
          flex h-14 w-14 items-center justify-center rounded-2xl
          bg-seller-navy-soft text-seller-navy text-lg font-extrabold
        "
      >
        404
      </span>
      <h2 className="text-lg font-bold text-seller-navy">Page not found</h2>
      <p className="text-xs text-seller-text-light">
        The moderator page you requested doesn't exist.
      </p>
      <a
        href="/moderator/dashboard"
        className="
          mt-2 inline-flex items-center gap-1.5 rounded-lg
          bg-seller-navy px-3 py-2 text-xs font-semibold text-white
          hover:bg-seller-navy-light transition-colors
        "
      >
        Go to dashboard
      </a>
    </div>
  );
}