"use strict";

/* =========================================================
   SJR CROWNIA
   ADMIN AUTH SERVICE

   FILE:
   src/services/admin/adminAuthService.js
   ========================================================= */

const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const bcrypt = require("bcrypt");

const Admin = require("../../models/admin/adminModel");

/* =========================================================
   CONFIG
========================================================= */

const ACCESS_TTL = process.env.ADMIN_ACCESS_TTL || "30m";
const REFRESH_TTL = process.env.ADMIN_REFRESH_TTL || "7d";
const ISSUER = "sjr-crownia-admin";
const AUDIENCE = "sjr-crownia-admin-api";
const ALGORITHM = "HS256";

const REFRESH_ROTATION =
    String(process.env.ADMIN_REFRESH_ROTATION || "true").toLowerCase() !==
    "false";

const MIN_ACCESS_TTL_SECONDS = 60;
const MAX_ACCESS_TTL_SECONDS = 24 * 60 * 60;
const MIN_REFRESH_TTL_SECONDS = 5 * 60;
const MAX_REFRESH_TTL_SECONDS = 400 * 24 * 60 * 60;

const KIND_ACCESS = "admin";
const KIND_REFRESH = "admin_refresh";

/* bcrypt hard limit. Anything longer is silently truncated by
   the algorithm, which would let a longer password "match" a
   shorter one. Reject explicitly. */
const BCRYPT_MAX_INPUT_BYTES = 72;

/* =========================================================
   INPUT LIMITS
========================================================= */

const INPUT_LIMITS = Object.freeze({
    email:    { min: 5, max: 180 },
    password: { min: 1, max: 128 },
    refreshToken: { min: 20, max: 2048 },
    adminId:  { min: 36, max: 36 },
});

/* =========================================================
   SECRETS
========================================================= */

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
            err.code = "ADMIN_JWT_SECRET_WEAK";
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
        "ADMIN_JWT_SECRET",
        process.env.ADMIN_JWT_SECRET,
        process.env.JWT_SECRET
    );

    if (!s) {
        const err = new Error(
            "ADMIN_JWT_SECRET (or JWT_SECRET) is not configured."
        );
        err.code = "ADMIN_JWT_SECRET_MISSING";
        err.status = 500;
        throw err;
    }

    _cachedAccess = s;
    return s;
}

function secretRefresh() {
    if (_cachedRefresh) return _cachedRefresh;

    const s = resolveSecret(
        "ADMIN_JWT_REFRESH_SECRET",
        process.env.ADMIN_JWT_REFRESH_SECRET,
        process.env.ADMIN_JWT_SECRET,
        process.env.JWT_SECRET
    );

    if (!s) {
        const err = new Error(
            "ADMIN_JWT_REFRESH_SECRET (or fallback) is not configured."
        );
        err.code = "ADMIN_JWT_REFRESH_SECRET_MISSING";
        err.status = 500;
        throw err;
    }

    _cachedRefresh = s;
    return s;
}

function _resetSecretsCache() {
    _cachedAccess = null;
    _cachedRefresh = null;
}

/* =========================================================
   VALIDATION HELPERS
========================================================= */

function validationError(code, message) {
    const err = new Error(message);
    err.code = code;
    err.status = 400;
    return err;
}

function requireString(value, field, limits, { allowEmpty = false } = {}) {
    if (typeof value !== "string") {
        throw validationError("ADMIN_INVALID_INPUT", `${field} must be a string.`);
    }

    const trimmed = value.trim();

    if (!allowEmpty && trimmed.length === 0) {
        throw validationError("ADMIN_INVALID_INPUT", `${field} is required.`);
    }

    if (trimmed.length < limits.min) {
        throw validationError(
            "ADMIN_INVALID_INPUT",
            `${field} must be at least ${limits.min} characters.`
        );
    }

    if (trimmed.length > limits.max) {
        throw validationError(
            "ADMIN_INVALID_INPUT",
            `${field} must be at most ${limits.max} characters.`
        );
    }

    return trimmed;
}

function assertEmailShape(email) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw validationError(
            "ADMIN_INVALID_INPUT",
            "email must be a valid address."
        );
    }
}

/* FIX: also reject >72 bytes (bcrypt limit) after character
   check, so a long multibyte password can't slip through. */
function assertPasswordShape(password) {
    if (typeof password !== "string") {
        throw validationError("ADMIN_INVALID_INPUT", "password must be a string.");
    }

    if (password.length === 0) {
        throw validationError("ADMIN_INVALID_INPUT", "password is required.");
    }

    if (password.length > INPUT_LIMITS.password.max) {
        throw validationError(
            "ADMIN_INVALID_INPUT",
            `password must be at most ${INPUT_LIMITS.password.max} characters.`
        );
    }

    if (Buffer.byteLength(password, "utf8") > BCRYPT_MAX_INPUT_BYTES) {
        throw validationError(
            "ADMIN_INVALID_INPUT",
            `password cannot exceed ${BCRYPT_MAX_INPUT_BYTES} bytes.`
        );
    }
}

