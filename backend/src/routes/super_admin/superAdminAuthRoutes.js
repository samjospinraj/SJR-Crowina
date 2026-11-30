"use strict";

/* =========================================================
   SJR CROWNIA
   SUPER ADMIN AUTH ROUTES

   FILE:
   src/routes/super_admin/superAdminAuthRoutes.js

   FIXES IN THIS REVISION (round 7)
   ---------------------------------------------------------
   • 🔴 ADDED: POST /auth/change-password now also runs
     requireSuperAdminRole() between authenticateSuperAdminJWT
     and rateLimiters.changePassword. Today only super-admins
     hold a token issued by this service, so the check is
     defense-in-depth; but it keeps the change-password
     pipeline consistent with /auth/recovery/rotate and the
     seller/category trees.

   • 🔴 ADDED: coarseChangePasswordLimit — a dedicated
     pre-auth coarse limiter (30/hour per IP). If the
     fine-layer factory falls back to passthroughs (older
     validator), a stolen bearer token can still not be
     used to spray current-password guesses without hitting
     an IP-level wall.

   • 🔴 FIX: _rateLimiters now exposes BOTH the coarse and
     the fine limiters, so tests can stop() every store and
     inspect the fine-layer counters. Previously only the
     coarse layer and the two ad-hoc limiters were
     exported.

   • 🔴 FIX: _stopRateLimiters() now also stops
     coarseChangePasswordLimit.

   • 🆕 ADDED: ROUTE_MANIFEST / preflight / 405 fallback
     for /auth/change-password (already present in round 6,
     reconfirmed).

   • 🔴 FIX: defensive helper resolution no longer crashes
     at boot when validateSuperAdminAuthInput.js does not
     export one or more of:
        makeRateLimiter, makeSuperAdminAuthRateLimiter,
        validateChangePasswordBody
     Missing helpers are replaced by safe passthroughs and
     a single WARN is logged at boot.

   NOTE ON require() PATHS
   ---------------------------------------------------------
   `requireSuperAdminRole` and the validator bundle are
   required from `../../validators/super_admin/...`. If your
   repo actually places them under `../../middleware/super_admin/...`,
   change the two require() lines below. The route file
   itself does not care which directory they live in.

   NOTE ON MOUNT ORDER
   ---------------------------------------------------------
   This router is PUBLIC for /auth/login, /auth/recovery,
   /auth/refresh, /auth/mfa/*. It MUST be mounted at
   /api/super-admin WITHOUT any broad auth middleware in
   front of it (see app.js). If app.js mounts a protected
   router at the bare /api/super-admin prefix, this router
   never runs and /auth/login returns
   SUPER_ADMIN_TOKEN_MISSING.
========================================================= */

const express = require("express");

const superAdminAuthController = require(
    "../../controllers/super_admin/superAdminAuthController"
);

const authenticateSuperAdminJWT = require(
    "../../middleware/super_admin/authenticateSuperAdminJWT"
);

const requireSuperAdminRole = require(
    "../../validators/super_admin/auth/requireSuperAdminRole"
);

const superAdminAuthInput = require(
    "../../validators/super_admin/validateSuperAdminAuthInput"
);

/* =========================================================
   CANONICAL MEMORY STORE
========================================================= */

let canonicalMakeMemoryStore = null;
try {
    canonicalMakeMemoryStore = require(
        "../../validators/super_admin/rateLimitStore"
    ).makeMemoryStore;
} catch {
    canonicalMakeMemoryStore = null;
}

function minimalMakeMemoryStore() {
    const map = new Map();
    return {
        get: (k) => map.get(k),
        has: (k) => map.has(k),
        set: (k, v) => map.set(k, v),
        delete: (k) => map.delete(k),
        reset: () => map.clear(),
        keys: () => map.keys(),
        entries: () => map.entries(),
        size: () => map.size,
        stats: () => ({ size: map.size }),
        stop: () => map.clear(),
        stopSweep: () => {},
        [Symbol.iterator]: () => map.entries(),
    };
}

