"use strict";

/* =========================================================
   SJR CROWNIA
   ADMIN PRODUCT ROUTES

   FILE:
   src/routes/admin/adminProductRoutes.js

   RESPONSIBILITY
   ---------------------------------------------------------
   • GET    /products              — READ, any admin
   • GET    /products/:id          — READ, any admin
   • POST   /products/:id/approve  — MOD, admin + super_admin
   • POST   /products/:id/reject   — MOD, admin + super_admin
   • POST   /products/:id/feature  — MOD, admin + super_admin
   • POST   /products/:id/unfeature— MOD, admin + super_admin
   • DELETE /products/:id          — DELETE, super_admin only
   • POST   /products/_seed        — DEV seed, super_admin only
                                     (registered only when
                                      NODE_ENV !== "production")

   ORDER MATTERS
   ---------------------------------------------------------
   The static path /products/_seed MUST be declared before
   any dynamic /products/:id route with the same method.
   Otherwise Express would treat "_seed" as an :id value.

   PIPELINE ORDER
   ---------------------------------------------------------
   Every moderation route runs:
     1. express.json({ limit: "32kb" })  — size cap
     2. requireJsonBody                  — 415 on wrong Content-Type
     3. <rateLimiter>                    — 429 on abuse
     4. validateProductIdParam           — 400 on malformed :id
     5. requireAdminRole                 — 403 on wrong role
     6. auditAdminAction                 — writes the audit row
     7. <bodyValidator>                  — 400 on bad shape
     8. controller                       — business logic

   NOTE ON AUDIT SCOPE
   ---------------------------------------------------------
   `auditAdminAction` runs AFTER the rate limiter and role
   check. That means 429 (rate-limited) and 403 (wrong role)
   responses are NOT audited by this middleware. If you need
   every denial audited, move auditAdminAction before the
   rate limiter — but be aware that a bot spamming the
   endpoint will then flood the audit log.

   CACHE
   ---------------------------------------------------------
   The controller sets `Cache-Control: no-store` on every
   response. This router does not need to duplicate that.
========================================================= */

const express = require("express");

const adminProductController = require(
    "../../controllers/admin/adminProductController"
);

const requireAdminRole = require(
    "../../validators/admin/auth/requireAdminRole"
);

const auditAdminAction = require(
    "../../validators/admin/auth/auditAdminAction"
);

const {
    requireJsonBody,
    validateProductIdParam,
    validateRejectProductBody,
    validateSeedProductBody,
    validateEmptyBody,
    validateListQuery,
    makeRateLimiter,
} = require(
    "../../middleware/admin/validateAdminProductInput"
);

const router = express.Router();

/* =========================================================
   ENVIRONMENT
========================================================= */

const IS_PRODUCTION = process.env.NODE_ENV === "production";

/* =========================================================
   ROUTE-LEVEL BODY SIZE CAP
   ---------------------------------------------------------
   Moderation payloads are tiny: reason strings and seed
   ids. 32 KB is generous headroom.

   App-level `express.json({ limit: "1mb" })` in app.js is
   skipped for /api/admin/products/* so the body is parsed
   exactly once with this tighter limit.
========================================================= */

const productBodyLimit = express.json({ limit: "32kb" });

/* =========================================================
   RATE LIMITERS
   ---------------------------------------------------------
   Keyed per admin (falls back to IP when no admin is
   attached — should not happen because requireAdminRole
   runs first).
========================================================= */

const moderationRateLimiter = makeRateLimiter({
    windowMs: 60 * 1000,      // 1 minute
    max: 120,                 // 120 moderation actions / min / admin
    key: "admin_product_moderation",
});

const deleteRateLimiter = makeRateLimiter({
    windowMs: 60 * 1000,      // 1 minute
    max: 30,                  // 30 deletes / min / admin
    key: "admin_product_delete",
});

const readRateLimiter = makeRateLimiter({
    windowMs: 60 * 1000,      // 1 minute
    max: 600,                 // 600 reads / min / admin
    key: "admin_product_read",
});

/* =========================================================
   ROLE PRESETS
========================================================= */

const modRoles = requireAdminRole("super_admin", "admin");
const superOnly = requireAdminRole("super_admin");

/* =========================================================
   HELPERS
========================================================= */

/**
 * Ensure admin product responses are never cached.
 * Mirrors the controller's behavior so middleware errors
 * (405, 415, 429) carry the same headers.
 */
function noStore(_req, res, next) {
    res.set(
        "Cache-Control",
        "no-store, no-cache, must-revalidate, private"
    );
    res.set("Pragma", "no-cache");
    res.set("Expires", "0");
    next();
}

