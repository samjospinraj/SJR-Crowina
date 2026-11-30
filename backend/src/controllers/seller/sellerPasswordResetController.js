"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER PASSWORD RESET CONTROLLER

   FILE:
   src/controllers/seller/sellerPasswordResetController.js

   ROUTES SERVED
   ---------------------------------------------------------
   POST /api/seller/password-reset/request
   POST /api/seller/password-reset/resend
   GET  /api/seller/password-reset/verify
   POST /api/seller/password-reset/verify-otp
   POST /api/seller/password-reset/reset
   GET  /api/seller/password-reset/status/:resetId
   POST /api/seller/password-reset/cancel

   CONVENTIONS
   ---------------------------------------------------------
   • Never echo the raw reset token
   • Never echo the OTP
   • Never echo the password hash
   • Never leak whether a seller email exists
   • Always return { success, code, message, ... } on error
   • Service errors carry `.code` and `.statusCode`
========================================================= */

/* =========================================================
   SERVICE
========================================================= */

const {
    requestPasswordReset,
    resendPasswordReset,
    verifyPasswordResetToken,
    verifyPasswordResetOtp,
    resetPassword,
    cancelPasswordReset,
    getResetStatus,
} = require("../../services/seller/sellerPasswordResetService");

/* =========================================================
   HELPERS — REQUEST METADATA
========================================================= */

const getClientIp = (req) => {
    if (!req) return null;
    const forwarded = req.headers?.["x-forwarded-for"];
    if (typeof forwarded === "string" && forwarded.trim()) {
        return forwarded.split(",")[0].trim();
    }
    if (Array.isArray(forwarded) && forwarded.length) {
        return String(forwarded[0]).trim();
    }
    return req.ip || req.socket?.remoteAddress || null;
};

const getUserAgent = (req) => {
    const ua = req?.headers?.["user-agent"];
    if (ua === undefined || ua === null) return null;
    return String(ua).slice(0, 2000).trim() || null;
};

/* =========================================================
   HELPERS — SAFE BODY ACCESS
   ---------------------------------------------------------
   express-validator and express.json() can leave req.body
   undefined on malformed input. Never trust req.body shape.
========================================================= */

const safeBody = (req) => {
    if (!req || typeof req !== "object") return {};
    const body = req.body;
    if (!body || typeof body !== "object" || Array.isArray(body)) return {};
    return body;
};

const safeQuery = (req) => {
    if (!req || typeof req !== "object") return {};
    const q = req.query;
    if (!q || typeof q !== "object" || Array.isArray(q)) return {};
    return q;
};

const safeParams = (req) => {
    if (!req || typeof req !== "object") return {};
    const p = req.params;
    if (!p || typeof p !== "object" || Array.isArray(p)) return {};
    return p;
};

/* =========================================================
   HELPERS — NORMALIZE
========================================================= */

const normalizeString = (value) => {
    if (value === undefined || value === null) return "";
    return String(value).trim();
};

const normalizeEmail = (value) => normalizeString(value).toLowerCase();

const normalizeChannel = (value) => {
    const v = normalizeString(value).toLowerCase();
    return v || "email";
};

/* =========================================================
   HELPERS — SAFE INTEGER
   ---------------------------------------------------------
   resetId comes in as a string from routes. We accept only
   positive safe integers and return null otherwise so the
   service can respond with INVALID_RESET_ID rather than
   silently coercing "abc" → NaN → 500.
========================================================= */

const parsePositiveInt = (value) => {
    const raw = normalizeString(value);
    if (!raw) return null;
    if (!/^[1-9][0-9]*$/.test(raw)) return null;
    const n = Number(raw);
    if (!Number.isSafeInteger(n) || n <= 0) return null;
    return n;
};

/* =========================================================
   HELPERS — NO-STORE
   ---------------------------------------------------------
   Reset responses must never be cached. The route layer
   already sets these via noStore(), but we set them again
   so the controller is safe to call directly in tests.
========================================================= */

const setNoStore = (res) => {
    if (!res || typeof res.set !== "function") return;
    res.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
    res.set("Pragma", "no-cache");
    res.set("Expires", "0");
};

/* =========================================================
   HELPERS — ERROR HANDLER
   ---------------------------------------------------------
   The service throws errors of the shape:
     { code, statusCode, message, ...meta }

   We translate them to a JSON body that matches the rest
   of the seller API. Unknown errors are logged and turned
   into a generic 500 so stack traces never leak.
========================================================= */

