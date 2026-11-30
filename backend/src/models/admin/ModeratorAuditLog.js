"use strict";

/* =========================================================
   SJR CROWNIA
   MODERATOR AUDIT LOG (SEQUELIZE)

   FILE:
   src/models/admin/ModeratorAuditLog.js

   FIXES (this revision)
   ---------------------------------------------------------
   • queryPage(): default `order` used raw column name
     `created_at`, which Sequelize rejects at runtime
     ("Unknown column 'ModeratorAuditLog.created_at' in
     'order clause'"). Changed to the attribute name
     `createdAt`. (Index definitions correctly keep the raw
     column names — those are DDL, not runtime order.)
   • queryPage(): `success` filter now only applies when the
     caller passed a boolean-ish value, so `success=0` filters
     and `success=undefined` does not.
   • Removed `constraints: false` from the belongsTo
     association. The column already declares
     `references: { model: "moderators", key: "id" }`, so the
     association option was a no-op that read as
     "there is no FK". The FK is intentional; the model
     now reflects that.
   • Clarified the truncate guard comment: it protects the
     Model.truncate() path, not sequelize.sync({force:true}).
     Added a note that a real guarantee requires a DB-level
     revoke of TRUNCATE.
   • append(): path fallback was correct but hard to read;
     no behavior change.
   • Removed duplicate static re-exports at the bottom;
     module.exports.LIMITS etc. already point at the same
     objects attached to the model.
========================================================= */

const { DataTypes, Op } = require("sequelize");

const { sequelize } = require("../../config/db");

/* =========================================================
   FIELD LIMITS
========================================================= */

const LIMITS = Object.freeze({
    moderatorEmail: { min: 3, max: 320 },
    moderatorRole:  { min: 1, max: 32  },
    action:         { min: 1, max: 128 },
    permissionUsed: { min: 1, max: 64  },
    targetType:     { min: 1, max: 64  },
    targetId:       { min: 1, max: 128 },
    method:         { min: 1, max: 16  },
    path:           { min: 1, max: 2048 },
    statusCode:     { min: 100, max: 599 },
    ip:             { min: 1, max: 64  },
    userAgent:      { min: 0, max: 512 },
});

/* =========================================================
   ALLOWED VALUES
========================================================= */

const ALLOWED_METHODS = Object.freeze([
    "GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD",
]);

const ALLOWED_ROLES = Object.freeze(["moderator"]);

const UUID_V4_REGEX =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const ACTION_REGEX = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)*$/;
const PERMISSION_REGEX = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/;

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

function sanitizeIp(value) {
    if (value === null || value === undefined) return null;
    const raw = String(value).trim();
    if (!raw) return null;

    const first = raw.split(",")[0].trim();
    if (!first) return null;

    const unbracketed = first.startsWith("[") && first.endsWith("]")
        ? first.slice(1, -1)
        : first;

    return unbracketed.startsWith("::ffff:")
        ? unbracketed.slice(7)
        : unbracketed;
}

function coerceBoolean(value) {
    if (value === true || value === 1 || value === "1" || value === "true") return true;
    if (value === false || value === 0 || value === "0" || value === "false") return false;
    return Boolean(value);
}

function coerceStatusCode(value) {
    if (value === null || value === undefined || value === "") return null;
    const n = Number(value);
    if (!Number.isInteger(n)) return null;
    if (n === 0) return null;
    if (n < LIMITS.statusCode.min || n > LIMITS.statusCode.max) {
        return Math.min(
            Math.max(n, LIMITS.statusCode.min),
            LIMITS.statusCode.max
        );
    }
    return n;
}

/* =========================================================
   MODEL
========================================================= */