function assertRefreshTokenShape(token) {
    if (typeof token !== "string") {
        throw validationError(
            "ADMIN_REFRESH_TOKEN_MISSING",
            "Refresh token is required."
        );
    }

    const trimmed = token.trim();

    if (trimmed.length < INPUT_LIMITS.refreshToken.min) {
        throw validationError(
            "ADMIN_REFRESH_TOKEN_INVALID",
            "Refresh token is malformed."
        );
    }

    if (trimmed.length > INPUT_LIMITS.refreshToken.max) {
        throw validationError(
            "ADMIN_REFRESH_TOKEN_INVALID",
            "Refresh token is too long."
        );
    }

    if (trimmed.split(".").length !== 3) {
        throw validationError(
            "ADMIN_REFRESH_TOKEN_INVALID",
            "Refresh token is malformed."
        );
    }

    return trimmed;
}

const UUID_V4_RE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function assertAdminIdShape(id) {
    if (typeof id !== "string") {
        throw validationError("ADMIN_INVALID_INPUT", "adminId must be a string.");
    }

    const trimmed = id.trim();

    if (!UUID_V4_RE.test(trimmed)) {
        throw validationError(
            "ADMIN_INVALID_INPUT",
            "adminId must be a valid UUID v4."
        );
    }

    return trimmed;
}

function assertNumericUserId(admin) {
    const n = Number(admin?.userId);
    if (!Number.isInteger(n) || n <= 0) {
        const err = new Error(
            "Admin record is missing a valid numeric userId."
        );
        err.code = "ADMIN_RECORD_MALFORMED";
        err.status = 500;
        throw err;
    }
    return n;
}

/* =========================================================
   TTL HELPERS
========================================================= */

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

if (ACCESS_TTL_SECONDS === null) {
    throw configError(
        "ADMIN_CONFIG_INVALID_TTL",
        `ADMIN_ACCESS_TTL is not a valid duration: "${ACCESS_TTL}".`
    );
}

if (REFRESH_TTL_SECONDS === null) {
    throw configError(
        "ADMIN_CONFIG_INVALID_TTL",
        `ADMIN_REFRESH_TTL is not a valid duration: "${REFRESH_TTL}".`
    );
}

if (ACCESS_TTL_SECONDS < MIN_ACCESS_TTL_SECONDS) {
    throw configError(
        "ADMIN_CONFIG_INVALID_TTL",
        `ADMIN_ACCESS_TTL is too small (${ACCESS_TTL}). Min is ${MIN_ACCESS_TTL_SECONDS}s.`
    );
}

if (ACCESS_TTL_SECONDS > MAX_ACCESS_TTL_SECONDS) {
    throw configError(
        "ADMIN_CONFIG_INVALID_TTL",
        `ADMIN_ACCESS_TTL is unreasonably large (${ACCESS_TTL}). Max is ${MAX_ACCESS_TTL_SECONDS}s (24h).`
    );
}

if (REFRESH_TTL_SECONDS < MIN_REFRESH_TTL_SECONDS) {
    throw configError(
        "ADMIN_CONFIG_INVALID_TTL",
        `ADMIN_REFRESH_TTL is too small (${REFRESH_TTL}). Min is ${MIN_REFRESH_TTL_SECONDS}s.`
    );
}

if (REFRESH_TTL_SECONDS > MAX_REFRESH_TTL_SECONDS) {
    throw configError(
        "ADMIN_CONFIG_INVALID_TTL",
        `ADMIN_REFRESH_TTL is unreasonably large (${REFRESH_TTL}). Max is ${MAX_REFRESH_TTL_SECONDS}s (400d).`
    );
}

/* =========================================================
   TIMING-SAFE DUMMY HASH
   ---------------------------------------------------------
   FIX: the previous hardcoded string was not a real bcrypt
   hash (63-char body), so `bcrypt.compare()` returned in
   <1ms and revealed whether the account exists via timing.

   Generate a REAL bcrypt hash ONCE at module load. Cost 12
   matches the model's default BCRYPT_ROUNDS.
========================================================= */

const DUMMY_BCRYPT_HASH = bcrypt.hashSync(
    crypto.randomBytes(32).toString("hex"),
    12
);

/* =========================================================
   TOKEN HELPERS
========================================================= */

