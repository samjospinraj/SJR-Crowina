"use strict";

/* =========================================================
   SJR CROWNIA
   ADMIN ROUTES

   FILE:
   src/routes/AdminRoutes.jsx

   MOUNTED AT:
   /admin/*

   PROVIDER OWNERSHIP — CRITICAL
   ---------------------------------------------------------
   `AdminProvider` is mounted ONCE, by `AdminProviderGate`
   (see `src/contexts/admin/AdminProviderGate.jsx`), which
   App.jsx wraps around <AdminRoutes />.

       App.jsx
         └─ <AdminProviderGate>        ← owns AdminProvider
              └─ <AdminRoutes />       ← pure routing table

   DO NOT mount <AdminProvider> here.
========================================================= */

import React, {
  lazy,
  Suspense,
  Component,
} from "react";

import {
  Routes,
  Route,
  Navigate,
  Link,
} from "react-router-dom";

/* =========================================================
   ROUTE PROTECTION
========================================================= */

import AdminProtectedRoute from "./AdminProtectedRoute";
import AdminPublicOnlyRoute from "./AdminPublicOnlyRoute";
import AdminRoleRoute from "./AdminRoleRoute";

/* =========================================================
   ADMIN LAYOUT (eager — wraps everything)
========================================================= */

import AdminLayout from "../dashboards/admin/AdminLayout";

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
   LAZY WITH FALLBACK
   ---------------------------------------------------------
   Wraps a dynamic import so a MISSING chunk doesn't blow
   up the whole route.
========================================================= */

function lazyWithFallback(loader, label) {
  return lazy(() =>
    loader().catch((err) => {
      if (IS_DEV) {
        try {
          // Safely log the error in case it's a weird object
          const msg = err?.message || (typeof err === "string" ? err : "Unknown load error");
          // eslint-disable-next-line no-console
          console.warn(`[AdminRoutes] Failed to load chunk "${label}":`, msg);
        } catch (e) {
          // ignore logging errors
        }
      }
      return {
        default: () => (
          <div className="flex min-h-[50vh] items-center justify-center px-4 py-10">
            <div className="w-full max-w-md rounded-2xl border border-seller-border bg-white p-8 text-center shadow-seller">
              <span
                aria-hidden="true"
                className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-seller-gold/10 text-seller-gold-deep"
              >
                <i className="bi bi-tools text-lg" />
              </span>
              <h2 className="text-lg font-extrabold text-seller-navy">
                {label} isn&apos;t available yet
              </h2>
              <p className="mt-1 text-xs text-seller-muted">
                This admin page hasn&apos;t been built yet or failed to load. Check back soon.
              </p>
            </div>
          </div>
        ),
      };
    })
  );
}

/* =========================================================
   AUTH PAGES
========================================================= */

const AdminLogin = lazyWithFallback(
  () => import("../dashboards/admin/auth/pages/AdminLogin"),
  "Login"
);

/* =========================================================
   ADMIN PAGES (lazy)
========================================================= */

const AdminDashboard = lazyWithFallback(
  () => import("../dashboards/admin/AdminDashboard"),
  "Dashboard"
);

const AdminSellers = lazyWithFallback(
  () => import("../dashboards/admin/seller/page/AdminSellers"),
  "Sellers"
);

const AdminCategories = lazyWithFallback(
  () => import("../dashboards/admin/category/AdminCategories"),
  "Categories"
);

const AdminProducts = lazyWithFallback(
  () => import("../dashboards/admin/pages/AdminProducts"),
  "Products"
);

function AdminComingSoon({ title }) {
  return (
    <section
      aria-labelledby="admin-coming-soon-title"
      className="mx-auto flex min-h-[50vh] w-full max-w-3xl items-center justify-center px-4 py-10"
    >
      <div className="w-full rounded-2xl border border-seller-border bg-white p-6 text-center shadow-seller sm:p-8">
        <span
          aria-hidden="true"
          className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-seller-gold/10 text-seller-gold-deep"
        >
          <i className="bi bi-tools text-lg" />
        </span>
        <h1
          id="admin-coming-soon-title"
          className="text-xl font-extrabold text-seller-navy"
        >
          {title}
        </h1>
        <p className="mt-2 text-sm text-seller-muted">
          This admin page is not available yet. You can return to the dashboard
          or choose another section from the sidebar.
        </p>
        <Link
          to="/admin/dashboard"
          className="mt-5 inline-flex items-center gap-2 rounded-xl bg-seller-navy px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-seller-navy-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2"
        >
          <i className="bi bi-grid-1x2" aria-hidden="true" />
          Go to dashboard
        </Link>
      </div>
    </section>
  );
}

