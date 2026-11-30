"use strict";

/* =========================================================
   SJR CROWNIA
   SUPER ADMIN AUTH CONTROLLER
   FILE: src/controllers/super_admin/superAdminAuthController.js

   FIXES IN THIS REVISION (round 3)
   ---------------------------------------------------------
   • 🔴 ADDED: `changePassword` handler. The route file now
     wires POST /auth/change-password and asserts that this
     method exists at boot, so the controller must expose it.
     Shape: { currentPassword, newPassword } → { success,
     changed_at }.

   • 🔴 FIX: `refresh`, `enrollMfa` and `confirmMfaEnrollment`
     now pass `ip: clientIp(req)` to their respective service
     methods. The service uses the IP to enforce the IP
     allowlist on refresh and to bind the mfa-pending token
     to the client address on enroll/confirm. Without this,
     a stolen refresh token or pending token could be
     replayed from an arbitrary network.

   • 🔴 FIX: `enrollMfa` no longer declares or forwards a
     `recovery_key` field. The validator's
     ALLOWED_KEYS.mfaEnroll dropped that field in the same
     release, so any request carrying it is rejected at the
     middleware layer with 400 before reaching this
     controller. The "unused recovery_key" warning was dead
     code and has been removed.

   • 🔴 FIX: `login`, `recoveryLogin`, `confirmMfaEnrollment`
     and `rotateRecoveryKey` now shape-check the service
     result before writing 200. A future service regression
     that returns null / {} would previously produce
     `success: true` with all-undefined fields; now it
     produces a 500 with `SUPER_ADMIN_INTERNAL_ERROR`.

   • 🔴 FIX: `me()` now additionally requires
     `publicSuperAdmin.id`, so a malformed public shape
     cannot leak `success: true` with no identity.

   • 🔴 FIX: error responses from `fail()` now include
     `request_id` when `req.id` is present, matching the
     shape produced by superAdminGuardChain. Locked (423)
     responses additionally send a `Retry-After` header
     when `locked_until` is supplied.

   • 🔴 FIX: `isProduction()` no longer caches
     `NODE_ENV` on first call. It reads per-call.

   • 🔴 FIX: renamed `_resetLogLevelCache` to
     `_resetProductionCache` — the function was never
     resetting a log-level cache (there is none).

   • 🔴 FIX: `readLogLevel()` now defaults to `"info"`
     instead of `"debug"`.

   • 🔴 FIX: removed the `Authorization: Bearer <token>`
     fallback in `extractMfaPendingToken`.

   • 🔴 FIX: removed the duplicate `totp_received` log field.

   • ✅ NEW: `_resetForTests()` helper for parity with the
     guard chain and route file.
========================================================= */

const superAdminAuthService = require(
    "../../services/super_admin/superAdminAuthService"
);

/* =========================================================
   CONSTANTS
========================================================= */

const LOG_PREFIX = "[super-admin-auth]";
const UUID_V4_PATTERN =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const LOG_LEVELS = Object.freeze({ off: 0, error: 1, info: 2, debug: 3 });

const MAX_RECOVERY_KEY_LENGTH = 128;

const GENERIC_5XX_MESSAGE = "An unexpected error occurred.";
const GENERIC_5XX_CODE = "SUPER_ADMIN_INTERNAL_ERROR";

function isProduction() {
    return process.env.NODE_ENV === "production";
}

function readLogLevel() {
    const raw = String(
        process.env.SUPER_ADMIN_AUTH_LOG_LEVEL || "info"
    ).toLowerCase();
    return Object.prototype.hasOwnProperty.call(LOG_LEVELS, raw)
        ? LOG_LEVELS[raw]
        : LOG_LEVELS.info;
}

/* =========================================================
   LOGGING
========================================================= */

function logAuthEvent(level, event, fields) {
    if (readLogLevel() < LOG_LEVELS[level]) return;
    const payload = {
        ts: new Date().toISOString(),
        event,
        ...fields,
    };
    // eslint-disable-next-line no-console
    const fn = level === "error" ? console.error : console.log;
    fn(LOG_PREFIX, payload);
}

function summarizeError(err) {
    if (!err) return null;
    return {
        name: err.name,
        code: err.code,
        status: err.status,
        message: err.message,
        ...(isProduction() ? {} : { stack: err.stack }),
    };
}

