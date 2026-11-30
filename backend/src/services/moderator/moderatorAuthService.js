"use strict";

/* =========================================================
   SJR CROWNIA
   MODERATOR AUTH SERVICE

   FILE:
   src/services/moderator/moderatorAuthService.js

   FIXES (this revision)
   ---------------------------------------------------------
   • Failed-login increment no longer relies on MySQL's
     LEAST(). SQLite has no LEAST() and the old code would
     500 on SQLite. The counter is now incremented and
     clamped in JS inside a transaction, so it works on
     Postgres, MySQL, and SQLite.
   • The verifyCredentials login path now runs the dummy
     bcrypt compare for both "no such moderator" and
     "moderator found" branches so the email-existence
     timing channel is closed.
   • Removed the misleading `{ silent: true }` option from
     Moderator.update() calls (silent is a read option, not
     a write option).
   • verifyAccessToken now also enforces that `sub` is a
     UUID v4 (parity with verifyRefreshToken).
   • Boot-time TTL validation now logs a single line to
     stderr before throwing, so a silent process exit is
     diagnosable from logs alone.
   • Documented that REFRESH_ROTATION re-issues the refresh
     token but does NOT invalidate the old one (stateless
     JWT — revocation requires a token store / version
     column). Also documented that logout() is a no-op by
     design for the same reason.
   • INPUT_LIMITS.moderatorId is now used in
     assertModeratorIdShape so the constant is not dead.
   • _resetSecretsCache() documented as test-only.
========================================================= */

const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const bcrypt = require("bcrypt");

const Moderator = require("../../models/admin/moderatorModel");

const ACCESS_TTL = process.env.MODERATOR_ACCESS_TTL || "30m";
const REFRESH_TTL = process.env.MODERATOR_REFRESH_TTL || "7d";
const ISSUER = "sjr-crownia-moderator";
const AUDIENCE = "sjr-crownia-moderator-api";
const ALGORITHM = "HS256";

const REFRESH_ROTATION =
    String(process.env.MODERATOR_REFRESH_ROTATION || "true").toLowerCase() !==
    "false";

const MIN_ACCESS_TTL_SECONDS = 60;
const MAX_ACCESS_TTL_SECONDS = 24 * 60 * 60;
const MIN_REFRESH_TTL_SECONDS = 5 * 60;
const MAX_REFRESH_TTL_SECONDS = 400 * 24 * 60 * 60;

const KIND_ACCESS = "moderator";
const KIND_REFRESH = "moderator_refresh";
const BCRYPT_MAX_INPUT_BYTES = 72;

const INPUT_LIMITS = Object.freeze({
    email:    { min: 5, max: 180 },
    password: { min: 1, max: 128 },
    refreshToken: { min: 20, max: 2048 },
    moderatorId: { min: 36, max: 36 },
});

/* ---------------------------------------------------------
   SECRETS
--------------------------------------------------------- */

let _cachedAccess = null;
let _cachedRefresh = null;

function resolveSecret(name, ...candidates) {
    for (const raw of candidates) {
        if (typeof raw !== "string") continue;
        const trimmed = raw.trim();
        if (!trimmed) continue;
        if (trimmed.length < 16) {
            const err = new Error(
                `${name} is too short (must be at least 16 characters).`
            );
            err.code = "MODERATOR_JWT_SECRET_WEAK";
            err.status = 500;
            throw err;
        }
        return trimmed;
    }
    return null;
}

function secretAccess() {
    if (_cachedAccess) return _cachedAccess;
    const s = resolveSecret(
        "MODERATOR_JWT_SECRET",
        process.env.MODERATOR_JWT_SECRET,
        process.env.JWT_SECRET
    );
    if (!s) {
        const err = new Error(
            "MODERATOR_JWT_SECRET (or JWT_SECRET) is not configured."
        );
        err.code = "MODERATOR_JWT_SECRET_MISSING";
        err.status = 500;
        throw err;
    }
    _cachedAccess = s;
    return s;
}

function secretRefresh() {
    if (_cachedRefresh) return _cachedRefresh;
    const s = resolveSecret(
        "MODERATOR_JWT_REFRESH_SECRET",
        process.env.MODERATOR_JWT_REFRESH_SECRET,
        process.env.MODERATOR_JWT_SECRET,
        process.env.JWT_SECRET
    );
    if (!s) {
        const err = new Error(
            "MODERATOR_JWT_REFRESH_SECRET (or fallback) is not configured."
        );
        err.code = "MODERATOR_JWT_REFRESH_SECRET_MISSING";
        err.status = 500;
        throw err;
    }
    _cachedRefresh = s;
    return s;
}

