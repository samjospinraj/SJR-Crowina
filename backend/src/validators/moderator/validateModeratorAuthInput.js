"use strict";

/* =========================================================
   SJR CROWNIA
   MODERATOR AUTH INPUT VALIDATION + RATE LIMIT
   FILE: src/middleware/moderator/validateModeratorAuthInput.js

   FIXES (this revision, round 2)
   ---------------------------------------------------------
   • 🔴 FIX (runtime crash): `parseContentType`,
     `makeMemoryStore`, and `makeRateLimiter` were
     destructured from
     `../../middleware/admin/validateAdminAuthInput.js`,
     which does NOT export all of them. Calling
     `parseContentType(...)` inside `requireJsonBody`
     produced:
         TypeError: parseContentType is not a function
     The module is now SELF-CONTAINED: parseContentType,
     isJsonMediaType, requestHasBody, normalizeIp,
     makeMemoryStore, and makeRateLimiter are all defined
     locally, with fallbacks to the admin module when it
     actually exports a callable function.

   • ✅ `requireJsonBody` is method-aware:
       - GET / HEAD / OPTIONS pass through
       - body-less DELETE passes through
       - body-bearing requests require application/json
         (including structured-syntax +json types)

   • ✅ `badRequest()` now applies Cache-Control: no-store
     itself, so every 400/415/429 from this file is
     uncacheable. (Previously only `requireJsonBody` set
     no-store on its error path; the body validators did
     not.)

   • ✅ `validateLoginBody` enforces the BCRYPT 72-byte
     limit (UTF-8), matching the super-admin validator, so
     two long passwords with the same 72-byte prefix cannot
     authenticate each other.

   • ✅ `isJwtShaped` also enforces length bounds (20–2048)
     so it cannot be tricked by short `a.b.c` tokens.

   • ✅ In production, `rejectExtraKeys` hides the field
     names (parity with the super-admin validator).

   • Exports a `noStore(res)` helper (already exported
     before; kept for parity).

   NOTE ON DUPLICATE FILES
   ---------------------------------------------------------
   There is another file at
       src/validators/moderator/validateModeratorAuthInput.js
   with the same module contract (the error stack from
   `/api/moderator/auth/login` shows requests going through
   that path). To avoid drift, pick ONE canonical path and
   delete the other, or make the other re-export this module:

       // src/validators/moderator/validateModeratorAuthInput.js
       module.exports = require("../../middleware/moderator/validateModeratorAuthInput");
========================================================= */

const adminAuthInput = require(
    "../../middleware/admin/validateAdminAuthInput"
);

/* =========================================================
   DEFENSIVE PRIMITIVE RESOLUTION
   ---------------------------------------------------------
   Prefer the admin module's exports when they are callable
   functions; otherwise use local implementations. This
   guarantees the file cannot crash at require() time or at
   request time because of a missing export upstream.
========================================================= */

const {
    makeRateLimiter: adminMakeRateLimiter,
    normalizeIp: adminNormalizeIp,
    parseContentType: adminParseContentType,
} = adminAuthInput || {};

/* ---------------------------------------------------------
   parseContentType (LOCAL)
   ---------------------------------------------------------
   Returns the media-type essence (before ";"), trimmed and
   lowercased. e.g. "application/json; charset=utf-8" →
   "application/json".
--------------------------------------------------------- */

function localParseContentType(headerValue) {
    if (typeof headerValue !== "string") return "";
    return headerValue.split(";")[0].trim().toLowerCase();
}

const parseContentType =
    typeof adminParseContentType === "function"
        ? adminParseContentType
        : localParseContentType;

/* ---------------------------------------------------------
   normalizeIp (LOCAL)
--------------------------------------------------------- */

function localNormalizeIp(value) {
    if (value === null || value === undefined) return null;
    const raw = String(value).trim();
    if (!raw) return null;
    const first = raw.split(",")[0].trim();
    if (!first) return null;
    const unbracketed =
        first.startsWith("[") && first.endsWith("]")
            ? first.slice(1, -1)
            : first;
    return unbracketed.startsWith("::ffff:")
        ? unbracketed.slice(7)
        : unbracketed;
}

const normalizeIp =
    typeof adminNormalizeIp === "function"
        ? adminNormalizeIp
        : localNormalizeIp;

/* ---------------------------------------------------------
   makeMemoryStore (LOCAL — the admin module does NOT export
   this, so we must define it here)
--------------------------------------------------------- */

