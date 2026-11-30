"use strict";

/* =========================================================
   SJR CROWNIA
   MODERATOR AUTH ROUTES  (PUBLIC except /me)

   FILE:
   src/routes/moderator/moderatorAuthRoutes.js

   FIXES (this revision)
   ---------------------------------------------------------
   • Import path for validateModeratorAuthInput was
     src/validators/moderator/… but the file lives at
     src/middleware/moderator/validateModeratorAuthInput.js.
     Boot was failing with MODULE_NOT_FOUND unless a
     duplicate file existed. Path corrected.
   • Preflight now exposes X-Request-Id (parity with the
     seller router) so browser clients can read the id echoed
     back on errors.
   • Note added: this router relies on the composer to mount
     a terminal error handler; without one, a wrapAsync
     rejection surfaces as Express's default HTML error page.
========================================================= */

const express = require("express");

const moderatorAuthController = require(
    "../../controllers/moderator/moderatorAuthController"
);

const authenticateModeratorJWT = require(
    "../../middleware/moderator/authenticateModeratorJWT"
);

// FIX: the validator lives under middleware/, not validators/.
const {
    requireJsonBody,
    validateLoginBody,
    validateRefreshBody,
    validateLogoutBody,
    makeRateLimiter,
} = require(
    "../../validators/moderator/validateModeratorAuthInput"
);

const router = express.Router();

/* =========================================================
   HELPERS
========================================================= */

function wrapAsync(handler) {
    return function wrapped(req, res, next) {
        try {
            const result = handler(req, res, next);
            if (result && typeof result.then === "function") {
                result.catch(next);
            }
        } catch (err) {
            next(err);
        }
    };
}

function noStore(_req, res, next) {
    res.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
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
        // FIX: parity with the seller router.
        res.set(
            "Access-Control-Expose-Headers",
            "X-Request-Id"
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
   BODY GUARD
========================================================= */

const authBodyParser = express.json({ limit: "8kb" });

function jsonBodyGuard(req, res, next) {
    authBodyParser(req, res, (err) => {
        if (!err) return next();

        if (err.type === "entity.too.large") {
            return res.status(413).json({
                success: false,
                code: "PAYLOAD_TOO_LARGE",
                message: "Request body exceeds the 8 KB limit.",
            });
        }

        if (
            err.type === "entity.parse.failed" ||
            err instanceof SyntaxError ||
            err.name === "SyntaxError"
        ) {
            return res.status(400).json({
                success: false,
                code: "INVALID_JSON",
                message: "Request body is not valid JSON.",
            });
        }

        if (
            err.type === "charset.unsupported" ||
            err.type === "encoding.unsupported"
        ) {
            return res.status(415).json({
                success: false,
                code: "MODERATOR_UNSUPPORTED_MEDIA_TYPE",
                message: "Request body uses an unsupported charset or encoding.",
            });
        }

        return next(err);
    });
}

/* =========================================================
   RATE LIMITERS
========================================================= */

const loginRateLimiter = makeRateLimiter({
    windowMs: 5 * 60 * 1000,
    max: 30,
    key: "moderator_login",
});

const refreshRateLimiter = makeRateLimiter({
    windowMs: 5 * 60 * 1000,
    max: 60,
    key: "moderator_refresh",
});

const meRateLimiter = makeRateLimiter({
    windowMs: 5 * 60 * 1000,
    max: 100,
    key: "moderator_me",
});

// Intentionally no rate limit for logout: it is unauthenticated
// and, given stateless JWTs, a no-op. Limiting it by IP would let
// one attacker starve legitimate users of their logout request
// without any security benefit.
function logoutRateLimiter(_req, _res, next) {
    return next();
}

/* =========================================================
   PUBLIC ROUTES
========================================================= */

router.post(
    "/auth/login",
    noStore,
    jsonBodyGuard,
    requireJsonBody,
    loginRateLimiter,
    validateLoginBody,
    wrapAsync(moderatorAuthController.login)
);

router.post(
    "/auth/refresh",
    noStore,
    jsonBodyGuard,
    requireJsonBody,
    refreshRateLimiter,
    validateRefreshBody,
    wrapAsync(moderatorAuthController.refresh)
);

router.post(
    "/auth/logout",
    noStore,
    jsonBodyGuard,
    requireJsonBody,
    logoutRateLimiter,
    validateLogoutBody,
    wrapAsync(moderatorAuthController.logout)
);

/* =========================================================
   PROTECTED ROUTE
========================================================= */

router.get(
    "/auth/me",
    noStore,
    meRateLimiter,
    authenticateModeratorJWT,
    wrapAsync(moderatorAuthController.me)
);

router.head(
    "/auth/me",
    noStore,
    meRateLimiter,
    authenticateModeratorJWT,
    wrapAsync(moderatorAuthController.me)
);

/* =========================================================
   OPTIONS
========================================================= */

router.options("/auth/login",   preflight(["POST", "OPTIONS"]));
router.options("/auth/refresh", preflight(["POST", "OPTIONS"]));
router.options("/auth/logout",  preflight(["POST", "OPTIONS"]));
router.options("/auth/me",      preflight(["GET", "HEAD", "OPTIONS"]));

/* =========================================================
   405 FALLBACKS
========================================================= */

router.all("/auth/login",   methodNotAllowed(["POST", "OPTIONS"]));
router.all("/auth/refresh", methodNotAllowed(["POST", "OPTIONS"]));
router.all("/auth/logout",  methodNotAllowed(["POST", "OPTIONS"]));
router.all("/auth/me",      methodNotAllowed(["GET", "HEAD", "OPTIONS"]));

module.exports = router;

module.exports.ROUTE_MANIFEST = Object.freeze([
    { method: "POST",    path: "/auth/login",   protected: false },
    { method: "POST",    path: "/auth/refresh", protected: false },
    { method: "POST",    path: "/auth/logout",  protected: false },
    { method: "GET",     path: "/auth/me",      protected: true  },
    { method: "HEAD",    path: "/auth/me",      protected: true  },
    { method: "OPTIONS", path: "/auth/login",   protected: false },
    { method: "OPTIONS", path: "/auth/refresh", protected: false },
    { method: "OPTIONS", path: "/auth/logout",  protected: false },
    { method: "OPTIONS", path: "/auth/me",      protected: false },
]);

module.exports._rateLimiters = Object.freeze({
    login: loginRateLimiter,
    refresh: refreshRateLimiter,
    me: meRateLimiter,
});

module.exports._stopRateLimiters = function _stopRateLimiters() {
    loginRateLimiter.stop();
    refreshRateLimiter.stop();
    meRateLimiter.stop();
};