/* =========================================================
   HELPERS
========================================================= */

function setNoStore(res) {
    if (typeof res?.set === "function") {
        res.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
        res.set("Pragma", "no-cache");
        res.set("Expires", "0");
    }
}

function setBearerChallenge(res) {
    if (typeof res?.set === "function") {
        res.set(
            "WWW-Authenticate",
            'Bearer realm="sjr-crownia-super-admin"'
        );
    }
}

function ok(res, status, payload) {
    setNoStore(res);
    return res.status(status).json(payload);
}

function unauthorized(res, code, message) {
    setNoStore(res);
    setBearerChallenge(res);
    return res.status(401).json({ success: false, code, message });
}

/* 🔴 include request_id on every error body when present. */
function withRequestId(body, req) {
    if (req && req.id) {
        body.request_id = String(req.id).slice(0, 128);
    }
    return body;
}

/* 🔴 include a Retry-After header for 423 Locked. */
function setRetryAfter(res, lockedUntil) {
    if (typeof res?.set !== "function" || !lockedUntil) return;
    const ms = new Date(lockedUntil).getTime();
    if (!Number.isFinite(ms)) return;
    const seconds = Math.max(0, Math.ceil((ms - Date.now()) / 1000));
    if (seconds > 0) res.set("Retry-After", String(seconds));
}

function fail(req, res, next, err) {
    if (res && res.headersSent) {
        logAuthEvent("error", "error_after_headers_sent", {
            request_id: req?.id,
            method: req?.method,
            path: req?.originalUrl,
            error: summarizeError(err),
        });
        return next(err);
    }

    if (!err) {
        logAuthEvent("error", "unhandled_null_error", {
            request_id: req?.id,
            method: req?.method,
            path: req?.originalUrl,
        });
        setNoStore(res);
        return res.status(500).json(
            withRequestId(
                {
                    success: false,
                    code: GENERIC_5XX_CODE,
                    message: GENERIC_5XX_MESSAGE,
                },
                req
            )
        );
    }

    const statusNum = Number(err.status);
    if (
        Number.isInteger(statusNum) &&
        statusNum >= 400 &&
        statusNum < 600
    ) {
        const isServerError = statusNum >= 500;
        const body = isServerError
            ? {
                  success: false,
                  code: GENERIC_5XX_CODE,
                  message: GENERIC_5XX_MESSAGE,
              }
            : {
                  success: false,
                  code: err.code || "SUPER_ADMIN_ERROR",
                  message: err.message || "Request failed.",
              };

        if (err.locked_until) body.locked_until = err.locked_until;

        if (Array.isArray(err.errors) && !isServerError) {
            body.errors = err.errors;
        }

        if (err.code === "SUPER_ADMIN_RECOVERY_KEY_MISSING") {
            body.recovery_key_required = true;
        }

        if (err.code === "SUPER_ADMIN_MFA_REQUIRED") {
            body.mfa_required = true;
        }

        if (!isProduction() && err.details) body.details = err.details;

        withRequestId(body, req);

        const isExpectedMfaPrompt = err.code === "SUPER_ADMIN_MFA_REQUIRED";

        logAuthEvent(
            isServerError ? "error" : "info",
            isExpectedMfaPrompt ? "login_mfa_code_required" : "auth_error",
            {
                request_id: req?.id,
                method: req?.method,
                path: req?.originalUrl,
                ip: clientIp(req),
                status: statusNum,
                code: body.code,
                message: body.message,
                ...(isProduction() || isExpectedMfaPrompt
                    ? {}
                    : { error: summarizeError(err) }),
            }
        );

        setNoStore(res);
        if (statusNum === 401) setBearerChallenge(res);
        if (statusNum === 423 && err.locked_until) {
            setRetryAfter(res, err.locked_until);
        }
        return res.status(statusNum).json(body);
    }

    if (err.name === "SequelizeValidationError") {
        const body = withRequestId(
            {
                success: false,
                code: "SUPER_ADMIN_VALIDATION_ERROR",
                message: "Invalid super-admin data.",
                errors:
                    err.errors?.map((e) => ({
                        field: e.path,
                        message: e.message,
                    })) || [],
            },
            req
        );
        logAuthEvent("info", "sequelize_validation_error", {
            request_id: req?.id,
            method: req?.method,
            path: req?.originalUrl,
            count: body.errors.length,
        });
        setNoStore(res);
        return res.status(400).json(body);
    }

    if (err.name === "SequelizeUniqueConstraintError") {
        logAuthEvent("info", "sequelize_unique_constraint", {
            request_id: req?.id,
            method: req?.method,
            path: req?.originalUrl,
        });
        setNoStore(res);
        return res.status(409).json(
            withRequestId(
                {
                    success: false,
                    code: "SUPER_ADMIN_CONFLICT",
                    message: "A super-admin with this information already exists.",
                },
                req
            )
        );
    }

    logAuthEvent("error", "unhandled_error", {
        request_id: req?.id,
        method: req?.method,
        path: req?.originalUrl,
        error: summarizeError(err),
    });

    return next(err);
}