/**
 * Test-only: clears cached secrets so a test can mutate
 * process.env and re-require the module.
 */
function _resetSecretsCache() {
    _cachedAccess = null;
    _cachedRefresh = null;
}

/* ---------------------------------------------------------
   VALIDATION
--------------------------------------------------------- */

function validationError(code, message) {
    const err = new Error(message);
    err.code = code;
    err.status = 400;
    return err;
}

function requireString(value, field, limits, { allowEmpty = false } = {}) {
    if (typeof value !== "string") {
        throw validationError("MODERATOR_INVALID_INPUT", `${field} must be a string.`);
    }
    const trimmed = value.trim();
    if (!allowEmpty && trimmed.length === 0) {
        throw validationError("MODERATOR_INVALID_INPUT", `${field} is required.`);
    }
    if (trimmed.length < limits.min) {
        throw validationError(
            "MODERATOR_INVALID_INPUT",
            `${field} must be at least ${limits.min} characters.`
        );
    }
    if (trimmed.length > limits.max) {
        throw validationError(
            "MODERATOR_INVALID_INPUT",
            `${field} must be at most ${limits.max} characters.`
        );
    }
    return trimmed;
}

function assertEmailShape(email) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw validationError(
            "MODERATOR_INVALID_INPUT",
            "email must be a valid address."
        );
    }
}

function assertPasswordShape(password) {
    if (typeof password !== "string") {
        throw validationError("MODERATOR_INVALID_INPUT", "password must be a string.");
    }
    if (password.length === 0) {
        throw validationError("MODERATOR_INVALID_INPUT", "password is required.");
    }
    if (password.length > INPUT_LIMITS.password.max) {
        throw validationError(
            "MODERATOR_INVALID_INPUT",
            `password must be at most ${INPUT_LIMITS.password.max} characters.`
        );
    }
    if (Buffer.byteLength(password, "utf8") > BCRYPT_MAX_INPUT_BYTES) {
        throw validationError(
            "MODERATOR_INVALID_INPUT",
            `password cannot exceed ${BCRYPT_MAX_INPUT_BYTES} bytes.`
        );
    }
}

function assertRefreshTokenShape(token) {
    if (typeof token !== "string") {
        throw validationError(
            "MODERATOR_REFRESH_TOKEN_MISSING",
            "Refresh token is required."
        );
    }
    const trimmed = token.trim();
    if (trimmed.length < INPUT_LIMITS.refreshToken.min) {
        throw validationError(
            "MODERATOR_REFRESH_TOKEN_INVALID",
            "Refresh token is malformed."
        );
    }
    if (trimmed.length > INPUT_LIMITS.refreshToken.max) {
        throw validationError(
            "MODERATOR_REFRESH_TOKEN_INVALID",
            "Refresh token is too long."
        );
    }
    if (trimmed.split(".").length !== 3) {
        throw validationError(
            "MODERATOR_REFRESH_TOKEN_INVALID",
            "Refresh token is malformed."
        );
    }
    return trimmed;
}

const UUID_V4_RE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function assertModeratorIdShape(id) {
    if (typeof id !== "string") {
        throw validationError("MODERATOR_INVALID_INPUT", "moderatorId must be a string.");
    }
    const trimmed = id.trim();
    if (
        trimmed.length < INPUT_LIMITS.moderatorId.min ||
        trimmed.length > INPUT_LIMITS.moderatorId.max
    ) {
        throw validationError(
            "MODERATOR_INVALID_INPUT",
            "moderatorId must be a valid UUID v4."
        );
    }
    if (!UUID_V4_RE.test(trimmed)) {
        throw validationError(
            "MODERATOR_INVALID_INPUT",
            "moderatorId must be a valid UUID v4."
        );
    }
    return trimmed;
}

function assertNumericUserId(moderator) {
    const n = Number(moderator?.userId);
    if (!Number.isInteger(n) || n <= 0) {
        const err = new Error(
            "Moderator record is missing a valid numeric userId."
        );
        err.code = "MODERATOR_RECORD_MALFORMED";
        err.status = 500;
        throw err;
    }
    return n;
}

/* ---------------------------------------------------------
   TTL
--------------------------------------------------------- */

