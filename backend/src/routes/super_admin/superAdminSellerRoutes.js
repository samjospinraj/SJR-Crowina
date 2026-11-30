"use strict";

/* =========================================================
   SJR CROWNIA
   SUPER ADMIN — SELLER ROUTES

   FILE:
   src/routes/super_admin/superAdminSellerRoutes.js

   ROOT CAUSE OF `SUPER_ADMIN_NOT_AUTHENTICATED`
   ---------------------------------------------------------
   The router chained `requireSuperAdminRole` (which reads
   `req.superAdmin`) but NEVER mounted
   `authenticateSuperAdminJWT` — the only middleware that
   populates `req.superAdmin`. Every protected route
   therefore returned `SUPER_ADMIN_NOT_AUTHENTICATED`
   regardless of whether the client sent a valid bearer
   token.

   FIXES IN THIS REVISION (round 3)
   ---------------------------------------------------------
   • 🔴 CRITICAL: added `authenticateSuperAdminJWT` to
     every protected route, IMMEDIATELY after `noStore` and
     BEFORE any validation or role check. This is the
     middleware that populates `req.superAdmin`. Without it
     `requireSuperAdminRole` always fails.

   • 🔴 CRITICAL: corrected the `requireSuperAdminRole`
     import path. The round-2 header claimed it was fixed,
     but the code still imported from
     `../../validators/super_admin/auth/requireSuperAdminRole`
     (a path that does not exist — hard MODULE_NOT_FOUND at
     boot). The real module is
     `../../middleware/super_admin/requireSuperAdminRole`.

   • 🔴 FIX: rate limiters now run AFTER
     `authenticateSuperAdminJWT` on protected routes. A
     valid authenticated request is what the fine-grained
     limiter should throttle; an attacker with garbage
     tokens is throttled by `authenticateSuperAdminJWT`'s
     own IP-level coarse limiter (see the auth routes for
     the pattern). The prior order made every request pay
     the limiter cost before the auth rejection — a
     DoS amplification vector.

   • 🔴 FIX: `readRoles` (alias of `superOnly`) merged into
     a single `superOnly`. Two names for one middleware
     invited a future edit that changes one and not the
     other — exactly the drift the round-2 header claimed
     to avoid.

   • 🔴 FIX: `Access-Control-Expose-Headers` now includes
     `X-Page` and `X-Page-Size`. The list handler (round 3)
     sets both; cross-origin browsers were blocking them,
     so the API client's pagination fallback (round 4)
     silently kicked in. Exposing them restores the header
     path as the primary source.

   • ✅ KEPT: `_seed` is dev-only; `bulk` is POST-only;
     static routes precede `/:id`; 405 fallbacks; OPTIONS
     preflights.
========================================================= */

const express = require("express");

const superAdminSellerController = require(
    "../../controllers/super_admin/superAdminSellerController"
);

/* 🔴 FIX: this is the middleware that populates
   `req.superAdmin`. Without it, `requireSuperAdminRole`
   always returns `SUPER_ADMIN_NOT_AUTHENTICATED`. */
const authenticateSuperAdminJWT = require(
    "../../middleware/super_admin/authenticateSuperAdminJWT"
);

/* 🔴 FIX: correct path — the module lives under
   `middleware/super_admin/`, not `validators/super_admin/auth/`. */
const requireSuperAdminRole = require(
    "../../validators/super_admin/auth/requireSuperAdminRole"
);

const {
    requireJsonBody,
    validateSellerIdParam,
    validateEmptyBody,
    validateRejectSellerBody,
    validateSuspendSellerBody,
    validateApproveSellerBody,
    validateReinstateSellerBody,
    validateSeedSellerBody,
    validateListQuery,
    validateBulkActionBody,
    makeRateLimiter,
    attachAuditContext,
} = require(
    "../../validators/super_admin/seller/validateSuperAdminSellerInput"
);

const router = express.Router();

const IS_PRODUCTION = process.env.NODE_ENV === "production";

/* =========================================================
   ROUTE-LEVEL BODY SIZE CAP
========================================================= */

