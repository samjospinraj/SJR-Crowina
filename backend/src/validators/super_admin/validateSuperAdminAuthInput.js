"use strict";

/* =========================================================
   SJR CROWNIA
   SUPER ADMIN AUTH INPUT VALIDATION + RATE LIMIT
   FILE: src/middleware/super_admin/validateSuperAdminAuthInput.js

   FIXES IN THIS REVISION (round 7)
   ---------------------------------------------------------
   • 🔴 FIX (double-send in `validateChangePasswordBody`):
     `checkPassword()` already sends the 400 response on
     failure, but `validateChangePasswordBody` was calling
     `badRequest(res, …)` a second time on the same path.
     The second call entered `setNoStore()` → `res.set()`
     after headers were already sent, throwing
     "Cannot set headers after they are sent" and routing
     the request into the Express error handler even
     though the correct 400 had already reached the client.
     The branch now returns `currentCheck.error` directly.

   • 🔴 FIX (field-accurate error messages):
     `checkPassword` / `checkNewPassword` now accept an
     optional `{ fieldName }` so callers can say
     `currentPassword is required.` / `newPassword must be
     at most 128 characters.` instead of the generic
     `password …`. Default is still `"password"`, so every
     existing call site and test keeps the exact old
     behavior. `validateChangePasswordBody` passes the
     accurate field name so the fix above does not degrade
     the error message.

   • ✅ No other behavior changes.

   FIXES IN THIS REVISION (round 6)
   ---------------------------------------------------------
   • 🔴 FIX (boot crash): `makeMemoryStore` is imported from
     the canonical store at
     `../../validators/super_admin/rateLimitStore`.
   • 🔴 FIX (recovery key normalization): `checkRecoveryKey`
     normalizes pasted keys (dashes, spaces, lowercase) to
     the canonical `XXXX-XXXX-…` form before writing back
     to `req.body`, so bcrypt sees the exact string that
     was hashed.
   • 🔴 FIX (recovery key shape): `isRecoveryKeyShaped`
     requires `>= RECOVERY_KEY_BASE32_LEN` (32) so short
     keys are rejected before they reach bcrypt.
   • 🔴 FIX (mfaEnroll field mismatch): `ALLOWED_KEYS.mfaEnroll`
     only allows `mfa_pending_token`.
   • 🆕 ADDED: `validateChangePasswordBody` and
     `checkNewPassword`.
   • 🆕 ADDED: `changePassword` rate-limit bucket.
   • 🆕 ADDED: `RECOVERY_KEY_BASE32_LEN` and
     `RECOVERY_KEY_CANONICAL_LENGTH` constants.
   • 🆕 ADDED: `normalizeRecoveryKeyInput()`.
   • ✅ Defensive fallbacks for `makeRateLimiter`,
     `normalizeIp`, and `parseContentType`.
   • ✅ `requireJsonBody` is method-aware.

   NOTE: the super-admin refresh token travels in the
   BODY as `refresh_token`. This is the intended contract
   for /api/super-admin/auth/refresh.

   NOTE: `resolveClientIp()` returns the literal string
   `"unknown"` when no IP can be determined. All such
   requests share a single rate-limit bucket (fail-closed).

   NOTE: the rate-limit key generator reads
   `req.body?.email`, so the JSON body parser must run
   BEFORE the rate limiter for per-email bucketing. If the
   limiter is mounted first, every request in that IP falls
   into a single bucket (`<ip>:`). Still safe — just less
   fine-grained.

   NOTE: `changePassword` uses camelCase field names to
   match the service signature. Other endpoints use
   snake_case. This is intentional.
========================================================= */

const adminAuthInput = require(
    "../../middleware/admin/validateAdminAuthInput"
);

const {
    makeMemoryStore,
} = require("../../validators/super_admin/rateLimitStore");

/* =========================================================
   DEFENSIVE PRIMITIVE RESOLUTION
========================================================= */

const {
    makeRateLimiter: adminMakeRateLimiter,
    normalizeIp: adminNormalizeIp,
    parseContentType: adminParseContentType,
} = adminAuthInput || {};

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
                code: "SUPER_ADMIN_RATE_LIMITED",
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

