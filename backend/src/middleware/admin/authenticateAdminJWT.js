"use strict";

/* =========================================================
   SJR CROWNIA
   ADMIN JWT AUTHENTICATION MIDDLEWARE

   FILE:
   src/middleware/admin/authenticateAdminJWT.js

   RESPONSIBILITY
   ---------------------------------------------------------
   • Verify admin bearer JWT
   • Attach req.admin = { id, userId, uuid, role, email, name, … }
   • Reject revoked / invalid / expired tokens
   • Reject locked, disabled, or soft-deleted accounts
   • Enforce automatic validation with min/max limits

   IMPORTANT
   ---------------------------------------------------------
   • Uses the Sequelize-backed Admin model.
   • The JWT `sub` claim is the Admin UUID v4 (matches the
     Sequelize UUIDV4 primary key). `validatePayload`
     enforces the UUID shape BEFORE `findByPk`, so the
     lookup is safe and parameterized.
   • The Category model stores createdBy / updatedBy /
     lockedBy as INTEGER user ids. This middleware therefore
     resolves and exposes:
        req.admin.id     — numeric id AS A STRING (e.g. "3")
        req.admin.userId — numeric id AS AN INTEGER (e.g. 3)
        req.admin.uuid   — the Admin UUID v4
   • `requireAdminRole` accepts a non-empty string id, so
     a numeric string passes.
   • `adminCategoryController.requireAdminId` coerces the
     numeric string to a positive integer (it prefers
     `req.admin.userId` first).

   FIXES IN THIS REVISION (round 2)
   ---------------------------------------------------------
   • 🔴 FIX (req.authUserId): the middleware now sets
     `req.authUserId = numericId`. Every downstream
     validator (seller rev 3, moderator rev 3) and the
     Category model's `getActorId()` reads `req.authUserId`
     first. Without it, those layers re-derive from
     `req.user` / `req.admin` / `req.moderator` — which
     works today only because of the compat aliases, but
     breaks the moment any new consumer reads
     `req.authUserId` directly.

   • 🔴 FIX (auth context flags): the middleware now sets
     `req.authRole` (uppercase-normalized), `req.isAdmin`,
     `req.isModerator`, `req.isSuperAdmin` from the DB
     role. Seller validator rev 3 and moderator validator
     rev 3 short-circuit on prior-gate values, so
     downstream stops re-deriving.

   • 🔴 FIX (identity role flags): the frozen `req.admin`
     identity now carries `normalizedRole`, `isAdmin`,
     `isModerator`, `isSuperAdmin` so
     `isAdminPrincipal(principal)` works on it without
     re-reading `.role`.

   • 🔴 FIX (res.locals mirror): `res.locals` now mirrors
     `authUserId`, `authRole`, `isAdmin`, `isModerator`,
     `isSuperAdmin` alongside `admin`.

   • 🔴 FIX (`adminRecord` double-mount): `req.adminRecord`
     is attached via a `defineOnce` helper so a second
     mount on the same request does not throw
     `"Cannot redefine property"`. Matches moderator JWT
     rev 2.

   • 🔴 FIX (malformed `lockedUntil` observability): a
     non-parseable `lockedUntil` is now logged in
     dev-mode. Sequelize DATE columns always return a
     Date object, so a NaN here means the row is
     corrupt — observable, not silent. Fail-closed
     behavior is unchanged.

   • 🆕 ADDED: role-helper exports (`normalizeRole`,
     `isAdminRole`, `isSuperAdminRole`, `ADMIN_ROLES`,
     `SUPER_ADMIN_ROLES`) — matches moderator JWT rev 2.

   • 🆕 DOCS (JTI revocation): documented that `jti` is
     captured but NOT checked against a revocation list.
     Logged-out admins remain valid until `exp`.

   PRESERVED FROM PREVIOUS REVISION
   ---------------------------------------------------------
   • Fail-closed `isActive` (missing → disabled).
   • Fail-closed `lockedUntil` (malformed → locked).
   • Soft-deleted rejection (`deletedAt` → 401 not 404).
   • `Cache-Control: no-store` on every 401/403.
   • Optional `MAX_AGE_SECONDS` (exp - iat cap).
   • Optional `CLOCK_TOLERANCE_SECONDS` override.
   • Non-enumerable `req.adminRecord` (full Sequelize
     instance, never JSON-stringified).
   • Numeric id resolution order (`userId` → `numericId` →
     `getDataValue(...)` → integer `id`).
   • WWW-Authenticate header on 401 with `error=` codes.

   JTI REVOCATION
   ---------------------------------------------------------
   This middleware is stateless. If the deployment needs
   immediate token revocation (logout, password change,
   security incident), add a `revokedJtis` check against
   a store keyed by `decoded.jti` after `validatePayload`
   and before `Admin.findByPk`. Without that, a
   logged-out admin's token stays valid until `exp`.
========================================================= */

