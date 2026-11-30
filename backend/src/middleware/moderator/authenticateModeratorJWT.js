"use strict";

/* =========================================================
   SJR CROWNIA
   MODERATOR JWT AUTHENTICATION MIDDLEWARE

   FILE:
   src/middleware/moderator/authenticateModeratorJWT.js

   FIXES (this revision — round 3)
   ---------------------------------------------------------
   • 🔴 FIX (soft-deleted moderators): `Moderator.findByPk`
     now uses `paranoid: false` and explicitly rejects
     rows with a truthy `deletedAt`. On a non-paranoid
     model, a soft-deleted row was previously
     authenticating as a live moderator. Matches admin
     JWT rev 2's security posture (which does the same
     with `Admin.deletedAt`).

   • 🔴 FIX (isModerator derivation): `isModerator` on the
     frozen identity, `req.isModerator`, and
     `res.locals.isModerator` are now derived from
     `isModeratorRole(normalizedRole)` instead of
     hard-coded `true`. Consequence: a corrupt moderator
     row with `role: "USER"` still authenticates (the row
     exists), but downstream `isModerator(req.moderator)`
     in moderator validator rev 3 returns `false`, so
     protected routes correctly return 403. Previously
     `identity.isModerator === true` short-circuited the
     validator's role check and let corrupt rows through.

   • 🔴 FIX (MODERATOR_ROLES + isModeratorRole):
     added the missing constant and helper so this module
     matches admin JWT rev 2's exports. Roles:
       MODERATOR, ADMIN, SUPERADMIN,
       SUPER_ADMIN, SUPER-ADMIN, OWNER

   • 🔴 FIX (defineOnce options): `defineOnce` now accepts
     `options.enumerable` for parity with admin JWT rev 2.

   • 🔴 FIX (filters dedupe): `filterStringArray` and
     `filterUuidArray` now deduplicate. Duplicated UUIDs in
     `assignedCategoryIds` no longer flow into downstream
     `Set`-based scope checks as redundant entries.

   • 🆕 DOC (role semantics): `isModerator` on the
     identity means "the DB role is at least MODERATOR",
     not "the request was authenticated via moderator
     JWT". After this fix the two are equivalent for
     non-corrupt rows and diverge only for corrupt ones
     (where the latter must not grant access).

   • 🆕 DOC (token-claim role vs DB role): the token's
     `role` claim is validated against `ALLOWED_ROLES`
     (only "moderator" is accepted) and is otherwise
     ignored. The DB role wins for privilege classification
     — a stale token cannot grant elevated privileges.

   PRESERVED FROM ROUND 2
   ---------------------------------------------------------
   • `req.authUserId`, `req.authRole`, `req.isAdmin`,
     `req.isModerator`, `req.isSuperAdmin` set on req.
   • Role flags on the frozen `req.moderator` identity.
   • `res.locals` mirrors the auth context.
   • `permissions` / `assignedCategoryIds` filtered.
   • `lockedUntil` corruption logged in dev-mode.
   • `req.moderatorRecord` attached via `defineOnce`.
   • `req.admin = req.moderator` compat alias (only when
     `req.admin` is not already present).
   • 401/403 responses carry `Cache-Control: no-store`.
   • `kind` claim, `sub` UUID v4, `role` allow-list,
     `MAX_AGE_SECONDS` cap, JWT verify error mapping.
   • Numeric ID resolution: prefers `userId`, falls back
     to numeric `id`.
   • `moderator.isActive` and lock checks.
   • `WWW-Authenticate` with `error=` codes.

   JTI REVOCATION
   ---------------------------------------------------------
   Stateless. `jti` is captured but NOT checked against a
   revocation list. Logged-out moderators remain valid
   until `exp`. Add an external revocation check at the
   auth gate if immediate invalidation is required.
========================================================= */

const jwt = require("jsonwebtoken");

const Moderator = require("../../models/admin/moderatorModel");