const handleError = (res, error, fallbackMessage) => {
    const statusCode =
        Number.isInteger(error?.statusCode) &&
        error.statusCode >= 400 &&
        error.statusCode <= 599
            ? error.statusCode
            : 500;

    const code =
        typeof error?.code === "string" && error.code.trim()
            ? error.code.trim()
            : "INTERNAL_ERROR";

    const message =
        typeof error?.message === "string" && error.message.trim()
            ? error.message.trim()
            : fallbackMessage || "Something went wrong.";

    // Unknown errors → log once, hide details from the client.
    if (statusCode >= 500) {
        // eslint-disable-next-line no-console
        console.error("[SELLER PASSWORD RESET] Unhandled error:", {
            code,
            message: error?.message,
            stack: error?.stack,
        });
    }

    const body = {
        success: false,
        code,
        message,
    };

    // Propagate meta fields that the frontend needs to render
    // countdowns and lock notices. Never pass through anything
    // containing a raw token / OTP / hash.
    if (error?.remainingSeconds !== undefined) body.remainingSeconds = error.remainingSeconds;
    if (error?.resendAllowedAt !== undefined) body.resendAllowedAt = error.resendAllowedAt;
    if (error?.lockedUntil !== undefined) body.lockedUntil = error.lockedUntil;
    if (error?.expiresAt !== undefined) body.expiresAt = error.expiresAt;
    if (error?.attempts !== undefined) body.attempts = error.attempts;
    if (error?.maxAttempts !== undefined) body.maxAttempts = error.maxAttempts;
    if (error?.remainingAttempts !== undefined) body.remainingAttempts = error.remainingAttempts;
    if (error?.field !== undefined) body.field = error.field;

    setNoStore(res);
    return res.status(statusCode).json(body);
};

/* =========================================================
   HELPERS — SUCCESS ENVELOPE
========================================================= */

const sendSuccess = (res, statusCode, payload) => {
    setNoStore(res);
    return res.status(statusCode).json({
        success: true,
        ...payload,
    });
};

/* =========================================================
   POST /request
   ---------------------------------------------------------
   Body (via validator):
     • email    (required unless sellerId provided)
     • sellerId (optional — self-service flow)
     • channel  ("email" | "telegram")

   Response (always 200, even if seller not found):
     { success, requested:true, resetId?, channel, ... }

   Note: resetId is only returned when the seller exists.
   For unknown emails, only the generic success envelope is
   returned — this prevents email enumeration.
========================================================= */

const requestSellerPasswordReset = async (req, res) => {
    try {
        const body = safeBody(req);

        const email = normalizeEmail(body.email);
        const sellerId = parsePositiveInt(body.sellerId);
        const channel = normalizeChannel(body.channel);

        const result = await requestPasswordReset({
            email: email || null,
            sellerId: sellerId || null,
            channel,
            ipAddress: getClientIp(req),
            userAgent: getUserAgent(req),
        });

        return sendSuccess(res, 200, result);
    } catch (error) {
        return handleError(
            res,
            error,
            "Unable to process password reset request."
        );
    }
};

/* =========================================================
   POST /resend
   ---------------------------------------------------------
   Body:
     • resetId  (preferred — carries channel + cooldown)
     • email    (fallback when resetId lost)
     • channel  (optional override)
========================================================= */

const resendSellerPasswordReset = async (req, res) => {
    try {
        const body = safeBody(req);

        const resetId = parsePositiveInt(body.resetId);
        const email = normalizeEmail(body.email);
        const channel = normalizeChannel(body.channel);

        const result = await resendPasswordReset({
            resetId: resetId || null,
            email: email || null,
            channel,
            ipAddress: getClientIp(req),
            userAgent: getUserAgent(req),
        });

        return sendSuccess(res, 200, result);
    } catch (error) {
        return handleError(
            res,
            error,
            "Unable to resend password reset."
        );
    }
};

/* =========================================================
   GET /verify?token=...
   ---------------------------------------------------------
   Validates the raw token from the reset link. Does NOT
   consume it — the user still has to POST /reset with the
   same token + newPassword.

   Used to render the "Reset Password" screen after the
   user clicks the email link, so the frontend knows if the
   link is still valid before showing the form.
========================================================= */

const verifySellerPasswordResetToken = async (req, res) => {
    try {
        const query = safeQuery(req);
        const rawToken = normalizeString(query.token);

        const result = await verifyPasswordResetToken({ rawToken });

        return sendSuccess(res, 200, result);
    } catch (error) {
        return handleError(
            res,
            error,
            "Unable to verify password reset token."
        );
    }
};

/* =========================================================
   POST /verify-otp
   ---------------------------------------------------------
   Body:
     • resetId (required)
     • otp     (required — 6-digit)

   Verifies the Telegram OTP. Marks the reset as
   "verified" so the final /reset call can proceed without
   sending the OTP again. (The service also re-checks the
   OTP inside /reset as belt-and-braces.)
========================================================= */

