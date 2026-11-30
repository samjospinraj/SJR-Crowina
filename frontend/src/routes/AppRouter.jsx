"use strict";

/* =========================================================
   SJR CROWNIA
   APP ROUTER

   FILE:
   src/routes/AppRouter.jsx

   MOUNTED AT:
   Inside <BrowserRouter> in src/App.jsx

   ROUTE STRUCTURE
   ---------------------------------------------------------

   /seller/*
       │
       └── SellerRoutes
              │
              ├── SellerLogin
              ├── SellerLoginOtp
              ├── SellerRegister
              ├── SellerRegisterOtp
              │
              └── SellerProtectedRoute
                     │
                     └── SellerLayout
                            ├── Dashboard
                            ├── Products
                            ├── Categories
                            └── Other seller pages

   /admin/*
       │
       └── AdminRoutes
              │
              ├── AdminLogin
              │
              └── AdminProtectedRoute
                     │
                     └── AdminLayout
                            ├── Dashboard
                            ├── Sellers
                            ├── Categories
                            └── Other admin pages

   /*
       │
       └── PublicRoutes
              │
              ├── Home
              ├── Products
              ├── Categories
              ├── Cart
              ├── Checkout
              ├── Login
              └── Other public pages

   IMPORTANT
   ---------------------------------------------------------
   • Category management does NOT use CategoryProvider.
     Category state is handled by Redux Toolkit
     (state.categories). The Redux Provider is already
     mounted in main.jsx.

   • Seller authentication / permissions continue to use
     SellerContext via SellerProvider in App.jsx.

   • WishlistProvider is scoped to the BUYER tree only.
     It does NOT wrap /seller/* or /admin/* — those trees
     have no wishlist concept and shouldn't pay the mount
     cost of a buyer-only provider.

   LAZY LOADING
   ---------------------------------------------------------
   `PublicRoutes` is imported eagerly because it is the
   entry point for the marketing site — every visitor
   loads it. `SellerRoutes` and `AdminRoutes` are lazy so
   their bundles (contexts, Redux slices, icons) are not
   shipped to public visitors.

   The <Suspense> boundary below is what makes those lazy
   imports work. It is intentionally a single boundary
   wrapped around <Routes>, because React Router will not
   suspend the whole tree — only the specific lazy subtree
   that is currently mounting.

   NAVIGATION CONTRACT
   ---------------------------------------------------------
   Every `path=` in this file is an APP ROUTE. The values
   correspond to URL segments. Do not confuse them with
   the API endpoints under /api/admin/* or /api/seller/*.
========================================================= */

import React, { Suspense, lazy } from "react";

import {
  Routes,
  Route,
} from "react-router-dom";

/* =========================================================
   ROUTE MODULES
   ---------------------------------------------------------
   PublicRoutes is eager — it is the entry bundle.
   SellerRoutes and AdminRoutes are lazy — separate chunks.
========================================================= */

import PublicRoutes from "./PublicRoutes";

const SellerRoutes = lazy(() => import("./SellerRoutes"));
const AdminRoutes = lazy(() => import("./AdminRoutes"));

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
   GLOBAL ROUTE FALLBACK
   ---------------------------------------------------------
   Defensive Suspense boundary at the top level. Used while
   a lazy route module (SellerRoutes / AdminRoutes) is
   being fetched, and as a fallback if a descendant ever
   suspends outside its own inner boundary.

   Uses the seller-cream / seller-gold tokens so it matches
   the marketing palette. If you'd rather keep it neutral,
   swap the classes for slate utilities.
========================================================= */

function GlobalRouteFallback() {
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
              absolute inset-0 m-auto h-2 w-2 rounded-full bg-seller-gold
              animate-[seller-status-pulse_1.6s_ease-in-out_infinite]
              motion-reduce:animate-none
            "
          />
        </div>
        <p className="text-sm font-medium text-seller-muted">
          Loading…
        </p>
      </div>
    </div>
  );
}

/* =========================================================
   APP ROUTER
========================================================= */

const AppRouter = () => {
  return (
    <Suspense fallback={<GlobalRouteFallback />}>
      <Routes>

        {/* =================================================
            SELLER APPLICATION
            ------------------------------------------------
            Everything under /seller/* is handled by the
            SellerRoutes module, which owns its own
            protected tree, layout, and 404 handling.

            Lazy-loaded so the seller bundle (seller auth
            context, seller Redux slices, seller icons) is
            not shipped to public visitors.
        ================================================= */}

        <Route
          path="/seller/*"
          element={<SellerRoutes />}
        />

        {/* =================================================
            ADMIN APPLICATION
            ------------------------------------------------
            Everything under /admin/* is handled by the
            AdminRoutes module.

            Lazy-loaded so the admin bundle (AdminContext,
            admin Redux slices, admin icons, audit-log UI)
            is not shipped to public or seller visitors.
        ================================================= */}

        <Route
          path="/admin/*"
          element={<AdminRoutes />}
        />

        {/* =================================================
            PUBLIC (BUYER) APPLICATION
            ------------------------------------------------
            Catch-all for everything else. PublicRoutes
            should itself contain a `path="*"` 404 route.

            WishlistProvider is scoped to the buyer tree
            only. Sellers and admins never see wishlist UI,
            so they shouldn't mount its state.
        ================================================= */}

        <Route
          path="*"
          element={<PublicRoutes />}
        />

      </Routes>
    </Suspense>
  );
};

/* =========================================================
   DEV-ONLY ROUTE MODULE VALIDATION
   ---------------------------------------------------------
   One-time check that each route module default-exports
   a React component (or a React.lazy wrapper). Catches
   typos during refactors before they surface as blank
   pages.
========================================================= */

if (IS_DEV) {
  const modules = [
    { name: "PublicRoutes", value: PublicRoutes, expected: "module" },
    { name: "SellerRoutes", value: SellerRoutes, expected: "lazy" },
    { name: "AdminRoutes", value: AdminRoutes, expected: "lazy" },
  ];

  for (const { name, value, expected } of modules) {
    /* React.lazy() returns { $$typeof: Symbol(react.lazy), ... } */
    const isLazyWrapper =
      value &&
      typeof value === "object" &&
      typeof value.$$typeof === "symbol";

    /* A regular component is a function, class, or a
       forwardRef / memo wrapper. */
    const isComponent =
      typeof value === "function" ||
      (value && typeof value === "object" && value.$$typeof);

    const ok = expected === "lazy" ? isLazyWrapper : isComponent;

    if (!ok) {
      // eslint-disable-next-line no-console
      console.warn(
        `[AppRouter] ${name} is not a valid ${
          expected === "lazy" ? "lazy route module" : "React component"
        }. ` +
          `Check src/routes/${name}.jsx — its default export should be ` +
          (expected === "lazy"
            ? "the module itself (imported via React.lazy)."
            : "a component.")
      );
    }
  }
}

/* =========================================================
   DEFAULT EXPORT
========================================================= */

export default AppRouter;