const makeMemoryStore =
    typeof canonicalMakeMemoryStore === "function"
        ? canonicalMakeMemoryStore
        : minimalMakeMemoryStore;

/* =========================================================
   DEFENSIVE HELPER RESOLUTION
========================================================= */

const {
    requireJsonBody,
    validateLoginBody,
    validateRecoveryBody,
    validateRefreshBody,
    validateLogoutBody,
    validateMfaEnrollBody,
    validateMfaConfirmBody,
    validateChangePasswordBody,
} = superAdminAuthInput;

function createPassthroughLimiterFactory() {
    return function passthroughRateLimiter(_options = {}) {
        const noop = function passthrough(_req, _res, next) {
            return next();
        };
        noop.stop = function stop() {};
        return noop;
    };
}

const hasRateLimiter =
    typeof superAdminAuthInput.makeRateLimiter === "function";
const hasAuthRateLimiter =
    typeof superAdminAuthInput.makeSuperAdminAuthRateLimiter === "function";
const hasValidateChangePasswordBody =
    typeof validateChangePasswordBody === "function";

const makeRateLimiter = hasRateLimiter
    ? superAdminAuthInput.makeRateLimiter
    : createPassthroughLimiterFactory();

const makeSuperAdminAuthRateLimiter = hasAuthRateLimiter
    ? superAdminAuthInput.makeSuperAdminAuthRateLimiter
    : function makeSuperAdminAuthRateLimiterFallback() {
          const passthrough = createPassthroughLimiterFactory();
          return {
              login: passthrough(),
              recovery: passthrough(),
              refresh: passthrough(),
              mfa: passthrough(),
              changePassword: passthrough(),
          };
      };

if (!hasRateLimiter || !hasAuthRateLimiter) {
    // eslint-disable-next-line no-console
    console.warn(
        "[SUPER_ADMIN_AUTH_ROUTES] One or more rate-limit helpers " +
            "are missing from src/validators/super_admin/validateSuperAdminAuthInput.js — " +
            `makeRateLimiter=${typeof superAdminAuthInput.makeRateLimiter}, ` +
            `makeSuperAdminAuthRateLimiter=${typeof superAdminAuthInput.makeSuperAdminAuthRateLimiter}. ` +
            "Rate limiting is DISABLED for /api/super-admin/auth/* until fixed."
    );
}

if (!hasValidateChangePasswordBody) {
    // eslint-disable-next-line no-console
    console.warn(
        "[SUPER_ADMIN_AUTH_ROUTES] validateChangePasswordBody is not exported from " +
            "src/validators/super_admin/validateSuperAdminAuthInput.js. " +
            "POST /auth/change-password will be mounted WITHOUT body validation — " +
            "the controller and service still validate, but the middleware layer is skipped."
    );
}

/* Fail fast if a controller method is missing. */
function assertControllerMethod(name) {
    const fn = superAdminAuthController && superAdminAuthController[name];
    if (typeof fn !== "function") {
        throw new Error(
            `[superAdminAuthRoutes] superAdminAuthController.${name} is not a function.`
        );
    }
    return fn;
}

const ctrl = Object.freeze({
    login:                assertControllerMethod("login"),
    recoveryLogin:        assertControllerMethod("recoveryLogin"),
    refresh:              assertControllerMethod("refresh"),
    logout:               assertControllerMethod("logout"),
    me:                   assertControllerMethod("me"),
    enrollMfa:            assertControllerMethod("enrollMfa"),
    confirmMfaEnrollment: assertControllerMethod("confirmMfaEnrollment"),
    rotateRecoveryKey:    assertControllerMethod("rotateRecoveryKey"),
    changePassword:       assertControllerMethod("changePassword"),
});

const router = express.Router();

/* =========================================================
   HELPERS
========================================================= */

function wrapAsync(handler) {
    return function wrapped(req, res, next) {
        let settled = false;
        const done = (err) => {
            if (settled) return;
            settled = true;
            if (res && res.headersSent) return;
            next(err);
        };
        try {
            const result = handler(req, res, done);
            if (result && typeof result.then === "function") {
                result.catch(done);
            }
        } catch (err) {
            done(err);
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
            "Content-Type, Authorization"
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
                code: "SUPER_ADMIN_UNSUPPORTED_MEDIA_TYPE",
                message: "Request body uses an unsupported charset or encoding.",
            });
        }

        return next(err);
    });
}