/**
 * 405 Method Not Allowed with a proper Allow header.
 */
function methodNotAllowed(allowedMethods) {
    const allow = allowedMethods.join(", ");
    return function methodNotAllowedHandler(_req, res) {
        res.set("Allow", allow);
        res.set(
            "Cache-Control",
            "no-store, no-cache, must-revalidate, private"
        );
        res.set("Pragma", "no-cache");
        return res.status(405).json({
            success: false,
            code: "METHOD_NOT_ALLOWED",
            message: `Method not allowed. Allowed: ${allow}.`,
        });
    };
}

/**
 * Explicit preflight handler with CORS headers and Allow
 * list. Self-contained even if a global `cors` middleware
 * is not mounted.
 */
function preflight(allowedMethods) {
    const allow = allowedMethods.join(", ");
    return function preflightHandler(_req, res) {
        res.set("Allow", allow);
        res.set("Access-Control-Allow-Methods", allow);
        res.set(
            "Access-Control-Allow-Headers",
            "Content-Type, Authorization, X-Request-Id"
        );
        res.set("Access-Control-Max-Age", "600");
        res.set(
            "Vary",
            "Origin, Access-Control-Request-Method, Access-Control-Request-Headers"
        );
        return res.sendStatus(204);
    };
}

/* =========================================================
   STATIC PATHS FIRST — MUST come before /:id
   ========================================================= */

/* -----------------------------------------
   POST /products/_seed
   Dev-only endpoint. Registered ONLY outside production.
   Uses super_admin role + audit.
----------------------------------------- */
if (!IS_PRODUCTION) {
    router.post(
        "/products/_seed",
        noStore,
        productBodyLimit,
        requireJsonBody,
        superOnly,
        auditAdminAction({
            action: "product.seed",
            target_type: "product",
            target_from_response: "data.product.id",
        }),
        validateSeedProductBody,
        adminProductController._seed
    );
}

/* =========================================================
   COLLECTION ROUTES
   ========================================================= */

/* -----------------------------------------
   GET /products
   Read-only.
----------------------------------------- */
router.get(
    "/products",
    noStore,
    readRateLimiter,
    validateListQuery,
    adminProductController.list
);

/* =========================================================
   DYNAMIC /:id ROUTES
   ========================================================= */

/* -----------------------------------------
   GET /products/:id
----------------------------------------- */
router.get(
    "/products/:id",
    noStore,
    readRateLimiter,
    validateProductIdParam,
    adminProductController.getOne
);

/* -----------------------------------------
   POST /products/:id/approve
   Expects an empty body.
----------------------------------------- */
router.post(
    "/products/:id/approve",
    noStore,
    productBodyLimit,
    requireJsonBody,
    moderationRateLimiter,
    validateProductIdParam,
    modRoles,
    auditAdminAction({
        action: "product.approve",
        target_type: "product",
        target_from_params: "id",
    }),
    validateEmptyBody,
    adminProductController.approve
);

/* -----------------------------------------
   POST /products/:id/reject
   Accepts optional `reason` (0..500 chars).
----------------------------------------- */
router.post(
    "/products/:id/reject",
    noStore,
    productBodyLimit,
    requireJsonBody,
    moderationRateLimiter,
    validateProductIdParam,
    modRoles,
    auditAdminAction({
        action: "product.reject",
        target_type: "product",
        target_from_params: "id",
    }),
    validateRejectProductBody,
    adminProductController.reject
);

/* -----------------------------------------
   POST /products/:id/feature
   Expects an empty body.
----------------------------------------- */
router.post(
    "/products/:id/feature",
    noStore,
    productBodyLimit,
    requireJsonBody,
    moderationRateLimiter,
    validateProductIdParam,
    modRoles,
    auditAdminAction({
        action: "product.feature",
        target_type: "product",
        target_from_params: "id",
    }),
    validateEmptyBody,
    adminProductController.feature
);

/* -----------------------------------------
   POST /products/:id/unfeature
   Expects an empty body.
----------------------------------------- */
router.post(
    "/products/:id/unfeature",
    noStore,
    productBodyLimit,
    requireJsonBody,
    moderationRateLimiter,
    validateProductIdParam,
    modRoles,
    auditAdminAction({
        action: "product.unfeature",
        target_type: "product",
        target_from_params: "id",
    }),
    validateEmptyBody,
    adminProductController.unfeature
);

/* -----------------------------------------
   DELETE /products/:id
   Super admin only. Tighter rate limit.
   No body expected.
----------------------------------------- */
router.delete(
    "/products/:id",
    noStore,
    productBodyLimit,
    deleteRateLimiter,
    validateProductIdParam,
    superOnly,
    auditAdminAction({
        action: "product.delete",
        target_type: "product",
        target_from_params: "id",
    }),
    validateEmptyBody,
    adminProductController.remove
);