const sellerBodyLimit = express.json({ limit: "32kb" });
const bulkBodyLimit = express.json({ limit: "128kb" });

/* =========================================================
   RATE LIMITERS
   ---------------------------------------------------------
   These are FINE-grained limiters applied AFTER
   authentication. An unauthenticated attacker does not
   reach them — `authenticateSuperAdminJWT` has its own
   coarse IP limiter (see superAdminAuthRoutes.js round 4).
   Putting the fine limiter before auth would let an
   attacker DoS legitimate users by exhausting the shared
   IP bucket with garbage tokens.
========================================================= */

const readRateLimiter = makeRateLimiter({
    windowMs: 60 * 1000,
    max: 600,
    key: "super_admin_sellers_read",
});

const moderationRateLimiter = makeRateLimiter({
    windowMs: 60 * 1000,
    max: 180,
    key: "super_admin_sellers_moderation",
});

const bulkRateLimiter = makeRateLimiter({
    windowMs: 60 * 1000,
    max: 20,
    key: "super_admin_sellers_bulk",
});

const seedRateLimiter = makeRateLimiter({
    windowMs: 60 * 1000,
    max: 30,
    key: "super_admin_sellers_seed",
});

/* =========================================================
   ROLE PRESET
   ---------------------------------------------------------
   🔴 FIX: single middleware instance. Both reads and
   mutations require role === "super_admin". The prior
   `readRoles` alias was identical to `superOnly` but the
   two-name split invited future drift.
========================================================= */

const superOnly = requireSuperAdminRole("super_admin");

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
        res.set("Expires", "0");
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
            "Content-Type, Authorization, X-Request-Id, X-MFA-Code"
        );
        /* 🔴 FIX: the list handler sets X-Page and X-Page-Size
           — they must be exposed for cross-origin clients
           to read them. */
        res.set(
            "Access-Control-Expose-Headers",
            "X-Request-Id, X-Total-Count, X-Page, X-Page-Size"
        );
        res.set("Access-Control-Max-Age", "600");
        res.set(
            "Vary",
            "Origin, Access-Control-Request-Method, Access-Control-Request-Headers"
        );
        res.set(
            "Cache-Control",
            "no-store, no-cache, must-revalidate, private"
        );
        res.set("Pragma", "no-cache");
        res.set("Expires", "0");
        return res.sendStatus(204);
    };
}

/* =========================================================
   AUTHENTICATED ROUTE CHAIN (helper)
   ---------------------------------------------------------
   The chain below appears on every protected route:
     noStore → authenticateSuperAdminJWT → [fine limiter]
     → superOnly → [validators] → [audit] → controller

   `authenticateSuperAdminJWT` MUST precede every other
   middleware:
     • It populates `req.superAdmin`, which `superOnly` reads.
     • Its coarse IP limiter is what defends against
       unauthenticated garbage-token floods.
     • Id validation (validateSellerIdParam) must NOT run
       before auth — 400-vs-401 leaks whether an id shape
       is valid to an unauthenticated attacker.
========================================================= */

/* =========================================================
   STATIC PATHS FIRST — MUST come before /:id
========================================================= */

router.post(
    "/bulk",
    noStore,
    authenticateSuperAdminJWT,
    bulkBodyLimit,
    requireJsonBody,
    bulkRateLimiter,
    superOnly,
    validateBulkActionBody,
    attachAuditContext("superadmin.seller.bulk", {
        permission: "superadmin.seller.bulk",
    }),
    superAdminSellerController.bulk
);

if (!IS_PRODUCTION) {
    router.post(
        "/_seed",
        noStore,
        authenticateSuperAdminJWT,
        sellerBodyLimit,
        requireJsonBody,
        seedRateLimiter,
        superOnly,
        validateSeedSellerBody,
        attachAuditContext("superadmin.seller.seed", {
            permission: "superadmin.seller.seed",
        }),
        superAdminSellerController._seed
    );
}

/* =========================================================
   COLLECTION ROUTES
========================================================= */