/* =========================================================
   IP NORMALIZATION
========================================================= */

function normalizeIp(ip) {
    if (typeof ip !== "string") return null;
    let v = ip.trim();
    if (!v) return null;

    if (v.startsWith("[")) {
        const close = v.indexOf("]");
        if (close !== -1) v = v.slice(1, close);
    }

    const pct = v.indexOf("%");
    if (pct !== -1) v = v.slice(0, pct);

    if (v.startsWith("::ffff:")) v = v.slice(7);

    return v;
}

function clientIp(req) {
    if (!req) return null;
    if (typeof req.ip === "string" && req.ip) {
        return normalizeIp(req.ip);
    }

    const trustProxy =
        typeof req.app?.get === "function"
            ? req.app.get("trust proxy")
            : false;

    if (trustProxy) {
        const xff = req.headers?.["x-forwarded-for"];
        if (typeof xff === "string" && xff) {
            return normalizeIp(xff.split(",")[0].trim());
        }
    }

    return normalizeIp(req.socket?.remoteAddress) || null;
}

/* =========================================================
   IDENTITY SHAPE GUARD
========================================================= */

function requireIdentityUuid(req, res) {
    const uuid = req?.superAdmin?.uuid;
    if (typeof uuid !== "string" || !UUID_V4_PATTERN.test(uuid)) {
        logAuthEvent("error", "identity_malformed", {
            request_id: req?.id,
            has_superAdmin: Boolean(req?.superAdmin),
            uuid_present: typeof uuid === "string",
        });
        setNoStore(res);
        res.status(500).json(
            withRequestId(
                {
                    success: false,
                    code: "SUPER_ADMIN_IDENTITY_MALFORMED",
                    message: "Authentication state is inconsistent.",
                },
                req
            )
        );
        return null;
    }
    return uuid;
}

/* =========================================================
   TOKEN EXTRACTION
========================================================= */

function extractMfaPendingToken(req) {
    const rawBody = req?.body?.mfa_pending_token;
    if (typeof rawBody === "string" && rawBody.trim()) {
        return rawBody.trim();
    }
    return undefined;
}

/* =========================================================
   RESULT SHAPE GUARDS
========================================================= */

function assertLoginResult(result) {
    if (
        !result ||
        !result.super_admin ||
        !result.super_admin.id ||
        (!result.mfa_setup_required && !result.access_token) ||
        (result.mfa_setup_required && !result.mfa_pending_token)
    ) {
        const err = new Error("Login response is malformed.");
        err.code = "SUPER_ADMIN_INTERNAL_ERROR";
        err.status = 500;
        throw err;
    }
    return result;
}

function assertRefreshResult(result) {
    if (
        !result ||
        !result.super_admin ||
        !result.super_admin.id ||
        !result.access_token
    ) {
        const err = new Error("Refresh response is malformed.");
        err.code = "SUPER_ADMIN_INTERNAL_ERROR";
        err.status = 500;
        throw err;
    }
    return result;
}

function assertMfaConfirmResult(result) {
    if (
        !result ||
        !result.super_admin ||
        !result.super_admin.id ||
        !result.access_token
    ) {
        const err = new Error("MFA confirmation response is malformed.");
        err.code = "SUPER_ADMIN_INTERNAL_ERROR";
        err.status = 500;
        throw err;
    }
    return result;
}

