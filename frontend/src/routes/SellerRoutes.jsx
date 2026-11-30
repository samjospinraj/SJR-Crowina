"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER ROUTES

   FILE:
   src/routes/seller/SellerRoutes.jsx

   MOUNTED AT:
   /seller/*

   BASE:
   /seller
========================================================= */

import React, {
  lazy,
  Suspense,
  Component,
  useCallback,
} from "react";

import {
  Routes,
  Route,
  Navigate,
  useParams,
} from "react-router-dom";

/* =========================================================
   ROUTE PROTECTION
========================================================= */

import SellerProtectedRoute from "./SellerProtectedRoute";

/* =========================================================
   NOTIFICATIONS (for bulk uploader callbacks)
========================================================= */

import { useNotifications } from "../contexts/NotificationContext";

/* =========================================================
   AUTH PAGES (eager — on the critical path)
========================================================= */

import SellerLogin from "../dashboards/seller/auth/pages/SellerLogin";
import SellerLoginOtp from "../dashboards/seller/auth/pages/SellerLoginOtp";
import SellerRegister from "../dashboards/seller/auth/pages/SellerRegister";
import SellerRegisterOtp from "../dashboards/seller/auth/pages/SellerRegisterOtp.jsx";
import SellerResetPassword from "../dashboards/seller/auth/pages/SellerResetPassword"; // ✅ Added import

/* =========================================================
   LAYOUT (eager — wraps everything)
========================================================= */

import SellerLayout from "../dashboards/seller/SellerLayout";

/* =========================================================
   LAZY PAGES
========================================================= */

const SellerDashboard = lazy(
  () => import("../dashboards/seller/SellerDashboard")
);

const SellerOverview = lazy(
  () => import("../dashboards/seller/overview/SellerOverview")
);

const SellerChat = lazy(
  () => import("../dashboards/seller/chat/SellerChat")
);

const SellerNotifications = lazy(
  () => import("../dashboards/seller/notifications/SellerNotifications")
);

const SellerOffers = lazy(
  () => import("../dashboards/seller/SellerOffers")
);

const SellerProfile = lazy(
  () => import("../dashboards/seller/profile/SellerProfile")
);

/* -------- PRODUCTS -------------------------------------- */

const SellerProducts = lazy(
  () => import("../dashboards/seller/products/SellerProducts")
);

const SellerProductDrafts = lazy(
  () => import("../dashboards/seller/products/SellerProductDrafts")
);

const SellerProductDetails = lazy(
  () => import("../dashboards/seller/products/SellerProductDetails")
);

const SellerInventory = lazy(
  () => import("../dashboards/seller/products/SellerInventory")
);

const AddProduct = lazy(
  () => import("../dashboards/seller/products/pages/AddProducts.jsx")
);

const BulkProductUploader = lazy(
  () => import("../dashboards/seller/products/pages/BulkProductUploader.jsx")
);

/* EditProduct intentionally reuses the AddProducts form.
   The form must read `:id` from useParams() and switch
   between create and update mode. */
const EditProduct = lazy(
  () => import("../dashboards/seller/products/pages/AddProducts.jsx")
);

/* -------- CATEGORIES ------------------------------------ */

const SellerCategories = lazy(
  () => import("../dashboards/seller/category/pages/SellerCategories")
);

const SellerCategoryDetails = lazy(
  () => import("../dashboards/seller/category/pages/SellerCategoryDetails")
);

const CategoryManagement = lazy(
  () => import("../dashboards/seller/category/pages/CategoryManagement")
);

const CategoryForm = lazy(
  () => import("../dashboards/seller/category/pages/CategoryForm")
);

const SubcategoryForm = lazy(
  () => import("../dashboards/seller/category/pages/SubcategoryForm")
);

const SubSubcategoryForm = lazy(
  () => import("../dashboards/seller/category/pages/SubSubcategoryForm")
);

/* -------- 404 (eager — must not depend on a chunk fetch) - */

import NotFound from "../pages/errors/NotFound";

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
   ROUTE CHUNK FALLBACK
   ---------------------------------------------------------
   Shown while a lazy page chunk is loading. Polished and
   animated to match the rest of the app.
========================================================= */

function RouteChunkFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading page"
      className="
        flex min-h-[60vh] w-full items-center justify-center
        px-4 py-10
        animate-[seller-fade-in_0.25s_ease-out_both]
        motion-reduce:animate-none
      "
    >
      <div className="flex flex-col items-center gap-4">
        {/* Dual-ring spinner */}
        <div className="relative h-12 w-12" aria-hidden="true">
          <div
            className="
              absolute inset-0 rounded-full
              border-2 border-seller-border
            "
          />
          <div
            className="
              absolute inset-0 rounded-full
              border-2 border-transparent border-t-seller-gold border-r-seller-gold
              animate-[seller-spinner_0.9s_linear_infinite]
              motion-reduce:animate-none
            "
          />
          <div
            className="
              absolute inset-0 m-auto h-2 w-2 rounded-full
              bg-seller-gold
              animate-[seller-status-pulse_1.6s_ease-in-out_infinite]
              motion-reduce:animate-none
            "
          />
        </div>

        <p className="text-sm font-medium text-seller-muted">
          Loading…
        </p>

        <span className="sr-only">Loading, please wait…</span>
      </div>
    </div>
  );
}

/* =========================================================
   ROUTE ERROR BOUNDARY
   ---------------------------------------------------------
   Scoped to the seller subtree. If a page throws during
   render, the SellerLayout shell (sidebar, header) stays
   alive — only the page body is replaced.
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
    // eslint-disable-next-line no-console
    console.error("[SellerRoutes/RouteErrorBoundary]", error, info);
  }

  handleReset = () => {
    this.setState((s) => ({ error: null, resetKey: s.resetKey + 1 }));
  };

  render() {
    if (this.state.error) {
      return (
        <div
          className="
            flex min-h-[60vh] items-center justify-center px-4 py-10
            animate-[seller-fade-up_0.4s_cubic-bezier(0.22,1,0.36,1)_both]
            motion-reduce:animate-none
          "
        >
          <div className="w-full max-w-md rounded-2xl border border-seller-border bg-white p-6 shadow-[0_12px_32px_rgba(7,21,47,0.10)]">
            <div className="mb-4 flex items-start gap-3">
              <span
                className="
                  flex h-9 w-9 shrink-0 items-center justify-center
                  rounded-full bg-seller-danger-50 text-seller-danger-600
                "
                aria-hidden="true"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-4 w-4"
                >
                  <path d="M12 9v4" />
                  <path d="M12 17h.01" />
                  <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                </svg>
              </span>

              <div className="min-w-0">
                <h2 className="text-base font-semibold text-seller-text">
                  This page couldn&apos;t load
                </h2>
                <p className="mt-1 text-sm text-seller-muted">
                  The rest of the dashboard is still working. Try
                  again, or navigate somewhere else.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={this.handleReset}
              className="
                inline-flex items-center rounded-lg
                bg-seller-navy px-3.5 py-2
                text-sm font-semibold text-white
                shadow-[0_4px_14px_rgba(7,29,73,0.18)]
                transition-all duration-200
                hover:-translate-y-px hover:bg-seller-navy-hover hover:shadow-[0_8px_20px_rgba(7,29,73,0.22)]
                active:translate-y-0
                focus:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2
              "
            >
              Try again
            </button>

            {IS_DEV && (
              <pre className="mt-4 max-h-48 overflow-auto rounded-lg border border-seller-border bg-seller-surface-soft p-3 text-xs text-seller-text-secondary">
                {this.state.error?.stack ||
                  this.state.error?.message ||
                  String(this.state.error)}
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
   ---------------------------------------------------------
   Wraps a lazy page in:
     • RouteErrorBoundary  → isolates crashes to this page
     • Suspense            → handles chunk loading

   The layout (sidebar, header) is owned by <SellerLayout />,
   which renders <Outlet /> — so wrapping here only affects
   the outlet area, not the shell.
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
   ---------------------------------------------------------
   Rendered INSIDE <SellerLayout /> so the sidebar stays
   visible. Used for typos under /seller/... that don't
   match any protected route.
========================================================= */