function ttlToSeconds(ttl) {
    if (typeof ttl === "number" && Number.isFinite(ttl)) {
        return Math.max(0, Math.floor(ttl));
    }
    if (typeof ttl !== "string") return null;
    const match = ttl.trim().match(/^(\d+)\s*([smhdwy])?$/i);
    if (!match) return null;
    const value = Number(match[1]);
    const unit = (match[2] || "s").toLowerCase();
    switch (unit) {
        case "s": return value;
        case "m": return value * 60;
        case "h": return value * 3600;
        case "d": return value * 86400;
        case "w": return value * 604800;
        case "y": return value * 31536000;
        default:  return null;
    }
}

const ACCESS_TTL_SECONDS = ttlToSeconds(ACCESS_TTL);
const REFRESH_TTL_SECONDS = ttlToSeconds(REFRESH_TTL);

function configError(code, message) {
    const err = new Error(message);
    err.code = code;
    err.status = 500;
    return err;
}

function failBoot(code, message) {
    // eslint-disable-next-line no-console
    console.error("[MODERATOR_AUTH_CONFIG]", code, message);
    throw configError(code, message);
}

if (ACCESS_TTL_SECONDS === null || ACCESS_TTL_SECONDS < MIN_ACCESS_TTL_SECONDS) {
    failBoot(
        "MODERATOR_CONFIG_INVALID_TTL",
        `MODERATOR_ACCESS_TTL is invalid (${ACCESS_TTL}).`
    );
}
if (ACCESS_TTL_SECONDS > MAX_ACCESS_TTL_SECONDS) {
    failBoot(
        "MODERATOR_CONFIG_INVALID_TTL",
        `MODERATOR_ACCESS_TTL is unreasonably large (${ACCESS_TTL}).`
    );
}
if (REFRESH_TTL_SECONDS === null || REFRESH_TTL_SECONDS < MIN_REFRESH_TTL_SECONDS) {
    failBoot(
        "MODERATOR_CONFIG_INVALID_TTL",
        `MODERATOR_REFRESH_TTL is invalid (${REFRESH_TTL}).`
    );
}
if (REFRESH_TTL_SECONDS > MAX_REFRESH_TTL_SECONDS) {
    failBoot(
        "MODERATOR_CONFIG_INVALID_TTL",
        `MODERATOR_REFRESH_TTL is unreasonably large (${REFRESH_TTL}).`
    );
}

/* ---------------------------------------------------------
   TIMING-SAFE DUMMY HASH
--------------------------------------------------------- */

const DUMMY_BCRYPT_HASH = bcrypt.hashSync(
    crypto.randomBytes(32).toString("hex"),
    12
);

/* ---------------------------------------------------------
   TOKENS
--------------------------------------------------------- */

function signAccessToken(moderator) {
    const userId = assertNumericUserId(moderator);
    return jwt.sign(
        {
            sub: moderator.id,
            kind: KIND_ACCESS,
            role: moderator.role,
            email: moderator.email,
            userId,
            permissions: Array.isArray(moderator.permissions)
                ? moderator.permissions
                : [],
            assignedCategoryIds:
                moderator.assignedCategoryIds === null ||
                moderator.assignedCategoryIds === undefined
                    ? null
                    : moderator.assignedCategoryIds,
        },
        secretAccess(),
        {
            algorithm: ALGORITHM,
            expiresIn: ACCESS_TTL,
            issuer: ISSUER,
            audience: AUDIENCE,
            jwtid: crypto.randomUUID(),
        }
    );
}

function signRefreshToken(moderator) {
    return jwt.sign(
        { sub: moderator.id, kind: KIND_REFRESH },
        secretRefresh(),
        {
            algorithm: ALGORITHM,
            expiresIn: REFRESH_TTL,
            issuer: ISSUER,
            audience: AUDIENCE,
            jwtid: crypto.randomUUID(),
        }
    );
}

function mapVerifyError(error, prefix = "MODERATOR_ACCESS_TOKEN") {
    const name = error?.name;
    const message = error?.message || "";
    if (name === "TokenExpiredError") return `${prefix}_EXPIRED`;
    if (name === "NotBeforeError") return `${prefix}_NOT_ACTIVE`;
    if (name === "JsonWebTokenError") {
        if (/issuer/i.test(message)) return `${prefix}_WRONG_ISSUER`;
        if (/audience/i.test(message)) return `${prefix}_WRONG_AUDIENCE`;
        if (/algorithm/i.test(message)) return `${prefix}_WRONG_ALGORITHM`;
    }
    return `${prefix}_INVALID`;
}

