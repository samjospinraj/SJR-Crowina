"use strict";

/* =========================================================
   SJR CROWNIA
   SUPER ADMIN MODEL (SEQUELIZE)

   FILE:
   src/models/admin/superAdminModel.js

   ✅ FIXES IN THIS REVISION (round 4)
   ---------------------------------------------------------
   • 🔴 FIX (CRITICAL): beforeBulkDestroy rewritten. The
     previous version relied on where.id[Op.in] which is
     always undefined (Op is a symbol), producing incorrect
     survivor counts and potentially allowing the last
     active manager to be deleted via a complex where.
     The new implementation:
       1. Normalizes the where clause into a list of
          target primary keys via a scoped SELECT.
       2. Excludes those keys and counts remaining managers.
       3. If the count drops to 0, refuses the bulk delete.
     It falls back to "forbid" whenever the shape of `where`
     cannot be safely analyzed.
   • 🔴 FIX: nextUserId() now uses .unscoped() on Admin and
     Moderator lookups so a default scope that excludes the
     userId attribute cannot silently return null.
   • ✅ FIX: recoveryKeyUsedAt now has a not-in-the-future
     validator.
   • 🆕 ADDED: findForMfa() — mirrors findForAuth()/findForRecovery().
   • 🆕 ADDED: paginate() dashboard helper.
   • 🆕 ADDED: assertPasswordPolicy exposed on the model.
   • 🆕 ADDED: toPublicJSON now includes failed_login_attempts
     and locked_until so the dashboard can explain lockouts.
   • 🆕 ADDED: LIMITS for privilegeEscalationCount to remove
     magic 1000000.
========================================================= */

const { DataTypes, Op } = require("sequelize");
const bcrypt = require("bcrypt");
const crypto = require("crypto");

const { sequelize } = require("../../config/db");

/* =========================================================
   ROLE CONSTANT
========================================================= */

const SUPER_ADMIN_ROLE = "super_admin";

/* =========================================================
   CONFIGURATION
========================================================= */

const MAX_FAILED_ATTEMPTS = positiveIntFromEnv(
    "SUPER_ADMIN_MAX_FAILED_ATTEMPTS",
    5
);

const LOCK_DURATION_MS = positiveIntFromEnv(
    "SUPER_ADMIN_LOCK_DURATION_MS",
    30 * 60 * 1000
);

const BCRYPT_ROUNDS = clamp(
    positiveIntFromEnv("BCRYPT_ROUNDS", 12),
    10,
    15
);

const BCRYPT_MAX_INPUT_BYTES = 72;
const CLOCK_SKEW_MS = 5000;

const MFA_CIPHERTEXT_MIN_BYTES = 32;
const MFA_CIPHERTEXT_MAX_BYTES = 512;

const RECOVERY_KEY_HASH_LENGTH = 60;

function positiveIntFromEnv(name, fallback) {
    const raw = process.env[name];
    const n = Number(raw);
    if (Number.isFinite(n) && Number.isInteger(n) && n > 0) return n;
    return fallback;
}

function clamp(n, min, max) {
    return Math.min(Math.max(n, min), max);
}

/* =========================================================
   FIELD LIMITS
========================================================= */

const LIMITS = Object.freeze({
    name: { min: 2, max: 120 },
    email: { min: 5, max: 180 },
    password: { min: 8, max: 128 },
    passwordHash: { min: 20, max: 255 },
    failedLoginAttempts: { min: 0, max: 1000000 },
    privilegeEscalationCount: { min: 0, max: 1000000 },
    userId: { min: 1, max: 2147483647 },
    ipAllowlist: { max: 64 },
    mfaCiphertext: {
        min: MFA_CIPHERTEXT_MIN_BYTES,
        max: MFA_CIPHERTEXT_MAX_BYTES,
    },
});

/* =========================================================
   PASSWORD POLICY
========================================================= */

const PASSWORD_POLICY = Object.freeze({
    MIN_LENGTH: LIMITS.password.min,
    MAX_LENGTH: LIMITS.password.max,
    REQUIRE_UPPERCASE: true,
    REQUIRE_LOWERCASE: true,
    REQUIRE_NUMBER: true,
    REQUIRE_SYMBOL: true,
});

function makeWeakPasswordError(message) {
    const err = new Error(message);
    err.code = "SUPER_ADMIN_WEAK_PASSWORD";
    return err;
}

function assertPasswordPolicy(password) {
    const pwd = String(password ?? "");

    if (pwd.length < PASSWORD_POLICY.MIN_LENGTH) {
        throw makeWeakPasswordError(
            `Password must be at least ${PASSWORD_POLICY.MIN_LENGTH} characters.`
        );
    }
    if (pwd.length > PASSWORD_POLICY.MAX_LENGTH) {
        throw makeWeakPasswordError(
            `Password must be at most ${PASSWORD_POLICY.MAX_LENGTH} characters.`
        );
    }
    if (Buffer.byteLength(pwd, "utf8") > BCRYPT_MAX_INPUT_BYTES) {
        throw makeWeakPasswordError(
            `Password cannot exceed ${BCRYPT_MAX_INPUT_BYTES} bytes.`
        );
    }
    if (PASSWORD_POLICY.REQUIRE_UPPERCASE && !/[A-Z]/.test(pwd)) {
        throw makeWeakPasswordError(
            "Password must contain at least one uppercase letter."
        );
    }
    if (PASSWORD_POLICY.REQUIRE_LOWERCASE && !/[a-z]/.test(pwd)) {
        throw makeWeakPasswordError(
            "Password must contain at least one lowercase letter."
        );
    }
    if (PASSWORD_POLICY.REQUIRE_NUMBER && !/[0-9]/.test(pwd)) {
        throw makeWeakPasswordError(
            "Password must contain at least one number."
        );
    }
    if (PASSWORD_POLICY.REQUIRE_SYMBOL && !/[^A-Za-z0-9]/.test(pwd)) {
        throw makeWeakPasswordError(
            "Password must contain at least one symbol."
        );
    }
}

/* =========================================================
   SANITIZERS
========================================================= */

function sanitizeString(value, max) {
    if (value === null || value === undefined) return null;
    if (typeof value === "object") return null;
    const str = String(value).trim();
    if (!str) return null;
    return str.length > max ? str.slice(0, max) : str;
}

function coerceBoolean(value) {
    if (value === true || value === 1 || value === "1" || value === "true") return true;
    if (value === false || value === 0 || value === "0" || value === "false") return false;
    return Boolean(value);
}

const BCRYPT_HASH_REGEX = /^\$2[aby]\$(\d{2})\$[./A-Za-z0-9]{53}$/;

function isBcryptHash(value) {
    if (typeof value !== "string") return false;
    const m = BCRYPT_HASH_REGEX.exec(value);
    if (!m) return false;
    const cost = Number(m[1]);
    return cost >= 10 && cost <= 15;
}

const EMAIL_SHAPE_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const BASE64_STRICT_REGEX = /^[A-Za-z0-9+/]+={0,2}$/;

function isStrictBase64(value) {
    if (typeof value !== "string") return false;
    if (value.length === 0) return false;
    if (value.length % 4 !== 0) return false;
    return BASE64_STRICT_REGEX.test(value);
}

function isUniqueConstraintError(err) {
    if (!err) return false;
    const sqliteCodes = new Set([
        "SQLITE_CONSTRAINT_UNIQUE",
        "SQLITE_CONSTRAINT_PRIMARYKEY",
    ]);
    return Boolean(
        err.name === "SequelizeUniqueConstraintError" ||
            err.parent?.code === "23505" ||
            err.parent?.errno === 1062 ||
            sqliteCodes.has(err.original?.code)
    );
}

function uniqueConstraintFields(err) {
    const out = new Set();
    if (Array.isArray(err?.fields)) {
        for (const f of err.fields) out.add(String(f));
    } else if (err?.fields && typeof err.fields === "object") {
        for (const f of Object.keys(err.fields)) out.add(String(f));
    }
    if (Array.isArray(err?.errors)) {
        for (const e of err.errors) {
            if (e?.path) out.add(String(e.path));
            if (e?.field) out.add(String(e.field));
        }
    }
    if (err?.parent?.constraint) {
        out.add(String(err.parent.constraint));
    }
    return out;
}

