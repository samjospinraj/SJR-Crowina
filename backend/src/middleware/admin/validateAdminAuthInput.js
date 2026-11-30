"use strict";

/* =========================================================
   SJR CROWNIA
   ADMIN AUTH INPUT VALIDATION MIDDLEWARE

   FILE:
   src/middleware/admin/validateAdminAuthInput.js

   PURPOSE
   ---------------------------------------------------------
   Shared request-shape guards for admin / moderator /
   super-admin auth routes AND for the seller auth routes
   that import `requireJsonBody` from here.

   EXPORTS
   ---------------------------------------------------------
   requireJsonBody
   rejectUnexpectedBodyKeys({ allowed })
   requireBodyObject
   stripDangerousBodyKeys(keys)
   requireEmptyQuery
   requireNoBodyOnGet
   adminAuthBodyGuard
   rejectClientIdentity
   rejectTokenInBody

   validateLoginBody       — BARE middleware (default strict)
   validateRefreshBody     — BARE middleware (header-token model)
   validateLogoutBody      — BARE middleware (empty / metadata)

   createValidateLoginBody(options)   — factory form
   createValidateRefreshBody(options) — factory form
   createValidateLogoutBody(options)  — factory form

   validateRefreshBodyWithTokenInBody — alternative bare middleware
                                        for architectures that put the
                                        refresh token in the body

   makeRateLimiter         — re-exported from ./rateLimiter.js
   makeMemoryStore         — re-exported from ./rateLimiter.js

   FIXES IN THIS REVISION (round 3)
   ---------------------------------------------------------
   • 🔴 FIX (hanging requests): validateLoginBody /
     validateRefreshBody / validateLogoutBody were FACTORIES
     but the route files use them as BARE middleware:
         router.post(..., validateLoginBody, controller)
     which caused `options = req` and returned a middleware
     function instead of responding or calling next() — the
     request hung. They are now BARE middleware (default
     strict). Factory variants are exposed as
     createValidateLoginBody / createValidateRefreshBody /
     createValidateLogoutBody.

   • 🔴 FIX (recurring boot crash): makeRateLimiter and
     makeMemoryStore are now re-exported from
     `./rateLimiter.js` — the canonical module that owns
     both. This file no longer defines its own (stale)
     limiter, and consumers that did
        require("../../middleware/admin/validateAdminAuthInput")
        → { makeRateLimiter, makeMemoryStore }
     now get the correct, full-featured implementations.

   • ✅ validatePasswordField now enforces the BCRYPT
     72-byte (UTF-8) limit, matching the super-admin
     validator. Without this, two distinct long passwords
     whose first 72 bytes match would authenticate each
     other under bcrypt.

   • ✅ SECRET_BODY_KEYS now includes snake_case variants
     (refresh_token, access_token, id_token, auth_token,
     bearer_token, otp_code, totp_code, recovery_key,
     recovery_code) so rejectTokenInBody cannot be bypassed
     by camelCase → snake_case renaming.

   CONVENTIONS
   ---------------------------------------------------------
   • No third-party deps — Node built-ins only (rate
     limiter primitives are re-exported from ./rateLimiter).
   • Never throws at require-time.
   • Every rejection is a clean JSON error:
       { success:false, code, message }
   • Cache-Control: no-store on every error response.
========================================================= */

/* =========================================================
   RATE LIMITER PRIMITIVES — SINGLE SOURCE OF TRUTH
========================================================= */

const {
    makeRateLimiter,
    makeMemoryStore,
} = require("./rateLimiter");

/* =========================================================
   CONSTANTS
========================================================= */

const JSON_CONTENT_TYPE = "application/json";

const BODY_METHODS = Object.freeze(["POST", "PUT", "PATCH"]);

const NO_BODY_METHODS = Object.freeze([
    "GET",
    "HEAD",
    "OPTIONS",
    "DELETE",
]);

/* Body keys that must never be accepted from the client on
   an auth route, regardless of role. Extend only if you know
   what you're doing — every name here is a potential
   privilege-escalation vector. */
