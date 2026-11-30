"use strict";

/* =========================================================
   SJR CROWNIA
   ADMIN AUDIT SERVICE

   FILE:
   src/services/admin/adminAuditService.js
   ========================================================= */

const crypto = require("crypto");
const { EventEmitter } = require("events");

/* =========================================================
   CONSTANTS
========================================================= */

const ENV_MAX = Number(process.env.ADMIN_AUDIT_MAX_IN_MEMORY);
const MAX_IN_MEMORY =
    Number.isFinite(ENV_MAX) && ENV_MAX > 0
        ? Math.min(Math.trunc(ENV_MAX), 100000)
        : 5000;

const PERSIST_ENABLED = (() => {
    const raw = process.env.ADMIN_AUDIT_PERSIST;
    if (raw === undefined || raw === null || raw === "") return true;
    const s = String(raw).trim().toLowerCase();
    return !["0", "false", "no", "off", "n"].includes(s);
})();

const LIMITS = Object.freeze({
    admin_id:     { min: 1, max: 128 },
    admin_email:  { min: 1, max: 320 },
    admin_role:   { min: 1, max: 32  },
    action:       { min: 1, max: 128 },
    target_type:  { min: 1, max: 64  },
    target_id:    { min: 1, max: 128 },
    method:       { min: 1, max: 16  },
    path:         { min: 1, max: 2048 },
    ip:           { min: 1, max: 64  },
    user_agent:   { min: 0, max: 512 },
});

const STATUS_CODE_LIMITS = Object.freeze({ min: 100, max: 599 });

const PAGE_LIMITS = Object.freeze({
    page:  { min: 1, max: 100000 },
    limit: { min: 1, max: 200    },
});

const DEFAULT_PAGE_LIMIT = 50;

const ALLOWED_METHODS = Object.freeze([
    "GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD",
]);

const ALLOWED_ROLES = Object.freeze([
    "super_admin", "admin", "moderator",
]);

/* FIX: allow single-segment actions (e.g. "login", "logout"). */
const ACTION_PATTERN = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)*$/;

const ACTION_PREFIX_PATTERN = /^[a-z][a-z0-9_]*$/;

/* =========================================================
   STORAGE
========================================================= */

const logs = [];

const emitter = new EventEmitter();
emitter.setMaxListeners(50);

/* =========================================================
   LOW-LEVEL HELPERS
========================================================= */

function makeId() {
    return crypto.randomUUID();
}

function sanitize(value, max) {
    if (value === null || value === undefined) return null;
    const str = String(value).trim();
    if (!str) return null;
    return str.length > max ? str.slice(0, max) : str;
}

function normalizeIp(ip) {
    if (ip === null || ip === undefined) return null;
    const raw = String(ip).trim();
    if (!raw) return null;

    const first = raw.split(",")[0].trim();
    if (!first) return null;

    const unbracketed =
        first.startsWith("[") && first.endsWith("]")
            ? first.slice(1, -1)
            : first;

    return unbracketed.startsWith("::ffff:")
        ? unbracketed.slice(7)
        : unbracketed;
}

function toSafeInt(value, fallback = null) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.trunc(n);
}

function clampInt(value, min, max) {
    const n = toSafeInt(value, null);
    if (n === null) return null;
    return Math.min(Math.max(n, min), max);
}

function parseDate(value) {
    if (value === null || value === undefined || value === "") return null;
    const d = new Date(value);
    return Number.isFinite(d.getTime()) ? d : null;
}

function toStrictBoolean(value, fallback = false) {
    if (value === undefined || value === null || value === "") return fallback;
    if (typeof value === "boolean") return value;
    if (typeof value === "number") return value !== 0;
    const s = String(value).trim().toLowerCase();
    if (["true", "1", "yes", "y", "on"].includes(s)) return true;
    if (["false", "0", "no", "n", "off"].includes(s)) return false;
    return fallback;
}