/* =========================================================
   RATE LIMITERS
========================================================= */

function makeCoarseRateLimiter(prefix, windowMs, max) {
    const store = makeMemoryStore();
    return makeRateLimiter({
        windowMs,
        max,
        keyPrefix: prefix,
        store,
        keyGenerator: (req) => {
            const ip =
                (typeof req.ip === "string" && req.ip) ||
                req.socket?.remoteAddress ||
                "unknown";
            return `${prefix}:${ip}`;
        },
    });
}

const coarseLoginLimit = makeCoarseRateLimiter(
    "sa:login:coarse",
    10 * 60 * 1000,
    30
);
const coarseRecoveryLimit = makeCoarseRateLimiter(
    "sa:recovery:coarse",
    60 * 60 * 1000,
    15
);
const coarseMfaLimit = makeCoarseRateLimiter(
    "sa:mfa:coarse",
    10 * 60 * 1000,
    30
);
const coarseRefreshLimit = makeCoarseRateLimiter(
    "sa:refresh:coarse",
    5 * 60 * 1000,
    120
);

/* Pre-auth coarse limiter for authenticated routes. */
const coarseAuthenticatedLimit = makeCoarseRateLimiter(
    "sa:authenticated:coarse",
    5 * 60 * 1000,
    300
);

/* 🔴 Dedicated coarse limiter for /auth/change-password so
   IP-level throttling exists even when the fine-layer
   factory falls back to passthroughs. */
const coarseChangePasswordLimit = makeCoarseRateLimiter(
    "sa:chpwd:coarse",
    60 * 60 * 1000,
    30
);

/* Fine layer. */
const rateLimiters = makeSuperAdminAuthRateLimiter({
    login:    { windowMs: 10 * 60 * 1000, max: 10, keyPrefix: "sa:login" },
    recovery: { windowMs: 60 * 60 * 1000, max: 5,  keyPrefix: "sa:recovery" },
    refresh:  { windowMs: 5  * 60 * 1000, max: 60, keyPrefix: "sa:refresh" },
    mfa:      { windowMs: 10 * 60 * 1000, max: 10, keyPrefix: "sa:mfa" },
    changePassword: {
        windowMs: 60 * 60 * 1000,
        max: 10,
        keyPrefix: "sa:chpwd",
    },
});

/* Dedicated limiter for /auth/recovery/rotate. */
const recoveryRotateRateLimiter = (() => {
    const store = makeMemoryStore();
    return makeRateLimiter({
        windowMs: 30 * 60 * 1000,
        max: 5,
        keyPrefix: "sa:recovery-rotate",
        store,
        keyGenerator: (req) => {
            const sub = req.superAdmin?.uuid || "anon";
            return `sa:recovery-rotate:${sub}`;
        },
    });
})();

/* /auth/me limiter (mounted after auth). */
const meRateLimiter = (() => {
    const store = makeMemoryStore();
    return makeRateLimiter({
        windowMs: 5 * 60 * 1000,
        max: 100,
        keyPrefix: "sa:me",
        store,
        keyGenerator: (req) => {
            const ip =
                (typeof req.ip === "string" && req.ip) ||
                req.socket?.remoteAddress ||
                "unknown";
            const sub = req.superAdmin?.uuid || "anon";
            return `sa:me:${ip}:${sub}`;
        },
    });
})();

/* =========================================================
   PUBLIC ROUTES
========================================================= */

router.post(
    "/auth/login",
    noStore,
    coarseLoginLimit,
    jsonBodyGuard,
    requireJsonBody,
    rateLimiters.login,
    validateLoginBody,
    wrapAsync(ctrl.login)
);

router.post(
    "/auth/recovery",
    noStore,
    coarseRecoveryLimit,
    jsonBodyGuard,
    requireJsonBody,
    rateLimiters.recovery,
    validateRecoveryBody,
    wrapAsync(ctrl.recoveryLogin)
);