function signAccessToken(admin) {
    const userId = assertNumericUserId(admin);

    return jwt.sign(
        {
            sub: admin.id,
            kind: KIND_ACCESS,
            role: admin.role,
            email: admin.email,
            userId,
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

function signRefreshToken(admin) {
    return jwt.sign(
        {
            sub: admin.id,
            kind: KIND_REFRESH,
        },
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

function mapVerifyError(error, prefix = "ADMIN_ACCESS_TOKEN") {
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
        err.code = "ADMIN_ACCESS_TOKEN_MISSING";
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
        err.code = mapVerifyError(error, "ADMIN_ACCESS_TOKEN");
        err.status = 401;
        throw err;
    }

    if (!payload || payload.kind !== KIND_ACCESS) {
        const err = new Error("Access token is invalid or expired.");
        err.code = "ADMIN_ACCESS_TOKEN_INVALID";
        err.status = 401;
        throw err;
    }

    return payload;
}

function verifyRefreshToken(token) {
    if (typeof token !== "string" || !token.trim()) {
        const err = new Error("Refresh token is required.");
        err.code = "ADMIN_REFRESH_TOKEN_MISSING";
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
        err.code = mapVerifyError(error, "ADMIN_REFRESH_TOKEN");
        err.status = 401;
        throw err;
    }

    if (!payload || payload.kind !== KIND_REFRESH) {
        const err = new Error("Invalid refresh token.");
        err.code = "ADMIN_REFRESH_TOKEN_INVALID";
        err.status = 401;
        throw err;
    }

    if (
        typeof payload.sub !== "string" ||
        !UUID_V4_RE.test(payload.sub)
    ) {
        const err = new Error("Invalid refresh token.");
        err.code = "ADMIN_REFRESH_TOKEN_INVALID";
        err.status = 401;
        throw err;
    }

    return payload;
}

/* =========================================================
   PUBLIC SHAPE
========================================================= */

function toPublicAdmin(admin) {
    if (!admin) return null;

    if (typeof admin.toPublicJSON === "function") {
        const pub = admin.toPublicJSON();
        if (pub && typeof pub === "object" && pub.id) {
            return {
                id: pub.id,
                userId: pub.userId,
                name: pub.name,
                email: pub.email,
                role: pub.role,
                is_active: pub.is_active,
                is_locked: pub.is_locked,
                last_login_at: pub.last_login_at,
                created_at: pub.created_at,
                updated_at: pub.updated_at,
            };
        }
    }

    if (!admin.id) return null;

    return {
        id: admin.id,
        userId: admin.userId,
        name: admin.name,
        email: admin.email,
        role: admin.role,
        is_active: admin.isActive,
        is_locked:
            !!admin.lockedUntil &&
            new Date(admin.lockedUntil).getTime() > Date.now(),
        last_login_at: admin.lastLoginAt,
        created_at: admin.createdAt,
        updated_at: admin.updatedAt,
    };
}

/* =========================================================
   CREDENTIAL VERIFICATION + LOCKOUT
   ---------------------------------------------------------
   FIX: atomic SQL increment for failedLoginAttempts so two
   concurrent failed logins can't undercount and slip past
   the lockout threshold.
========================================================= */

async function verifyCredentials(email, password) {
    const admin = await Admin.scope("withPassword").findOne({
        where: { email },
    });

    if (!admin) {
        /* Timing-safe: ALWAYS do a real bcrypt compare. */
        try {
            await Admin.verifyPasswordHash(password, DUMMY_BCRYPT_HASH);
        } catch (_) {
            /* ignore */
        }
        return { ok: false, code: "ADMIN_INVALID_CREDENTIALS" };
    }

    if (!admin.isActive) {
        return { ok: false, code: "ADMIN_DISABLED" };
    }

    const now = Date.now();

    if (
        admin.lockedUntil &&
        new Date(admin.lockedUntil).getTime() > now
    ) {
        return {
            ok: false,
            code: "ADMIN_LOCKED",
            locked_until: admin.lockedUntil,
        };
    }

    const valid = await admin.verifyPassword(password);

    if (!valid) {
        const MAX_FAILED = Admin.MAX_FAILED_ATTEMPTS || 8;
        const LOCK_MS = Admin.LOCK_DURATION_MS || 15 * 60 * 1000;

        /* Atomic increment — no read-modify-write race. */
        const { Sequelize } = require("sequelize");

        await Admin.update(
            {
                failedLoginAttempts: Sequelize.literal(
                    "LEAST(failed_login_attempts + 1, " +
                    Number(MAX_FAILED) + ")"
                ),
            },
            {
                where: { id: admin.id },
                silent: true,
            }
        );

        /* Re-read to see if we just crossed the threshold. */
        const fresh = await Admin.findByPk(admin.id);
        const count = Number(fresh?.failedLoginAttempts) || 0;

        if (count >= MAX_FAILED) {
            const lockUntil = new Date(Date.now() + LOCK_MS);
            await Admin.update(
                { lockedUntil: lockUntil },
                { where: { id: admin.id }, silent: true }
            );
            admin.failedLoginAttempts = count;
            admin.lockedUntil = lockUntil;
            return {
                ok: false,
                code: "ADMIN_LOCKED",
                locked_until: lockUntil,
            };
        }

        admin.failedLoginAttempts = count;
        return { ok: false, code: "ADMIN_INVALID_CREDENTIALS" };
    }

    const lastLoginAt = new Date();
    await Admin.update(
        { failedLoginAttempts: 0, lockedUntil: null, lastLoginAt },
        { where: { id: admin.id }, silent: true }
    );

    admin.failedLoginAttempts = 0;
    admin.lockedUntil = null;
    admin.lastLoginAt = lastLoginAt;

    return { ok: true, admin };
}

/* =========================================================
   SERVICE
========================================================= */

const adminAuthService = {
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
                case "ADMIN_LOCKED":
                    message = "Account is temporarily locked. Try again later.";
                    status = 423;
                    break;
                case "ADMIN_DISABLED":
                    message = "Admin account is disabled.";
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

        const admin = result.admin;
        const publicAdmin = toPublicAdmin(admin);

        if (!publicAdmin || !publicAdmin.id) {
            const err = new Error("Admin record is malformed.");
            err.code = "ADMIN_RECORD_MALFORMED";
            err.status = 500;
            throw err;
        }

        /* FIX: `expires_in` is numeric (OAuth 6749 convention). */
        return {
            admin: publicAdmin,
            access_token: signAccessToken(admin),
            refresh_token: signRefreshToken(admin),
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

        const admin = await Admin.findByPk(payload.sub);

        if (!admin) {
            const err = new Error("Admin account is not available.");
            err.code = "ADMIN_DISABLED";
            err.status = 403;
            throw err;
        }

        if (!admin.isActive) {
            const err = new Error("Admin account is disabled.");
            err.code = "ADMIN_DISABLED";
            err.status = 403;
            throw err;
        }

        if (
            admin.lockedUntil &&
            new Date(admin.lockedUntil).getTime() > Date.now()
        ) {
            const err = new Error(
                "Account is temporarily locked. Try again later."
            );
            err.code = "ADMIN_LOCKED";
            err.status = 423;
            err.locked_until = new Date(admin.lockedUntil).toISOString();
            throw err;
        }

        const publicAdmin = toPublicAdmin(admin);

        if (!publicAdmin || !publicAdmin.id) {
            const err = new Error("Admin record is malformed.");
            err.code = "ADMIN_RECORD_MALFORMED";
            err.status = 500;
            throw err;
        }

        const response = {
            admin: publicAdmin,
            access_token: signAccessToken(admin),
            token_type: "Bearer",
            expires_in: ACCESS_TTL_SECONDS,
            expires_in_human: ACCESS_TTL,
        };

        if (REFRESH_ROTATION) {
            response.refresh_token = signRefreshToken(admin);
            response.refresh_expires_in = REFRESH_TTL_SECONDS;
            response.refresh_expires_in_human = REFRESH_TTL;
        }

        return response;
    },

    async me(adminId) {
        const cleanId = assertAdminIdShape(adminId);
        const admin = await Admin.findByPk(cleanId);

        if (!admin) {
            const err = new Error("Admin not found.");
            err.code = "ADMIN_NOT_FOUND";
            err.status = 404;
            throw err;
        }

        if (!admin.isActive) {
            const err = new Error("Admin account is disabled.");
            err.code = "ADMIN_DISABLED";
            err.status = 403;
            throw err;
        }

        const publicAdmin = toPublicAdmin(admin);

        if (!publicAdmin || !publicAdmin.id) {
            const err = new Error("Admin record is malformed.");
            err.code = "ADMIN_RECORD_MALFORMED";
            err.status = 500;
            throw err;
        }

        return publicAdmin;
    },

    async logout(_payload = {}) {
        return { ok: true };
    },

    verifyAccessToken,
    verifyRefreshToken,
    _resetSecretsCache,
};

/* =========================================================
   EXPORT
========================================================= */

module.exports = adminAuthService;
module.exports.INPUT_LIMITS = INPUT_LIMITS;
module.exports.ACCESS_TTL = ACCESS_TTL;
module.exports.REFRESH_TTL = REFRESH_TTL;
module.exports.ACCESS_TTL_SECONDS = ACCESS_TTL_SECONDS;
module.exports.REFRESH_TTL_SECONDS = REFRESH_TTL_SECONDS;
module.exports.ISSUER = ISSUER;
module.exports.AUDIENCE = AUDIENCE;
module.exports.ALGORITHM = ALGORITHM;
module.exports.REFRESH_ROTATION = REFRESH_ROTATION;
module.exports.KIND_ACCESS = KIND_ACCESS;
module.exports.KIND_REFRESH = KIND_REFRESH;
module.exports.verifyAccessToken = verifyAccessToken;
module.exports.verifyRefreshToken = verifyRefreshToken;