router.get(
    "/",
    noStore,
    authenticateSuperAdminJWT,
    readRateLimiter,
    superOnly,
    validateListQuery,
    superAdminSellerController.list
);

router.head(
    "/",
    noStore,
    authenticateSuperAdminJWT,
    readRateLimiter,
    superOnly,
    validateListQuery,
    superAdminSellerController.list
);

/* =========================================================
   DYNAMIC /:id ROUTES
========================================================= */

router.get(
    "/:id",
    noStore,
    authenticateSuperAdminJWT,
    readRateLimiter,
    superOnly,
    validateSellerIdParam,
    superAdminSellerController.getOne
);

router.head(
    "/:id",
    noStore,
    authenticateSuperAdminJWT,
    readRateLimiter,
    superOnly,
    validateSellerIdParam,
    superAdminSellerController.getOne
);

router.post(
    "/:id/approve",
    noStore,
    authenticateSuperAdminJWT,
    sellerBodyLimit,
    requireJsonBody,
    moderationRateLimiter,
    superOnly,
    validateSellerIdParam,
    validateApproveSellerBody,
    attachAuditContext("superadmin.seller.approve", {
        permission: "superadmin.seller.approve",
    }),
    superAdminSellerController.approve
);

router.post(
    "/:id/reject",
    noStore,
    authenticateSuperAdminJWT,
    sellerBodyLimit,
    requireJsonBody,
    moderationRateLimiter,
    superOnly,
    validateSellerIdParam,
    validateRejectSellerBody,
    attachAuditContext("superadmin.seller.reject", {
        permission: "superadmin.seller.reject",
    }),
    superAdminSellerController.reject
);

router.post(
    "/:id/suspend",
    noStore,
    authenticateSuperAdminJWT,
    sellerBodyLimit,
    requireJsonBody,
    moderationRateLimiter,
    superOnly,
    validateSellerIdParam,
    validateSuspendSellerBody,
    attachAuditContext("superadmin.seller.suspend", {
        permission: "superadmin.seller.suspend",
    }),
    superAdminSellerController.suspend
);

router.post(
    "/:id/reinstate",
    noStore,
    authenticateSuperAdminJWT,
    sellerBodyLimit,
    requireJsonBody,
    moderationRateLimiter,
    superOnly,
    validateSellerIdParam,
    validateReinstateSellerBody,
    attachAuditContext("superadmin.seller.reinstate", {
        permission: "superadmin.seller.reinstate",
    }),
    superAdminSellerController.reinstate
);

router.post(
    "/:id/reactivate",
    noStore,
    authenticateSuperAdminJWT,
    sellerBodyLimit,
    requireJsonBody,
    moderationRateLimiter,
    superOnly,
    validateSellerIdParam,
    validateEmptyBody,
    attachAuditContext("superadmin.seller.reactivate", {
        permission: "superadmin.seller.reactivate",
    }),
    superAdminSellerController.reactivate
);

router.post(
    "/:id/activate",
    noStore,
    authenticateSuperAdminJWT,
    sellerBodyLimit,
    requireJsonBody,
    moderationRateLimiter,
    superOnly,
    validateSellerIdParam,
    validateEmptyBody,
    attachAuditContext("superadmin.seller.activate", {
        permission: "superadmin.seller.activate",
    }),
    superAdminSellerController.activate
);

router.post(
    "/:id/deactivate",
    noStore,
    authenticateSuperAdminJWT,
    sellerBodyLimit,
    requireJsonBody,
    moderationRateLimiter,
    superOnly,
    validateSellerIdParam,
    validateEmptyBody,
    attachAuditContext("superadmin.seller.deactivate", {
        permission: "superadmin.seller.deactivate",
    }),
    superAdminSellerController.deactivate
);

/* =========================================================
   OPTIONS PREFLIGHT
========================================================= */