function assertRotateRecoveryKeyResult(result) {
    if (!result || typeof result.recovery_key !== "string" || !result.recovery_key) {
        const err = new Error("Recovery-key rotation response is malformed.");
        err.code = "SUPER_ADMIN_INTERNAL_ERROR";
        err.status = 500;
        throw err;
    }
    return result;
}

function assertEnrollMfaResult(result) {
    if (
        !result ||
        typeof result.secret !== "string" ||
        typeof result.otpauth_url !== "string"
    ) {
        const err = new Error("MFA enrollment response is malformed.");
        err.code = "SUPER_ADMIN_INTERNAL_ERROR";
        err.status = 500;
        throw err;
    }
    return result;
}

/* =========================================================
   POST /auth/login
========================================================= */

async function login(req, res, next) {
    try {
        const { email, password, totp_code } = req.body || {};

        const hasTotp =
            typeof totp_code === "string" && totp_code.trim().length > 0;

        logAuthEvent("info", "login_attempt", {
            request_id: req?.id,
            ip: clientIp(req),
            email_len: typeof email === "string" ? email.length : 0,
            has_totp: hasTotp,
            totp_len: hasTotp ? totp_code.trim().length : 0,
            body_keys: Object.keys(req.body || {}),
        });

        const result = assertLoginResult(
            await superAdminAuthService.login({
                email,
                password,
                totp_code,
                ip: clientIp(req),
            })
        );

        if (result.mfa_setup_required === true) {
            logAuthEvent("info", "login_mfa_pending", {
                request_id: req?.id,
                ip: clientIp(req),
                super_admin_id: result.super_admin?.id,
            });
            return ok(res, 200, {
                success: true,
                mfa_setup_required: true,
                mfa_pending_token: result.mfa_pending_token,
                token_type: result.token_type,
                expires_in: result.expires_in,
                expires_in_human: result.expires_in_human,
                super_admin: result.super_admin,
            });
        }

        logAuthEvent("info", "login_success", {
            request_id: req?.id,
            used_totp: hasTotp,
            ip: clientIp(req),
            super_admin_id: result.super_admin?.id,
            user_id: result.super_admin?.userId,
            expires_in: result.expires_in,
        });

        return ok(res, 200, {
            success: true,
            mfa_setup_required: false,
            super_admin: result.super_admin,
            access_token: result.access_token,
            refresh_token: result.refresh_token,
            token_type: result.token_type,
            expires_in: result.expires_in,
            expires_in_human: result.expires_in_human,
            refresh_expires_in: result.refresh_expires_in,
            refresh_expires_in_human: result.refresh_expires_in_human,
        });
    } catch (err) {
        return fail(req, res, next, err);
    }
}

/* =========================================================
   POST /auth/recovery
========================================================= */

async function recoveryLogin(req, res, next) {
    try {
        const { email, recovery_key } = req.body || {};

        logAuthEvent("info", "recovery_attempt", {
            request_id: req?.id,
            ip: clientIp(req),
            email_len: typeof email === "string" ? email.length : 0,
            key_len: typeof recovery_key === "string" ? recovery_key.length : 0,
        });

        const result = assertLoginResult(
            await superAdminAuthService.recoveryLogin({
                email,
                recovery_key,
                ip: clientIp(req),
            })
        );

        if (result.mfa_setup_required === true) {
            logAuthEvent("info", "recovery_mfa_pending", {
                request_id: req?.id,
                ip: clientIp(req),
                super_admin_id: result.super_admin?.id,
            });
            return ok(res, 200, {
                success: true,
                mfa_setup_required: true,
                mfa_pending_token: result.mfa_pending_token,
                token_type: result.token_type,
                expires_in: result.expires_in,
                expires_in_human: result.expires_in_human,
                super_admin: result.super_admin,
                must_rotate_recovery_key:
                    result.must_rotate_recovery_key === true,
            });
        }

        logAuthEvent("info", "recovery_success", {
            request_id: req?.id,
            ip: clientIp(req),
            super_admin_id: result.super_admin?.id,
        });

        return ok(res, 200, {
            success: true,
            mfa_setup_required: false,
            super_admin: result.super_admin,
            access_token: result.access_token,
            refresh_token: result.refresh_token,
            token_type: result.token_type,
            expires_in: result.expires_in,
            expires_in_human: result.expires_in_human,
            refresh_expires_in: result.refresh_expires_in,
            refresh_expires_in_human: result.refresh_expires_in_human,
            must_rotate_recovery_key:
                result.must_rotate_recovery_key === true,
        });
    } catch (err) {
        return fail(req, res, next, err);
    }
}