const jwt = require("jsonwebtoken");

const Admin = require("../../models/admin/adminModel");

/* =========================================================
   CONSTANTS
========================================================= */

const TOKEN_KIND = "admin";
const ISSUER = "sjr-crownia-admin";
const AUDIENCE = "sjr-crownia-admin-api";
const ALGORITHM = "HS256";

/* Minimum secret length — must match adminAuthService. */
const MIN_SECRET_LENGTH = 16;

const DEFAULT_CLOCK_TOLERANCE_SECONDS = 30;

const CLOCK_TOLERANCE_SECONDS = (() => {
    const raw = Number(process.env.ADMIN_JWT_CLOCK_TOLERANCE_SECONDS);
    if (Number.isFinite(raw) && raw >= 0 && raw <= 300) {
        return Math.trunc(raw);
    }
    return DEFAULT_CLOCK_TOLERANCE_SECONDS;
})();

/* Optional upper bound on token age (exp - iat). Unset = no
   upper bound beyond what jwt.verify enforces. */
const MAX_AGE_SECONDS = (() => {
    const raw = Number(process.env.ADMIN_JWT_MAX_AGE_SECONDS);
    if (Number.isFinite(raw) && raw > 0) return Math.trunc(raw);
    return null;
})();

/* Token claim allowlist — the issuing service
   (`adminAuthService`) emits these lowercase forms. */
const ALLOWED_ROLES = Object.freeze([
    "super_admin",
    "admin",
    "moderator",
]);

/* Role classification — matches seller validator rev 3,
   moderator validator rev 3, and Category model rev 3's
   `isAdminActor()`. Uppercase canonical form. */
const ADMIN_ROLES = Object.freeze([
    "ADMIN",
    "SUPERADMIN",
    "SUPER_ADMIN",
    "SUPER-ADMIN",
    "OWNER",
]);

const SUPER_ADMIN_ROLES = Object.freeze([
    "SUPERADMIN",
    "SUPER_ADMIN",
    "SUPER-ADMIN",
    "OWNER",
]);

/* Matches moderator validator rev 3's MODERATOR_ROLES. */
const MODERATOR_ROLES = Object.freeze([
    "MODERATOR",
    "ADMIN",
    "SUPERADMIN",
    "SUPER_ADMIN",
    "SUPER-ADMIN",
    "OWNER",
]);

const LIMITS = Object.freeze({
    header: { min: 10, max: 4096 },
    token:  { min: 20, max: 2048 },
});

/* Matches the Admin model's userId INT4 max. */
const MAX_NUMERIC_ADMIN_ID = 2147483647;

const UUID_V4_PATTERN =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/* =========================================================
   ROLE HELPERS
   ---------------------------------------------------------
   Centralize role normalization + admin/superadmin/
   moderator classification so every consumer (this
   middleware, seller validator, moderator validator,
   category model) agrees on the same strings.
========================================================= */

function normalizeRole(value) {
    if (value === undefined || value === null) return null;
    const s = String(value).trim().toUpperCase();
    return s || null;
}

function isAdminRole(value) {
    const r = normalizeRole(value);
    return r !== null && ADMIN_ROLES.includes(r);
}

function isSuperAdminRole(value) {
    const r = normalizeRole(value);
    return r !== null && SUPER_ADMIN_ROLES.includes(r);
}

function isModeratorRole(value) {
    const r = normalizeRole(value);
    return r !== null && MODERATOR_ROLES.includes(r);
}

/* =========================================================
   SECRET — memoized
========================================================= */

let cachedAccessSecret = null;

