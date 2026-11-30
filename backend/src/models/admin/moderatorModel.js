"use strict";

/* =========================================================
   SJR CROWNIA
   MODERATOR MODEL (SEQUELIZE)

   FILE:
   src/models/admin/moderatorModel.js

   FIXES (this revision)
   ---------------------------------------------------------
   • createWithPassword(): when the driver does not report
     which unique constraint fired (`err.fields` empty), the
     retry loop used to assume it was the `user_id` conflict
     and bumped userId — retrying an email collision forever
     until retries ran out, then throwing the raw ORM error.
     Now: on empty fields, inspect the driver message for
     'email' / index name; if it looks like the email
     constraint, throw MODERATOR_CONFLICT immediately.
   • createWithPassword(): after MAX_RETRIES, wrap the raw
     SequelizeUniqueConstraintError in MODERATOR_CONFLICT so
     callers always receive a friendly code.
   • Added the missing `seller.reactivate` and `seller.audit`
     permissions so the moderator permission set matches the
     endpoints in moderatorSellerRoutes.js.
   • MODERATOR_PERMISSIONS: added explicit `Object.freeze` per
     entry comment; Set is already derived.
   • Minor: `associate()` retains the hasMany to
     ModeratorAuditLog (already correct in previous revision).
========================================================= */

const { DataTypes, Op } = require("sequelize");
const bcrypt = require("bcrypt");

const { sequelize } = require("../../config/db");

/* =========================================================
   ROLE CONSTANT
========================================================= */

const MODERATOR_ROLE = "moderator";

/* =========================================================
   CONFIGURATION (env-tunable, mirrors Admin)
========================================================= */

const MAX_FAILED_ATTEMPTS = positiveIntFromEnv(
    "MODERATOR_MAX_FAILED_ATTEMPTS",
    8
);

