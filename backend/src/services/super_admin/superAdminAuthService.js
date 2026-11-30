"use strict";

/* =========================================================
   SJR CROWNIA
   SUPER ADMIN AUTH SERVICE

   FILE:
   src/services/super_admin/superAdminAuthService.js

   FIXES IN THIS REVISION (v9)
   ---------------------------------------------------------
   • 🔴 FIX (recovery-login timing oracle): `recoveryLogin()`
     previously returned `SUPER_ADMIN_DISABLED` and
     `SUPER_ADMIN_IP_NOT_ALLOWED` *before* running the
     bcrypt `verifyRecoveryKey()`, so an attacker could time
     responses (~1ms vs ~250ms) to enumerate account state
     without knowing the recovery key. `verifyRecoveryKey()`
     now runs first, then state checks are evaluated — the
     bcrypt cost is paid on every branch, so timing no
     longer leaks. Error-code ordering is preserved (a
     valid key on a disabled account still returns
     `SUPER_ADMIN_DISABLED`).

   • 🔴 FIX (enroll idempotency): `enrollMfa()` is now
     idempotent for an existing pending secret. Previously
     the CAS `where: { mfaSecretCiphertext: null }` meant a
     second call for a user who had already enrolled but not
     confirmed always threw `SUPER_ADMIN_MFA_ENROLL_CONFLICT`
     — a user who closed the QR tab before confirming was
     permanently stuck. Now an existing decryptable secret is
     returned as-is (same `secret` + `otpauth_url`), a race
     against a concurrent enroll re-reads the winning row
     and returns that secret, and only a truly unrecoverable
     state throws.

   • 🔴 FIX (changePassword lockout): a wrong
     `currentPassword` now counts toward the same
     `failedLoginAttempts` / `lockedUntil` budget as a
     failed login. An attacker holding a stolen access
     token can no longer slow-brute-force the password
     against the changePassword endpoint indefinitely.

   • 🔴 FIX (changePassword shape): `newPassword` now goes
     through `assertPasswordShape()` as well as
     `assertPasswordPolicy()`, so byte-size and length limits
     are enforced even when the model does not export a
     policy helper. `currentPassword` gets the same length
     check as any other password (the byte-size check
     already covers the common case, but length is what the
     error message describes).

   • 🔴 FIX (confirm resets lockout): a successful
     `confirmMfaEnrollment()` now clears
     `failedLoginAttempts` and `lockedUntil`, matching the
     reset `verifyCredentials()` performs on a successful
     login MFA. Without this, a user with 4 bad confirm
     attempts + 1 good confirm carried 4/5 into their next
     login and locked on the first typo.

   • 🟢 FIX (signAccessToken / signMfaPendingToken
     validation): both now call `assertSuperAdminIdShape()`
     on `superAdmin.id` before using it as `sub`. A
     malformed model row surfaces as
     `SUPER_ADMIN_RECORD_MALFORMED` at signing time instead
     of an opaque `SUPER_ADMIN_ACCESS_TOKEN_INVALID` at
     verify time.

   • 🟢 FIX (recovery mark resilience): `markRecoveryKeyUsed()`
     is now wrapped so a transient DB failure cannot strip a
     user of freshly-signed tokens. The key remaining
     unmarked is a fail-open the operator can rotate away;
     returning 500 without tokens is a hard fail.

   • 🟢 FIX (dialect clamp): the
     `incrementFailedLoginAttempts()` clamp falls back to a
     SQL-standard `CASE WHEN` expression for dialects other
     than `sqlite`/`postgres`/`mysql`/`mariadb`. `mssql` (and
     any future dialect) does not implement `LEAST` or `MIN`.

   FIXES IN THIS REVISION (v8)
   ---------------------------------------------------------
   • 🔴 CRITICAL: removed temporary `console.log` that
     logged the plaintext TOTP secret + user code on every
     enrollment confirmation.
   • 🔴 FIX (race): `incrementFailedLoginAttempts()` now
     uses `SuperAdmin.increment()` (atomic on every dialect).
   • 🔴 FIX (timing oracle): `verifyCredentials()` runs a
     bcrypt comparison on every early-return path.
   • 🔴 FIX (recovery-key consumption): tokens signed
     before `markRecoveryKeyUsed()`.
   • 🔴 FIX (counter reset): failed counters reset on
     successful password verification, before MFA early
     returns.
   • 🔴 FIX (dialect bug): clamp reads
     `SuperAdmin.sequelize.getDialect()`.
   • 🔴 FIX (lazy dummy hash): `DUMMY_BCRYPT_HASH` computed
     on first use.
   • 🔴 FIX (recovery login resets lockout): successful
     `recoveryLogin()` resets failed counters.
   • 🔴 FIX (refresh IP allowlist): `refresh({ ip })` enforces
     `superAdmin.isIpAllowed(ip)`.
   • 🔴 FIX (enroll overwrites secret): decrypt failure is
     fatal.
   • 🔴 FIX (enroll race): compare-and-swap write.
   • 🔴 FIX (enroll lockout): bad confirm codes count toward
     lockout.
   • 🔴 FIX (pending token IP binding).
   • 🔴 FIX (access-token sub shape): validates UUID v4.
   • 🆕 ADDED: `changePassword(...)`.
   • ✅ NOTE: documented JWT payload shape.
   • ✅ NOTE: `logout()` statelessness.
========================================================= */

const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const bcrypt = require("bcrypt");

const SuperAdmin = require("../../models/admin/superAdminModel");

const ACCESS_TTL = process.env.SUPER_ADMIN_ACCESS_TTL || "15m";
const REFRESH_TTL = process.env.SUPER_ADMIN_REFRESH_TTL || "3d";
const ISSUER = "sjr-crownia-super-admin";
const AUDIENCE = "sjr-crownia-super-admin-api";
const ALGORITHM = "HS256";

const REFRESH_ROTATION =
    String(
        process.env.SUPER_ADMIN_REFRESH_ROTATION || "true"
    ).toLowerCase() !== "false";

const KIND_ACCESS = "super_admin";
const KIND_REFRESH = "super_admin_refresh";
const KIND_MFA_PENDING = "super_admin_mfa_pending";

const MIN_ACCESS_TTL_SECONDS = 60;
const MAX_ACCESS_TTL_SECONDS = 24 * 60 * 60;
const MIN_REFRESH_TTL_SECONDS = 5 * 60;
const MAX_REFRESH_TTL_SECONDS = 400 * 24 * 60 * 60;

const MFA_PENDING_TTL = process.env.SUPER_ADMIN_MFA_PENDING_TTL || "10m";

const BCRYPT_MAX_INPUT_BYTES = 72;