/* =========================================================
   ROUTE CHUNK FALLBACK
========================================================= */

function RouteChunkFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading page"
      className="flex min-h-[60vh] w-full items-center justify-center px-4 py-10"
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
   ROUTE ERROR BOUNDARY
   ---------------------------------------------------------
   Catches render errors so a broken page doesn't crash the
   entire admin shell. Guarded against weird error objects.
========================================================= */

class RouteErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null, resetKey: 0 };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    try {
      // eslint-disable-next-line no-console
      console.error("[AdminRoutes/RouteErrorBoundary]", error, info);
    } catch (e) {
      // Safely ignore if the error object cannot be stringified by console
    }
  }

  handleReset = () => {
    this.setState((s) => ({ error: null, resetKey: s.resetKey + 1 }));
  };

  render() {
    if (this.state.error) {
      let errorMessage = "Unknown error";
      try {
        errorMessage =
          this.state.error?.stack ||
          this.state.error?.message ||
          String(this.state.error);
      } catch (e) {
        errorMessage = "An error occurred, but the error details could not be read.";
      }

      return (
        <div className="flex min-h-[60vh] items-center justify-center px-4 py-10">
          <div className="w-full max-w-md rounded-2xl border border-seller-danger-200 bg-white p-6 shadow-seller">
            <div className="mb-4 flex items-start gap-3">
              <span
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-seller-danger-100 text-seller-danger-600"
                aria-hidden="true"
              >
                <i className="bi bi-exclamation-triangle text-sm" />
              </span>

              <div className="min-w-0">
                <h2 className="text-base font-extrabold text-seller-navy">
                  This admin page couldn&apos;t load
                </h2>
                <p className="mt-1 text-sm text-seller-muted">
                  The rest of the admin panel is still working.
                  Try again, or navigate elsewhere.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={this.handleReset}
              className="
                inline-flex items-center gap-1.5 rounded-xl
                bg-seller-navy px-3.5 py-2
                text-sm font-bold text-white
                shadow-seller-button
                transition-all duration-200
                hover:-translate-y-px hover:bg-seller-navy-hover
                active:translate-y-0
                focus:outline-none focus-visible:ring-4 focus-visible:ring-seller-gold/25 focus-visible:ring-offset-2
                motion-reduce:transition-none motion-reduce:hover:translate-y-0
              "
            >
              <i className="bi bi-arrow-clockwise" aria-hidden="true" />
              Try again
            </button>

            {IS_DEV && (
              <pre className="mt-4 max-h-48 overflow-auto rounded-lg border border-seller-border bg-seller-surface-muted p-3 text-xs text-seller-text-secondary">
                {errorMessage}
              </pre>
            )}
          </div>
        </div>
      );
    }

    return (
      <React.Fragment key={this.state.resetKey}>
        {this.props.children}
      </React.Fragment>
    );
  }
}

/* =========================================================
   PAGE WRAPPER
========================================================= */

function Page({ children }) {
  return (
    <RouteErrorBoundary>
      <Suspense fallback={<RouteChunkFallback />}>
        {children}
      </Suspense>
    </RouteErrorBoundary>
  );
}

/* =========================================================
   IN-SHELL 404
========================================================= */

function AdminNotFoundInShell() {
  return (
    <div
      role="status"
      className="flex min-h-[50vh] items-center justify-center px-4 py-10"
    >
      <div className="w-full max-w-md rounded-2xl border border-seller-border bg-white p-8 text-center shadow-seller">
        <span
          className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-seller-gold/10 text-seller-gold-deep"
          aria-hidden="true"
        >
          <i className="bi bi-search text-lg" />
        </span>

        <h2 className="text-lg font-extrabold text-seller-navy">
          Admin page not found
        </h2>
        <p className="mt-1 text-sm text-seller-muted">
          We couldn&apos;t find that page in the admin panel.
        </p>

        <Link
          to="/admin/dashboard"
          className="
            mt-5 inline-flex items-center gap-1.5 rounded-xl
            bg-seller-navy px-4 py-2
            text-sm font-bold text-white
            shadow-seller-button
            transition-all duration-200
            hover:-translate-y-px hover:bg-seller-navy-hover
            focus:outline-none focus-visible:ring-4 focus-visible:ring-seller-gold/25 focus-visible:ring-offset-2
            motion-reduce:transition-none motion-reduce:hover:translate-y-0
          "
        >
          <i className="bi bi-arrow-left" aria-hidden="true" />
          Back to dashboard
        </Link>
      </div>
    </div>
  );
}