const LOCK_DURATION_MS = positiveIntFromEnv(
    "MODERATOR_LOCK_DURATION_MS",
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
    userId: { min: 1, max: 2147483647 },
    categoryId: { min: 1, max: 2147483647 },
    permissions: { max: 64 },
    assignedCategoryIds: { max: 5000 },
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
    err.code = "MODERATOR_WEAK_PASSWORD";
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
   PERMISSIONS
   ---------------------------------------------------------
   Keep this list aligned with the endpoints exposed under
   /api/moderator. If a route exists there but the
   permission is missing here, the moderator can never
   authorize the action.
========================================================= */

const MODERATOR_PERMISSIONS = Object.freeze([
    "seller.view",
    "seller.approve",
    "seller.reject",
    "seller.suspend",
    "seller.reactivate",        // FIX: route exists in moderatorSellerRoutes.js
    "seller.audit",             // FIX: audit view for seller actions
    "category.view",
    "category.create",
    "category.update",
    "category.delete",
    "product.view",
    "product.approve",
    "product.reject",
    "product.feature",
    "product.delete",
    "order.view",
    "order.cancel",
    "order.refund",
    "review.view",
    "review.delete",
    "audit.view",
]);

const MODERATOR_PERMISSION_SET = new Set(MODERATOR_PERMISSIONS);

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

const BCRYPT_HASH_REGEX = /^\$2[aby]\$(\d{2})\$[./A-Za-z0-9]{53}$/;

function isBcryptHash(value) {
    if (typeof value !== "string") return false;
    const m = BCRYPT_HASH_REGEX.exec(value);
    if (!m) return false;
    const cost = Number(m[1]);
    return cost >= 4 && cost <= 31;
}

const EMAIL_SHAPE_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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

/*
 * FIX: when the driver doesn't tell us which unique index
 * fired, fall back to inspecting the message. This lets the
 * retry loop in createWithPassword() distinguish "email
 * collision" (throw immediately) from "user_id collision"
 * (bump and retry).
 */
function errorLooksLikeEmailConflict(err) {
    if (!err) return false;
    const hay = [
        err.message,
        err.parent?.sqlMessage,
        err.parent?.message,
        err.parent?.constraint,
        err.parent?.detail,
        err.original?.message,
    ]
        .filter((s) => typeof s === "string")
        .join(" ")
        .toLowerCase();

    if (!hay) return false;

    return (
        hay.includes("email") ||
        hay.includes("moderators_email") ||
        hay.includes("moderator_email") ||
        hay.includes("idx_moderators_email")
    );
}

/* =========================================================
   MODEL
========================================================= */

const Moderator = sequelize.define(
    "Moderator",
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
            type: DataTypes.ENUM(MODERATOR_ROLE),
            allowNull: false,
            defaultValue: MODERATOR_ROLE,
            validate: {
                notNull: { msg: "role is required." },
                isIn: {
                    args: [[MODERATOR_ROLE]],
                    msg: `role must be "${MODERATOR_ROLE}".`,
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
                        throw new Error(
                            "name contains invalid characters."
                        );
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
                    sanitizeString(
                        value,
                        LIMITS.email.max
                    )?.toLowerCase() || null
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
                    args: [
                        LIMITS.passwordHash.min,
                        LIMITS.passwordHash.max,
                    ],
                    msg: `passwordHash must be between ${LIMITS.passwordHash.min} and ${LIMITS.passwordHash.max} characters.`,
                },
                isBcryptHash(value) {
                    if (value === null || value === undefined || value === "") {
                        return;
                    }
                    if (!isBcryptHash(value)) {
                        throw new Error(
                            "passwordHash must be a valid bcrypt hash."
                        );
                    }
                },
            },
        },

        isActive: {
            type: DataTypes.BOOLEAN,
            allowNull: false,
            defaultValue: true,
            field: "is_active",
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

        permissions: {
            type: DataTypes.JSON,
            allowNull: false,
            defaultValue: [],
            validate: {
                isPermissionArray(value) {
                    if (!Array.isArray(value)) {
                        throw new Error(
                            "permissions must be an array of strings."
                        );
                    }
                    if (value.length > LIMITS.permissions.max) {
                        throw new Error(
                            `permissions cannot exceed ${LIMITS.permissions.max} entries.`
                        );
                    }
                    for (const p of value) {
                        if (typeof p !== "string") {
                            throw new Error(
                                "permissions must be an array of strings."
                            );
                        }
                        if (!MODERATOR_PERMISSION_SET.has(p)) {
                            throw new Error(
                                `Unknown permission: ${p}.`
                            );
                        }
                    }
                },
            },
        },

        assignedCategoryIds: {
            type: DataTypes.JSON,
            allowNull: true,
            defaultValue: null,
            field: "assigned_category_ids",
            validate: {
                isCategoryIdArrayOrNull(value) {
                    if (value === null || value === undefined) return;
                    if (!Array.isArray(value)) {
                        throw new Error(
                            "assignedCategoryIds must be an array of integers or null."
                        );
                    }
                    if (value.length > LIMITS.assignedCategoryIds.max) {
                        throw new Error(
                            `assignedCategoryIds cannot exceed ${LIMITS.assignedCategoryIds.max} entries.`
                        );
                    }
                    for (const id of value) {
                        if (
                            !Number.isInteger(id) ||
                            id < LIMITS.categoryId.min ||
                            id > LIMITS.categoryId.max
                        ) {
                            throw new Error(
                                "assignedCategoryIds must contain positive integers only."
                            );
                        }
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
                        throw new Error(
                            "lockedUntil must be a valid date or null."
                        );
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
                        throw new Error(
                            "lastLoginAt must be a valid date or null."
                        );
                    }
                },
            },
        },
    },
    {
        modelName: "Moderator",
        tableName: "moderators",
        timestamps: true,
        underscored: true,

        defaultScope: {
            attributes: { exclude: ["passwordHash"] },
        },

        indexes: [
            { unique: true, fields: ["email"] },
            { unique: true, fields: ["user_id"] },
            { fields: ["is_active"] },
            { fields: ["locked_until"] },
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
                    throw new Error(
                        "lockedUntil must be in the future when set."
                    );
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
                    throw new Error(
                        "lastLoginAt cannot be in the future."
                    );
                }
            },

            permissionsShape() {
                if (this.permissions === null || this.permissions === undefined) {
                    this.permissions = [];
                    return;
                }
                if (!Array.isArray(this.permissions)) {
                    throw new Error(
                        "permissions must be an array of strings."
                    );
                }
                const seen = new Set();
                const deduped = [];
                for (const p of this.permissions) {
                    if (typeof p !== "string") {
                        throw new Error(
                            "permissions must be an array of strings."
                        );
                    }
                    if (!MODERATOR_PERMISSION_SET.has(p)) {
                        throw new Error(
                            `Unknown permission: ${p}.`
                        );
                    }
                    if (!seen.has(p)) {
                        seen.add(p);
                        deduped.push(p);
                    }
                }
                this.permissions = deduped;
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
========================================================= */

Moderator.addScope("withPassword", {
    attributes: { include: ["passwordHash"] },
});

/* =========================================================
   INSTANCE METHODS
========================================================= */

Moderator.prototype.verifyPassword = function verifyPassword(plain) {
    if (!this.passwordHash) return Promise.resolve(false);
    if (typeof plain !== "string") return Promise.resolve(false);
    if (Buffer.byteLength(plain, "utf8") > BCRYPT_MAX_INPUT_BYTES) {
        return Promise.resolve(false);
    }
    return bcrypt.compare(plain, this.passwordHash);
};

Moderator.prototype.isLocked = function isLocked() {
    if (!this.lockedUntil) return false;
    return new Date(this.lockedUntil).getTime() > Date.now();
};

Moderator.prototype.hasPermission = function hasPermission(permission) {
    if (!this.isActive) return false;
    if (typeof permission !== "string") return false;
    if (!MODERATOR_PERMISSION_SET.has(permission)) return false;
    return Array.isArray(this.permissions) && this.permissions.includes(permission);
};

Moderator.prototype.canAccessCategory = function canAccessCategory(
    categoryId
) {
    if (!this.isActive) return false;
    if (this.assignedCategoryIds === null || this.assignedCategoryIds === undefined) {
        return true;
    }
    if (!Number.isInteger(Number(categoryId))) return false;
    const id = Number(categoryId);
    return this.assignedCategoryIds.includes(id);
};

Moderator.prototype.toPublicJSON = function toPublicJSON() {
    return {
        id: this.id,
        userId: this.userId,
        name: this.name,
        email: this.email,
        role: this.role,
        is_active: this.isActive,
        is_locked: this.isLocked(),
        permissions: Array.isArray(this.permissions)
            ? [...this.permissions]
            : [],
        assigned_category_ids: Array.isArray(this.assignedCategoryIds)
            ? [...this.assignedCategoryIds]
            : null,
        last_login_at: this.lastLoginAt,
        created_at:
            this.createdAt ?? this.dataValues?.created_at ?? null,
        updated_at:
            this.updatedAt ?? this.dataValues?.updated_at ?? null,
    };
};

/* =========================================================
   STATIC CONSTANTS
========================================================= */

Moderator.MODERATOR_ROLE = MODERATOR_ROLE;
Moderator.MODERATOR_PERMISSIONS = MODERATOR_PERMISSIONS;
Moderator.MODERATOR_PERMISSION_SET = MODERATOR_PERMISSION_SET;
Moderator.MAX_FAILED_ATTEMPTS = MAX_FAILED_ATTEMPTS;
Moderator.LOCK_DURATION_MS = LOCK_DURATION_MS;
Moderator.LIMITS = LIMITS;
Moderator.PASSWORD_POLICY = PASSWORD_POLICY;
Moderator.BCRYPT_ROUNDS = BCRYPT_ROUNDS;
Moderator.BCRYPT_MAX_INPUT_BYTES = BCRYPT_MAX_INPUT_BYTES;
Moderator.CLOCK_SKEW_MS = CLOCK_SKEW_MS;

/* =========================================================
   STATIC HELPERS — hashing
========================================================= */

Moderator.hashPassword = async function hashPassword(plain) {
    if (typeof plain !== "string") {
        const err = new Error("Password must be a string.");
        err.code = "MODERATOR_INVALID_INPUT";
        throw err;
    }
    if (plain.length === 0) {
        const err = new Error("Password cannot be empty.");
        err.code = "MODERATOR_INVALID_INPUT";
        throw err;
    }
    if (Buffer.byteLength(plain, "utf8") > BCRYPT_MAX_INPUT_BYTES) {
        const err = new Error(
            `Password cannot exceed ${BCRYPT_MAX_INPUT_BYTES} bytes.`
        );
        err.code = "MODERATOR_WEAK_PASSWORD";
        throw err;
    }
    return bcrypt.hash(plain, BCRYPT_ROUNDS);
};

Moderator.hashPasswordStrict = async function hashPasswordStrict(plain) {
    assertPasswordPolicy(plain);
    return bcrypt.hash(String(plain), BCRYPT_ROUNDS);
};

Moderator.verifyPasswordHash = function verifyPasswordHash(plain, hash) {
    if (typeof plain !== "string" || typeof hash !== "string") {
        return Promise.resolve(false);
    }
    if (Buffer.byteLength(plain, "utf8") > BCRYPT_MAX_INPUT_BYTES) {
        return Promise.resolve(false);
    }
    return bcrypt.compare(plain, hash);
};

/* =========================================================
   Lazy model lookup
========================================================= */

function getAdminModel() {
    return sequelize.models.Admin || null;
}

Moderator.nextUserId = async function nextUserId() {
    const Admin = getAdminModel();

    const [adminMaxRaw, moderatorMaxRaw] = await Promise.all([
        Admin ? Admin.max("userId") : null,
        Moderator.max("userId"),
    ]);

    const adminMax = Number(adminMaxRaw) || 0;
    const moderatorMax = Number(moderatorMaxRaw) || 0;

    const max = Math.max(adminMax, moderatorMax);
    const next = max > 0 ? max + 1 : 1;

    if (next > LIMITS.userId.max) {
        const err = new Error("Moderator userId space exhausted.");
        err.code = "MODERATOR_USER_ID_EXHAUSTED";
        throw err;
    }

    return next;
};

/* =========================================================
   createWithPassword()
   ---------------------------------------------------------
   FIX: when `err.fields` is empty (driver didn't tell us
   which unique constraint fired), inspect the message. If
   it smells like the email constraint, throw
   MODERATOR_CONFLICT immediately instead of retrying
   userId forever. After MAX_RETRIES, wrap the raw ORM error
   in MODERATOR_CONFLICT.
========================================================= */

Moderator.createWithPassword = async function createWithPassword({
    name,
    email,
    password,
    permissions = [],
    assignedCategoryIds = null,
    isActive = true,
    userId,
}) {
    if (!name || !email || !password) {
        const err = new Error("name, email and password are required.");
        err.code = "MODERATOR_INVALID_INPUT";
        throw err;
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    if (!EMAIL_SHAPE_REGEX.test(normalizedEmail)) {
        const err = new Error("email must be a valid address.");
        err.code = "MODERATOR_INVALID_INPUT";
        throw err;
    }

    if (!Array.isArray(permissions)) {
        const err = new Error("permissions must be an array of strings.");
        err.code = "MODERATOR_INVALID_INPUT";
        throw err;
    }
    const normalizedPermissions = [];
    const seen = new Set();
    for (const p of permissions) {
        if (typeof p !== "string") {
            const err = new Error("permissions must be an array of strings.");
            err.code = "MODERATOR_INVALID_INPUT";
            throw err;
        }
        if (!MODERATOR_PERMISSION_SET.has(p)) {
            const err = new Error(`Unknown permission: ${p}.`);
            err.code = "MODERATOR_INVALID_PERMISSION";
            throw err;
        }
        if (!seen.has(p)) {
            seen.add(p);
            normalizedPermissions.push(p);
        }
    }

    let normalizedCategoryIds = null;
    if (assignedCategoryIds !== null && assignedCategoryIds !== undefined) {
        if (!Array.isArray(assignedCategoryIds)) {
            const err = new Error(
                "assignedCategoryIds must be an array of integers or null."
            );
            err.code = "MODERATOR_INVALID_INPUT";
            throw err;
        }
        const ints = [];
        const seenIds = new Set();
        for (const id of assignedCategoryIds) {
            const n = Number(id);
            if (!Number.isInteger(n) || n < LIMITS.categoryId.min) {
                const err = new Error(
                    "assignedCategoryIds must contain positive integers only."
                );
                err.code = "MODERATOR_INVALID_INPUT";
                throw err;
            }
            if (!seenIds.has(n)) {
                seenIds.add(n);
                ints.push(n);
            }
        }
        normalizedCategoryIds = ints;
    }

    assertPasswordPolicy(password);

    const activeBool =
        isActive === true ||
        isActive === 1 ||
        isActive === "1" ||
        isActive === "true";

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
            err.code = "MODERATOR_INVALID_INPUT";
            throw err;
        }
        resolvedUserId = n;
    } else {
        resolvedUserId = await Moderator.nextUserId();
    }

    const passwordHash = await Moderator.hashPassword(password);

    const payload = {
        userId: resolvedUserId,
        role: MODERATOR_ROLE,
        name: String(name).trim(),
        email: normalizedEmail,
        passwordHash,
        isActive: activeBool,
        permissions: normalizedPermissions,
        assignedCategoryIds: normalizedCategoryIds,
    };

    const MAX_RETRIES = hasExplicitUserId ? 0 : 5;
    let lastErr;

    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
        try {
            return await Moderator.create(payload);
        } catch (err) {
            lastErr = err;

            if (!isUniqueConstraintError(err)) {
                if (err?.name === "SequelizeValidationError") {
                    const normalized = new Error(
                        err.errors?.[0]?.message ||
                            "Invalid moderator data."
                    );
                    normalized.code = "MODERATOR_VALIDATION_ERROR";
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
                    "A moderator with this userId or email already exists."
                );
                normalized.code = "MODERATOR_CONFLICT";
                normalized.cause = err;
                throw normalized;
            }

            const fields = uniqueConstraintFields(err);

            /*
             * FIX: if the driver gave us no field info, inspect
             * the message. An email collision must NOT cause a
             * userId retry — it will fail forever.
             */
            if (fields.size === 0 && errorLooksLikeEmailConflict(err)) {
                const normalized = new Error(
                    "A moderator with this email already exists."
                );
                normalized.code = "MODERATOR_CONFLICT";
                normalized.cause = err;
                throw normalized;
            }

            const isUserIdConflict =
                fields.size === 0 ||
                fields.has("user_id") ||
                fields.has("userId") ||
                [...fields].some((f) => /user_id/i.test(f));

            if (!isUserIdConflict) {
                const normalized = new Error(
                    "A moderator with this email already exists."
                );
                normalized.code = "MODERATOR_CONFLICT";
                normalized.cause = err;
                throw normalized;
            }

            if (attempt === MAX_RETRIES) {
                // FIX: wrap instead of re-throwing raw ORM error.
                const normalized = new Error(
                    "Could not allocate a unique userId for the new moderator."
                );
                normalized.code = "MODERATOR_CONFLICT";
                normalized.cause = lastErr;
                throw normalized;
            }

            const bumped = Number(payload.userId) + 1;

            let observedMax = 0;
            try {
                const Admin = getAdminModel();
                const [aMax, mMax] = await Promise.all([
                    Admin ? Admin.max("userId") : null,
                    Moderator.max("userId"),
                ]);
                observedMax = Math.max(
                    Number(aMax) || 0,
                    Number(mMax) || 0
                );
            } catch {
                /* non-fatal */
            }

            const nextCandidate = Math.max(bumped, observedMax + 1);

            if (nextCandidate > LIMITS.userId.max) {
                const ex = new Error("Moderator userId space exhausted.");
                ex.code = "MODERATOR_USER_ID_EXHAUSTED";
                throw ex;
            }
            payload.userId = nextCandidate;
        }
    }

    throw lastErr;
};

