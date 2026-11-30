"use strict";

/* =========================================================
   SJR CROWNIA
   MODERATOR AUTH CONTROLLER

   FILE:
   src/controllers/moderator/moderatorAuthController.js

   FIXES (this revision)
   ---------------------------------------------------------
   • fail() now redacts err.message for 5xx errors in
     production (parity with adminSellerController.sendError).
     Previously any error carrying .status had its message
     echoed verbatim, so a wrapped 500 with a stack-fragment
     message could leak column names / file paths.
   • All 4xx/409/400 branches of fail() now set no-store
     headers. SequelizeValidationError and
     SequelizeUniqueConstraintError previously emitted
     cacheable bodies.
   • The 401 in me() now sets WWW-Authenticate.
========================================================= */

const moderatorAuthService = require(
    "../../services/moderator/moderatorAuthService"
);

/* =========================================================
   HELPERS
========================================================= */

const IS_PRODUCTION = process.env.NODE_ENV === "production";

function setNoStore(res) {
    if (typeof res?.set !== "function") return;
    res.set(
        "Cache-Control",
        "no-store, no-cache, must-revalidate, private"
    );
    res.set("Pragma", "no-cache");
    res.set("Expires", "0");
}

function ok(res, status, payload) {
    setNoStore(res);
    return res.status(status).json(payload);
}

/**
 * Normalize any error into the standard auth error envelope.
 *
 * Redaction policy:
 *   • 4xx: echo err.message (caller-facing)
 *   • 5xx + production: replace with a generic string
 *   • 5xx + non-production: echo err.message
 */
function fail(res, next, err) {
    if (!err) {
        setNoStore(res);
        return res.status(500).json({
            success: false,
            code: "MODERATOR_INTERNAL_ERROR",
            message: "An unexpected error occurred.",
        });
    }

    if (
        Number.isInteger(err.status) &&
        err.status >= 400 &&
        err.status < 600
    ) {
        const isClientError = err.status < 500;
        const message =
            isClientError || !IS_PRODUCTION
                ? err.message || "Request failed."
                : "Request failed.";

        const body = {
            success: false,
            code: err.code || "MODERATOR_ERROR",
            message,
        };

        if (err.locked_until) body.locked_until = err.locked_until;
        if (Array.isArray(err.errors)) body.errors = err.errors;

        setNoStore(res);
        return res.status(err.status).json(body);
    }

    if (err.name === "SequelizeValidationError") {
        setNoStore(res);
        return res.status(400).json({
            success: false,
            code: "MODERATOR_VALIDATION_ERROR",
            message: "Invalid moderator data.",
            errors:
                err.errors?.map((e) => ({
                    field: e.path,
                    message: e.message,
                })) || [],
        });
    }

    if (err.name === "SequelizeUniqueConstraintError") {
        setNoStore(res);
        return res.status(409).json({
            success: false,
            code: "MODERATOR_CONFLICT",
            message: "A moderator with this information already exists.",
        });
    }

    return next(err);
}

/* =========================================================
   POST /auth/login
========================================================= */

async function login(req, res, next) {
    try {
        const { email, password } = req.body;

        const result = await moderatorAuthService.login({
            email,
            password,
        });

        return ok(res, 200, {
            success: true,
            moderator: result.moderator,
            access_token: result.access_token,
            refresh_token: result.refresh_token,
            token_type: result.token_type,
            expires_in: result.expires_in,
            expires_in_human: result.expires_in_human,
            refresh_expires_in: result.refresh_expires_in,
            refresh_expires_in_human: result.refresh_expires_in_human,
        });
    } catch (err) {
        return fail(res, next, err);
    }
}

/* =========================================================
   POST /auth/refresh
========================================================= */

async function refresh(req, res, next) {
    try {
        const { refresh_token } = req.body;

        const result = await moderatorAuthService.refresh({
            refresh_token,
        });

        const payload = {
            success: true,
            moderator: result.moderator,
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
        return fail(res, next, err);
    }
}

/* =========================================================
   POST /auth/logout
========================================================= */

async function logout(req, res, next) {
    try {
        const result = await moderatorAuthService.logout({
            authorization: req.headers?.authorization || null,
        });

        setNoStore(res);
        return res.status(200).json({
            success: true,
            ok: result?.ok !== false,
        });
    } catch (err) {
        return fail(res, next, err);
    }
}

/* =========================================================
   GET /auth/me
========================================================= */

async function me(req, res, next) {
    try {
        if (
            !req.moderator ||
            typeof req.moderator !== "object" ||
            !req.moderator.uuid
        ) {
            setNoStore(res);
            res.set(
                "WWW-Authenticate",
                'Bearer realm="sjr-crownia-moderator"'
            );
            return res.status(401).json({
                success: false,
                code: "MODERATOR_NOT_AUTHENTICATED",
                message: "Moderator authentication is required.",
            });
        }

        const publicModerator = await moderatorAuthService.me(
            req.moderator.uuid
        );

        return ok(res, 200, {
            success: true,
            moderator: publicModerator,
        });
    } catch (err) {
        return fail(res, next, err);
    }
}

/* =========================================================
   EXPORTS
========================================================= */

module.exports = {
    login,
    refresh,
    logout,
    me,
};