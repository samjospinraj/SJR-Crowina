"use strict";

/* =========================================================
   SJR CROWNIA
   SUPER ADMIN JWT AUTHENTICATION MIDDLEWARE

   FILE:
   src/middleware/super_admin/authenticateSuperAdminJWT.js

   Same shape as authenticateAdminJWT, but:
   • Separate ISSUER / AUDIENCE / KIND — super-admin tokens
     can't be replayed against admin or moderator endpoints
   • Loads the SuperAdmin model (its own table)
   • Exposes canManageSuperAdmins, mfaEnabled, ipAllowlist
   • Enforces MFA readiness — if mfaEnabled is false, the
     caller is rejected with SUPER_ADMIN_MFA_NOT_CONFIGURED
   • Enforces the IP allowlist at request time

   IDENTITY SHAPE (req.superAdmin):
   ---------------------------------------------------------
   {
     id:              String  ← stringified numeric userId
                                (NOT the UUID — kept for
                                 backwards compat with
                                 code that treats id as the
                                 "user id")
     userId:          number  ← numeric userId
     uuid:            string  ← canonical UUID v4 (PK)
     email:           string
     name:            string
     role:            "super_admin"       ← raw DB value
     normalizedRole:  "SUPER_ADMIN"       ← 🆕 uppercase form
     isActive:        boolean
     lockedUntil:     Date | null
     mfaEnabled:      boolean
     canManageSuperAdmins: boolean
     ipAllowlist:     readonly string[] | null
     recoveryKeyUsedAt: Date | null
     lastLoginAt:     Date | null
     privilegeEscalationCount: number
     lastPrivilegeEscalationAt: Date | null
     jti:             string | null
     iat:             number | null
     exp:             number | null
     isAdmin:         boolean  ← 🆕 derived from DB role
     isModerator:     boolean  ← 🆕 derived from DB role
     isSuperAdmin:    boolean  ← 🆕 derived from DB role
   }

   Downstream middleware MUST key on `uuid` when they need
   the canonical identity (see requireSuperAdminRole.js
   which requires `uuid` to be a UUID v4).

   ⚠️ DO NOT MOUNT THIS MIDDLEWARE ON:
     POST /auth/super-admin/mfa/enroll
     POST /auth/super-admin/mfa/confirm
   Those endpoints validate the `mfa_pending_token` directly
   (see superAdminAuthService.enrollMfa / confirmMfaEnrollment).
   The account's `mfaEnabled` is false at that point by
   definition; the MFA gate below would 403 every request.

   FIXES IN THIS REVISION (round 6)
   ---------------------------------------------------------
   • 🔴 FIX (req.authUserId): the middleware now sets
     `req.authUserId = numericId`. Every downstream
     validator (seller rev 3, moderator rev 3) and the
     Category model's `getActorId()` reads
     `req.authUserId` first. Without it, those layers
     re-derive from `req.user` / `req.admin` /
     `req.moderator` / `req.superAdmin` — which works
     today only because of the compat aliases, but breaks
     the moment any new consumer reads
     `req.authUserId` directly.

   • 🔴 FIX (auth context flags): the middleware now sets
     `req.authRole`, `req.isAdmin`, `req.isModerator`,
     `req.isSuperAdmin` from the DB role. Seller
     validator rev 3 and moderator validator rev 3
     short-circuit on prior-gate values, so downstream
     stops re-deriving.

   • 🔴 FIX (identity role flags): the frozen
     `req.superAdmin` identity now carries
     `normalizedRole`, `isAdmin`, `isModerator`,
     `isSuperAdmin` so `isAdminPrincipal(principal)`
     works on it without re-reading `.role`.

   • 🔴 FIX (lockedUntil fail-closed): malformed
     `lockedUntil` is now treated as LOCKED (403) rather
     than implicitly bypassed. The previous check
     `new Date(superAdmin.lockedUntil).getTime() > Date.now()`
     returned `false` when the parse produced `NaN`, so a
     corrupt `lockedUntil` on a legitimately locked
     account would fail OPEN. `evaluateLockedUntil()`
     (matching admin JWT rev 2) fails CLOSED.

   • 🔴 FIX (soft-deleted rejection): `SuperAdmin.findByPk`
     now uses `paranoid: false` and explicitly rejects
     rows with a truthy `deletedAt`. On a non-paranoid
     model, a soft-deleted row was previously
     authenticating as a live super admin. Matches admin
     JWT rev 2's security posture.

   • 🔴 FIX (res.locals mirror): `res.locals` now mirrors
     `authUserId`, `authRole`, `isAdmin`, `isModerator`,
     `isSuperAdmin` alongside `superAdmin`.

   • 🔴 FIX (numericId fallback): `resolveNumericSuperAdminId`
     now tries `superAdmin.numericId` and
     `getDataValue("numericId")`, matching admin JWT rev 2.
     Custom installs that store the numeric id in
     `numericId` (rather than `userId`) no longer get
     rejected with `SUPER_ADMIN_NOT_AUTHENTICATED`.

   • 🆕 ADDED: role-helper exports (`normalizeRole`,
     `isAdminRole`, `isSuperAdminRole`, `isModeratorRole`,
     `ADMIN_ROLES`, `SUPER_ADMIN_ROLES`, `MODERATOR_ROLES`)
     — matches admin JWT rev 2 and moderator JWT rev 3.

   • 🆕 ADDED (compat): `req.admin` is set to the
     super-admin identity when not already present, so
     controllers that expect `req.admin.userId` (e.g.
     `adminSellerController.resolveAdminNumericId`) work
     when mounted on a super-admin route. Matches
     moderator JWT rev 3's compat pattern. A prior
     `req.admin` from an admin middleware still wins.

   PRESERVED FROM ROUND 5
   ---------------------------------------------------------
   • `iat` / `exp` use `?? null` (preserves literal 0).
   • `_resetSecretCache` / `_resetMaxAgeWarning` split.
   • `String(superAdmin.id) !== payloadCheck.sub`
     belt-and-braces check.
   • `SUPER_ADMIN_JWT_STRICT_BOOT=1` fail-fast.

   PRESERVED FROM ROUND 4
   ---------------------------------------------------------
   • `req.superAdmin` set via `Object.defineProperty`
     (`configurable: false` — identity is immutable).
   • Max-age reject for tokens missing `iat`.
   • Dev-mode warning for malformed `ipAllowlist`.
   • Dev-mode warning when `trust proxy` is not set but
     `ipAllowlist` is configured.
   • Dev-mode warning when client IP cannot be resolved
     but `ipAllowlist` is configured.
   • `req.superAdminUuid` alias.
   • Recovery-key-unrotated console warning.

   PRESERVED FROM EARLIER REVISIONS
   ---------------------------------------------------------
   • Fail-closed MFA gate (`mfaEnabled !== true` → 403).
   • Fail-closed `isActive` check.
   • Fail-closed `ipAllowlist` check (array malformed →
     deny).
   • 401/403 responses carry `Cache-Control: no-store`.
   • `WWW-Authenticate` on 401 with `error=` codes.
   • Secret length / presence validation with `cache`.
   • `kind`, `sub`, `role` claim validation.
   • Optional `MAX_AGE_SECONDS` cap (7-day hard cap).

   JTI REVOCATION
   ---------------------------------------------------------
   Stateless. `jti` is captured but NOT checked against a
   revocation list. Logged-out super admins remain valid
   until `exp`. Add an external revocation check at the
   auth gate if immediate invalidation is required.
========================================================= */