/* =========================================================
   findForAuth()
========================================================= */

Moderator.findForAuth = function findForAuth(input) {
    const email =
        typeof input === "string"
            ? input
            : input && typeof input === "object"
            ? input.email
            : null;

    if (typeof email !== "string" || !email.trim()) {
        return Promise.resolve(null);
    }

    const normalized = email.trim().toLowerCase();

    return Moderator.scope("withPassword").findOne({
        where: { email: normalized },
    });
};

/* =========================================================
   findByEmail — public-safe lookup (no hash)
========================================================= */

Moderator.findByEmail = function findByEmail(email) {
    if (typeof email !== "string" || !email.trim()) {
        return Promise.resolve(null);
    }
    return Moderator.findOne({
        where: { email: email.trim().toLowerCase() },
    });
};

/* =========================================================
   unlock / cleanup helpers
========================================================= */

Moderator.prototype.unlock = async function unlock() {
    this.lockedUntil = null;
    this.failedLoginAttempts = 0;
    await this.save({ fields: ["lockedUntil", "failedLoginAttempts"] });
    return this;
};

Moderator.unlockExpired = function unlockExpired() {
    return Moderator.update(
        { lockedUntil: null, failedLoginAttempts: 0 },
        {
            where: {
                lockedUntil: { [Op.ne]: null, [Op.lte]: new Date() },
            },
        }
    );
};