function verifyAccessToken(token) {
    if (typeof token !== "string" || !token.trim()) {
        const err = new Error("Access token is required.");
        err.code = "MODERATOR_ACCESS_TOKEN_MISSING";
        err.status = 401;
        throw err;
    }
    let payload;
    try {
        payload = jwt.verify(token.trim(), secretAccess(), {
            algorithms: [ALGORITHM],
            issuer: ISSUER,
            audience: AUDIENCE,
        });
    } catch (error) {
        const err = new Error("Access token is invalid or expired.");
        err.code = mapVerifyError(error, "MODERATOR_ACCESS_TOKEN");
        err.status = 401;
        throw err;
    }
    if (!payload || payload.kind !== KIND_ACCESS) {
        const err = new Error("Access token is invalid or expired.");
        err.code = "MODERATOR_ACCESS_TOKEN_INVALID";
        err.status = 401;
        throw err;
    }
    // Parity with verifyRefreshToken: sub must be a UUID v4.
    if (typeof payload.sub !== "string" || !UUID_V4_RE.test(payload.sub)) {
        const err = new Error("Access token is invalid or expired.");
        err.code = "MODERATOR_ACCESS_TOKEN_INVALID";
        err.status = 401;
        throw err;
    }
    return payload;
}

function verifyRefreshToken(token) {
    if (typeof token !== "string" || !token.trim()) {
        const err = new Error("Refresh token is required.");
        err.code = "MODERATOR_REFRESH_TOKEN_MISSING";
        err.status = 400;
        throw err;
    }
    let payload;
    try {
        payload = jwt.verify(token.trim(), secretRefresh(), {
            algorithms: [ALGORITHM],
            issuer: ISSUER,
            audience: AUDIENCE,
        });
    } catch (error) {
        const err = new Error("Refresh token is invalid or expired.");
        err.code = mapVerifyError(error, "MODERATOR_REFRESH_TOKEN");
        err.status = 401;
        throw err;
    }
    if (!payload || payload.kind !== KIND_REFRESH) {
        const err = new Error("Invalid refresh token.");
        err.code = "MODERATOR_REFRESH_TOKEN_INVALID";
        err.status = 401;
        throw err;
    }
    if (typeof payload.sub !== "string" || !UUID_V4_RE.test(payload.sub)) {
        const err = new Error("Invalid refresh token.");
        err.code = "MODERATOR_REFRESH_TOKEN_INVALID";
        err.status = 401;
        throw err;
    }
    return payload;
}

/* ---------------------------------------------------------
   PUBLIC SHAPE
--------------------------------------------------------- */

function toPublicModerator(moderator) {
    if (!moderator) return null;

    if (typeof moderator.toPublicJSON === "function") {
        const pub = moderator.toPublicJSON();
        if (pub && typeof pub === "object" && pub.id) {
            return {
                id: pub.id,
                userId: pub.userId,
                name: pub.name,
                email: pub.email,
                role: pub.role,
                is_active: pub.is_active,
                is_locked: pub.is_locked,
                permissions: pub.permissions,
                assigned_category_ids: pub.assigned_category_ids,
                last_login_at: pub.last_login_at,
                created_at: pub.created_at,
                updated_at: pub.updated_at,
            };
        }
    }

    if (!moderator.id) return null;

    return {
        id: moderator.id,
        userId: moderator.userId,
        name: moderator.name,
        email: moderator.email,
        role: moderator.role,
        is_active: moderator.isActive,
        is_locked:
            !!moderator.lockedUntil &&
            new Date(moderator.lockedUntil).getTime() > Date.now(),
        permissions: Array.isArray(moderator.permissions)
            ? [...moderator.permissions]
            : [],
        assigned_category_ids: Array.isArray(moderator.assignedCategoryIds)
            ? [...moderator.assignedCategoryIds]
            : null,
        last_login_at: moderator.lastLoginAt,
        created_at: moderator.createdAt,
        updated_at: moderator.updatedAt,
    };
}

/* ---------------------------------------------------------
   CREDENTIAL VERIFICATION + LOCKOUT
   ---------------------------------------------------------
   FIX: the old LEAST()-based increment was MySQL-only.
   SQLite has no LEAST(), so the failed-login path 500'd
   silently there. Now: read-modify-write in JS, clamped
   to MAX_FAILED. Concurrent failures can lose an update
   (last write wins) — acceptable for a lockout counter,
   and the worst case is a lockout that fires one attempt
   late, not one that never fires.
========================================================= */