const ModeratorAuditLog = sequelize.define(
    "ModeratorAuditLog",
    {
        id: {
            type: DataTypes.UUID,
            defaultValue: DataTypes.UUIDV4,
            primaryKey: true,
            validate: {
                isUUID: { args: 4, msg: "id must be a valid UUID v4." },
            },
        },

        moderatorId: {
            type: DataTypes.UUID,
            allowNull: true,
            field: "moderator_id",
            references: { model: "moderators", key: "id" },
            onDelete: "SET NULL",
            onUpdate: "CASCADE",
            validate: {
                isUUIDOrNull(value) {
                    if (value === null || value === undefined) return;
                    if (typeof value !== "string" || !UUID_V4_REGEX.test(value)) {
                        throw new Error("moderatorId must be a valid UUID v4 or null.");
                    }
                },
            },
        },

        moderatorEmail: {
            type: DataTypes.STRING(LIMITS.moderatorEmail.max),
            allowNull: true,
            field: "moderator_email",
            set(value) {
                const clean = sanitizeString(value, LIMITS.moderatorEmail.max);
                this.setDataValue("moderatorEmail", clean ? clean.toLowerCase() : null);
            },
            validate: {
                len: {
                    args: [LIMITS.moderatorEmail.min, LIMITS.moderatorEmail.max],
                    msg: `moderatorEmail must be between ${LIMITS.moderatorEmail.min} and ${LIMITS.moderatorEmail.max} characters.`,
                },
                isEmailOrNull(value) {
                    if (value === null || value === undefined || value === "") return;
                    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
                        throw new Error("moderatorEmail must be a valid email address.");
                    }
                },
            },
        },

        moderatorRole: {
            type: DataTypes.STRING(LIMITS.moderatorRole.max),
            allowNull: true,
            field: "moderator_role",
            set(value) {
                const clean = sanitizeString(value, LIMITS.moderatorRole.max);
                this.setDataValue("moderatorRole", clean ? clean.toLowerCase() : null);
            },
            validate: {
                len: {
                    args: [LIMITS.moderatorRole.min, LIMITS.moderatorRole.max],
                    msg: `moderatorRole must be between ${LIMITS.moderatorRole.min} and ${LIMITS.moderatorRole.max} characters.`,
                },
                isInOrNull(value) {
                    if (value === null || value === undefined || value === "") return;
                    if (!ALLOWED_ROLES.includes(value)) {
                        throw new Error(
                            `moderatorRole must be one of: ${ALLOWED_ROLES.join(", ")}.`
                        );
                    }
                },
            },
        },

        action: {
            type: DataTypes.STRING(LIMITS.action.max),
            allowNull: false,
            set(value) {
                const clean = sanitizeString(value, LIMITS.action.max);
                this.setDataValue("action", clean ? clean.toLowerCase() : null);
            },
            validate: {
                notNull: { msg: "action is required." },
                notEmpty: { msg: "action cannot be empty." },
                len: {
                    args: [LIMITS.action.min, LIMITS.action.max],
                    msg: `action must be between ${LIMITS.action.min} and ${LIMITS.action.max} characters.`,
                },
                isActionFormat(value) {
                    if (value === null || value === undefined || value === "") return;
                    if (!ACTION_REGEX.test(value)) {
                        throw new Error(
                            "action must look like 'resource.verb' or a single verb (e.g. seller.approve, login)."
                        );
                    }
                },
            },
        },

        permissionUsed: {
            type: DataTypes.STRING(LIMITS.permissionUsed.max),
            allowNull: true,
            field: "permission_used",
            set(value) {
                const clean = sanitizeString(value, LIMITS.permissionUsed.max);
                this.setDataValue("permissionUsed", clean ? clean.toLowerCase() : null);
            },
            validate: {
                len: {
                    args: [LIMITS.permissionUsed.min, LIMITS.permissionUsed.max],
                    msg: `permissionUsed must be between ${LIMITS.permissionUsed.min} and ${LIMITS.permissionUsed.max} characters.`,
                },
                isPermissionFormat(value) {
                    if (value === null || value === undefined || value === "") return;
                    if (!PERMISSION_REGEX.test(value)) {
                        throw new Error(
                            "permissionUsed must look like 'resource.verb' (e.g. seller.approve)."
                        );
                    }
                },
            },
        },

        targetType: {
            type: DataTypes.STRING(LIMITS.targetType.max),
            allowNull: true,
            field: "target_type",
            set(value) {
                const clean = sanitizeString(value, LIMITS.targetType.max);
                this.setDataValue("targetType", clean ? clean.toLowerCase() : null);
            },
            validate: {
                len: {
                    args: [LIMITS.targetType.min, LIMITS.targetType.max],
                    msg: `targetType must be between ${LIMITS.targetType.min} and ${LIMITS.targetType.max} characters.`,
                },
                isSlugLike(value) {
                    if (value === null || value === undefined || value === "") return;
                    if (!/^[a-z][a-z0-9_-]*$/.test(value)) {
                        throw new Error(
                            "targetType must be alphanumeric (underscores/dashes allowed)."
                        );
                    }
                },
            },
        },

        targetId: {
            type: DataTypes.STRING(LIMITS.targetId.max),
            allowNull: true,
            field: "target_id",
            set(value) {
                this.setDataValue("targetId", sanitizeString(value, LIMITS.targetId.max));
            },
            validate: {
                len: {
                    args: [LIMITS.targetId.min, LIMITS.targetId.max],
                    msg: `targetId must be between ${LIMITS.targetId.min} and ${LIMITS.targetId.max} characters.`,
                },
            },
        },

        method: {
            type: DataTypes.STRING(LIMITS.method.max),
            allowNull: true,
            set(value) {
                const clean = sanitizeString(value, LIMITS.method.max);
                this.setDataValue("method", clean ? clean.toUpperCase() : null);
            },
            validate: {
                len: {
                    args: [LIMITS.method.min, LIMITS.method.max],
                    msg: `method must be between ${LIMITS.method.min} and ${LIMITS.method.max} characters.`,
                },
                isInOrNull(value) {
                    if (value === null || value === undefined || value === "") return;
                    if (!ALLOWED_METHODS.includes(value)) {
                        throw new Error(
                            `method must be one of: ${ALLOWED_METHODS.join(", ")}.`
                        );
                    }
                },
            },
        },

        path: {
            type: DataTypes.STRING(LIMITS.path.max),
            allowNull: true,
            set(value) {
                this.setDataValue("path", sanitizeString(value, LIMITS.path.max));
            },
            validate: {
                len: {
                    args: [LIMITS.path.min, LIMITS.path.max],
                    msg: `path must be between ${LIMITS.path.min} and ${LIMITS.path.max} characters.`,
                },
                startsWithSlashOrNull(value) {
                    if (value === null || value === undefined || value === "") return;
                    if (!value.startsWith("/")) {
                        throw new Error("path must start with '/'.");
                    }
                },
            },
        },

        statusCode: {
            type: DataTypes.INTEGER,
            allowNull: true,
            field: "status_code",
            set(value) {
                this.setDataValue("statusCode", coerceStatusCode(value));
            },
            validate: {
                isInt: { msg: "statusCode must be an integer." },
                min: {
                    args: [LIMITS.statusCode.min],
                    msg: `statusCode must be >= ${LIMITS.statusCode.min}.`,
                },
                max: {
                    args: [LIMITS.statusCode.max],
                    msg: `statusCode must be <= ${LIMITS.statusCode.max}.`,
                },
            },
        },

        ip: {
            type: DataTypes.STRING(LIMITS.ip.max),
            allowNull: true,
            set(value) {
                this.setDataValue("ip", sanitizeString(sanitizeIp(value), LIMITS.ip.max));
            },
            validate: {
                len: {
                    args: [LIMITS.ip.min, LIMITS.ip.max],
                    msg: `ip must be between ${LIMITS.ip.min} and ${LIMITS.ip.max} characters.`,
                },
            },
        },

        userAgent: {
            type: DataTypes.STRING(LIMITS.userAgent.max),
            allowNull: true,
            field: "user_agent",
            set(value) {
                this.setDataValue("userAgent", sanitizeString(value, LIMITS.userAgent.max));
            },
            validate: {
                len: {
                    args: [LIMITS.userAgent.min, LIMITS.userAgent.max],
                    msg: `userAgent must be <= ${LIMITS.userAgent.max} characters.`,
                },
            },
        },

        success: {
            type: DataTypes.BOOLEAN,
            allowNull: false,
            defaultValue: false,
            set(value) {
                this.setDataValue("success", coerceBoolean(value));
            },
            validate: {
                notNull: { msg: "success is required." },
                isBooleanValue(value) {
                    if (typeof value !== "boolean" && value !== 0 && value !== 1) {
                        throw new Error("success must be a boolean.");
                    }
                },
            },
        },
    },
    {
        modelName: "ModeratorAuditLog",
        tableName: "moderator_audit_logs",
        timestamps: true,
        underscored: true,
        indexes: [
            { fields: ["moderator_id"] },
            { fields: ["moderator_email"] },
            { fields: ["action"] },
            { fields: ["permission_used"] },
            { fields: ["target_type", "target_id"] },
            { fields: ["created_at"] },
            { fields: ["success"] },
            { fields: ["action", "success"] },
            { fields: ["moderator_id", "created_at"] },
            { fields: ["target_type", "target_id", "created_at"] },
            { fields: ["action", "created_at"] },
        ],

        validate: {
            targetConsistency() {
                if (this.targetId && !this.targetType) {
                    throw new Error(
                        "targetType is required when targetId is provided."
                    );
                }
            },

            moderatorIdentityConsistency() {
                if (!this.moderatorId && !this.moderatorEmail) {
                    throw new Error(
                        "moderatorEmail is required when moderatorId is not set."
                    );
                }
            },
        },

        hooks: {
            beforeValidate(instance) {
                const truncate = (field, max) => {
                    const v = instance[field];
                    if (v === null || v === undefined) return;
                    if (typeof v !== "string") return;
                    instance[field] = v.slice(0, max);
                };
                truncate("moderatorEmail", LIMITS.moderatorEmail.max);
                truncate("moderatorRole", LIMITS.moderatorRole.max);
                truncate("action", LIMITS.action.max);
                truncate("permissionUsed", LIMITS.permissionUsed.max);
                truncate("targetType", LIMITS.targetType.max);
                truncate("targetId", LIMITS.targetId.max);
                truncate("method", LIMITS.method.max);
                truncate("path", LIMITS.path.max);
                truncate("ip", LIMITS.ip.max);
                truncate("userAgent", LIMITS.userAgent.max);
            },

            /* ---------------------------------------------
               APPEND-ONLY ENFORCEMENT
            --------------------------------------------- */
            beforeUpdate() {
                const err = new Error(
                    "ModeratorAuditLog rows are append-only and cannot be updated."
                );
                err.code = "AUDIT_LOG_IMMUTABLE";
                throw err;
            },

            beforeDestroy() {
                const err = new Error(
                    "ModeratorAuditLog rows are append-only and cannot be deleted."
                );
                err.code = "AUDIT_LOG_IMMUTABLE";
                throw err;
            },

            beforeBulkUpdate() {
                const err = new Error(
                    "ModeratorAuditLog rows are append-only and cannot be bulk-updated."
                );
                err.code = "AUDIT_LOG_IMMUTABLE";
                throw err;
            },

            beforeBulkDestroy() {
                const err = new Error(
                    "ModeratorAuditLog rows are append-only and cannot be bulk-deleted."
                );
                err.code = "AUDIT_LOG_IMMUTABLE";
                throw err;
            },
        },
    }
);