const INPUT_LIMITS = Object.freeze({
    email:        { min: 5, max: 180 },
    password:     { min: 1, max: 128 },
    totpCode:     { min: 6, max: 8 },
    recoveryKey:  { min: 16, max: 128 },
    refreshToken: { min: 20, max: 2048 },
    superAdminId: { min: 36, max: 36 },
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
        if (trimmed.length < 32) {
            const err = new Error(
                `${name} is too short for a super-admin secret (must be at least 32 characters).`
            );
            err.code = "SUPER_ADMIN_JWT_SECRET_WEAK";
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
        "SUPER_ADMIN_JWT_SECRET",
        process.env.SUPER_ADMIN_JWT_SECRET,
        process.env.JWT_SECRET
    );
    if (!s) {
        const err = new Error(
            "SUPER_ADMIN_JWT_SECRET (or JWT_SECRET) is not configured."
        );
        err.code = "SUPER_ADMIN_JWT_SECRET_MISSING";
        err.status = 500;
        throw err;
    }
    _cachedAccess = s;
    return s;
}

function secretRefresh() {
    if (_cachedRefresh) return _cachedRefresh;
    const s = resolveSecret(
        "SUPER_ADMIN_JWT_REFRESH_SECRET",
        process.env.SUPER_ADMIN_JWT_REFRESH_SECRET,
        process.env.SUPER_ADMIN_JWT_SECRET,
        process.env.JWT_SECRET
    );
    if (!s) {
        const err = new Error(
            "SUPER_ADMIN_JWT_REFRESH_SECRET (or fallback) is not configured."
        );
        err.code = "SUPER_ADMIN_JWT_REFRESH_SECRET_MISSING";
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
        throw validationError("SUPER_ADMIN_INVALID_INPUT", `${field} must be a string.`);
    }
    const trimmed = value.trim();
    if (!allowEmpty && trimmed.length === 0) {
        throw validationError(
            "SUPER_ADMIN_INVALID_INPUT",
            `${field} is required.`
        );
    }
    if (trimmed.length < limits.min) {
        throw validationError(
            "SUPER_ADMIN_INVALID_INPUT",
            `${field} must be at least ${limits.min} characters.`
        );
    }
    if (trimmed.length > limits.max) {
        throw validationError(
            "SUPER_ADMIN_INVALID_INPUT",
            `${field} must be at most ${limits.max} characters.`
        );
    }
    return trimmed;
}

function assertEmailShape(email) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw validationError(
            "SUPER_ADMIN_INVALID_INPUT",
            "email must be a valid address."
        );
    }
}

function assertPasswordShape(password, field = "password") {
    if (typeof password !== "string") {
        throw validationError(
            "SUPER_ADMIN_INVALID_INPUT",
            `${field} must be a string.`
        );
    }
    if (password.length === 0) {
        throw validationError(
            "SUPER_ADMIN_INVALID_INPUT",
            `${field} is required.`
        );
    }
    if (password.length > INPUT_LIMITS.password.max) {
        throw validationError(
            "SUPER_ADMIN_INVALID_INPUT",
            `${field} must be at most ${INPUT_LIMITS.password.max} characters.`
        );
    }
    if (Buffer.byteLength(password, "utf8") > BCRYPT_MAX_INPUT_BYTES) {
        throw validationError(
            "SUPER_ADMIN_INVALID_INPUT",
            `${field} cannot exceed ${BCRYPT_MAX_INPUT_BYTES} bytes.`
        );
    }
}

/* Returns the cleaned code or null. Never throws. */
function normalizeTotpCode(code) {
    if (code === undefined || code === null || code === "") return null;
    const clean = String(code).trim();
    if (
        clean.length < INPUT_LIMITS.totpCode.min ||
        clean.length > INPUT_LIMITS.totpCode.max ||
        !/^\d{6,8}$/.test(clean)
    ) {
        return null;
    }
    return clean;
}

function assertRecoveryKeyShape(key) {
    if (typeof key !== "string") {
        throw validationError(
            "SUPER_ADMIN_RECOVERY_KEY_MISSING",
            "Recovery key is required."
        );
    }
    const trimmed = key.trim();
    if (trimmed.length < INPUT_LIMITS.recoveryKey.min) {
        throw validationError(
            "SUPER_ADMIN_RECOVERY_KEY_INVALID",
            "Recovery key is malformed."
        );
    }
    if (trimmed.length > INPUT_LIMITS.recoveryKey.max) {
        throw validationError(
            "SUPER_ADMIN_RECOVERY_KEY_INVALID",
            "Recovery key is malformed."
        );
    }
    return trimmed;
}

function assertRefreshTokenShape(token) {
    if (typeof token !== "string") {
        throw validationError(
            "SUPER_ADMIN_REFRESH_TOKEN_MISSING",
            "Refresh token is required."
        );
    }
    const trimmed = token.trim();
    if (trimmed.length < INPUT_LIMITS.refreshToken.min) {
        throw validationError(
            "SUPER_ADMIN_REFRESH_TOKEN_INVALID",
            "Refresh token is malformed."
        );
    }
    if (trimmed.length > INPUT_LIMITS.refreshToken.max) {
        throw validationError(
            "SUPER_ADMIN_REFRESH_TOKEN_INVALID",
            "Refresh token is too long."
        );
    }
    if (trimmed.split(".").length !== 3) {
        throw validationError(
            "SUPER_ADMIN_REFRESH_TOKEN_INVALID",
            "Refresh token is malformed."
        );
    }
    return trimmed;
}

const UUID_V4_RE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function assertSuperAdminIdShape(id) {
    if (typeof id !== "string") {
        throw validationError(
            "SUPER_ADMIN_INVALID_INPUT",
            "superAdminId must be a string."
        );
    }
    const trimmed = id.trim();
    if (!UUID_V4_RE.test(trimmed)) {
        throw validationError(
            "SUPER_ADMIN_INVALID_INPUT",
            "superAdminId must be a valid UUID v4."
        );
    }
    return trimmed;
}