function adminSecret() {
    if (cachedAccessSecret) return cachedAccessSecret;

    const candidate =
        process.env.ADMIN_JWT_SECRET ||
        process.env.JWT_SECRET;

    if (!candidate || typeof candidate !== "string") {
        const err = new Error(
            "ADMIN_JWT_SECRET (or JWT_SECRET) is not configured."
        );
        err.code = "ADMIN_JWT_SECRET_MISSING";
        err.status = 500;
        throw err;
    }

    const secret = candidate.trim();

    if (secret.length < MIN_SECRET_LENGTH) {
        const err = new Error(
            `ADMIN_JWT_SECRET is too short (must be at least ${MIN_SECRET_LENGTH} characters).`
        );
        err.code = "ADMIN_JWT_SECRET_WEAK";
        err.status = 500;
        throw err;
    }

    cachedAccessSecret = secret;
    return cachedAccessSecret;
}

function _resetSecretCache() {
    cachedAccessSecret = null;
}

/* =========================================================
   BEARER TOKEN PARSING
========================================================= */

function readBearerToken(req) {
    /* Express may expose duplicate headers as an array. */
    let raw =
        req?.headers?.authorization ??
        req?.headers?.Authorization ??
        null;

    if (Array.isArray(raw)) raw = raw[0];
    if (raw === undefined || raw === null) {
        return { ok: false, reason: "missing" };
    }
    if (typeof raw !== "string") {
        return { ok: false, reason: "invalid" };
    }

    if (
        raw.length < LIMITS.header.min ||
        raw.length > LIMITS.header.max
    ) {
        return { ok: false, reason: "invalid" };
    }

    /* Require exactly one scheme word "Bearer" followed by
       one or more SP (not tabs), then the token. */
    const match = raw.match(/^Bearer +([^\s]+)$/i);
    if (!match) return { ok: false, reason: "invalid" };

    const token = match[1];

    if (
        token.length < LIMITS.token.min ||
        token.length > LIMITS.token.max
    ) {
        return { ok: false, reason: "invalid" };
    }

    if (token.split(".").length !== 3) {
        return { ok: false, reason: "invalid" };
    }

    return { ok: true, token };
}

/* =========================================================
   RESPONSE HELPERS
========================================================= */

function noStore(res) {
    if (typeof res?.set !== "function") return;
    res.set(
        "Cache-Control",
        "no-store, no-cache, must-revalidate, private"
    );
    res.set("Pragma", "no-cache");
    res.set("Expires", "0");
}

function setAuthHeader(res, errorCode) {
    if (typeof res?.set !== "function") return;

    const parts = ['Bearer realm="sjr-crownia-admin"'];
    if (errorCode) parts.push(`error="${errorCode}"`);

    res.set("WWW-Authenticate", parts.join(", "));
}

function unauthorized(res, code, message, wwwError) {
    setAuthHeader(res, wwwError || null);
    noStore(res);
    return res.status(401).json({ success: false, code, message });
}

function forbidden(res, code, message) {
    noStore(res);
    return res.status(403).json({ success: false, code, message });
}

/* =========================================================
   PAYLOAD VALIDATION
   ---------------------------------------------------------
   Runs BEFORE findByPk, so `sub` is guaranteed to be a
   well-formed UUID v4 string by the time Sequelize sees it.
========================================================= */

function validatePayload(payload) {
    if (!payload || typeof payload !== "object") {
        return { ok: false, reason: "invalid" };
    }

    if (payload.kind !== TOKEN_KIND) {
        return { ok: false, reason: "wrong_kind" };
    }

    if (
        typeof payload.sub !== "string" ||
        !UUID_V4_PATTERN.test(payload.sub)
    ) {
        return { ok: false, reason: "invalid" };
    }

    if (
        payload.role !== undefined &&
        !ALLOWED_ROLES.includes(payload.role)
    ) {
        return { ok: false, reason: "invalid" };
    }

    /* Optional max-age enforcement. Only applies when both
       iat and exp are present and numeric. */
    if (MAX_AGE_SECONDS !== null) {
        const iat = Number(payload.iat);
        const exp = Number(payload.exp);
        if (Number.isFinite(iat) && Number.isFinite(exp)) {
            if (exp - iat > MAX_AGE_SECONDS) {
                return { ok: false, reason: "too_old" };
            }
        }
    }

    return { ok: true, sub: payload.sub };
}

