"use strict";

/* =========================================================
   SJR CROWNIA
   ADMIN ROUTES — COMPOSER

   FILE:
   src/routes/admin/index.js

   RESPONSIBILITY
   ---------------------------------------------------------
   • Single mount point for the entire /api/admin tree.
   • Mounts the auth sub-router (login / refresh / logout /
     me) BEFORE the JWT guard so public endpoints work.
   • Applies authenticateAdminJWT ONCE for the entire
     protected tree — no sub-router re-applies it and we
     never double-authenticate.
   • Skips the JWT guard for:
       - requests to /auth/* (public or handled inline)
       - OPTIONS preflight (browsers never send Authorization)
   • Returns JSON 404 for unmatched /api/admin/* paths.

   MIRRORS
   ---------------------------------------------------------
   src/routes/seller/productRoutes.js — same discipline:
   the composer owns authentication; sub-routers own routing.

   CONVENTIONS
   ---------------------------------------------------------
   • Every protected sub-router is mounted at "/" and owns a
     unique path prefix internally (e.g. adminSellerRoutes
     defines /sellers/*, adminProductRoutes defines
     /products/*, etc.). Two sub-routers must NOT define the
     same path — the first mounted wins.
   • Role enforcement lives inside each sub-router (via
     requireAdminRole). This composer only enforces "is a
     valid, active admin".
   • Mount the composer at "/api/admin" in the app.
========================================================= */

const express = require("express");

const authenticateAdminJWT = require(
    "../../middleware/admin/authenticateAdminJWT"
);

/* =========================================================
   SUB-ROUTERS
========================================================= */

const adminAuthRoutes = require("./adminAuthRoutes");
const adminSellerRoutes = require("./adminSellerRoutes");
const adminProductRoutes = require("./adminProductRoutes");
const adminCategoryRoutes = require("./adminCategoryRoutes");
const adminDashboardRoutes = require("./adminDashboardRoutes");
const adminProductUnitRoutes = require("./adminProductUnitRoutes");

/* =========================================================
   CONSTANTS
========================================================= */

/* Paths that must NOT require a JWT.
   `adminAuthRoutes` handles them (public or inline JWT).
   OPTIONS is skipped so CORS preflight works even if a
   global `cors` middleware is not mounted. */
const AUTH_PATH_PREFIX = "/auth";

/* =========================================================
   COMPOSER
========================================================= */

const router = express.Router();

/* =========================================================
   1. AUTH ROUTES  (PUBLIC + inline JWT for /auth/me)

   Mounted BEFORE the JWT guard so login / refresh / logout
   stay public. `/auth/me` applies authenticateAdminJWT
   inline inside adminAuthRoutes.
========================================================= */

router.use("/", adminAuthRoutes);

/* =========================================================
   2. JWT GUARD — APPLIED ONCE FOR THE ENTIRE PROTECTED TREE

   Skips:
     • OPTIONS preflight — browsers never send Authorization
       headers on preflight, so running the guard would
       return 401 before the sub-router's preflight handler
       can respond.
     • /auth/* paths — these are either public (login,
       refresh, logout) or apply JWT inline (/auth/me).
       Requests to unknown /auth/* paths will fall through
       to the JSON 404 below.

   For all other paths, `authenticateAdminJWT` runs exactly
   once per request instead of once per sub-router. This is
   both faster (one DB lookup) and safer (no double side
   effects).
========================================================= */

function shouldSkipAdminJwt(req) {
    if (req.method === "OPTIONS") return true;

    const path = req.path || "";

    if (path === AUTH_PATH_PREFIX) return true;
    if (path.startsWith(`${AUTH_PATH_PREFIX}/`)) return true;

    return false;
}

router.use(function adminJwtGuard(req, res, next) {
    if (shouldSkipAdminJwt(req)) return next();
    return authenticateAdminJWT(req, res, next);
});

/* =========================================================
   3. PROTECTED SUB-ROUTERS

   Each one is mounted at "/" and owns its own path prefix.
   Order matters only for overlapping paths — keep them
   disjoint.
========================================================= */

router.use("/", adminSellerRoutes);
router.use("/", adminProductRoutes);
router.use("/", adminCategoryRoutes);
router.use("/", adminDashboardRoutes);
router.use("/", adminProductUnitRoutes);

/* =========================================================
   4. JSON 404 FALLBACK

   Any /api/admin/* request that did not match a route above
   gets a consistent JSON error instead of Express's default
   HTML 404 page.

   Runs AFTER the JWT guard, so unauthenticated requests to
   unknown paths still get 401 — this prevents route
   enumeration.
========================================================= */

router.use(function adminNotFound(req, res) {
    res.set(
        "Cache-Control",
        "no-store, no-cache, must-revalidate, private"
    );
    res.set("Pragma", "no-cache");

    return res.status(404).json({
        success: false,
        code: "ADMIN_ROUTE_NOT_FOUND",
        message: "Admin endpoint not found.",
        method: req.method,
        path: req.originalUrl,
    });
});

/* =========================================================
   EXPORT
========================================================= */

module.exports = router;

/* =========================================================
   METADATA FOR TESTS / DOCS
========================================================= */

module.exports.MOUNTED = Object.freeze({
    auth: adminAuthRoutes,
    seller: adminSellerRoutes,
    product: adminProductRoutes,
    category: adminCategoryRoutes,
    dashboard: adminDashboardRoutes,
    productUnits: adminProductUnitRoutes,
});

module.exports.AUTH_ROUTES_MOUNTED_FIRST = true;
module.exports.PROTECTED_ROUTES_MOUNTED_AFTER_JWT = true;
module.exports.AUTH_PATH_PREFIX = AUTH_PATH_PREFIX;

/* Testability: expose the skip predicate. */
module.exports.shouldSkipAdminJwt = shouldSkipAdminJwt;

/**
 * Mount manifest for docs and tests.
 *
 * `prefix` is the path the sub-router handles internally —
 * informational only; each sub-router defines its own paths.
 */
module.exports.MOUNT_MANIFEST = Object.freeze(
    [
        {
            label: "auth",
            prefix: "/auth",
            router: adminAuthRoutes,
            public: true,
            note: "/auth/me applies authenticateAdminJWT inline",
        },
        {
            label: "seller",
            prefix: "/sellers",
            router: adminSellerRoutes,
            public: false,
        },
        {
            label: "product",
            prefix: "/products",
            router: adminProductRoutes,
            public: false,
        },
        {
            label: "category",
            prefix: "/categories",
            router: adminCategoryRoutes,
            public: false,
        },
        {
            label: "dashboard",
            prefix: "/dashboard, /audit-logs",
            router: adminDashboardRoutes,
            public: false,
        },
        {
            label: "product units",
            prefix: "/product-units",
            router: adminProductUnitRoutes,
            public: false,
        },
    ].map(Object.freeze)
);