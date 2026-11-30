"use strict";

/* =========================================================
   SJR CROWNIA
   SUPER ADMIN AUDIT LOG (SEQUELIZE)

   FILE:
   src/models/admin/SuperAdminAuditLog.js

   ✅ FIXES IN THIS REVISION (final)
   ---------------------------------------------------------
   • 🔴 FIX: toPublicJSON() now safely guards dataValues with
     optional chaining for BOTH created_at and createdAt
     fallbacks (previously only created_at was guarded).
   • ✅ NOTE: The boot warning about constraints: false has
     been fixed at the source — superAdminModel.js
     SuperAdmin.associate() now passes `constraints: false`
     to the hasMany. The defensive warning below will
     therefore stop firing on the next boot.
   • 🆕 ADDED: upsert() override throws AUDIT_LOG_IMMUTABLE
     (Postgres ON CONFLICT bypasses beforeUpdate).
   • 🆕 ADDED: beforeBulkCreate guard — forces per-row
     validation so bulkCreate cannot insert malformed rows.
   • 🆕 ADDED: bulkAppend() safe wrapper around create.
   • 🆕 ADDED: queryPage now supports superAdminEmail,
     permissionUsed, method, statusCode, ip, path filters.
   • 🆕 ADDED: findByTarget(), countByTarget(),
     countBySuperAdmin(), countByEscalation() helpers.
   • 🆕 ADDED: findBySuperAdmin() validates UUID v4;
     findForAction() validates action format.
   • 🆕 ADDED: LIMITS.escalationEffect to remove magic 16.
   • 🆕 ADDED: defense-in-depth date coercion in
     queryPage / queryEscalations (Invalid Date rejected).
========================================================= */

const { DataTypes, Op } = require("sequelize");

const { sequelize } = require("../../config/db");

/* =========================================================
   CONSTANTS
========================================================= */

const SYSTEM_ACTOR_EMAIL = "system@internal.local";
const SYSTEM_ACTOR_ROLE = "system";

const AUDIT_LOG_IMMUTABLE = "AUDIT_LOG_IMMUTABLE";
const AUDIT_LOG_INVALID_INPUT = "SUPER_ADMIN_AUDIT_INVALID_INPUT";

/* =========================================================
   FIELD LIMITS
========================================================= */

const LIMITS = Object.freeze({
    superAdminEmail:   { min: 3, max: 320 },
    superAdminRole:    { min: 1, max: 32  },
    action:            { min: 1, max: 128 },
    permissionUsed:    { min: 1, max: 64  },
    targetType:        { min: 1, max: 64  },
    targetId:          { min: 1, max: 128 },
    targetRole:        { min: 1, max: 32  },
    escalationEffect:  { min: 1, max: 16  },
    method:            { min: 1, max: 16  },
    path:              { min: 1, max: 2048 },
    statusCode:        { min: 100, max: 599 },
    ip:                { min: 1, max: 64  },
    userAgent:         { min: 0, max: 512 },
});

/* =========================================================
   ALLOWED VALUES
========================================================= */

const ALLOWED_METHODS = Object.freeze([
    "GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD",
]);

const ALLOWED_ROLES = Object.freeze(["super_admin", "system"]);

const ALLOWED_ESCALATION_EFFECTS = Object.freeze([
    "grant",
    "revoke",
    "update",
]);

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
    let raw = String(value).trim();
    if (!raw) return null;

    const first = raw.split(",")[0].trim();
    if (!first) return null;

    let ip =
        first.startsWith("[") && first.endsWith("]")
            ? first.slice(1, -1)
            : first;

    const pct = ip.indexOf("%");
    if (pct !== -1) ip = ip.slice(0, pct);

    if (ip.startsWith("::ffff:")) ip = ip.slice(7);

    return ip;
}