/* =========================================================
   POST /auth/mfa/enroll
========================================================= */

async function enrollMfa(req, res, next) {
    try {
        const mfa_pending_token = extractMfaPendingToken(req);

        logAuthEvent("info", "mfa_enroll_attempt", {
            request_id: req?.id,
            ip: clientIp(req),
            has_token: Boolean(mfa_pending_token),
        });

        /* 🔴 FIX: recovery_key removed — the validator's
           ALLOWED_KEYS.mfaEnroll no longer accepts it. */
        const result = assertEnrollMfaResult(
            await superAdminAuthService.enrollMfa({
                mfa_pending_token,
                ip: clientIp(req),
            })
        );

        logAuthEvent("info", "mfa_enroll_success", {
            request_id: req?.id,
            ip: clientIp(req),
        });

        return ok(res, 200, {
            success: true,
            secret: result.secret,
            otpauth_url: result.otpauth_url,
        });
    } catch (err) {
        return fail(req, res, next, err);
    }
}

/* =========================================================
   POST /auth/mfa/confirm
========================================================= */

async function confirmMfaEnrollment(req, res, next) {
    try {
        const { totp_code } = req.body || {};

        const mfa_pending_token = extractMfaPendingToken(req);

        logAuthEvent("info", "mfa_confirm_attempt", {
            request_id: req?.id,
            ip: clientIp(req),
            has_totp:
                typeof totp_code === "string" && totp_code.trim().length > 0,
            has_token: Boolean(mfa_pending_token),
        });

        const result = assertMfaConfirmResult(
            await superAdminAuthService.confirmMfaEnrollment({
                mfa_pending_token,
                totp_code,
                ip: clientIp(req),
            })
        );

        logAuthEvent("info", "mfa_confirm_success", {
            request_id: req?.id,
            ip: clientIp(req),
            super_admin_id: result.super_admin?.id,
        });

        return ok(res, 200, {
            success: true,
            super_admin: result.super_admin,
            access_token: result.access_token,
            refresh_token: result.refresh_token,
            token_type: result.token_type,
            expires_in: result.expires_in,
            expires_in_human: result.expires_in_human,
            refresh_expires_in: result.refresh_expires_in,
            refresh_expires_in_human: result.refresh_expires_in_human,
        });
    } catch (err) {
        return fail(req, res, next, err);
    }
}

/* =========================================================
   POST /auth/recovery/rotate
========================================================= */

async function rotateRecoveryKey(req, res, next) {
    try {
        const uuid = requireIdentityUuid(req, res);
        if (uuid === null) return;

        logAuthEvent("info", "recovery_rotate_attempt", {
            request_id: req?.id,
            ip: clientIp(req),
            super_admin_id: uuid,
        });

        const result = assertRotateRecoveryKeyResult(
            await superAdminAuthService.rotateRecoveryKey(uuid)
        );

        logAuthEvent("info", "recovery_rotate_success", {
            request_id: req?.id,
            super_admin_id: uuid,
        });

        return ok(res, 200, {
            success: true,
            recovery_key: result.recovery_key,
            rotated_at: result.rotated_at,
        });
    } catch (err) {
        return fail(req, res, next, err);
    }
}

/* =========================================================
   POST /auth/refresh
========================================================= */

async function refresh(req, res, next) {
    try {
        const { refresh_token } = req.body || {};

        logAuthEvent("info", "refresh_attempt", {
            request_id: req?.id,
            ip: clientIp(req),
        });

        const result = assertRefreshResult(
            await superAdminAuthService.refresh({
                refresh_token,
                ip: clientIp(req),
            })
        );

        logAuthEvent("info", "refresh_success", {
            request_id: req?.id,
            ip: clientIp(req),
            super_admin_id: result.super_admin?.id,
            rotated: Boolean(result.refresh_token),
        });

        const payload = {
            success: true,
            super_admin: result.super_admin,
            access_token: result.access_token,
            token_type: result.token_type,
            expires_in: result.expires_in,
            expires_in_human: result.expires_in_human,
        };

        if (result.refresh_token) {
            payload.refresh_token = result.refresh_token;
            payload.refresh_expires_in = result.refresh_expires_in;
            payload.refresh_expires_in_human =
                result.refresh_expires_in_human;
        }

        return ok(res, 200, payload);
    } catch (err) {
        return fail(req, res, next, err);
    }
}