/* =========================================================
   LOCKDOWN — LOCKED SCREEN
   ---------------------------------------------------------
   Shown for EVERY /admin/* path except /admin/login.

   IMPORTANT: this must NOT be a <Navigate to="/admin/login" />.
   That previous approach caused the "Maximum update depth
   exceeded" loop because AdminLogin auto-redirects an
   authenticated user to /admin/dashboard, which bounced back
   here, which bounced back to login, forever.

   By rendering a static locked screen instead of redirecting,
   we completely eliminate the loop while still making the
   real admin pages unreachable by URL.
========================================================= */

function AdminLockedScreen() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-seller-border bg-white p-8 text-center shadow-seller">
        <span
          aria-hidden="true"
          className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-seller-gold/10 text-seller-gold-deep"
        >
          <i className="bi bi-lock-fill text-lg" />
        </span>

        <h2 className="text-lg font-extrabold text-seller-navy">
          Admin panel is locked
        </h2>
        <p className="mt-1 text-sm text-seller-muted">
          Only the login page is available right now. All other admin
          pages are temporarily disabled.
        </p>
        <p className="mt-2 text-xs text-seller-muted">
          Login is available at{" "}
          <code className="rounded bg-seller-surface-muted px-1.5 py-0.5 text-[11px] font-mono text-seller-text-secondary">
            /admin/login
          </code>
          .
        </p>

        <Link
          to="/admin/login"
          className="
            mt-5 inline-flex items-center gap-2 rounded-xl
            bg-seller-navy px-4 py-2
            text-sm font-bold text-white
            shadow-seller-button
            transition-all duration-200
            hover:-translate-y-px hover:bg-seller-navy-hover
            focus:outline-none focus-visible:ring-4 focus-visible:ring-seller-gold/25 focus-visible:ring-offset-2
            motion-reduce:transition-none motion-reduce:hover:translate-y-0
          "
        >
          <i className="bi bi-box-arrow-in-right" aria-hidden="true" />
          Go to login
        </Link>
      </div>
    </div>
  );
}

/* =========================================================
   ADMIN ROUTES (INNER)
========================================================= */

/**
 * LOCKDOWN FLAG
 * ---------------------------------------------------------
 * When `true`, the ENTIRE admin route tree is collapsed to
 * a single accessible route:
 *
 *   • `/admin/login`  → the login page (fully functional)
 *   • everything else → <AdminLockedScreen /> (no redirect)
 *
 * This blocks:
 *   - /admin
 *   - /admin/dashboard
 *   - /admin/sellers, /admin/categories, /admin/orders, …
 *   - any manually typed /admin/<anything>
 *
 * WHY NO REDIRECT:
 * AdminLogin auto-redirects authenticated users to
 * /admin/dashboard. If the catch-all redirected back to
 * /admin/login, the two redirects would ping-pong forever
 * ("Maximum update depth exceeded"). Rendering a static
 * locked screen breaks the cycle permanently.
 *
 * The original (full) route tree is preserved below the
 * early return, so flipping this flag back to `false`
 * restores the admin panel exactly as it was — nothing
 * was deleted.
 */
const ADMIN_ROUTES_LOCKDOWN = false;

function AdminLockdownRoutes() {
  return (
    <Routes>
      {/* The only accessible admin route while locked down. */}
      <Route
        path="login"
        element={
          <Page>
            <AdminLogin />
          </Page>
        }
      />

      {/* Every other /admin/* URL → static locked screen (NO redirect) */}
      <Route path="*" element={<AdminLockedScreen />} />
    </Routes>
  );
}