router.post(
    "/auth/refresh",
    noStore,
    coarseRefreshLimit,
    jsonBodyGuard,
    requireJsonBody,
    rateLimiters.refresh,
    validateRefreshBody,
    wrapAsync(ctrl.refresh)
);

/* =========================================================
   MFA ENROLLMENT
========================================================= */

router.post(
    "/auth/mfa/enroll",
    noStore,
    coarseMfaLimit,
    jsonBodyGuard,
    requireJsonBody,
    rateLimiters.mfa,
    validateMfaEnrollBody,
    wrapAsync(ctrl.enrollMfa)
);

router.post(
    "/auth/mfa/confirm",
    noStore,
    coarseMfaLimit,
    jsonBodyGuard,
    requireJsonBody,
    rateLimiters.mfa,
    validateMfaConfirmBody,
    wrapAsync(ctrl.confirmMfaEnrollment)
);

/* =========================================================
   AUTHENTICATED ROUTES
   ---------------------------------------------------------
   coarseAuthenticatedLimit runs BEFORE
   authenticateSuperAdminJWT so garbage tokens are
   throttled at the IP layer.
========================================================= */

router.post(
    "/auth/logout",
    noStore,
    coarseAuthenticatedLimit,
    jsonBodyGuard,
    authenticateSuperAdminJWT,
    validateLogoutBody,
    wrapAsync(ctrl.logout)
);

router.get(
    "/auth/me",
    noStore,
    coarseAuthenticatedLimit,
    authenticateSuperAdminJWT,
    meRateLimiter,
    wrapAsync(ctrl.me)
);

router.head(
    "/auth/me",
    noStore,
    coarseAuthenticatedLimit,
    authenticateSuperAdminJWT,
    meRateLimiter,
    wrapAsync(ctrl.me)
);

router.post(
    "/auth/recovery/rotate",
    noStore,
    coarseAuthenticatedLimit,
    authenticateSuperAdminJWT,
    requireSuperAdminRole(),
    recoveryRotateRateLimiter,
    wrapAsync(ctrl.rotateRecoveryKey)
);

/* Change password. Two coarse throttles run before auth
   so a stolen bearer token cannot spray current-password
   guesses at the IP layer. requireSuperAdminRole() keeps
   the pipeline consistent with /auth/recovery/rotate. */
const changePasswordPipeline = [
    noStore,
    coarseAuthenticatedLimit,
    coarseChangePasswordLimit,
    jsonBodyGuard,
    authenticateSuperAdminJWT,
    requireSuperAdminRole(),
    rateLimiters.changePassword,
];
if (hasValidateChangePasswordBody) {
    changePasswordPipeline.push(validateChangePasswordBody);
}
changePasswordPipeline.push(wrapAsync(ctrl.changePassword));

router.post("/auth/change-password", ...changePasswordPipeline);

/* =========================================================
   OPTIONS (usually handled upstream by cors())
========================================================= */

router.options("/auth/login",           preflight(["POST", "OPTIONS"]));
router.options("/auth/recovery",        preflight(["POST", "OPTIONS"]));
router.options("/auth/refresh",         preflight(["POST", "OPTIONS"]));
router.options("/auth/logout",          preflight(["POST", "OPTIONS"]));
router.options("/auth/me",              preflight(["GET", "HEAD", "OPTIONS"]));
router.options("/auth/mfa/enroll",      preflight(["POST", "OPTIONS"]));
router.options("/auth/mfa/confirm",     preflight(["POST", "OPTIONS"]));
router.options("/auth/recovery/rotate", preflight(["POST", "OPTIONS"]));
router.options("/auth/change-password", preflight(["POST", "OPTIONS"]));

/* =========================================================
   405 FALLBACKS
========================================================= */