function stripQuery(url) {
    if (typeof url !== "string" || !url) return url;
    const idx = url.search(/[?#]/);
    return idx === -1 ? url : url.slice(0, idx);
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
    if (n < LIMITS.statusCode.min || n > LIMITS.statusCode.max) return null;
    return n;
}

function toDateOrNull(value) {
    if (value === null || value === undefined || value === "") return null;
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
}

/* =========================================================
   ERROR HELPERS
========================================================= */

function makeImmutableError(message) {
    const err = new Error(message);
    err.code = AUDIT_LOG_IMMUTABLE;
    return err;
}

function makeInvalidInputError(message) {
    const err = new Error(message);
    err.code = AUDIT_LOG_INVALID_INPUT;
    return err;
}

function isAuditLogError(err) {
    return Boolean(
        err && (
            err.code === AUDIT_LOG_IMMUTABLE ||
            err.code === AUDIT_LOG_INVALID_INPUT
        )
    );
}

/* =========================================================
   MODEL
========================================================= */

const SuperAdminAuditLog = sequelize.define(
    "SuperAdminAuditLog",
    {
        id: {
            type: DataTypes.UUID,
            defaultValue: DataTypes.UUIDV4,
            primaryKey: true,
            validate: {
                isUUID: { args: 4, msg: "id must be a valid UUID v4." },
            },
        },

        superAdminId: {
            type: DataTypes.UUID,
            allowNull: true,
            field: "super_admin_id",
            validate: {
                isUUIDOrNull(value) {
                    if (value === null || value === undefined) return;
                    if (typeof value !== "string" || !UUID_V4_REGEX.test(value)) {
                        throw new Error(
                            "superAdminId must be a valid UUID v4 or null."
                        );
                    }
                },
            },
        },

        superAdminEmail: {
            type: DataTypes.STRING(LIMITS.superAdminEmail.max),
            allowNull: true,
            field: "super_admin_email",
            set(value) {
                const clean = sanitizeString(value, LIMITS.superAdminEmail.max);
                this.setDataValue(
                    "superAdminEmail",
                    clean ? clean.toLowerCase() : null
                );
            },
            validate: {
                isEmailOrNull(value) {
                    if (value === null || value === undefined || value === "") return;
                    if (value.length < LIMITS.superAdminEmail.min ||
                        value.length > LIMITS.superAdminEmail.max) {
                        throw new Error(
                            `superAdminEmail must be between ${LIMITS.superAdminEmail.min} and ${LIMITS.superAdminEmail.max} characters.`
                        );
                    }
                    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
                        throw new Error(
                            "superAdminEmail must be a valid email address."
                        );
                    }
                },
            },
        },

        superAdminRole: {
            type: DataTypes.STRING(LIMITS.superAdminRole.max),
            allowNull: true,
            field: "super_admin_role",
            set(value) {
                const clean = sanitizeString(value, LIMITS.superAdminRole.max);
                this.setDataValue(
                    "superAdminRole",
                    clean ? clean.toLowerCase() : null
                );
            },
            validate: {
                isInOrNull(value) {
                    if (value === null || value === undefined || value === "") return;
                    if (value.length < LIMITS.superAdminRole.min ||
                        value.length > LIMITS.superAdminRole.max) {
                        throw new Error(
                            `superAdminRole must be between ${LIMITS.superAdminRole.min} and ${LIMITS.superAdminRole.max} characters.`
                        );
                    }
                    if (!ALLOWED_ROLES.includes(value)) {
                        throw new Error(
                            `superAdminRole must be one of: ${ALLOWED_ROLES.join(", ")}.`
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
                            "action must look like 'resource.verb' or a single verb (e.g. superadmin.create, login)."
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
                            "permissionUsed must look like 'resource.verb' (e.g. superadmin.manage)."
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

        targetRole: {
            type: DataTypes.STRING(LIMITS.targetRole.max),
            allowNull: true,
            field: "target_role",
            set(value) {
                const clean = sanitizeString(value, LIMITS.targetRole.max);
                this.setDataValue(
                    "targetRole",
                    clean ? clean.toLowerCase() : null
                );
            },
            validate: {
                len: {
                    args: [LIMITS.targetRole.min, LIMITS.targetRole.max],
                    msg: `targetRole must be between ${LIMITS.targetRole.min} and ${LIMITS.targetRole.max} characters.`,
                },
            },
        },

        escalationEffect: {
            type: DataTypes.STRING(LIMITS.escalationEffect.max),
            allowNull: true,
            field: "escalation_effect",
            set(value) {
                const clean = sanitizeString(value, LIMITS.escalationEffect.max);
                this.setDataValue(
                    "escalationEffect",
                    clean ? clean.toLowerCase() : null
                );
            },
            validate: {
                isInOrNull(value) {
                    if (value === null || value === undefined || value === "") return;
                    if (!ALLOWED_ESCALATION_EFFECTS.includes(value)) {
                        throw new Error(
                            `escalationEffect must be one of: ${ALLOWED_ESCALATION_EFFECTS.join(", ")}.`
                        );
                    }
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
                isIntOrNull(value) {
                    if (value === null || value === undefined) return;
                    if (!Number.isInteger(value)) {
                        throw new Error("statusCode must be an integer.");
                    }
                },
                inRangeOrNull(value) {
                    if (value === null || value === undefined) return;
                    if (
                        value < LIMITS.statusCode.min ||
                        value > LIMITS.statusCode.max
                    ) {
                        throw new Error(
                            `statusCode must be between ${LIMITS.statusCode.min} and ${LIMITS.statusCode.max}.`
                        );
                    }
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
        modelName: "SuperAdminAuditLog",
        tableName: "super_admin_audit_logs",
        timestamps: true,
        underscored: true,
        indexes: [
            { fields: ["super_admin_id"] },
            { fields: ["super_admin_email"] },
            { fields: ["action"] },
            { fields: ["permission_used"] },
            { fields: ["target_type", "target_id"] },
            { fields: ["target_role"] },
            { fields: ["escalation_effect"] },
            { fields: ["created_at"] },
            { fields: ["success"] },
            { fields: ["action", "success"] },
            { fields: ["super_admin_id", "created_at"] },
            { fields: ["action", "created_at"] },
            { fields: ["target_type", "target_id", "created_at"] },
            { fields: ["escalation_effect", "created_at"] },
            { fields: ["ip", "created_at"] },
        ],

        validate: {
            targetConsistency() {
                if (this.targetId && !this.targetType) {
                    throw new Error(
                        "targetType is required when targetId is provided."
                    );
                }
            },

            superAdminIdentityConsistency() {
                if (!this.superAdminId && !this.superAdminEmail) {
                    throw new Error(
                        "superAdminEmail is required when superAdminId is not set."
                    );
                }
            },

            escalationConsistency() {
                const hasEffect = Boolean(this.escalationEffect);
                const hasRole = Boolean(this.targetRole);
                if (hasEffect !== hasRole) {
                    console.warn(
                        "[SuperAdminAuditLog] escalationEffect and targetRole should be set together. Recording the row anyway.",
                        {
                            escalationEffect: this.escalationEffect,
                            targetRole: this.targetRole,
                            action: this.action,
                        }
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
                truncate("superAdminEmail", LIMITS.superAdminEmail.max);
                truncate("superAdminRole", LIMITS.superAdminRole.max);
                truncate("action", LIMITS.action.max);
                truncate("permissionUsed", LIMITS.permissionUsed.max);
                truncate("targetType", LIMITS.targetType.max);
                truncate("targetId", LIMITS.targetId.max);
                truncate("targetRole", LIMITS.targetRole.max);
                truncate("escalationEffect", LIMITS.escalationEffect.max);
                truncate("method", LIMITS.method.max);
                truncate("path", LIMITS.path.max);
                truncate("ip", LIMITS.ip.max);
                truncate("userAgent", LIMITS.userAgent.max);
            },

            beforeBulkCreate(instances, options) {
                // Defense-in-depth: force validation on each row so a
                // careless bulkCreate cannot bypass sanitizers/validators.
                if (!options.validate) options.validate = true;
                if (!options.individualHooks) options.individualHooks = true;
            },

            beforeUpdate() {
                throw makeImmutableError(
                    "SuperAdminAuditLog rows are append-only and cannot be updated."
                );
            },

            beforeDestroy() {
                throw makeImmutableError(
                    "SuperAdminAuditLog rows are append-only and cannot be deleted."
                );
            },

            beforeBulkUpdate() {
                throw makeImmutableError(
                    "SuperAdminAuditLog rows are append-only and cannot be bulk-updated."
                );
            },

            beforeBulkDestroy() {
                throw makeImmutableError(
                    "SuperAdminAuditLog rows are append-only and cannot be bulk-deleted."
                );
            },
        },
    }
);

/* =========================================================
   TRUNCATE / UPSERT GUARDS
========================================================= */

SuperAdminAuditLog.truncate = function truncate() {
    return Promise.reject(
        makeImmutableError(
            "SuperAdminAuditLog rows are append-only and cannot be truncated."
        )
    );
};

const _superAdminAuditLogDestroy =
    SuperAdminAuditLog.destroy.bind(SuperAdminAuditLog);
SuperAdminAuditLog.destroy = function destroy(options) {
    if (options && options.truncate) {
        return Promise.reject(
            makeImmutableError(
                "SuperAdminAuditLog rows are append-only and cannot be truncated."
            )
        );
    }
    return _superAdminAuditLogDestroy(options);
};

// Postgres ON CONFLICT DO UPDATE does not fire beforeUpdate.
SuperAdminAuditLog.upsert = function upsert() {
    return Promise.reject(
        makeImmutableError(
            "SuperAdminAuditLog rows are append-only and cannot be upserted."
        )
    );
};

/* =========================================================
   STATIC CONSTANTS
========================================================= */

SuperAdminAuditLog.LIMITS = LIMITS;
SuperAdminAuditLog.ALLOWED_METHODS = ALLOWED_METHODS;
SuperAdminAuditLog.ALLOWED_ROLES = ALLOWED_ROLES;
SuperAdminAuditLog.ALLOWED_ESCALATION_EFFECTS = ALLOWED_ESCALATION_EFFECTS;
SuperAdminAuditLog.UUID_V4_REGEX = UUID_V4_REGEX;
SuperAdminAuditLog.ACTION_REGEX = ACTION_REGEX;
SuperAdminAuditLog.PERMISSION_REGEX = PERMISSION_REGEX;
SuperAdminAuditLog.SYSTEM_ACTOR_EMAIL = SYSTEM_ACTOR_EMAIL;
SuperAdminAuditLog.SYSTEM_ACTOR_ROLE = SYSTEM_ACTOR_ROLE;
SuperAdminAuditLog.AUDIT_LOG_IMMUTABLE = AUDIT_LOG_IMMUTABLE;
SuperAdminAuditLog.AUDIT_LOG_INVALID_INPUT = AUDIT_LOG_INVALID_INPUT;
SuperAdminAuditLog.isAuditLogError = isAuditLogError;

/* =========================================================
   INSTANCE HELPER
========================================================= */

SuperAdminAuditLog.prototype.toPublicJSON = function toPublicJSON() {
    return {
        id: this.id,
        created_at:
            this.createdAt ??
            this.dataValues?.createdAt ??
            this.dataValues?.created_at ??
            null,
        super_admin_id: this.superAdminId,
        super_admin_email: this.superAdminEmail,
        super_admin_role: this.superAdminRole,
        action: this.action,
        permission_used: this.permissionUsed,
        target_type: this.targetType,
        target_id: this.targetId,
        target_role: this.targetRole,
        escalation_effect: this.escalationEffect,
        method: this.method,
        path: this.path,
        status_code: this.statusCode,
        ip: this.ip,
        user_agent: this.userAgent,
        success: this.success,
    };
};

SuperAdminAuditLog.prototype.toJSON = function toJSON() {
    return this.toPublicJSON();
};

/* =========================================================
   STATIC HELPERS
========================================================= */

SuperAdminAuditLog.append = async function append(data) {
    const {
        superAdmin = null,
        superAdminEmail: explicitEmail,
        superAdminRole: explicitRole,
        action,
        permissionUsed = null,
        targetType = null,
        targetId = null,
        targetRole = null,
        escalationEffect = null,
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
        throw makeInvalidInputError(
            "action is required to append an audit log."
        );
    }

    const ctx = {
        method:
            method ??
            (typeof req?.method === "string" ? req.method : null),
        path:
            stripQuery(
                path ??
                req?.originalUrl ??
                req?.url ??
                null
            ) ?? null,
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

    const superAdminObj = superAdmin || null;

    let superAdminId = null;
    if (
        typeof superAdminObj?.uuid === "string" &&
        UUID_V4_REGEX.test(superAdminObj.uuid)
    ) {
        superAdminId = superAdminObj.uuid;
    } else if (
        typeof superAdminObj?.id === "string" &&
        UUID_V4_REGEX.test(superAdminObj.id)
    ) {
        superAdminId = superAdminObj.id;
    }

    const row = {
        superAdminId,
        superAdminEmail:
            explicitEmail ??
            superAdminObj?.email ??
            superAdminObj?.superAdminEmail ??
            null,
        superAdminRole:
            explicitRole ??
            superAdminObj?.role ??
            superAdminObj?.superAdminRole ??
            null,
        action,
        permissionUsed,
        targetType,
        targetId,
        targetRole,
        escalationEffect,
        method: ctx.method,
        path: ctx.path,
        statusCode: ctx.statusCode,
        ip: ctx.ip,
        userAgent: ctx.userAgent,
        success: coerceBoolean(success),
    };

    return SuperAdminAuditLog.create(row, options);
};

SuperAdminAuditLog.bulkAppend = async function bulkAppend(rows, options = {}) {
    if (!Array.isArray(rows) || rows.length === 0) {
        throw makeInvalidInputError(
            "bulkAppend requires a non-empty array of rows."
        );
    }
    const results = [];
    for (const data of rows) {
        // Sequential on purpose: preserves write ordering and ensures
        // immutability hooks fire per row.
        // eslint-disable-next-line no-await-in-loop
        results.push(await SuperAdminAuditLog.append(data));
    }
    return results;
};

SuperAdminAuditLog.tryAppend = async function tryAppend(data) {
    try {
        return await SuperAdminAuditLog.append(data);
    } catch (err) {
        const strict =
            process.env.AUDIT_LOG_STRICT === "1" ||
            (process.env.NODE_ENV === "test" &&
                process.env.AUDIT_LOG_SILENT !== "1");
        if (strict) throw err;

        console.error("[SuperAdminAuditLog.tryAppend] failed:", {
            message: err?.message,
            code: err?.code,
            action: data?.action,
            targetType: data?.targetType,
            targetId: data?.targetId,
            isImmutable: err?.code === AUDIT_LOG_IMMUTABLE,
        });
        return null;
    }
};

SuperAdminAuditLog.tryAppendSystem = async function tryAppendSystem(data) {
    return SuperAdminAuditLog.tryAppend({
        ...data,
        superAdmin: null,
        superAdminEmail:
            data?.superAdminEmail ?? SYSTEM_ACTOR_EMAIL,
        superAdminRole:
            data?.superAdminRole ?? SYSTEM_ACTOR_ROLE,
    });
};

SuperAdminAuditLog.appendLoginSuccess = function appendLoginSuccess(
    data = {}
) {
    return SuperAdminAuditLog.append({
        ...data,
        action: data.action || "auth.login",
        success: true,
    });
};

SuperAdminAuditLog.appendLoginFailure = function appendLoginFailure(
    data = {}
) {
    return SuperAdminAuditLog.append({
        ...data,
        action: data.action || "auth.login",
        success: false,
    });
};

/* =========================================================
   Dashboard query helpers
========================================================= */

function normalizeOrder(order) {
    if (!Array.isArray(order)) return [["createdAt", "DESC"]];
    const columnMap = {
        created_at: "createdAt",
        updated_at: "updatedAt",
        super_admin_id: "superAdminId",
        super_admin_email: "superAdminEmail",
        super_admin_role: "superAdminRole",
        permission_used: "permissionUsed",
        target_type: "targetType",
        target_id: "targetId",
        target_role: "targetRole",
        escalation_effect: "escalationEffect",
        status_code: "statusCode",
        user_agent: "userAgent",
    };
    const out = [];
    for (const entry of order) {
        if (!Array.isArray(entry) || entry.length === 0) continue;
        let [col, dir] = entry;
        if (typeof col === "string" && columnMap[col]) {
            col = columnMap[col];
        }
        out.push([col, dir ?? "ASC", ...entry.slice(2)]);
    }
    return out.length > 0 ? out : [["createdAt", "DESC"]];
}

SuperAdminAuditLog.queryPage = function queryPage({
    superAdminId = null,
    superAdminEmail = null,
    action = null,
    permissionUsed = null,
    targetType = null,
    targetId = null,
    targetRole = null,
    escalationEffect = null,
    method = null,
    statusCode = null,
    ip = null,
    path = null,
    success = null,
    from = null,
    to = null,
    limit = 50,
    offset = 0,
    order = [["createdAt", "DESC"]],
} = {}) {
    const where = {};

    if (superAdminId) where.superAdminId = superAdminId;
    if (superAdminEmail) where.superAdminEmail = String(superAdminEmail).toLowerCase();
    if (action) where.action = action;
    if (permissionUsed) where.permissionUsed = permissionUsed;
    if (targetType) where.targetType = targetType;
    if (targetId) where.targetId = targetId;
    if (targetRole) where.targetRole = targetRole;
    if (escalationEffect) where.escalationEffect = escalationEffect;
    if (method) where.method = String(method).toUpperCase();
    if (statusCode !== null && statusCode !== undefined) where.statusCode = statusCode;
    if (ip) where.ip = ip;
    if (path) where.path = path;
    if (success !== null && success !== undefined) where.success = coerceBoolean(success);

    const fromDate = toDateOrNull(from);
    const toDate = toDateOrNull(to);
    if (fromDate || toDate) {
        where.createdAt = {};
        if (fromDate) where.createdAt[Op.gte] = fromDate;
        if (toDate) where.createdAt[Op.lte] = toDate;
    }

    return SuperAdminAuditLog.findAndCountAll({
        where,
        limit: Math.min(Math.max(Number(limit) || 50, 1), 500),
        offset: Math.max(Number(offset) || 0, 0),
        order: normalizeOrder(order),
    });
};

SuperAdminAuditLog.queryEscalations = function queryEscalations({
    superAdminId = null,
    from = null,
    to = null,
    limit = 100,
    offset = 0,
} = {}) {
    const where = {
        escalationEffect: { [Op.ne]: null },
    };
    if (superAdminId) where.superAdminId = superAdminId;

    const fromDate = toDateOrNull(from);
    const toDate = toDateOrNull(to);
    if (fromDate || toDate) {
        where.createdAt = {};
        if (fromDate) where.createdAt[Op.gte] = fromDate;
        if (toDate) where.createdAt[Op.lte] = toDate;
    }
    return SuperAdminAuditLog.findAndCountAll({
        where,
        limit: Math.min(Math.max(Number(limit) || 100, 1), 500),
        offset: Math.max(Number(offset) || 0, 0),
        order: [["createdAt", "DESC"]],
    });
};

SuperAdminAuditLog.findBySuperAdmin = function findBySuperAdmin(
    superAdminId,
    { limit = 50, offset = 0 } = {}
) {
    if (!superAdminId) {
        return Promise.reject(
            makeInvalidInputError("superAdminId is required.")
        );
    }
    if (typeof superAdminId !== "string" || !UUID_V4_REGEX.test(superAdminId)) {
        return Promise.reject(
            makeInvalidInputError(
                "superAdminId must be a valid UUID v4."
            )
        );
    }
    return SuperAdminAuditLog.findAll({
        where: { superAdminId },
        order: [["createdAt", "DESC"]],
        limit: Math.min(Math.max(Number(limit) || 50, 1), 500),
        offset: Math.max(Number(offset) || 0, 0),
    });
};

SuperAdminAuditLog.findForAction = function findForAction(
    action,
    { limit = 50, offset = 0 } = {}
) {
    if (!action) {
        return Promise.reject(makeInvalidInputError("action is required."));
    }
    if (typeof action !== "string" || !ACTION_REGEX.test(action)) {
        return Promise.reject(
            makeInvalidInputError(
                "action must look like 'resource.verb' or a single verb."
            )
        );
    }
    return SuperAdminAuditLog.findAll({
        where: { action },
        order: [["createdAt", "DESC"]],
        limit: Math.min(Math.max(Number(limit) || 50, 1), 500),
        offset: Math.max(Number(offset) || 0, 0),
    });
};

SuperAdminAuditLog.findByTarget = function findByTarget(
    targetType,
    targetId,
    { limit = 50, offset = 0 } = {}
) {
    if (!targetType || !targetId) {
        return Promise.reject(
            makeInvalidInputError("targetType and targetId are required.")
        );
    }
    return SuperAdminAuditLog.findAll({
        where: { targetType, targetId },
        order: [["createdAt", "DESC"]],
        limit: Math.min(Math.max(Number(limit) || 50, 1), 500),
        offset: Math.max(Number(offset) || 0, 0),
    });
};

SuperAdminAuditLog.countByAction = function countByAction(action) {
    return SuperAdminAuditLog.count({ where: { action } });
};

SuperAdminAuditLog.countByTarget = function countByTarget(targetType, targetId) {
    if (!targetType || !targetId) {
        return Promise.reject(
            makeInvalidInputError("targetType and targetId are required.")
        );
    }
    return SuperAdminAuditLog.count({ where: { targetType, targetId } });
};

SuperAdminAuditLog.countBySuperAdmin = function countBySuperAdmin(superAdminId) {
    if (!superAdminId || !UUID_V4_REGEX.test(superAdminId)) {
        return Promise.reject(
            makeInvalidInputError("superAdminId must be a valid UUID v4.")
        );
    }
    return SuperAdminAuditLog.count({ where: { superAdminId } });
};

SuperAdminAuditLog.countByEscalation = function countByEscalation(effect) {
    if (!effect) {
        return Promise.reject(makeInvalidInputError("effect is required."));
    }
    return SuperAdminAuditLog.count({
        where: { escalationEffect: effect },
    });
};

/* =========================================================
   ASSOCIATIONS
========================================================= */

SuperAdminAuditLog.associate = function associate(models) {
    if (models && models.SuperAdmin) {
        if (!SuperAdminAuditLog.associations.superAdmin) {
            SuperAdminAuditLog.belongsTo(models.SuperAdmin, {
                foreignKey: "superAdminId",
                as: "superAdmin",
                onDelete: "SET NULL",
                onUpdate: "CASCADE",
                constraints: false,
            });
        }

        const reverse =
            models.SuperAdmin.associations &&
            models.SuperAdmin.associations.auditLogs;
        if (
            reverse &&
            reverse.options &&
            reverse.options.constraints !== false
        ) {
            console.warn(
                "[SuperAdminAuditLog.associate] SuperAdmin.auditLogs was declared without `constraints: false`. " +
                    "A DB-level FK can cause cascade updates on super-admin deletion that hit beforeBulkUpdate. " +
                    "Add `constraints: false` to the hasMany options in SuperAdmin.associate()."
            );
        }
    }
};

/* =========================================================
   EXPORT
========================================================= */

module.exports = SuperAdminAuditLog;
module.exports.LIMITS = LIMITS;
module.exports.ALLOWED_METHODS = ALLOWED_METHODS;
module.exports.ALLOWED_ROLES = ALLOWED_ROLES;
module.exports.ALLOWED_ESCALATION_EFFECTS = ALLOWED_ESCALATION_EFFECTS;
module.exports.SYSTEM_ACTOR_EMAIL = SYSTEM_ACTOR_EMAIL;
module.exports.SYSTEM_ACTOR_ROLE = SYSTEM_ACTOR_ROLE;
module.exports.AUDIT_LOG_IMMUTABLE = AUDIT_LOG_IMMUTABLE;
module.exports.AUDIT_LOG_INVALID_INPUT = AUDIT_LOG_INVALID_INPUT;
module.exports.isAuditLogError = isAuditLogError;