/* =========================================================
   NUMERIC ID RESOLUTION
   ---------------------------------------------------------
   The Category model stores createdBy/updatedBy/lockedBy as
   INTEGER. The Admin primary key is a UUID. We resolve the
   numeric id from the Admin row using whichever numeric
   column exists, in this priority order:

     1. admin.userId             (canonical field)
     2. admin.numericId          (custom installs)
     3. admin.getDataValue("userId")
     4. admin.getDataValue("numericId")
     5. admin.id  (only if it is a positive integer — some
                   installs use an integer PK)
========================================================= */

function coercePositiveInt(value) {
    if (typeof value === "number") {
        return Number.isInteger(value) &&
            value > 0 &&
            value <= MAX_NUMERIC_ADMIN_ID
            ? value
            : null;
    }
    if (typeof value === "string" && /^\d+$/.test(value)) {
        const n = Number(value);
        return Number.isInteger(n) &&
            n > 0 &&
            n <= MAX_NUMERIC_ADMIN_ID
            ? n
            : null;
    }
    return null;
}

function resolveNumericAdminId(admin) {
    if (!admin) return null;

    const candidates = [
        admin.userId,
        admin.numericId,
    ];

    /* Sequelize instance fallback — bypasses property getters. */
    if (typeof admin.getDataValue === "function") {
        candidates.push(admin.getDataValue("userId"));
        candidates.push(admin.getDataValue("numericId"));
    }

    /* Last resort — a custom integer PK. */
    candidates.push(admin.id);

    for (const value of candidates) {
        const n = coercePositiveInt(value);
        if (n !== null) return n;
    }

    return null;
}

/* =========================================================
   LOCKED-UNTIL PARSING
   ---------------------------------------------------------
   Returns { locked: boolean, reason?: "active"|"malformed" }.
   A present-but-unparseable value fails CLOSED (treated as
   locked) so a lock we cannot read is never bypassed.
========================================================= */

function evaluateLockedUntil(lockedUntil) {
    if (lockedUntil === null || lockedUntil === undefined || lockedUntil === "") {
        return { locked: false };
    }

    const raw = lockedUntil instanceof Date
        ? lockedUntil.getTime()
        : new Date(lockedUntil).getTime();

    if (!Number.isFinite(raw)) {
        /* Malformed value — fail closed. */
        return { locked: true, reason: "malformed" };
    }

    if (raw > Date.now()) {
        return { locked: true, reason: "active" };
    }

    return { locked: false };
}

/* =========================================================
   SAFE PROPERTY ATTACHER
   ---------------------------------------------------------
   Idempotent attach — a second mount on the same request
   does not throw "Cannot redefine property".
========================================================= */

function defineOnce(target, prop, value, options = {}) {
    if (
        Object.prototype.hasOwnProperty.call(target, prop) ||
        target[prop] !== undefined
    ) {
        return;
    }
    Object.defineProperty(target, prop, {
        value,
        enumerable: options.enumerable === true,
        configurable: true,
        writable: false,
    });
}

/* =========================================================
   MIDDLEWARE
========================================================= */

