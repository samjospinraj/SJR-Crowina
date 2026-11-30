"use strict";

/* =========================================================
   SJR CROWNIA
   SUPER ADMIN ROUTES
   FILE: src/routes/SuperAdminRoutes.jsx

   AUTH EXPIRY
   ---------------------------------------------------------
   Protected APIs notify the shared auth-invalidation bridge
   on 401. The registered store handler clears auth state,
   which makes `RequireSuperAdmin` redirect to login.
========================================================= */

import { Suspense, lazy, useEffect, useRef } from "react";
import {
  Routes,
  Route,
  Navigate,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";

import {
  selectIsSuperAdminReady,
  selectSuperAdminHydrated,
  logoutSuperAdmin,
} from "../redux/super_admin/slices/superAdminAuthSlice.js";

/* =========================================================
   LAZY PAGES
========================================================= */

/* Public Auth */
const SuperAdminLogin = lazy(() =>
  import("../dashboards/superAdmin/pages/SuperAdminLoginPage.jsx")
);

/* Layout Shell */
const SuperAdminLayout = lazy(() =>
  import("../dashboards/superAdmin/layouts/SuperAdminLayout.jsx")
);

/* Main Dashboard */
const SuperAdminDashboardPage = lazy(() =>
  import("../dashboards/superAdmin/SuperAdminDashboard.jsx")
);

/* Catalog — 🆕 NEW */
const SuperAdminCategoriesPage = lazy(() =>
  import("../dashboards/superAdmin/category/SuperAdminCategories.jsx")
);
const SuperAdminProductsPage = lazy(() =>
  import("../dashboards/superAdmin/pages/SuperAdminProductsPage.jsx")
);

/* Governance — Sellers */
const SuperAdminSellersPage = lazy(() =>
  import("../dashboards/superAdmin/seller/page/SuperAdminSellers.jsx")
);

const SuperAdminSellerDetailPage = lazy(() =>
  import("../dashboards/superAdmin/seller/SuperAdminSellerDetailPage.jsx")
);

const SuperAdminSellerNewPage = lazy(() =>
  import("../dashboards/superAdmin/seller/SuperAdminSellerNewPage.jsx")
);

/* Governance — Admins / Moderators / Super Admins */
const SuperAdminAnalyticsPage = lazy(() =>
  import("../dashboards/superAdmin/pages/SuperAdminAnalyticsPage.jsx")
);

const SuperAdminAdminsPage = lazy(() =>
  import("../dashboards/superAdmin/pages/SuperAdminAdminsPage.jsx")
);

const SuperAdminModeratorsPage = lazy(() =>
  import("../dashboards/superAdmin/pages/SuperAdminModeratorsPage.jsx")
);

const SuperAdminSuperAdminsPage = lazy(() =>
  import("../dashboards/superAdmin/pages/SuperAdminSuperAdminsPage.jsx")
);

/* Operations */
const SuperAdminAuditLogPage = lazy(() =>
  import("../dashboards/superAdmin/pages/SuperAdminAuditLogPage.jsx")
);

const SuperAdminRecoveryKeysPage = lazy(() =>
  import("../dashboards/superAdmin/pages/SuperAdminRecoveryKeysPage.jsx")
);

/* System */
const SuperAdminSecurityPage = lazy(() =>
  import("../dashboards/superAdmin/pages/Security.jsx")
);

const SuperAdminBackupPage = lazy(() =>
  import("../dashboards/superAdmin/pages/Backup.jsx")
);

const SuperAdminRolesPage = lazy(() =>
  import("../dashboards/superAdmin/pages/RoleManagement.jsx")
);

const SuperAdminPermissionsPage = lazy(() =>
  import("../dashboards/superAdmin/pages/PermissionManagement.jsx")
);

const SuperAdminSystemHealthPage = lazy(() =>
  import("../dashboards/superAdmin/pages/SystemHealth.jsx")
);

const SuperAdminSetupPage = lazy(() =>
  import("../dashboards/superAdmin/pages/SuperAdminSetupPage.jsx")
);

const SuperAdminSettingsPage = lazy(() =>
  import("../dashboards/superAdmin/pages/SuperAdminSettingsPage.jsx")
);

const SuperAdminProfilePage = lazy(() =>
  import("../dashboards/superAdmin/pages/SuperAdminProfilePage.jsx")
);

const SuperAdminNotFoundPage = lazy(() =>
  import("../dashboards/superAdmin/pages/SuperAdminNotFoundPage.jsx")
);

/* =========================================================
   SHARED LOADING FALLBACK
========================================================= */

function SuperAdminLoadingFallback({
  label = "Loading super-admin console...",
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label}
      className="flex min-h-screen min-h-dvh w-full items-center justify-center bg-seller-cream"
    >
      <div className="flex flex-col items-center gap-4 text-seller-navy">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-seller-gold border-t-transparent" />
        <p className="text-sm font-medium">{label}</p>
      </div>
    </div>
  );
}

/* =========================================================
   AUTH GUARDS
========================================================= */

