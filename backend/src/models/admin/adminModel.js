"use strict";

/* =========================================================
   SJR CROWNIA
   ADMIN MODEL (SEQUELIZE)

   FILE:
   src/models/admin/adminModel.js
   ========================================================= */

const { DataTypes, Op } = require("sequelize");
const bcrypt = require("bcrypt");

const { sequelize } = require("../../config/db");

/* =========================================================
   ROLES
========================================================= */

const ADMIN_ROLES = Object.freeze({
    SUPER_ADMIN: "super_admin",
    ADMIN: "admin",
    MODERATOR: "moderator",
});

const ALL_ADMIN_ROLES = Object.freeze(Object.values(ADMIN_ROLES));

/* =========================================================
   CONFIGURATION (env-tunable)
========================================================= */

const MAX_FAILED_ATTEMPTS = positiveIntFromEnv(
    "ADMIN_MAX_FAILED_ATTEMPTS",
    8
);

const LOCK_DURATION_MS = positiveIntFromEnv(
    "ADMIN_LOCK_DURATION_MS",
    15 * 60 * 1000
);

const BCRYPT_ROUNDS = clamp(
    positiveIntFromEnv("BCRYPT_ROUNDS", 12),
    10,
    15
);

const BCRYPT_MAX_INPUT_BYTES = 72;
const CLOCK_SKEW_MS = 5000;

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
    userId: { min: 1, max: 2147483647 }, // signed INT4 max
});

/* =========================================================
   PASSWORD POLICY
========================================================= */

const PASSWORD_POLICY = Object.freeze({
    MIN_LENGTH: LIMITS.password.min,
    MAX_LENGTH: LIMITS.password.max,
    REQUIRE_UPPERCASE: false,
    REQUIRE_LOWERCASE: true,
    REQUIRE_NUMBER: true,
    REQUIRE_SYMBOL: true,
});

function makeWeakPasswordError(message) {
    const err = new Error(message);
    err.code = "ADMIN_WEAK_PASSWORD";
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

    if (
        PASSWORD_POLICY.REQUIRE_SYMBOL &&
        !/[^A-Za-z0-9]/.test(pwd)
    ) {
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
    if (typeof value === "object") return null; // NEW: reject objects/arrays
    const str = String(value).trim();
    if (!str) return null;
    return str.length > max ? str.slice(0, max) : str;
}

/* NEW: consistent boolean coercion — "false"/"0"/0 must NOT
   become true. Matches Moderator/SuperAdmin. */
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
    return cost >= 4 && cost <= 31;
}

const EMAIL_SHAPE_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/* Narrow match — no more bare SQLITE_CONSTRAINT. */
function isUniqueConstraintError(err) {
    if (!err) return false;
    const sqliteCodes = new Set([
        "SQLITE_CONSTRAINT_UNIQUE",
        "SQLITE_CONSTRAINT_PRIMARYKEY",
    ]);
    return Boolean(
        err.name === "SequelizeUniqueConstraintError" ||
            err.parent?.code === "23505" || // Postgres
            err.parent?.errno === 1062 || // MySQL
            sqliteCodes.has(err.original?.code)
    );
}

/* Handle both array- and object-form `err.fields`. */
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
   SIBLING MODEL LOOKUP (lazy, no circular require)
========================================================= */

function getSiblingModels() {
    return {
        Moderator: sequelize.models.Moderator || null,
        SuperAdmin: sequelize.models.SuperAdmin || null,
    };
}

/* =========================================================
   MODEL
========================================================= */