function pick(obj, ...keys) {
    if (!obj || typeof obj !== "object") return undefined;
    for (const k of keys) {
        if (obj[k] !== undefined && obj[k] !== null && obj[k] !== "") {
            return obj[k];
        }
    }
    return undefined;
}

function pickDefined(obj, ...keys) {
    if (!obj || typeof obj !== "object") return undefined;
    for (const k of keys) {
        if (obj[k] !== undefined && obj[k] !== null) {
            return obj[k];
        }
    }
    return undefined;
}

/* =========================================================
   VALIDATION HELPERS
========================================================= */

function validateStringField(value, limits) {
    const clean = sanitize(value, limits.max);
    if (clean === null) return null;
    if (clean.length < limits.min) return null;
    return clean;
}

function validateMethod(value) {
    const clean = sanitize(value, LIMITS.method.max);
    if (!clean) return null;
    const upper = clean.toUpperCase();
    return ALLOWED_METHODS.includes(upper) ? upper : null;
}

function validateRole(value) {
    const clean = sanitize(value, LIMITS.admin_role.max);
    if (!clean) return null;
    const lower = clean.toLowerCase();
    return ALLOWED_ROLES.includes(lower) ? lower : null;
}

function validateAction(value) {
    const clean = sanitize(value, LIMITS.action.max);
    if (!clean) return null;
    const lower = clean.toLowerCase();
    return ACTION_PATTERN.test(lower) ? lower : null;
}

function validateActionPrefix(value) {
    const clean = sanitize(value, LIMITS.action.max);
    if (!clean) return null;
    const lower = clean.toLowerCase();
    if (ACTION_PATTERN.test(lower)) return lower;
    if (ACTION_PREFIX_PATTERN.test(lower)) return lower;
    return null;
}

function validateStatus(value) {
    const n = toSafeInt(value, null);
    if (n === null) return null;
    if (n < STATUS_CODE_LIMITS.min || n > STATUS_CODE_LIMITS.max) {
        return null;
    }
    return n;
}

function validateEmail(value) {
    const clean = sanitize(value, LIMITS.admin_email.max);
    if (!clean) return null;
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)
        ? clean.toLowerCase()
        : null;
}

function validatePath(value) {
    const clean = sanitize(value, LIMITS.path.max);
    if (!clean) return null;
    return clean.startsWith("/") ? clean : null;
}

function validateIp(value) {
    const clean = sanitize(normalizeIp(value), LIMITS.ip.max);
    return clean || null;
}

function validateUserAgent(value) {
    if (value === null || value === undefined) return null;
    return validateStringField(value, LIMITS.user_agent);
}

/* =========================================================
   FILTER / PAGINATION
========================================================= */

