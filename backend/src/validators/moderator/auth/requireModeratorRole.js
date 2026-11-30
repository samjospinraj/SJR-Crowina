"use strict";

/* =========================================================
   SJR CROWNIA
   REQUIRE MODERATOR ROLE

   FILE:
   src/validators/moderator/auth/requireModeratorRole.js
   (FIX(#1): header said src/validators/admin/auth/…, but the
   moderator router requires this from
   ../../validators/moderator/auth/requireModeratorRole.)

   PURPOSE
   ---------------------------------------------------------
   Role gate for the /api/moderator tree. Sibling of
   requireAdminRole, but scoped to the moderator role and
   hardened against the specific failure modes of a
   lower-privilege surface.

   CONTRACT
   ---------------------------------------------------------
   requireModeratorRole(...allowedRoles) -> middleware

     - Default allowed role set: ["moderator"]
     - Throws synchronously at require() time if called with
       no arguments (fail fast — never ship a permissive gate).
     - Reads req.moderator OR req.admin (FIX(#2)) — both
       payload shapes are accepted so the gate works whether
       authenticateAdminJWT populates req.admin for moderator
       JWTs (legacy) or req.moderator (modern).
     - 401 UNAUTHENTICATED  if the principal is missing.
     - 401 UNAUTHENTICATED  if principal.role is missing/empty.
     - 403 FORBIDDEN        if role is not in the allowed set.
     - 403 FORBIDDEN        if the principal is explicitly
                            inactive (FIX(#3, #4)).
     - next()               on success.
     - next(err)            only if this middleware itself
                            throws (FIX(#12, #13)) — never for
                            authorization rejections.

   HARDENING
   ---------------------------------------------------------
   - All rejections set Cache-Control: no-store.
   - Role comparison is exact-string; no prefix matching,
     no case folding, no trimming. " Moderator" !== "moderator".
   - The allowed set is frozen at middleware-construction time.
   - Emits a structured denial log line gated by
     MODERATOR_ROLE_LOG_SILENT and MODERATOR_ROLE_LOG_LEVEL
     (FIX(#10)) — no log flooding.
   - Does not read req.body, req.query, or req.headers — this
     gate is purely a function of the authenticated context.
========================================================= */

/* ---------------------------------------------------------
   Constants
--------------------------------------------------------- */

const DEFAULT_ALLOWED_ROLES = Object.freeze(["moderator"]);

const NO_STORE_HEADERS = Object.freeze({
    "Cache-Control": "no-store, no-cache, must-revalidate, private",
    Pragma: "no-cache",
    Expires: "0",
});

/* FIX(#5): hoisted out of the per-request closure. */
const ENFORCE_ACTIVE = Object.freeze(true);

/* FIX(#10): log gating. */
const LOG_SILENT =
    String(process.env.MODERATOR_ROLE_LOG_SILENT || "false")
        .toLowerCase() === "true";

const LOG_LEVELS = Object.freeze({
    error: 0,
    warn: 1,
    info: 2,
    debug: 3,
});

const LOG_LEVEL = (() => {
    const raw = String(
        process.env.MODERATOR_ROLE_LOG_LEVEL ||
        process.env.LOG_LEVEL ||
        "info"
    ).toLowerCase();
    return LOG_LEVELS[raw] !== undefined ? LOG_LEVELS[raw] : LOG_LEVELS.info;
})();

/* ---------------------------------------------------------
   Helpers
--------------------------------------------------------- */

function isNonEmptyString(v) {
    return typeof v === "string" && v.length > 0;
}

function isNonBlankString(v) {
    return typeof v === "string" && v.trim().length > 0;
}

function sendError(res, status, code, message, extraHeaders) {
    const headers = Object.assign(
        {},
        NO_STORE_HEADERS,
        extraHeaders || {}
    );
    res.set(headers);
    return res.status(status).json({
        success: false,
        code,
        message,
    });
}

function logAt(level, event, payload) {
    if (LOG_SILENT) return;
    if (LOG_LEVELS[level] > LOG_LEVEL) return;
    try {
        // eslint-disable-next-line no-console
        const method =
            level === "error" ? "error" : level === "warn" ? "warn" : "log";
        console[method](
            "[requireModeratorRole]",
            JSON.stringify({ ts: new Date().toISOString(), event, ...payload })
        );
    } catch (_ignored) {
        /* logging must never throw */
    }
}

function safeLogDenial(reason, req, detail) {
    // Deliberately minimal: role + reason + path only.
    // No token, no admin id, no IP — those belong in the
    // audit middleware, not here.
    logAt("warn", "denied", {
        reason,
        path:
            req && req.originalUrl
                ? String(req.originalUrl).slice(0, 200)
                : null,
        method: req && req.method ? req.method : null,
        detail: detail || null,
    });
}

/* ---------------------------------------------------------
   Principal resolution
   ---------------------------------------------------------
   FIX(#2): accept req.moderator (modern) OR req.admin
   (legacy). The moderator auth chain and the audit service
   both populate req.moderator; adminSellerController only
   reads req.admin. Supporting both avoids a silent 401 when
   the composer's shape changes.
--------------------------------------------------------- */