module.exports = async function authenticateAdminJWT(
    req,
    res,
    next
) {
    try {
        /* 0. Fail fast if secret is missing/weak — this is a
              500, not a 401. Let Express's error handler
              deal with it. */
        let secret;
        try {
            secret = adminSecret();
        } catch (configError) {
            return next(configError);
        }

        /* 1. Parse header */
        const parsed = readBearerToken(req);

        if (!parsed.ok) {
            const isMissing = parsed.reason === "missing";
            return unauthorized(
                res,
                isMissing
                    ? "ADMIN_TOKEN_MISSING"
                    : "ADMIN_TOKEN_INVALID",
                isMissing
                    ? "Admin authentication token is required."
                    : "Admin authentication token is malformed.",
                isMissing ? null : "invalid_request"
            );
        }

        /* 2. Verify JWT */
        let decoded;

        try {
            decoded = jwt.verify(parsed.token, secret, {
                algorithms: [ALGORITHM],
                issuer: ISSUER,
                audience: AUDIENCE,
                clockTolerance: CLOCK_TOLERANCE_SECONDS,
            });
        } catch (error) {
            const name = error?.name;
            const message = error?.message || "";

            let code = "ADMIN_TOKEN_INVALID";
            if (name === "TokenExpiredError") {
                code = "ADMIN_TOKEN_EXPIRED";
            } else if (name === "NotBeforeError") {
                code = "ADMIN_TOKEN_NOT_ACTIVE";
            } else if (name === "JsonWebTokenError") {
                if (/issuer/i.test(message)) {
                    code = "ADMIN_TOKEN_WRONG_ISSUER";
                } else if (/audience/i.test(message)) {
                    code = "ADMIN_TOKEN_WRONG_AUDIENCE";
                } else if (/algorithm/i.test(message)) {
                    code = "ADMIN_TOKEN_WRONG_ALGORITHM";
                }
            }

            return unauthorized(
                res,
                code,
                "Admin authentication token is invalid.",
                "invalid_token"
            );
        }

        /* 3. Validate payload shape — `sub` is guaranteed to
              be a UUID v4 before it reaches findByPk. */
        const payloadCheck = validatePayload(decoded);

        if (!payloadCheck.ok) {
            if (payloadCheck.reason === "wrong_kind") {
                return unauthorized(
                    res,
                    "ADMIN_TOKEN_WRONG_KIND",
                    "Invalid admin token.",
                    "invalid_token"
                );
            }
            if (payloadCheck.reason === "too_old") {
                return unauthorized(
                    res,
                    "ADMIN_TOKEN_TOO_OLD",
                    "Admin authentication token is no longer accepted. Please sign in again.",
                    "invalid_token"
                );
            }
            return unauthorized(
                res,
                "ADMIN_TOKEN_INVALID",
                "Admin authentication token is invalid.",
                "invalid_token"
            );
        }

        /* 4. Load admin from DB by UUID primary key.
              `paranoid: false` so we can distinguish
              soft-deleted rows and reject them explicitly
              with a clean code instead of treating them as
              "not found". */
        let admin;
        try {
            admin = await Admin.findByPk(payloadCheck.sub, {
                paranoid: false,
            });
        } catch (dbError) {
            return next(dbError);
        }

        if (!admin) {
            return unauthorized(
                res,
                "ADMIN_NOT_FOUND",
                "Admin account no longer exists.",
                "invalid_token"
            );
        }

        /* 4a. Soft-deleted account — explicit rejection even
               if the model is not paranoid. */
        if (admin.deletedAt) {
            return unauthorized(
                res,
                "ADMIN_NOT_FOUND",
                "Admin account no longer exists.",
                "invalid_token"
            );
        }

        /* 5. Account state — disabled.
              NOTE: missing `isActive` is treated as
              disabled (fail-closed). */
        if (
            admin.isActive === false ||
            admin.isActive === 0 ||
            admin.isActive === "0" ||
            admin.isActive === "false" ||
            admin.isActive === null ||
            admin.isActive === undefined
        ) {
            return forbidden(
                res,
                "ADMIN_DISABLED",
                "Admin account is disabled."
            );
        }

        /* 6. Account state — locked (fail-closed on malformed
              `lockedUntil`). */
        const lockState = evaluateLockedUntil(admin.lockedUntil);
        if (lockState.locked) {
            /* 🔴 FIX: log malformed values in dev so data
               corruption is observable without weakening the
               fail-closed guard. */
            if (
                lockState.reason === "malformed" &&
                process.env.NODE_ENV !== "production"
            ) {
                // eslint-disable-next-line no-console
                console.warn(
                    "[authenticateAdminJWT] lockedUntil is not a valid date",
                    {
                        adminId: admin.id,
                        lockedUntil: admin.lockedUntil,
                    }
                );
            }
            return forbidden(
                res,
                "ADMIN_LOCKED",
                "Admin account is temporarily locked."
            );
        }

        /* 7. Resolve the numeric id needed by the Category model */
        const numericId = resolveNumericAdminId(admin);

        if (numericId === null) {
            return unauthorized(
                res,
                "ADMIN_NOT_AUTHENTICATED",
                "Admin authentication is malformed (no numeric user id found on Admin row).",
                "invalid_token"
            );
        }

        /* 🔴 FIX: derive role flags once — identity,
           req, and res.locals all read from the same
           source. DB role wins over token role (stale
           token must never grant elevated privileges). */
        const normalizedRole = normalizeRole(admin.role);
        const roleIsAdmin = isAdminRole(normalizedRole);
        const roleIsSuperAdmin = isSuperAdminRole(normalizedRole);
        const roleIsModerator = isModeratorRole(normalizedRole);

        /* 8. Attach identity — frozen so downstream handlers
              can't mutate role/id and escalate. */
        const identity = Object.freeze({
            id: String(numericId),   // numeric string — Category model needs int
            userId: numericId,       // integer — for callers that want it typed
            uuid: admin.id,          // UUID — kept for other consumers
            email: admin.email,
            name: admin.name,
            role: admin.role,        // raw DB value
            /* 🆕 canonical + role flags for downstream
               classification without re-reading .role */
            normalizedRole,
            isActive: admin.isActive,
            lockedUntil: admin.lockedUntil || null,
            jti: decoded.jti || null, // for future denylist integration
            iat: decoded.iat || null,
            exp: decoded.exp || null,
            isAdmin: roleIsAdmin,
            isModerator: roleIsModerator,
            isSuperAdmin: roleIsSuperAdmin,
        });

        req.admin = identity;

        /* 9. Non-enumerable full model for privileged consumers.
              Idempotent attach so double-mounting is safe. */
        defineOnce(req, "adminRecord", admin, { enumerable: false });

        /* 🔴 FIX: expose auth context on req.
           Seller validator rev 3, moderator validator rev 3,
           and Category model `getActorId()` all read
           `req.authUserId` first. Setting it here means
           downstream layers do not re-derive from
           `req.user` / `req.admin` / `req.moderator`. */
        req.authUserId = numericId;
        req.authRole = normalizedRole;
        req.isAdmin = roleIsAdmin;
        req.isModerator = roleIsModerator;
        req.isSuperAdmin = roleIsSuperAdmin;

        /* 🔴 FIX: mirror auth context to res.locals for
           templates and logging helpers. */
        if (res && typeof res === "object") {
            res.locals = res.locals || {};
            res.locals.admin = identity;
            res.locals.authUserId = numericId;
            res.locals.authRole = normalizedRole;
            res.locals.isAdmin = roleIsAdmin;
            res.locals.isModerator = roleIsModerator;
            res.locals.isSuperAdmin = roleIsSuperAdmin;
        }

        return next();
    } catch (unexpected) {
        /* Express 4 doesn't auto-catch async errors. */
        return next(unexpected);
    }
};

