"use strict";

/* =========================================================
   SJR CROWNIA
   ADMIN SELLER ROUTES

   FILE:
   src/routes/admin/adminSellerRoutes.js

   PIPELINE ORDER (FIXED)
   ---------------------------------------------------------
   Every moderation route runs:
     1. noStore                           — cache header
     2. express.json({ limit: "32kb" })   — size cap
     3. requireJsonBody                   — 415 on wrong Content-Type
     4. <rateLimiter>                     — 429 on abuse
     5. validateSellerIdParam             — 400 on malformed :id
     6. requireAdminRole                  — 403 on wrong role
     7. <bodyValidator>                   — 400 on bad body shape
     8. auditAdminAction                  — writes the audit row
     9. controller                        — business logic

   The body validator now runs BEFORE the audit middleware so
   that a malformed request does NOT produce a "success"
   audit entry. The controller's own `audit()` call records
   the outcome after the mutation.

   NOTE
   ---------------------------------------------------------
   This router does NOT apply authenticateAdminJWT.
   The composer (admin/index.js) applies it once for the
   entire /api/admin protected tree.
========================================================= */

const express = require("express");

const adminSellerController = require(
    "../../controllers/admin/adminSellerController"
);

const requireAdminRole = require(
    "../../validators/admin/auth/requireAdminRole"
);

const auditAdminAction = require(
    "../../validators/admin/auth/auditAdminAction"
);

const {
    requireJsonBody,
    validateSellerIdParam,
    validateEmptyBody,
    validateRejectSellerBody,
    validateSuspendSellerBody,
    validateSeedSellerBody,
    validateListQuery,
    makeRateLimiter,
} = require(
    "../../validators/admin/seller/validateAdminSellerInput"
);

const router = express.Router();

const IS_PRODUCTION = process.env.NODE_ENV === "production";

/* =========================================================
   ROUTE-LEVEL BODY SIZE CAP
========================================================= */

const sellerBodyLimit = express.json({ limit: "32kb" });

/* =========================================================
   RATE LIMITERS
========================================================= */

const moderationRateLimiter = makeRateLimiter({
    windowMs: 60 * 1000,
    max: 120,
    key: "admin_seller_moderation",
});

const seedRateLimiter = makeRateLimiter({
    windowMs: 60 * 1000,
    max: 30,
    key: "admin_seller_seed",
});

const readRateLimiter = makeRateLimiter({
    windowMs: 60 * 1000,
    max: 600,
    key: "admin_seller_read",
});

/* =========================================================
   ROLE PRESETS
========================================================= */

const modRoles = requireAdminRole("super_admin", "admin");
const superOnly = requireAdminRole("super_admin");

/* =========================================================
   HELPERS
========================================================= */

function noStore(_req, res, next) {
    res.set(
        "Cache-Control",
        "no-store, no-cache, must-revalidate, private"
    );
    res.set("Pragma", "no-cache");
    res.set("Expires", "0");
    next();
}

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