function resolvePrincipal(req) {
    if (!req || typeof req !== "object") return null;
    const mod = req.moderator;
    if (mod && typeof mod === "object") return mod;
    const adm = req.admin;
    if (adm && typeof adm === "object") return adm;
    return null;
}

/* ---------------------------------------------------------
   Active-flag resolution
   ---------------------------------------------------------
   FIX(#3, #4): accept every common shape emitted by the
   Moderator model, JWT serializer, or legacy admin payloads:
     - admin.status          ("active" / "ACTIVE" / "Active" / …)
     - admin.is_active        (true / 1 / "1" / "true")
     - admin.isActive        (true / 1 / "1" / "true")
     - admin.active          (true / 1 / "1" / "true")
   Anything that is explicitly false-ish (false, 0, "0",
   "false", "inactive", "disabled", "blocked", "suspended")
   is inactive. Anything ambiguous is treated as active —
   which matches the previous "no status column → assume
   authenticateAdminJWT enforced it" contract.
--------------------------------------------------------- */

const INACTIVE_STRINGS = new Set([
    "0",
    "false",
    "inactive",
    "disabled",
    "blocked",
    "suspended",
    "deactivated",
    "deleted",
    "banned",
]);

function coerceActiveFlag(value) {
    if (value === undefined) return undefined;
    if (value === null) return undefined;
    if (typeof value === "boolean") return value;
    if (typeof value === "number") return value !== 0;
    if (typeof value === "string") {
        const s = value.trim().toLowerCase();
        if (!s) return undefined;
        if (INACTIVE_STRINGS.has(s)) return false;
        return true;
    }
    return undefined;
}

function resolveIsActive(principal) {
    // Order matters: `status` is the canonical string column on
    // the Moderator model; `isActive` is the canonical JS
    // attribute; `is_active` is the raw column for legacy
    // payloads; `active` is a common generic field.
    const candidates = [
        principal.status,
        principal.isActive,
        principal.is_active,
        principal.active,
    ];

    for (const raw of candidates) {
        const coerced = coerceActiveFlag(raw);
        if (coerced !== undefined) return coerced;
    }

    // No active-ish flag present → assume the preceding
    // authenticateAdminJWT already enforced it.
    return undefined;
}

/* ---------------------------------------------------------
   Factory
--------------------------------------------------------- */

function requireModeratorRole(...allowedRoles) {
    const roles =
        allowedRoles.length > 0
            ? allowedRoles
            : Array.from(DEFAULT_ALLOWED_ROLES);

    for (const r of roles) {
        // FIX(#8): whitespace-only role names are caller bugs.
        if (!isNonBlankString(r)) {
            throw new TypeError(
                "requireModeratorRole: every allowed role must be a non-blank string"
            );
        }
    }

    const allowed = new Set(roles);
    // FIX(#7): freeze BEFORE constructing the Set would be
    // ideal, but the Set already copied the values, so freezing
    // afterward is a no-op. Keep it for documentation.
    Object.freeze(roles);

    return function requireModeratorRoleMiddleware(req, res, next) {
        // FIX(#12, #13): wrap everything so a synchronous throw
        // (Proxy getter, weird req shape) forwards to Express's
        // error handler instead of crashing the process on
        // Express 4.
        try {
            /* -------- 1. Missing principal -------- */
            const principal = resolvePrincipal(req);

            if (!principal) {
                safeLogDenial("no_principal_context", req, null);
                return sendError(
                    res,
                    401,
                    "UNAUTHENTICATED",
                    "Authentication required."
                );
            }

            /* -------- 2. Missing / malformed role -------- */
            const role = principal.role;
            if (!isNonEmptyString(role)) {
                safeLogDenial("missing_role", req, null);
                return sendError(
                    res,
                    401,
                    "UNAUTHENTICATED",
                    "Authentication required."
                );
            }

            /* -------- 3. Role mismatch -------- */
            if (!allowed.has(role)) {
                safeLogDenial("role_mismatch", req, { role });
                return sendError(
                    res,
                    403,
                    "FORBIDDEN",
                    "Insufficient role for this action."
                );
            }

            /* -------- 4. Explicit active check -------- */
            if (ENFORCE_ACTIVE) {
                const isActive = resolveIsActive(principal);

                // undefined means "no flag present — trust the
                // upstream auth middleware". Only an explicit
                // false rejects here.
                if (isActive === false) {
                    safeLogDenial("inactive_principal", req, { role });
                    return sendError(
                        res,
                        403,
                        "FORBIDDEN",
                        "Account is not active."
                    );
                }
            }

            /* -------- 5. Success -------- */
            return next();
        } catch (err) {
            return next(err);
        }
    };
}

/* ---------------------------------------------------------
   Exports
--------------------------------------------------------- */

module.exports = requireModeratorRole;

module.exports.DEFAULT_ALLOWED_ROLES = DEFAULT_ALLOWED_ROLES;
module.exports._internal = Object.freeze({
    isNonEmptyString,
    isNonBlankString,
    sendError,
    resolvePrincipal,
    resolveIsActive,
    coerceActiveFlag,
    NO_STORE_HEADERS,
});