function normalizeFilters(filters) {
    const src = filters && typeof filters === "object" ? filters : {};

    const out = {
        admin_id: null,
        admin_email: null,
        action: null,
        action_prefix: null,
        target_type: null,
        target_id: null,
        method: null,
        ip: null,
        success: null,
        status_code: null,
        status_min: null,
        status_max: null,
        from: null,
        to: null,
    };

    const adminId = pick(src, "admin_id", "adminId");
    if (adminId) out.admin_id = validateStringField(adminId, LIMITS.admin_id);

    const adminEmail = pick(src, "admin_email", "adminEmail");
    if (adminEmail) out.admin_email = validateEmail(adminEmail);

    const action = pick(src, "action");
    if (action) out.action = validateAction(action);

    const actionPrefix = pick(src, "action_prefix", "actionPrefix");
    if (actionPrefix) out.action_prefix = validateActionPrefix(actionPrefix);

    const targetType = pick(src, "target_type", "targetType");
    if (targetType) {
        out.target_type = validateStringField(targetType, LIMITS.target_type);
    }

    const targetId = pick(src, "target_id", "targetId");
    if (targetId) out.target_id = validateStringField(targetId, LIMITS.target_id);

    const method = pick(src, "method");
    if (method) out.method = validateMethod(method);

    const ip = pick(src, "ip");
    if (ip) out.ip = validateIp(ip);

    const success = pickDefined(src, "success");
    if (success !== undefined) {
        const b = toStrictBoolean(success, null);
        if (b !== null) out.success = b;
    }

    const statusCode = pickDefined(src, "status_code", "statusCode");
    if (statusCode !== undefined && statusCode !== null && statusCode !== "") {
        out.status_code = validateStatus(statusCode);
    }

    const statusMin = pickDefined(src, "status_min", "statusMin");
    if (statusMin !== undefined && statusMin !== null && statusMin !== "") {
        const n = toSafeInt(statusMin, null);
        if (
            n !== null &&
            n >= STATUS_CODE_LIMITS.min &&
            n <= STATUS_CODE_LIMITS.max
        ) {
            out.status_min = n;
        }
    }

    const statusMax = pickDefined(src, "status_max", "statusMax");
    if (statusMax !== undefined && statusMax !== null && statusMax !== "") {
        const n = toSafeInt(statusMax, null);
        if (
            n !== null &&
            n >= STATUS_CODE_LIMITS.min &&
            n <= STATUS_CODE_LIMITS.max
        ) {
            out.status_max = n;
        }
    }

    if (
        out.status_min !== null &&
        out.status_max !== null &&
        out.status_min > out.status_max
    ) {
        const tmp = out.status_min;
        out.status_min = out.status_max;
        out.status_max = tmp;
    }

    const from = parseDate(pick(src, "from", "from_date", "fromDate"));
    const to = parseDate(pick(src, "to", "to_date", "toDate"));

    if (from) out.from = from.toISOString();
    if (to) out.to = to.toISOString();

    if (
        out.from &&
        out.to &&
        new Date(out.from).getTime() > new Date(out.to).getTime()
    ) {
        const tmp = out.from;
        out.from = out.to;
        out.to = tmp;
    }

    return out;
}

function normalizePagination(page, limit, defaultLimit) {
    return {
        page:
            clampInt(page, PAGE_LIMITS.page.min, PAGE_LIMITS.page.max) ?? 1,
        limit:
            clampInt(limit, PAGE_LIMITS.limit.min, PAGE_LIMITS.limit.max) ??
            Math.min(defaultLimit, PAGE_LIMITS.limit.max),
    };
}

/* =========================================================
   PREDICATE
========================================================= */

function makePredicate(filters) {
    const fromMs = filters.from ? new Date(filters.from).getTime() : null;
    const toMs = filters.to ? new Date(filters.to).getTime() : null;

    return function predicate(entry) {
        if (filters.admin_id && entry.admin_id !== filters.admin_id) return false;
        if (filters.admin_email && entry.admin_email !== filters.admin_email) return false;
        if (filters.action && entry.action !== filters.action) return false;
        if (
            filters.action_prefix &&
            !String(entry.action || "").startsWith(filters.action_prefix)
        ) return false;
        if (filters.target_type && entry.target_type !== filters.target_type) return false;
        if (filters.target_id && entry.target_id !== filters.target_id) return false;
        if (filters.method && entry.method !== filters.method) return false;
        if (filters.ip && entry.ip !== filters.ip) return false;
        if (filters.success !== null && entry.success !== filters.success) return false;
        if (filters.status_code !== null && entry.status_code !== filters.status_code) return false;
        if (filters.status_min !== null) {
            if (
                typeof entry.status_code !== "number" ||
                entry.status_code < filters.status_min
            ) return false;
        }
        if (filters.status_max !== null) {
            if (
                typeof entry.status_code !== "number" ||
                entry.status_code > filters.status_max
            ) return false;
        }
        if (fromMs !== null) {
            const t = new Date(entry.created_at).getTime();
            if (!Number.isFinite(t) || t < fromMs) return false;
        }
        if (toMs !== null) {
            const t = new Date(entry.created_at).getTime();
            if (!Number.isFinite(t) || t > toMs) return false;
        }
        return true;
    };
}

