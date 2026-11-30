"use strict";

/* =========================================================
   SJR CROWNIA
   ADMIN AUTH ROUTES  (PUBLIC except /me)

   FILE:
   src/routes/admin/adminAuthRoutes.js

   FIXES IN THIS REVISION (round 2)
   ---------------------------------------------------------
   • 🔴 FIX (rate limiter ordering): `loginRateLimiter` /
     `refreshRateLimiter` now run BEFORE `jsonBodyGuard` and
     `requireJsonBody`. A client flooding the endpoint with
     malformed JSON (or oversized payloads) is throttled
     before its body is parsed, and — critically — every
     syntactically invalid request still consumes a quota
     slot, which is what brute-force protection needs.
   • 🔴 FIX (8 KB cap): `jsonBodyGuard` now performs an
     explicit `Content-Length` pre-check before invoking
     `express.json()`. When the app has a global
     `express.json()` mounted before this router, the route-
     level parser is a no-op (body-parser skips if
     `req._body` is set), so the per-route limit was never
     enforced. The pre-check closes that gap.
   • 🔴 FIX (load safety): each `makeRateLimiter({...})` call
     is wrapped in `safeMakeRateLimiter()`. If the
     implementation throws synchronously (bad option, missing
     store), the route falls back to a passthrough limiter
     instead of crashing module load.
   • 🔴 FIX (async auth safety): `authenticateAdminJWT` is
     now wrapped in `wrapAsync`, matching every controller
     handler. If the auth middleware is ever declared
     `async` and rejects, the error reaches the Express
     error handler instead of hanging the request.
   • retained from round 1:
     - defensive `makeRateLimiter` resolution
     - route-level 8 KB body parser + JSON error shim
     - explicit OPTIONS preflight handlers
     - 405 fallbacks per path
     - `_rateLimiters` / `_stopRateLimiters` test exports
     - `ROUTE_MANIFEST`
========================================================= */

const express = require("express");

const adminAuthController = require(
    "../../controllers/admin/adminAuthController"
);

const authenticateAdminJWT = require(
    "../../middleware/admin/authenticateAdminJWT"
);

const adminAuthInput = require(
    "../../middleware/admin/validateAdminAuthInput"
);

const {
    requireJsonBody,
    validateLoginBody,
    validateRefreshBody,
    validateLogoutBody,
} = adminAuthInput;

/* =========================================================
   ROUTER INSTANCE
========================================================= */

const router = express.Router();

/* =========================================================
   DEFENSIVE makeRateLimiter RESOLUTION
   ---------------------------------------------------------
   If the middleware module does not export a callable
   `makeRateLimiter`, we degrade gracefully (passthrough)
   instead of crashing at require() time.
========================================================= */

const rawMakeRateLimiter = adminAuthInput.makeRateLimiter;

const hasMakeRateLimiter =
    typeof rawMakeRateLimiter === "function";

const makeRateLimiter = hasMakeRateLimiter
    ? rawMakeRateLimiter
    : function passthroughRateLimiter(_options = {}) {
          const noop = function passthrough(_req, _res, next) {
              return next();
          };
          noop.stop = function stop() {};
          return noop;
      };

if (!hasMakeRateLimiter) {
    // eslint-disable-next-line no-console
    console.warn(
        "[ADMIN_AUTH_ROUTES] makeRateLimiter is not exported by " +
            "src/middleware/admin/validateAdminAuthInput.js — " +
            "rate limiting is DISABLED for /auth/* until fixed. " +
            "Expected export: module.exports.makeRateLimiter = ..."
    );
}

/* Wrap each factory call so a throwing implementation
   cannot break module load. */
function safeMakeRateLimiter(opts) {
    try {
        const limiter = makeRateLimiter(opts);
        if (typeof limiter === "function") return limiter;
        // eslint-disable-next-line no-console
        console.warn(
            "[ADMIN_AUTH_ROUTES] makeRateLimiter returned a non-function " +
                "value — falling back to passthrough for key:",
            opts && opts.key
        );
    } catch (err) {
        // eslint-disable-next-line no-console
        console.warn(
            "[ADMIN_AUTH_ROUTES] makeRateLimiter threw — falling back " +
                "to passthrough for key:",
            opts && opts.key,
            err && err.message
        );
    }
    const noop = function passthrough(_req, _res, next) {
        return next();
    };
    noop.stop = function stop() {};
    return noop;
}

/* =========================================================
   SMALL HELPERS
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
            "Content-Type, Authorization"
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
   ROUTE-LEVEL BODY SIZE CAP + JSON PARSE-ERROR SHIM
   ---------------------------------------------------------
   The Content-Length pre-check runs before body-parser so
   the 8 KB cap is enforced even when a global
   `express.json()` already parsed the body upstream
   (`req._body` is set in that case and body-parser would
   skip — silently bypassing the route-level limit).
========================================================= */