const STORE_SWEEP_INTERVAL_MS = 60 * 1000;
const STORE_DEFAULT_MAX_ENTRIES = 100000;

function makeMemoryStore(options = {}) {
    const maxEntries =
        Number.isFinite(options.maxEntries) && options.maxEntries > 0
            ? Math.trunc(options.maxEntries)
            : STORE_DEFAULT_MAX_ENTRIES;

    const map = new Map();

    function get(key) {
        return map.get(key);
    }

    function set(key, entry) {
        if (map.size >= maxEntries && !map.has(key)) {
            const oldest = map.keys().next().value;
            if (oldest !== undefined) map.delete(oldest);
        }
        map.set(key, entry);
    }

    function del(key) {
        map.delete(key);
    }

    function reset() {
        map.clear();
    }

    function keys() {
        return map.keys();
    }

    function size() {
        return map.size;
    }

    const sweep = setInterval(() => {
        const now = Date.now();
        for (const [key, entry] of map) {
            if (!entry || typeof entry.resetAt !== "number") {
                map.delete(key);
                continue;
            }
            if (entry.resetAt <= now) map.delete(key);
        }
    }, STORE_SWEEP_INTERVAL_MS);

    if (typeof sweep.unref === "function") sweep.unref();

    function stop() {
        clearInterval(sweep);
        map.clear();
    }

    return { get, set, delete: del, reset, keys, size, stop };
}

/* ---------------------------------------------------------
   makeRateLimiter (PREFER admin module; LOCAL fallback)
--------------------------------------------------------- */

function localMakeRateLimiter(options = {}) {
    const windowMs =
        Number.isFinite(options.windowMs) && options.windowMs > 0
            ? Math.trunc(options.windowMs)
            : 60 * 1000;

    const max =
        Number.isFinite(options.max) && options.max > 0
            ? Math.trunc(options.max)
            : 60;

    const keyPrefix =
        typeof options.keyPrefix === "string" && options.keyPrefix
            ? options.keyPrefix
            : "default";

    const store =
        options.store && typeof options.store.get === "function"
            ? options.store
            : makeMemoryStore();

    const keyGenerator =
        typeof options.keyGenerator === "function"
            ? options.keyGenerator
            : (req) =>
                  `${keyPrefix}:${
                      (typeof req.ip === "string" && req.ip) ||
                      req.socket?.remoteAddress ||
                      "unknown"
                  }`;

    function middleware(req, res, next) {
        const key = keyGenerator(req);
        const now = Date.now();

        let entry = store.get(key);
        if (!entry || entry.resetAt <= now) {
            entry = { count: 0, resetAt: now + windowMs, createdAt: now };
            store.set(key, entry);
        }
        entry.count += 1;

        const remaining = Math.max(0, max - entry.count);
        const resetSec = Math.max(
            0,
            Math.ceil((entry.resetAt - now) / 1000)
        );

        if (typeof res.set === "function") {
            res.set("X-RateLimit-Limit", String(max));
            res.set("X-RateLimit-Remaining", String(remaining));
            res.set("X-RateLimit-Reset", String(resetSec));
        }

        if (entry.count > max) {
            if (typeof res.set === "function") {
                res.set("Retry-After", String(resetSec));
                res.set(
                    "Cache-Control",
                    "no-store, no-cache, must-revalidate, private"
                );
            }
            return res.status(429).json({
                success: false,
                code: "MODERATOR_RATE_LIMITED",
                message: "Too many requests. Please try again later.",
                retry_after_seconds: resetSec,
            });
        }

        return next();
    }

    middleware.stop = function stop() {
        if (typeof store.stop === "function") store.stop();
    };

    return middleware;
}

const makeRateLimiter =
    typeof adminMakeRateLimiter === "function"
        ? adminMakeRateLimiter
        : localMakeRateLimiter;

/* =========================================================
   CONSTANTS
========================================================= */

function isProduction() {
    return process.env.NODE_ENV === "production";
}

const BCRYPT_MAX_INPUT_BYTES = 72;

const LIMITS = Object.freeze({
    email:        { min: 5,  max: 180  },
    password:     { min: 1,  max: 128  },
    refreshToken: { min: 20, max: 2048 },
});

const ALLOWED_KEYS = Object.freeze({
    login:   Object.freeze(["email", "password"]),
    refresh: Object.freeze(["refresh_token"]),
    logout:  Object.freeze([]),
});