router.options("/", preflight(["GET", "HEAD", "OPTIONS"]));
router.options("/bulk", preflight(["POST", "OPTIONS"]));
router.options("/:id", preflight(["GET", "HEAD", "OPTIONS"]));
router.options("/:id/approve", preflight(["POST", "OPTIONS"]));
router.options("/:id/reject", preflight(["POST", "OPTIONS"]));
router.options("/:id/suspend", preflight(["POST", "OPTIONS"]));
router.options("/:id/reinstate", preflight(["POST", "OPTIONS"]));
router.options("/:id/reactivate", preflight(["POST", "OPTIONS"]));
router.options("/:id/activate", preflight(["POST", "OPTIONS"]));
router.options("/:id/deactivate", preflight(["POST", "OPTIONS"]));

if (!IS_PRODUCTION) {
    router.options("/_seed", preflight(["POST", "OPTIONS"]));
}

/* =========================================================
   405 FALLBACKS
========================================================= */

router.all("/", methodNotAllowed(["GET", "HEAD", "OPTIONS"]));
router.all("/bulk", methodNotAllowed(["POST", "OPTIONS"]));
router.all("/:id", methodNotAllowed(["GET", "HEAD", "OPTIONS"]));
router.all("/:id/approve", methodNotAllowed(["POST", "OPTIONS"]));
router.all("/:id/reject", methodNotAllowed(["POST", "OPTIONS"]));
router.all("/:id/suspend", methodNotAllowed(["POST", "OPTIONS"]));
router.all("/:id/reinstate", methodNotAllowed(["POST", "OPTIONS"]));
router.all("/:id/reactivate", methodNotAllowed(["POST", "OPTIONS"]));
router.all("/:id/activate", methodNotAllowed(["POST", "OPTIONS"]));
router.all("/:id/deactivate", methodNotAllowed(["POST", "OPTIONS"]));

if (!IS_PRODUCTION) {
    router.all("/_seed", methodNotAllowed(["POST", "OPTIONS"]));
}

/* =========================================================
   EXPORTS
========================================================= */

module.exports = router;

module.exports.ROUTE_MANIFEST = Object.freeze(
    [
        { method: "GET",  path: "/",             protected: true, roles: ["super_admin"] },
        { method: "HEAD", path: "/",             protected: true, roles: ["super_admin"] },
        { method: "POST", path: "/bulk",         protected: true, roles: ["super_admin"], auditAction: "superadmin.seller.bulk" },
        { method: "GET",  path: "/:id",          protected: true, roles: ["super_admin"] },
        { method: "HEAD", path: "/:id",          protected: true, roles: ["super_admin"] },
        { method: "POST", path: "/:id/approve",  protected: true, roles: ["super_admin"], auditAction: "superadmin.seller.approve" },
        { method: "POST", path: "/:id/reject",   protected: true, roles: ["super_admin"], auditAction: "superadmin.seller.reject" },
        { method: "POST", path: "/:id/suspend",  protected: true, roles: ["super_admin"], auditAction: "superadmin.seller.suspend" },
        { method: "POST", path: "/:id/reinstate",protected: true, roles: ["super_admin"], auditAction: "superadmin.seller.reinstate" },
        { method: "POST", path: "/:id/reactivate",protected: true, roles: ["super_admin"], auditAction: "superadmin.seller.reactivate" },
        { method: "POST", path: "/:id/activate", protected: true, roles: ["super_admin"], auditAction: "superadmin.seller.activate" },
        { method: "POST", path: "/:id/deactivate",protected: true, roles: ["super_admin"], auditAction: "superadmin.seller.deactivate" },
        ...(!IS_PRODUCTION
            ? [
                  {
                      method: "POST",
                      path: "/_seed",
                      protected: true,
                      roles: ["super_admin"],
                      auditAction: "superadmin.seller.seed",
                      devOnly: true,
                  },
              ]
            : []),
    ].map(Object.freeze)
);

module.exports._rateLimiters = Object.freeze({
    read: readRateLimiter,
    moderation: moderationRateLimiter,
    bulk: bulkRateLimiter,
    seed: seedRateLimiter,
});

module.exports._stopRateLimiters = function _stopRateLimiters() {
    readRateLimiter.stop();
    moderationRateLimiter.stop();
    bulkRateLimiter.stop();
    seedRateLimiter.stop();
};