function assertNumericUserId(superAdmin) {
    const n = Number(superAdmin?.userId);
    if (!Number.isInteger(n) || n <= 0) {
        const err = new Error(
            "Super-admin record is missing a valid numeric userId."
        );
        err.code = "SUPER_ADMIN_RECORD_MALFORMED";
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
const MFA_PENDING_TTL_SECONDS = ttlToSeconds(MFA_PENDING_TTL);

function configError(code, message) {
    const err = new Error(message);
    err.code = code;
    err.status = 500;
    return err;
}

if (ACCESS_TTL_SECONDS === null || ACCESS_TTL_SECONDS < MIN_ACCESS_TTL_SECONDS) {
    throw configError(
        "SUPER_ADMIN_CONFIG_INVALID_TTL",
        `SUPER_ADMIN_ACCESS_TTL is invalid (${ACCESS_TTL}).`
    );
}
if (ACCESS_TTL_SECONDS > MAX_ACCESS_TTL_SECONDS) {
    throw configError(
        "SUPER_ADMIN_CONFIG_INVALID_TTL",
        `SUPER_ADMIN_ACCESS_TTL is unreasonably large (${ACCESS_TTL}).`
    );
}
if (REFRESH_TTL_SECONDS === null || REFRESH_TTL_SECONDS < MIN_REFRESH_TTL_SECONDS) {
    throw configError(
        "SUPER_ADMIN_CONFIG_INVALID_TTL",
        `SUPER_ADMIN_REFRESH_TTL is invalid (${REFRESH_TTL}).`
    );
}
if (REFRESH_TTL_SECONDS > MAX_REFRESH_TTL_SECONDS) {
    throw configError(
        "SUPER_ADMIN_CONFIG_INVALID_TTL",
        `SUPER_ADMIN_REFRESH_TTL is unreasonably large (${REFRESH_TTL}).`
    );
}
if (MFA_PENDING_TTL_SECONDS === null || MFA_PENDING_TTL_SECONDS < 60 || MFA_PENDING_TTL_SECONDS > 30 * 60) {
    throw configError(
        "SUPER_ADMIN_CONFIG_INVALID_TTL",
        `SUPER_ADMIN_MFA_PENDING_TTL is invalid (${MFA_PENDING_TTL}). Must be between 1m and 30m.`
    );
}

/* ---------------------------------------------------------
   TIMING-SAFE DUMMY HASH — LAZY
--------------------------------------------------------- */

let _dummyHash = null;

function getDummyHash() {
    if (_dummyHash) return _dummyHash;
    const rounds = Number(SuperAdmin.BCRYPT_ROUNDS) || 12;
    _dummyHash = bcrypt.hashSync(
        crypto.randomBytes(32).toString("hex"),
        rounds
    );
    return _dummyHash;
}

function _resetDummyHash() {
    _dummyHash = null;
}

/* ---------------------------------------------------------
   MFA VERIFICATION HOOK
--------------------------------------------------------- */

function makeMfaNotConfiguredError() {
    const err = new Error(
        "MFA verification is not configured. Set superAdminAuthService.setTotpVerifier({ verifyTotp, decryptMfaSecret, encryptMfaSecret, generateOtpAuthUrl })."
    );
    err.code = "SUPER_ADMIN_MFA_NOT_CONFIGURED";
    err.status = 500;
    return err;
}

let _verifyTotp = null;
let _decryptMfaSecret = null;
let _encryptMfaSecret = null;
let _generateOtpAuthUrl = null;

function isMfaVerifierConfigured() {
    return (
        typeof _verifyTotp === "function" &&
        typeof _decryptMfaSecret === "function" &&
        typeof _encryptMfaSecret === "function" &&
        typeof _generateOtpAuthUrl === "function"
    );
}

function setTotpVerifier({ verifyTotp, decryptMfaSecret, encryptMfaSecret, generateOtpAuthUrl } = {}) {
    if (typeof verifyTotp !== "function") {
        throw new TypeError(
            "setTotpVerifier({ verifyTotp }): verifyTotp must be a function."
        );
    }
    if (typeof decryptMfaSecret !== "function") {
        throw new TypeError(
            "setTotpVerifier({ decryptMfaSecret }): decryptMfaSecret must be a function."
        );
    }
    if (typeof encryptMfaSecret !== "function") {
        throw new TypeError(
            "setTotpVerifier({ encryptMfaSecret }): encryptMfaSecret must be a function."
        );
    }
    if (typeof generateOtpAuthUrl !== "function") {
        throw new TypeError(
            "setTotpVerifier({ generateOtpAuthUrl }): generateOtpAuthUrl must be a function."
        );
    }
    _verifyTotp = verifyTotp;
    _decryptMfaSecret = decryptMfaSecret;
    _encryptMfaSecret = encryptMfaSecret;
    _generateOtpAuthUrl = generateOtpAuthUrl;
}

function _resetTotpVerifier() {
    _verifyTotp = null;
    _decryptMfaSecret = null;
    _encryptMfaSecret = null;
    _generateOtpAuthUrl = null;
}

/* ---------------------------------------------------------
   TOKENS

   Access-token payload shape (MUST match what
   `authenticateSuperAdminJWT` maps to `req.superAdmin`):

       {
         sub:    "<uuid-v4>",
         kind:   "super_admin",
         role:   "super_admin",
         email:  "<email>",
         userId: <integer>,
         canManageSuperAdmins: boolean,
         iss, aud, exp, iat, jti
       }

   `authenticateSuperAdminJWT` is expected to expose:
       req.superAdmin = {
         id:      <sub>,
         uuid:    <sub>,
         userId, email, role, canManageSuperAdmins,
         // isActive / mfaEnabled / ipAllowlist MUST come from
         // req.superAdminRecord (fresh DB read), not the JWT
       }
       req.superAdminRecord = <SuperAdmin instance>
--------------------------------------------------------- */

/* 🟢 FIX (round 9): validate `id` is UUID v4 before signing,
   so a malformed model row surfaces at signing time. */
function assertSignableSuperAdminId(superAdmin) {
    const id = superAdmin?.id;
    if (typeof id !== "string" || !UUID_V4_RE.test(id)) {
        const err = new Error(
            "Super-admin record has a non-UUID-v4 id; refusing to sign tokens."
        );
        err.code = "SUPER_ADMIN_RECORD_MALFORMED";
        err.status = 500;
        throw err;
    }
    return id;
}

function signAccessToken(superAdmin) {
    const id = assertSignableSuperAdminId(superAdmin);
    const userId = assertNumericUserId(superAdmin);
    return jwt.sign(
        {
            sub: id,
            kind: KIND_ACCESS,
            role: superAdmin.role,
            email: superAdmin.email,
            userId,
            canManageSuperAdmins: !!superAdmin.canManageSuperAdmins,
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

function signRefreshToken(superAdmin) {
    const id = assertSignableSuperAdminId(superAdmin);
    return jwt.sign(
        { sub: id, kind: KIND_REFRESH },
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

function signMfaPendingToken(superAdmin, ip = null) {
    const id = assertSignableSuperAdminId(superAdmin);
    const userId = assertNumericUserId(superAdmin);
    const payload = {
        sub: id,
        kind: KIND_MFA_PENDING,
        role: superAdmin.role,
        email: superAdmin.email,
        userId,
    };
    if (typeof ip === "string" && ip.trim()) {
        payload.ip = ip.trim();
    }
    return jwt.sign(
        payload,
        secretAccess(),
        {
            algorithm: ALGORITHM,
            expiresIn: MFA_PENDING_TTL,
            issuer: ISSUER,
            audience: AUDIENCE,
            jwtid: crypto.randomUUID(),
        }
    );
}

function verifyMfaPendingToken(token) {
    if (typeof token !== "string" || !token.trim()) {
        const err = new Error("MFA-pending token is required.");
        err.code = "SUPER_ADMIN_MFA_PENDING_TOKEN_MISSING";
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
        const err = new Error("MFA-pending token is invalid or expired.");
        err.code = mapVerifyError(error, "SUPER_ADMIN_MFA_PENDING_TOKEN");
        err.status = 401;
        throw err;
    }
    if (!payload || payload.kind !== KIND_MFA_PENDING) {
        const err = new Error("MFA-pending token is invalid.");
        err.code = "SUPER_ADMIN_MFA_PENDING_TOKEN_INVALID";
        err.status = 401;
        throw err;
    }
    if (typeof payload.sub !== "string" || !UUID_V4_RE.test(payload.sub)) {
        const err = new Error("MFA-pending token is invalid.");
        err.code = "SUPER_ADMIN_MFA_PENDING_TOKEN_INVALID";
        err.status = 401;
        throw err;
    }
    return payload;
}

function mapVerifyError(error, prefix = "SUPER_ADMIN_ACCESS_TOKEN") {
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
        err.code = "SUPER_ADMIN_ACCESS_TOKEN_MISSING";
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
        err.code = mapVerifyError(error, "SUPER_ADMIN_ACCESS_TOKEN");
        err.status = 401;
        throw err;
    }
    if (!payload || payload.kind !== KIND_ACCESS) {
        const err = new Error("Access token is invalid or expired.");
        err.code = "SUPER_ADMIN_ACCESS_TOKEN_INVALID";
        err.status = 401;
        throw err;
    }
    if (typeof payload.sub !== "string" || !UUID_V4_RE.test(payload.sub)) {
        const err = new Error("Access token is invalid or expired.");
        err.code = "SUPER_ADMIN_ACCESS_TOKEN_INVALID";
        err.status = 401;
        throw err;
    }
    return payload;
}

function verifyRefreshToken(token) {
    if (typeof token !== "string" || !token.trim()) {
        const err = new Error("Refresh token is required.");
        err.code = "SUPER_ADMIN_REFRESH_TOKEN_MISSING";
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
        err.code = mapVerifyError(error, "SUPER_ADMIN_REFRESH_TOKEN");
        err.status = 401;
        throw err;
    }
    if (!payload || payload.kind !== KIND_REFRESH) {
        const err = new Error("Invalid refresh token.");
        err.code = "SUPER_ADMIN_REFRESH_TOKEN_INVALID";
        err.status = 401;
        throw err;
    }
    if (typeof payload.sub !== "string" || !UUID_V4_RE.test(payload.sub)) {
        const err = new Error("Invalid refresh token.");
        err.code = "SUPER_ADMIN_REFRESH_TOKEN_INVALID";
        err.status = 401;
        throw err;
    }
    return payload;
}

/* ---------------------------------------------------------
   PUBLIC SHAPE
--------------------------------------------------------- */

function toPublicSuperAdmin(superAdmin) {
    if (!superAdmin) return null;

    if (typeof superAdmin.toPublicJSON === "function") {
        const pub = superAdmin.toPublicJSON();
        if (pub && typeof pub === "object" && pub.id) {
            return {
                id: pub.id,
                userId: pub.userId,
                name: pub.name,
                email: pub.email,
                role: pub.role,
                is_active: pub.is_active,
                is_locked: pub.is_locked,
                failed_login_attempts: pub.failed_login_attempts,
                locked_until: pub.locked_until,
                mfa_enabled: pub.mfa_enabled,
                ip_allowlist: pub.ip_allowlist,
                can_manage_super_admins: pub.can_manage_super_admins,
                privilege_escalation_count: pub.privilege_escalation_count,
                last_privilege_escalation_at: pub.last_privilege_escalation_at,
                recovery_key_used_at: pub.recovery_key_used_at,
                last_login_at: pub.last_login_at,
                created_at: pub.created_at,
                updated_at: pub.updated_at,
            };
        }
    }

    if (!superAdmin.id) return null;

    return {
        id: superAdmin.id,
        userId: superAdmin.userId,
        name: superAdmin.name,
        email: superAdmin.email,
        role: superAdmin.role,
        is_active: superAdmin.isActive,
        is_locked:
            !!superAdmin.lockedUntil &&
            new Date(superAdmin.lockedUntil).getTime() > Date.now(),
        failed_login_attempts: superAdmin.failedLoginAttempts,
        locked_until: superAdmin.lockedUntil ?? null,
        mfa_enabled: superAdmin.mfaEnabled,
        ip_allowlist: Array.isArray(superAdmin.ipAllowlist)
            ? [...superAdmin.ipAllowlist]
            : null,
        can_manage_super_admins: superAdmin.canManageSuperAdmins,
        privilege_escalation_count: superAdmin.privilegeEscalationCount,
        last_privilege_escalation_at: superAdmin.lastPrivilegeEscalationAt,
        recovery_key_used_at: superAdmin.recoveryKeyUsedAt,
        last_login_at: superAdmin.lastLoginAt,
        created_at: superAdmin.createdAt,
        updated_at: superAdmin.updatedAt,
    };
}

/* ---------------------------------------------------------
   LOCKOUT — atomic increment
--------------------------------------------------------- */

function currentDialect() {
    try {
        if (SuperAdmin.sequelize && typeof SuperAdmin.sequelize.getDialect === "function") {
            return SuperAdmin.sequelize.getDialect();
        }
    } catch { /* fall through */ }
    return "unknown";
}

/* 🟢 FIX (round 9): pick a dialect-appropriate clamp
   expression. `LEAST` is Postgres/MySQL/MariaDB; `MIN` is
   the SQLite scalar; any other dialect (mssql, unknown)
   uses a SQL-standard `CASE WHEN`. */
function clampExpression(dialect, limit) {
    if (dialect === "sqlite") {
        return `MIN(failed_login_attempts, ${limit})`;
    }
    if (dialect === "postgres" || dialect === "mysql" || dialect === "mariadb") {
        return `LEAST(failed_login_attempts, ${limit})`;
    }
    return `(CASE WHEN failed_login_attempts > ${limit} THEN ${limit} ELSE failed_login_attempts END)`;
}

async function incrementFailedLoginAttempts(superAdminId, maxFailed) {
    const limit = Number(maxFailed) > 0 ? Number(maxFailed) : 5;

    try {
        await SuperAdmin.increment(
            { failedLoginAttempts: 1 },
            {
                where: { id: superAdminId },
                silent: true,
            }
        );
    } catch (incrementErr) {
        if (incrementErr?.name === "SequelizeEmptyResultError") {
            return 0;
        }
        throw incrementErr;
    }

    const dialect = currentDialect();

    await SuperAdmin.update(
        {
            failedLoginAttempts: SuperAdmin.sequelize.literal(
                clampExpression(dialect, limit)
            ),
        },
        { where: { id: superAdminId }, silent: true }
    );

    const fresh = await SuperAdmin.findByPk(superAdminId, {
        attributes: ["id", "failedLoginAttempts"],
    });
    return Number(fresh?.failedLoginAttempts) || 0;
}

/* ---------------------------------------------------------
   BASE32 (for enrollment secret)
--------------------------------------------------------- */

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function randomBase32Secret(bytes = 20) {
    const raw = crypto.randomBytes(bytes);
    let bits = 0;
    let value = 0;
    let out = "";
    for (let i = 0; i < raw.length; i++) {
        value = (value << 8) | raw[i];
        bits += 8;
        while (bits >= 5) {
            bits -= 5;
            out += BASE32_ALPHABET[(value >>> bits) & 31];
        }
    }
    if (bits > 0) {
        out += BASE32_ALPHABET[(value << (5 - bits)) & 31];
    }
    return out;
}

/* ---------------------------------------------------------
   SAFE STEP LOGGER
--------------------------------------------------------- */

function logStep(step, fields) {
    if (String(process.env.SUPER_ADMIN_AUTH_LOG_LEVEL || "info").toLowerCase() === "off") return;
    // eslint-disable-next-line no-console
    console.log("[super-admin-auth-service]", {
        ts: new Date().toISOString(),
        step,
        ...fields,
    });
}

/* ---------------------------------------------------------
   LOCKOUT HELPER
--------------------------------------------------------- */

async function registerBadMfaAttempt(superAdmin, logContext = "mfa_invalid_attempt") {
    const MAX_FAILED = SuperAdmin.MAX_FAILED_ATTEMPTS || 5;
    const LOCK_MS = SuperAdmin.LOCK_DURATION_MS || 30 * 60 * 1000;

    const count = await incrementFailedLoginAttempts(superAdmin.id, MAX_FAILED);
    superAdmin.failedLoginAttempts = count;

    logStep(logContext, {
        super_admin_id: superAdmin.id,
        failed_attempts: count,
        max_failed: MAX_FAILED,
    });

    if (count >= MAX_FAILED) {
        const lockUntil = new Date(Date.now() + LOCK_MS);
        await SuperAdmin.update(
            { lockedUntil: lockUntil },
            { where: { id: superAdmin.id }, silent: true }
        );
        superAdmin.lockedUntil = lockUntil;
        return { ok: false, code: "SUPER_ADMIN_LOCKED", locked_until: lockUntil };
    }
    return { ok: false, code: "SUPER_ADMIN_MFA_INVALID" };
}

/* ---------------------------------------------------------
   CREDENTIAL VERIFICATION + LOCKOUT + MFA + IP ALLOWLIST
--------------------------------------------------------- */

async function verifyCredentials(email, password, totpCode, ip) {
    logStep("verify_credentials_start", {
        email_len: typeof email === "string" ? email.length : 0,
        ip,
        totp_type: typeof totpCode,
        totp_len: typeof totpCode === "string" ? totpCode.trim().length : 0,
    });
    const superAdmin = await SuperAdmin.scope(
        "withPassword",
        "withMfaSecret"
    ).findOne({ where: { email } });

    if (!superAdmin) {
        try {
            await SuperAdmin.verifyPasswordHash(password, getDummyHash());
        } catch (_) {}
        return { ok: false, code: "SUPER_ADMIN_INVALID_CREDENTIALS" };
    }

    const valid = await superAdmin.verifyPassword(password);

    logStep("password_checked", {
        super_admin_id: superAdmin.id,
        password_valid: valid === true,
        is_active: Boolean(superAdmin.isActive),
        mfa_enabled: superAdmin.mfaEnabled === true,
        requires_mfa_setup: Boolean(superAdmin.requiresMfaSetup && superAdmin.requiresMfaSetup()),
        failed_attempts: Number(superAdmin.failedLoginAttempts) || 0,
        locked: Boolean(
            superAdmin.lockedUntil &&
            new Date(superAdmin.lockedUntil).getTime() > Date.now()
        ),
    });

    if (!superAdmin.isActive) {
        return { ok: false, code: "SUPER_ADMIN_DISABLED" };
    }

    if (!superAdmin.isIpAllowed(ip)) {
        return { ok: false, code: "SUPER_ADMIN_IP_NOT_ALLOWED" };
    }

    const now = Date.now();
    if (
        superAdmin.lockedUntil &&
        new Date(superAdmin.lockedUntil).getTime() > now
    ) {
        return {
            ok: false,
            code: "SUPER_ADMIN_LOCKED",
            locked_until: superAdmin.lockedUntil,
        };
    }

    if (!valid) {
        const MAX_FAILED = SuperAdmin.MAX_FAILED_ATTEMPTS || 5;
        const LOCK_MS = SuperAdmin.LOCK_DURATION_MS || 30 * 60 * 1000;

        const count = await incrementFailedLoginAttempts(
            superAdmin.id,
            MAX_FAILED
        );

        if (count >= MAX_FAILED) {
            const lockUntil = new Date(Date.now() + LOCK_MS);
            await SuperAdmin.update(
                { lockedUntil: lockUntil },
                { where: { id: superAdmin.id }, silent: true }
            );
            superAdmin.failedLoginAttempts = count;
            superAdmin.lockedUntil = lockUntil;
            return {
                ok: false,
                code: "SUPER_ADMIN_LOCKED",
                locked_until: lockUntil,
            };
        }

        superAdmin.failedLoginAttempts = count;
        return { ok: false, code: "SUPER_ADMIN_INVALID_CREDENTIALS" };
    }

    if (
        (Number(superAdmin.failedLoginAttempts) || 0) > 0 ||
        superAdmin.lockedUntil
    ) {
        await SuperAdmin.update(
            { failedLoginAttempts: 0, lockedUntil: null },
            { where: { id: superAdmin.id }, silent: true }
        );
        superAdmin.failedLoginAttempts = 0;
        superAdmin.lockedUntil = null;
    }

    if (superAdmin.requiresMfaSetup()) {
        return {
            ok: false,
            code: "SUPER_ADMIN_MFA_NOT_CONFIGURED",
            mfa_setup_required: true,
            superAdmin,
        };
    }

    const totpMissing =
        totpCode === undefined ||
        totpCode === null ||
        String(totpCode).trim() === "";

    const cleanCode = normalizeTotpCode(totpCode);
    if (cleanCode === null) {
        logStep("mfa_code_unusable", {
            super_admin_id: superAdmin.id,
            reason: totpMissing ? "missing" : "malformed",
        });
        if (totpMissing) {
            return { ok: false, code: "SUPER_ADMIN_MFA_REQUIRED" };
        }
        return await registerBadMfaAttempt(superAdmin);
    }

    if (!isMfaVerifierConfigured()) {
        throw makeMfaNotConfiguredError();
    }

    let mfaOk = false;
    try {
        const plaintextSecret = _decryptMfaSecret(
            superAdmin.mfaSecretCiphertext,
            superAdmin.id
        );
        mfaOk = await _verifyTotp(plaintextSecret, cleanCode);
    } catch (err) {
        if (err?.code === "SUPER_ADMIN_MFA_NOT_CONFIGURED") throw err;
        const wrapped = new Error(
            "MFA verification failed: " + (err?.message || err)
        );
        wrapped.code = "SUPER_ADMIN_MFA_INVALID";
        wrapped.status = 401;
        throw wrapped;
    }

    logStep("mfa_checked", {
        super_admin_id: superAdmin.id,
        mfa_ok: mfaOk === true,
    });

    if (!mfaOk) {
        return await registerBadMfaAttempt(superAdmin);
    }

    const lastLoginAt = new Date();
    await SuperAdmin.update(
        { failedLoginAttempts: 0, lockedUntil: null, lastLoginAt },
        { where: { id: superAdmin.id }, silent: true }
    );

    superAdmin.failedLoginAttempts = 0;
    superAdmin.lockedUntil = null;
    superAdmin.lastLoginAt = lastLoginAt;

    return { ok: true, superAdmin };
}

/* ---------------------------------------------------------
   SERVICE
--------------------------------------------------------- */

const superAdminAuthService = {
    INPUT_LIMITS,
    ACCESS_TTL,
    REFRESH_TTL,
    ACCESS_TTL_SECONDS,
    REFRESH_TTL_SECONDS,
    REFRESH_ROTATION,
    MFA_PENDING_TTL,
    MFA_PENDING_TTL_SECONDS,
    ISSUER,
    AUDIENCE,
    ALGORITHM,
    KIND_ACCESS,
    KIND_REFRESH,
    KIND_MFA_PENDING,

    setTotpVerifier,
    isMfaVerifierConfigured,

    async login({ email, password, totp_code, ip }) {
        const cleanEmail = requireString(
            email,
            "email",
            INPUT_LIMITS.email
        ).toLowerCase();

        assertEmailShape(cleanEmail);
        assertPasswordShape(password);

        const result = await verifyCredentials(
            cleanEmail,
            password,
            totp_code,
            ip
        );

        if (!result.ok) {
            if (
                result.code === "SUPER_ADMIN_MFA_NOT_CONFIGURED" &&
                result.mfa_setup_required === true &&
                result.superAdmin
            ) {
                return {
                    mfa_setup_required: true,
                    mfa_pending_token: signMfaPendingToken(result.superAdmin, ip),
                    token_type: "Bearer",
                    expires_in: MFA_PENDING_TTL_SECONDS,
                    expires_in_human: MFA_PENDING_TTL,
                    super_admin: toPublicSuperAdmin(result.superAdmin),
                };
            }

            let message;
            let status;
            switch (result.code) {
                case "SUPER_ADMIN_LOCKED":
                    message = "Account is temporarily locked. Try again later.";
                    status = 423;
                    break;
                case "SUPER_ADMIN_DISABLED":
                    message = "Super-admin account is disabled.";
                    status = 403;
                    break;
                case "SUPER_ADMIN_IP_NOT_ALLOWED":
                    message = "Login is not permitted from this IP address.";
                    status = 403;
                    break;
                case "SUPER_ADMIN_MFA_NOT_CONFIGURED":
                    message = "MFA is not configured for this account.";
                    status = 403;
                    break;
                case "SUPER_ADMIN_MFA_REQUIRED":
                    message = "A 6-digit MFA code is required.";
                    status = 400;
                    break;
                case "SUPER_ADMIN_MFA_INVALID":
                    message = "Invalid MFA code.";
                    status = 401;
                    break;
                default:
                    message = "Invalid email, password, or MFA code.";
                    status = 401;
            }
            const err = new Error(message);
            err.code = result.code;
            err.status = status;
            if (result.code === "SUPER_ADMIN_MFA_REQUIRED") {
                err.mfa_required = true;
            }
            if (result.locked_until) {
                err.locked_until = new Date(result.locked_until).toISOString();
            }
            throw err;
        }

        const superAdmin = result.superAdmin;
        const publicSuperAdmin = toPublicSuperAdmin(superAdmin);

        if (!publicSuperAdmin || !publicSuperAdmin.id) {
            const err = new Error("Super-admin record is malformed.");
            err.code = "SUPER_ADMIN_RECORD_MALFORMED";
            err.status = 500;
            throw err;
        }

        logStep("login_success", {
            super_admin_id: publicSuperAdmin.id,
            ip,
        });

        return {
            mfa_setup_required: false,
            super_admin: publicSuperAdmin,
            access_token: signAccessToken(superAdmin),
            refresh_token: signRefreshToken(superAdmin),
            token_type: "Bearer",
            expires_in: ACCESS_TTL_SECONDS,
            expires_in_human: ACCESS_TTL,
            refresh_expires_in: REFRESH_TTL_SECONDS,
            refresh_expires_in_human: REFRESH_TTL,
        };
    },

    async refresh({ refresh_token, ip = null }) {
        const cleanToken = assertRefreshTokenShape(refresh_token);
        const payload = verifyRefreshToken(cleanToken);

        const superAdmin = await SuperAdmin.findByPk(payload.sub);

        if (!superAdmin) {
            const err = new Error("Super-admin account is not available.");
            err.code = "SUPER_ADMIN_DISABLED";
            err.status = 403;
            throw err;
        }
        if (!superAdmin.isActive) {
            const err = new Error("Super-admin account is disabled.");
            err.code = "SUPER_ADMIN_DISABLED";
            err.status = 403;
            throw err;
        }
        if (ip && !superAdmin.isIpAllowed(ip)) {
            const err = new Error(
                "Refresh is not permitted from this IP address."
            );
            err.code = "SUPER_ADMIN_IP_NOT_ALLOWED";
            err.status = 403;
            throw err;
        }
        if (
            superAdmin.lockedUntil &&
            new Date(superAdmin.lockedUntil).getTime() > Date.now()
        ) {
            const err = new Error(
                "Account is temporarily locked. Try again later."
            );
            err.code = "SUPER_ADMIN_LOCKED";
            err.status = 423;
            err.locked_until = new Date(superAdmin.lockedUntil).toISOString();
            throw err;
        }

        if (superAdmin.mfaEnabled !== true) {
            const err = new Error(
                "MFA setup is required before this account can be used."
            );
            err.code = "SUPER_ADMIN_MFA_NOT_CONFIGURED";
            err.status = 403;
            throw err;
        }

        const publicSuperAdmin = toPublicSuperAdmin(superAdmin);
        if (!publicSuperAdmin || !publicSuperAdmin.id) {
            const err = new Error("Super-admin record is malformed.");
            err.code = "SUPER_ADMIN_RECORD_MALFORMED";
            err.status = 500;
            throw err;
        }

        const response = {
            super_admin: publicSuperAdmin,
            access_token: signAccessToken(superAdmin),
            token_type: "Bearer",
            expires_in: ACCESS_TTL_SECONDS,
            expires_in_human: ACCESS_TTL,
        };

        if (REFRESH_ROTATION) {
            response.refresh_token = signRefreshToken(superAdmin);
            response.refresh_expires_in = REFRESH_TTL_SECONDS;
            response.refresh_expires_in_human = REFRESH_TTL;
        }

        return response;
    },

    async recoveryLogin({ email, recovery_key, ip }) {
        const cleanEmail = requireString(
            email,
            "email",
            INPUT_LIMITS.email
        ).toLowerCase();
        assertEmailShape(cleanEmail);

        const cleanKey = assertRecoveryKeyShape(recovery_key);

        const superAdmin = await SuperAdmin.scope(
            "withRecoveryKeyHash"
        ).findOne({ where: { email: cleanEmail } });

        if (!superAdmin) {
            try {
                await bcrypt.compare(cleanKey, getDummyHash());
            } catch (_) {}
            const err = new Error("Invalid recovery key.");
            err.code = "SUPER_ADMIN_RECOVERY_KEY_INVALID";
            err.status = 401;
            throw err;
        }

        /* 🔴 FIX (round 9): run the bcrypt recovery-key
           comparison FIRST so the timing is identical
           whether the account is active, disabled, or
           IP-blocked. Previously `!isActive` and
           `!isIpAllowed` returned in ~1ms while a valid key
           ran ~250ms bcrypt — an unauthenticated attacker
           could enumerate account state by response time. */
        const ok = await superAdmin.verifyRecoveryKey(cleanKey);

        if (!superAdmin.isActive) {
            /* Already paid the bcrypt cost above. */
            const err = new Error("Super-admin account is disabled.");
            err.code = "SUPER_ADMIN_DISABLED";
            err.status = 403;
            throw err;
        }

        if (!superAdmin.isIpAllowed(ip)) {
            /* Already paid the bcrypt cost above. */
            const err = new Error(
                "Login is not permitted from this IP address."
            );
            err.code = "SUPER_ADMIN_IP_NOT_ALLOWED";
            err.status = 403;
            throw err;
        }

        if (!ok) {
            const err = new Error("Invalid recovery key.");
            err.code = "SUPER_ADMIN_RECOVERY_KEY_INVALID";
            err.status = 401;
            throw err;
        }

        const requiresMfaSetup = superAdmin.requiresMfaSetup();

        let response;
        try {
            if (requiresMfaSetup) {
                response = {
                    mfa_setup_required: true,
                    mfa_pending_token: signMfaPendingToken(superAdmin, ip),
                    token_type: "Bearer",
                    expires_in: MFA_PENDING_TTL_SECONDS,
                    expires_in_human: MFA_PENDING_TTL,
                    super_admin: toPublicSuperAdmin(superAdmin),
                    must_rotate_recovery_key: true,
                };
            } else {
                response = {
                    mfa_setup_required: false,
                    super_admin: toPublicSuperAdmin(superAdmin),
                    access_token: signAccessToken(superAdmin),
                    refresh_token: signRefreshToken(superAdmin),
                    token_type: "Bearer",
                    expires_in: ACCESS_TTL_SECONDS,
                    expires_in_human: ACCESS_TTL,
                    refresh_expires_in: REFRESH_TTL_SECONDS,
                    refresh_expires_in_human: REFRESH_TTL,
                    must_rotate_recovery_key: true,
                };
            }
        } catch (signErr) {
            /* Do NOT consume the recovery key if signing fails. */
            throw signErr;
        }

        /* 🟢 FIX (round 9): wrap markRecoveryKeyUsed() so a
           transient DB failure cannot strip freshly-signed
           tokens from the caller. An unmarked key is a
           fail-open the operator can rotate away; returning
           500 with no tokens is a hard fail. */
        try {
            await superAdmin.markRecoveryKeyUsed();
            if (response.super_admin) {
                response.super_admin.recovery_key_used_at =
                    superAdmin.recoveryKeyUsedAt;
            }
        } catch (markErr) {
            logStep("recovery_mark_used_failed", {
                super_admin_id: superAdmin.id,
                error: markErr?.message,
                code: markErr?.code,
            });
            if (response.super_admin) {
                response.super_admin.recovery_key_used_at =
                    superAdmin.recoveryKeyUsedAt ?? null;
            }
        }

        if (
            (Number(superAdmin.failedLoginAttempts) || 0) > 0 ||
            superAdmin.lockedUntil
        ) {
            try {
                await SuperAdmin.update(
                    { failedLoginAttempts: 0, lockedUntil: null },
                    { where: { id: superAdmin.id }, silent: true }
                );
                superAdmin.failedLoginAttempts = 0;
                superAdmin.lockedUntil = null;
            } catch { /* non-fatal — recovery already succeeded */ }
        }

        return response;
    },

    async enrollMfa({ mfa_pending_token, ip = null }) {
        const payload = verifyMfaPendingToken(mfa_pending_token);

        if (payload.ip && ip && payload.ip !== ip) {
            const err = new Error(
                "MFA-pending token was issued for a different IP address."
            );
            err.code = "SUPER_ADMIN_MFA_PENDING_TOKEN_IP_MISMATCH";
            err.status = 401;
            throw err;
        }

        if (!isMfaVerifierConfigured()) {
            throw makeMfaNotConfiguredError();
        }

        const superAdmin = await SuperAdmin.scope("withMfaSecret").findByPk(
            payload.sub
        );
        if (!superAdmin) {
            const err = new Error("Super-admin not found.");
            err.code = "SUPER_ADMIN_NOT_FOUND";
            err.status = 404;
            throw err;
        }
        if (!superAdmin.isActive) {
            const err = new Error("Super-admin account is disabled.");
            err.code = "SUPER_ADMIN_DISABLED";
            err.status = 403;
            throw err;
        }
        if (superAdmin.mfaEnabled === true) {
            const err = new Error("MFA is already configured for this account.");
            err.code = "SUPER_ADMIN_MFA_ALREADY_CONFIGURED";
            err.status = 409;
            throw err;
        }

        /* 🔴 FIX (round 9): if a pending secret already
           exists, decrypt it and return it as-is. This makes
           enroll idempotent (a user who closed the QR tab
           can retry) and keeps the CAS write only on the
           "no secret yet" path. */
        if (superAdmin.mfaSecretCiphertext) {
            let existingBase32;
            try {
                existingBase32 = _decryptMfaSecret(
                    superAdmin.mfaSecretCiphertext,
                    superAdmin.id
                );
            } catch (err) {
                const wrapped = new Error(
                    "Stored MFA secret cannot be decrypted (wrong key or tampered row). " +
                    "Reset the secret via the admin API, or fix SUPER_ADMIN_MFA_KEY."
                );
                wrapped.code = "SUPER_ADMIN_MFA_DECRYPT_FAILED";
                wrapped.status = 500;
                wrapped.cause = err;
                throw wrapped;
            }
            const otpauth_url = _generateOtpAuthUrl(
                existingBase32,
                superAdmin.email
            );
            return { secret: existingBase32, otpauth_url };
        }

        /* No pending secret: generate one and CAS-write it. */
        let base32 = randomBase32Secret(20);
        const ciphertext = _encryptMfaSecret(base32, superAdmin.id);

        const [affected] = await SuperAdmin.update(
            { mfaSecretCiphertext: ciphertext },
            {
                where: {
                    id: superAdmin.id,
                    mfaSecretCiphertext: null,
                },
                silent: true,
            }
        );

        if (affected === 0) {
            /* Race: another request wrote in between our
               fetch and our write. Re-read the winning row
               and return its secret so both callers end up
               with the persisted value. */
            const reloaded = await SuperAdmin.scope(
                "withMfaSecret"
            ).findByPk(superAdmin.id);
            if (!reloaded?.mfaSecretCiphertext) {
                const err = new Error(
                    "A concurrent MFA enrollment wrote a secret that could not be re-read. Retry from /auth/mfa/enroll."
                );
                err.code = "SUPER_ADMIN_MFA_ENROLL_CONFLICT";
                err.status = 409;
                throw err;
            }
            try {
                base32 = _decryptMfaSecret(
                    reloaded.mfaSecretCiphertext,
                    reloaded.id
                );
            } catch (err) {
                const wrapped = new Error(
                    "Concurrent MFA enrollment wrote a secret that cannot be decrypted."
                );
                wrapped.code = "SUPER_ADMIN_MFA_DECRYPT_FAILED";
                wrapped.status = 500;
                wrapped.cause = err;
                throw wrapped;
            }
        } else {
            superAdmin.mfaSecretCiphertext = ciphertext;
        }

        const otpauth_url = _generateOtpAuthUrl(base32, superAdmin.email);

        return {
            secret: base32,
            otpauth_url,
        };
    },

    async confirmMfaEnrollment({ mfa_pending_token, totp_code, ip = null }) {
        const payload = verifyMfaPendingToken(mfa_pending_token);

        if (payload.ip && ip && payload.ip !== ip) {
            const err = new Error(
                "MFA-pending token was issued for a different IP address."
            );
            err.code = "SUPER_ADMIN_MFA_PENDING_TOKEN_IP_MISMATCH";
            err.status = 401;
            throw err;
        }

        if (!isMfaVerifierConfigured()) {
            throw makeMfaNotConfiguredError();
        }

        const cleanCode = normalizeTotpCode(totp_code);
        if (cleanCode === null) {
            const err = new Error("A 6–8 digit MFA code is required.");
            err.code = "SUPER_ADMIN_MFA_INVALID";
            err.status = 400;
            throw err;
        }

        const superAdmin = await SuperAdmin.scope("withMfaSecret").findByPk(
            payload.sub
        );
        if (!superAdmin) {
            const err = new Error("Super-admin not found.");
            err.code = "SUPER_ADMIN_NOT_FOUND";
            err.status = 404;
            throw err;
        }
        if (!superAdmin.isActive) {
            const err = new Error("Super-admin account is disabled.");
            err.code = "SUPER_ADMIN_DISABLED";
            err.status = 403;
            throw err;
        }
        if (!superAdmin.mfaSecretCiphertext) {
            const err = new Error(
                "No pending MFA secret. Call /auth/mfa/enroll first."
            );
            err.code = "SUPER_ADMIN_MFA_NOT_CONFIGURED";
            err.status = 400;
            throw err;
        }

        if (superAdmin.mfaEnabled === true) {
            const err = new Error(
                "MFA is already confirmed for this account."
            );
            err.code = "SUPER_ADMIN_MFA_ALREADY_CONFIGURED";
            err.status = 409;
            throw err;
        }

        let ok = false;
        try {
            const plaintext = _decryptMfaSecret(
                superAdmin.mfaSecretCiphertext,
                superAdmin.id
            );
            /* 🔴 CRITICAL: do NOT log plaintext TOTP secrets
               or user codes here. */
            ok = await _verifyTotp(plaintext, cleanCode);
        } catch (err) {
            if (err?.code === "SUPER_ADMIN_MFA_NOT_CONFIGURED") throw err;
            const wrapped = new Error(
                "MFA verification failed: " + (err?.message || err)
            );
            wrapped.code = "SUPER_ADMIN_MFA_INVALID";
            wrapped.status = 401;
            throw wrapped;
        }

        if (!ok) {
            const lockout = await registerBadMfaAttempt(
                superAdmin,
                "mfa_confirm_invalid_attempt"
            );
            const err = new Error(
                lockout.code === "SUPER_ADMIN_LOCKED"
                    ? "Account is temporarily locked. Try again later."
                    : "Invalid MFA code."
            );
            err.code = lockout.code;
            err.status = lockout.code === "SUPER_ADMIN_LOCKED" ? 423 : 401;
            if (lockout.locked_until) {
                err.locked_until = new Date(lockout.locked_until).toISOString();
            }
            throw err;
        }

        await superAdmin.markMfaEnrolled();

        /* 🔴 FIX (round 9): reset the lockout budget on a
           successful confirm, mirroring what
           `verifyCredentials()` does after a successful
           login MFA. Otherwise 4 bad attempts + 1 good
           confirm carried 4/5 into the next login. */
        if (
            (Number(superAdmin.failedLoginAttempts) || 0) > 0 ||
            superAdmin.lockedUntil
        ) {
            await SuperAdmin.update(
                { failedLoginAttempts: 0, lockedUntil: null },
                { where: { id: superAdmin.id }, silent: true }
            );
            superAdmin.failedLoginAttempts = 0;
            superAdmin.lockedUntil = null;
        }

        const fresh = await SuperAdmin.findByPk(superAdmin.id);
        const publicSuperAdmin = toPublicSuperAdmin(fresh);

        return {
            super_admin: publicSuperAdmin,
            access_token: signAccessToken(fresh),
            refresh_token: signRefreshToken(fresh),
            token_type: "Bearer",
            expires_in: ACCESS_TTL_SECONDS,
            expires_in_human: ACCESS_TTL,
            refresh_expires_in: REFRESH_TTL_SECONDS,
            refresh_expires_in_human: REFRESH_TTL,
        };
    },

    async rotateRecoveryKey(superAdminId) {
        const cleanId = assertSuperAdminIdShape(superAdminId);
        const superAdmin = await SuperAdmin.findByPk(cleanId);
        if (!superAdmin) {
            const err = new Error("Super-admin not found.");
            err.code = "SUPER_ADMIN_NOT_FOUND";
            err.status = 404;
            throw err;
        }
        if (!superAdmin.isActive) {
            const err = new Error("Super-admin account is disabled.");
            err.code = "SUPER_ADMIN_DISABLED";
            err.status = 403;
            throw err;
        }
        if (superAdmin.mfaEnabled !== true) {
            const err = new Error(
                "MFA must be enabled before rotating the recovery key."
            );
            err.code = "SUPER_ADMIN_MFA_NOT_CONFIGURED";
            err.status = 403;
            throw err;
        }
        if (
            superAdmin.lockedUntil &&
            new Date(superAdmin.lockedUntil).getTime() > Date.now()
        ) {
            const err = new Error(
                "Account is temporarily locked. Try again later."
            );
            err.code = "SUPER_ADMIN_LOCKED";
            err.status = 423;
            err.locked_until = new Date(superAdmin.lockedUntil).toISOString();
            throw err;
        }
        const plaintext = await superAdmin.rotateRecoveryKey();
        return {
            recovery_key: plaintext,
            rotated_at: new Date().toISOString(),
        };
    },

    async changePassword({ superAdminId, currentPassword, newPassword }) {
        const cleanId = assertSuperAdminIdShape(superAdminId);

        /* 🔴 FIX (round 9): use the same shape helper that
           login uses, so byte-size and length limits are
           enforced regardless of whether the model exports
           assertPasswordPolicy. */
        assertPasswordShape(currentPassword, "currentPassword");

        if (typeof SuperAdmin.assertPasswordPolicy === "function") {
            SuperAdmin.assertPasswordPolicy(newPassword);
        }
        assertPasswordShape(newPassword, "newPassword");

        if (currentPassword === newPassword) {
            throw validationError(
                "SUPER_ADMIN_INVALID_INPUT",
                "newPassword must differ from currentPassword."
            );
        }

        const superAdmin = await SuperAdmin.scope("withPassword").findByPk(
            cleanId
        );
        if (!superAdmin) {
            const err = new Error("Super-admin not found.");
            err.code = "SUPER_ADMIN_NOT_FOUND";
            err.status = 404;
            throw err;
        }
        if (!superAdmin.isActive) {
            const err = new Error("Super-admin account is disabled.");
            err.code = "SUPER_ADMIN_DISABLED";
            err.status = 403;
            throw err;
        }
        if (
            superAdmin.lockedUntil &&
            new Date(superAdmin.lockedUntil).getTime() > Date.now()
        ) {
            const err = new Error(
                "Account is temporarily locked. Try again later."
            );
            err.code = "SUPER_ADMIN_LOCKED";
            err.status = 423;
            err.locked_until = new Date(superAdmin.lockedUntil).toISOString();
            throw err;
        }

        const valid = await superAdmin.verifyPassword(currentPassword);
        if (!valid) {
            /* 🔴 FIX (round 9): wrong currentPassword now
               counts toward the same lockout budget as a
               failed login, so a stolen access token cannot
               slow-brute-force the password forever. */
            const MAX_FAILED = SuperAdmin.MAX_FAILED_ATTEMPTS || 5;
            const LOCK_MS = SuperAdmin.LOCK_DURATION_MS || 30 * 60 * 1000;
            const count = await incrementFailedLoginAttempts(
                superAdmin.id,
                MAX_FAILED
            );
            logStep("change_password_invalid_current", {
                super_admin_id: superAdmin.id,
                failed_attempts: count,
                max_failed: MAX_FAILED,
            });
            if (count >= MAX_FAILED) {
                const lockUntil = new Date(Date.now() + LOCK_MS);
                await SuperAdmin.update(
                    { lockedUntil: lockUntil },
                    { where: { id: superAdmin.id }, silent: true }
                );
                const err = new Error(
                    "Account is temporarily locked. Try again later."
                );
                err.code = "SUPER_ADMIN_LOCKED";
                err.status = 423;
                err.locked_until = lockUntil.toISOString();
                throw err;
            }
            const err = new Error("Current password is incorrect.");
            err.code = "SUPER_ADMIN_INVALID_CREDENTIALS";
            err.status = 401;
            throw err;
        }

        superAdmin.passwordHash = await SuperAdmin.hashPasswordStrict(
            newPassword
        );
        await superAdmin.save({ fields: ["passwordHash"] });

        return { ok: true, changed_at: new Date().toISOString() };
    },

    async me(superAdminId) {
        const cleanId = assertSuperAdminIdShape(superAdminId);
        const superAdmin = await SuperAdmin.findByPk(cleanId);

        if (!superAdmin) {
            const err = new Error("Super-admin not found.");
            err.code = "SUPER_ADMIN_NOT_FOUND";
            err.status = 404;
            throw err;
        }
        if (!superAdmin.isActive) {
            const err = new Error("Super-admin account is disabled.");
            err.code = "SUPER_ADMIN_DISABLED";
            err.status = 403;
            throw err;
        }
        if (superAdmin.mfaEnabled !== true) {
            const err = new Error(
                "MFA setup is required before this account can be used."
            );
            err.code = "SUPER_ADMIN_MFA_NOT_CONFIGURED";
            err.status = 403;
            throw err;
        }

        const publicSuperAdmin = toPublicSuperAdmin(superAdmin);
        if (!publicSuperAdmin || !publicSuperAdmin.id) {
            const err = new Error("Super-admin record is malformed.");
            err.code = "SUPER_ADMIN_RECORD_MALFORMED";
            err.status = 500;
            throw err;
        }
        return publicSuperAdmin;
    },

    async logout(_payload = {}) {
        /* NOTE: stateless JWT — no token revocation. Refresh
           tokens remain valid until expiry. See file header. */
        return { ok: true };
    },

    verifyAccessToken,
    verifyRefreshToken,
    verifyMfaPendingToken,
    _resetSecretsCache,
    _resetTotpVerifier,
    _resetDummyHash,
};

module.exports = superAdminAuthService;
module.exports.INPUT_LIMITS = INPUT_LIMITS;
module.exports.ACCESS_TTL = ACCESS_TTL;
module.exports.REFRESH_TTL = REFRESH_TTL;
module.exports.ACCESS_TTL_SECONDS = ACCESS_TTL_SECONDS;
module.exports.REFRESH_TTL_SECONDS = REFRESH_TTL_SECONDS;
module.exports.MFA_PENDING_TTL = MFA_PENDING_TTL;
module.exports.MFA_PENDING_TTL_SECONDS = MFA_PENDING_TTL_SECONDS;
module.exports.ISSUER = ISSUER;
module.exports.AUDIENCE = AUDIENCE;
module.exports.ALGORITHM = ALGORITHM;
module.exports.KIND_ACCESS = KIND_ACCESS;
module.exports.KIND_REFRESH = KIND_REFRESH;
module.exports.KIND_MFA_PENDING = KIND_MFA_PENDING;
module.exports.verifyAccessToken = verifyAccessToken;
module.exports.verifyRefreshToken = verifyRefreshToken;
module.exports.verifyMfaPendingToken = verifyMfaPendingToken;
module.exports.setTotpVerifier = setTotpVerifier;
module.exports.isMfaVerifierConfigured = isMfaVerifierConfigured;
module.exports._resetTotpVerifier = _resetTotpVerifier;
module.exports._resetDummyHash = _resetDummyHash;