router.all("/auth/login",           methodNotAllowed(["POST", "OPTIONS"]));
router.all("/auth/recovery",        methodNotAllowed(["POST", "OPTIONS"]));
router.all("/auth/refresh",         methodNotAllowed(["POST", "OPTIONS"]));
router.all("/auth/logout",          methodNotAllowed(["POST", "OPTIONS"]));
router.all("/auth/me",              methodNotAllowed(["GET", "HEAD", "OPTIONS"]));
router.all("/auth/mfa/enroll",      methodNotAllowed(["POST", "OPTIONS"]));
router.all("/auth/mfa/confirm",     methodNotAllowed(["POST", "OPTIONS"]));
router.all("/auth/recovery/rotate", methodNotAllowed(["POST", "OPTIONS"]));
router.all("/auth/change-password", methodNotAllowed(["POST", "OPTIONS"]));

/* =========================================================
   EXPORTS
========================================================= */

module.exports = router;

const freezeEntry = (e) => Object.freeze({ ...e });
module.exports.ROUTE_MANIFEST = Object.freeze([
    freezeEntry({ method: "POST",    path: "/auth/login",           protected: false }),
    freezeEntry({ method: "POST",    path: "/auth/recovery",        protected: false }),
    freezeEntry({ method: "POST",    path: "/auth/refresh",         protected: false }),
    freezeEntry({ method: "POST",    path: "/auth/mfa/enroll",      protected: false }),
    freezeEntry({ method: "POST",    path: "/auth/mfa/confirm",     protected: false }),
    freezeEntry({ method: "POST",    path: "/auth/logout",          protected: true  }),
    freezeEntry({ method: "GET",     path: "/auth/me",              protected: true  }),
    freezeEntry({ method: "HEAD",    path: "/auth/me",              protected: true  }),
    freezeEntry({ method: "POST",    path: "/auth/recovery/rotate", protected: true  }),
    freezeEntry({ method: "POST",    path: "/auth/change-password", protected: true  }),
    freezeEntry({ method: "OPTIONS", path: "/auth/login",           protected: false }),
    freezeEntry({ method: "OPTIONS", path: "/auth/recovery",        protected: false }),
    freezeEntry({ method: "OPTIONS", path: "/auth/refresh",         protected: false }),
    freezeEntry({ method: "OPTIONS", path: "/auth/mfa/enroll",      protected: false }),
    freezeEntry({ method: "OPTIONS", path: "/auth/mfa/confirm",     protected: false }),
    freezeEntry({ method: "OPTIONS", path: "/auth/logout",          protected: false }),
    freezeEntry({ method: "OPTIONS", path: "/auth/me",              protected: false }),
    freezeEntry({ method: "OPTIONS", path: "/auth/recovery/rotate", protected: false }),
    freezeEntry({ method: "OPTIONS", path: "/auth/change-password", protected: false }),
]);

module.exports._internals = Object.freeze({
    wrapAsync,
    noStore,
    methodNotAllowed,
    preflight,
    jsonBodyGuard,
    makeCoarseRateLimiter,
    authBodyParser,
    ctrl,
});

module.exports._rateLimiters = Object.freeze({
    /* coarse (pre-auth) */
    coarseLoginLimit,
    coarseRecoveryLimit,
    coarseMfaLimit,
    coarseRefreshLimit,
    coarseAuthenticatedLimit,
    coarseChangePasswordLimit,
    /* ad-hoc */
    recoveryRotateRateLimiter,
    meRateLimiter,
    /* fine (post-parse) — exposed for test inspection */
    login:          rateLimiters?.login,
    recovery:       rateLimiters?.recovery,
    refresh:        rateLimiters?.refresh,
    mfa:            rateLimiters?.mfa,
    changePassword: rateLimiters?.changePassword,
});

module.exports._stopRateLimiters = function _stopRateLimiters() {
    for (const limiter of [
        coarseLoginLimit,
        coarseRecoveryLimit,
        coarseMfaLimit,
        coarseRefreshLimit,
        coarseAuthenticatedLimit,
        coarseChangePasswordLimit,
        recoveryRotateRateLimiter,
        meRateLimiter,
        rateLimiters?.login,
        rateLimiters?.recovery,
        rateLimiters?.refresh,
        rateLimiters?.mfa,
        rateLimiters?.changePassword,
    ]) {
        if (limiter && typeof limiter.stop === "function") {
            limiter.stop();
        }
    }
};