/* =========================================================
   PERSISTENCE
========================================================= */

function resolveAdminAuditLogModel() {
    try {
        // eslint-disable-next-line global-require
        const direct = require("../../models/admin/AdminAuditLog");
        if (direct && typeof direct.create === "function") return direct;
    } catch (err) {
        /* fall through */
    }

    try {
        // eslint-disable-next-line global-require
        const barrel = require("../../models");
        const candidate =
            barrel?.AdminAuditLog || barrel?.models?.AdminAuditLog || null;
        if (candidate && typeof candidate.create === "function") return candidate;
    } catch (err) {
        if (process.env.NODE_ENV === "production") {
            console.error("[ADMIN_AUDIT_MODEL_REQUIRE_ERROR]", err?.message || err);
        }
    }

    return null;
}

async function persist(record) {
    if (!PERSIST_ENABLED) return null;

    const AdminAuditLog = resolveAdminAuditLogModel();
    if (!AdminAuditLog) return null;

    try {
        return await AdminAuditLog.create({
            id: record.id,
            adminId: record.admin_id || null,
            adminEmail: record.admin_email || null,
            adminRole: record.admin_role || null,
            action: record.action,
            targetType: record.target_type || null,
            targetId: record.target_id || null,
            method: record.method || null,
            path: record.path || null,
            statusCode: record.status_code ?? null,
            ip: record.ip || null,
            userAgent: record.user_agent || null,
            success: Boolean(record.success),
            createdAt: record.created_at,
        });
    } catch (err) {
        const isUnique =
            err &&
            (err.name === "SequelizeUniqueConstraintError" ||
                err.parent?.code === "23505" ||
                err.parent?.errno === 1062 ||
                err.original?.code === "SQLITE_CONSTRAINT_UNIQUE" ||
                err.original?.code === "SQLITE_CONSTRAINT_PRIMARYKEY");
        if (isUnique) return null;
        throw err;
    }
}

function safePersist(record) {
    if (!PERSIST_ENABLED) return Promise.resolve(null);

    return Promise.resolve()
        .then(() => persist(record))
        .catch((error) => {
            console.error("[ADMIN_AUDIT_PERSIST_ERROR]", {
                id: record?.id,
                action: record?.action,
                error,
            });
            emitter.emit("persist-error", { record, error });
            return null;
        });
}

/* =========================================================
   RECORD NORMALIZATION
========================================================= */

function buildRecord(entry) {
    const adminId = pickDefined(entry, "admin_id", "adminId");
    const adminEmail = pickDefined(entry, "admin_email", "adminEmail");
    const adminRole = pickDefined(entry, "admin_role", "adminRole");

    const action = validateAction(entry.action);
    if (!action) return null;

    const targetType = pickDefined(entry, "target_type", "targetType");
    const targetId = pickDefined(entry, "target_id", "targetId");
    const userAgent = pickDefined(entry, "user_agent", "userAgent");
    const statusCode = pickDefined(entry, "status_code", "statusCode");

    return {
        id: makeId(),
        created_at: new Date().toISOString(),

        admin_id: adminId !== undefined
            ? validateStringField(adminId, LIMITS.admin_id)
            : null,
        admin_email: adminEmail !== undefined
            ? validateEmail(adminEmail)
            : null,
        admin_role: adminRole !== undefined
            ? validateRole(adminRole)
            : null,

        action,

        target_type: targetType !== undefined
            ? validateStringField(targetType, LIMITS.target_type)
            : null,
        target_id: targetId !== undefined
            ? validateStringField(targetId, LIMITS.target_id)
            : null,

        method: validateMethod(entry.method),
        path: validatePath(entry.path),

        status_code: statusCode !== undefined
            ? validateStatus(statusCode)
            : null,

        ip: validateIp(entry.ip),
        user_agent: userAgent !== undefined
            ? validateUserAgent(userAgent)
            : null,

        success: toStrictBoolean(entry.success, false),
    };
}