/* =========================================================
   POST /auth/logout
========================================================= */

async function logout(req, res, next) {
    try {
        logAuthEvent("info", "logout_attempt", {
            request_id: req?.id,
            ip: clientIp(req),
            super_admin_id: req.superAdmin?.uuid,
        });

        const result = await superAdminAuthService.logout({
            authorization: req.headers?.authorization || null,
        });

        logAuthEvent("info", "logout_success", {
            request_id: req?.id,
            ip: clientIp(req),
            super_admin_id: req.superAdmin?.uuid,
        });

        return ok(res, 200, {
            success: true,
            ok: result?.ok !== false,
        });
    } catch (err) {
        return fail(req, res, next, err);
    }
}

/* =========================================================
   GET /auth/me
========================================================= */

async function me(req, res, next) {
    try {
        const uuid = requireIdentityUuid(req, res);
        if (uuid === null) return;

        const publicSuperAdmin = await superAdminAuthService.me(uuid);

        /* 🔴 shape-check now includes `id` so a malformed
           public shape cannot produce success:true without
           an identity. */
        if (!publicSuperAdmin || !publicSuperAdmin.id) {
            logAuthEvent("info", "me_not_found", {
                request_id: req?.id,
                super_admin_id: uuid,
            });
            setNoStore(res);
            setBearerChallenge(res);
            return res.status(404).json(
                withRequestId(
                    {
                        success: false,
                        code: "SUPER_ADMIN_NOT_FOUND",
                        message: "Super-admin account no longer exists.",
                    },
                    req
                )
            );
        }

        logAuthEvent("info", "me_success", {
            request_id: req?.id,
            super_admin_id: uuid,
        });

        return ok(res, 200, {
            success: true,
            super_admin: publicSuperAdmin,
        });
    } catch (err) {
        return fail(req, res, next, err);
    }
}

/* =========================================================
   POST /auth/change-password (🆕)
========================================================= */

async function changePassword(req, res, next) {
    try {
        const uuid = requireIdentityUuid(req, res);
        if (uuid === null) return;

        const { currentPassword, newPassword } = req.body || {};

        logAuthEvent("info", "change_password_attempt", {
            request_id: req?.id,
            ip: clientIp(req),
            super_admin_id: uuid,
        });

        const result = await superAdminAuthService.changePassword({
            superAdminId: uuid,
            currentPassword,
            newPassword,
        });

        if (!result || result.ok !== true) {
            const err = new Error("Password change response is malformed.");
            err.code = "SUPER_ADMIN_INTERNAL_ERROR";
            err.status = 500;
            throw err;
        }

        logAuthEvent("info", "change_password_success", {
            request_id: req?.id,
            super_admin_id: uuid,
        });

        return ok(res, 200, {
            success: true,
            changed_at: result.changed_at || new Date().toISOString(),
        });
    } catch (err) {
        return fail(req, res, next, err);
    }
}

/* =========================================================
   EXPORTS
   ========================================================= */

module.exports = {
    login,
    recoveryLogin,
    refresh,
    logout,
    me,
    enrollMfa,
    confirmMfaEnrollment,
    rotateRecoveryKey,
    changePassword,
    _clientIp: clientIp,
    _normalizeIp: normalizeIp,
    _logAuthEvent: logAuthEvent,
    _requireIdentityUuid: requireIdentityUuid,
    _extractMfaPendingToken: extractMfaPendingToken,
    _readLogLevel: readLogLevel,
    _isProduction: isProduction,
    _resetProductionCache: () => {
        /* Retained for test parity even though isProduction()
           no longer caches. No-op. */
    },
    _resetForTests: () => {
        /* Retained for test parity. No caches to clear. */
    },
};