function SellerNotFoundInShell() {
  return (
    <div
      role="status"
      className="
        flex min-h-[50vh] items-center justify-center px-4 py-10
        animate-[seller-fade-up_0.4s_cubic-bezier(0.22,1,0.36,1)_both]
        motion-reduce:animate-none
      "
    >
      <div className="w-full max-w-md rounded-2xl border border-seller-border bg-white p-8 text-center shadow-[0_12px_32px_rgba(7,21,47,0.08)]">
        <span
          className="
            mx-auto mb-4 flex h-12 w-12 items-center justify-center
            rounded-full bg-seller-gold-100 text-seller-gold-700
          "
          aria-hidden="true"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-5 w-5"
          >
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
        </span>

        <h2 className="text-lg font-semibold text-seller-text">
          Page not found
        </h2>
        <p className="mt-1 text-sm text-seller-muted">
          We couldn&apos;t find that page in your seller dashboard.
        </p>

        <a
          href="/seller/dashboard"
          className="
            mt-5 inline-flex items-center rounded-lg
            bg-seller-navy px-4 py-2
            text-sm font-semibold text-white
            shadow-[0_4px_14px_rgba(7,29,73,0.18)]
            transition-all duration-200
            hover:-translate-y-px hover:bg-seller-navy-hover
            focus:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2
          "
        >
          Back to dashboard
        </a>
      </div>
    </div>
  );
}

/* =========================================================
   ROUTER
========================================================= */