/* =========================================================
   EXPORTS
========================================================= */

module.exports.LIMITS = LIMITS;
module.exports.ALLOWED_ROLES = ALLOWED_ROLES;
module.exports.ADMIN_ROLES = ADMIN_ROLES;
module.exports.SUPER_ADMIN_ROLES = SUPER_ADMIN_ROLES;
module.exports.MODERATOR_ROLES = MODERATOR_ROLES;
module.exports.TOKEN_KIND = TOKEN_KIND;
module.exports.ISSUER = ISSUER;
module.exports.AUDIENCE = AUDIENCE;
module.exports.ALGORITHM = ALGORITHM;
module.exports.UUID_V4_PATTERN = UUID_V4_PATTERN;
module.exports.MIN_SECRET_LENGTH = MIN_SECRET_LENGTH;
module.exports.CLOCK_TOLERANCE_SECONDS = CLOCK_TOLERANCE_SECONDS;
module.exports.MAX_AGE_SECONDS = MAX_AGE_SECONDS;
module.exports.MAX_NUMERIC_ADMIN_ID = MAX_NUMERIC_ADMIN_ID;
module.exports.readBearerToken = readBearerToken;
module.exports.resolveNumericAdminId = resolveNumericAdminId;
module.exports.validatePayload = validatePayload;
module.exports.evaluateLockedUntil = evaluateLockedUntil;
module.exports.coercePositiveInt = coercePositiveInt;
module.exports.normalizeRole = normalizeRole;
module.exports.isAdminRole = isAdminRole;
module.exports.isSuperAdminRole = isSuperAdminRole;
module.exports.isModeratorRole = isModeratorRole;
module.exports.noStore = noStore;
module.exports._resetSecretCache = _resetSecretCache;