const jwt = require("jsonwebtoken");

const SuperAdmin = require("../../models/admin/superAdminModel");

/* =========================================================
   CONSTANTS
========================================================= */

const TOKEN_KIND = "super_admin";
const ISSUER = "sjr-crownia-super-admin";
const AUDIENCE = "sjr-crownia-super-admin-api";
const ALGORITHM = "HS256";

const MIN_SECRET_LENGTH = 32;

const DEFAULT_CLOCK_TOLERANCE_SECONDS = 30;
const MAX_CLOCK_TOLERANCE_SECONDS = 300;

const DEFAULT_MAX_AGE_CAP_SECONDS = 7 * 24 * 60 * 60; // 7 days

let _maxAgeWarned = false;

function isProduction() {
    return process.env.NODE_ENV === "production";
}

function _readClockTolerance() {
    const raw = Number(
        process.env.SUPER_ADMIN_JWT_CLOCK_TOLERANCE_SECONDS
    );
    if (Number.isFinite(raw) && raw >= 0 && raw <= MAX_CLOCK_TOLERANCE_SECONDS) {
        return Math.trunc(raw);
    }
    return DEFAULT_CLOCK_TOLERANCE_SECONDS;
}

function _readMaxAgeSeconds() {
    const raw = Number(process.env.SUPER_ADMIN_JWT_MAX_AGE_SECONDS);
    if (!Number.isFinite(raw) || raw <= 0) return null;
    if (raw > DEFAULT_MAX_AGE_CAP_SECONDS) {
        if (!_maxAgeWarned) {
            _maxAgeWarned = true;
            // eslint-disable-next-line no-console
            console.warn(
                "[authenticateSuperAdminJWT] SUPER_ADMIN_JWT_MAX_AGE_SECONDS exceeds the 7-day cap; clamping.",
                { configured: raw, capped: DEFAULT_MAX_AGE_CAP_SECONDS }
            );
        }
        return DEFAULT_MAX_AGE_CAP_SECONDS;
    }
    return Math.trunc(raw);
}