/* =========================================================
   SHARED INGEST
========================================================= */

function ingest(entry, { awaitPersist }) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
        emitter.emit("dropped", { reason: "invalid_entry", entry });
        return { record: null, persistPromise: null };
    }

    const record = buildRecord(entry);

    if (!record) {
        if (process.env.NODE_ENV !== "production") {
            console.warn(
                "[ADMIN_AUDIT] Dropped record with invalid action:",
                entry.action
            );
        }
        emitter.emit("dropped", { reason: "invalid_action", entry });
        return { record: null, persistPromise: null };
    }

    const frozen = Object.freeze(record);
    logs.push(frozen);

    if (logs.length > MAX_IN_MEMORY) {
        const dropped = logs.length - MAX_IN_MEMORY;
        logs.splice(0, dropped);

        if (process.env.NODE_ENV !== "production") {
            console.warn(
                `[ADMIN_AUDIT] Trimmed ${dropped} oldest entries from memory buffer.`
            );
        }
        emitter.emit("trim", { dropped });
    }

    const persistPromise = safePersist(frozen);
    const finalPromise = awaitPersist ? persistPromise : null;

    emitter.emit("record", frozen);

    return { record: frozen, persistPromise: finalPromise };
}

/* =========================================================
   SERVICE
========================================================= */