const DANGEROUS_BODY_KEYS = Object.freeze([
    "role",
    "roles",
    "isActive",
    "isSuperAdmin",
    "isAdmin",
    "isModerator",
    "permissions",
    "scopes",
    "userId",
    "adminId",
    "moderatorId",
    "superAdminId",
    "sellerId",
    "passwordHash",
    "mfaEnabled",
    "mfaSecret",
    "totpSecret",
    "recoveryCodes",
    "canManageSuperAdmins",
    "failedLoginAttempts",
    "lockedUntil",
    "lastLoginAt",
    "lastLoginIp",
    "__proto__",
    "constructor",
    "prototype",
]);

/* =========================================================
   HELPERS — PLAIN OBJECT
========================================================= */

const isPlainObject = (value) => {
    if (value === null || typeof value !== "object") return false;
    const proto = Object.getPrototypeOf(value);
    return proto === Object.prototype || proto === null;
};

/* =========================================================
   HELPERS — HEADER PARSING
========================================================= */

const parseMediaType = (contentTypeHeader) => {
    if (typeof contentTypeHeader !== "string") return "";
    const first = contentTypeHeader.split(";")[0];
    return String(first).trim().toLowerCase();
};

const isJsonContentType = (contentTypeHeader) => {
    const mediaType = parseMediaType(contentTypeHeader);
    if (!mediaType) return false;
    if (mediaType === JSON_CONTENT_TYPE) return true;
    return mediaType.endsWith("+json");
};

/* =========================================================
   HELPERS — RESPONSE
========================================================= */

const setNoStore = (res) => {
    if (!res || typeof res.set !== "function") return;
    res.set(
        "Cache-Control",
        "no-store, no-cache, must-revalidate, private"
    );
    res.set("Pragma", "no-cache");
    res.set("Expires", "0");
};

const sendError = (res, statusCode, code, message, extra = null) => {
    setNoStore(res);
    if (!res || typeof res.status !== "function") {
        return undefined;
    }
    const payload = {
        success: false,
        code,
        message,
    };
    if (extra && typeof extra === "object") {
        Object.assign(payload, extra);
    }
    return res.status(statusCode).json(payload);
};

/* =========================================================
   HELPERS — BODY KEY INSPECTION
========================================================= */

const hasOwn = (obj, key) => {
    if (!isPlainObject(obj)) return false;
    return Object.prototype.hasOwnProperty.call(obj, key);
};

/* =========================================================
   requireJsonBody
========================================================= */

function requireJsonBody(req, res, next) {
    const method = String(req?.method || "").toUpperCase();

    if (NO_BODY_METHODS.includes(method)) return next();
    if (!BODY_METHODS.includes(method)) return next();

    const contentType = req?.headers?.["content-type"];
    if (!contentType) {
        return sendError(
            res,
            415,
            "UNSUPPORTED_MEDIA_TYPE",
            "Content-Type must be application/json."
        );
    }

    if (!isJsonContentType(contentType)) {
        return sendError(
            res,
            415,
            "UNSUPPORTED_MEDIA_TYPE",
            "Content-Type must be application/json."
        );
    }

    return next();
}

/* =========================================================
   requireBodyObject
========================================================= */

function requireBodyObject(req, res, next) {
    const method = String(req?.method || "").toUpperCase();
    if (NO_BODY_METHODS.includes(method)) return next();

    if (!isPlainObject(req.body)) {
        return sendError(
            res,
            400,
            "INVALID_BODY",
            "Request body must be a JSON object."
        );
    }

    return next();
}

/* =========================================================
   requireNoBodyOnGet
========================================================= */

function requireNoBodyOnGet(req, res, next) {
    const method = String(req?.method || "").toUpperCase();
    if (!NO_BODY_METHODS.includes(method)) return next();

    const hasContentLength =
        Number(req?.headers?.["content-length"] || 0) > 0;
    const hasTransferEncoding =
        Boolean(req?.headers?.["transfer-encoding"]);
    const hasBodyObject =
        isPlainObject(req.body) && Object.keys(req.body).length > 0;

    if (hasContentLength || hasTransferEncoding || hasBodyObject) {
        return sendError(
            res,
            400,
            "BODY_NOT_ALLOWED",
            `${method} requests must not include a body.`
        );
    }

    return next();
}