/* =========================================================
   IP ALLOWLIST HELPERS
========================================================= */

function isValidCidr(str) {
    if (typeof str !== "string") return false;
    const trimmed = str.trim();
    if (!trimmed) return false;
    const parts = trimmed.split("/");
    if (parts.length !== 2) return false;
    const prefix = Number(parts[1]);
    const base = parts[0];
    if (base.includes(":")) {
        return Number.isInteger(prefix) && prefix >= 0 && prefix <= 128;
    }
    if (!Number.isInteger(prefix) || prefix < 0 || prefix > 32) return false;
    const octets = base.split(".");
    if (octets.length !== 4) return false;
    for (const o of octets) {
        if (!/^\d{1,3}$/.test(o)) return false;
        const n = Number(o);
        if (n < 0 || n > 255) return false;
    }
    return true;
}

/* =========================================================
   RECOVERY KEY HELPERS
========================================================= */

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function toBase32(buffer) {
    let bits = 0;
    let value = 0;
    let output = "";
    for (let i = 0; i < buffer.length; i++) {
        value = (value << 8) | buffer[i];
        bits += 8;
        while (bits >= 5) {
            bits -= 5;
            output += BASE32_ALPHABET[(value >>> bits) & 31];
        }
    }
    if (bits > 0) {
        output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
    }
    return output;
}

function generateRecoveryKey() {
    const raw = crypto.randomBytes(20);
    const b32 = toBase32(raw);
    return b32.match(/.{1,4}/g).join("-");
}

/* =========================================================
   MODEL
========================================================= */