const Admin = sequelize.define(
    "Admin",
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

        name: {
            type: DataTypes.STRING(LIMITS.name.max),
            allowNull: false,
            set(value) {
                this.setDataValue(
                    "name",
                    sanitizeString(value, LIMITS.name.max)
                );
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

        role: {
            type: DataTypes.ENUM(...ALL_ADMIN_ROLES),
            allowNull: false,
            defaultValue: ADMIN_ROLES.ADMIN,
            validate: {
                notNull: { msg: "role is required." },
                isIn: {
                    args: [ALL_ADMIN_ROLES],
                    msg: `role must be one of: ${ALL_ADMIN_ROLES.join(", ")}.`,
                },
            },
        },

        isActive: {
            type: DataTypes.BOOLEAN,
            allowNull: false,
            defaultValue: true,
            field: "is_active",
            // FIX: coerce so "false" doesn't become true.
            set(value) {
                this.setDataValue("isActive", coerceBoolean(value));
            },
            validate: {
                notNull: { msg: "isActive is required." },
                isBooleanLike(value) {
                    if (
                        typeof value !== "boolean" &&
                        value !== 0 &&
                        value !== 1
                    ) {
                        throw new Error("isActive must be a boolean.");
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
        modelName: "Admin",
        tableName: "admins",
        timestamps: true,
        underscored: true,

        /* FIX: proper default scope. addScope("defaultScope", ...)
           does NOT override the default — it just adds a named
           scope. passwordHash was leaking in every query. */
        defaultScope: {
            attributes: { exclude: ["passwordHash"] },
        },

        indexes: [
            { unique: true, fields: ["email"] },
            { unique: true, fields: ["user_id"] },
            { fields: ["role"] },
            { fields: ["is_active"] },
            { fields: ["locked_until"] }, // NEW: cleanup queries
        ],

        validate: {
            lockedUntilConsistency() {
                if (this.lockedUntil === null || this.lockedUntil === undefined) {
                    return;
                }
                if (!this.changed("lockedUntil")) return;
                if (
                    new Date(this.lockedUntil).getTime() <=
                    Date.now() - CLOCK_SKEW_MS
                ) {
                    throw new Error("lockedUntil must be in the future when set.");
                }
            },

            lastLoginConsistency() {
                if (this.lastLoginAt === null || this.lastLoginAt === undefined) {
                    return;
                }
                if (!this.changed("lastLoginAt")) return;
                if (
                    new Date(this.lastLoginAt).getTime() >
                    Date.now() + CLOCK_SKEW_MS
                ) {
                    throw new Error("lastLoginAt cannot be in the future.");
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
                        Math.max(
                            Math.trunc(n),
                            LIMITS.failedLoginAttempts.min
                        ),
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
            },
        },
    }
);

/* =========================================================
   SCOPES
   ---------------------------------------------------------
   defaultScope is set in define(). `withPassword` is added.
========================================================= */

Admin.addScope("withPassword", {
    attributes: { include: ["passwordHash"] },
});

/* =========================================================
   INSTANCE METHODS
========================================================= */

Admin.prototype.verifyPassword = function verifyPassword(plain) {
    if (!this.passwordHash) return Promise.resolve(false);
    if (typeof plain !== "string") return Promise.resolve(false);
    if (Buffer.byteLength(plain, "utf8") > BCRYPT_MAX_INPUT_BYTES) {
        return Promise.resolve(false);
    }
    return bcrypt.compare(plain, this.passwordHash);
};

Admin.prototype.isLocked = function isLocked() {
    if (!this.lockedUntil) return false;
    return new Date(this.lockedUntil).getTime() > Date.now();
};

Admin.prototype.toPublicJSON = function toPublicJSON() {
    return {
        id: this.id,
        userId: this.userId,
        name: this.name,
        email: this.email,
        role: this.role,
        is_active: this.isActive,
        is_locked: this.isLocked(),
        last_login_at: this.lastLoginAt,
        created_at: this.createdAt ?? this.dataValues?.created_at ?? null,
        updated_at: this.updatedAt ?? this.dataValues?.updated_at ?? null,
    };
};

/* =========================================================
   STATIC CONSTANTS
========================================================= */

Admin.ADMIN_ROLES = ADMIN_ROLES;
Admin.ALL_ADMIN_ROLES = ALL_ADMIN_ROLES;
Admin.MAX_FAILED_ATTEMPTS = MAX_FAILED_ATTEMPTS;
Admin.LOCK_DURATION_MS = LOCK_DURATION_MS;
Admin.LIMITS = LIMITS;
Admin.PASSWORD_POLICY = PASSWORD_POLICY;
Admin.BCRYPT_ROUNDS = BCRYPT_ROUNDS;
Admin.BCRYPT_MAX_INPUT_BYTES = BCRYPT_MAX_INPUT_BYTES;
Admin.CLOCK_SKEW_MS = CLOCK_SKEW_MS;

/* =========================================================
   STATIC HELPERS — hashing
========================================================= */

Admin.hashPassword = async function hashPassword(plain) {
    if (typeof plain !== "string") {
        const err = new Error("Password must be a string.");
        err.code = "ADMIN_INVALID_INPUT";
        throw err;
    }
    if (plain.length === 0) {
        const err = new Error("Password cannot be empty.");
        err.code = "ADMIN_INVALID_INPUT";
        throw err;
    }
    if (Buffer.byteLength(plain, "utf8") > BCRYPT_MAX_INPUT_BYTES) {
        const err = new Error(
            `Password cannot exceed ${BCRYPT_MAX_INPUT_BYTES} bytes.`
        );
        err.code = "ADMIN_WEAK_PASSWORD";
        throw err;
    }
    return bcrypt.hash(plain, BCRYPT_ROUNDS);
};

Admin.hashPasswordStrict = async function hashPasswordStrict(plain) {
    assertPasswordPolicy(plain);
    return bcrypt.hash(String(plain), BCRYPT_ROUNDS);
};

Admin.verifyPasswordHash = function verifyPasswordHash(plain, hash) {
    if (typeof plain !== "string" || typeof hash !== "string") {
        return Promise.resolve(false);
    }
    if (Buffer.byteLength(plain, "utf8") > BCRYPT_MAX_INPUT_BYTES) {
        return Promise.resolve(false);
    }
    return bcrypt.compare(plain, hash);
};

/* =========================================================
   nextUserId() — cross-table
   ---------------------------------------------------------
   Reads MAX(userId) across admins + moderators +
   super_admins so the candidate never collides with a row
   in a sibling table.
========================================================= */

Admin.nextUserId = async function nextUserId() {
    const { Moderator, SuperAdmin } = getSiblingModels();

    const [adminMaxRaw, moderatorMaxRaw, superAdminMaxRaw] = await Promise.all([
        Admin.max("userId"),
        Moderator ? Moderator.max("userId") : null,
        SuperAdmin ? SuperAdmin.max("userId") : null,
    ]);

    const adminMax = Number(adminMaxRaw) || 0;
    const moderatorMax = Number(moderatorMaxRaw) || 0;
    const superAdminMax = Number(superAdminMaxRaw) || 0;

    const max = Math.max(adminMax, moderatorMax, superAdminMax);
    const next = max > 0 ? max + 1 : 1;

    if (next > LIMITS.userId.max) {
        const err = new Error("Admin userId space exhausted.");
        err.code = "ADMIN_USER_ID_EXHAUSTED";
        throw err;
    }

    return next;
};

/* =========================================================
   nextUserIdTx() — cross-table, transaction-safe
   ---------------------------------------------------------
   Best-effort: uses FOR UPDATE / LOCK IN SHARE MODE on the
   UNION subquery. On MySQL 8+, the lock may not propagate
   through UNION ALL — see the model header for caveats.
   For strict strictness, migrate to a shared sequence table.
========================================================= */

Admin.nextUserIdTx = async function nextUserIdTx(transaction) {
    if (!transaction) {
        const err = new Error("nextUserIdTx requires an active transaction.");
        err.code = "ADMIN_TX_REQUIRED";
        throw err;
    }

    const dialect = sequelize.getDialect();

    let lockClause = "";
    if (dialect === "postgres") lockClause = "FOR UPDATE";
    else if (dialect === "mysql" || dialect === "mariadb") {
        lockClause = "LOCK IN SHARE MODE";
    }

    /* Read MAX across all three identity tables. UNION ALL is
       cheaper than UNION here because we already collapsed to
       a single row. */
    const [rows] = await sequelize.query(
        `SELECT MAX(user_id) AS max_user_id FROM (
            SELECT user_id FROM admins
            UNION ALL
            SELECT user_id FROM moderators
            UNION ALL
            SELECT user_id FROM super_admins
        ) AS all_users ${lockClause}`,
        { transaction }
    );

    const max = Number(rows?.[0]?.max_user_id);
    const next = Number.isFinite(max) && max > 0 ? max + 1 : 1;

    if (next > LIMITS.userId.max) {
        const err = new Error("Admin userId space exhausted.");
        err.code = "ADMIN_USER_ID_EXHAUSTED";
        throw err;
    }

    return next;
};

/* =========================================================
   createWithPassword()
========================================================= */

Admin.createWithPassword = async function createWithPassword({
    name,
    email,
    password,
    role = ADMIN_ROLES.ADMIN,
    isActive = true,
    userId,
}) {
    if (!name || !email || !password) {
        const err = new Error("name, email and password are required.");
        err.code = "ADMIN_INVALID_INPUT";
        throw err;
    }

    if (!ALL_ADMIN_ROLES.includes(role)) {
        const err = new Error(`Invalid admin role: ${role}`);
        err.code = "ADMIN_INVALID_ROLE";
        throw err;
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    if (!EMAIL_SHAPE_REGEX.test(normalizedEmail)) {
        const err = new Error("email must be a valid address.");
        err.code = "ADMIN_INVALID_INPUT";
        throw err;
    }

    /* NEW: refuse to create an admin whose email already
       belongs to a super-admin (separate table, same identity). */
    try {
        const { SuperAdmin } = getSiblingModels();
        if (SuperAdmin) {
            const conflict = await SuperAdmin.findOne({
                where: { email: normalizedEmail },
            });
            if (conflict) {
                const err = new Error(
                    "An account with this email already exists in super_admins. " +
                    "Use the super-admin console instead of creating an admin."
                );
                err.code = "ADMIN_EMAIL_TAKEN_BY_SUPER_ADMIN";
                throw err;
            }
        }
    } catch (guardErr) {
        if (guardErr?.code === "ADMIN_EMAIL_TAKEN_BY_SUPER_ADMIN") {
            throw guardErr;
        }
        /* Non-fatal if the guard fails (e.g. table not yet migrated). */
    }

    assertPasswordPolicy(password);

    /* FIX: coerce boolean so "false"/"0"/0 stays false. */
    const activeBool = coerceBoolean(isActive);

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
            err.code = "ADMIN_INVALID_INPUT";
            throw err;
        }
        resolvedUserId = n;
    } else {
        resolvedUserId = await Admin.nextUserId();
    }

    const passwordHash = await Admin.hashPassword(password);

    const payload = {
        userId: resolvedUserId,
        name: String(name).trim(),
        email: normalizedEmail,
        passwordHash,
        role,
        isActive: activeBool,
    };

    const MAX_RETRIES = hasExplicitUserId ? 0 : 5;
    let lastErr;

    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
        try {
            return await Admin.create(payload);
        } catch (err) {
            lastErr = err;

            if (!isUniqueConstraintError(err)) {
                if (err?.name === "SequelizeValidationError") {
                    const normalized = new Error(
                        err.errors?.[0]?.message || "Invalid admin data."
                    );
                    normalized.code = "ADMIN_VALIDATION_ERROR";
                    normalized.errors =
                        err.errors?.map((e) => ({
                            field: e.path,
                            message: e.message,
                        })) || [];
                    throw normalized;
                }
                throw err;
            }

            if (hasExplicitUserId) throw err;

            const fields = uniqueConstraintFields(err);
            const isUserIdConflict =
                fields.size === 0 ||
                fields.has("user_id") ||
                fields.has("userId") ||
                [...fields].some((f) => /user_id/i.test(f));

            if (!isUserIdConflict) throw err;
            if (attempt === MAX_RETRIES) throw err;

            const bumped = Number(payload.userId) + 1;

            /* FIX: read MAX across all three tables so retries
               don't collide with moderators/super-admins. */
            let observedMax = 0;
            try {
                const { Moderator, SuperAdmin } = getSiblingModels();
                const [aMax, mMax, sMax] = await Promise.all([
                    Admin.max("userId"),
                    Moderator ? Moderator.max("userId") : null,
                    SuperAdmin ? SuperAdmin.max("userId") : null,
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
                const ex = new Error("Admin userId space exhausted.");
                ex.code = "ADMIN_USER_ID_EXHAUSTED";
                throw ex;
            }
            payload.userId = nextCandidate;
        }
    }

    throw lastErr;
};

/* =========================================================
   findForAuth() / findByEmail()
========================================================= */

Admin.findForAuth = function findForAuth(input) {
    const email =
        typeof input === "string"
            ? input
            : input && typeof input === "object"
            ? input.email
            : null;

    if (typeof email !== "string" || !email.trim()) {
        return Promise.resolve(null);
    }

    return Admin.scope("withPassword").findOne({
        where: { email: email.trim().toLowerCase() },
    });
};

/* NEW: public-safe lookup (no hash). */
Admin.findByEmail = function findByEmail(email) {
    if (typeof email !== "string" || !email.trim()) {
        return Promise.resolve(null);
    }
    return Admin.findOne({
        where: { email: email.trim().toLowerCase() },
    });
};

/* =========================================================
   Lockout helpers
========================================================= */

Admin.prototype.registerFailedLogin = async function registerFailedLogin(
    { extendActiveLock = false } = {}
) {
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

    /* FIX: limit saved fields so an instance loaded without
       passwordHash doesn't null it out. */
    await this.save({
        fields: ["failedLoginAttempts", "lockedUntil"],
    });
    return this;
};

Admin.prototype.registerSuccessfulLogin =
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
   NEW: unlock / cleanup helpers (parity with
   Moderator / SuperAdmin)
========================================================= */

Admin.prototype.unlock = async function unlock() {
    this.lockedUntil = null;
    this.failedLoginAttempts = 0;
    await this.save({
        fields: ["lockedUntil", "failedLoginAttempts"],
    });
    return this;
};

Admin.unlockExpired = function unlockExpired() {
    return Admin.update(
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

Admin.seedDefaultSuperAdmin = async function seedDefaultSuperAdmin() {
    const email = String(
        process.env.ADMIN_SEED_EMAIL || "admin@sjr-crownia.local"
    )
        .trim()
        .toLowerCase();

    const usedDefaultPassword = !process.env.ADMIN_SEED_PASSWORD;
    const password = process.env.ADMIN_SEED_PASSWORD || "ChangeMe!123";

    /* FIX: refuse to seed in production with the default
       password (parity with Moderator / SuperAdmin). */
    if (usedDefaultPassword && process.env.NODE_ENV === "production") {
        throw new Error(
            "[Admin.seedDefaultSuperAdmin] Refusing to seed with the default password in production. Set ADMIN_SEED_PASSWORD."
        );
    }

    const existing = await Admin.scope("withPassword").findOne({
        where: { email },
    });

    if (existing) {
        if (existing.role !== ADMIN_ROLES.SUPER_ADMIN) {
            // eslint-disable-next-line no-console
            console.warn(
                "[Admin.seedDefaultSuperAdmin] Admin exists with the seed email but is not super_admin. Manual role upgrade required.",
                { email, role: existing.role }
            );
        }
        return null;
    }

    if (usedDefaultPassword) {
        // eslint-disable-next-line no-console
        console.warn(
            "[Admin.seedDefaultSuperAdmin] ADMIN_SEED_PASSWORD is not set — using the default. Change it before exposing this environment."
        );
    }

    try {
        /* FIX: do not hard-code userId: 1. Let createWithPassword
           resolve it cross-table so the seed cannot collide with
           a moderator or super-admin row. If you truly want the
           root admin to own userId 1, pass it explicitly only
           after verifying it is free. */
        const created = await Admin.createWithPassword({
            name: "Root Admin",
            email,
            password,
            role: ADMIN_ROLES.SUPER_ADMIN,
        });

        return created.toPublicJSON();
    } catch (err) {
        if (
            isUniqueConstraintError(err) ||
            err?.code === "ADMIN_EMAIL_TAKEN_BY_SUPER_ADMIN"
        ) {
            const fields = uniqueConstraintFields(err);
            const emailConflict =
                fields.size === 0 ||
                [...fields].some((f) => /email/i.test(f));
            if (emailConflict || err?.code === "ADMIN_EMAIL_TAKEN_BY_SUPER_ADMIN") {
                return null;
            }
        }
        throw err;
    }
};

/* =========================================================
   ASSOCIATIONS
========================================================= */

Admin.associate = function associate(models) {
    if (models?.AdminAuditLog) {
        if (!Admin.associations.auditLogs) {
            Admin.hasMany(models.AdminAuditLog, {
                foreignKey: "adminId",
                as: "auditLogs",
                constraints: false,
            });
        }
    }
};

/* =========================================================
   EXPORT
========================================================= */

module.exports = Admin;
module.exports.ADMIN_ROLES = ADMIN_ROLES;
module.exports.ALL_ADMIN_ROLES = ALL_ADMIN_ROLES;
module.exports.ADMIN_LIMITS = LIMITS;
module.exports.PASSWORD_POLICY = PASSWORD_POLICY;
module.exports.MAX_FAILED_ATTEMPTS = MAX_FAILED_ATTEMPTS;
module.exports.LOCK_DURATION_MS = LOCK_DURATION_MS;
module.exports.BCRYPT_ROUNDS = BCRYPT_ROUNDS;
module.exports.BCRYPT_MAX_INPUT_BYTES = BCRYPT_MAX_INPUT_BYTES;
module.exports.CLOCK_SKEW_MS = CLOCK_SKEW_MS;