const MAX_BODY_BYTES = 8 * 1024;
const authBodyParser = express.json({ limit: "8kb" });

function sendPayloadTooLarge(res) {
    res.set(
        "Cache-Control",
        "no-store, no-cache, must-revalidate, private"
    );
    res.set("Pragma", "no-cache");
    return res.status(413).json({
        success: false,
        code: "PAYLOAD_TOO_LARGE",
        message: "Request body exceeds the 8 KB limit.",
    });
}

function jsonBodyGuard(req, res, next) {
    /* 1) Pre-check declared Content-Length so the cap works
          whether or not body-parser actually runs. */
    const declaredRaw = req.headers?.["content-length"];
    if (declaredRaw !== undefined) {
        const declared = Number(declaredRaw);
        if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
            return sendPayloadTooLarge(res);
        }
    }

    /* 2) Let body-parser handle the actual parse + its own
          error taxonomy. */
    try {
        authBodyParser(req, res, (err) => {
            if (!err) return next();

            if (err.type === "entity.too.large") {
                return sendPayloadTooLarge(res);
            }

            if (
                err.type === "entity.parse.failed" ||
                err instanceof SyntaxError ||
                err.name === "SyntaxError"
            ) {
                res.set(
                    "Cache-Control",
                    "no-store, no-cache, must-revalidate, private"
                );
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
                res.set(
                    "Cache-Control",
                    "no-store, no-cache, must-revalidate, private"
                );
                return res.status(415).json({
                    success: false,
                    code: "ADMIN_UNSUPPORTED_MEDIA_TYPE",
                    message:
                        "Request body uses an unsupported charset or encoding.",
                });
            }

            return next(err);
        });
    } catch (err) {
        return next(err);
    }
}

/* =========================================================
   RATE LIMITERS
========================================================= */

const loginRateLimiter = safeMakeRateLimiter({
    windowMs: 5 * 60 * 1000,
    max: 30,
    key: "admin_login",
});

const refreshRateLimiter = safeMakeRateLimiter({
    windowMs: 5 * 60 * 1000,
    max: 60,
    key: "admin_refresh",
});

const meRateLimiter = safeMakeRateLimiter({
    windowMs: 5 * 60 * 1000,
    max: 100,
    key: "admin_me",
});

/* Logout is intentionally unthrottled — the operation is
   cheap and idempotent, and throttling it can lock a user
   out of clearing their own session. If you want to protect
   it anyway, replace the next line with
   `safeMakeRateLimiter({ windowMs: 5*60*1000, max: 120, key: "admin_logout" })`. */
function logoutRateLimiter(_req, _res, next) {
    return next();
}

/* =========================================================
   PUBLIC ROUTES
   ---------------------------------------------------------
   Order is important:
     1. noStore            — headers on every response
     2. <rate limiter>     — count BEFORE parsing anything
     3. jsonBodyGuard      — 8 KB cap + JSON parse errors
     4. requireJsonBody    — Content-Type / shape check
     5. <body validator>   — field-level validation
     6. controller
========================================================= */

router.post(
    "/auth/login",
    noStore,
    loginRateLimiter,
    jsonBodyGuard,
    requireJsonBody,
    validateLoginBody,
    wrapAsync(adminAuthController.login)
);

router.post(
    "/auth/refresh",
    noStore,
    refreshRateLimiter,
    jsonBodyGuard,
    requireJsonBody,
    validateRefreshBody,
    wrapAsync(adminAuthController.refresh)
);

router.post(
    "/auth/logout",
    noStore,
    logoutRateLimiter,
    jsonBodyGuard,
    requireJsonBody,
    validateLogoutBody,
    wrapAsync(adminAuthController.logout)
);

/* =========================================================
   PROTECTED ROUTE
========================================================= */

router.get(
    "/auth/me",
    noStore,
    meRateLimiter,
    wrapAsync(authenticateAdminJWT),
    wrapAsync(adminAuthController.me)
);

router.head(
    "/auth/me",
    noStore,
    meRateLimiter,
    wrapAsync(authenticateAdminJWT),
    wrapAsync(adminAuthController.me)
);

/* =========================================================
   OPTIONS PREFLIGHT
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

/* =========================================================
   EXPORTS FOR TESTS / DOCS
========================================================= */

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
    for (const limiter of [
        loginRateLimiter,
        refreshRateLimiter,
        meRateLimiter,
    ]) {
        if (limiter && typeof limiter.stop === "function") {
            try {
                limiter.stop();
            } catch {
                /* best-effort shutdown */
            }
        }
    }
};