function AdminRoutesInner() {
  if (ADMIN_ROUTES_LOCKDOWN) {
    if (IS_DEV) {
      try {
        // eslint-disable-next-line no-console
        console.info(
          "[AdminRoutes] LOCKDOWN ACTIVE — only /admin/login is " +
            "reachable. All other /admin/* URLs render a locked " +
            "screen. Set ADMIN_ROUTES_LOCKDOWN = false in " +
            "src/routes/AdminRoutes.jsx to re-enable the panel."
        );
      } catch (e) {
        // ignore
      }
    }
    return <AdminLockdownRoutes />;
  }

  /* ---------------- ORIGINAL FULL ROUTES ---------------- */

  return (
    <Routes>

      {/* PUBLIC — ADMIN AUTHENTICATION */}
      <Route element={<AdminPublicOnlyRoute />}>
        <Route
          path="login"
          element={
            <Page>
              <AdminLogin />
            </Page>
          }
        />
      </Route>

      {/* PROTECTED — ADMIN APPLICATION */}
      <Route element={<AdminProtectedRoute />}>
        <Route element={<AdminRoleRoute roles={["admin", "super_admin"]} />}>
          {/* LAYOUT */}
          <Route
            element={
              <RouteErrorBoundary>
                <AdminLayout />
              </RouteErrorBoundary>
            }
          >
            {/* /admin → /admin/dashboard */}
            <Route
              index
              element={<Navigate to="dashboard" replace />}
            />

            {/* DASHBOARD */}
            <Route
              path="dashboard"
              element={
                <Page>
                  <AdminDashboard />
                </Page>
              }
            />

            {/* ADMIN + SUPER-ADMIN SECTIONS */}
            <Route
              element={<AdminRoleRoute permissions="sellers.view" />}
            >
              <Route
                path="sellers"
                element={
                  <Page>
                    <AdminSellers />
                  </Page>
                }
              />
            </Route>

            <Route
              element={<AdminRoleRoute permissions="products.view" />}
            >
              <Route
                path="products"
                element={
                  <Page>
                    <AdminProducts />
                  </Page>
                }
              />
            </Route>

            <Route
              element={<AdminRoleRoute permissions="categories.view" />}
            >
              <Route
                path="categories"
                element={
                  <Page>
                    <AdminCategories />
                  </Page>
                }
              />
            </Route>

            <Route
              element={<AdminRoleRoute permissions="orders.view" />}
            >
              <Route
                path="orders"
                element={<AdminComingSoon title="Orders" />}
              />
              <Route
                path="orders/:orderId"
                element={<AdminComingSoon title="Order details" />}
              />
            </Route>

            <Route
              element={<AdminRoleRoute permissions="payments.view" />}
            >
              <Route
                path="payments"
                element={<AdminComingSoon title="Payments" />}
              />
            </Route>

            <Route
              element={<AdminRoleRoute permissions="analytics.view" />}
            >
              <Route
                path="analytics"
                element={<AdminComingSoon title="Analytics" />}
              />
            </Route>

            <Route path="chat" element={<AdminComingSoon title="Messages" />} />
            <Route
              path="messages"
              element={<AdminComingSoon title="Messages" />}
            />
            <Route
              path="notifications"
              element={<AdminComingSoon title="Notifications" />}
            />
            <Route
              path="support"
              element={<AdminComingSoon title="Support" />}
            />
            <Route path="staff" element={<AdminComingSoon title="Staff" />} />
            <Route
              path="customers"
              element={<AdminComingSoon title="Customers" />}
            />
            <Route
              path="reviews"
              element={<AdminComingSoon title="Reviews" />}
            />

            {/* SUPER-ADMIN ONLY */}
            <Route element={<AdminRoleRoute roles={["super_admin"]} />}>
              <Route
                path="audit-logs"
                element={<AdminComingSoon title="Audit logs" />}
              />
              <Route
                path="activity"
                element={<AdminComingSoon title="Audit logs" />}
              />
              <Route
                path="settings"
                element={<AdminComingSoon title="Settings" />}
              />
              <Route
                path="roles"
                element={<AdminComingSoon title="Roles and permissions" />}
              />
            </Route>

            {/* IN-SHELL 404 */}
            <Route path="*" element={<AdminNotFoundInShell />} />
          </Route>
        </Route>
      </Route>

      {/* TOP-LEVEL 404 */}
      <Route path="*" element={<AdminNotFoundInShell />} />
    </Routes>
  );
}

/* =========================================================
   ADMIN ROUTES (DEFAULT EXPORT)
========================================================= */

function AdminRoutes() {
  return <AdminRoutesInner />;
}

/* =========================================================
   DEV-ONLY ROUTE VALIDATION
========================================================= */

if (IS_DEV) {
  const checks = [
    { name: "AdminProtectedRoute", value: AdminProtectedRoute },
    { name: "AdminPublicOnlyRoute", value: AdminPublicOnlyRoute },
    { name: "AdminRoleRoute", value: AdminRoleRoute },
    { name: "AdminLayout", value: AdminLayout },
  ];

  for (const { name, value } of checks) {
    const isComponent =
      typeof value === "function" ||
      (value && typeof value === "object" && value.$$typeof);

    if (!isComponent) {
      try {
        // eslint-disable-next-line no-console
        console.warn(
          `[AdminRoutes] ${name} is not a valid React component. ` +
            `Check the corresponding import path.`
        );
      } catch (e) {
        // ignore
      }
    }
  }
}

/* =========================================================
   DEFAULT EXPORT
========================================================= */

export default AdminRoutes;