/* =========================================================
   CONSTANTS
========================================================= */

const TOKEN_KIND = "moderator";
const ISSUER = "sjr-crownia-moderator";
const AUDIENCE = "sjr-crownia-moderator-api";
const ALGORITHM = "HS256";

const MIN_SECRET_LENGTH = 16;
const DEFAULT_CLOCK_TOLERANCE_SECONDS = 30;

const CLOCK_TOLERANCE_SECONDS = (() => {
    const raw = Number(process.env.MODERATOR_JWT_CLOCK_TOLERANCE_SECONDS);
    if (Number.isFinite(raw) && raw >= 0 && raw <= 300) {
        return Math.trunc(raw);
    }
    return DEFAULT_CLOCK_TOLERANCE_SECONDS;
})();

const MAX_AGE_SECONDS = (() => {
    const raw = Number(process.env.MODERATOR_JWT_MAX_AGE_SECONDS);
    if (Number.isFinite(raw) && raw > 0) return Math.trunc(raw);
    return null;
})();

/* Token claim allowlist. The issuer emits role:"moderator"
   for every moderator-kind token. Admin-kind tokens go
   through admin JWT. */
const ALLOWED_ROLES = Object.freeze(["moderator"]);

const LIMITS = Object.freeze({
    header: { min: 10, max: 4096 },
    token:  { min: 20, max: 2048 },
});

const MAX_NUMERIC_MODERATOR_ID = 2147483647;

const UUID_V4_PATTERN =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/* =========================================================
   ROLE HELPERS
   ---------------------------------------------------------
   Centralize role normalization + role classification so
   every consumer (this middleware, seller validator,
   moderator validator, category model) agrees on the
   same strings.
========================================================= */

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

/* 🆕 moderator-level role set — matches moderator validator
   rev 3's MODERATOR_ROLES. */
const MODERATOR_ROLES = Object.freeze([
    "MODERATOR",
    "ADMIN",
    "SUPERADMIN",
    "SUPER_ADMIN",
    "SUPER-ADMIN",
    "OWNER",
]);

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

/* 🆕 */
function isModeratorRole(value) {
    const r = normalizeRole(value);
    return r !== null && MODERATOR_ROLES.includes(r);
}

/* Filter helpers — keep only strings / UUIDs, and dedupe. */
function filterStringArray(value) {
    if (!Array.isArray(value)) return null;
    const seen = new Set();
    const out = [];
    for (const v of value) {
        if (typeof v === "string" && v.length > 0 && !seen.has(v)) {
            seen.add(v);
            out.push(v);
        }
    }
    return out;
}

function filterUuidArray(value) {
    if (!Array.isArray(value)) return null;
    const seen = new Set();
    const out = [];
    for (const v of value) {
        if (typeof v === "string" && UUID_V4_PATTERN.test(v) && !seen.has(v)) {
            seen.add(v);
            out.push(v);
        }
    }
    return out;
}

/* =========================================================
   SECRET
========================================================= */

let cachedAccessSecret = null;

