"use strict";

/* =========================================================
   SJR CROWNIA
   ADMIN AUDIT LOG (SEQUELIZE)

   FILE:
   src/models/admin/AdminAuditLog.js
   ========================================================= */

const { DataTypes, Op } = require("sequelize");

const { sequelize } = require("../../config/db");

/* =========================================================
   FIELD LIMITS (single source of truth)
========================================================= */

const LIMITS = Object.freeze({
    adminEmail:     { min: 3, max: 320 },
    adminRole:      { min: 1, max: 32  },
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

const ALLOWED_ROLES = Object.freeze([
    "super_admin", "admin", "moderator",
]);

/* UUID v4 regex used by the adminId validator. */
const UUID_V4_REGEX =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/* Action format: "seller.approve" or a single verb (e.g. login). */
const ACTION_REGEX = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)*$/;

/* Permissions always use "resource.verb" form. */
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
    if (n === 0) return null; // Node default before response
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

const AdminAuditLog = sequelize.define(
    "AdminAuditLog",
    {
        id: {
            type: DataTypes.UUID,
            defaultValue: DataTypes.UUIDV4,
            primaryKey: true,
            validate: {
                isUUID: { args: 4, msg: "id must be a valid UUID v4." },
            },
        },

        adminId: {
            type: DataTypes.UUID,
            allowNull: true,
            field: "admin_id",
            references: { model: "admins", key: "id" },
            onDelete: "SET NULL",
            onUpdate: "CASCADE",
            validate: {
                isUUIDOrNull(value) {
                    if (value === null || value === undefined) return;
                    if (typeof value !== "string" || !UUID_V4_REGEX.test(value)) {
                        throw new Error(
                            "adminId must be a valid UUID v4 or null."
                        );
                    }
                },
            },
        },

        adminEmail: {
            type: DataTypes.STRING(LIMITS.adminEmail.max),
            allowNull: true,
            field: "admin_email",
            set(value) {
                const clean = sanitizeString(value, LIMITS.adminEmail.max);
                this.setDataValue(
                    "adminEmail",
                    clean ? clean.toLowerCase() : null
                );
            },
            validate: {
                len: {
                    args: [LIMITS.adminEmail.min, LIMITS.adminEmail.max],
                    msg: `adminEmail must be between ${LIMITS.adminEmail.min} and ${LIMITS.adminEmail.max} characters.`,
                },
                isEmailOrNull(value) {
                    if (value === null || value === undefined || value === "") return;
                    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
                        throw new Error(
                            "adminEmail must be a valid email address."
                        );
                    }
                },
            },
        },

        adminRole: {
            type: DataTypes.STRING(LIMITS.adminRole.max),
            allowNull: true,
            field: "admin_role",
            set(value) {
                const clean = sanitizeString(value, LIMITS.adminRole.max);
                this.setDataValue(
                    "adminRole",
                    clean ? clean.toLowerCase() : null
                );
            },
            validate: {
                len: {
                    args: [LIMITS.adminRole.min, LIMITS.adminRole.max],
                    msg: `adminRole must be between ${LIMITS.adminRole.min} and ${LIMITS.adminRole.max} characters.`,
                },
                isInOrNull(value) {
                    if (value === null || value === undefined || value === "") return;
                    if (!ALLOWED_ROLES.includes(value)) {
                        throw new Error(
                            `adminRole must be one of: ${ALLOWED_ROLES.join(", ")}.`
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
                this.setDataValue(
                    "permissionUsed",
                    clean ? clean.toLowerCase() : null
                );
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
                this.setDataValue(
                    "targetType",
                    clean ? clean.toLowerCase() : null
                );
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
                this.setDataValue(
                    "targetId",
                    sanitizeString(value, LIMITS.targetId.max)
                );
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
                this.setDataValue(
                    "method",
                    clean ? clean.toUpperCase() : null
                );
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
                this.setDataValue(
                    "path",
                    sanitizeString(value, LIMITS.path.max)
                );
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
                this.setDataValue(
                    "ip",
                    sanitizeString(sanitizeIp(value), LIMITS.ip.max)
                );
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
                this.setDataValue(
                    "userAgent",
                    sanitizeString(value, LIMITS.userAgent.max)
                );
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
        modelName: "AdminAuditLog",
        tableName: "admin_audit_logs",
        timestamps: true,
        underscored: true,
        indexes: [
            { fields: ["admin_id"] },
            { fields: ["admin_email"] },
            { fields: ["action"] },
            { fields: ["permission_used"] },
            { fields: ["target_type", "target_id"] },
            { fields: ["created_at"] },
            { fields: ["success"] },
            { fields: ["action", "success"] },
            /* Composite indexes for dashboards. */
            { fields: ["admin_id", "created_at"] },
            { fields: ["action", "created_at"] },
            { fields: ["target_type", "target_id", "created_at"] },
        ],

        validate: {
            targetConsistency() {
                if (this.targetId && !this.targetType) {
                    throw new Error(
                        "targetType is required when targetId is provided."
                    );
                }
            },

            adminIdentityConsistency() {
                if (!this.adminId && !this.adminEmail) {
                    throw new Error(
                        "adminEmail is required when adminId is not set."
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
                truncate("adminEmail", LIMITS.adminEmail.max);
                truncate("adminRole", LIMITS.adminRole.max);
                truncate("action", LIMITS.action.max);
                truncate("permissionUsed", LIMITS.permissionUsed.max);
                truncate("targetType", LIMITS.targetType.max);
                truncate("targetId", LIMITS.targetId.max);
                truncate("method", LIMITS.method.max);
                truncate("path", LIMITS.path.max);
                truncate("ip", LIMITS.ip.max);
                truncate("userAgent", LIMITS.userAgent.max);
            },

            beforeUpdate() {
                const err = new Error(
                    "AdminAuditLog rows are append-only and cannot be updated."
                );
                err.code = "AUDIT_LOG_IMMUTABLE";
                throw err;
            },

            beforeDestroy() {
                const err = new Error(
                    "AdminAuditLog rows are append-only and cannot be deleted."
                );
                err.code = "AUDIT_LOG_IMMUTABLE";
                throw err;
            },

            beforeBulkUpdate() {
                const err = new Error(
                    "AdminAuditLog rows are append-only and cannot be bulk-updated."
                );
                err.code = "AUDIT_LOG_IMMUTABLE";
                throw err;
            },

            beforeBulkDestroy() {
                const err = new Error(
                    "AdminAuditLog rows are append-only and cannot be bulk-deleted."
                );
                err.code = "AUDIT_LOG_IMMUTABLE";
                throw err;
            },

            /* ❌ REMOVED: beforeTruncate is NOT a valid Sequelize v6
               hook. It crashes `sequelize.define()` with
               "Cannot read properties of undefined (reading 'proxies')".
               Truncate protection is enforced via the static
               `truncate` override below. */
        },
    }
);

/* =========================================================
   TRUNCATE GUARD
   ---------------------------------------------------------
   Sequelize v6 has NO `beforeTruncate` / `afterTruncate`
   hooks. `Model.truncate()` bypasses every hook, including
   `beforeBulkDestroy`.

   Shadow the static `truncate` method so any caller —
   including `sequelize.sync({ force: true })` — gets a
   rejected Promise instead of a silent wipe.

   For a real guarantee, also revoke TRUNCATE on the DB role
   used by the app, or add a DB trigger / CHECK constraint.
   Raw SQL bypasses this JavaScript guard.
========================================================= */

AdminAuditLog.truncate = function truncate() {
    const err = new Error(
        "AdminAuditLog rows are append-only and cannot be truncated."
    );
    err.code = "AUDIT_LOG_IMMUTABLE";
    return Promise.reject(err);
};

/* Also block `destroy({ truncate: true })`. */
const _adminAuditLogDestroy = AdminAuditLog.destroy.bind(AdminAuditLog);
AdminAuditLog.destroy = function destroy(options) {
    if (options && options.truncate) {
        const err = new Error(
            "AdminAuditLog rows are append-only and cannot be truncated."
        );
        err.code = "AUDIT_LOG_IMMUTABLE";
        return Promise.reject(err);
    }
    return _adminAuditLogDestroy(options);
};

/* =========================================================
   STATIC CONSTANTS
========================================================= */

AdminAuditLog.LIMITS = LIMITS;
AdminAuditLog.ALLOWED_METHODS = ALLOWED_METHODS;
AdminAuditLog.ALLOWED_ROLES = ALLOWED_ROLES;
AdminAuditLog.UUID_V4_REGEX = UUID_V4_REGEX;
AdminAuditLog.ACTION_REGEX = ACTION_REGEX;
AdminAuditLog.PERMISSION_REGEX = PERMISSION_REGEX;

/* =========================================================
   INSTANCE HELPER
========================================================= */

AdminAuditLog.prototype.toPublicJSON = function toPublicJSON() {
    return {
        id: this.id,
        created_at: this.createdAt,
        admin_id: this.adminId,
        admin_email: this.adminEmail,
        admin_role: this.adminRole,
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

AdminAuditLog.append = async function append(data) {
    const {
        admin = null,
        adminEmail: explicitEmail,
        adminRole: explicitRole,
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
        err.code = "ADMIN_AUDIT_INVALID_INPUT";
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

    const adminObj = admin || null;

    const row = {
        adminId: adminObj?.id ?? null,
        adminEmail:
            explicitEmail ??
            adminObj?.email ??
            adminObj?.adminEmail ??
            null,
        adminRole:
            explicitRole ??
            adminObj?.role ??
            adminObj?.adminRole ??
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

    return AdminAuditLog.create(row, options);
};

AdminAuditLog.tryAppend = async function tryAppend(data) {
    try {
        return await AdminAuditLog.append(data);
    } catch (err) {
        if (process.env.AUDIT_LOG_STRICT === "1") throw err;
        // eslint-disable-next-line no-console
        console.error("[AdminAuditLog.tryAppend] failed:", {
            message: err?.message,
            code: err?.code,
            action: data?.action,
        });
        return null;
    }
};

/* =========================================================
   Dashboard query helper
========================================================= */

AdminAuditLog.queryPage = function queryPage({
    adminId = null,
    action = null,
    targetType = null,
    targetId = null,
    success = null,
    from = null,
    to = null,
    limit = 50,
    offset = 0,
    order = [["created_at", "DESC"]],
} = {}) {
    const where = {};

    if (adminId) where.adminId = adminId;
    if (action) where.action = action;
    if (targetType) where.targetType = targetType;
    if (targetId) where.targetId = targetId;
    if (success !== null) where.success = success;

    if (from || to) {
        where.createdAt = {};
        if (from) where.createdAt[Op.gte] = new Date(from);
        if (to) where.createdAt[Op.lte] = new Date(to);
    }

    return AdminAuditLog.findAndCountAll({
        where,
        limit: Math.min(Math.max(Number(limit) || 50, 1), 500),
        offset: Math.max(Number(offset) || 0, 0),
        order,
    });
};

/* =========================================================
   ASSOCIATIONS
========================================================= */

AdminAuditLog.associate = function associate(models) {
    if (models && models.Admin) {
        /* Idempotency guard — prevents "alias in use" crash
           on hot-reload / double-invocation. */
        if (!AdminAuditLog.associations.admin) {
            AdminAuditLog.belongsTo(models.Admin, {
                foreignKey: "adminId",
                as: "admin",
                onDelete: "SET NULL",
                onUpdate: "CASCADE",
                constraints: false,
            });
        }
    }
};

/* =========================================================
   EXPORT
========================================================= */

module.exports = AdminAuditLog;
module.exports.LIMITS = LIMITS;
module.exports.ALLOWED_METHODS = ALLOWED_METHODS;
module.exports.ALLOWED_ROLES = ALLOWED_ROLES;