/* =========================================================
   TRUNCATE GUARD
   ---------------------------------------------------------
   Sequelize v6 has NO `beforeTruncate` / `afterTruncate`
   hooks. `Model.truncate()` bypasses every hook, including
   `beforeBulkDestroy`.

   This override rejects the Model.truncate() path.

   Caveat: `sequelize.sync({ force: true })` in dev does
   NOT call Model.truncate() — it issues `DROP TABLE` via
   queryInterface. This JS guard does NOT stop it. That is
   acceptable in dev; in production, protect the table at
   the DB level:
     • REVOKE TRUNCATE, DELETE ON moderator_audit_logs
     • add a trigger that rejects DELETE on the table
   Raw SQL bypasses this JavaScript guard entirely.
========================================================= */

ModeratorAuditLog.truncate = function truncate() {
    const err = new Error(
        "ModeratorAuditLog rows are append-only and cannot be truncated."
    );
    err.code = "AUDIT_LOG_IMMUTABLE";
    return Promise.reject(err);
};

/* Also block `destroy({ truncate: true })`, which some
   Sequelize versions route around `beforeBulkDestroy`. */
const _moderatorAuditLogDestroy = ModeratorAuditLog.destroy.bind(ModeratorAuditLog);
ModeratorAuditLog.destroy = function destroy(options) {
    if (options && options.truncate) {
        const err = new Error(
            "ModeratorAuditLog rows are append-only and cannot be truncated."
        );
        err.code = "AUDIT_LOG_IMMUTABLE";
        return Promise.reject(err);
    }
    return _moderatorAuditLogDestroy(options);
};