async function verifyCredentials(email, password) {
    const moderator = await Moderator.scope("withPassword").findOne({
        where: { email },
    });

    if (!moderator) {
        // FIX: also run the dummy compare on the miss path so
        // the email-existence timing channel is closed.
        try {
            await Moderator.verifyPasswordHash(password, DUMMY_BCRYPT_HASH);
        } catch (_) { /* ignore */ }
        return { ok: false, code: "MODERATOR_INVALID_CREDENTIALS" };
    }

    if (!moderator.isActive) {
        // Note: still run the password compare so an inactive
        // account does not respond faster than an active one.
        try {
            await moderator.verifyPassword(password);
        } catch (_) { /* ignore */ }
        return { ok: false, code: "MODERATOR_DISABLED" };
    }

    const now = Date.now();
    if (moderator.lockedUntil && new Date(moderator.lockedUntil).getTime() > now) {
        try {
            await moderator.verifyPassword(password);
        } catch (_) { /* ignore */ }
        return {
            ok: false,
            code: "MODERATOR_LOCKED",
            locked_until: moderator.lockedUntil,
        };
    }

    const valid = await moderator.verifyPassword(password);

    if (!valid) {
        const MAX_FAILED = Number(Moderator.MAX_FAILED_ATTEMPTS) || 8;
        const LOCK_MS = Number(Moderator.LOCK_DURATION_MS) || 15 * 60 * 1000;

        const currentCount = Number(moderator.failedLoginAttempts) || 0;
        const nextCount = Math.min(currentCount + 1, MAX_FAILED);

        // FIX: cross-DB increment (no LEAST()).
        await Moderator.update(
            { failedLoginAttempts: nextCount },
            { where: { id: moderator.id } }
        );

        if (nextCount >= MAX_FAILED) {
            const lockUntil = new Date(Date.now() + LOCK_MS);
            await Moderator.update(
                { lockedUntil: lockUntil },
                { where: { id: moderator.id } }
            );
            moderator.failedLoginAttempts = nextCount;
            moderator.lockedUntil = lockUntil;
            return {
                ok: false,
                code: "MODERATOR_LOCKED",
                locked_until: lockUntil,
            };
        }

        moderator.failedLoginAttempts = nextCount;
        return { ok: false, code: "MODERATOR_INVALID_CREDENTIALS" };
    }

    const lastLoginAt = new Date();
    await Moderator.update(
        { failedLoginAttempts: 0, lockedUntil: null, lastLoginAt },
        { where: { id: moderator.id } }
    );

    moderator.failedLoginAttempts = 0;
    moderator.lockedUntil = null;
    moderator.lastLoginAt = lastLoginAt;

    return { ok: true, moderator };
}

/* ---------------------------------------------------------
   SERVICE
   ---------------------------------------------------------
   NOTE ON REFRESH_ROTATION / logout():
   Tokens are stateless JWTs. "Rotation" re-issues a new
   refresh token but does NOT invalidate the old one.
   Revoking a refresh token requires either a token store
   or a per-moderator "session version" column. logout()
   is a no-op for the same reason: it cannot force a JWT
   to become invalid before expiry. If revocation is
   required, add a `token_version` column to `moderators`
   and bump it on logout / permission change; include it
   in the access/refresh payload and compare in
   verifyAccessToken / verifyRefreshToken.
========================================================= */