function moderatorSecret() {
    if (cachedAccessSecret) return cachedAccessSecret;

    const candidate =
        process.env.MODERATOR_JWT_SECRET ||
        process.env.JWT_SECRET;

    if (!candidate || typeof candidate !== "string") {
        const err = new Error(
            "MODERATOR_JWT_SECRET (or JWT_SECRET) is not configured."
        );
        err.code = "MODERATOR_JWT_SECRET_MISSING";
        err.status = 500;
        throw err;
    }

    const secret = candidate.trim();

    if (secret.length < MIN_SECRET_LENGTH) {
        const err = new Error(
            `MODERATOR_JWT_SECRET is too short (must be at least ${MIN_SECRET_LENGTH} characters).`
        );
        err.code = "MODERATOR_JWT_SECRET_WEAK";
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
    if (raw.length < LIMITS.header.min || raw.length > LIMITS.header.max) {
        return { ok: false, reason: "invalid" };
    }

    const match = raw.match(/^Bearer +([^\s]+)$/i);
    if (!match) return { ok: false, reason: "invalid" };

    const token = match[1];

    if (token.length < LIMITS.token.min || token.length > LIMITS.token.max) {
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
    const parts = ['Bearer realm="sjr-crownia-moderator"'];
    if (errorCode) parts.push(`error="${errorCode}"`);
    res.set("WWW-Authenticate", parts.join(", "));
}

function unauthorized(res, code, message, wwwError) {
    noStore(res);
    setAuthHeader(res, wwwError || null);
    return res.status(401).json({ success: false, code, message });
}

function forbidden(res, code, message) {
    noStore(res);
    return res.status(403).json({ success: false, code, message });
}

/* =========================================================
   PAYLOAD VALIDATION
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
========================================================= */

function coercePositiveInt(value) {
    if (typeof value === "number") {
        return Number.isInteger(value) &&
            value > 0 &&
            value <= MAX_NUMERIC_MODERATOR_ID
            ? value
            : null;
    }
    if (typeof value === "string" && /^\d+$/.test(value)) {
        const n = Number(value);
        return Number.isInteger(n) &&
            n > 0 &&
            n <= MAX_NUMERIC_MODERATOR_ID
            ? n
            : null;
    }
    return null;
}

function resolveNumericModeratorId(moderator) {
    if (!moderator) return null;

    const candidates = [
        moderator.userId,
    ];

    if (typeof moderator.getDataValue === "function") {
        candidates.push(moderator.getDataValue("userId"));
    }

    candidates.push(moderator.id);

    for (const value of candidates) {
        const n = coercePositiveInt(value);
        if (n !== null) return n;
    }

    return null;
}

/* =========================================================
   SAFE PROPERTY ATTACHER
   ---------------------------------------------------------
   Idempotent attach — a second mount does not throw.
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

module.exports = async function authenticateModeratorJWT(req, res, next) {
    try {
        let secret;
        try {
            secret = moderatorSecret();
        } catch (configError) {
            return next(configError);
        }

        const parsed = readBearerToken(req);

        if (!parsed.ok) {
            const isMissing = parsed.reason === "missing";
            return unauthorized(
                res,
                isMissing ? "MODERATOR_TOKEN_MISSING" : "MODERATOR_TOKEN_INVALID",
                isMissing
                    ? "Moderator authentication token is required."
                    : "Moderator authentication token is malformed.",
                isMissing ? null : "invalid_request"
            );
        }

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

            let code = "MODERATOR_TOKEN_INVALID";
            if (name === "TokenExpiredError") {
                code = "MODERATOR_TOKEN_EXPIRED";
            } else if (name === "NotBeforeError") {
                code = "MODERATOR_TOKEN_NOT_ACTIVE";
            } else if (name === "JsonWebTokenError") {
                if (/issuer/i.test(message)) {
                    code = "MODERATOR_TOKEN_WRONG_ISSUER";
                } else if (/audience/i.test(message)) {
                    code = "MODERATOR_TOKEN_WRONG_AUDIENCE";
                } else if (/algorithm/i.test(message)) {
                    code = "MODERATOR_TOKEN_WRONG_ALGORITHM";
                }
            }

            return unauthorized(
                res,
                code,
                "Moderator authentication token is invalid.",
                "invalid_token"
            );
        }

        const payloadCheck = validatePayload(decoded);

        if (!payloadCheck.ok) {
            if (payloadCheck.reason === "wrong_kind") {
                return unauthorized(
                    res,
                    "MODERATOR_TOKEN_WRONG_KIND",
                    "Invalid moderator token.",
                    "invalid_token"
                );
            }
            if (payloadCheck.reason === "too_old") {
                return unauthorized(
                    res,
                    "MODERATOR_TOKEN_TOO_OLD",
                    "Moderator authentication token is no longer accepted. Please sign in again.",
                    "invalid_token"
                );
            }
            return unauthorized(
                res,
                "MODERATOR_TOKEN_INVALID",
                "Moderator authentication token is invalid.",
                "invalid_token"
            );
        }

        /* 🔴 FIX: paranoid: false so we can distinguish
           soft-deleted rows and reject them explicitly.
           Matches admin JWT rev 2. */
        let moderator;
        try {
            moderator = await Moderator.findByPk(payloadCheck.sub, {
                paranoid: false,
            });
        } catch (dbError) {
            return next(dbError);
        }

        if (!moderator) {
            return unauthorized(
                res,
                "MODERATOR_NOT_FOUND",
                "Moderator account no longer exists.",
                "invalid_token"
            );
        }

        /* 🔴 FIX: explicit soft-deleted rejection. */
        if (moderator.deletedAt) {
            return unauthorized(
                res,
                "MODERATOR_NOT_FOUND",
                "Moderator account no longer exists.",
                "invalid_token"
            );
        }

        if (!moderator.isActive) {
            return forbidden(
                res,
                "MODERATOR_DISABLED",
                "Moderator account is disabled."
            );
        }

        if (moderator.lockedUntil) {
            const lockedUntilMs = new Date(moderator.lockedUntil).getTime();
            if (!Number.isFinite(lockedUntilMs)) {
                if (process.env.NODE_ENV !== "production") {
                    // eslint-disable-next-line no-console
                    console.warn(
                        "[authenticateModeratorJWT] lockedUntil is not a valid date",
                        {
                            moderatorId: moderator.id,
                            lockedUntil: moderator.lockedUntil,
                        }
                    );
                }
            } else if (lockedUntilMs > Date.now()) {
                return forbidden(
                    res,
                    "MODERATOR_LOCKED",
                    "Moderator account is temporarily locked."
                );
            }
        }

        const numericId = resolveNumericModeratorId(moderator);

        if (numericId === null) {
            return unauthorized(
                res,
                "MODERATOR_NOT_AUTHENTICATED",
                "Moderator authentication is malformed (no numeric user id found on Moderator row).",
                "invalid_token"
            );
        }

        /* Filter permissions to strings only, dedupe. */
        const rawPermissions = Array.isArray(moderator.permissions)
            ? filterStringArray(moderator.permissions) || []
            : [];
        const permissions = Object.freeze([...rawPermissions]);

        /* Filter assignedCategoryIds to UUID v4 only, dedupe.
           Dropping invalid entries restricts scope — safer
           than leaving them to flow into downstream
           equality checks. */
        let assignedCategoryIds = null;
        if (Array.isArray(moderator.assignedCategoryIds)) {
            const filtered =
                filterUuidArray(moderator.assignedCategoryIds) || [];

            if (
                filtered.length !== moderator.assignedCategoryIds.length &&
                process.env.NODE_ENV !== "production"
            ) {
                // eslint-disable-next-line no-console
                console.warn(
                    "[authenticateModeratorJWT] assignedCategoryIds contained invalid or duplicate entries",
                    {
                        moderatorId: moderator.id,
                        droppedCount:
                            moderator.assignedCategoryIds.length -
                            filtered.length,
                    }
                );
            }

            assignedCategoryIds = Object.freeze(filtered);
        }

        /* Derive role flags once — identity, req, and
           res.locals all read from the same source. DB role
           wins over token role (stale token must never
           grant elevated privileges). */
        const normalizedRole = normalizeRole(moderator.role);
        const isAdminFlag = isAdminRole(normalizedRole);
        const isSuperAdminFlag = isSuperAdminRole(normalizedRole);
        /* 🔴 FIX: derive isModerator from role (not hard-coded
           true). A moderator row with role "USER" (corrupt)
           will set isModerator:false and be blocked by
           downstream validators — matches admin JWT rev 2. */
        const isModeratorFlag = isModeratorRole(normalizedRole);

        const identity = Object.freeze({
            id: String(numericId),
            userId: numericId,
            uuid: moderator.id,
            email: moderator.email,
            name: moderator.name,
            role: moderator.role,
            normalizedRole,
            isActive: moderator.isActive,
            lockedUntil: moderator.lockedUntil || null,
            permissions,
            assignedCategoryIds,
            jti: decoded.jti || null,
            iat: decoded.iat || null,
            exp: decoded.exp || null,
            isAdmin: isAdminFlag,
            isModerator: isModeratorFlag,
            isSuperAdmin: isSuperAdminFlag,
        });

        req.moderator = identity;

        /* Defensive attach — second mount does not throw. */
        defineOnce(req, "moderatorRecord", moderator);

        /* Compat alias: the moderator seller router mounts
           adminSellerController, which reads
           req.admin.userId. Expose the moderator identity
           under req.admin so the shared controller can
           resolve it. Never overwrite an existing req.admin
           — a prior admin/super-admin auth wins. */
        if (!req.admin) {
            Object.defineProperty(req, "admin", {
                value: identity,
                enumerable: false,
                configurable: true,
                writable: false,
            });
        }

        /* Expose auth context on req. Seller validator rev 3,
           moderator validator rev 3, and Category model
           `getActorId()` all read req.authUserId first. */
        req.authUserId = numericId;
        req.authRole = normalizedRole;
        req.isAdmin = isAdminFlag;
        req.isModerator = isModeratorFlag;
        req.isSuperAdmin = isSuperAdminFlag;

        /* Mirror auth context to res.locals for templates
           and logging helpers. */
        if (res && typeof res === "object") {
            res.locals = res.locals || {};
            res.locals.moderator = identity;
            res.locals.authUserId = numericId;
            res.locals.authRole = normalizedRole;
            res.locals.isAdmin = isAdminFlag;
            res.locals.isModerator = isModeratorFlag;
            res.locals.isSuperAdmin = isSuperAdminFlag;
        }

        return next();
    } catch (unexpected) {
        return next(unexpected);
    }
};