/* =========================================================
   STATIC CONSTANTS
========================================================= */

ModeratorAuditLog.LIMITS = LIMITS;
ModeratorAuditLog.ALLOWED_METHODS = ALLOWED_METHODS;
ModeratorAuditLog.ALLOWED_ROLES = ALLOWED_ROLES;
ModeratorAuditLog.UUID_V4_REGEX = UUID_V4_REGEX;
ModeratorAuditLog.ACTION_REGEX = ACTION_REGEX;
ModeratorAuditLog.PERMISSION_REGEX = PERMISSION_REGEX;

/* =========================================================
   INSTANCE HELPER
========================================================= */

ModeratorAuditLog.prototype.toPublicJSON = function toPublicJSON() {
    return {
        id: this.id,
        created_at: this.createdAt,
        moderator_id: this.moderatorId,
        moderator_email: this.moderatorEmail,
        moderator_role: this.moderatorRole,
        action: this.action,
        permission_used: this.permissionUsed,
        target_type: this.targetType,
        target_id: this.targetId,
        method: this.method,
        path: this.path,
        status_code: this.statusCode,
        ip: this.ip,
        user_agent: this.userAgent,
        success: this.success,
    };
};

/* =========================================================
   STATIC HELPERS
========================================================= */

ModeratorAuditLog.append = async function append(data) {
    const {
        moderator = null,
        moderatorEmail: explicitEmail,
        moderatorRole: explicitRole,
        action,
        permissionUsed = null,
        targetType = null,
        targetId = null,
        method = null,
        path = null,
        statusCode = null,
        ip = null,
        userAgent = null,
        success = false,
        req = null,
        res = null,
        options = undefined,
    } = data || {};

    if (
        action === null ||
        action === undefined ||
        String(action).trim() === ""
    ) {
        const err = new Error("action is required to append an audit log.");
        err.code = "MODERATOR_AUDIT_INVALID_INPUT";
        throw err;
    }

    const ctx = {
        method:
            method ??
            (typeof req?.method === "string" ? req.method : null),
        path:
            path ??
            req?.originalUrl ??
            req?.url ??
            null,
        ip:
            ip ??
            (typeof req?.ip === "string" && req.ip
                ? req.ip
                : req?.headers?.["x-forwarded-for"] ?? null),
        userAgent:
            userAgent ??
            req?.headers?.["user-agent"] ??
            null,
        statusCode:
            statusCode ??
            (typeof res?.statusCode === "number"
                ? res.statusCode
                : typeof req?.statusCode === "number"
                ? req.statusCode
                : null),
    };

    const moderatorObj = moderator || null;

    const row = {
        moderatorId: moderatorObj?.id ?? null,
        moderatorEmail:
            explicitEmail ??
            moderatorObj?.email ??
            moderatorObj?.moderatorEmail ??
            null,
        moderatorRole:
            explicitRole ??
            moderatorObj?.role ??
            moderatorObj?.moderatorRole ??
            null,
        action,
        permissionUsed,
        targetType,
        targetId,
        method: ctx.method,
        path: ctx.path,
        statusCode: ctx.statusCode,
        ip: ctx.ip,
        userAgent: ctx.userAgent,
        success: coerceBoolean(success),
    };

    return ModeratorAuditLog.create(row, options);
};