const SuperAdmin = sequelize.define(
    "SuperAdmin",
    {
        id: {
            type: DataTypes.UUID,
            defaultValue: DataTypes.UUIDV4,
            primaryKey: true,
            validate: {
                isUUID: { args: 4, msg: "id must be a valid UUID v4." },
            },
        },

        userId: {
            type: DataTypes.INTEGER,
            allowNull: false,
            unique: true,
            field: "user_id",
            validate: {
                notNull: { msg: "userId is required." },
                isInt: { msg: "userId must be an integer." },
                min: {
                    args: [LIMITS.userId.min],
                    msg: `userId must be >= ${LIMITS.userId.min}.`,
                },
                max: {
                    args: [LIMITS.userId.max],
                    msg: `userId must be <= ${LIMITS.userId.max}.`,
                },
            },
        },

        role: {
            type: DataTypes.ENUM(SUPER_ADMIN_ROLE),
            allowNull: false,
            defaultValue: SUPER_ADMIN_ROLE,
            validate: {
                notNull: { msg: "role is required." },
                isIn: {
                    args: [[SUPER_ADMIN_ROLE]],
                    msg: `role must be "${SUPER_ADMIN_ROLE}".`,
                },
            },
        },

        name: {
            type: DataTypes.STRING(LIMITS.name.max),
            allowNull: false,
            set(value) {
                this.setDataValue("name", sanitizeString(value, LIMITS.name.max));
            },
            validate: {
                notNull: { msg: "name is required." },
                notEmpty: { msg: "name cannot be empty." },
                len: {
                    args: [LIMITS.name.min, LIMITS.name.max],
                    msg: `name must be between ${LIMITS.name.min} and ${LIMITS.name.max} characters.`,
                },
                isNameLike(value) {
                    if (!/^[\p{L}\p{N}\s.'-]+$/u.test(value)) {
                        throw new Error("name contains invalid characters.");
                    }
                },
            },
        },

        email: {
            type: DataTypes.STRING(LIMITS.email.max),
            allowNull: false,
            unique: true,
            set(value) {
                this.setDataValue(
                    "email",
                    sanitizeString(value, LIMITS.email.max)?.toLowerCase() || null
                );
            },
            validate: {
                notNull: { msg: "email is required." },
                notEmpty: { msg: "email cannot be empty." },
                len: {
                    args: [LIMITS.email.min, LIMITS.email.max],
                    msg: `email must be between ${LIMITS.email.min} and ${LIMITS.email.max} characters.`,
                },
                isEmail: { msg: "email must be a valid address." },
            },
        },

        passwordHash: {
            type: DataTypes.STRING(LIMITS.passwordHash.max),
            allowNull: false,
            field: "password_hash",
            validate: {
                notNull: { msg: "passwordHash is required." },
                notEmpty: { msg: "passwordHash cannot be empty." },
                len: {
                    args: [LIMITS.passwordHash.min, LIMITS.passwordHash.max],
                    msg: `passwordHash must be between ${LIMITS.passwordHash.min} and ${LIMITS.passwordHash.max} characters.`,
                },
                isBcryptHash(value) {
                    if (value === null || value === undefined || value === "") return;
                    if (!isBcryptHash(value)) {
                        throw new Error("passwordHash must be a valid bcrypt hash.");
                    }
                },
            },
        },

        isActive: {
            type: DataTypes.BOOLEAN,
            allowNull: false,
            defaultValue: true,
            field: "is_active",
            set(value) {
                this.setDataValue("isActive", coerceBoolean(value));
            },
            validate: {
                notNull: { msg: "isActive is required." },
                isBooleanLike(value) {
                    if (typeof value !== "boolean" && value !== 0 && value !== 1) {
                        throw new Error("isActive must be a boolean.");
                    }
                },
            },
        },

        mfaEnabled: {
            type: DataTypes.BOOLEAN,
            allowNull: false,
            defaultValue: false,
            field: "mfa_enabled",
            set(value) {
                this.setDataValue("mfaEnabled", coerceBoolean(value));
            },
            validate: {
                notNull: { msg: "mfaEnabled is required." },
                isBooleanLike(value) {
                    if (typeof value !== "boolean" && value !== 0 && value !== 1) {
                        throw new Error("mfaEnabled must be a boolean.");
                    }
                },
            },
        },

        mfaSecretCiphertext: {
            type: DataTypes.STRING(1024),
            allowNull: true,
            field: "mfa_secret_ciphertext",
            set(value) {
                if (value === null || value === undefined || value === "") {
                    this.setDataValue("mfaSecretCiphertext", null);
                    return;
                }
                if (typeof value !== "string") {
                    this.setDataValue("mfaSecretCiphertext", value);
                    return;
                }
                this.setDataValue("mfaSecretCiphertext", value.trim());
            },
            validate: {
                isCiphertextOrNull(value) {
                    if (value === null || value === undefined || value === "") return;
                    if (typeof value !== "string") {
                        throw new Error(
                            "mfaSecretCiphertext must be a base64 string or null."
                        );
                    }
                    if (!isStrictBase64(value)) {
                        throw new Error(
                            "mfaSecretCiphertext must be valid base64."
                        );
                    }
                    const bytes = Buffer.from(value, "base64");
                    if (
                        bytes.length < LIMITS.mfaCiphertext.min ||
                        bytes.length > LIMITS.mfaCiphertext.max
                    ) {
                        throw new Error(
                            `mfaSecretCiphertext must be between ${LIMITS.mfaCiphertext.min} and ${LIMITS.mfaCiphertext.max} bytes.`
                        );
                    }
                },
            },
        },

        recoveryKeyHash: {
            type: DataTypes.STRING(255),
            allowNull: true,
            field: "recovery_key_hash",
            validate: {
                isRecoveryHashOrNull(value) {
                    if (value === null || value === undefined || value === "") return;
                    if (typeof value !== "string") {
                        throw new Error("recoveryKeyHash must be a bcrypt hash.");
                    }
                    if (value.length !== RECOVERY_KEY_HASH_LENGTH) {
                        throw new Error(
                            `recoveryKeyHash must be exactly ${RECOVERY_KEY_HASH_LENGTH} characters (bcrypt).`
                        );
                    }
                    if (!isBcryptHash(value)) {
                        throw new Error("recoveryKeyHash must be a valid bcrypt hash.");
                    }
                },
            },
        },

        recoveryKeyUsedAt: {
            type: DataTypes.DATE,
            allowNull: true,
            field: "recovery_key_used_at",
            validate: {
                isDateOrNull(value) {
                    if (value === null || value === undefined) return;
                    const ms = new Date(value).getTime();
                    if (!Number.isFinite(ms)) {
                        throw new Error(
                            "recoveryKeyUsedAt must be a valid date or null."
                        );
                    }
                    if (!this.changed("recoveryKeyUsedAt")) return;
                    if (ms > Date.now() + CLOCK_SKEW_MS) {
                        throw new Error(
                            "recoveryKeyUsedAt cannot be in the future."
                        );
                    }
                },
            },
        },

        ipAllowlist: {
            type: DataTypes.JSON,
            allowNull: true,
            defaultValue: null,
            field: "ip_allowlist",
            validate: {
                isAllowlistOrNull(value) {
                    if (value === null || value === undefined) return;
                    if (!Array.isArray(value)) {
                        throw new Error(
                            "ipAllowlist must be an array of CIDR strings or null."
                        );
                    }
                    if (value.length > LIMITS.ipAllowlist.max) {
                        throw new Error(
                            `ipAllowlist cannot exceed ${LIMITS.ipAllowlist.max} entries.`
                        );
                    }
                    for (const entry of value) {
                        if (!isValidCidr(entry)) {
                            throw new Error(`Invalid CIDR entry: ${entry}.`);
                        }
                    }
                },
            },
        },

        canManageSuperAdmins: {
            type: DataTypes.BOOLEAN,
            allowNull: false,
            defaultValue: false,
            field: "can_manage_super_admins",
            set(value) {
                this.setDataValue("canManageSuperAdmins", coerceBoolean(value));
            },
            validate: {
                notNull: { msg: "canManageSuperAdmins is required." },
                isBooleanLike(value) {
                    if (typeof value !== "boolean" && value !== 0 && value !== 1) {
                        throw new Error("canManageSuperAdmins must be a boolean.");
                    }
                },
            },
        },

        privilegeEscalationCount: {
            type: DataTypes.INTEGER,
            allowNull: false,
            defaultValue: 0,
            field: "privilege_escalation_count",
            validate: {
                notNull: { msg: "privilegeEscalationCount is required." },
                isInt: { msg: "privilegeEscalationCount must be an integer." },
                min: {
                    args: [LIMITS.privilegeEscalationCount.min],
                    msg: `privilegeEscalationCount must be >= ${LIMITS.privilegeEscalationCount.min}.`,
                },
                max: {
                    args: [LIMITS.privilegeEscalationCount.max],
                    msg: `privilegeEscalationCount must be <= ${LIMITS.privilegeEscalationCount.max}.`,
                },
            },
        },

        lastPrivilegeEscalationAt: {
            type: DataTypes.DATE,
            allowNull: true,
            field: "last_privilege_escalation_at",
            validate: {
                isDateOrNull(value) {
                    if (value === null || value === undefined) return;
                    const ms = new Date(value).getTime();
                    if (!Number.isFinite(ms)) {
                        throw new Error(
                            "lastPrivilegeEscalationAt must be a valid date or null."
                        );
                    }
                },
            },
        },

        failedLoginAttempts: {
            type: DataTypes.INTEGER,
            allowNull: false,
            defaultValue: 0,
            field: "failed_login_attempts",
            validate: {
                notNull: { msg: "failedLoginAttempts is required." },
                isInt: { msg: "failedLoginAttempts must be an integer." },
                min: {
                    args: [LIMITS.failedLoginAttempts.min],
                    msg: `failedLoginAttempts must be >= ${LIMITS.failedLoginAttempts.min}.`,
                },
                max: {
                    args: [LIMITS.failedLoginAttempts.max],
                    msg: `failedLoginAttempts must be <= ${LIMITS.failedLoginAttempts.max}.`,
                },
            },
        },

        lockedUntil: {
            type: DataTypes.DATE,
            allowNull: true,
            field: "locked_until",
            validate: {
                isDateOrNull(value) {
                    if (value === null || value === undefined) return;
                    const ms = new Date(value).getTime();
                    if (!Number.isFinite(ms)) {
                        throw new Error("lockedUntil must be a valid date or null.");
                    }
                },
            },
        },

        lastLoginAt: {
            type: DataTypes.DATE,
            allowNull: true,
            field: "last_login_at",
            validate: {
                isDateOrNull(value) {
                    if (value === null || value === undefined) return;
                    const ms = new Date(value).getTime();
                    if (!Number.isFinite(ms)) {
                        throw new Error("lastLoginAt must be a valid date or null.");
                    }
                },
            },
        },
    },
    {
        modelName: "SuperAdmin",
        tableName: "super_admins",
        timestamps: true,
        underscored: true,

        defaultScope: {
            attributes: {
                exclude: [
                    "passwordHash",
                    "mfaSecretCiphertext",
                    "recoveryKeyHash",
                ],
            },
        },

        indexes: [
            { unique: true, fields: ["email"] },
            { unique: true, fields: ["user_id"] },
            { fields: ["is_active"] },
            { fields: ["can_manage_super_admins"] },
            { fields: ["locked_until"] },
        ],

        validate: {
            lockedUntilConsistency() {
                if (this.lockedUntil === null || this.lockedUntil === undefined) return;
                if (!this.changed("lockedUntil")) return;
                if (
                    new Date(this.lockedUntil).getTime() <=
                    Date.now() - CLOCK_SKEW_MS
                ) {
                    throw new Error("lockedUntil must be in the future when set.");
                }
            },

            lastLoginConsistency() {
                if (this.lastLoginAt === null || this.lastLoginAt === undefined) return;
                if (!this.changed("lastLoginAt")) return;
                if (
                    new Date(this.lastLoginAt).getTime() >
                    Date.now() + CLOCK_SKEW_MS
                ) {
                    throw new Error("lastLoginAt cannot be in the future.");
                }
            },

            lastEscalationConsistency() {
                if (
                    this.lastPrivilegeEscalationAt === null ||
                    this.lastPrivilegeEscalationAt === undefined
                ) {
                    return;
                }
                if (!this.changed("lastPrivilegeEscalationAt")) return;
                if (
                    new Date(this.lastPrivilegeEscalationAt).getTime() >
                    Date.now() + CLOCK_SKEW_MS
                ) {
                    throw new Error(
                        "lastPrivilegeEscalationAt cannot be in the future."
                    );
                }
            },

            mfaConsistency() {
                if (this.mfaEnabled !== true) return;
                if (!Object.prototype.hasOwnProperty.call(
                    this.dataValues || {},
                    "mfaSecretCiphertext"
                )) {
                    return;
                }
                if (!this.mfaSecretCiphertext) {
                    throw new Error(
                        "mfaSecretCiphertext is required when mfaEnabled is true."
                    );
                }
            },
        },

        hooks: {
            beforeValidate(instance) {
                if (instance.email) {
                    instance.email = String(instance.email)
                        .trim()
                        .toLowerCase()
                        .slice(0, LIMITS.email.max);
                }

                if (instance.name) {
                    instance.name = String(instance.name)
                        .trim()
                        .slice(0, LIMITS.name.max);
                }

                const n = Number(instance.failedLoginAttempts);
                if (!Number.isFinite(n)) {
                    instance.failedLoginAttempts = 0;
                } else {
                    instance.failedLoginAttempts = Math.min(
                        Math.max(Math.trunc(n), LIMITS.failedLoginAttempts.min),
                        LIMITS.failedLoginAttempts.max
                    );
                }

                if (
                    instance.userId !== undefined &&
                    instance.userId !== null &&
                    instance.userId !== ""
                ) {
                    const uid = Number(instance.userId);
                    if (
                        Number.isInteger(uid) &&
                        uid >= LIMITS.userId.min &&
                        uid <= LIMITS.userId.max
                    ) {
                        instance.userId = uid;
                    }
                }

                const esc = Number(instance.privilegeEscalationCount);
                if (!Number.isFinite(esc)) {
                    instance.privilegeEscalationCount = 0;
                } else {
                    instance.privilegeEscalationCount = Math.min(
                        Math.max(Math.trunc(esc), LIMITS.privilegeEscalationCount.min),
                        LIMITS.privilegeEscalationCount.max
                    );
                }

                if (Array.isArray(instance.ipAllowlist)) {
                    const seen = new Set();
                    const deduped = [];
                    for (const entry of instance.ipAllowlist) {
                        if (!seen.has(entry)) {
                            seen.add(entry);
                            deduped.push(entry);
                        }
                    }
                    instance.ipAllowlist = deduped.length === 0 ? null : deduped;
                }
            },

            /* Governance guard: never allow deleting the last
             * active super admin who can manage super admins. */
            async beforeDestroy(instance, options) {
                if (instance.canManageSuperAdmins !== true) return;
                if (instance.isActive !== true) return;
                const remaining = await SuperAdmin.count({
                    where: {
                        id: { [Op.ne]: instance.id },
                        canManageSuperAdmins: true,
                        isActive: true,
                    },
                    transaction: options?.transaction,
                });
                if (remaining === 0) {
                    const err = new Error(
                        "Cannot delete the last active super admin with management rights."
                    );
                    err.code = "SUPER_ADMIN_LAST_MANAGER";
                    throw err;
                }
            },

            /* 🔴 REWRITTEN: same governance invariant for bulk
             * deletes. The old version misused where.id[Op.in]
             * (Op is a symbol → always undefined), producing an
             * incorrect survivor count and potentially letting
             * the last manager be removed via a complex where.
             *
             * New strategy:
             *   1. Resolve the concrete set of primary keys the
             *      where clause would delete (scoped SELECT).
             *   2. Exclude them and count remaining active
             *      managers.
             *   3. Refuse if the count drops to 0.
             * If step 1 throws (malformed where / unsafe shape),
             * the delete is refused outright.
             */
            async beforeBulkDestroy(options) {
                const where = options?.where || {};

                let targetedIds;
                try {
                    const rows = await SuperAdmin.unscoped().findAll({
                        where,
                        attributes: ["id"],
                        transaction: options?.transaction,
                    });
                    targetedIds = rows.map((r) => r.id);
                } catch (err) {
                    const guard = new Error(
                        "Bulk delete on SuperAdmin could not be analyzed safely; refusing to proceed."
                    );
                    guard.code = "SUPER_ADMIN_LAST_MANAGER";
                    guard.cause = err;
                    throw guard;
                }

                if (targetedIds.length === 0) return;

                const remaining = await SuperAdmin.count({
                    where: {
                        id: { [Op.notIn]: targetedIds },
                        canManageSuperAdmins: true,
                        isActive: true,
                    },
                    transaction: options?.transaction,
                });

                if (remaining === 0) {
                    const err = new Error(
                        "Cannot bulk-delete the last active super admin with management rights."
                    );
                    err.code = "SUPER_ADMIN_LAST_MANAGER";
                    throw err;
                }
            },
        },
    }
);

/* =========================================================
   SCOPES
========================================================= */

SuperAdmin.addScope("withPassword", {
    attributes: { include: ["passwordHash"] },
});

SuperAdmin.addScope("withMfaSecret", {
    attributes: { include: ["mfaSecretCiphertext"] },
});

SuperAdmin.addScope("withRecoveryKeyHash", {
    attributes: { include: ["recoveryKeyHash"] },
});

/* =========================================================
   INSTANCE METHODS
========================================================= */

SuperAdmin.prototype.verifyPassword = function verifyPassword(plain) {
    if (!this.passwordHash) return Promise.resolve(false);
    if (typeof plain !== "string") return Promise.resolve(false);
    if (Buffer.byteLength(plain, "utf8") > BCRYPT_MAX_INPUT_BYTES) {
        return Promise.resolve(false);
    }
    return bcrypt.compare(plain, this.passwordHash);
};

SuperAdmin.prototype.isLocked = function isLocked() {
    if (!this.lockedUntil) return false;
    return new Date(this.lockedUntil).getTime() > Date.now();
};

SuperAdmin.prototype.verifyRecoveryKey = function verifyRecoveryKey(plain) {
    if (!this.recoveryKeyHash) return Promise.resolve(false);
    if (typeof plain !== "string") return Promise.resolve(false);
    return bcrypt.compare(plain, this.recoveryKeyHash);
};

SuperAdmin.prototype.isIpAllowed = function isIpAllowed(ip) {
    if (this.ipAllowlist === null || this.ipAllowlist === undefined) {
        return true;
    }
    if (!Array.isArray(this.ipAllowlist) || this.ipAllowlist.length === 0) {
        return true;
    }
    if (typeof ip !== "string" || !ip.trim()) return false;
    return isIpInAllowlist(ip, this.ipAllowlist);
};

SuperAdmin.prototype.hasMfaSecretLoaded = function hasMfaSecretLoaded() {
    return Object.prototype.hasOwnProperty.call(
        this.dataValues || {},
        "mfaSecretCiphertext"
    );
};

SuperAdmin.prototype.requiresMfaSetup = function requiresMfaSetup() {
    if (this.mfaEnabled !== true) return true;
    if (!this.hasMfaSecretLoaded()) return false;
    return !this.mfaSecretCiphertext;
};

SuperAdmin.prototype.isMfaConfigured = function isMfaConfigured() {
    return this.mfaEnabled === true && !this.requiresMfaSetup();
};

SuperAdmin.prototype.isSuperAdmin = function isSuperAdmin() {
    return this.role === SUPER_ADMIN_ROLE;
};

SuperAdmin.prototype.canManage = function canManage() {
    return (
        this.canManageSuperAdmins === true &&
        this.isActive === true &&
        !this.isLocked()
    );
};

SuperAdmin.prototype.mustRotateRecoveryKey = function mustRotateRecoveryKey() {
    return this.recoveryKeyUsedAt !== null && this.recoveryKeyUsedAt !== undefined;
};

SuperAdmin.prototype.toPublicJSON = function toPublicJSON() {
    return {
        id: this.id,
        userId: this.userId,
        name: this.name,
        email: this.email,
        role: this.role,
        is_active: this.isActive,
        is_locked: this.isLocked(),
        failed_login_attempts: this.failedLoginAttempts,
        locked_until: this.lockedUntil ?? null,
        mfa_enabled: this.mfaEnabled,
        ip_allowlist: Array.isArray(this.ipAllowlist)
            ? [...this.ipAllowlist]
            : null,
        can_manage_super_admins: this.canManageSuperAdmins,
        privilege_escalation_count: this.privilegeEscalationCount,
        last_privilege_escalation_at: this.lastPrivilegeEscalationAt,
        recovery_key_used_at: this.recoveryKeyUsedAt,
        last_login_at: this.lastLoginAt,
        created_at:
            this.createdAt ??
            this.dataValues?.createdAt ??
            this.dataValues?.created_at ??
            null,
        updated_at:
            this.updatedAt ??
            this.dataValues?.updatedAt ??
            this.dataValues?.updated_at ??
            null,
    };
};

SuperAdmin.prototype.toJSON = function toJSON() {
    return this.toPublicJSON();
};

/* =========================================================
   IP MATCHING (pure functions, unit-testable)
========================================================= */

function normalizeIpString(ip) {
    if (typeof ip !== "string") return null;
    let v = ip.trim();
    if (!v) return null;
    if (v.startsWith("[") && v.endsWith("]")) v = v.slice(1, -1);
    if (v.startsWith("::ffff:")) v = v.slice(7);
    return v;
}

function ipv4ToBigInt(ip) {
    const parts = ip.split(".").map(Number);
    if (
        parts.length !== 4 ||
        parts.some((p) => !Number.isInteger(p) || p < 0 || p > 255)
    ) {
        return null;
    }
    return (
        (BigInt(parts[0]) << 24n) |
        (BigInt(parts[1]) << 16n) |
        (BigInt(parts[2]) << 8n) |
        BigInt(parts[3])
    );
}

function ipv6ToBuffer(ip) {
    if (typeof ip !== "string" || !ip.includes(":")) return null;
    let addr = ip;
    const parts = addr.split("::");
    if (parts.length > 2) return null;

    const toGroups = (chunk) =>
        chunk === "" ? [] : chunk.split(":");

    const left = toGroups(parts[0]);
    const right = parts.length === 2 ? toGroups(parts[1]) : [];
    const missing = 8 - (left.length + right.length);
    if (missing < 0) return null;
    if (parts.length === 1 && missing !== 0) return null;

    const groups = [
        ...left,
        ...Array(missing).fill("0"),
        ...right,
    ];

    if (groups.length !== 8) return null;

    const buf = Buffer.alloc(16);
    for (let i = 0; i < 8; i++) {
        const g = groups[i];
        if (!/^[0-9a-fA-F]{1,4}$/.test(g)) return null;
        const v = parseInt(g, 16);
        buf[i * 2] = (v >> 8) & 0xff;
        buf[i * 2 + 1] = v & 0xff;
    }
    return buf;
}

function bufferHasPrefix(buf, baseBuf, prefixBits) {
    const fullBytes = Math.floor(prefixBits / 8);
    const remBits = prefixBits % 8;
    for (let i = 0; i < fullBytes; i++) {
        if (buf[i] !== baseBuf[i]) return false;
    }
    if (remBits === 0) return true;
    const mask = (0xff << (8 - remBits)) & 0xff;
    return (buf[fullBytes] & mask) === (baseBuf[fullBytes] & mask);
}

function isIpInAllowlist(rawIp, allowlist) {
    if (!Array.isArray(allowlist)) return false;
    if (allowlist.length === 0) return true;

    const ip = normalizeIpString(rawIp);
    if (!ip) return false;

    const ipIsV4 = !ip.includes(":");
    const ipV4Int = ipIsV4 ? ipv4ToBigInt(ip) : null;
    const ipV6Buf = ipIsV4 ? null : ipv6ToBuffer(ip);
    if (ipIsV4 && ipV4Int === null) return false;
    if (!ipIsV4 && ipV6Buf === null) return false;

    for (const entry of allowlist) {
        if (typeof entry !== "string") continue;
        const trimmed = entry.trim();
        const slash = trimmed.lastIndexOf("/");
        if (slash < 0) continue;
        const base = trimmed.slice(0, slash);
        const prefix = Number(trimmed.slice(slash + 1));
        if (!Number.isInteger(prefix) || prefix < 0) continue;

        const baseNormalized = normalizeIpString(base);
        if (!baseNormalized) continue;

        if (ipIsV4 && !baseNormalized.includes(":")) {
            if (prefix > 32) continue;
            const baseInt = ipv4ToBigInt(baseNormalized);
            if (baseInt === null) continue;
            const mask =
                prefix === 0
                    ? 0n
                    : ((1n << 32n) - 1n) ^ ((1n << BigInt(32 - prefix)) - 1n);
            if ((baseInt & mask) === (ipV4Int & mask)) return true;
            continue;
        }

        if (!ipIsV4 && baseNormalized.includes(":")) {
            if (prefix > 128) continue;
            const baseBuf = ipv6ToBuffer(baseNormalized);
            if (baseBuf === null) continue;
            if (bufferHasPrefix(ipV6Buf, baseBuf, prefix)) return true;
            continue;
        }
    }

    return false;
}

/* =========================================================
   STATIC CONSTANTS
========================================================= */

SuperAdmin.SUPER_ADMIN_ROLE = SUPER_ADMIN_ROLE;
SuperAdmin.MAX_FAILED_ATTEMPTS = MAX_FAILED_ATTEMPTS;
SuperAdmin.LOCK_DURATION_MS = LOCK_DURATION_MS;
SuperAdmin.LIMITS = LIMITS;
SuperAdmin.PASSWORD_POLICY = PASSWORD_POLICY;
SuperAdmin.BCRYPT_ROUNDS = BCRYPT_ROUNDS;
SuperAdmin.BCRYPT_MAX_INPUT_BYTES = BCRYPT_MAX_INPUT_BYTES;
SuperAdmin.CLOCK_SKEW_MS = CLOCK_SKEW_MS;
SuperAdmin.MFA_CIPHERTEXT_MIN_BYTES = MFA_CIPHERTEXT_MIN_BYTES;
SuperAdmin.MFA_CIPHERTEXT_MAX_BYTES = MFA_CIPHERTEXT_MAX_BYTES;
SuperAdmin.isIpInAllowlist = isIpInAllowlist;
SuperAdmin.RECOVERY_KEY_HASH_LENGTH = RECOVERY_KEY_HASH_LENGTH;
SuperAdmin.assertPasswordPolicy = assertPasswordPolicy;

/* =========================================================
   STATIC HELPERS — hashing
========================================================= */

SuperAdmin.hashPassword = async function hashPassword(plain) {
    if (typeof plain !== "string") {
        const err = new Error("Password must be a string.");
        err.code = "SUPER_ADMIN_INVALID_INPUT";
        throw err;
    }
    if (plain.length === 0) {
        const err = new Error("Password cannot be empty.");
        err.code = "SUPER_ADMIN_INVALID_INPUT";
        throw err;
    }
    if (Buffer.byteLength(plain, "utf8") > BCRYPT_MAX_INPUT_BYTES) {
        const err = new Error(
            `Password cannot exceed ${BCRYPT_MAX_INPUT_BYTES} bytes.`
        );
        err.code = "SUPER_ADMIN_WEAK_PASSWORD";
        throw err;
    }
    return bcrypt.hash(plain, BCRYPT_ROUNDS);
};

SuperAdmin.hashPasswordStrict = async function hashPasswordStrict(plain) {
    assertPasswordPolicy(plain);
    return bcrypt.hash(String(plain), BCRYPT_ROUNDS);
};

SuperAdmin.verifyPasswordHash = function verifyPasswordHash(plain, hash) {
    if (typeof plain !== "string" || typeof hash !== "string") {
        return Promise.resolve(false);
    }
    if (Buffer.byteLength(plain, "utf8") > BCRYPT_MAX_INPUT_BYTES) {
        return Promise.resolve(false);
    }
    return bcrypt.compare(plain, hash);
};

/* =========================================================
   STATIC HELPERS — recovery key
========================================================= */

SuperAdmin.generateRecoveryKey = generateRecoveryKey;

SuperAdmin.hashRecoveryKey = async function hashRecoveryKey(plain) {
    if (typeof plain !== "string" || !plain.trim()) {
        const err = new Error("Recovery key must be a non-empty string.");
        err.code = "SUPER_ADMIN_INVALID_INPUT";
        throw err;
    }
    return bcrypt.hash(plain, BCRYPT_ROUNDS);
};

/* =========================================================
   Lazy model lookup — uses sequelize.models, no require()
========================================================= */

function getModels() {
    return {
        Admin: sequelize.models.Admin || null,
        Moderator: sequelize.models.Moderator || null,
    };
}

/* =========================================================
   nextUserId()
========================================================= */

SuperAdmin.nextUserId = async function nextUserId() {
    const { Admin, Moderator } = getModels();

    const [adminMaxRaw, moderatorMaxRaw, superAdminMaxRaw] = await Promise.all([
        Admin ? Admin.unscoped().max("userId") : null,
        Moderator ? Moderator.unscoped().max("userId") : null,
        SuperAdmin.unscoped().max("userId"),
    ]);

    const adminMax = Number(adminMaxRaw) || 0;
    const moderatorMax = Number(moderatorMaxRaw) || 0;
    const superAdminMax = Number(superAdminMaxRaw) || 0;

    const max = Math.max(adminMax, moderatorMax, superAdminMax);
    const next = max > 0 ? max + 1 : 1;

    if (next > LIMITS.userId.max) {
        const err = new Error("Super admin userId space exhausted.");
        err.code = "SUPER_ADMIN_USER_ID_EXHAUSTED";
        throw err;
    }

    return next;
};

/* =========================================================
   createWithPassword()
========================================================= */

SuperAdmin.createWithPassword = async function createWithPassword({
    name,
    email,
    password,
    mfaSecretCiphertext = null,
    mfaEnabled = false,
    ipAllowlist = null,
    canManageSuperAdmins = false,
    isActive = true,
    userId,
    generateRecoveryKey: shouldGenerateRecoveryKey = true,
}) {
    if (!name || !email || !password) {
        const err = new Error("name, email and password are required.");
        err.code = "SUPER_ADMIN_INVALID_INPUT";
        throw err;
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    if (!EMAIL_SHAPE_REGEX.test(normalizedEmail)) {
        const err = new Error("email must be a valid address.");
        err.code = "SUPER_ADMIN_INVALID_INPUT";
        throw err;
    }

    assertPasswordPolicy(password);

    const mfaEnabledBool = coerceBoolean(mfaEnabled);
    const isActiveBool = coerceBoolean(isActive);
    const canManageBool = coerceBoolean(canManageSuperAdmins);

    if (mfaEnabledBool && !mfaSecretCiphertext) {
        const err = new Error(
            "mfaSecretCiphertext is required when mfaEnabled is true."
        );
        err.code = "SUPER_ADMIN_INVALID_INPUT";
        throw err;
    }

    if (mfaSecretCiphertext !== null && mfaSecretCiphertext !== undefined) {
        if (typeof mfaSecretCiphertext !== "string") {
            const err = new Error(
                "mfaSecretCiphertext must be a base64 string or null."
            );
            err.code = "SUPER_ADMIN_INVALID_INPUT";
            throw err;
        }
        if (!isStrictBase64(mfaSecretCiphertext)) {
            const err = new Error(
                "mfaSecretCiphertext must be valid base64."
            );
            err.code = "SUPER_ADMIN_INVALID_INPUT";
            throw err;
        }
        const bytes = Buffer.from(mfaSecretCiphertext, "base64");
        if (
            bytes.length < MFA_CIPHERTEXT_MIN_BYTES ||
            bytes.length > MFA_CIPHERTEXT_MAX_BYTES
        ) {
            const err = new Error(
                `mfaSecretCiphertext must be between ${MFA_CIPHERTEXT_MIN_BYTES} and ${MFA_CIPHERTEXT_MAX_BYTES} bytes.`
            );
            err.code = "SUPER_ADMIN_INVALID_INPUT";
            throw err;
        }
    }

    let normalizedAllowlist = null;
    if (ipAllowlist !== null && ipAllowlist !== undefined) {
        if (!Array.isArray(ipAllowlist)) {
            const err = new Error(
                "ipAllowlist must be an array of CIDR strings or null."
            );
            err.code = "SUPER_ADMIN_INVALID_INPUT";
            throw err;
        }
        const deduped = [];
        const seen = new Set();
        for (const entry of ipAllowlist) {
            if (!isValidCidr(entry)) {
                const err = new Error(`Invalid CIDR entry: ${entry}.`);
                err.code = "SUPER_ADMIN_INVALID_INPUT";
                throw err;
            }
            if (!seen.has(entry)) {
                seen.add(entry);
                deduped.push(entry);
            }
        }
        normalizedAllowlist = deduped.length === 0 ? null : deduped;
    }

    const hasExplicitUserId =
        userId !== undefined && userId !== null && userId !== "";

    let resolvedUserId;
    if (hasExplicitUserId) {
        const n = Number(userId);
        if (
            !Number.isInteger(n) ||
            n < LIMITS.userId.min ||
            n > LIMITS.userId.max
        ) {
            const err = new Error(
                `userId must be an integer between ${LIMITS.userId.min} and ${LIMITS.userId.max}.`
            );
            err.code = "SUPER_ADMIN_INVALID_INPUT";
            throw err;
        }
        resolvedUserId = n;
    } else {
        resolvedUserId = await SuperAdmin.nextUserId();
    }

    const passwordHash = await SuperAdmin.hashPassword(password);

    let plaintextRecoveryKey = null;
    let recoveryKeyHash = null;

    if (shouldGenerateRecoveryKey) {
        plaintextRecoveryKey = generateRecoveryKey();
        recoveryKeyHash = await SuperAdmin.hashRecoveryKey(
            plaintextRecoveryKey
        );
    }

    const payload = {
        userId: resolvedUserId,
        role: SUPER_ADMIN_ROLE,
        name: String(name).trim(),
        email: normalizedEmail,
        passwordHash,
        mfaEnabled: mfaEnabledBool,
        mfaSecretCiphertext: mfaSecretCiphertext || null,
        ipAllowlist: normalizedAllowlist,
        canManageSuperAdmins: canManageBool,
        isActive: isActiveBool,
        recoveryKeyHash,
        privilegeEscalationCount: 0,
    };

    const MAX_RETRIES = hasExplicitUserId ? 0 : 5;
    let lastErr;

    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
        try {
            const created = await SuperAdmin.create(payload);
            return { superAdmin: created, plaintextRecoveryKey };
        } catch (err) {
            lastErr = err;

            if (!isUniqueConstraintError(err)) {
                if (err?.name === "SequelizeValidationError") {
                    const normalized = new Error(
                        err.errors?.[0]?.message || "Invalid super-admin data."
                    );
                    normalized.code = "SUPER_ADMIN_VALIDATION_ERROR";
                    normalized.errors =
                        err.errors?.map((e) => ({
                            field: e.path,
                            message: e.message,
                        })) || [];
                    throw normalized;
                }
                throw err;
            }

            if (hasExplicitUserId) {
                const normalized = new Error(
                    "A super-admin with this userId or email already exists."
                );
                normalized.code = "SUPER_ADMIN_CONFLICT";
                normalized.cause = err;
                throw normalized;
            }

            const fields = uniqueConstraintFields(err);
            const isUserIdConflict =
                fields.size === 0 ||
                fields.has("user_id") ||
                fields.has("userId") ||
                [...fields].some((f) => /user_id/i.test(f));

            if (!isUserIdConflict) {
                const normalized = new Error(
                    "A super-admin with this email already exists."
                );
                normalized.code = "SUPER_ADMIN_CONFLICT";
                normalized.cause = err;
                throw normalized;
            }

            if (attempt === MAX_RETRIES) throw err;

            const bumped = Number(payload.userId) + 1;

            let observedMax = 0;
            try {
                const { Admin, Moderator } = getModels();
                const [aMax, mMax, sMax] = await Promise.all([
                    Admin ? Admin.unscoped().max("userId") : null,
                    Moderator ? Moderator.unscoped().max("userId") : null,
                    SuperAdmin.unscoped().max("userId"),
                ]);
                observedMax = Math.max(
                    Number(aMax) || 0,
                    Number(mMax) || 0,
                    Number(sMax) || 0
                );
            } catch {
                /* non-fatal */
            }

            const nextCandidate = Math.max(bumped, observedMax + 1);

            if (nextCandidate > LIMITS.userId.max) {
                const ex = new Error("Super admin userId space exhausted.");
                ex.code = "SUPER_ADMIN_USER_ID_EXHAUSTED";
                throw ex;
            }
            payload.userId = nextCandidate;
        }
    }

    throw lastErr;
};

/* =========================================================
   findForAuth() / findForRecovery() / findForMfa() / findByEmail()
========================================================= */

SuperAdmin.findForAuth = function findForAuth(input) {
    const email =
        typeof input === "string"
            ? input
            : input && typeof input === "object"
            ? input.email
            : null;

    if (typeof email !== "string" || !email.trim()) {
        return Promise.resolve(null);
    }

    return SuperAdmin.unscoped().findOne({
        where: { email: email.trim().toLowerCase() },
        attributes: {
            include: ["passwordHash", "mfaSecretCiphertext"],
        },
    });
};

SuperAdmin.findForRecovery = function findForRecovery(input) {
    const email =
        typeof input === "string"
            ? input
            : input && typeof input === "object"
            ? input.email
            : null;

    if (typeof email !== "string" || !email.trim()) {
        return Promise.resolve(null);
    }

    return SuperAdmin.unscoped().findOne({
        where: { email: email.trim().toLowerCase() },
        attributes: { include: ["recoveryKeyHash"] },
    });
};

SuperAdmin.findForMfa = function findForMfa(input) {
    const email =
        typeof input === "string"
            ? input
            : input && typeof input === "object"
            ? input.email
            : null;

    if (typeof email !== "string" || !email.trim()) {
        return Promise.resolve(null);
    }

    return SuperAdmin.unscoped().findOne({
        where: { email: email.trim().toLowerCase() },
        attributes: { include: ["mfaSecretCiphertext"] },
    });
};

SuperAdmin.findByEmail = function findByEmail(email) {
    if (typeof email !== "string" || !email.trim()) {
        return Promise.resolve(null);
    }
    return SuperAdmin.findOne({
        where: { email: email.trim().toLowerCase() },
    });
};

SuperAdmin.findByUserId = function findByUserId(userId) {
    const n = Number(userId);
    if (!Number.isInteger(n) || n < LIMITS.userId.min) {
        return Promise.resolve(null);
    }
    return SuperAdmin.findOne({ where: { userId: n } });
};

/* =========================================================
   Lockout helpers
========================================================= */

SuperAdmin.prototype.registerFailedLogin =
    async function registerFailedLogin({ extendActiveLock = false } = {}) {
        const current = Number.isFinite(this.failedLoginAttempts)
            ? this.failedLoginAttempts
            : 0;

        this.failedLoginAttempts = Math.min(
            current + 1,
            MAX_FAILED_ATTEMPTS
        );

        const alreadyLocked = this.isLocked();

        if (
            (!alreadyLocked &&
                this.failedLoginAttempts >= MAX_FAILED_ATTEMPTS) ||
            (alreadyLocked && extendActiveLock)
        ) {
            this.lockedUntil = new Date(Date.now() + LOCK_DURATION_MS);
        }

        await this.save({
            fields: ["failedLoginAttempts", "lockedUntil"],
        });
        return this;
    };

SuperAdmin.prototype.registerSuccessfulLogin =
    async function registerSuccessfulLogin() {
        this.failedLoginAttempts = 0;
        this.lockedUntil = null;
        this.lastLoginAt = new Date();
        await this.save({
            fields: [
                "failedLoginAttempts",
                "lockedUntil",
                "lastLoginAt",
            ],
        });
        return this;
    };

/* =========================================================
   MFA enrollment helpers
========================================================= */

SuperAdmin.prototype.setMfaSecretCiphertext =
    async function setMfaSecretCiphertext(ciphertext) {
        if (typeof ciphertext !== "string" || !ciphertext) {
            const err = new Error("MFA ciphertext is required.");
            err.code = "SUPER_ADMIN_INVALID_INPUT";
            throw err;
        }
        if (!isStrictBase64(ciphertext)) {
            const err = new Error("MFA ciphertext must be valid base64.");
            err.code = "SUPER_ADMIN_INVALID_INPUT";
            throw err;
        }
        const bytes = Buffer.from(ciphertext, "base64");
        if (
            bytes.length < MFA_CIPHERTEXT_MIN_BYTES ||
            bytes.length > MFA_CIPHERTEXT_MAX_BYTES
        ) {
            const err = new Error(
                `MFA ciphertext must be between ${MFA_CIPHERTEXT_MIN_BYTES} and ${MFA_CIPHERTEXT_MAX_BYTES} bytes.`
            );
            err.code = "SUPER_ADMIN_INVALID_INPUT";
            throw err;
        }
        this.mfaSecretCiphertext = ciphertext;
        await this.save({ fields: ["mfaSecretCiphertext"] });
        return this;
    };

SuperAdmin.prototype.markMfaEnrolled =
    async function markMfaEnrolled() {
        if (!this.mfaSecretCiphertext) {
            const err = new Error(
                "Cannot enable MFA: no secret ciphertext is set on this row. " +
                    "Load the instance with the `withMfaSecret` scope first."
            );
            err.code = "SUPER_ADMIN_INVALID_INPUT";
            throw err;
        }
        this.mfaEnabled = true;
        await this.save({ fields: ["mfaEnabled"] });
        return this;
    };

SuperAdmin.prototype.disableMfa =
    async function disableMfa() {
        this.mfaEnabled = false;
        this.mfaSecretCiphertext = null;
        this.recoveryKeyUsedAt = null;
        await this.save({
            fields: ["mfaEnabled", "mfaSecretCiphertext", "recoveryKeyUsedAt"],
        });
        return this;
    };

SuperAdmin.prototype.resetMfa =
    async function resetMfa() {
        return this.disableMfa();
    };

/* =========================================================
   IP allowlist helper
========================================================= */

SuperAdmin.prototype.setIpAllowlist =
    async function setIpAllowlist(list) {
        if (list === null || list === undefined) {
            this.ipAllowlist = null;
            await this.save({ fields: ["ipAllowlist"] });
            return this;
        }
        if (!Array.isArray(list)) {
            const err = new Error(
                "ipAllowlist must be an array of CIDR strings or null."
            );
            err.code = "SUPER_ADMIN_INVALID_INPUT";
            throw err;
        }
        const deduped = [];
        const seen = new Set();
        for (const entry of list) {
            if (!isValidCidr(entry)) {
                const err = new Error(`Invalid CIDR entry: ${entry}.`);
                err.code = "SUPER_ADMIN_INVALID_INPUT";
                throw err;
            }
            if (!seen.has(entry)) {
                seen.add(entry);
                deduped.push(entry);
            }
        }
        this.ipAllowlist = deduped.length === 0 ? null : deduped;
        await this.save({ fields: ["ipAllowlist"] });
        return this;
    };

/* =========================================================
   Active-state helper
========================================================= */

SuperAdmin.prototype.setActive = async function setActive(active) {
    this.isActive = coerceBoolean(active);
    await this.save({ fields: ["isActive"] });
    return this;
};

/* =========================================================
   Privilege escalation tracking
========================================================= */

SuperAdmin.prototype.recordPrivilegeEscalation =
    async function recordPrivilegeEscalation() {
        const current = Number.isFinite(this.privilegeEscalationCount)
            ? this.privilegeEscalationCount
            : 0;

        this.privilegeEscalationCount = Math.min(
            current + 1,
            LIMITS.privilegeEscalationCount.max
        );
        this.lastPrivilegeEscalationAt = new Date();

        await this.save({
            fields: [
                "privilegeEscalationCount",
                "lastPrivilegeEscalationAt",
            ],
        });
        return this;
    };

/* =========================================================
   Recovery key rotation
========================================================= */

SuperAdmin.prototype.rotateRecoveryKey = async function rotateRecoveryKey() {
    const plaintext = generateRecoveryKey();
    this.recoveryKeyHash = await SuperAdmin.hashRecoveryKey(plaintext);
    this.recoveryKeyUsedAt = null;
    await this.save({
        fields: ["recoveryKeyHash", "recoveryKeyUsedAt"],
    });
    return plaintext;
};

SuperAdmin.prototype.markRecoveryKeyUsed =
    async function markRecoveryKeyUsed() {
        this.recoveryKeyUsedAt = new Date();
        await this.save({ fields: ["recoveryKeyUsedAt"] });
        return this;
    };

SuperAdmin.prototype.clearRecoveryKeyUsed =
    async function clearRecoveryKeyUsed() {
        this.recoveryKeyUsedAt = null;
        await this.save({ fields: ["recoveryKeyUsedAt"] });
        return this;
    };

/* =========================================================
   Governance helpers
========================================================= */

SuperAdmin.countCanManage = function countCanManage({ transaction } = {}) {
    return SuperAdmin.count({
        where: { canManageSuperAdmins: true, isActive: true },
        transaction,
    });
};

SuperAdmin.countActive = function countActive({ transaction } = {}) {
    return SuperAdmin.count({
        where: { isActive: true },
        transaction,
    });
};

SuperAdmin.listActive = function listActive({ transaction } = {}) {
    return SuperAdmin.findAll({
        where: { isActive: true },
        order: [["createdAt", "ASC"]],
        transaction,
    });
};

SuperAdmin.hasLastManager = async function hasLastManager({
    excludeId = null,
    transaction,
} = {}) {
    const where = { canManageSuperAdmins: true, isActive: true };
    if (excludeId) where.id = { [Op.ne]: excludeId };
    const n = await SuperAdmin.count({ where, transaction });
    return n > 0;
};

/* =========================================================
   Dashboard pagination helper
========================================================= */

SuperAdmin.paginate = function paginate({
    isActive = null,
    canManageSuperAdmins = null,
    search = null,
    limit = 50,
    offset = 0,
    order = [["createdAt", "DESC"]],
} = {}) {
    const where = {};
    if (isActive !== null && isActive !== undefined) {
        where.isActive = coerceBoolean(isActive);
    }
    if (canManageSuperAdmins !== null && canManageSuperAdmins !== undefined) {
        where.canManageSuperAdmins = coerceBoolean(canManageSuperAdmins);
    }
    if (typeof search === "string" && search.trim()) {
        const like = `%${search.trim().toLowerCase()}%`;
        where[Op.or] = [
            { name: { [Op.iLike]: like } },
            { email: { [Op.iLike]: like } },
        ];
    }

    const safeOrder = Array.isArray(order) && order.length > 0
        ? order
        : [["createdAt", "DESC"]];

    return SuperAdmin.findAndCountAll({
        where,
        order: safeOrder,
        limit: Math.min(Math.max(Number(limit) || 50, 1), 500),
        offset: Math.max(Number(offset) || 0, 0),
    });
};

/* =========================================================
   Unlock / cleanup helpers
========================================================= */

SuperAdmin.prototype.unlock = async function unlock() {
    this.lockedUntil = null;
    this.failedLoginAttempts = 0;
    await this.save({
        fields: ["lockedUntil", "failedLoginAttempts"],
    });
    return this;
};

SuperAdmin.unlockExpired = function unlockExpired() {
    return SuperAdmin.update(
        { lockedUntil: null, failedLoginAttempts: 0 },
        {
            where: {
                lockedUntil: { [Op.ne]: null, [Op.lte]: new Date() },
            },
        }
    );
};

/* =========================================================
   SEED
========================================================= */

SuperAdmin.seedDefaultSuperAdmin = async function seedDefaultSuperAdmin() {
    const email = String(
        process.env.SUPER_ADMIN_SEED_EMAIL || "superadmin@sjr-crownia.local"
    )
        .trim()
        .toLowerCase();

    const usedDefaultPassword = !process.env.SUPER_ADMIN_SEED_PASSWORD;
    const password = process.env.SUPER_ADMIN_SEED_PASSWORD || "ChangeMe!123";

    if (usedDefaultPassword && process.env.NODE_ENV === "production") {
        throw new Error(
            "[SuperAdmin.seedDefaultSuperAdmin] Refusing to seed with the default password in production. Set SUPER_ADMIN_SEED_PASSWORD."
        );
    }

    const existing = await SuperAdmin.findOne({ where: { email } });
    if (existing) return null;

    const { Admin } = getModels();
    if (Admin) {
        const conflict = await Admin.findOne({ where: { email } });
        if (conflict) {
            const err = new Error(
                `An admin already exists with the seed email ${email}. Refusing to seed a super-admin with the same email.`
            );
            err.code = "SUPER_ADMIN_SEED_EMAIL_CONFLICT";
            throw err;
        }
    }

    if (usedDefaultPassword) {
        // eslint-disable-next-line no-console
        console.warn(
            "[SuperAdmin.seedDefaultSuperAdmin] SUPER_ADMIN_SEED_PASSWORD is not set — using the default. Change it and rotate the recovery key before exposing this environment."
        );
    }

    try {
        const { superAdmin, plaintextRecoveryKey } =
            await SuperAdmin.createWithPassword({
                name: "Root Super Admin",
                email,
                password,
                mfaEnabled: false,
                ipAllowlist: null,
                canManageSuperAdmins: true,
                isActive: true,
                generateRecoveryKey: true,
            });

        const outPath = process.env.SUPER_ADMIN_SEED_RECOVERY_KEY_OUT;
        if (outPath && process.env.NODE_ENV === "production") {
            try {
                const fs = require("fs");
                fs.writeFileSync(
                    outPath,
                    `${email}\n${plaintextRecoveryKey}\n`,
                    { mode: 0o600, flag: "w" }
                );
            } catch (writeErr) {
                // eslint-disable-next-line no-console
                console.error(
                    "[SuperAdmin.seedDefaultSuperAdmin] failed to write recovery key file:",
                    writeErr?.message
                );
            }
        } else if (process.env.NODE_ENV !== "production") {
            // eslint-disable-next-line no-console
            console.warn(
                "===========================================================\n" +
                    "SUPER-ADMIN SEEDED — SAVE THIS RECOVERY KEY NOW\n" +
                    "Email:        " + email + "\n" +
                    "Recovery key: " + plaintextRecoveryKey + "\n" +
                    "MFA is DISABLED. The next step is MFA enrollment:\n" +
                    "  1. POST /api/super-admin/auth/login with the seed password\n" +
                    "  2. Use the returned mfa_pending_token against\n" +
                    "     POST /api/super-admin/auth/mfa/enroll\n" +
                    "  3. Scan the otpauth_url in an authenticator app\n" +
                    "  4. POST /api/super-admin/auth/mfa/confirm with a code\n" +
                    "Until enrollment is complete, every protected route\n" +
                    "will 403 with SUPER_ADMIN_MFA_NOT_CONFIGURED.\n" +
                    "==========================================================="
            );
        }

        return superAdmin.toPublicJSON();
    } catch (err) {
        if (
            isUniqueConstraintError(err) ||
            err?.code === "SUPER_ADMIN_CONFLICT"
        ) {
            return null;
        }
        throw err;
    }
};

/* =========================================================
   ASSOCIATIONS
   ---------------------------------------------------------
   ✅ FIX: added `constraints: false` to the hasMany side.
   This is what SuperAdminAuditLog.js warned about — without
   it Sequelize creates a DB-level FK whose CASCADE touches
   audit rows before their immutability hooks can refuse,
   and emits the boot warning:

     ⚠️ SuperAdmin → SuperAdminAuditLog association "auditLogs"
        was not created with constraints: false.

   With constraints:false on BOTH sides, no FK is created,
   so the audit table stays append-only and boot is quiet.
========================================================= */

SuperAdmin.associate = function associate(models) {
    if (!models || !models.SuperAdminAuditLog) {
        return;
    }

    if (SuperAdmin.associations && SuperAdmin.associations.auditLogs) {
        return;
    }

    SuperAdmin.hasMany(models.SuperAdminAuditLog, {
        foreignKey: "superAdminId",
        sourceKey: "id",
        as: "auditLogs",
        onDelete: "SET NULL",
        onUpdate: "CASCADE",
        constraints: false,   // 🔴 FIX — matches the belongsTo side
    });
};

/* =========================================================
   EXPORT
========================================================= */

module.exports = SuperAdmin;
module.exports.SUPER_ADMIN_ROLE = SUPER_ADMIN_ROLE;
module.exports.SUPER_ADMIN_LIMITS = LIMITS;
module.exports.PASSWORD_POLICY = PASSWORD_POLICY;
module.exports.MAX_FAILED_ATTEMPTS = MAX_FAILED_ATTEMPTS;
module.exports.LOCK_DURATION_MS = LOCK_DURATION_MS;
module.exports.BCRYPT_ROUNDS = BCRYPT_ROUNDS;
module.exports.generateRecoveryKey = generateRecoveryKey;
module.exports.isIpInAllowlist = isIpInAllowlist;
module.exports.assertPasswordPolicy = assertPasswordPolicy;