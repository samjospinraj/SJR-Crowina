"use strict";

/* =========================================================
   SJR CROWNIA
   MODERATOR SELLER ROUTES

   FILE:
   src/routes/moderator/moderatorSellerRoutes.js

   FIXES (this revision)
   ---------------------------------------------------------
   • Added authenticateModeratorJWT directly to the router.
     Previously, req.moderator was missing (no_principal_context)
     because the JWT middleware was not running before the
     role gate.
   • Fixed auditModeratorAction import path. It was pointing
     to ../../validators/moderator/ but the file lives at
     ../../middleware/moderator/.
   • Restored dual-envelope compatibility. req.moderator
     handles the role gate; req.admin (aliased in the auth
     middleware) handles the controller logic.
========================================================= */

const express = require("express");

// 1. Auth & Controllers
const authenticateModeratorJWT = require(
    "../../middleware/moderator/authenticateModeratorJWT"
);

const moderatorSellerController = require(
    "../../controllers/moderator/moderatorSellerController"
);

// 2. Role & Permissions
const requireModeratorRole = require(
    "../../validators/moderator/auth/requireModeratorRole"
);

// 3. Audit Middleware (FIXED IMPORT PATH)
const auditModeratorAction = require(
    "../../validators/moderator/auditModeratorAction"
);

// 4. Validators
const {
    requireJsonBody,
    validateSellerIdParam,
    validateEmptyBody,
    validateRejectSellerBody,
    validateSuspendSellerBody,
    validateListQuery,
    requireSellerPermission,
    makeRateLimiter,
} = require(
    "../../validators/moderator/seller/validateModeratorSellerInput"
);

const router = express.Router();

/* =========================================================
   GLOBAL MIDDLEWARE FOR THIS ROUTER
   ---------------------------------------------------------
   Apply JWT auth to EVERY route in this file.
   This guarantees req.moderator exists before any role or
   permission gates run.
========================================================= */

router.use(authenticateModeratorJWT);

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
    key: "moderator_seller_moderation",
});

const readRateLimiter = makeRateLimiter({
    windowMs: 60 * 1000,
    max: 600,
    key: "moderator_seller_read",
});

/* =========================================================
   ROLE & PERMISSION PRESETS
========================================================= */

const modRoles = requireModeratorRole("moderator");

const canView       = requireSellerPermission("view");
const canApprove    = requireSellerPermission("approve");
const canReject     = requireSellerPermission("reject");
const canSuspend    = requireSellerPermission("suspend");
const canReactivate = requireSellerPermission("reactivate");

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
    return function methodNotAllowedHandler(req, res, next) {
        noStore(req, res, function afterNoStore() {
            res.set("Allow", allow);
            return res.status(405).json({
                success: false,
                code: "METHOD_NOT_ALLOWED",
                message: `Method not allowed. Allowed: ${allow}.`,
            });
        });
    };
}

function preflight(allowedMethods) {
    const allow = allowedMethods.join(", ");
    return function preflightHandler(req, res, next) {
        noStore(req, res, function afterNoStore() {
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
        });
    };
}

/* =========================================================
   COLLECTION ROUTES
========================================================= */

router.get(
    "/sellers",
    noStore,
    modRoles,
    readRateLimiter,
    canView,
    validateListQuery,
    moderatorSellerController.list
);

/* =========================================================
   DYNAMIC /:id ROUTES
========================================================= */

router.get(
    "/sellers/:id",
    noStore,
    modRoles,
    readRateLimiter,
    canView,
    validateSellerIdParam,
    moderatorSellerController.getOne
);

/* -----------------------------------------
   POST /sellers/:id/approve
----------------------------------------- */
router.post(
    "/sellers/:id/approve",
    noStore,
    sellerBodyLimit,
    modRoles,
    moderationRateLimiter,
    canApprove,
    requireJsonBody,
    validateSellerIdParam,
    auditModeratorAction({
        action: "seller.approve",
        target_type: "seller",
        target_from_params: "id",
        permission_used: "seller.approve",
    }),
    validateEmptyBody,
    moderatorSellerController.approve
);

/* -----------------------------------------
   POST /sellers/:id/reject
----------------------------------------- */
router.post(
    "/sellers/:id/reject",
    noStore,
    sellerBodyLimit,
    modRoles,
    moderationRateLimiter,
    canReject,
    requireJsonBody,
    validateSellerIdParam,
    auditModeratorAction({
        action: "seller.reject",
        target_type: "seller",
        target_from_params: "id",
        permission_used: "seller.reject",
    }),
    validateRejectSellerBody,
    moderatorSellerController.reject
);

/* -----------------------------------------
   POST /sellers/:id/suspend
----------------------------------------- */
router.post(
    "/sellers/:id/suspend",
    noStore,
    sellerBodyLimit,
    modRoles,
    moderationRateLimiter,
    canSuspend,
    requireJsonBody,
    validateSellerIdParam,
    auditModeratorAction({
        action: "seller.suspend",
        target_type: "seller",
        target_from_params: "id",
        permission_used: "seller.suspend",
    }),
    validateSuspendSellerBody,
    moderatorSellerController.suspend
);

/* -----------------------------------------
   POST /sellers/:id/reactivate
----------------------------------------- */
router.post(
    "/sellers/:id/reactivate",
    noStore,
    sellerBodyLimit,
    modRoles,
    moderationRateLimiter,
    canReactivate,
    requireJsonBody,
    validateSellerIdParam,
    auditModeratorAction({
        action: "seller.reactivate",
        target_type: "seller",
        target_from_params: "id",
        permission_used: "seller.reactivate",
    }),
    validateEmptyBody,
    moderatorSellerController.reactivate
);

/* =========================================================
   HEAD MIRRORS
========================================================= */

router.head(
    "/sellers",
    noStore,
    modRoles,
    readRateLimiter,
    canView,
    validateListQuery,
    moderatorSellerController.list
);

router.head(
    "/sellers/:id",
    noStore,
    modRoles,
    readRateLimiter,
    canView,
    validateSellerIdParam,
    moderatorSellerController.getOne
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

/* =========================================================
   405 FALLBACKS
========================================================= */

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
        { method: "GET",  path: "/sellers",                protected: true, roles: ["moderator"], permission: "seller.view" },
        { method: "HEAD", path: "/sellers",                protected: true, roles: ["moderator"], permission: "seller.view" },
        { method: "GET",  path: "/sellers/:id",            protected: true, roles: ["moderator"], permission: "seller.view" },
        { method: "HEAD", path: "/sellers/:id",            protected: true, roles: ["moderator"], permission: "seller.view" },
        { method: "POST", path: "/sellers/:id/approve",    protected: true, roles: ["moderator"], permission: "seller.approve" },
        { method: "POST", path: "/sellers/:id/reject",     protected: true, roles: ["moderator"], permission: "seller.reject" },
        { method: "POST", path: "/sellers/:id/suspend",    protected: true, roles: ["moderator"], permission: "seller.suspend" },
        { method: "POST", path: "/sellers/:id/reactivate", protected: true, roles: ["moderator"], permission: "seller.reactivate" },
    ].map(Object.freeze)
);

module.exports._rateLimiters = Object.freeze({
    moderation: moderationRateLimiter,
    read: readRateLimiter,
});

module.exports._stopRateLimiters = function _stopRateLimiters() {
    moderationRateLimiter.stop();
    readRateLimiter.stop();
};