/* =========================================================
   requireEmptyQuery
========================================================= */

function requireEmptyQuery(req, res, next) {
    const query = req?.query;
    if (isPlainObject(query) && Object.keys(query).length > 0) {
        return sendError(
            res,
            400,
            "UNEXPECTED_QUERY",
            "Query parameters are not allowed on this endpoint."
        );
    }
    return next();
}

/* =========================================================
   rejectUnexpectedBodyKeys({ allowed })
========================================================= */

function rejectUnexpectedBodyKeys({ allowed = [] } = {}) {
    const allowedSet = new Set(
        Array.isArray(allowed)
            ? allowed.filter(
                  (k) => typeof k === "string" && k.trim()
              )
            : []
    );

    return function rejectUnexpectedBodyKeysMiddleware(
        req,
        res,
        next
    ) {
        const method = String(req?.method || "").toUpperCase();
        if (NO_BODY_METHODS.includes(method)) return next();

        if (!isPlainObject(req.body)) return next();

        const unexpected = Object.keys(req.body).filter(
            (key) => !allowedSet.has(key)
        );

        if (unexpected.length > 0) {
            return sendError(
                res,
                400,
                "UNEXPECTED_BODY_FIELD",
                `Unexpected field(s): ${unexpected.join(", ")}.`
            );
        }

        return next();
    };
}

/* =========================================================
   stripDangerousBodyKeys(extraKeys)
========================================================= */

function stripDangerousBodyKeys(extraKeys = []) {
    const extras = Array.isArray(extraKeys)
        ? extraKeys.filter(
              (k) => typeof k === "string" && k.trim()
          )
        : [];

    const toStrip = new Set([...DANGEROUS_BODY_KEYS, ...extras]);

    return function stripDangerousBodyKeysMiddleware(
        req,
        _res,
        next
    ) {
        if (isPlainObject(req.body)) {
            for (const key of toStrip) {
                if (hasOwn(req.body, key)) {
                    delete req.body[key];
                }
            }
        }
        return next();
    };
}

/* =========================================================
   rejectClientIdentity
========================================================= */

const CLIENT_IDENTITY_KEYS = Object.freeze([
    "adminId",
    "moderatorId",
    "superAdminId",
    "userId",
    "role",
]);

function rejectClientIdentity(req, res, next) {
    const found = [];

    for (const key of CLIENT_IDENTITY_KEYS) {
        if (isPlainObject(req.body) && hasOwn(req.body, key))
            found.push(`body.${key}`);
        if (isPlainObject(req.params) && hasOwn(req.params, key))
            found.push(`params.${key}`);
        if (isPlainObject(req.query) && hasOwn(req.query, key))
            found.push(`query.${key}`);
    }

    if (found.length > 0) {
        return sendError(
            res,
            400,
            "CLIENT_IDENTITY_NOT_ALLOWED",
            `Identity fields must come from the JWT, not the client: ${found.join(
                ", "
            )}.`
        );
    }

    return next();
}

/* =========================================================
   adminAuthBodyGuard
========================================================= */

function adminAuthBodyGuard({ allowed } = {}) {
    const guards = [
        requireJsonBody,
        requireNoBodyOnGet,
        requireBodyObject,
        stripDangerousBodyKeys(),
    ];

    if (Array.isArray(allowed) && allowed.length > 0) {
        guards.push(rejectUnexpectedBodyKeys({ allowed }));
    }

    return function adminAuthBodyGuardMiddleware(req, res, next) {
        let index = 0;
        const runNext = (err) => {
            if (err) return next(err);
            if (index >= guards.length) return next();
            const guard = guards[index];
            index += 1;
            try {
                return guard(req, res, runNext);
            } catch (guardError) {
                return next(guardError);
            }
        };
        return runNext();
    };
}