function preflight(allowedMethods) {
    const allow = allowedMethods.join(", ");
    return function preflightHandler(_req, res) {
        res.set("Allow", allow);
        res.set("Access-Control-Allow-Methods", allow);
        res.set(
            "Access-Control-Allow-Headers",
            "Content-Type, Authorization, X-Request-Id"
        );
        res.set(
            "Access-Control-Expose-Headers",
            "X-Request-Id, X-Total-Count"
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

if (!IS_PRODUCTION) {
    router.post(
        "/sellers/_seed",
        noStore,
        sellerBodyLimit,
        requireJsonBody,
        seedRateLimiter,
        superOnly,
        validateSeedSellerBody,
        auditAdminAction({
            action: "seller.seed",
            target_type: "seller",
            /* The controller writes its own audit row with the
               freshly created seller id. Leave this target
               resolution off to avoid duplicate entries. */
        }),
        adminSellerController._seed
    );
}

/* =========================================================
   COLLECTION ROUTES
   ========================================================= */

router.get(
    "/sellers",
    noStore,
    readRateLimiter,
    validateListQuery,
    adminSellerController.list
);

/* =========================================================
   DYNAMIC /:id ROUTES
   ========================================================= */

router.get(
    "/sellers/:id",
    noStore,
    readRateLimiter,
    validateSellerIdParam,
    adminSellerController.getOne
);

/* -----------------------------------------
   POST /sellers/:id/approve
   Body must be empty.
   Validator runs BEFORE audit.
----------------------------------------- */
router.post(
    "/sellers/:id/approve",
    noStore,
    sellerBodyLimit,
    requireJsonBody,
    moderationRateLimiter,
    validateSellerIdParam,
    modRoles,
    validateEmptyBody,
    auditAdminAction({
        action: "seller.approve",
        target_type: "seller",
        target_from_params: "id",
    }),
    adminSellerController.approve
);

/* -----------------------------------------
   POST /sellers/:id/reject
   Optional `reason` (0..500 chars).
----------------------------------------- */
router.post(
    "/sellers/:id/reject",
    noStore,
    sellerBodyLimit,
    requireJsonBody,
    moderationRateLimiter,
    validateSellerIdParam,
    modRoles,
    validateRejectSellerBody,
    auditAdminAction({
        action: "seller.reject",
        target_type: "seller",
        target_from_params: "id",
    }),
    adminSellerController.reject
);

/* -----------------------------------------
   POST /sellers/:id/suspend
   Optional `reason` (0..500 chars).
----------------------------------------- */
router.post(
    "/sellers/:id/suspend",
    noStore,
    sellerBodyLimit,
    requireJsonBody,
    moderationRateLimiter,
    validateSellerIdParam,
    modRoles,
    validateSuspendSellerBody,
    auditAdminAction({
        action: "seller.suspend",
        target_type: "seller",
        target_from_params: "id",
    }),
    adminSellerController.suspend
);

/* -----------------------------------------
   POST /sellers/:id/reactivate
   Body must be empty.
----------------------------------------- */
router.post(
    "/sellers/:id/reactivate",
    noStore,
    sellerBodyLimit,
    requireJsonBody,
    moderationRateLimiter,
    validateSellerIdParam,
    modRoles,
    validateEmptyBody,
    auditAdminAction({
        action: "seller.reactivate",
        target_type: "seller",
        target_from_params: "id",
    }),
    adminSellerController.reactivate
);

/* =========================================================
   HEAD MIRRORS
========================================================= */

router.head(
    "/sellers",
    noStore,
    readRateLimiter,
    validateListQuery,
    adminSellerController.list
);

router.head(
    "/sellers/:id",
    noStore,
    readRateLimiter,
    validateSellerIdParam,
    adminSellerController.getOne
);

/* =========================================================
   OPTIONS PREFLIGHT
========================================================= */

router.options("/sellers", preflight(["GET", "HEAD", "OPTIONS"]));
router.options("/sellers/:id", preflight(["GET", "HEAD", "OPTIONS"]));
router.options("/sellers/:id/approve", preflight(["POST", "OPTIONS"]));
router.options("/sellers/:id/reject", preflight(["POST", "OPTIONS"]));
router.options("/sellers/:id/suspend", preflight(["POST", "OPTIONS"]));
router.options("/sellers/:id/reactivate", preflight(["POST", "OPTIONS"]));

if (!IS_PRODUCTION) {
    router.options("/sellers/_seed", preflight(["POST", "OPTIONS"]));
}

/* =========================================================
   405 FALLBACKS
========================================================= */

if (!IS_PRODUCTION) {
    router.all(
        "/sellers/_seed",
        methodNotAllowed(["POST", "OPTIONS"])
    );
}

router.all("/sellers", methodNotAllowed(["GET", "HEAD", "OPTIONS"]));
router.all("/sellers/:id", methodNotAllowed(["GET", "HEAD", "OPTIONS"]));
router.all(
    "/sellers/:id/approve",
    methodNotAllowed(["POST", "OPTIONS"])
);
router.all(
    "/sellers/:id/reject",
    methodNotAllowed(["POST", "OPTIONS"])
);
router.all(
    "/sellers/:id/suspend",
    methodNotAllowed(["POST", "OPTIONS"])
);
router.all(
    "/sellers/:id/reactivate",
    methodNotAllowed(["POST", "OPTIONS"])
);

/* =========================================================
   EXPORTS
========================================================= */

module.exports = router;

module.exports.ROUTE_MANIFEST = Object.freeze(
    [
        { method: "GET",  path: "/sellers",                  protected: true, roles: "any-admin" },
        { method: "HEAD", path: "/sellers",                  protected: true, roles: "any-admin" },
        { method: "GET",  path: "/sellers/:id",              protected: true, roles: "any-admin" },
        { method: "HEAD", path: "/sellers/:id",              protected: true, roles: "any-admin" },
        { method: "POST", path: "/sellers/:id/approve",      protected: true, roles: ["super_admin", "admin"] },
        { method: "POST", path: "/sellers/:id/reject",       protected: true, roles: ["super_admin", "admin"] },
        { method: "POST", path: "/sellers/:id/suspend",      protected: true, roles: ["super_admin", "admin"] },
        { method: "POST", path: "/sellers/:id/reactivate",   protected: true, roles: ["super_admin", "admin"] },
        ...(!IS_PRODUCTION
            ? [
                  {
                      method: "POST",
                      path: "/sellers/_seed",
                      protected: true,
                      roles: ["super_admin"],
                      devOnly: true,
                  },
              ]
            : []),
    ].map(Object.freeze)
);

module.exports._rateLimiters = Object.freeze({
    moderation: moderationRateLimiter,
    seed: seedRateLimiter,
    read: readRateLimiter,
});

module.exports._stopRateLimiters = function _stopRateLimiters() {
    moderationRateLimiter.stop();
    seedRateLimiter.stop();
    readRateLimiter.stop();
};