const BODY_METHODS = Object.freeze(["POST", "PUT", "PATCH"]);
const NO_BODY_METHODS = Object.freeze([
    "GET",
    "HEAD",
    "OPTIONS",
    "DELETE",
]);

/* =========================================================
   HELPERS
========================================================= */

function isPlainString(value) {
    return typeof value === "string";
}

function isEmailShaped(value) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function isJwtShaped(value) {
    if (!isPlainString(value)) return false;
    if (value.length < 20 || value.length > 2048) return false;
    return value.split(".").length === 3;
}

function isJsonMediaType(headerValue) {
    const mediaType = parseContentType(headerValue);
    if (!mediaType) return false;
    if (mediaType === "application/json") return true;
    return mediaType.endsWith("+json");
}

function requestHasBody(req) {
    if (!req) return false;
    const contentLength = Number(req.headers?.["content-length"] || 0);
    if (contentLength > 0) return true;
    if (req.headers?.["transfer-encoding"]) return true;
    if (
        req.body &&
        typeof req.body === "object" &&
        !Array.isArray(req.body) &&
        Object.keys(req.body).length > 0
    ) {
        return true;
    }
    return false;
}

/* FIX: shared no-store helper for auth responses. */
function noStore(res) {
    if (typeof res?.set === "function") {
        res.set(
            "Cache-Control",
            "no-store, no-cache, must-revalidate, private"
        );
        res.set("Pragma", "no-cache");
        res.set("Expires", "0");
    }
}

/* FIX: noStore(res) is now called inside badRequest() so
   every 400 from this file is uncacheable. */
function badRequest(res, code, message) {
    noStore(res);
    return res.status(400).json({ success: false, code, message });
}

function unsupportedMediaType(res, message) {
    noStore(res);
    return res.status(415).json({
        success: false,
        code: "MODERATOR_UNSUPPORTED_MEDIA_TYPE",
        message,
    });
}

function resolveClientIp(req) {
    if (!req) return "unknown";
    const fromReqIp = normalizeIp(req.ip);
    if (fromReqIp) return fromReqIp;
    const fromSocket = normalizeIp(req.socket?.remoteAddress);
    if (fromSocket) return fromSocket;
    const trustProxy =
        typeof req.app?.get === "function"
            ? req.app.get("trust proxy")
            : false;
    if (trustProxy) {
        const xff = req.headers?.["x-forwarded-for"];
        const fromXff = normalizeIp(xff);
        if (fromXff) return fromXff;
    }
    return "unknown";
}

function rejectExtraKeys(res, body, allowedKeys) {
    if (!body || typeof body !== "object" || Array.isArray(body)) {
        return badRequest(
            res,
            "MODERATOR_INVALID_INPUT",
            "Request body must be a JSON object."
        );
    }
    const allowed = new Set(allowedKeys);
    const extra = Object.keys(body).filter((k) => !allowed.has(k));
    if (extra.length > 0) {
        return badRequest(
            res,
            "MODERATOR_INVALID_INPUT",
            isProduction()
                ? "Request body contains unexpected fields."
                : `Unexpected field(s): ${extra.join(", ")}.`
        );
    }
    return null;
}

/* =========================================================
   CONTENT-TYPE GUARD (method-aware)
   ---------------------------------------------------------
   The original bug was here: it called `parseContentType`
   without having a callable `parseContentType` in scope.
   The helper is now guaranteed to be a function, and the
   guard also skips body-less methods.
========================================================= */

function requireJsonBody(req, res, next) {
    const method = String(req?.method || "").toUpperCase();

    if (NO_BODY_METHODS.includes(method)) {
        if (method === "DELETE" && requestHasBody(req)) {
            if (!isJsonMediaType(req.headers?.["content-type"])) {
                return unsupportedMediaType(
                    res,
                    "Content-Type must be application/json."
                );
            }
        }
        return next();
    }

    if (!BODY_METHODS.includes(method)) return next();

    if (!isJsonMediaType(req.headers?.["content-type"])) {
        return unsupportedMediaType(
            res,
            "Content-Type must be application/json."
        );
    }

    if (
        !req.body ||
        typeof req.body !== "object" ||
        Array.isArray(req.body)
    ) {
        return badRequest(
            res,
            "MODERATOR_INVALID_INPUT",
            "Request body must be a JSON object."
        );
    }

    return next();
}

/* =========================================================
   LOGIN VALIDATOR
========================================================= */