function _validateConfig() {
    _readMaxAgeSeconds();
}

const ALLOWED_ROLES = Object.freeze(["super_admin"]);

const LIMITS = Object.freeze({
    header: { min: 10, max: 4096 },
    token:  { min: 20, max: 2048 },
});

const MAX_NUMERIC_SUPER_ADMIN_ID = 2147483647;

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

function isModeratorRole(value) {
    const r = normalizeRole(value);
    return r !== null && MODERATOR_ROLES.includes(r);
}

/* =========================================================
   SECRET
========================================================= */

let cachedAccessSecret = null;

function superAdminSecret() {
    if (cachedAccessSecret) return cachedAccessSecret;

    const candidate =
        process.env.SUPER_ADMIN_JWT_SECRET ||
        process.env.JWT_SECRET;

    if (!candidate || typeof candidate !== "string") {
        const err = new Error(
            "SUPER_ADMIN_JWT_SECRET (or JWT_SECRET) is not configured."
        );
        err.code = "SUPER_ADMIN_JWT_SECRET_MISSING";
        err.status = 500;
        throw err;
    }

    const secret = candidate.trim();

    if (secret.length < MIN_SECRET_LENGTH) {
        const err = new Error(
            `SUPER_ADMIN_JWT_SECRET is too short (must be at least ${MIN_SECRET_LENGTH} characters).`
        );
        err.code = "SUPER_ADMIN_JWT_SECRET_WEAK";
        err.status = 500;
        throw err;
    }

    cachedAccessSecret = secret;
    return cachedAccessSecret;
}

/* The max-age warning flag has nothing to do with the
   secret cache; keep them separate so a test that resets
   the secret cache does not silently re-emit the cap
   warning on the next request. */
function _resetSecretCache() {
    cachedAccessSecret = null;
}