/* =========================================================
   Lockout helpers
========================================================= */

Moderator.prototype.registerFailedLogin =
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

Moderator.prototype.registerSuccessfulLogin =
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
   SEED
========================================================= */

Moderator.seedDefaultModerator = async function seedDefaultModerator() {
    const email = String(
        process.env.MODERATOR_SEED_EMAIL || "moderator@sjr-crownia.local"
    )
        .trim()
        .toLowerCase();

    const usedDefaultPassword = !process.env.MODERATOR_SEED_PASSWORD;
    const password =
        process.env.MODERATOR_SEED_PASSWORD || "ChangeMe!123";

    if (
        usedDefaultPassword &&
        process.env.NODE_ENV === "production"
    ) {
        throw new Error(
            "[Moderator.seedDefaultModerator] Refusing to seed with default password in production."
        );
    }

    const existing = await Moderator.scope("withPassword").findOne({
        where: { email },
    });

    if (existing) return null;

    if (usedDefaultPassword) {
        // eslint-disable-next-line no-console
        console.warn(
            "[Moderator.seedDefaultModerator] MODERATOR_SEED_PASSWORD is not set — using the default. Change it before exposing this environment."
        );
    }

    try {
        const created = await Moderator.createWithPassword({
            name: "Default Moderator",
            email,
            password,
            permissions: [
                "seller.view",
                "category.view",
                "product.view",
            ],
            assignedCategoryIds: null,
            isActive: true,
        });

        return created.toPublicJSON();
    } catch (err) {
        if (isUniqueConstraintError(err) || err?.code === "MODERATOR_CONFLICT") {
            return null;
        }
        throw err;
    }
};

/* =========================================================
   ASSOCIATIONS
========================================================= */

Moderator.associate = function associate(models) {
    if (!models || !models.ModeratorAuditLog) {
        return;
    }

    if (Moderator.associations && Moderator.associations.auditLogs) {
        return;
    }

    Moderator.hasMany(models.ModeratorAuditLog, {
        foreignKey: "moderatorId",
        sourceKey: "id",
        as: "auditLogs",
        onDelete: "SET NULL",
        onUpdate: "CASCADE",
    });
};

/* =========================================================
   EXPORT
========================================================= */

module.exports = Moderator;
module.exports.MODERATOR_ROLE = MODERATOR_ROLE;
module.exports.MODERATOR_PERMISSIONS = MODERATOR_PERMISSIONS;
module.exports.MODERATOR_PERMISSION_SET = MODERATOR_PERMISSION_SET;
module.exports.MODERATOR_LIMITS = LIMITS;
module.exports.PASSWORD_POLICY = PASSWORD_POLICY;
module.exports.MAX_FAILED_ATTEMPTS = MAX_FAILED_ATTEMPTS;
module.exports.LOCK_DURATION_MS = LOCK_DURATION_MS;
module.exports.BCRYPT_ROUNDS = BCRYPT_ROUNDS;