const SellerRoutes = () => {
  /* Route notifications through the app's global system. */
  const toast = useNotifications();

  const handleBulkSuccess = useCallback(
    (result) => {
      if (IS_DEV) {
        // eslint-disable-next-line no-console
        console.log("[SellerRoutes] Bulk created:", result);
      }

      const count =
        result?.created ??
        result?.count ??
        result?.products?.length ??
        null;

      try {
        toast?.success?.(
          count
            ? `${count} products created successfully.`
            : "Bulk upload completed."
        );
      } catch {
        /* notification system unavailable — ignore */
      }
    },
    [toast]
  );

  const handleBulkError = useCallback(
    (error) => {
      if (IS_DEV) {
        // eslint-disable-next-line no-console
        console.error("[SellerRoutes] Bulk error:", error);
      }

      const message =
        error?.message ||
        "Bulk upload failed. Please check your file and try again.";

      try {
        toast?.error?.(message);
      } catch {
        /* ignore */
      }
    },
    [toast]
  );

  return (
    <Routes>

      {/* =====================================================
          PUBLIC — SELLER AUTHENTICATION
      ===================================================== */}

      <Route path="login" element={<SellerLogin />} />
      <Route path="login/verify-otp" element={<SellerLoginOtp />} />
      <Route path="register" element={<SellerRegister />} />
      <Route path="register/verify-otp" element={<SellerRegisterOtp />} />
      
      {/* ✅ Added Reset Password Route */}
      <Route path="reset-password" element={<SellerResetPassword />} />

      {/* =====================================================
          PROTECTED — SELLER APPLICATION
      ===================================================== */}

      <Route element={<SellerProtectedRoute />}>

        {/* ===================================================
            LAYOUT (sidebar + header + <Outlet />)
        =================================================== */}

        <Route element={<SellerLayout />}>

          {/* ---------------------------------------------
              /seller  →  /seller/dashboard
          --------------------------------------------- */}

          <Route
            index
            element={<Navigate to="dashboard" replace />}
          />

          {/* ---------------------------------------------
              CORE PAGES
          --------------------------------------------- */}

          <Route
            path="dashboard"
            element={
              <Page>
                <SellerDashboard />
              </Page>
            }
          />

          <Route
            path="overview"
            element={
              <Page>
                <SellerOverview />
              </Page>
            }
          />

          <Route
            path="chat"
            element={
              <Page>
                <SellerChat />
              </Page>
            }
          />

          <Route
            path="notifications"
            element={
              <Page>
                <SellerNotifications />
              </Page>
            }
          />

          <Route
            path="offers"
            element={
              <Page>
                <SellerOffers />
              </Page>
            }
          />

          <Route
            path="profile"
            element={
              <Page>
                <SellerProfile />
              </Page>
            }
          />

          {/* =================================================
              PRODUCTS
              ------------------------------------------------
              ORDER:
                1. products              (static)
                2. products/drafts       (static)
                3. products/add          (static)
                4. products/new          (alias)
                5. products/bulk         (static)
                6. products/import       (alias)
                7. products/edit/:id     (static prefix + dynamic)
                8. products/:id/edit     (alias)
                9. products/:id          (fully dynamic, LAST)
          ================================================= */}

          <Route
            path="products"
            element={
              <Page>
                <SellerProducts />
              </Page>
            }
          />

          <Route
            path="products/drafts"
            element={
              <Page>
                <SellerProductDrafts />
              </Page>
            }
          />

          <Route
            path="products/add"
            element={
              <Page>
                <AddProduct key="new-product" />
              </Page>
            }
          />

          {/* Alias — /products/new → /products/add */}
          <Route
            path="products/new"
            element={<Navigate to="/seller/products/add" replace />}
          />

          <Route
            path="products/bulk"
            element={
              <Page>
                <BulkProductUploader
                  onSuccess={handleBulkSuccess}
                  onError={handleBulkError}
                />
              </Page>
            }
          />

          {/* Alias — /products/import → /products/bulk */}
          <Route
            path="products/import"
            element={<Navigate to="/seller/products/bulk" replace />}
          />

          <Route
            path="products/edit/:id"
            element={
              <Page>
                <EditProduct key="edit-product" />
              </Page>
            }
          />

          {/* Alias — /products/:id/edit → /products/edit/:id */}
          <Route
            path="products/:id/edit"
            element={<EditProductRedirect />}
          />

          {/* Fully dynamic — MUST be last among products/* */}
          <Route
            path="products/:id"
            element={
              <Page>
                <SellerProductDetails />
              </Page>
            }
          />

          {/* ---------------------------------------------
              INVENTORY
          --------------------------------------------- */}

          <Route
            path="inventory"
            element={
              <Page>
                <SellerInventory />
              </Page>
            }
          />

          {/* =================================================
              CATEGORIES
              ------------------------------------------------
              Static routes first, dynamic ones last.
              NOTE: `:categoryId` is used as the param name
              across all three detail routes for symmetry with
              the backend API. The semantic meaning differs by
              `type` prop on <SellerCategoryDetails />.
          ================================================= */}

          <Route
            path="categories"
            element={
              <Page>
                <SellerCategories />
              </Page>
            }
          />

          <Route
            path="categories/manage"
            element={
              <Page>
                <CategoryManagement />
              </Page>
            }
          />

          <Route
            path="categories/add"
            element={
              <Page>
                <CategoryForm />
              </Page>
            }
          />

          <Route
            path="categories/subcategory/add"
            element={
              <Page>
                <SubcategoryForm />
              </Page>
            }
          />

          <Route
            path="categories/sub-subcategory/add"
            element={
              <Page>
                <SubSubcategoryForm />
              </Page>
            }
          />

          {/* Dynamic edit routes */}

          <Route
            path="categories/edit/:categoryId"
            element={
              <Page>
                <CategoryForm />
              </Page>
            }
          />

          <Route
            path="categories/subcategory/edit/:subcategoryId"
            element={
              <Page>
                <SubcategoryForm />
              </Page>
            }
          />

          <Route
            path="categories/sub-subcategory/edit/:subSubcategoryId"
            element={
              <Page>
                <SubSubcategoryForm />
              </Page>
            }
          />

          {/* Dynamic detail routes */}

          <Route
            path="categories/details/category/:categoryId"
            element={
              <Page>
                <SellerCategoryDetails type="category" />
              </Page>
            }
          />

          <Route
            path="categories/details/subcategory/:categoryId"
            element={
              <Page>
                <SellerCategoryDetails type="subcategory" />
              </Page>
            }
          />

          <Route
            path="categories/details/sub-subcategory/:categoryId"
            element={
              <Page>
                <SellerCategoryDetails type="subsubcategory" />
              </Page>
            }
          />

          {/* =================================================
              IN-SHELL 404
              ------------------------------------------------
              Catches typos under /seller/... and keeps the
              sidebar visible.
          ================================================= */}

          <Route
            path="*"
            element={<SellerNotFoundInShell />}
          />

        </Route>
      </Route>

      {/* =====================================================
          TOP-LEVEL SELLER 404
          ------------------------------------------------
          Reached only for paths outside the protected tree
          AND outside the public auth routes.
      ===================================================== */}

      <Route path="*" element={<NotFound />} />

    </Routes>
  );
};

/* =========================================================
   ALIAS REDIRECT HELPERS
   ---------------------------------------------------------
   Small components that preserve the URL params when
   redirecting between route aliases.
========================================================= */

function EditProductRedirect() {
  const { id } = useParams();
  return <Navigate to={`/seller/products/edit/${id}`} replace />;
}

export default SellerRoutes;