const adminAuditService = {
    MAX_IN_MEMORY,
    LIMITS,
    STATUS_CODE_LIMITS,
    PAGE_LIMITS,
    DEFAULT_PAGE_LIMIT,
    ALLOWED_METHODS,
    ALLOWED_ROLES,
    PERSIST_ENABLED,

    record(entry = {}) {
        try {
            const { record } = ingest(entry, { awaitPersist: false });
            return record;
        } catch (error) {
            console.error("[ADMIN_AUDIT_RECORD_ERROR]", error);
            emitter.emit("record-error", { entry, error });
            return null;
        }
    },

    async recordAsync(entry = {}) {
        try {
            const { record, persistPromise } = ingest(entry, {
                awaitPersist: true,
            });
            if (!record) return null;
            if (persistPromise) await persistPromise;
            return record;
        } catch (error) {
            console.error("[ADMIN_AUDIT_RECORD_ASYNC_ERROR]", error);
            emitter.emit("record-error", { entry, error });
            return null;
        }
    },

    list(params = {}) {
        const src = params && typeof params === "object" ? params : {};
        const filters = normalizeFilters(src);
        const { page, limit } = normalizePagination(
            src.page,
            src.limit,
            DEFAULT_PAGE_LIMIT
        );

        const predicate = makePredicate(filters);

        const start = (page - 1) * limit;
        const end = start + limit;

        const collected = [];
        for (let i = logs.length - 1; i >= 0; i--) {
            if (predicate(logs[i])) collected.push(logs[i]);
        }

        const total = collected.length;
        const items = collected.slice(start, end);

        return { items, total, page, limit };
    },

    count(params = {}) {
        const src = params && typeof params === "object" ? params : {};
        const filters = normalizeFilters(src);
        const predicate = makePredicate(filters);

        let total = 0;
        for (let i = logs.length - 1; i >= 0; i--) {
            if (predicate(logs[i])) total++;
        }
        return total;
    },

    findById(id) {
        if (typeof id !== "string") return null;
        const clean = id.trim();
        if (!clean) return null;
        for (let i = logs.length - 1; i >= 0; i--) {
            if (logs[i].id === clean) return logs[i];
        }
        return null;
    },

    stats() {
        const byAction = Object.create(null);
        const byAdmin = Object.create(null);
        let failures = 0;
        let successes = 0;

        for (const entry of logs) {
            byAction[entry.action] = (byAction[entry.action] || 0) + 1;
            if (entry.admin_id) {
                byAdmin[entry.admin_id] = (byAdmin[entry.admin_id] || 0) + 1;
            }
            if (entry.success) successes++;
            else failures++;
        }

        return {
            size: logs.length,
            max_in_memory: MAX_IN_MEMORY,
            successes,
            failures,
            by_action: byAction,
            by_admin: byAdmin,
        };
    },

    on(event, handler) {
        if (typeof handler !== "function") {
            throw new TypeError(
                "adminAuditService.on(event, handler): handler must be a function."
            );
        }
        emitter.on(event, handler);
        return () => emitter.off(event, handler);
    },

    off(event, handler) {
        if (typeof handler !== "function") return;
        emitter.off(event, handler);
    },

    middleware(options = {}) {
        const {
            action,
            targetType = null,
            targetId = null,
            derive = null,
            includeSuccessOnly = false,
        } = options || {};

        /* FIX: fail fast at factory time if `action` is missing
           or of the wrong type — otherwise every request will
           be silently dropped by `validateAction`. */
        if (
            typeof action !== "function" &&
            typeof action !== "string"
        ) {
            throw new TypeError(
                "adminAuditService.middleware({ action }): " +
                "`action` must be a string or a function (req) => string."
            );
        }

        const resolve = (v, req) => (typeof v === "function" ? v(req) : v);

        return function adminAuditMiddleware(req, res, next) {
            res.on("finish", () => {
                try {
                    if (includeSuccessOnly && res.statusCode >= 400) return;
                    const ctx =
                        typeof derive === "function"
                            ? derive(req) || {}
                            : {};

                    adminAuditService.record({
                        admin: ctx.admin || null,
                        admin_id:
                            ctx.admin_id ??
                            ctx.adminId ??
                            ctx.admin?.id ??
                            null,
                        admin_email:
                            ctx.admin_email ??
                            ctx.adminEmail ??
                            ctx.admin?.email ??
                            null,
                        admin_role:
                            ctx.admin_role ??
                            ctx.adminRole ??
                            ctx.admin?.role ??
                            null,
                        action: resolve(action, req),
                        targetType: resolve(targetType, req),
                        targetId: resolve(targetId, req),
                        method: req.method,
                        path: req.originalUrl || req.url,
                        statusCode: res.statusCode,
                        ip: req.ip,
                        userAgent: req.headers?.["user-agent"],
                        success: res.statusCode < 400,
                    });
                } catch (err) {
                    console.error(
                        "[ADMIN_AUDIT_MIDDLEWARE_ERROR]",
                        err?.message || err
                    );
                }
            });

            next();
        };
    },

    _dangerouslyClearAll() {
        if (process.env.NODE_ENV === "production") {
            throw new Error(
                "adminAuditService._dangerouslyClearAll() is disabled in production."
            );
        }
        logs.length = 0;
        emitter.emit("clear");
    },

    _dangerouslySeed(entries = []) {
        if (process.env.NODE_ENV === "production") {
            throw new Error(
                "adminAuditService._dangerouslySeed() is disabled in production."
            );
        }
        if (!Array.isArray(entries)) {
            throw new TypeError(
                "adminAuditService._dangerouslySeed(entries): entries must be an array."
            );
        }
        const created = [];
        for (const e of entries) {
            const r = adminAuditService.record(e);
            if (r) created.push(r);
        }
        return created;
    },
};

/* =========================================================
   EXPORT
========================================================= */

module.exports = adminAuditService;
module.exports.MAX_IN_MEMORY = MAX_IN_MEMORY;
module.exports.LIMITS = LIMITS;
module.exports.STATUS_CODE_LIMITS = STATUS_CODE_LIMITS;
module.exports.PAGE_LIMITS = PAGE_LIMITS;
module.exports.ALLOWED_METHODS = ALLOWED_METHODS;
module.exports.ALLOWED_ROLES = ALLOWED_ROLES;
module.exports.DEFAULT_PAGE_LIMIT = DEFAULT_PAGE_LIMIT;
module.exports.PERSIST_ENABLED = PERSIST_ENABLED;