/* ---------------------------------------------------------
   normalizeIp / parseContentType (PREFER admin module)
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

function localParseContentType(headerValue) {
    if (typeof headerValue !== "string") return "";
    return headerValue.split(";")[0].trim().toLowerCase();
}

const normalizeIp =
    typeof adminNormalizeIp === "function"
        ? adminNormalizeIp
        : localNormalizeIp;

const parseContentType =
    typeof adminParseContentType === "function"
        ? adminParseContentType
        : localParseContentType;

/* =========================================================
   CONSTANTS
========================================================= */

function isProduction() {
    return process.env.NODE_ENV === "production";
}

const BCRYPT_MAX_INPUT_BYTES = 72;

/* Real recovery keys are 32 base32 chars (8 groups of 4). */
const RECOVERY_KEY_BASE32_LEN = 32;
/* Canonical form: 8 groups of 4 joined by dashes = 39 chars. */
const RECOVERY_KEY_CANONICAL_LENGTH = RECOVERY_KEY_BASE32_LEN + 7;

const LIMITS = Object.freeze({
    email:        { min: 5,  max: 180  },
    password:     { min: 1,  max: 128  },
    totpCode:     { min: 6,  max: 8    },
    recoveryKey:  { min: 16, max: 128  },
    refreshToken: { min: 20, max: 2048 },
    mfaPending:   { min: 20, max: 2048 },
});