/* =========================================================
   EXPORTS
========================================================= */

module.exports.LIMITS = LIMITS;
module.exports.ALLOWED_ROLES = ALLOWED_ROLES;
module.exports.TOKEN_KIND = TOKEN_KIND;
module.exports.ISSUER = ISSUER;
module.exports.AUDIENCE = AUDIENCE;
module.exports.ALGORITHM = ALGORITHM;
module.exports.UUID_V4_PATTERN = UUID_V4_PATTERN;
module.exports.MIN_SECRET_LENGTH = MIN_SECRET_LENGTH;
module.exports.CLOCK_TOLERANCE_SECONDS = CLOCK_TOLERANCE_SECONDS;
module.exports.MAX_AGE_SECONDS = MAX_AGE_SECONDS;
module.exports.MAX_NUMERIC_MODERATOR_ID = MAX_NUMERIC_MODERATOR_ID;
module.exports.ADMIN_ROLES = ADMIN_ROLES;
module.exports.SUPER_ADMIN_ROLES = SUPER_ADMIN_ROLES;
module.exports.MODERATOR_ROLES = MODERATOR_ROLES;
module.exports.readBearerToken = readBearerToken;
module.exports.resolveNumericModeratorId = resolveNumericModeratorId;
module.exports.validatePayload = validatePayload;
module.exports.normalizeRole = normalizeRole;
module.exports.isAdminRole = isAdminRole;
module.exports.isSuperAdminRole = isSuperAdminRole;
module.exports.isModeratorRole = isModeratorRole;
module.exports.filterStringArray = filterStringArray;
module.exports.filterUuidArray = filterUuidArray;
module.exports.defineOnce = defineOnce;
module.exports.noStore = noStore;
module.exports.setAuthHeader = setAuthHeader;
module.exports.unauthorized = unauthorized;
module.exports.forbidden = forbidden;
module.exports._resetSecretCache = _resetSecretCache;