const verifySellerPasswordResetOtp = async (req, res) => {
    try {
        const body = safeBody(req);
        const resetId = parsePositiveInt(body.resetId);
        const otp = normalizeString(body.otp);

        const result = await verifyPasswordResetOtp({
            resetId,
            otp,
        });

        return sendSuccess(res, 200, result);
    } catch (error) {
        return handleError(
            res,
            error,
            "Unable to verify password reset OTP."
        );
    }
};

/* =========================================================
   POST /reset
   ---------------------------------------------------------
   Body (validator enforces one of two paths):
     Path A — email link:
       • token       (raw reset token from link)
       • newPassword (required)
       • confirmPassword (optional, if sent must match)

     Path B — Telegram OTP:
       • resetId     (integer)
       • otp         (6-digit)
       • newPassword
       • confirmPassword (optional)

   Response:
     { success, sellerId, resetId, message }

   The raw password is never echoed back. Only a boolean
   "changed" signal is returned, which the client uses to
   redirect to /login.
========================================================= */

const resetSellerPassword = async (req, res) => {
    try {
        const body = safeBody(req);

        const rawToken = normalizeString(body.token);
        const resetId = parsePositiveInt(body.resetId);
        const otp = normalizeString(body.otp);
        const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";

        const result = await resetPassword({
            rawToken: rawToken || null,
            resetId: resetId || null,
            otp: otp || null,
            newPassword,
            ipAddress: getClientIp(req),
            userAgent: getUserAgent(req),
        });

        return sendSuccess(res, 200, result);
    } catch (error) {
        return handleError(
            res,
            error,
            "Unable to reset password."
        );
    }
};

/* =========================================================
   GET /status/:resetId
   ---------------------------------------------------------
   Safe status lookup. Returns the reset row without
   sensitive fields (tokenHash, otpHash, ipAddress, userAgent
   are already stripped by the service).

   Used by the frontend to poll after a resend so it can
   re-arm the countdown without an extra round-trip.
========================================================= */

const getSellerPasswordResetStatus = async (req, res) => {
    try {
        const params = safeParams(req);
        const resetId = parsePositiveInt(params.resetId);

        if (resetId === null) {
            const err = new Error("Reset ID must be a positive integer.");
            err.code = "INVALID_RESET_ID";
            err.statusCode = 400;
            throw err;
        }

        const result = await getResetStatus({ resetId });

        return sendSuccess(res, 200, result);
    } catch (error) {
        return handleError(
            res,
            error,
            "Unable to load password reset status."
        );
    }
};

/* =========================================================
   POST /cancel
   ---------------------------------------------------------
   Body:
     • resetId (required)

   Public endpoint so a user who mistyped their email can
   cancel without logging in (they wouldn't be able to if
   the reset was sent to the wrong address anyway).

   Idempotent — cancelling an already-cancelled reset
   returns { success:true, alreadyCancelled:true }.
========================================================= */

const cancelSellerPasswordReset = async (req, res) => {
    try {
        const body = safeBody(req);
        const resetId = parsePositiveInt(body.resetId);

        if (resetId === null) {
            const err = new Error("Reset ID must be a positive integer.");
            err.code = "INVALID_RESET_ID";
            err.statusCode = 400;
            throw err;
        }

        const result = await cancelPasswordReset({ resetId });

        return sendSuccess(res, 200, result);
    } catch (error) {
        return handleError(
            res,
            error,
            "Unable to cancel password reset."
        );
    }
};

/* =========================================================
   EXPORTS — MATCH ROUTE FILE
   ---------------------------------------------------------
   sellerPasswordResetRoutes.js expects exactly these names.
========================================================= */

module.exports = {
    requestSellerPasswordReset,
    resendSellerPasswordReset,
    verifySellerPasswordResetToken,
    verifySellerPasswordResetOtp,
    resetSellerPassword,
    getSellerPasswordResetStatus,
    cancelSellerPasswordReset,
};

/* =========================================================
   BACKWARD-COMPAT ALIASES
   ---------------------------------------------------------
   Older / future routes may use the shorter names.
   Keeping both prevents the "controller undefined" bug
   you hit in sellerAuthRoutes.js.
========================================================= */

module.exports.request       = requestSellerPasswordReset;
module.exports.resend        = resendSellerPasswordReset;
module.exports.verifyToken   = verifySellerPasswordResetToken;
module.exports.verifyOtp     = verifySellerPasswordResetOtp;
module.exports.reset         = resetSellerPassword;
module.exports.status        = getSellerPasswordResetStatus;
module.exports.cancel        = cancelSellerPasswordReset;

/* =========================================================
   ES-INTEROP DEFAULT
   ---------------------------------------------------------
   Some test harnesses and bundlers import the module as
   `import controller from "..."` and expect `.default`.
   Harmless in CJS.
========================================================= */

module.exports.default = module.exports;