function RequireSuperAdmin({ children }) {
  const hydrated = useSelector(selectSuperAdminHydrated);
  const isReady = useSelector(selectIsSuperAdminReady);
  const location = useLocation();
  const dispatch = useDispatch();

  // 🔴 Fallback: Check if the auth slice contains the token expired error
  // (Adjust this path if your slice stores errors differently)
  const authError = useSelector(
    (state) => state.superAdminAuth?.error || state.superAdminAuth?.authError
  );

  useEffect(() => {
    // If the Redux state caught the error, force the logout action
    if (authError === "SUPER_ADMIN_TOKEN_EXPIRED") {
      dispatch(logoutSuperAdmin());
    }
  }, [authError, dispatch]);

  if (!hydrated) {
    return <SuperAdminLoadingFallback label="Restoring session..." />;
  }

  // Redirect if not ready OR if the token expired error is present
  if (!isReady || authError === "SUPER_ADMIN_TOKEN_EXPIRED") {
    return (
      <Navigate to="/super-admin/login" state={{ from: location }} replace />
    );
  }

  return children;
}

function RedirectIfSuperAdmin({ children }) {
  const hydrated = useSelector(selectSuperAdminHydrated);
  const isReady = useSelector(selectIsSuperAdminReady);

  if (!hydrated) {
    return <SuperAdminLoadingFallback label="Restoring session..." />;
  }

  if (isReady) {
    return <Navigate to="/super-admin/dashboard" replace />;
  }

  return children;
}

/* =========================================================
   LOGOUT HANDLER
========================================================= */

function SuperAdminLogoutRoute() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const startedRef = useRef(false);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;

    let cancelled = false;

    const run = async () => {
      try {
        await dispatch(logoutSuperAdmin()).unwrap();
      } catch {
        /* swallow — the rejected reducer already cleared local state */
      }

      try {
        dispatch({ type: "superAdminCategory/resetState" });
      } catch {
        /* ignore */
      }

      if (cancelled) return;
      navigate("/super-admin/login", { replace: true });
    };

    run();

    return () => {
      cancelled = true;
    };
  }, [dispatch, navigate]);

  return <SuperAdminLoadingFallback label="Signing out..." />;
}

/* =========================================================
   PUBLIC FALLBACK
========================================================= */

function PublicFallback() {
  return <Navigate to="/super-admin/dashboard" replace />;
}

/* =========================================================
   ROUTES
========================================================= */

export default function SuperAdminRoutes() {
  const dispatch = useDispatch();

  /* Compatibility listener for callers that still dispatch this event.
     API modules normally invalidate through the shared auth bridge. */
  useEffect(() => {
    const handleTokenExpired = async () => {
      try {
        await dispatch(logoutSuperAdmin()).unwrap();
      } catch {
        // Swallow error
      }
      
      dispatch({ type: "superAdminCategory/resetState" });
    };

    window.addEventListener("SUPER_ADMIN_TOKEN_EXPIRED", handleTokenExpired);

    return () => {
      window.removeEventListener("SUPER_ADMIN_TOKEN_EXPIRED", handleTokenExpired);
    };
  }, [dispatch]);

  return (
    <Suspense fallback={<SuperAdminLoadingFallback />}>
      <Routes>
        {/* ---- Public: login ---- */}
        <Route
          path="login"
          element={
            <RedirectIfSuperAdmin>
              <SuperAdminLogin />
            </RedirectIfSuperAdmin>
          }
        />

        {/* ---- Authenticated: logout ---- */}
        <Route
          path="logout"
          element={
            <RequireSuperAdmin>
              <SuperAdminLogoutRoute />
            </RequireSuperAdmin>
          }
        />

        {/* ---- Authenticated: layout wrapper ---- */}
        <Route
          element={
            <RequireSuperAdmin>
              <SuperAdminLayout />
            </RequireSuperAdmin>
          }
        >
          {/* Index → dashboard */}
          <Route index element={<Navigate to="dashboard" replace />} />

          {/* Overview */}
          <Route path="dashboard" element={<SuperAdminDashboardPage />} />
          <Route path="analytics" element={<SuperAdminAnalyticsPage />} />

          {/* Catalog */}
          <Route path="categories" element={<SuperAdminCategoriesPage />} />
          <Route path="products" element={<SuperAdminProductsPage />} />

          {/* Governance — Sellers */}
          <Route path="sellers" element={<SuperAdminSellersPage />} />
          <Route path="sellers/new" element={<SuperAdminSellerNewPage />} />
          <Route path="sellers/:id" element={<SuperAdminSellerDetailPage />} />
          <Route path="sellers/:id/*" element={<SuperAdminSellerDetailPage />} />

          {/* Governance — Admins / Moderators / Super Admins */}
          <Route path="admins" element={<SuperAdminAdminsPage />} />
          <Route path="moderators" element={<SuperAdminModeratorsPage />} />
          <Route path="super-admins" element={<SuperAdminSuperAdminsPage />} />

          {/* Operations */}
          <Route path="audit-log" element={<SuperAdminAuditLogPage />} />
          <Route path="recovery-keys" element={<SuperAdminRecoveryKeysPage />} />

          {/* System */}
          <Route path="security" element={<SuperAdminSecurityPage />} />
          <Route path="backup" element={<SuperAdminBackupPage />} />
          <Route path="roles" element={<SuperAdminRolesPage />} />
          <Route path="permissions" element={<SuperAdminPermissionsPage />} />
          <Route path="system-health" element={<SuperAdminSystemHealthPage />} />
          <Route path="setup" element={<SuperAdminSetupPage />} />
          <Route path="settings" element={<SuperAdminSettingsPage />} />
          <Route path="profile" element={<SuperAdminProfilePage />} />

          {/* Authenticated 404 — inside the layout chrome */}
          <Route path="*" element={<SuperAdminNotFoundPage />} />
        </Route>

        {/* ---- Global fallback (outside the layout) ---- */}
        <Route path="*" element={<PublicFallback />} />
      </Routes>
    </Suspense>
  );
}