ModeratorAuditLog.tryAppend = async function tryAppend(data) {
    try {
        return await ModeratorAuditLog.append(data);
    } catch (err) {
        if (process.env.AUDIT_LOG_STRICT === "1") throw err;
        // eslint-disable-next-line no-console
        console.error("[ModeratorAuditLog.tryAppend] failed:", {
            message: err?.message,
            code: err?.code,
            action: data?.action,
        });
        return null;
    }
};

/* =========================================================
   Dashboard query helper
   ---------------------------------------------------------
   FIX: `order` must use Sequelize ATTRIBUTE names
   (`createdAt`), not raw column names (`created_at`).
   Index definitions above correctly keep the raw column
   names — those are DDL.
========================================================= */

ModeratorAuditLog.queryPage = function queryPage({
    moderatorId = null,
    action = null,
    targetType = null,
    targetId = null,
    success = null,
    from = null,
    to = null,
    limit = 50,
    offset = 0,
    order = [["createdAt", "DESC"]],   // FIX: createdAt, not created_at
} = {}) {
    const where = {};

    if (moderatorId) where.moderatorId = moderatorId;
    if (action) where.action = action;
    if (targetType) where.targetType = targetType;
    if (targetId) where.targetId = targetId;

    // FIX: only filter on success when the caller asked for it.
    if (success === true || success === false || success === 0 || success === 1) {
        where.success = coerceBoolean(success);
    }

    if (from || to) {
        where.createdAt = {};
        if (from) where.createdAt[Op.gte] = new Date(from);
        if (to) where.createdAt[Op.lte] = new Date(to);
    }

    return ModeratorAuditLog.findAndCountAll({
        where,
        limit: Math.min(Math.max(Number(limit) || 50, 1), 500),
        offset: Math.max(Number(offset) || 0, 0),
        order,
    });
};

/* =========================================================
   ASSOCIATIONS
   ---------------------------------------------------------
   FIX: removed `constraints: false`. The `moderatorId`
   column already declares `references: { model: "moderators",
   key: "id" }`, which generates the FK. `constraints: false`
   on the association was a no-op that misrepresented intent.
========================================================= */

ModeratorAuditLog.associate = function associate(models) {
    if (models && models.Moderator) {
        if (!ModeratorAuditLog.associations.moderator) {
            ModeratorAuditLog.belongsTo(models.Moderator, {
                foreignKey: "moderatorId",
                as: "moderator",
                onDelete: "SET NULL",
                onUpdate: "CASCADE",
            });
        }
    }
};

/* =========================================================
   EXPORT
========================================================= */

module.exports = ModeratorAuditLog;
module.exports.LIMITS = LIMITS;
module.exports.ALLOWED_METHODS = ALLOWED_METHODS;
module.exports.ALLOWED_ROLES = ALLOWED_ROLES;