const ALLOWED_KEYS = Object.freeze({
    login:          Object.freeze(["email", "password", "totp_code"]),
    recovery:       Object.freeze(["email", "recovery_key"]),
    refresh:        Object.freeze(["refresh_token"]),
    logout:         Object.freeze([]),
    mfaEnroll:      Object.freeze(["mfa_pending_token"]),
    mfaConfirm:     Object.freeze(["mfa_pending_token", "totp_code"]),
    changePassword: Object.freeze(["currentPassword", "newPassword"]),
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

function isTotpShaped(value) {
    return /^\d{6,8}$/.test(value);
}

/* Normalize a pasted recovery key to the canonical
   `XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX` form. Accepts
   input with dashes, spaces, or no separators at all, as
   long as the underlying base32 payload is 32 chars. */
function normalizeRecoveryKeyInput(value) {
    if (!isPlainString(value)) return null;
    const stripped = value.replace(/[\s-]+/g, "").toUpperCase();
    if (stripped.length !== RECOVERY_KEY_BASE32_LEN) return null;
    if (!/^[A-Z2-7]+$/.test(stripped)) return null;
    return stripped.match(/.{1,4}/g).join("-");
}

function isRecoveryKeyShaped(value) {
    if (!isPlainString(value)) return false;
    if (!/^[A-Za-z2-7\-\s]+$/.test(value)) return false;
    const stripped = value.replace(/[\s-]+/g, "");
    return (
        stripped.length >= RECOVERY_KEY_BASE32_LEN &&
        stripped.length <= LIMITS.recoveryKey.max
    );
}

function isJsonMediaType(headerValue) {
    const mediaType = parseContentType(headerValue);
    if (typeof mediaType !== "string" || !mediaType) return false;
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

function setNoStore(res) {
    if (typeof res?.set === "function") {
        res.set(
            "Cache-Control",
            "no-store, no-cache, must-revalidate, private"
        );
        res.set("Pragma", "no-cache");
    }
}

function badRequest(res, code, message) {
    setNoStore(res);
    return res.status(400).json({ success: false, code, message });
}

function unsupportedMediaType(res, message) {
    setNoStore(res);
    return res.status(415).json({
        success: false,
        code: "SUPER_ADMIN_UNSUPPORTED_MEDIA_TYPE",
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
            "SUPER_ADMIN_INVALID_INPUT",
            "Request body must be a JSON object."
        );
    }
    const allowed = new Set(allowedKeys);
    const extra = Object.keys(body).filter((k) => !allowed.has(k));
    if (extra.length > 0) {
        return badRequest(
            res,
            "SUPER_ADMIN_INVALID_INPUT",
            isProduction()
                ? "Request body contains unexpected fields."
                : `Unexpected field(s): ${extra.join(", ")}.`
        );
    }
    return null;
}

/* =========================================================
   CONTENT-TYPE GUARD (method-aware)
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
            "SUPER_ADMIN_INVALID_INPUT",
            "Request body must be a JSON object."
        );
    }

    return next();
}

/* =========================================================
   EMAIL / PASSWORD SHARED CHECKS
========================================================= */

function checkEmail(res, email, { requireShape = true } = {}) {
    if (!isPlainString(email)) {
        return {
            ok: false,
            error: badRequest(
                res,
                "SUPER_ADMIN_INVALID_INPUT",
                "email must be a string."
            ),
        };
    }
    const clean = email.trim();
    if (clean.length < LIMITS.email.min) {
        return {
            ok: false,
            error: badRequest(
                res,
                "SUPER_ADMIN_INVALID_INPUT",
                `email must be at least ${LIMITS.email.min} characters.`
            ),
        };
    }
    if (clean.length > LIMITS.email.max) {
        return {
            ok: false,
            error: badRequest(
                res,
                "SUPER_ADMIN_INVALID_INPUT",
                `email must be at most ${LIMITS.email.max} characters.`
            ),
        };
    }
    if (requireShape && !isEmailShaped(clean)) {
        return {
            ok: false,
            error: badRequest(
                res,
                "SUPER_ADMIN_INVALID_INPUT",
                "email must be a valid address."
            ),
        };
    }
    return { ok: true, value: clean.toLowerCase() };
}

/* 🔴 FIX (round 7): optional `{ fieldName }` so callers
   can produce accurate messages for `currentPassword` /
   `newPassword` without duplicating the shape checks. The
   default `"password"` preserves the original wording and
   is fully backward compatible. */
function checkPassword(res, password, { fieldName = "password" } = {}) {
    if (!isPlainString(password)) {
        return {
            ok: false,
            error: badRequest(
                res,
                "SUPER_ADMIN_INVALID_INPUT",
                `${fieldName} must be a string.`
            ),
        };
    }
    if (password.length === 0) {
        return {
            ok: false,
            error: badRequest(
                res,
                "SUPER_ADMIN_INVALID_INPUT",
                `${fieldName} is required.`
            ),
        };
    }
    if (password.length > LIMITS.password.max) {
        return {
            ok: false,
            error: badRequest(
                res,
                "SUPER_ADMIN_INVALID_INPUT",
                `${fieldName} must be at most ${LIMITS.password.max} characters.`
            ),
        };
    }
    if (Buffer.byteLength(password, "utf8") > BCRYPT_MAX_INPUT_BYTES) {
        return {
            ok: false,
            error: badRequest(
                res,
                "SUPER_ADMIN_INVALID_INPUT",
                `${fieldName} cannot exceed ${BCRYPT_MAX_INPUT_BYTES} bytes.`
            ),
        };
    }
    return { ok: true, value: password };
}

/* New-password check: mirrors `checkPassword` shape
   checks and additionally applies the model's policy when
   it is exposed. */
function checkNewPassword(res, password, { fieldName = "newPassword" } = {}) {
    const base = checkPassword(res, password, { fieldName });
    if (!base.ok) return base;

    try {
        const SuperAdmin = require("../../models/admin/superAdminModel");
        if (SuperAdmin && typeof SuperAdmin.assertPasswordPolicy === "function") {
            SuperAdmin.assertPasswordPolicy(base.value);
        }
    } catch (err) {
        if (
            err &&
            typeof err.code === "string" &&
            err.code === "SUPER_ADMIN_WEAK_PASSWORD"
        ) {
            return {
                ok: false,
                error: badRequest(
                    res,
                    "SUPER_ADMIN_WEAK_PASSWORD",
                    err.message
                ),
            };
        }
        if (err && err.name === "SequelizeValidationError") {
            return {
                ok: false,
                error: badRequest(
                    res,
                    "SUPER_ADMIN_INVALID_INPUT",
                    err.errors?.[0]?.message || "Invalid password."
                ),
            };
        }
        /* If the model cannot be loaded (e.g. unit test), fall
           back to the base shape check only. The service layer
           re-applies `assertPasswordPolicy` before hashing, so
           the API is still protected. */
    }

    return { ok: true, value: base.value };
}

function checkTotp(res, totp_code, { required = true } = {}) {
    if (
        !required &&
        (totp_code === undefined || totp_code === null || totp_code === "")
    ) {
        return { ok: true, value: undefined };
    }
    if (!isPlainString(totp_code)) {
        return {
            ok: false,
            error: badRequest(
                res,
                "SUPER_ADMIN_MFA_REQUIRED",
                "totp_code is required."
            ),
        };
    }
    const clean = totp_code.trim().replace(/\s+/g, "");
    if (clean.length === 0 && !required) {
        return { ok: true, value: undefined };
    }
    if (
        clean.length < LIMITS.totpCode.min ||
        clean.length > LIMITS.totpCode.max ||
        !isTotpShaped(clean)
    ) {
        return {
            ok: false,
            error: badRequest(
                res,
                "SUPER_ADMIN_MFA_INVALID",
                "totp_code must be 6–8 digits."
            ),
        };
    }
    return { ok: true, value: clean };
}

function checkRecoveryKey(res, key, { required = true } = {}) {
    if (!required && (key === undefined || key === null || key === "")) {
        return { ok: true, value: undefined };
    }
    if (!isPlainString(key)) {
        return {
            ok: false,
            error: badRequest(
                res,
                "SUPER_ADMIN_RECOVERY_KEY_MISSING",
                "recovery_key is required."
            ),
        };
    }
    const clean = key.trim();
    if (clean.length < LIMITS.recoveryKey.min) {
        return {
            ok: false,
            error: badRequest(
                res,
                "SUPER_ADMIN_RECOVERY_KEY_INVALID",
                "recovery_key is malformed."
            ),
        };
    }
    if (clean.length > LIMITS.recoveryKey.max) {
        return {
            ok: false,
            error: badRequest(
                res,
                "SUPER_ADMIN_RECOVERY_KEY_INVALID",
                "recovery_key is too long."
            ),
        };
    }
    if (!isRecoveryKeyShaped(clean)) {
        return {
            ok: false,
            error: badRequest(
                res,
                "SUPER_ADMIN_RECOVERY_KEY_INVALID",
                "recovery_key is malformed."
            ),
        };
    }

    /* Normalize to the canonical dashed form so bcrypt
       compares against the exact string that was hashed. */
    const canonical = normalizeRecoveryKeyInput(clean);
    if (!canonical) {
        return {
            ok: false,
            error: badRequest(
                res,
                "SUPER_ADMIN_RECOVERY_KEY_INVALID",
                "recovery_key is malformed."
            ),
        };
    }
    return { ok: true, value: canonical };
}

/* =========================================================
   LOGIN (with MFA)
========================================================= */

function validateLoginBody(req, res, next) {
    const body = req.body || {};

    const extraCheck = rejectExtraKeys(res, body, ALLOWED_KEYS.login);
    if (extraCheck) return extraCheck;

    const { email, password, totp_code } = body;

    const emailCheck = checkEmail(res, email);
    if (!emailCheck.ok) return emailCheck.error;

    const passwordCheck = checkPassword(res, password);
    if (!passwordCheck.ok) return passwordCheck.error;

    const totpCheck = checkTotp(res, totp_code, { required: false });
    if (!totpCheck.ok) return totpCheck.error;

    req.body.email = emailCheck.value;
    req.body.password = passwordCheck.value;
    if (totpCheck.value !== undefined) {
        req.body.totp_code = totpCheck.value;
    } else {
        delete req.body.totp_code;
    }

    return next();
}

/* =========================================================
   RECOVERY LOGIN
========================================================= */

function validateRecoveryBody(req, res, next) {
    const body = req.body || {};

    const extraCheck = rejectExtraKeys(res, body, ALLOWED_KEYS.recovery);
    if (extraCheck) return extraCheck;

    const { email, recovery_key } = body;

    const emailCheck = checkEmail(res, email);
    if (!emailCheck.ok) return emailCheck.error;

    const keyCheck = checkRecoveryKey(res, recovery_key, {
        required: true,
    });
    if (!keyCheck.ok) return keyCheck.error;

    req.body.email = emailCheck.value;
    req.body.recovery_key = keyCheck.value;
    return next();
}

/* =========================================================
   REFRESH
   NOTE: the super-admin refresh token travels in the body
   as `refresh_token`. This is the intended contract for
   /api/super-admin/auth/refresh.
========================================================= */

function validateRefreshBody(req, res, next) {
    const body = req.body || {};

    const extraCheck = rejectExtraKeys(res, body, ALLOWED_KEYS.refresh);
    if (extraCheck) return extraCheck;

    const { refresh_token } = body;

    if (!isPlainString(refresh_token)) {
        return badRequest(
            res,
            "SUPER_ADMIN_REFRESH_TOKEN_MISSING",
            "refresh_token is required."
        );
    }

    const clean = refresh_token.trim();

    if (clean.length < LIMITS.refreshToken.min) {
        return badRequest(
            res,
            "SUPER_ADMIN_REFRESH_TOKEN_INVALID",
            "refresh_token is malformed."
        );
    }
    if (clean.length > LIMITS.refreshToken.max) {
        return badRequest(
            res,
            "SUPER_ADMIN_REFRESH_TOKEN_INVALID",
            "refresh_token is too long."
        );
    }
    if (!isJwtShaped(clean)) {
        return badRequest(
            res,
            "SUPER_ADMIN_REFRESH_TOKEN_INVALID",
            "refresh_token is malformed."
        );
    }

    req.body.refresh_token = clean;
    return next();
}

/* =========================================================
   LOGOUT
========================================================= */

function validateLogoutBody(req, res, next) {
    const body = req.body;
    if (body === null || body === undefined) return next();
    const extraCheck = rejectExtraKeys(res, body, ALLOWED_KEYS.logout);
    if (extraCheck) return extraCheck;
    return next();
}

/* =========================================================
   MFA ENROLLMENT
========================================================= */

function checkMfaPendingToken(res, token) {
    if (!isPlainString(token)) {
        return {
            ok: false,
            error: badRequest(
                res,
                "SUPER_ADMIN_MFA_PENDING_TOKEN_MISSING",
                "mfa_pending_token is required."
            ),
        };
    }
    const clean = token.trim();
    if (clean.length < LIMITS.mfaPending.min) {
        return {
            ok: false,
            error: badRequest(
                res,
                "SUPER_ADMIN_MFA_PENDING_TOKEN_INVALID",
                "mfa_pending_token is malformed."
            ),
        };
    }
    if (clean.length > LIMITS.mfaPending.max) {
        return {
            ok: false,
            error: badRequest(
                res,
                "SUPER_ADMIN_MFA_PENDING_TOKEN_INVALID",
                "mfa_pending_token is too long."
            ),
        };
    }
    if (!isJwtShaped(clean)) {
        return {
            ok: false,
            error: badRequest(
                res,
                "SUPER_ADMIN_MFA_PENDING_TOKEN_INVALID",
                "mfa_pending_token is malformed."
            ),
        };
    }
    return { ok: true, value: clean };
}

/* `recovery_key` is no longer accepted here because
   `superAdminAuthService.enrollMfa` does not consume it. */
function validateMfaEnrollBody(req, res, next) {
    const body = req.body || {};

    const extraCheck = rejectExtraKeys(res, body, ALLOWED_KEYS.mfaEnroll);
    if (extraCheck) return extraCheck;

    const tokenCheck = checkMfaPendingToken(res, body.mfa_pending_token);
    if (!tokenCheck.ok) return tokenCheck.error;

    req.body.mfa_pending_token = tokenCheck.value;
    return next();
}

function validateMfaConfirmBody(req, res, next) {
    const body = req.body || {};

    const extraCheck = rejectExtraKeys(res, body, ALLOWED_KEYS.mfaConfirm);
    if (extraCheck) return extraCheck;

    const tokenCheck = checkMfaPendingToken(res, body.mfa_pending_token);
    if (!tokenCheck.ok) return tokenCheck.error;

    const totpCheck = checkTotp(res, body.totp_code, { required: true });
    if (!totpCheck.ok) return totpCheck.error;

    req.body.mfa_pending_token = tokenCheck.value;
    req.body.totp_code = totpCheck.value;
    return next();
}

/* =========================================================
   CHANGE PASSWORD
   Mirrors superAdminAuthService.changePassword() inputs.
========================================================= */

function validateChangePasswordBody(req, res, next) {
    const body = req.body || {};

    const extraCheck = rejectExtraKeys(
        res,
        body,
        ALLOWED_KEYS.changePassword
    );
    if (extraCheck) return extraCheck;

    const { currentPassword, newPassword } = body;

    /* 🔴 FIX (round 7): `checkPassword` already sent the 400
       via its internal `badRequest`. Returning
       `currentCheck.error` propagates that already-sent
       response — it must NOT call `badRequest` again, or
       Express throws "Cannot set headers after they are
       sent" and the error handler fights the client with a
       second response attempt. Field-specific messages are
       preserved via the `fieldName` option. */
    const currentCheck = checkPassword(res, currentPassword, {
        fieldName: "currentPassword",
    });
    if (!currentCheck.ok) return currentCheck.error;

    const newCheck = checkNewPassword(res, newPassword);
    if (!newCheck.ok) return newCheck.error;

    if (currentCheck.value === newCheck.value) {
        return badRequest(
            res,
            "SUPER_ADMIN_INVALID_INPUT",
            "newPassword must differ from currentPassword."
        );
    }

    req.body.currentPassword = currentCheck.value;
    req.body.newPassword = newCheck.value;
    return next();
}

/* =========================================================
   RATE LIMITER FACTORY
========================================================= */

function makeSuperAdminAuthRateLimiter({
    login = { windowMs: 15 * 60 * 1000, max: 10, keyPrefix: "sa:login" },
    recovery = { windowMs: 60 * 60 * 1000, max: 5, keyPrefix: "sa:recovery" },
    refresh = { windowMs: 15 * 60 * 1000, max: 60, keyPrefix: "sa:refresh" },
    mfa = { windowMs: 10 * 60 * 1000, max: 10, keyPrefix: "sa:mfa" },
    changePassword = {
        windowMs: 60 * 60 * 1000,
        max: 10,
        keyPrefix: "sa:chpwd",
    },
} = {}) {
    function build(bucket, bucketName, keyGenerator) {
        if (bucket === false) {
            const disabled = function disabledRateLimiter(
                _req,
                _res,
                next
            ) {
                return next();
            };
            disabled.stop = function stop() {};
            return disabled;
        }
        if (!bucket || typeof bucket !== "object") {
            throw new TypeError(
                `[makeSuperAdminAuthRateLimiter] "${bucketName}" must be an object or false.`
            );
        }
        const { keyPrefix, ...rest } = bucket;
        return makeRateLimiter({
            ...rest,
            store: makeMemoryStore(),
            keyGenerator: (req) => {
                const prefix =
                    typeof keyPrefix === "string" && keyPrefix
                        ? keyPrefix
                        : `sa:${bucketName}`;
                return `${prefix}:${keyGenerator(req)}`;
            },
        });
    }

    return {
        login: build(login, "login", (req) => {
            const ip = resolveClientIp(req);
            const email =
                typeof req.body?.email === "string"
                    ? req.body.email.trim().toLowerCase()
                    : "";
            return `${ip}:${email}`;
        }),
        recovery: build(recovery, "recovery", (req) => {
            const ip = resolveClientIp(req);
            const email =
                typeof req.body?.email === "string"
                    ? req.body.email.trim().toLowerCase()
                    : "";
            return `${ip}:${email}`;
        }),
        refresh: build(refresh, "refresh", (req) => {
            return resolveClientIp(req);
        }),
        mfa: build(mfa, "mfa", (req) => {
            return resolveClientIp(req);
        }),
        /* changePassword bucket. Keyed by IP + super-admin
           id (from req.superAdmin, populated by the auth
           middleware). Falls back to IP only if the id is
           not attached. */
        changePassword: build(changePassword, "changePassword", (req) => {
            const ip = resolveClientIp(req);
            const id =
                (typeof req.superAdmin?.uuid === "string" &&
                    req.superAdmin.uuid) ||
                (typeof req.superAdmin?.id === "string" &&
                    req.superAdmin.id) ||
                "";
            return `${ip}:${id}`;
        }),
    };
}

/* =========================================================
   EXPORTS
========================================================= */

module.exports = {
    LIMITS,
    ALLOWED_KEYS,
    BCRYPT_MAX_INPUT_BYTES,
    RECOVERY_KEY_BASE32_LEN,
    RECOVERY_KEY_CANONICAL_LENGTH,
    BODY_METHODS,
    NO_BODY_METHODS,
    requireJsonBody,
    validateLoginBody,
    validateRecoveryBody,
    validateRefreshBody,
    validateLogoutBody,
    validateMfaEnrollBody,
    validateMfaConfirmBody,
    validateChangePasswordBody,
    makeSuperAdminAuthRateLimiter,
    makeRateLimiter,
    makeMemoryStore,
    normalizeIp,
    parseContentType,
    isJsonMediaType,
    requestHasBody,
    isJwtShaped,
    isRecoveryKeyShaped,
    normalizeRecoveryKeyInput,
    /* Standardised result shape: { ok, value } | { ok, error } */
    checkEmail,
    checkPassword,
    checkNewPassword,
    checkTotp,
    checkRecoveryKey,
    checkMfaPendingToken,
    isProduction,
    resolveClientIp,
};