/* =========================================================
   rejectTokenInBody
   ---------------------------------------------------------
   SECRET_BODY_KEYS includes BOTH camelCase and snake_case
   variants, so a caller cannot bypass this by renaming the
   field (refreshToken → refresh_token).
========================================================= */

const SECRET_BODY_KEYS = Object.freeze([
    "token",
    "accessToken",
    "refreshToken",
    "idToken",
    "authToken",
    "bearerToken",
    "otp",
    "totp",
    "otpCode",
    "totpCode",
    "recoveryKey",
    "recoveryCode",
    /* snake_case variants */
    "access_token",
    "refresh_token",
    "id_token",
    "auth_token",
    "bearer_token",
    "otp_code",
    "totp_code",
    "recovery_key",
    "recovery_code",
]);

function rejectTokenInBody(req, res, next) {
    if (!isPlainObject(req.body)) return next();

    const found = SECRET_BODY_KEYS.filter((key) =>
        hasOwn(req.body, key)
    );

    if (found.length > 0) {
        return sendError(
            res,
            400,
            "SECRET_IN_BODY_NOT_ALLOWED",
            `Secrets must not be sent in the body: ${found.join(
                ", "
            )}.`
        );
    }

    return next();
}

/* =========================================================
   EMAIL / PASSWORD FIELD VALIDATORS
========================================================= */

const EMAIL_MAX_LENGTH = 254;
const PASSWORD_MIN_LENGTH = 1; // login only enforces "present"
const PASSWORD_MAX_LENGTH = 200;
const BCRYPT_MAX_INPUT_BYTES = 72;