function validateLoginBody(req, res, next) {
    const body = req.body || {};

    const extraCheck = rejectExtraKeys(res, body, ALLOWED_KEYS.login);
    if (extraCheck) return extraCheck;

    const { email, password } = body;

    if (!isPlainString(email)) {
        return badRequest(
            res,
            "MODERATOR_INVALID_INPUT",
            "email must be a string."
        );
    }

    const cleanEmail = email.trim();

    if (cleanEmail.length < LIMITS.email.min) {
        return badRequest(
            res,
            "MODERATOR_INVALID_INPUT",
            `email must be at least ${LIMITS.email.min} characters.`
        );
    }
    if (cleanEmail.length > LIMITS.email.max) {
        return badRequest(
            res,
            "MODERATOR_INVALID_INPUT",
            `email must be at most ${LIMITS.email.max} characters.`
        );
    }
    if (!isEmailShaped(cleanEmail)) {
        return badRequest(
            res,
            "MODERATOR_INVALID_INPUT",
            "email must be a valid address."
        );
    }

    if (!isPlainString(password)) {
        return badRequest(
            res,
            "MODERATOR_INVALID_INPUT",
            "password must be a string."
        );
    }

    if (password.length < LIMITS.password.min) {
        return badRequest(
            res,
            "MODERATOR_INVALID_INPUT",
            `password must be at least ${LIMITS.password.min} characters.`
        );
    }
    if (password.length > LIMITS.password.max) {
        return badRequest(
            res,
            "MODERATOR_INVALID_INPUT",
            `password must be at most ${LIMITS.password.max} characters.`
        );
    }

    /* FIX: enforce the BCRYPT 72-byte (UTF-8) limit, matching
       the super-admin validator. Without this, two distinct
       long passwords whose first 72 bytes match would
       authenticate each other under bcrypt. */
    if (Buffer.byteLength(password, "utf8") > BCRYPT_MAX_INPUT_BYTES) {
        return badRequest(
            res,
            "MODERATOR_INVALID_INPUT",
            `password cannot exceed ${BCRYPT_MAX_INPUT_BYTES} bytes.`
        );
    }

    req.body.email = cleanEmail.toLowerCase();
    req.body.password = password;
    return next();
}

/* =========================================================
   REFRESH VALIDATOR
========================================================= */

function validateRefreshBody(req, res, next) {
    const body = req.body || {};

    const extraCheck = rejectExtraKeys(res, body, ALLOWED_KEYS.refresh);
    if (extraCheck) return extraCheck;

    const { refresh_token } = body;

    if (!isPlainString(refresh_token)) {
        return badRequest(
            res,
            "MODERATOR_REFRESH_TOKEN_MISSING",
            "refresh_token is required."
        );
    }

    const clean = refresh_token.trim();

    if (clean.length < LIMITS.refreshToken.min) {
        return badRequest(
            res,
            "MODERATOR_REFRESH_TOKEN_INVALID",
            "refresh_token is malformed."
        );
    }
    if (clean.length > LIMITS.refreshToken.max) {
        return badRequest(
            res,
            "MODERATOR_REFRESH_TOKEN_INVALID",
            "refresh_token is too long."
        );
    }
    if (!isJwtShaped(clean)) {
        return badRequest(
            res,
            "MODERATOR_REFRESH_TOKEN_INVALID",
            "refresh_token is malformed."
        );
    }

    req.body.refresh_token = clean;
    return next();
}

/* =========================================================
   LOGOUT VALIDATOR
========================================================= */

function validateLogoutBody(req, res, next) {
    const body = req.body;
    if (body === null || body === undefined) return next();
    const extraCheck = rejectExtraKeys(res, body, ALLOWED_KEYS.logout);
    if (extraCheck) return extraCheck;
    return next();
}

/* =========================================================
   EXPORTS
========================================================= */

module.exports = {
    LIMITS,
    ALLOWED_KEYS,
    BCRYPT_MAX_INPUT_BYTES,
    BODY_METHODS,
    NO_BODY_METHODS,

    requireJsonBody,
    validateLoginBody,
    validateRefreshBody,
    validateLogoutBody,

    /* Rate limiter factory + store (re-exported for parity). */
    makeRateLimiter,
    makeMemoryStore,

    /* Helpers. */
    normalizeIp,
    resolveClientIp,
    parseContentType,
    isJsonMediaType,
    requestHasBody,
    isJwtShaped,
    noStore,
    isProduction,
};