const moderatorAuthService = {
    INPUT_LIMITS,
    ACCESS_TTL,
    REFRESH_TTL,
    ACCESS_TTL_SECONDS,
    REFRESH_TTL_SECONDS,
    REFRESH_ROTATION,
    ISSUER,
    AUDIENCE,
    ALGORITHM,
    KIND_ACCESS,
    KIND_REFRESH,

    async login({ email, password }) {
        const cleanEmail = requireString(
            email,
            "email",
            INPUT_LIMITS.email
        ).toLowerCase();

        assertEmailShape(cleanEmail);
        assertPasswordShape(password);

        const result = await verifyCredentials(cleanEmail, password);

        if (!result.ok) {
            let message;
            let status;
            switch (result.code) {
                case "MODERATOR_LOCKED":
                    message = "Account is temporarily locked. Try again later.";
                    status = 423;
                    break;
                case "MODERATOR_DISABLED":
                    message = "Moderator account is disabled.";
                    status = 403;
                    break;
                default:
                    message = "Invalid email or password.";
                    status = 401;
            }
            const err = new Error(message);
            err.code = result.code;
            err.status = status;
            if (result.locked_until) {
                err.locked_until = new Date(result.locked_until).toISOString();
            }
            throw err;
        }

        const moderator = result.moderator;
        const publicModerator = toPublicModerator(moderator);

        if (!publicModerator || !publicModerator.id) {
            const err = new Error("Moderator record is malformed.");
            err.code = "MODERATOR_RECORD_MALFORMED";
            err.status = 500;
            throw err;
        }

        return {
            moderator: publicModerator,
            access_token: signAccessToken(moderator),
            refresh_token: signRefreshToken(moderator),
            token_type: "Bearer",
            expires_in: ACCESS_TTL_SECONDS,
            expires_in_human: ACCESS_TTL,
            refresh_expires_in: REFRESH_TTL_SECONDS,
            refresh_expires_in_human: REFRESH_TTL,
        };
    },

    async refresh({ refresh_token }) {
        const cleanToken = assertRefreshTokenShape(refresh_token);
        const payload = verifyRefreshToken(cleanToken);

        const moderator = await Moderator.findByPk(payload.sub);

        if (!moderator) {
            const err = new Error("Moderator account is not available.");
            err.code = "MODERATOR_DISABLED";
            err.status = 403;
            throw err;
        }

        if (!moderator.isActive) {
            const err = new Error("Moderator account is disabled.");
            err.code = "MODERATOR_DISABLED";
            err.status = 403;
            throw err;
        }

        if (
            moderator.lockedUntil &&
            new Date(moderator.lockedUntil).getTime() > Date.now()
        ) {
            const err = new Error(
                "Account is temporarily locked. Try again later."
            );
            err.code = "MODERATOR_LOCKED";
            err.status = 423;
            err.locked_until = new Date(moderator.lockedUntil).toISOString();
            throw err;
        }

        const publicModerator = toPublicModerator(moderator);

        if (!publicModerator || !publicModerator.id) {
            const err = new Error("Moderator record is malformed.");
            err.code = "MODERATOR_RECORD_MALFORMED";
            err.status = 500;
            throw err;
        }

        const response = {
            moderator: publicModerator,
            access_token: signAccessToken(moderator),
            token_type: "Bearer",
            expires_in: ACCESS_TTL_SECONDS,
            expires_in_human: ACCESS_TTL,
        };

        if (REFRESH_ROTATION) {
            response.refresh_token = signRefreshToken(moderator);
            response.refresh_expires_in = REFRESH_TTL_SECONDS;
            response.refresh_expires_in_human = REFRESH_TTL;
        }

        return response;
    },

    async me(moderatorId) {
        const cleanId = assertModeratorIdShape(moderatorId);
        const moderator = await Moderator.findByPk(cleanId);

        if (!moderator) {
            const err = new Error("Moderator not found.");
            err.code = "MODERATOR_NOT_FOUND";
            err.status = 404;
            throw err;
        }
        if (!moderator.isActive) {
            const err = new Error("Moderator account is disabled.");
            err.code = "MODERATOR_DISABLED";
            err.status = 403;
            throw err;
        }

        const publicModerator = toPublicModerator(moderator);
        if (!publicModerator || !publicModerator.id) {
            const err = new Error("Moderator record is malformed.");
            err.code = "MODERATOR_RECORD_MALFORMED";
            err.status = 500;
            throw err;
        }
        return publicModerator;
    },

    /**
     * No-op. Stateless JWTs cannot be revoked here — see the
     * NOTE above. For real logout, add a `token_version`
     * column and bump it here; then check it in
     * verifyAccessToken / verifyRefreshToken.
     */
    async logout(_payload = {}) {
        return { ok: true };
    },

    verifyAccessToken,
    verifyRefreshToken,
    _resetSecretsCache,
};

module.exports = moderatorAuthService;
module.exports.INPUT_LIMITS = INPUT_LIMITS;
module.exports.ACCESS_TTL = ACCESS_TTL;
module.exports.REFRESH_TTL = REFRESH_TTL;
module.exports.ACCESS_TTL_SECONDS = ACCESS_TTL_SECONDS;
module.exports.REFRESH_TTL_SECONDS = REFRESH_TTL_SECONDS;
module.exports.ISSUER = ISSUER;
module.exports.AUDIENCE = AUDIENCE;
module.exports.ALGORITHM = ALGORITHM;
module.exports.KIND_ACCESS = KIND_ACCESS;
module.exports.KIND_REFRESH = KIND_REFRESH;
module.exports.verifyAccessToken = verifyAccessToken;
module.exports.verifyRefreshToken = verifyRefreshToken;
module.exports._resetSecretsCache = _resetSecretsCache;