function _resetMaxAgeWarning() {
    _maxAgeWarned = false;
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

    const trimmed = raw.trim();
    if (trimmed.length < LIMITS.header.min || trimmed.length > LIMITS.header.max) {
        return { ok: false, reason: "invalid" };
    }

    const match = trimmed.match(/^Bearer +([^\s]+)$/i);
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

function setNoStore(res) {
    if (typeof res?.set === "function") {
        res.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
        res.set("Pragma", "no-cache");
        res.set("Expires", "0");
    }
}

function setAuthHeader(res, errorCode) {
    if (typeof res?.set !== "function") return;
    const parts = ['Bearer realm="sjr-crownia-super-admin"'];
    if (errorCode) parts.push(`error="${errorCode}"`);
    res.set("WWW-Authenticate", parts.join(", "));
}

function unauthorized(res, code, message, wwwError) {
    setNoStore(res);
    setAuthHeader(res, wwwError || null);
    return res.status(401).json({ success: false, code, message });
}

function forbidden(res, code, message, wwwError = null) {
    setNoStore(res);
    if (wwwError) setAuthHeader(res, wwwError);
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

    /* When max-age is configured, reject tokens without a
       finite `iat`. Otherwise `Number(undefined)` is NaN,
       `Number.isFinite(NaN)` is false, and the age check
       was silently skipped. */
    const maxAge = _readMaxAgeSeconds();
    if (maxAge !== null) {
        const iat = Number(payload.iat);
        const exp = Number(payload.exp);
        if (!Number.isFinite(iat) || !Number.isFinite(exp)) {
            return { ok: false, reason: "too_old" };
        }
        if (exp - iat > maxAge) {
            return { ok: false, reason: "too_old" };
        }
    }

    return { ok: true, sub: payload.sub };
}

/* =========================================================
   NUMERIC ID RESOLUTION
   ---------------------------------------------------------
   Try the canonical `userId`, then a custom `numericId`,
   then fall back to a numeric primary key. Matches admin
   JWT rev 2.
========================================================= */

function coercePositiveInt(value) {
    if (typeof value === "number") {
        return Number.isInteger(value) &&
            value > 0 &&
            value <= MAX_NUMERIC_SUPER_ADMIN_ID
            ? value
            : null;
    }
    if (typeof value === "string" && /^\d+$/.test(value)) {
        const n = Number(value);
        return Number.isInteger(n) &&
            n > 0 &&
            n <= MAX_NUMERIC_SUPER_ADMIN_ID
            ? n
            : null;
    }
    return null;
}

function resolveNumericSuperAdminId(superAdmin) {
    if (!superAdmin) return null;

    const candidates = [
        superAdmin.userId,
        superAdmin.numericId,
    ];

    if (typeof superAdmin.getDataValue === "function") {
        candidates.push(superAdmin.getDataValue("userId"));
        candidates.push(superAdmin.getDataValue("numericId"));
    }

    /* Last resort — a custom integer PK. */
    candidates.push(superAdmin.id);

    for (const value of candidates) {
        const n = coercePositiveInt(value);
        if (n !== null) return n;
    }

    return null;
}

/* =========================================================
   LOCKED-UNTIL PARSING (fail-closed)
   ---------------------------------------------------------
   Returns { locked: boolean, reason?: "active"|"malformed" }.
   A present-but-unparseable value fails CLOSED (treated as
   locked) so a lock we cannot read is never bypassed.
   Matches admin JWT rev 2.
========================================================= */

function evaluateLockedUntil(lockedUntil) {
    if (
        lockedUntil === null ||
        lockedUntil === undefined ||
        lockedUntil === ""
    ) {
        return { locked: false };
    }

    const raw =
        lockedUntil instanceof Date
            ? lockedUntil.getTime()
            : new Date(lockedUntil).getTime();

    if (!Number.isFinite(raw)) {
        return { locked: true, reason: "malformed" };
    }

    if (raw > Date.now()) {
        return { locked: true, reason: "active" };
    }

    return { locked: false };
}

/* =========================================================
   IP RESOLUTION
========================================================= */

function normalizeIpString(ip) {
    if (typeof ip !== "string") return null;
    let v = ip.trim();
    if (!v) return null;
    if (v.startsWith("[") && v.endsWith("]")) v = v.slice(1, -1);
    const pct = v.indexOf("%");
    if (pct !== -1) v = v.slice(0, pct);
    if (v.startsWith("::ffff:")) v = v.slice(7);
    return v;
}

function isTrustProxyEnabled(req) {
    return typeof req?.app?.get === "function"
        ? Boolean(req.app.get("trust proxy"))
        : false;
}

function resolveClientIp(req) {
    if (!req) return null;

    if (typeof req.ip === "string" && req.ip) {
        return normalizeIpString(req.ip);
    }

    if (isTrustProxyEnabled(req)) {
        const xff = req.headers?.["x-forwarded-for"];
        if (typeof xff === "string" && xff) {
            return normalizeIpString(xff.split(",")[0].trim());
        }
    }

    return normalizeIpString(req.socket?.remoteAddress) || null;
}

/* =========================================================
   MFA / IP POLICY HELPERS
========================================================= */

function isMfaDisabled(superAdmin) {
    return superAdmin.mfaEnabled !== true;
}

function isIpAllowedForRow(superAdmin, ip) {
    const allowlist = superAdmin.ipAllowlist;

    if (allowlist === null || allowlist === undefined) return true;

    if (!Array.isArray(allowlist)) {
        if (!isProduction()) {
            // eslint-disable-next-line no-console
            console.warn(
                "[authenticateSuperAdminJWT] ipAllowlist is not an array — denying (fail-closed).",
                {
                    super_admin_id: superAdmin.id,
                    type: typeof allowlist,
                }
            );
        }
        return false;
    }

    if (allowlist.length === 0) return true;

    try {
        if (typeof superAdmin.isIpAllowed === "function") {
            return Boolean(superAdmin.isIpAllowed(ip));
        }
        if (typeof SuperAdmin.isIpInAllowlist === "function") {
            return Boolean(SuperAdmin.isIpInAllowlist(ip, allowlist));
        }
    } catch (ipError) {
        // eslint-disable-next-line no-console
        console.error("[SUPER_ADMIN_IP_CHECK_ERROR]", ipError);
    }

    return false;
}

/* =========================================================
   IDENTITY DEFINITION HELPERS
   ---------------------------------------------------------
   Idempotent attach: a second mount on the same request
   returns early (does not throw "Cannot redefine property").
   Configurable is false so downstream cannot swap the
   identity out for a spoofed one.
========================================================= */

function defineIdentityProperty(target, key, value) {
    if (Object.prototype.hasOwnProperty.call(target, key)) {
        return;
    }
    Object.defineProperty(target, key, {
        value,
        enumerable: false,
        configurable: false,
        writable: false,
    });
}

/* =========================================================
   MIDDLEWARE
========================================================= */

module.exports = async function authenticateSuperAdminJWT(req, res, next) {
    try {
        let secret;
        try {
            secret = superAdminSecret();
        } catch (configError) {
            return next(configError);
        }

        const parsed = readBearerToken(req);

        if (!parsed.ok) {
            const isMissing = parsed.reason === "missing";
            return unauthorized(
                res,
                isMissing
                    ? "SUPER_ADMIN_TOKEN_MISSING"
                    : "SUPER_ADMIN_TOKEN_INVALID",
                isMissing
                    ? "Super-admin authentication token is required."
                    : "Super-admin authentication token is malformed.",
                isMissing ? null : "invalid_request"
            );
        }

        let decoded;
        try {
            decoded = jwt.verify(parsed.token, secret, {
                algorithms: [ALGORITHM],
                issuer: ISSUER,
                audience: AUDIENCE,
                clockTolerance: _readClockTolerance(),
            });
        } catch (error) {
            const name = error?.name;
            const message = error?.message || "";

            let code = "SUPER_ADMIN_TOKEN_INVALID";
            if (name === "TokenExpiredError") {
                code = "SUPER_ADMIN_TOKEN_EXPIRED";
            } else if (name === "NotBeforeError") {
                code = "SUPER_ADMIN_TOKEN_NOT_ACTIVE";
            } else if (name === "JsonWebTokenError") {
                if (/issuer/i.test(message)) {
                    code = "SUPER_ADMIN_TOKEN_WRONG_ISSUER";
                } else if (/audience/i.test(message)) {
                    code = "SUPER_ADMIN_TOKEN_WRONG_AUDIENCE";
                } else if (/algorithm/i.test(message)) {
                    code = "SUPER_ADMIN_TOKEN_WRONG_ALGORITHM";
                }
            }

            return unauthorized(
                res,
                code,
                "Super-admin authentication token is invalid.",
                "invalid_token"
            );
        }

        const payloadCheck = validatePayload(decoded);

        if (!payloadCheck.ok) {
            if (payloadCheck.reason === "wrong_kind") {
                return unauthorized(
                    res,
                    "SUPER_ADMIN_TOKEN_WRONG_KIND",
                    "Invalid super-admin token.",
                    "invalid_token"
                );
            }
            if (payloadCheck.reason === "too_old") {
                return unauthorized(
                    res,
                    "SUPER_ADMIN_TOKEN_TOO_OLD",
                    "Super-admin authentication token is no longer accepted. Please sign in again.",
                    "invalid_token"
                );
            }
            return unauthorized(
                res,
                "SUPER_ADMIN_TOKEN_INVALID",
                "Super-admin authentication token is invalid.",
                "invalid_token"
            );
        }

        /* 🔴 FIX: paranoid: false + explicit `deletedAt` check
           so soft-deleted super admins cannot authenticate
           on a non-paranoid model. Matches admin JWT rev 2. */
        let superAdmin;
        try {
            superAdmin = await SuperAdmin.findByPk(payloadCheck.sub, {
                paranoid: false,
            });
        } catch (dbError) {
            return next(dbError);
        }

        if (!superAdmin) {
            return unauthorized(
                res,
                "SUPER_ADMIN_NOT_FOUND",
                "Super-admin account no longer exists.",
                "invalid_token"
            );
        }

        /* 🔴 FIX: explicit soft-deleted rejection. */
        if (superAdmin.deletedAt) {
            return unauthorized(
                res,
                "SUPER_ADMIN_NOT_FOUND",
                "Super-admin account no longer exists.",
                "invalid_token"
            );
        }

        /* Belt-and-braces sub/DB check — `String(...)` hardens
           against a future dialect that returns the PK as a
           Buffer or wrapper object. */
        if (String(superAdmin.id) !== payloadCheck.sub) {
            return unauthorized(
                res,
                "SUPER_ADMIN_TOKEN_SUBJECT_MISMATCH",
                "Super-admin authentication token does not match its account.",
                "invalid_token"
            );
        }

        if (!superAdmin.isActive) {
            return forbidden(
                res,
                "SUPER_ADMIN_DISABLED",
                "Super-admin account is disabled."
            );
        }

        /* 🔴 FIX: fail CLOSED on malformed lockedUntil.
           Previously: `new Date(bad).getTime() > Date.now()`
           evaluated `NaN > timestamp` → false → lock
           bypassed. Now: malformed → treated as locked. */
        const lockState = evaluateLockedUntil(superAdmin.lockedUntil);
        if (lockState.locked) {
            if (
                lockState.reason === "malformed" &&
                !isProduction()
            ) {
                // eslint-disable-next-line no-console
                console.warn(
                    "[authenticateSuperAdminJWT] lockedUntil is not a valid date — denying (fail-closed).",
                    {
                        super_admin_id: superAdmin.id,
                        lockedUntil: superAdmin.lockedUntil,
                    }
                );
            }
            return forbidden(
                res,
                "SUPER_ADMIN_LOCKED",
                "Super-admin account is temporarily locked."
            );
        }

        if (isMfaDisabled(superAdmin)) {
            return forbidden(
                res,
                "SUPER_ADMIN_MFA_NOT_CONFIGURED",
                "MFA setup is required before this account can be used.",
                "insufficient_scope"
            );
        }

        if (
            superAdmin.ipAllowlist !== null &&
            superAdmin.ipAllowlist !== undefined
        ) {
            if (
                !isProduction() &&
                Array.isArray(superAdmin.ipAllowlist) &&
                superAdmin.ipAllowlist.length > 0 &&
                !isTrustProxyEnabled(req)
            ) {
                // eslint-disable-next-line no-console
                console.warn(
                    "[authenticateSuperAdminJWT] ipAllowlist is set but Express `trust proxy` is not configured. req.ip will be the proxy address and the allowlist cannot match any real client."
                );
            }

            const ip = resolveClientIp(req);

            if (
                !isProduction() &&
                ip === null &&
                Array.isArray(superAdmin.ipAllowlist) &&
                superAdmin.ipAllowlist.length > 0
            ) {
                // eslint-disable-next-line no-console
                console.warn(
                    "[authenticateSuperAdminJWT] could not resolve client IP while a non-empty allowlist is configured — denying (fail-closed)."
                );
            }

            if (!isIpAllowedForRow(superAdmin, ip)) {
                return forbidden(
                    res,
                    "SUPER_ADMIN_IP_NOT_ALLOWED",
                    "This request is not permitted from your IP address."
                );
            }
        }

        if (
            typeof superAdmin.mustRotateRecoveryKey === "function" &&
            superAdmin.mustRotateRecoveryKey()
        ) {
            // eslint-disable-next-line no-console
            console.warn(
                "[SUPER_ADMIN_RECOVERY_KEY_UNROTATED]",
                {
                    super_admin_id: superAdmin.id,
                    email: superAdmin.email,
                    recovery_key_used_at: superAdmin.recoveryKeyUsedAt,
                }
            );
        }

        const numericId = resolveNumericSuperAdminId(superAdmin);

        if (numericId === null) {
            return unauthorized(
                res,
                "SUPER_ADMIN_NOT_AUTHENTICATED",
                "Super-admin authentication is malformed (no numeric user id found on SuperAdmin row).",
                "invalid_token"
            );
        }

        /* 🔴 FIX: derive role flags once — identity, req,
           and res.locals all read from the same source.
           DB role wins over token role (stale token must
           never grant elevated privileges). */
        const normalizedRole = normalizeRole(superAdmin.role);
        const isAdminFlag = isAdminRole(normalizedRole);
        const isSuperAdminFlag = isSuperAdminRole(normalizedRole);
        const isModeratorFlag = isModeratorRole(normalizedRole);

        const ipAllowlist = Array.isArray(superAdmin.ipAllowlist)
            ? Object.freeze([...superAdmin.ipAllowlist])
            : null;

        const identity = Object.freeze({
            id: String(numericId),
            userId: numericId,
            uuid: superAdmin.id,
            email: superAdmin.email,
            name: superAdmin.name,
            role: superAdmin.role,
            /* 🆕 canonical form + role flags */
            normalizedRole,
            isActive: superAdmin.isActive,
            lockedUntil: superAdmin.lockedUntil || null,
            mfaEnabled: superAdmin.mfaEnabled,
            canManageSuperAdmins: !!superAdmin.canManageSuperAdmins,
            ipAllowlist,
            recoveryKeyUsedAt: superAdmin.recoveryKeyUsedAt || null,
            lastLoginAt: superAdmin.lastLoginAt || null,
            privilegeEscalationCount:
                superAdmin.privilegeEscalationCount ?? 0,
            lastPrivilegeEscalationAt:
                superAdmin.lastPrivilegeEscalationAt || null,
            jti: decoded.jti || null,
            iat: decoded.iat ?? null,
            exp: decoded.exp ?? null,
            /* 🆕 derived role flags */
            isAdmin: isAdminFlag,
            isModerator: isModeratorFlag,
            isSuperAdmin: isSuperAdminFlag,
        });

        /* Define with writable: false so a downstream
           middleware cannot replace the identity with a
           spoofed one. */
        defineIdentityProperty(req, "superAdmin", identity);
        /* Convenience alias for downstream code that
           prefers the explicit name over `uuid`. */
        defineIdentityProperty(req, "superAdminUuid", superAdmin.id);

        defineIdentityProperty(req, "superAdminRecord", superAdmin);
        defineIdentityProperty(req, "superAdminId", superAdmin.id);

        /* 🆕 Compat alias: some shared controllers (e.g.
           adminSellerController.resolveAdminNumericId) read
           req.admin.userId. Expose the super-admin identity
           there when no prior admin auth set it. A prior
           admin auth wins. */
        if (!req.admin) {
            Object.defineProperty(req, "admin", {
                value: identity,
                enumerable: false,
                configurable: true,
                writable: false,
            });
        }

        /* 🔴 FIX: expose auth context on req.
           Seller validator rev 3, moderator validator rev 3,
           and Category model `getActorId()` all read
           `req.authUserId` first. */
        req.authUserId = numericId;
        req.authRole = normalizedRole;
        req.isAdmin = isAdminFlag;
        req.isModerator = isModeratorFlag;
        req.isSuperAdmin = isSuperAdminFlag;

        /* 🔴 FIX: mirror auth context to res.locals for
           templates and logging helpers. */
        if (res && typeof res === "object") {
            res.locals = res.locals || {};
            res.locals.superAdmin = identity;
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
module.exports.ADMIN_ROLES = ADMIN_ROLES;
module.exports.SUPER_ADMIN_ROLES = SUPER_ADMIN_ROLES;
module.exports.MODERATOR_ROLES = MODERATOR_ROLES;
module.exports.TOKEN_KIND = TOKEN_KIND;
module.exports.ISSUER = ISSUER;
module.exports.AUDIENCE = AUDIENCE;
module.exports.ALGORITHM = ALGORITHM;
module.exports.UUID_V4_PATTERN = UUID_V4_PATTERN;
module.exports.MIN_SECRET_LENGTH = MIN_SECRET_LENGTH;
module.exports.DEFAULT_CLOCK_TOLERANCE_SECONDS = DEFAULT_CLOCK_TOLERANCE_SECONDS;
module.exports.DEFAULT_MAX_AGE_CAP_SECONDS = DEFAULT_MAX_AGE_CAP_SECONDS;
module.exports.MAX_NUMERIC_SUPER_ADMIN_ID = MAX_NUMERIC_SUPER_ADMIN_ID;
module.exports.readBearerToken = readBearerToken;
module.exports.resolveNumericSuperAdminId = resolveNumericSuperAdminId;
module.exports.resolveClientIp = resolveClientIp;
module.exports.normalizeIpString = normalizeIpString;
module.exports.validatePayload = validatePayload;
module.exports.evaluateLockedUntil = evaluateLockedUntil;
module.exports.isMfaDisabled = isMfaDisabled;
module.exports.isIpAllowedForRow = isIpAllowedForRow;
module.exports.setAuthHeader = setAuthHeader;
module.exports.setNoStore = setNoStore;
module.exports.isTrustProxyEnabled = isTrustProxyEnabled;
module.exports.normalizeRole = normalizeRole;
module.exports.isAdminRole = isAdminRole;
module.exports.isSuperAdminRole = isSuperAdminRole;
module.exports.isModeratorRole = isModeratorRole;
module.exports.superAdminSecret = superAdminSecret;
module.exports._resetSecretCache = _resetSecretCache;
module.exports._resetMaxAgeWarning = _resetMaxAgeWarning;
module.exports._validateConfig = _validateConfig;
module.exports._readClockTolerance = _readClockTolerance;
module.exports._readMaxAgeSeconds = _readMaxAgeSeconds;

_validateConfig();

/* Optional strict-boot mode: force the secret to be
   resolved at require() time so a misconfigured deployment
   fails fast instead of on the first request. */
if (String(process.env.SUPER_ADMIN_JWT_STRICT_BOOT || "0") === "1") {
    try {
        superAdminSecret();
    } catch (bootErr) {
        // eslint-disable-next-line no-console
        console.error(
            "[authenticateSuperAdminJWT] SUPER_ADMIN_JWT_STRICT_BOOT=1 and secret resolution failed:",
            bootErr?.code || bootErr?.message || bootErr
        );
        throw bootErr;
    }
}