/* =========================================================
   HEAD MIRRORS (monitoring probes)
   ---------------------------------------------------------
   Same middleware chain as GET so HEAD responses are
   indistinguishable from GET responses except for the body.
========================================================= */

router.head(
    "/products",
    noStore,
    readRateLimiter,
    validateListQuery,
    adminProductController.list
);

router.head(
    "/products/:id",
    noStore,
    readRateLimiter,
    validateProductIdParam,
    adminProductController.getOne
);

/* =========================================================
   OPTIONS PREFLIGHT
   ---------------------------------------------------------
   Self-contained handlers so the CORS contract is visible
   even if a global `cors` middleware is not mounted.
========================================================= */

router.options("/products",               preflight(["GET", "HEAD", "OPTIONS"]));
router.options("/products/:id",           preflight(["GET", "HEAD", "OPTIONS"]));
router.options("/products/:id/approve",   preflight(["POST", "OPTIONS"]));
router.options("/products/:id/reject",    preflight(["POST", "OPTIONS"]));
router.options("/products/:id/feature",   preflight(["POST", "OPTIONS"]));
router.options("/products/:id/unfeature", preflight(["POST", "OPTIONS"]));
router.options(
    "/products/:id",
    preflight(["GET", "HEAD", "DELETE", "OPTIONS"])
);

if (!IS_PRODUCTION) {
    router.options(
        "/products/_seed",
        preflight(["POST", "OPTIONS"])
    );
}

/* =========================================================
   405 FALLBACKS
   ---------------------------------------------------------
   Any other method on these paths gets a proper 405 with an
   Allow header instead of a bare 404.

   Order: these MUST be declared AFTER the real handlers.
========================================================= */

router.all(
    "/products",
    methodNotAllowed(["GET", "HEAD", "OPTIONS"])
);

router.all(
    "/products/:id",
    methodNotAllowed(["GET", "HEAD", "DELETE", "OPTIONS"])
);

router.all(
    "/products/:id/approve",
    methodNotAllowed(["POST", "OPTIONS"])
);

router.all(
    "/products/:id/reject",
    methodNotAllowed(["POST", "OPTIONS"])
);

router.all(
    "/products/:id/feature",
    methodNotAllowed(["POST", "OPTIONS"])
);

router.all(
    "/products/:id/unfeature",
    methodNotAllowed(["POST", "OPTIONS"])
);

if (!IS_PRODUCTION) {
    router.all(
        "/products/_seed",
        methodNotAllowed(["POST", "OPTIONS"])
    );
}

/* =========================================================
   EXPORTS
========================================================= */

module.exports = router;

/* =========================================================
   ROUTE MANIFEST (for tests / docs)
========================================================= */

module.exports.ROUTE_MANIFEST = Object.freeze(
    [
        { method: "GET",     path: "/products",                protected: true, roles: "any-admin" },
        { method: "HEAD",    path: "/products",                protected: true, roles: "any-admin" },
        { method: "GET",     path: "/products/:id",            protected: true, roles: "any-admin" },
        { method: "HEAD",    path: "/products/:id",            protected: true, roles: "any-admin" },
        { method: "POST",    path: "/products/:id/approve",    protected: true, roles: ["super_admin", "admin"] },
        { method: "POST",    path: "/products/:id/reject",     protected: true, roles: ["super_admin", "admin"] },
        { method: "POST",    path: "/products/:id/feature",    protected: true, roles: ["super_admin", "admin"] },
        { method: "POST",    path: "/products/:id/unfeature",  protected: true, roles: ["super_admin", "admin"] },
        { method: "DELETE",  path: "/products/:id",            protected: true, roles: ["super_admin"] },
        ...(!IS_PRODUCTION
            ? [
                  {
                      method: "POST",
                      path: "/products/_seed",
                      protected: true,
                      roles: ["super_admin"],
                      devOnly: true,
                  },
              ]
            : []),
    ].map(Object.freeze)
);

/* =========================================================
   TEST HOOKS
   ---------------------------------------------------------
   Rate limiter instances expose .stop() to clear their
   setInterval timers so Jest can exit cleanly.
========================================================= */

module.exports._rateLimiters = Object.freeze({
    moderation: moderationRateLimiter,
    delete: deleteRateLimiter,
    read: readRateLimiter,
});

module.exports._stopRateLimiters = function _stopRateLimiters() {
    moderationRateLimiter.stop();
    deleteRateLimiter.stop();
    readRateLimiter.stop();
};