function looksLikeEmail(value) {
    if (typeof value !== "string") return false;
    const trimmed = value.trim();
    if (!trimmed || trimmed.length > EMAIL_MAX_LENGTH) return false;
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

function validateEmailField(value, fieldName = "email") {
    if (typeof value !== "string" || value.trim() === "") {
        return {
            ok: false,
            code: "EMAIL_REQUIRED",
            message: `${fieldName} is required.`,
        };
    }
    if (!looksLikeEmail(value)) {
        return {
            ok: false,
            code: "EMAIL_INVALID",
            message: `${fieldName} must be a valid email address.`,
        };
    }
    return { ok: true, value: value.trim().toLowerCase() };
}

function validatePasswordField(value, fieldName = "password") {
    if (typeof value !== "string" || value.length === 0) {
        return {
            ok: false,
            code: "PASSWORD_REQUIRED",
            message: `${fieldName} is required.`,
        };
    }
    if (value.length < PASSWORD_MIN_LENGTH) {
        return {
            ok: false,
            code: "PASSWORD_TOO_SHORT",
            message: `${fieldName} must be at least ${PASSWORD_MIN_LENGTH} characters.`,
        };
    }
    if (value.length > PASSWORD_MAX_LENGTH) {
        return {
            ok: false,
            code: "PASSWORD_TOO_LONG",
            message: `${fieldName} must be at most ${PASSWORD_MAX_LENGTH} characters.`,
        };
    }
    /* BCRYPT 72-byte limit — parity with the super-admin
       validator. Prevents two distinct long passwords with
       the same 72-byte prefix from authenticating each other. */
    if (
        Buffer.byteLength(value, "utf8") >
        BCRYPT_MAX_INPUT_BYTES
    ) {
        return {
            ok: false,
            code: "PASSWORD_TOO_LONG",
            message: `${fieldName} cannot exceed ${BCRYPT_MAX_INPUT_BYTES} bytes.`,
        };
    }
    return { ok: true, value };
}

/* =========================================================
   LOGIN BODY VALIDATOR
   ---------------------------------------------------------
   BARE middleware (default strict). Factory variant below.

   Accepts exactly:
       { email, password }
   and, if you use the factory with `allowTotpInBody: true`:
       { email, password, totpCode? }

   NOTE: TOTP / recovery codes MUST normally travel in the
   X-TOTP-Code / X-Recovery-Key headers (see rejectTokenInBody).
========================================================= */

function buildValidateLoginBody(options = {}) {
    const allowTotpInBody = options.allowTotpInBody === true;

    const allowed = allowTotpInBody
        ? new Set(["email", "password", "totpCode"])
        : new Set(["email", "password"]);

    return function validateLoginBodyMiddleware(req, res, next) {
        if (!isPlainObject(req.body)) {
            return sendError(
                res,
                400,
                "INVALID_BODY",
                "Request body must be a JSON object."
            );
        }

        const unexpected = Object.keys(req.body).filter(
            (key) => !allowed.has(key)
        );
        if (unexpected.length > 0) {
            return sendError(
                res,
                400,
                "UNEXPECTED_BODY_FIELD",
                `Unexpected field(s): ${unexpected.join(", ")}.`
            );
        }

        const emailResult = validateEmailField(
            req.body.email,
            "email"
        );
        if (!emailResult.ok) {
            return sendError(
                res,
                400,
                emailResult.code,
                emailResult.message
            );
        }

        const passwordResult = validatePasswordField(
            req.body.password,
            "password"
        );
        if (!passwordResult.ok) {
            return sendError(
                res,
                400,
                passwordResult.code,
                passwordResult.message
            );
        }

        if (allowTotpInBody && req.body.totpCode !== undefined) {
            if (
                typeof req.body.totpCode !== "string" ||
                req.body.totpCode.trim() === ""
            ) {
                return sendError(
                    res,
                    400,
                    "TOTP_INVALID",
                    "totpCode must be a non-empty string."
                );
            }
        }

        req.body.email = emailResult.value;
        req.body.password = passwordResult.value;

        return next();
    };
}

/* Bare, strict-by-default middleware. */
const validateLoginBody = buildValidateLoginBody();

/* Factory for callers that need to allow TOTP-in-body. */
function createValidateLoginBody(options) {
    return buildValidateLoginBody(options);
}

/* =========================================================
   REFRESH BODY VALIDATOR
   ---------------------------------------------------------
   Refresh tokens travel in the Authorization header. The
   body is expected to be empty or to carry only non-
   sensitive client metadata (deviceId / clientId / reason).
========================================================= */

const REFRESH_BODY_ALLOWED_KEYS = Object.freeze([
    "deviceId",
    "clientId",
    "reason",
]);

function buildValidateRefreshBody(options = {}) {
    const allowed = new Set(
        Array.isArray(options.allowed) && options.allowed.length > 0
            ? options.allowed
            : REFRESH_BODY_ALLOWED_KEYS
    );

    return function validateRefreshBodyMiddleware(req, res, next) {
        if (!isPlainObject(req.body)) {
            return sendError(
                res,
                400,
                "INVALID_BODY",
                "Request body must be a JSON object (empty is allowed)."
            );
        }

        const unexpected = Object.keys(req.body).filter(
            (key) => !allowed.has(key)
        );
        if (unexpected.length > 0) {
            return sendError(
                res,
                400,
                "UNEXPECTED_BODY_FIELD",
                `Unexpected field(s): ${unexpected.join(", ")}.`
            );
        }

        for (const key of allowed) {
            if (
                req.body[key] !== undefined &&
                typeof req.body[key] !== "string"
            ) {
                return sendError(
                    res,
                    400,
                    "INVALID_BODY",
                    `${key} must be a string if provided.`
                );
            }
        }

        return next();
    };
}

const validateRefreshBody = buildValidateRefreshBody();

function createValidateRefreshBody(options) {
    return buildValidateRefreshBody(options);
}

/**
 * Alternative validator for architectures that put the
 * refresh token in the body. Requires `refreshToken`.
 * If you use this, REMOVE `rejectTokenInBody` from the route.
 */
function validateRefreshBodyWithTokenInBody(req, res, next) {
    if (!isPlainObject(req.body)) {
        return sendError(
            res,
            400,
            "INVALID_BODY",
            "Request body must be a JSON object."
        );
    }

    const allowed = new Set([
        "refreshToken",
        "deviceId",
        "clientId",
    ]);

    const unexpected = Object.keys(req.body).filter(
        (key) => !allowed.has(key)
    );
    if (unexpected.length > 0) {
        return sendError(
            res,
            400,
            "UNEXPECTED_BODY_FIELD",
            `Unexpected field(s): ${unexpected.join(", ")}.`
        );
    }

    if (
        typeof req.body.refreshToken !== "string" ||
        req.body.refreshToken.trim() === ""
    ) {
        return sendError(
            res,
            400,
            "REFRESH_TOKEN_REQUIRED",
            "refreshToken is required."
        );
    }

    return next();
}

/* =========================================================
   LOGOUT BODY VALIDATOR
========================================================= */

const LOGOUT_BODY_ALLOWED_KEYS = Object.freeze([
    "deviceId",
    "clientId",
    "reason",
    "allDevices",
]);

function buildValidateLogoutBody(options = {}) {
    const allowed = new Set(
        Array.isArray(options.allowed) && options.allowed.length > 0
            ? options.allowed
            : LOGOUT_BODY_ALLOWED_KEYS
    );

    return function validateLogoutBodyMiddleware(req, res, next) {
        if (!isPlainObject(req.body)) {
            return sendError(
                res,
                400,
                "INVALID_BODY",
                "Request body must be a JSON object (empty is allowed)."
            );
        }

        const unexpected = Object.keys(req.body).filter(
            (key) => !allowed.has(key)
        );
        if (unexpected.length > 0) {
            return sendError(
                res,
                400,
                "UNEXPECTED_BODY_FIELD",
                `Unexpected field(s): ${unexpected.join(", ")}.`
            );
        }

        if (
            req.body.allDevices !== undefined &&
            typeof req.body.allDevices !== "boolean"
        ) {
            return sendError(
                res,
                400,
                "INVALID_BODY",
                "allDevices must be a boolean if provided."
            );
        }

        return next();
    };
}

const validateLogoutBody = buildValidateLogoutBody();

function createValidateLogoutBody(options) {
    return buildValidateLogoutBody(options);
}

/* =========================================================
   EXPORTS
========================================================= */

module.exports = {
    /* Core content-type guard */
    requireJsonBody,

    /* Body shape guards */
    requireBodyObject,
    requireNoBodyOnGet,
    requireEmptyQuery,

    /* Body content guards */
    rejectUnexpectedBodyKeys,
    stripDangerousBodyKeys,
    rejectClientIdentity,
    rejectTokenInBody,

    /* Prebuilt combined guard */
    adminAuthBodyGuard,

    /* Bare per-route body validators (default: strict) */
    validateLoginBody,
    validateRefreshBody,
    validateLogoutBody,

    /* Factory variants (for opt-in customisation) */
    createValidateLoginBody,
    createValidateRefreshBody,
    createValidateLogoutBody,

    /* Alternative refresh validator (body-token model) */
    validateRefreshBodyWithTokenInBody,

    /* Rate limiter primitives (single source of truth) */
    makeRateLimiter,
    makeMemoryStore,

    /* Constants (exported for tests + re-use) */
    JSON_CONTENT_TYPE,
    BODY_METHODS,
    NO_BODY_METHODS,
    DANGEROUS_BODY_KEYS,
    CLIENT_IDENTITY_KEYS,
    SECRET_BODY_KEYS,
    REFRESH_BODY_ALLOWED_KEYS,
    LOGOUT_BODY_ALLOWED_KEYS,
    EMAIL_MAX_LENGTH,
    PASSWORD_MIN_LENGTH,
    PASSWORD_MAX_LENGTH,
    BCRYPT_MAX_INPUT_BYTES,

    /* Helpers (exported for tests) */
    isPlainObject,
    isJsonContentType,
    parseMediaType,
    hasOwn,
    setNoStore,
    sendError,
    looksLikeEmail,
    validateEmailField,
    validatePasswordField,
};