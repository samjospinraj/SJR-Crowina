"use strict";

/* =========================================================
   SJR CROWNIA
   SUPER ADMIN CATEGORY CONTROLLER

   FILE:
   src/controllers/super_admin/superAdminCategoryController.js

   FIXES IN THIS REVISION (round 13 — sockets completion)
   ---------------------------------------------------------
   • 🟢 ADDED: per-category rooms  →  `category:${id}`
   • 🟢 ADDED: attachSocketHandlers(io)  →  subscribe /
              unsubscribe / ping handlers
   • 🟢 FIXED: double-delivery to SOCKET_ROOM clients when
              SOCKET_ALSO_GLOBAL is on — uses io.except()
   • 🟢 ADDED: envelope version + request_id
   • 🟢 ADDED: socketStats counters (getSocketStats())
   • 🟢 ADDED: namespace support via
              SUPER_ADMIN_CATEGORY_SOCKET_NAMESPACE
   • 🟢 ADDED: reorder payload now includes `ids` so per-
              category rooms get notified
   • 🟢 ADDED: exported SOCKET_ALSO_GLOBAL, SOCKET_NAMESPACE,
              attachSocketHandlers, getSocketStats,
              resolveCategoryRooms, categoryRoom

   PRESERVED FROM ROUND 12
   ---------------------------------------------------------
   • optional Socket.IO broadcasts after every commit
   • create/update read req.file.url via
     resolveIncomingImageUrl
   • update counts req.file as a real field (file-only PATCH)
   • hasIncomingUpload() checks req.file.optimized

   PRESERVED FROM ROUND 11 / EARLIER
   ---------------------------------------------------------
   • Audit prefers SuperAdminAuditLog.tryAppend(), falls
     back to adminAuditService.record()
   • _-prefixed client fields ignored
   • cascadeLevels threads context
   • lock/unlock/activate use LOCK.UPDATE
   • activate requires an active parent
   • All destructive ops run in transactions
========================================================= */

const { Op } = require("sequelize");

const Category = require(
    "../../../models/seller/category/Category"
);

const { sequelize } = require("../../../config/db");

const {
    CATEGORY_LEVELS,
    CATEGORY_MAX_LEVEL,
    CATEGORY_NAME_MIN_LENGTH,
    CATEGORY_NAME_MAX_LENGTH,
    CATEGORY_DESCRIPTION_MAX_LENGTH,
    CATEGORY_IMAGE_MAX_LENGTH,
    CATEGORY_ERROR_CODES,
    CATEGORY_SUCCESS_CODES,
    CATEGORY_SEARCH_CONFIG,
    isValidCategoryLevel,
} = require(
    "../../../constants/seller/category/categoryConstants"
);

/* =========================================================
   AUDIT LOG MODELS / SERVICES
========================================================= */

let SuperAdminAuditLog = null;
try {
    SuperAdminAuditLog = require(
        "../../../models/admin/SuperAdminAuditLog"
    );
    if (
        !SuperAdminAuditLog ||
        typeof SuperAdminAuditLog.tryAppend !== "function"
    ) {
        // eslint-disable-next-line no-console
        console.warn(
            "[SUPER_ADMIN_CATEGORY] SuperAdminAuditLog loaded but has no tryAppend() — audit chain may fail."
        );
    }
} catch (err) {
    SuperAdminAuditLog = null;
    // eslint-disable-next-line no-console
    console.warn(
        "[SUPER_ADMIN_CATEGORY] SuperAdminAuditLog model unavailable — " +
            "falling back to adminAuditService. (" +
            (err && err.message) +
            ")"
    );
}

let adminAuditService = null;
try {
    const mod = require("../../../services/super_admin/superAdminAuthService");
    if (mod && typeof mod.record === "function") {
        adminAuditService = mod;
    } else if (mod && typeof mod === "object") {
        if (typeof mod.log === "function") {
            adminAuditService = { record: mod.log };
        }
    }
} catch (err) {
    adminAuditService = null;
    // eslint-disable-next-line no-console
    console.warn(
        "[SUPER_ADMIN_CATEGORY] adminAuditService unavailable — " +
            "audit fallback disabled. (" +
            (err && err.message) +
            ")"
    );
}

let deleteCategoryImage = null;
try {
    const mod = require(
        "../../../middleware/seller/category/uploadCategoryImage"
    );
    if (mod && typeof mod.deleteCategoryImage === "function") {
        deleteCategoryImage = mod.deleteCategoryImage;
    }
} catch {
    deleteCategoryImage = null;
}

/* =========================================================
   TRACE HELPER
========================================================= */

const TRACE_SILENT =
    String(process.env.SUPER_ADMIN_CATEGORY_LOG_SILENT || "false")
        .toLowerCase() === "true";

function trace(event, fieldsOrFn) {
    if (TRACE_SILENT) return;
    const fields =
        typeof fieldsOrFn === "function" ? fieldsOrFn() : fieldsOrFn;
    const line = {
        ts: new Date().toISOString(),
        event,
        ...(fields && typeof fields === "object" ? fields : {}),
    };
    try {
        // eslint-disable-next-line no-console
        console.log("[SAC_CTRL]", JSON.stringify(line));
    } catch {
        // eslint-disable-next-line no-console
        console.log("[SAC_CTRL]", event);
    }
}

/* =========================================================
   REAL-TIME (SOCKET.IO) — OPTIONAL
========================================================= */

const SOCKET_EVENTS = Object.freeze({
    CREATED:        "category:created",
    UPDATED:        "category:updated",
    SOFT_DELETED:   "category:deleted",
    RESTORED:       "category:restored",
    BULK_RESTORED:  "category:bulk_restored",
    REORDERED:      "category:reordered",
    HARD_DELETED:   "category:hard_deleted",
    LOCKED:         "category:locked",
    UNLOCKED:       "category:unlocked",
    ACTIVATED:      "category:activated",
    DEACTIVATED:    "category:deactivated",
});

const SOCKET_ROOM = (() => {
    const raw = String(
        process.env.SUPER_ADMIN_CATEGORY_SOCKET_ROOM || ""
    ).trim();
    return raw || "admin:categories";
})();

const SOCKET_ALSO_GLOBAL =
    String(process.env.SUPER_ADMIN_CATEGORY_SOCKET_GLOBAL || "false")
        .toLowerCase() === "true";

const SOCKET_NAMESPACE =
    String(
        process.env.SUPER_ADMIN_CATEGORY_SOCKET_NAMESPACE || ""
    ).trim() || null;

const SOCKET_ENVELOPE_VERSION = 1;

const socketStats = {
    emitted: 0,
    failed: 0,
    skipped: 0,
    handlersAttached: 0,
};

let socketIO = null;
let handlersAttached = false;

function setIO(io) {
    if (!io) {
        socketIO = null;
        trace("socket.setIO", { ok: false, reason: "no_io" });
        return null;
    }

    let target = io;
    if (SOCKET_NAMESPACE && typeof io.of === "function") {
        try {
            target = io.of(SOCKET_NAMESPACE);
        } catch {
            target = io;
        }
    }

    if (
        target &&
        typeof target.emit === "function" &&
        (typeof target.to === "function" || SOCKET_ALSO_GLOBAL)
    ) {
        socketIO = target;
        trace("socket.setIO", {
            ok: true,
            room: SOCKET_ROOM,
            namespace: SOCKET_NAMESPACE,
        });
    } else {
        socketIO = null;
        trace("socket.setIO", { ok: false, reason: "invalid_io" });
    }
    return socketIO;
}

function resolveIO(req) {
    if (socketIO && typeof socketIO.emit === "function") return socketIO;

    try {
        const app = req && req.app;
        if (app && typeof app.get === "function") {
            let io = app.get("io");
            if (io && SOCKET_NAMESPACE && typeof io.of === "function") {
                try {
                    io = io.of(SOCKET_NAMESPACE);
                } catch {
                    /* keep original */
                }
            }
            if (io && typeof io.emit === "function") return io;
        }
    } catch {
        /* ignore */
    }

    if (req && req.io && typeof req.io.emit === "function") {
        return req.io;
    }

    return null;
}

function socketActor(req, adminId) {
    const principal =
        (req && req.superAdmin) ||
        (req && req.admin) ||
        (req && req.user) ||
        null;

    return {
        id: adminId,
        role:
            (principal && principal.role) ||
            (req && req.authRole) ||
            "super_admin",
        email: (principal && principal.email) || null,
        name:
            principal && typeof principal.name === "string" && principal.name
                ? principal.name
                : null,
        scope: "super_admin",
    };
}

function categoryRoom(id) {
    return `category:${id}`;
}

/**
 * Compute the set of rooms a payload should be broadcast to.
 * Always includes SOCKET_ROOM; also adds per-category rooms
 * derived from the payload (or explicit override).
 */
function resolveCategoryRooms(payload, options) {
    const rooms = new Set([SOCKET_ROOM]);

    const addId = (id) => {
        if (typeof id === "string" && UUID_V4_PATTERN.test(id)) {
            rooms.add(categoryRoom(id));
        }
    };

    if (options && options.categoryId) addId(options.categoryId);

    if (payload && typeof payload === "object") {
        if (payload.category && payload.category.id) {
            addId(payload.category.id);
        }
        if (payload.deleted_id) addId(payload.deleted_id);
        if (payload.id) addId(payload.id);

        if (Array.isArray(payload.affected_ids)) {
            payload.affected_ids.forEach(addId);
        }
        if (Array.isArray(payload.ids)) {
            payload.ids.forEach(addId);
        }
        if (Array.isArray(payload.restored)) {
            payload.restored.forEach(addId);
        }
        if (Array.isArray(payload.failed)) {
            payload.failed.forEach((entry) => {
                if (entry && entry.id) addId(entry.id);
            });
        }
    }

    return [...rooms];
}

function emitCategoryEvent(req, event, payload, options) {
    const io = resolveIO(req);
    if (!io) {
        socketStats.skipped += 1;
        trace("socket.emit.skip", { event, reason: "no_io" });
        return false;
    }

    try {
        const envelope = {
            event,
            version: SOCKET_ENVELOPE_VERSION,
            ts: new Date().toISOString(),
            request_id: (req && req.id) || null,
            ...(payload && typeof payload === "object" ? payload : {}),
        };

        const rooms = resolveCategoryRooms(payload, options);

        if (typeof io.to === "function") {
            // Union emit — Socket.IO de-duplicates per client.
            io.to(rooms).emit(event, envelope);

            if (SOCKET_ALSO_GLOBAL) {
                if (typeof io.except === "function") {
                    io.except(rooms).emit(event, envelope);
                } else if (typeof io.emit === "function") {
                    // Fallback for very old Socket.IO — accept
                    // possible double-delivery rather than drop.
                    io.emit(event, envelope);
                }
            }
        } else if (typeof io.emit === "function") {
            io.emit(event, envelope);
        }

        socketStats.emitted += 1;
        trace("socket.emit", {
            event,
            rooms,
            global: SOCKET_ALSO_GLOBAL,
        });
        return true;
    } catch (err) {
        socketStats.failed += 1;
        logger.warn("socket.emit.failed", {
            ...requestContext(req),
            event,
            error_message: err?.message || String(err),
        });
        return false;
    }
}

/* ---------------------------------------------------------
   Client-facing subscription handlers
   ---------------------------------------------------------
   Mount once with:  attachSocketHandlers(io)
   - auto-joins the admin room on connect
   - lets a client join / leave a specific category room
   - echoes ping/pong for liveness checks
   Safe to call with an unset io (no-op, returns false).
--------------------------------------------------------- */

function attachSocketHandlers(io, options) {
    if (handlersAttached) {
        trace("socket.handlers.skip", { reason: "already_attached" });
        return false;
    }

    const target = io || socketIO;
    if (!target || typeof target.on !== "function") {
        trace("socket.handlers.skip", { reason: "invalid_io" });
        return false;
    }

    const opts = options && typeof options === "object" ? options : {};

    if (typeof opts.authMiddleware === "function") {
        try {
            target.use(opts.authMiddleware);
        } catch (err) {
            logger.warn("socket.handlers.auth_middleware_failed", {
                error_message: err?.message || String(err),
            });
        }
    }

    target.on("connection", (socket) => {
        try {
            if (typeof socket.join === "function") {
                socket.join(SOCKET_ROOM);
            }
        } catch {
            /* ignore */
        }

        socket.on("category:subscribe", (categoryId) => {
            if (
                typeof categoryId === "string" &&
                UUID_V4_PATTERN.test(categoryId)
            ) {
                try {
                    socket.join(categoryRoom(categoryId));
                    socket.emit("category:subscribed", {
                        id: categoryId,
                        ts: new Date().toISOString(),
                    });
                } catch {
                    /* ignore */
                }
            } else {
                socket.emit("category:subscribe_error", {
                    reason: "invalid_id",
                    ts: new Date().toISOString(),
                });
            }
        });

        socket.on("category:unsubscribe", (categoryId) => {
            if (typeof categoryId === "string") {
                try {
                    socket.leave(categoryRoom(categoryId));
                    socket.emit("category:unsubscribed", {
                        id: categoryId,
                        ts: new Date().toISOString(),
                    });
                } catch {
                    /* ignore */
                }
            }
        });

        socket.on("category:ping", (ack) => {
            const ts = new Date().toISOString();
            if (typeof ack === "function") {
                try {
                    ack({ ts, room: SOCKET_ROOM });
                } catch {
                    /* ignore */
                }
            } else {
                try {
                    socket.emit("category:pong", { ts, room: SOCKET_ROOM });
                } catch {
                    /* ignore */
                }
            }
        });
    });

    handlersAttached = true;
    socketStats.handlersAttached += 1;
    trace("socket.handlers.attached", {
        room: SOCKET_ROOM,
        namespace: SOCKET_NAMESPACE,
    });
    return true;
}

function getSocketStats() {
    return { ...socketStats, attached: handlersAttached };
}

/* =========================================================
   LIMITS
========================================================= */

const LIMITS = Object.freeze({
    name:        { min: CATEGORY_NAME_MIN_LENGTH, max: CATEGORY_NAME_MAX_LENGTH },
    description: { min: 0, max: CATEGORY_DESCRIPTION_MAX_LENGTH },
    image:       { min: 0, max: CATEGORY_IMAGE_MAX_LENGTH },
    order:       { min: 0, max: 100000 },
    reorder:     { min: 1, max: 500 },
    bulkRestore: { min: 1, max: 200 },
    page:        { min: 1, max: 100000 },
    limit:       { min: 1, max: 200 },
    reason:      { min: 1, max: 500 },
});

const MAX_CASCADE_NODES = 5000;
const MAX_REORDER_ENTRIES = LIMITS.reorder.max;
const MAX_BULK_RESTORE = LIMITS.bulkRestore.max;

const UUID_V4_PATTERN =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const NUMERIC_ID_PATTERN = /^\d+$/;

const CREATE_ALLOWED_FIELDS = new Set([
    "name",
    "description",
    "image",
    "parentId",
    "level",
    "isActive",
    "isLocked",
]);

const UPDATE_ALLOWED_FIELDS = new Set([
    "name",
    "description",
    "image",
    "parentId",
    "level",
    "isActive",
    "isLocked",
]);

const LIST_ALLOWED_QUERY_KEYS = new Set([
    "page",
    "limit",
    "status",
    "parentId",
    "level",
    "search",
    "includeDeleted",
    "locked",
    "sortBy",
    "sortOrder",
]);

const SAFE_SORT_COLUMNS = new Set([
    "order",
    "createdAt",
    "updatedAt",
    "name",
    "level",
]);

const CATEGORY_HAS_ORDER_COLUMN = (() => {
    try {
        return Boolean(
            Category.rawAttributes &&
            Object.prototype.hasOwnProperty.call(
                Category.rawAttributes,
                "order"
            )
        );
    } catch {
        return false;
    }
})();

const CACHED_DIALECT = (() => {
    try {
        if (
            Category &&
            Category.sequelize &&
            typeof Category.sequelize.getDialect === "function"
        ) {
            return Category.sequelize.getDialect();
        }
    } catch { /* ignore */ }
    return "unknown";
})();

const CACHED_LIKE_OP = CACHED_DIALECT === "postgres" ? Op.iLike : Op.like;

/* =========================================================
   LOGGER
========================================================= */

const LOG_SILENT =
    String(process.env.SUPER_ADMIN_CATEGORY_LOG_SILENT || "false")
        .toLowerCase() === "true";

const LOG_LEVELS = Object.freeze({
    error: 0,
    warn: 1,
    info: 2,
    debug: 3,
});

let LOG_LEVEL = (() => {
    const raw = String(process.env.LOG_LEVEL || "info").toLowerCase();
    return LOG_LEVELS[raw] !== undefined ? LOG_LEVELS[raw] : LOG_LEVELS.info;
})();

const LOGGER_PREFIX = "[SUPER_ADMIN_CATEGORY]";

function logAt(level, event, payloadOrFn) {
    if (LOG_SILENT) return;
    if (LOG_LEVELS[level] > LOG_LEVEL) return;

    const payload =
        typeof payloadOrFn === "function" ? payloadOrFn() : payloadOrFn;

    const line = {
        ts: new Date().toISOString(),
        level,
        event,
        ...(payload && typeof payload === "object" ? payload : {}),
    };

    let text;
    try {
        text = JSON.stringify(line);
    } catch {
        text = JSON.stringify({
            ts: line.ts,
            level: line.level,
            event: line.event,
            serialization_error: true,
        });
    }

    const method =
        level === "error" ? "error" : level === "warn" ? "warn" : "log";

    // eslint-disable-next-line no-console
    console[method](LOGGER_PREFIX, text);
}

const logger = {
    error: (event, payload) => logAt("error", event, payload),
    warn: (event, payload) => logAt("warn", event, payload),
    info: (event, payload) => logAt("info", event, payload),
    debug: (event, payload) => logAt("debug", event, payload),
};

function requestContext(req) {
    if (!req) return {};
    return {
        request_id: req.id || req.requestId || null,
        method: req.method || null,
        path: req.originalUrl || req.url || null,
        ip: req.ip || req.socket?.remoteAddress || null,
        user_agent: req.headers?.["user-agent"] || null,
    };
}

/* =========================================================
   ACTOR CONTEXT
========================================================= */

function actorContext(req, adminId) {
    const rawRole =
        (req && req.authRole) ||
        (req && req.superAdmin && req.superAdmin.role) ||
        (req && req.admin && req.admin.role) ||
        "super_admin";

    const role = rawRole ? String(rawRole).trim().toUpperCase() : null;

    const isSuperAdmin =
        (req && req.isSuperAdmin === true) ||
        role === "SUPER_ADMIN" ||
        role === "SUPERADMIN" ||
        role === "SUPER-ADMIN" ||
        role === "OWNER";

    const isAdmin =
        isSuperAdmin ||
        (req && req.isAdmin === true) ||
        role === "ADMIN";

    return {
        actor: {
            id: adminId,
            role,
            isAdmin,
            isSuperAdmin,
        },
    };
}

/* =========================================================
   IMAGE-UPLOAD HELPERS
========================================================= */

function hasIncomingUpload(req) {
    return Boolean(
        req &&
            req.file &&
            req.file.optimized === true &&
            typeof req.file.url === "string" &&
            req.file.url.length > 0
    );
}

function resolveIncomingImageUrl(req, body) {
    if (hasIncomingUpload(req)) return req.file.url;
    if (body && Object.prototype.hasOwnProperty.call(body, "image")) {
        return body.image;
    }
    return undefined;
}

/* =========================================================
   HELPERS
========================================================= */

function parseStrictPositiveInt(raw) {
    if (raw === undefined || raw === null || raw === "") return null;
    const text = String(raw).trim();
    if (!/^[+-]?\d+$/.test(text)) return null;
    const n = Number(text);
    return Number.isSafeInteger(n) ? n : null;
}

function isPlainObject(value) {
    if (value === null || typeof value !== "object") return false;
    const proto = Object.getPrototypeOf(value);
    return proto === Object.prototype || proto === null;
}

function escapeLikeWildcards(term) {
    return String(term).replace(/[\\%_]/g, "\\$&");
}

function isIgnoredClientField(key) {
    return (
        typeof key === "string" &&
        key.length > 0 &&
        key[0] === "_"
    );
}

function computeUnexpectedFields(obj, allowed) {
    const unexpected = [];
    if (!obj || typeof obj !== "object") return unexpected;
    for (const key of Object.keys(obj)) {
        if (allowed.has(key)) continue;
        if (isIgnoredClientField(key)) continue;
        unexpected.push(key);
    }
    return unexpected;
}

function setNoStore(res) {
    if (typeof res?.set !== "function") return;
    res.set(
        "Cache-Control",
        "no-store, no-cache, must-revalidate, private"
    );
    res.set("Pragma", "no-cache");
}

function getDialect() {
    return CACHED_DIALECT;
}

function caseInsensitiveLikeOp() {
    return CACHED_LIKE_OP;
}

/* =========================================================
   PUBLIC SHAPE
========================================================= */

function toPublicCategory(category) {
    if (!category) return null;

    const data =
        typeof category.toJSON === "function"
            ? category.toJSON()
            : category;

    return {
        id: data.id,
        name: data.name,
        description: data.description,
        image: data.image,

        parentId: data.parentId ?? null,
        level: data.level,
        levelLabel:
            data.level === 0
                ? "category"
                : data.level === 1
                ? "subcategory"
                : "subsubcategory",

        isLocked: Boolean(data.isLocked),
        lockedBy: data.lockedBy ?? null,
        lockedAt: data.lockedAt ?? null,

        isActive: Boolean(data.isActive),

        order: data.order ?? null,

        createdBy: data.createdBy,
        updatedBy: data.updatedBy ?? null,
        deletedBy: data.deletedBy ?? null,

        created_at: data.createdAt,
        updated_at: data.updatedAt,
        deleted_at: data.deletedAt ?? null,
    };
}

/* =========================================================
   ERRORS
========================================================= */

function validationError(code, message) {
    const err = new Error(message);
    err.status = 400;
    err.code = code;
    return err;
}

function notFoundError(code, message) {
    const err = new Error(message);
    err.status = 404;
    err.code = code;
    return err;
}

function conflictError(code, message) {
    const err = new Error(message);
    err.status = 409;
    err.code = code;
    return err;
}

function configError(code, message) {
    const err = new Error(message);
    err.status = 500;
    err.code = code;
    return err;
}

/* =========================================================
   REQUEST HELPERS
========================================================= */

function requireBodyObject(req) {
    const body = req.body;
    if (!body || typeof body !== "object" || Array.isArray(body)) {
        throw validationError(
            "CATEGORY_INVALID_INPUT",
            "Request body must be a JSON object."
        );
    }
    return body;
}

function requireSuperAdminId(req) {
    if (req._saNumericAdminId !== undefined) {
        return req._saNumericAdminId;
    }

    const candidates = [req.superAdmin, req.admin, req.user];

    for (const principal of candidates) {
        if (!principal || typeof principal !== "object") continue;

        const values = [principal.userId, principal.id];
        for (const raw of values) {
            if (typeof raw === "number") {
                if (Number.isInteger(raw) && raw > 0) {
                    req._saNumericAdminId = raw;
                    return raw;
                }
                continue;
            }
            if (
                typeof raw === "string" &&
                NUMERIC_ID_PATTERN.test(raw.trim())
            ) {
                const n = Number(raw.trim());
                if (Number.isSafeInteger(n) && n > 0) {
                    req._saNumericAdminId = n;
                    return n;
                }
            }
        }
    }

    const err = new Error(
        "Super-admin authentication is malformed (no numeric user id)."
    );
    err.status = 401;
    err.code = "SUPER_ADMIN_NOT_AUTHENTICATED";
    throw err;
}

function requireSuperAdminUuid(req) {
    if (Object.prototype.hasOwnProperty.call(req, "_saUuid")) {
        return req._saUuid;
    }

    const candidates = [req.superAdmin, req.admin, req.user];

    for (const principal of candidates) {
        if (!principal || typeof principal !== "object") continue;
        if (
            typeof principal.uuid === "string" &&
            UUID_V4_PATTERN.test(principal.uuid)
        ) {
            req._saUuid = principal.uuid;
            return principal.uuid;
        }
        if (
            typeof principal.id === "string" &&
            UUID_V4_PATTERN.test(principal.id)
        ) {
            req._saUuid = principal.id;
            return principal.id;
        }
    }

    req._saUuid = null;
    return null;
}

function requireUuidParam(value, field = "id") {
    if (typeof value !== "string") {
        throw validationError(
            "CATEGORY_INVALID_ID",
            `${field} must be a valid UUID v4.`
        );
    }
    const clean = value.trim().toLowerCase();
    if (!UUID_V4_PATTERN.test(clean)) {
        throw validationError(
            "CATEGORY_INVALID_ID",
            `${field} must be a valid UUID v4.`
        );
    }
    return clean;
}

function optionalUuid(value, field) {
    if (value === undefined || value === null || value === "") {
        return null;
    }
    if (typeof value !== "string") {
        throw validationError(
            CATEGORY_ERROR_CODES.CATEGORY_INVALID_PARENT,
            `${field} must be a valid UUID v4.`
        );
    }
    const clean = value.trim().toLowerCase();
    if (!UUID_V4_PATTERN.test(clean)) {
        throw validationError(
            CATEGORY_ERROR_CODES.CATEGORY_INVALID_PARENT,
            `${field} must be a valid UUID v4.`
        );
    }
    return clean;
}

/* =========================================================
   FIELD VALIDATORS
========================================================= */

function validateName(value) {
    if (typeof value !== "string") {
        throw validationError(
            CATEGORY_ERROR_CODES.CATEGORY_NAME_REQUIRED,
            "name must be a string."
        );
    }
    const clean = value.trim();
    if (clean.length < LIMITS.name.min) {
        throw validationError(
            CATEGORY_ERROR_CODES.CATEGORY_NAME_TOO_SHORT,
            `name must be at least ${LIMITS.name.min} characters.`
        );
    }
    if (clean.length > LIMITS.name.max) {
        throw validationError(
            CATEGORY_ERROR_CODES.CATEGORY_NAME_TOO_LONG,
            `name must be at most ${LIMITS.name.max} characters.`
        );
    }
    return clean;
}

function validateDescription(value) {
    if (value === undefined || value === null) return null;
    if (typeof value !== "string") {
        throw validationError(
            CATEGORY_ERROR_CODES.CATEGORY_DESCRIPTION_INVALID,
            "description must be a string."
        );
    }
    const clean = value.trim();
    if (clean.length > LIMITS.description.max) {
        throw validationError(
            CATEGORY_ERROR_CODES.CATEGORY_DESCRIPTION_TOO_LONG,
            `description must be at most ${LIMITS.description.max} characters.`
        );
    }
    return clean || null;
}

function validateImage(value) {
    if (value === undefined || value === null) return null;
    if (typeof value !== "string") {
        throw validationError(
            CATEGORY_ERROR_CODES.CATEGORY_IMAGE_INVALID,
            "image must be a string."
        );
    }
    const clean = value.trim();
    if (clean.length > LIMITS.image.max) {
        throw validationError(
            CATEGORY_ERROR_CODES.CATEGORY_IMAGE_TOO_LARGE,
            `image must be at most ${LIMITS.image.max} characters.`
        );
    }
    return clean || null;
}

function validateBoolean(value, field, defaultValue = undefined) {
    if (value === undefined || value === null) return defaultValue;
    if (typeof value === "boolean") return value;
    if (typeof value === "string") {
        const lower = value.trim().toLowerCase();
        if (lower === "true" || lower === "1") return true;
        if (lower === "false" || lower === "0") return false;
    }
    if (typeof value === "number") {
        if (value === 1) return true;
        if (value === 0) return false;
    }
    throw validationError(
        "CATEGORY_INVALID_INPUT",
        `${field} must be a boolean (true/false).`
    );
}

function validateReason(value) {
    if (typeof value !== "string") {
        throw validationError(
            "CATEGORY_INVALID_INPUT",
            "reason is required."
        );
    }
    const clean = value.trim();
    if (clean.length < LIMITS.reason.min) {
        throw validationError(
            "CATEGORY_INVALID_INPUT",
            `reason must be at least ${LIMITS.reason.min} character.`
        );
    }
    if (clean.length > LIMITS.reason.max) {
        throw validationError(
            "CATEGORY_INVALID_INPUT",
            `reason must be at most ${LIMITS.reason.max} characters.`
        );
    }
    return clean;
}

function validateLevel(value, defaultValue = CATEGORY_LEVELS.CATEGORY) {
    if (value === undefined || value === null || value === "") {
        return defaultValue;
    }
    const n = parseStrictPositiveInt(value);
    if (n === null || !isValidCategoryLevel(n)) {
        throw validationError(
            CATEGORY_ERROR_CODES.CATEGORY_INVALID_LEVEL,
            `level must be an integer between ${CATEGORY_LEVELS.CATEGORY} and ${CATEGORY_MAX_LEVEL}.`
        );
    }
    return n;
}

/* =========================================================
   QUERY VALIDATORS
========================================================= */

function parsePagination(query) {
    const rawPage = query.page;
    const rawLimit = query.limit;

    const page = rawPage === undefined ? 1 : parseStrictPositiveInt(rawPage);
    const limit = rawLimit === undefined ? 100 : parseStrictPositiveInt(rawLimit);

    if (
        page === null ||
        page < LIMITS.page.min ||
        page > LIMITS.page.max
    ) {
        throw validationError(
            "CATEGORY_INVALID_QUERY",
            `page must be an integer between ${LIMITS.page.min} and ${LIMITS.page.max}.`
        );
    }
    if (
        limit === null ||
        limit < LIMITS.limit.min ||
        limit > LIMITS.limit.max
    ) {
        throw validationError(
            "CATEGORY_INVALID_QUERY",
            `limit must be an integer between ${LIMITS.limit.min} and ${LIMITS.limit.max}.`
        );
    }
    return { page, limit };
}

function parseBooleanFilter(query, field) {
    if (query[field] === undefined) return null;
    try {
        return validateBoolean(query[field], field, null);
    } catch {
        throw validationError(
            "CATEGORY_INVALID_QUERY",
            `${field} must be true or false.`
        );
    }
}

function buildOrderClauses(req) {
    const rawSortBy = req.query?.sortBy;
    const rawSortOrder = req.query?.sortOrder;

    let sortBy = null;
    if (typeof rawSortBy === "string") {
        const trimmed = rawSortBy.trim();
        if (trimmed) sortBy = trimmed;
    }

    if (sortBy !== null && !SAFE_SORT_COLUMNS.has(sortBy)) {
        throw validationError(
            "CATEGORY_INVALID_QUERY",
            `sortBy must be one of: ${Array.from(SAFE_SORT_COLUMNS).join(", ")}.`
        );
    }

    if (sortBy === "order" && !CATEGORY_HAS_ORDER_COLUMN) {
        throw validationError(
            "CATEGORY_INVALID_QUERY",
            "Cannot sort by `order`: the Category model does not define an `order` column."
        );
    }

    const effectiveSortBy =
        sortBy || (CATEGORY_HAS_ORDER_COLUMN ? "order" : "createdAt");

    const direction =
        String(rawSortOrder || "asc").trim().toLowerCase() === "desc"
            ? "DESC"
            : "ASC";

    return [
        [effectiveSortBy, direction],
        ["id", "ASC"],
    ];
}

/* =========================================================
   RESPONSE HELPER
========================================================= */

function sendError(res, error, defaults = {}, req = null) {
    if (res && res.headersSent) return res;

    const rawStatus =
        Number.isInteger(error?.status) && error.status >= 400
            ? error.status
            : defaults.status || 500;

    const status = Math.min(Math.max(rawStatus, 400), 599);

    const code =
        typeof error?.code === "string" && error.code
            ? error.code
            : defaults.code || "CATEGORY_UNKNOWN_ERROR";

    const isProduction = process.env.NODE_ENV === "production";
    const knownError =
        typeof error?.code === "string" &&
        (error.code.startsWith("CATEGORY_") ||
            error.code.startsWith("SUPER_ADMIN_") ||
            error.code.startsWith("ADMIN_"));

    const message =
        !isProduction || knownError
            ? typeof error?.message === "string" && error.message
                ? error.message
                : defaults.message || "An unexpected error occurred."
            : defaults.message || "An unexpected error occurred.";

    setNoStore(res);

    const logFn = status >= 500 ? logger.warn : logger.info;
    logFn("category.error", () => ({
        ...requestContext(req),
        status,
        code,
        message,
    }));

    const body = { success: false, code, message };
    if (req && req.id) {
        body.request_id = String(req.id).slice(0, 128);
    }

    trace("sendError", {
        status,
        code,
        request_id: body.request_id || null,
    });

    return res.status(status).json(body);
}

/* =========================================================
   AUDIT
========================================================= */

function audit(req, action, category, extra = {}) {
    const targetId = category?.id || extra.target_id || null;
    const success = extra.success !== false;
    const statusCode =
        Number.isInteger(extra.status_code) ? extra.status_code : null;

    /* ---- PRIMARY PATH: SuperAdminAuditLog ---- */
    if (
        SuperAdminAuditLog &&
        typeof SuperAdminAuditLog.tryAppend === "function"
    ) {
        try {
            SuperAdminAuditLog.tryAppend({
                superAdmin: req.superAdmin || req.admin || null,
                superAdminEmail:
                    req.superAdmin?.email ||
                    req.admin?.email ||
                    null,
                superAdminRole:
                    req.superAdmin?.role ||
                    req.admin?.role ||
                    "super_admin",
                action,
                targetType: "category",
                targetId,
                statusCode,
                success,
                req,
            });

            if (extra.metadata && !TRACE_SILENT) {
                try {
                    // eslint-disable-next-line no-console
                    console.log(
                        "[SAC_AUDIT_META]",
                        JSON.stringify({
                            ts: new Date().toISOString(),
                            action,
                            targetId,
                            success,
                            metadata: extra.metadata,
                        })
                    );
                } catch { /* ignore */ }
            }
        } catch (err) {
            logger.warn("category.audit.throw", {
                ...requestContext(req),
                action,
                error_message: err?.message || String(err),
                error_code: err?.code || null,
            });
        }
        return;
    }

    /* ---- FALLBACK PATH: legacy adminAuditService ---- */
    if (
        adminAuditService &&
        typeof adminAuditService.record === "function"
    ) {
        try {
            const uuid = requireSuperAdminUuid(req);

            const result = adminAuditService.record({
                admin_id: uuid,
                admin_email:
                    req.superAdmin?.email ||
                    req.admin?.email ||
                    null,
                admin_role:
                    req.superAdmin?.role ||
                    req.admin?.role ||
                    "super_admin",

                action,
                target_type: "category",
                target_id: targetId,

                method: req.method,
                path: req.originalUrl || req.url || null,
                status_code: statusCode,

                ip: req.ip || req.socket?.remoteAddress || null,
                user_agent: req.headers?.["user-agent"] || null,

                success,
                metadata: extra.metadata || null,
            });

            if (result && typeof result.then === "function") {
                result.catch((asyncErr) => {
                    logger.warn("category.audit.async_failed", {
                        ...requestContext(req),
                        action,
                        error_message:
                            asyncErr?.message || String(asyncErr),
                    });
                });
            }
        } catch (err) {
            logger.warn("category.audit.failed", {
                ...requestContext(req),
                action,
                error_message: err?.message || String(err),
            });
        }
        return;
    }

    logger.warn("category.audit.service_missing", {
        ...requestContext(req),
        action,
        has_super_admin_audit_log: Boolean(SuperAdminAuditLog),
        has_admin_audit_service: Boolean(adminAuditService),
    });
}

/* =========================================================
   SEQUELIZE ERROR NORMALIZATION
========================================================= */

function normalizeSequelizeError(error) {
    if (!error || !error.name) return error;

    if (error.name === "SequelizeValidationError") {
        const first = Array.isArray(error.errors) ? error.errors[0] : null;
        return validationError(
            "CATEGORY_INVALID_INPUT",
            first?.message || error.message || "Category validation failed."
        );
    }

    if (error.name === "SequelizeUniqueConstraintError") {
        const first = Array.isArray(error.errors) ? error.errors[0] : null;
        const field = first?.path || first?.field || null;
        const message = field
            ? `Category with the same ${field} already exists.`
            : (first?.message || error.message || "Category already exists.");
        return conflictError(
            CATEGORY_ERROR_CODES.CATEGORY_DUPLICATE,
            message
        );
    }

    if (error.name === "SequelizeForeignKeyConstraintError") {
        return conflictError(
            CATEGORY_ERROR_CODES.CATEGORY_HAS_PRODUCTS,
            "Category is referenced by other records."
        );
    }

    if (
        error.name === "SequelizeConnectionError" ||
        error.name === "SequelizeConnectionAcquireTimeoutError" ||
        error.name === "SequelizeTimeoutError"
    ) {
        const dbError = new Error(
            "The category service is temporarily unavailable."
        );
        dbError.status = 503;
        dbError.code = "CATEGORY_SERVICE_UNAVAILABLE";
        return dbError;
    }

    if (error.name === "SequelizeDatabaseError") {
        const dbError = new Error("A database error occurred.");
        dbError.status = 500;
        dbError.code = "CATEGORY_DATABASE_ERROR";
        return dbError;
    }

    return error;
}

/* =========================================================
   CYCLE DETECTION
========================================================= */

async function wouldCreateCycle(selfId, candidateParentId) {
    if (!candidateParentId) return false;
    if (candidateParentId === selfId) return true;

    let cursor = candidateParentId;
    let hops = 0;
    const MAX_HOPS = CATEGORY_MAX_LEVEL + 2;

    while (cursor && hops < MAX_HOPS) {
        const parent = await Category.findByPk(cursor, {
            attributes: ["id", "parentId"],
            paranoid: false,
        });
        if (!parent) return false;
        if (parent.parentId === selfId) return true;
        cursor = parent.parentId;
        hops++;
    }
    return false;
}

/* =========================================================
   LEVEL CASCADE
========================================================= */

async function cascadeLevels(
    categoryId,
    rootLevel,
    transaction = null,
    adminId = null,
    context = null
) {
    const queue = [{ id: categoryId, level: rootLevel }];
    const seen = new Set([categoryId]);
    let touched = 0;
    let head = 0;

    while (head < queue.length) {
        const current = queue[head++];

        const children = await Category.findAll({
            where: { parentId: current.id },
            transaction,
        });

        for (const child of children) {
            if (seen.has(child.id)) continue;
            seen.add(child.id);

            touched += 1;
            if (touched > MAX_CASCADE_NODES) {
                throw conflictError(
                    "CATEGORY_CASCADE_TOO_LARGE",
                    `Cascade touched more than ${MAX_CASCADE_NODES} nodes — aborting.`
                );
            }

            const nextLevel = current.level + 1;
            if (nextLevel > CATEGORY_MAX_LEVEL) {
                throw validationError(
                    CATEGORY_ERROR_CODES.CATEGORY_MAX_DEPTH_EXCEEDED,
                    `Category ${child.id} would exceed level ${CATEGORY_MAX_LEVEL}.`
                );
            }

            if (child.level !== nextLevel) {
                child.level = nextLevel;
                if (adminId !== null) child.updatedBy = adminId;
                await child.save({ transaction, context });
            }

            queue.push({ id: child.id, level: nextLevel });
        }
    }
}

/* =========================================================
   HELPERS — IMAGE CLEANUP
========================================================= */

async function deleteCategoryImageSafe(imagePath, req) {
    if (!imagePath) return;
    if (typeof deleteCategoryImage !== "function") return;
    try {
        await deleteCategoryImage(imagePath);
    } catch (error) {
        logger.warn("category.image.cleanup.failed", {
            ...requestContext(req),
            image: imagePath,
            error_message: error?.message || String(error),
        });
    }
}

/* =========================================================
   CONTROLLER
========================================================= */

const superAdminCategoryController = {
    async list(req, res, next) {
        const started = Date.now();
        trace("list.enter", () => ({
            ...requestContext(req),
            query: req.query,
        }));

        try {
            const query = req.query || {};

            const extra = computeUnexpectedFields(
                query,
                LIST_ALLOWED_QUERY_KEYS
            );
            if (extra.length > 0) {
                throw validationError(
                    "CATEGORY_INVALID_QUERY",
                    `Unexpected query parameters: ${extra.join(", ")}.`
                );
            }

            const { page, limit } = parsePagination(query);

            const where = {};

            const status = typeof query.status === "string"
                ? query.status.trim().toLowerCase()
                : undefined;

            if (status) {
                if (status === "active") {
                    where.isActive = true;
                    where.isLocked = false;
                } else if (status === "inactive") {
                    where.isActive = false;
                } else if (status === "locked") {
                    where.isLocked = true;
                } else if (status === "deleted") {
                    /* handled via paranoid flag + deletedAt below */
                } else {
                    throw validationError(
                        "CATEGORY_INVALID_QUERY",
                        `Unknown status: ${status}.`
                    );
                }
            }

            const locked = parseBooleanFilter(query, "locked");
            if (locked !== null) where.isLocked = locked;

            if (query.parentId !== undefined) {
                if (query.parentId === "null" || query.parentId === "") {
                    where.parentId = null;
                } else {
                    where.parentId = optionalUuid(query.parentId, "parentId");
                }
            }

            if (
                query.level !== undefined &&
                query.level !== null &&
                query.level !== ""
            ) {
                where.level = validateLevel(query.level, 0);
            }

            if (query.search !== undefined) {
                if (typeof query.search !== "string") {
                    throw validationError(
                        "CATEGORY_INVALID_QUERY",
                        "search must be a string."
                    );
                }
                const term = query.search.trim();
                if (
                    term.length >= CATEGORY_SEARCH_CONFIG.MIN_SEARCH_LENGTH
                ) {
                    where.name = {
                        [CACHED_LIKE_OP]: `%${escapeLikeWildcards(term)}%`,
                    };
                }
            }

            const offset = (page - 1) * limit;

            const orderClauses = buildOrderClauses(req);

            const findOptions = {
                where,
                order: orderClauses,
                limit,
                offset,
            };

            const includeDeletedBool =
                query.includeDeleted === true ||
                query.includeDeleted === "true";

            if (status === "deleted" || includeDeletedBool) {
                findOptions.paranoid = false;
            }
            if (status === "deleted") {
                findOptions.where = {
                    ...findOptions.where,
                    deletedAt: { [Op.ne]: null },
                };
            }

            const { rows, count } = await Category.findAndCountAll(findOptions);

            setNoStore(res);

            logger.info("category.list", () => ({
                ...requestContext(req),
                page,
                limit,
                total: count,
                sort_by: orderClauses[0][0],
                sort_order: orderClauses[0][1],
                duration_ms: Date.now() - started,
            }));

            trace("list.success", {
                page,
                limit,
                total: count,
                returned: rows.length,
                sort_by: orderClauses[0][0],
                sort_order: orderClauses[0][1],
                duration_ms: Date.now() - started,
            });

            return res.status(200).json({
                success: true,
                code: CATEGORY_SUCCESS_CODES.CATEGORIES_FETCHED,
                data: {
                    items: rows.map(toPublicCategory),
                    total: count,
                    page,
                    limit,
                },
            });
        } catch (error) {
            if (error && error.status) {
                trace("list.fail", {
                    status: error.status,
                    code: error.code,
                    message: error.message,
                });
                return sendError(
                    res,
                    error,
                    {
                        status: 400,
                        code: "CATEGORY_LIST_FAILED",
                        message: "Failed to list categories.",
                    },
                    req
                );
            }
            return next(normalizeSequelizeError(error));
        }
    },

    async stats(req, res, next) {
        const started = Date.now();
        trace("stats.enter", () => requestContext(req));

        try {
            const [total, active, inactive, locked, deleted] =
                await Promise.all([
                    Category.count({ paranoid: false }),
                    Category.count({ where: { isActive: true, isLocked: false } }),
                    Category.count({ where: { isActive: false } }),
                    Category.count({ where: { isLocked: true } }),
                    Category.count({
                        where: { deletedAt: { [Op.ne]: null } },
                        paranoid: false,
                    }),
                ]);

            setNoStore(res);

            logger.info("category.stats", () => ({
                ...requestContext(req),
                total,
                duration_ms: Date.now() - started,
            }));

            trace("stats.success", { total, active, inactive, locked, deleted });

            return res.status(200).json({
                success: true,
                code: "CATEGORY_STATS_FETCHED",
                data: {
                    total,
                    active,
                    inactive,
                    locked,
                    deleted,
                    at: new Date().toISOString(),
                },
            });
        } catch (error) {
            return next(normalizeSequelizeError(error));
        }
    },

    async getStats(req, res, next) {
        return superAdminCategoryController.stats(req, res, next);
    },

    async getOne(req, res, next) {
        const started = Date.now();
        trace("getOne.enter", () => ({
            ...requestContext(req),
            id: req.params?.id,
        }));

        try {
            const id = requireUuidParam(req.params?.id);

            const category = await Category.findByPk(id, {
                paranoid: false,
            });

            if (!category) {
                throw notFoundError(
                    CATEGORY_ERROR_CODES.CATEGORY_NOT_FOUND,
                    `Category not found: ${id}`
                );
            }

            setNoStore(res);

            logger.info("category.getOne", () => ({
                ...requestContext(req),
                category_id: id,
                duration_ms: Date.now() - started,
            }));

            trace("getOne.success", { id });

            return res.status(200).json({
                success: true,
                code: CATEGORY_SUCCESS_CODES.CATEGORY_FETCHED,
                data: { category: toPublicCategory(category) },
            });
        } catch (error) {
            if (error && error.status) {
                return sendError(
                    res,
                    error,
                    {
                        status: 404,
                        code: CATEGORY_ERROR_CODES.CATEGORY_NOT_FOUND,
                        message: "Category not found.",
                    },
                    req
                );
            }
            return next(normalizeSequelizeError(error));
        }
    },

    async create(req, res, next) {
        const started = Date.now();
        trace("create.enter", () => ({
            ...requestContext(req),
            body: req.body,
            has_file: hasIncomingUpload(req),
        }));

        try {
            const adminId = requireSuperAdminId(req);
            const ctx = actorContext(req, adminId);
            const body = requireBodyObject(req);

            const extra = computeUnexpectedFields(
                body,
                CREATE_ALLOWED_FIELDS
            );
            if (extra.length > 0) {
                throw validationError(
                    "CATEGORY_INVALID_INPUT",
                    `Unexpected fields: ${extra.join(", ")}.`
                );
            }

            const name = validateName(body.name);
            const description = validateDescription(body.description);

            const image = validateImage(
                resolveIncomingImageUrl(req, body)
            );

            const parentId = optionalUuid(body.parentId, "parentId");
            const isActive = validateBoolean(body.isActive, "isActive", true);
            const isLocked = validateBoolean(body.isLocked, "isLocked", false);

            let level = CATEGORY_LEVELS.CATEGORY;

            if (parentId) {
                const parent = await Category.findByPk(parentId);
                if (!parent) {
                    throw validationError(
                        CATEGORY_ERROR_CODES.CATEGORY_PARENT_NOT_FOUND,
                        "parentId does not reference an existing category."
                    );
                }
                level = parent.level + 1;
                if (level > CATEGORY_MAX_LEVEL) {
                    throw validationError(
                        CATEGORY_ERROR_CODES.CATEGORY_MAX_DEPTH_EXCEEDED,
                        `Category level cannot exceed ${CATEGORY_MAX_LEVEL}.`
                    );
                }
            }

            const payload = {
                name,
                description,
                image,
                parentId,
                level,
                isActive,
                isLocked,
                createdBy: adminId,
                updatedBy: adminId,
                lockedBy: isLocked ? adminId : null,
                lockedAt: isLocked ? new Date() : null,
            };

            if (CATEGORY_HAS_ORDER_COLUMN) {
                try {
                    const maxRaw = await Category.aggregate(
                        "max",
                        "order",
                        {
                            where: { parentId },
                            paranoid: false,
                        }
                    );
                    const max = Number.isFinite(Number(maxRaw))
                        ? Number(maxRaw)
                        : 0;

                    if (max >= LIMITS.order.max) {
                        throw conflictError(
                            "CATEGORY_ORDER_EXHAUSTED",
                            `Category order under parent ${parentId || "root"} is exhausted (>= ${LIMITS.order.max}). Rebalance the order values first.`
                        );
                    }
                    payload.order = max + 1;
                } catch (orderErr) {
                    if (
                        orderErr &&
                        orderErr.code === "CATEGORY_ORDER_EXHAUSTED"
                    ) {
                        throw orderErr;
                    }
                    logger.warn("category.order.assign.failed", {
                        ...requestContext(req),
                        parent_id: parentId,
                        error_message:
                            orderErr?.message || String(orderErr),
                    });
                    payload.order = 0;
                }
            }

            const record = await Category.create(payload);

            trace("create.persisted", {
                category_id: record.id,
                admin_user_id: adminId,
                actor_role: ctx.actor.role,
                image_source: hasIncomingUpload(req) ? "file" : "body",
            });

            audit(req, "category.create", record, {
                status_code: 201,
                metadata: { parentId, level, isActive, isLocked },
            });

            /* 🟢 SOCKET: emit after persistence. */
            emitCategoryEvent(req, SOCKET_EVENTS.CREATED, {
                category: toPublicCategory(record),
                actor: socketActor(req, adminId),
            });

            setNoStore(res);

            logger.info("category.create.success", () => ({
                ...requestContext(req),
                category_id: record.id,
                admin_user_id: adminId,
                duration_ms: Date.now() - started,
            }));

            return res.status(201).json({
                success: true,
                code: CATEGORY_SUCCESS_CODES.CATEGORY_CREATED,
                message: "Category created.",
                data: { category: toPublicCategory(record) },
            });
        } catch (error) {
            if (error && error.status) {
                trace("create.fail", {
                    status: error.status,
                    code: error.code,
                    message: error.message,
                });
                audit(
                    req,
                    "category.create.failed",
                    null,
                    { success: false, status_code: error.status }
                );
                return sendError(
                    res,
                    error,
                    {
                        status: 400,
                        code: "CATEGORY_CREATE_FAILED",
                        message: "Failed to create category.",
                    },
                    req
                );
            }
            return next(normalizeSequelizeError(error));
        }
    },

    async update(req, res, next) {
        const started = Date.now();
        trace("update.enter", () => ({
            ...requestContext(req),
            id: req.params?.id,
            body: req.body,
            has_file: hasIncomingUpload(req),
        }));

        try {
            const adminId = requireSuperAdminId(req);
            const ctx = actorContext(req, adminId);
            const id = requireUuidParam(req.params?.id);
            const body = requireBodyObject(req);

            const category = await Category.findByPk(id);
            if (!category) {
                throw notFoundError(
                    CATEGORY_ERROR_CODES.CATEGORY_NOT_FOUND,
                    `Category not found: ${id}`
                );
            }

            const extra = computeUnexpectedFields(
                body,
                UPDATE_ALLOWED_FIELDS
            );
            if (extra.length > 0) {
                throw validationError(
                    "CATEGORY_INVALID_INPUT",
                    `Unexpected fields: ${extra.join(", ")}.`
                );
            }

            delete body.level;

            const hasNewFile = hasIncomingUpload(req);
            const realFieldCount =
                Object.keys(body).filter(
                    (k) => !isIgnoredClientField(k)
                ).length + (hasNewFile ? 1 : 0);

            if (realFieldCount === 0) {
                throw validationError(
                    "CATEGORY_INVALID_INPUT",
                    "At least one field must be provided to update."
                );
            }

            const previousImage = category.image || null;
            let imageToDelete = null;

            let levelChanged = false;
            let newLevel = category.level;

            if (body.name !== undefined) category.name = validateName(body.name);
            if (body.description !== undefined) {
                category.description = validateDescription(body.description);
            }

            {
                const incomingImage = resolveIncomingImageUrl(req, body);

                if (incomingImage !== undefined) {
                    const nextImage = validateImage(incomingImage);
                    if (previousImage && previousImage !== nextImage) {
                        imageToDelete = previousImage;
                    }
                    category.image = nextImage;
                }
            }

            if (body.parentId !== undefined) {
                const newParentId = optionalUuid(body.parentId, "parentId");

                if (newParentId === category.id) {
                    throw validationError(
                        CATEGORY_ERROR_CODES.CATEGORY_CIRCULAR_HIERARCHY,
                        "A category cannot be its own parent."
                    );
                }

                if (newParentId) {
                    const parent = await Category.findByPk(newParentId);
                    if (!parent) {
                        throw validationError(
                            CATEGORY_ERROR_CODES.CATEGORY_PARENT_NOT_FOUND,
                            "parentId does not reference an existing category."
                        );
                    }
                    if (await wouldCreateCycle(category.id, newParentId)) {
                        throw validationError(
                            CATEGORY_ERROR_CODES.CATEGORY_CIRCULAR_HIERARCHY,
                            "Circular parent relationship is not allowed."
                        );
                    }
                    category.parentId = newParentId;
                    newLevel = parent.level + 1;
                    if (newLevel > CATEGORY_MAX_LEVEL) {
                        throw validationError(
                            CATEGORY_ERROR_CODES.CATEGORY_MAX_DEPTH_EXCEEDED,
                            `Category level cannot exceed ${CATEGORY_MAX_LEVEL}.`
                        );
                    }
                } else {
                    category.parentId = null;
                    newLevel = CATEGORY_LEVELS.CATEGORY;
                }

                levelChanged = newLevel !== category.level;
                category.level = newLevel;
            }

            if (body.isActive !== undefined) {
                category.isActive = validateBoolean(body.isActive, "isActive");
            }
            if (body.isLocked !== undefined) {
                const nextLocked = validateBoolean(body.isLocked, "isLocked");
                category.isLocked = nextLocked;
                if (nextLocked) {
                    category.lockedBy = adminId;
                    category.lockedAt = new Date();
                } else {
                    category.lockedBy = null;
                    category.lockedAt = null;
                }
            }

            category.updatedBy = adminId;

            const t = await sequelize.transaction();
            try {
                await category.save({ transaction: t, context: ctx });
                if (levelChanged) {
                    await cascadeLevels(
                        category.id,
                        category.level,
                        t,
                        adminId,
                        ctx
                    );
                }
                await t.commit();
            } catch (txErr) {
                if (!t.finished) await t.rollback();
                throw txErr;
            }

            if (imageToDelete) {
                await deleteCategoryImageSafe(imageToDelete, req);
            }

            audit(req, "category.update", category, {
                status_code: 200,
                metadata: { levelChanged, image_replaced: Boolean(imageToDelete) },
            });

            /* 🟢 SOCKET: after commit. */
            emitCategoryEvent(req, SOCKET_EVENTS.UPDATED, {
                category: toPublicCategory(category),
                level_changed: levelChanged,
                image_replaced: Boolean(imageToDelete),
                actor: socketActor(req, adminId),
            });

            setNoStore(res);

            logger.info("category.update.success", () => ({
                ...requestContext(req),
                category_id: id,
                admin_user_id: adminId,
                level_changed: levelChanged,
                image_replaced: Boolean(imageToDelete),
                duration_ms: Date.now() - started,
            }));

            trace("update.success", {
                id,
                level_changed: levelChanged,
                image_replaced: Boolean(imageToDelete),
            });

            return res.status(200).json({
                success: true,
                code: CATEGORY_SUCCESS_CODES.CATEGORY_UPDATED,
                message: "Category updated.",
                data: { category: toPublicCategory(category) },
            });
        } catch (error) {
            if (error && error.status) {
                trace("update.fail", {
                    status: error.status,
                    code: error.code,
                    message: error.message,
                });
                audit(
                    req,
                    "category.update.failed",
                    { id: req.params?.id },
                    { success: false, status_code: error.status }
                );
                return sendError(
                    res,
                    error,
                    {
                        status: 400,
                        code: "CATEGORY_UPDATE_FAILED",
                        message: "Failed to update category.",
                    },
                    req
                );
            }
            return next(normalizeSequelizeError(error));
        }
    },

    async softDelete(req, res, next) {
        const started = Date.now();
        trace("softDelete.enter", () => ({
            ...requestContext(req),
            id: req.params?.id,
        }));

        try {
            const adminId = requireSuperAdminId(req);
            const ctx = actorContext(req, adminId);
            const id = requireUuidParam(req.params?.id);

            let deletedAtIso = null;

            const t = await sequelize.transaction();
            try {
                const category = await Category.findByPk(id, {
                    transaction: t,
                    lock: t.LOCK.UPDATE,
                });
                if (!category) {
                    throw notFoundError(
                        CATEGORY_ERROR_CODES.CATEGORY_NOT_FOUND,
                        `Category not found: ${id}`
                    );
                }

                if (category.isLocked) {
                    throw conflictError(
                        "CATEGORY_LOCKED",
                        "Locked categories cannot be deleted. Unlock first."
                    );
                }

                const childCount = await Category.count({
                    where: { parentId: id },
                    paranoid: false,
                    transaction: t,
                });

                if (childCount > 0) {
                    throw conflictError(
                        CATEGORY_ERROR_CODES.CATEGORY_HAS_CHILDREN,
                        "Category has child categories and cannot be deleted."
                    );
                }

                category.updatedBy = adminId;
                await category.save({ transaction: t, context: ctx });
                await category.destroy({ transaction: t, context: ctx });

                await t.commit();

                deletedAtIso = new Date().toISOString();

                audit(req, "category.soft_delete", category, {
                    status_code: 200,
                });

                /* 🟢 SOCKET: after commit. */
                emitCategoryEvent(req, SOCKET_EVENTS.SOFT_DELETED, {
                    deleted_id: id,
                    deleted_by: adminId,
                    deleted_at: deletedAtIso,
                    actor: socketActor(req, adminId),
                });

                setNoStore(res);

                logger.warn("category.soft_delete.success", () => ({
                    ...requestContext(req),
                    category_id: id,
                    admin_user_id: adminId,
                    duration_ms: Date.now() - started,
                }));

                trace("softDelete.success", { id });

                return res.status(200).json({
                    success: true,
                    code: CATEGORY_SUCCESS_CODES.CATEGORY_DELETED,
                    message: "Category soft-deleted.",
                    data: {
                        deleted_id: id,
                        deleted_by: adminId,
                        deleted_at: deletedAtIso,
                    },
                });
            } catch (txErr) {
                if (!t.finished) await t.rollback();
                throw txErr;
            }
        } catch (error) {
            if (error && error.status) {
                trace("softDelete.fail", {
                    status: error.status,
                    code: error.code,
                    message: error.message,
                });
                audit(
                    req,
                    "category.soft_delete.failed",
                    { id: req.params?.id },
                    { success: false, status_code: error.status }
                );
                return sendError(
                    res,
                    error,
                    {
                        status: 400,
                        code: "CATEGORY_DELETE_FAILED",
                        message: "Failed to delete category.",
                    },
                    req
                );
            }
            return next(normalizeSequelizeError(error));
        }
    },

    async restore(req, res, next) {
        const started = Date.now();
        trace("restore.enter", () => ({
            ...requestContext(req),
            id: req.params?.id,
        }));

        try {
            const adminId = requireSuperAdminId(req);
            const ctx = actorContext(req, adminId);
            const id = requireUuidParam(req.params?.id);

            let restored;

            const t = await sequelize.transaction();
            try {
                const category = await Category.findByPk(id, {
                    paranoid: false,
                    transaction: t,
                    lock: t.LOCK.UPDATE,
                });
                if (!category) {
                    throw notFoundError(
                        CATEGORY_ERROR_CODES.CATEGORY_NOT_FOUND,
                        `Category not found: ${id}`
                    );
                }
                if (!category.deletedAt) {
                    throw conflictError(
                        "CATEGORY_NOT_DELETED",
                        "Category is not soft-deleted."
                    );
                }

                if (category.parentId) {
                    const parent = await Category.findByPk(category.parentId, {
                        paranoid: false,
                        transaction: t,
                    });
                    if (!parent) {
                        throw conflictError(
                            "CATEGORY_PARENT_MISSING",
                            "Cannot restore: parent no longer exists."
                        );
                    }
                    if (parent.deletedAt) {
                        throw conflictError(
                            "CATEGORY_PARENT_DELETED",
                            "Cannot restore: parent is soft-deleted."
                        );
                    }
                }

                await category.restore({ transaction: t, context: ctx });
                category.updatedBy = adminId;
                await category.save({ transaction: t, context: ctx });

                await t.commit();

                restored = category;

                audit(req, "category.restore", category, {
                    status_code: 200,
                });

                /* 🟢 SOCKET: after commit. */
                emitCategoryEvent(req, SOCKET_EVENTS.RESTORED, {
                    category: toPublicCategory(category),
                    actor: socketActor(req, adminId),
                });

                setNoStore(res);

                logger.info("category.restore.success", () => ({
                    ...requestContext(req),
                    category_id: id,
                    admin_user_id: adminId,
                    duration_ms: Date.now() - started,
                }));

                trace("restore.success", { id });

                return res.status(200).json({
                    success: true,
                    code: CATEGORY_SUCCESS_CODES.CATEGORY_UPDATED,
                    message: "Category restored.",
                    data: { category: toPublicCategory(restored) },
                });
            } catch (txErr) {
                if (!t.finished) await t.rollback();
                throw txErr;
            }
        } catch (error) {
            if (error && error.status) {
                trace("restore.fail", {
                    status: error.status,
                    code: error.code,
                });
                audit(
                    req,
                    "category.restore.failed",
                    { id: req.params?.id },
                    { success: false, status_code: error.status }
                );
                return sendError(
                    res,
                    error,
                    {
                        status: 400,
                        code: "CATEGORY_RESTORE_FAILED",
                        message: "Failed to restore category.",
                    },
                    req
                );
            }
            return next(normalizeSequelizeError(error));
        }
    },

    async bulkRestore(req, res, next) {
        const started = Date.now();
        trace("bulkRestore.enter", () => ({
            ...requestContext(req),
            count: Array.isArray(req.body?.ids) ? req.body.ids.length : 0,
        }));

        try {
            const adminId = requireSuperAdminId(req);
            const ctx = actorContext(req, adminId);
            const body = requireBodyObject(req);

            if (!Array.isArray(body.ids)) {
                throw validationError(
                    "CATEGORY_INVALID_INPUT",
                    "ids must be an array of UUIDs."
                );
            }
            if (body.ids.length < LIMITS.bulkRestore.min) {
                throw validationError(
                    "CATEGORY_INVALID_INPUT",
                    `At least ${LIMITS.bulkRestore.min} id is required.`
                );
            }
            if (body.ids.length > MAX_BULK_RESTORE) {
                throw validationError(
                    "CATEGORY_INVALID_INPUT",
                    `At most ${MAX_BULK_RESTORE} ids are allowed.`
                );
            }

            const ids = [];
            const seen = new Set();
            for (const raw of body.ids) {
                const clean = requireUuidParam(raw, "ids[]");
                if (seen.has(clean)) continue;
                seen.add(clean);
                ids.push(clean);
            }

            const restored = [];
            const failed = [];

            const t = await sequelize.transaction();
            try {
                const instances = await Category.findAll({
                    where: { id: { [Op.in]: ids } },
                    paranoid: false,
                    transaction: t,
                });
                const instanceMap = new Map(
                    instances.map((c) => [c.id, c])
                );

                const parentIds = Array.from(
                    new Set(
                        instances
                            .map((c) => c.parentId)
                            .filter((pid) => typeof pid === "string" && pid)
                    )
                );
                const parents = parentIds.length
                    ? await Category.findAll({
                          where: { id: { [Op.in]: parentIds } },
                          paranoid: false,
                          transaction: t,
                      })
                    : [];
                const parentMap = new Map(
                    parents.map((p) => [p.id, p])
                );

                for (const id of ids) {
                    const category = instanceMap.get(id);
                    if (!category || !category.deletedAt) {
                        failed.push({ id, reason: "not_soft_deleted" });
                        continue;
                    }
                    if (category.parentId) {
                        const parent = parentMap.get(category.parentId);
                        if (!parent || parent.deletedAt) {
                            failed.push({ id, reason: "parent_deleted" });
                            continue;
                        }
                    }
                    await category.restore({ transaction: t, context: ctx });
                    category.updatedBy = adminId;
                    await category.save({ transaction: t, context: ctx });
                    restored.push(id);
                }
                await t.commit();
            } catch (txErr) {
                if (!t.finished) await t.rollback();
                throw txErr;
            }

            audit(req, "category.bulk_restore", null, {
                status_code: 200,
                success: restored.length === ids.length,
                metadata: {
                    restored_count: restored.length,
                    failed_count: failed.length,
                },
            });

            /* 🟢 SOCKET: after commit. */
            emitCategoryEvent(req, SOCKET_EVENTS.BULK_RESTORED, {
                restored,
                failed,
                total: ids.length,
                actor: socketActor(req, adminId),
            });

            setNoStore(res);

            logger.info("category.bulk_restore.success", () => ({
                ...requestContext(req),
                admin_user_id: adminId,
                restored_count: restored.length,
                failed_count: failed.length,
                duration_ms: Date.now() - started,
            }));

            trace("bulkRestore.success", {
                restored: restored.length,
                failed: failed.length,
            });

            return res.status(200).json({
                success: true,
                code: "CATEGORY_BULK_RESTORED",
                message: `Restored ${restored.length} of ${ids.length} categories.`,
                data: { restored, failed, total: ids.length },
            });
        } catch (error) {
            if (error && error.status) {
                trace("bulkRestore.fail", {
                    status: error.status,
                    code: error.code,
                });
                audit(
                    req,
                    "category.bulk_restore.failed",
                    null,
                    { success: false, status_code: error.status }
                );
                return sendError(
                    res,
                    error,
                    {
                        status: 400,
                        code: "CATEGORY_BULK_RESTORE_FAILED",
                        message: "Failed to bulk-restore categories.",
                    },
                    req
                );
            }
            return next(normalizeSequelizeError(error));
        }
    },

    async reorder(req, res, next) {
        const started = Date.now();
        trace("reorder.enter", () => ({
            ...requestContext(req),
            count: Array.isArray(req.body?.order) ? req.body.order.length : 0,
        }));

        try {
            const adminId = requireSuperAdminId(req);
            const ctx = actorContext(req, adminId);

            if (!CATEGORY_HAS_ORDER_COLUMN) {
                throw configError(
                    "CATEGORY_ORDER_COLUMN_MISSING",
                    "The Category model does not define an `order` column."
                );
            }

            const body = requireBodyObject(req);

            if (!Array.isArray(body.order)) {
                throw validationError(
                    "CATEGORY_INVALID_INPUT",
                    "order must be an array of { id, order }."
                );
            }
            if (
                body.order.length < LIMITS.reorder.min ||
                body.order.length > MAX_REORDER_ENTRIES
            ) {
                throw validationError(
                    "CATEGORY_INVALID_INPUT",
                    `order must contain between ${LIMITS.reorder.min} and ${MAX_REORDER_ENTRIES} entries.`
                );
            }

            const cleaned = [];
            const seen = new Set();
            for (const entry of body.order) {
                if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
                    throw validationError(
                        "CATEGORY_INVALID_INPUT",
                        "Each order entry must be an object."
                    );
                }
                const id = requireUuidParam(entry.id, "order[].id");
                if (seen.has(id)) {
                    throw validationError(
                        "CATEGORY_INVALID_INPUT",
                        `Duplicate category id: ${id}.`
                    );
                }
                seen.add(id);
                const order = parseStrictPositiveInt(entry.order);
                if (
                    order === null ||
                    order < LIMITS.order.min ||
                    order > LIMITS.order.max
                ) {
                    throw validationError(
                        "CATEGORY_INVALID_INPUT",
                        `order must be an integer between ${LIMITS.order.min} and ${LIMITS.order.max}.`
                    );
                }
                cleaned.push({ id, order });
            }

            const ids = cleaned.map((e) => e.id);

            const t = await sequelize.transaction();
            try {
                const instances = await Category.findAll({
                    where: { id: { [Op.in]: ids } },
                    transaction: t,
                });

                const map = new Map(instances.map((c) => [c.id, c]));
                const missing = ids.filter((id) => !map.has(id));
                if (missing.length > 0) {
                    throw notFoundError(
                        CATEGORY_ERROR_CODES.CATEGORY_NOT_FOUND,
                        `Categories not found: ${missing.join(", ")}.`
                    );
                }

                const parents = new Set(
                    instances.map((c) => c.parentId ?? "__root__")
                );
                if (parents.size > 1) {
                    throw validationError(
                        "CATEGORY_REORDER_MIXED_PARENTS",
                        "All categories in a reorder request must share the same parent."
                    );
                }

                for (const entry of cleaned) {
                    const instance = map.get(entry.id);
                    instance.order = entry.order;
                    instance.updatedBy = adminId;
                    await instance.save({ transaction: t, context: ctx });
                }

                await t.commit();
            } catch (txErr) {
                if (!t.finished) await t.rollback();
                throw txErr;
            }

            const updatedAt = new Date().toISOString();

            audit(req, "category.reorder", null, { status_code: 200 });

            /* 🟢 SOCKET: after commit. `ids` drives per-category rooms. */
            emitCategoryEvent(req, SOCKET_EVENTS.REORDERED, {
                ids,
                updated_count: cleaned.length,
                updated_at: updatedAt,
                actor: socketActor(req, adminId),
            });

            setNoStore(res);

            logger.info("category.reorder.success", () => ({
                ...requestContext(req),
                admin_user_id: adminId,
                count: cleaned.length,
                duration_ms: Date.now() - started,
            }));

            trace("reorder.success", { count: cleaned.length });

            return res.status(200).json({
                success: true,
                code: CATEGORY_SUCCESS_CODES.CATEGORY_UPDATED,
                message: "Category order updated.",
                data: {
                    updated_count: cleaned.length,
                    updated_at: updatedAt,
                },
            });
        } catch (error) {
            if (error && error.status) {
                trace("reorder.fail", {
                    status: error.status,
                    code: error.code,
                });
                audit(
                    req,
                    "category.reorder.failed",
                    null,
                    { success: false, status_code: error.status }
                );
                return sendError(
                    res,
                    error,
                    {
                        status: 400,
                        code: "CATEGORY_REORDER_FAILED",
                        message: "Failed to reorder categories.",
                    },
                    req
                );
            }
            return next(normalizeSequelizeError(error));
        }
    },

    async hardDelete(req, res, next) {
        const started = Date.now();
        trace("hardDelete.enter", () => ({
            ...requestContext(req),
            id: req.params?.id,
            has_reason: Boolean(req.body?.reason),
        }));

        try {
            const adminId = requireSuperAdminId(req);
            const ctx = actorContext(req, adminId);
            const id = requireUuidParam(req.params?.id);
            const body = requireBodyObject(req);
            const reason = validateReason(body.reason);

            let category;
            let imagePath = null;

            const t = await sequelize.transaction();
            try {
                category = await Category.findByPk(id, {
                    paranoid: false,
                    transaction: t,
                    lock: t.LOCK.UPDATE,
                });
                if (!category) {
                    throw notFoundError(
                        CATEGORY_ERROR_CODES.CATEGORY_NOT_FOUND,
                        `Category not found: ${id}`
                    );
                }

                if (category.isLocked) {
                    throw conflictError(
                        "CATEGORY_LOCKED",
                        "Locked categories cannot be hard-deleted. Unlock first."
                    );
                }

                const childCount = await Category.count({
                    where: { parentId: id },
                    paranoid: false,
                    transaction: t,
                });
                if (childCount > 0) {
                    throw conflictError(
                        CATEGORY_ERROR_CODES.CATEGORY_HAS_CHILDREN,
                        "Category has child categories and cannot be hard-deleted."
                    );
                }

                imagePath = category.image || null;

                await category.destroy({
                    force: true,
                    transaction: t,
                    context: ctx,
                });

                await t.commit();
            } catch (txErr) {
                if (!t.finished) await t.rollback();
                throw txErr;
            }

            await deleteCategoryImageSafe(imagePath, req);

            audit(req, "category.hard_delete", category, {
                status_code: 200,
                metadata: { reason, admin_id: adminId },
            });

            const deletedAt = new Date().toISOString();

            /* 🟢 SOCKET: after commit. */
            emitCategoryEvent(req, SOCKET_EVENTS.HARD_DELETED, {
                deleted_id: id,
                deleted_by: adminId,
                deleted_at: deletedAt,
                reason,
                image_url: imagePath,
                actor: socketActor(req, adminId),
            });

            setNoStore(res);

            logger.warn("category.hard_delete.success", () => ({
                ...requestContext(req),
                category_id: id,
                admin_user_id: adminId,
                reason,
                duration_ms: Date.now() - started,
            }));

            trace("hardDelete.success", { id, reason });

            return res.status(200).json({
                success: true,
                code: "CATEGORY_HARD_DELETED",
                message: "Category permanently deleted.",
                data: {
                    deleted_id: id,
                    deleted_by: adminId,
                    reason,
                    deleted_at: deletedAt,
                },
            });
        } catch (error) {
            if (error && error.status) {
                trace("hardDelete.fail", {
                    status: error.status,
                    code: error.code,
                });
                audit(
                    req,
                    "category.hard_delete.failed",
                    { id: req.params?.id },
                    { success: false, status_code: error.status }
                );
                return sendError(
                    res,
                    error,
                    {
                        status: 400,
                        code: "CATEGORY_HARD_DELETE_FAILED",
                        message: "Failed to permanently delete category.",
                    },
                    req
                );
            }
            return next(normalizeSequelizeError(error));
        }
    },

    async performAdminAction(req, res, next) {
        const action =
            req.params?.action ||
            (req.moderatorAction && req.moderatorAction.type) ||
            null;

        trace("performAdminAction.enter", () => ({
            ...requestContext(req),
            action,
        }));

        switch (action) {
            case "restore":
                return superAdminCategoryController.restore(req, res, next);
            case "hard-delete":
                return superAdminCategoryController.hardDelete(req, res, next);
            case "unlock":
                return superAdminCategoryController.unlock(req, res, next);
            case "activate":
                return superAdminCategoryController.activate(req, res, next);
            case "deactivate":
                return superAdminCategoryController.deactivate(req, res, next);
            case "lock":
                return superAdminCategoryController.lock(req, res, next);
            default:
                return sendError(
                    res,
                    validationError(
                        "CATEGORY_INVALID_ACTION",
                        `Unsupported category action: ${String(action)}.`
                    ),
                    {
                        status: 400,
                        code: "CATEGORY_INVALID_ACTION",
                        message: "Unsupported category action.",
                    },
                    req
                );
        }
    },

    async lock(req, res, next) {
        const started = Date.now();
        trace("lock.enter", () => ({
            ...requestContext(req),
            id: req.params?.id,
        }));

        try {
            const adminId = requireSuperAdminId(req);
            const ctx = actorContext(req, adminId);
            const id = requireUuidParam(req.params?.id);

            let category;

            const t = await sequelize.transaction();
            try {
                category = await Category.findByPk(id, {
                    transaction: t,
                    lock: t.LOCK.UPDATE,
                });
                if (!category) {
                    throw notFoundError(
                        CATEGORY_ERROR_CODES.CATEGORY_NOT_FOUND,
                        `Category not found: ${id}`
                    );
                }

                if (category.isLocked) {
                    throw conflictError(
                        "CATEGORY_ALREADY_LOCKED",
                        "Category is already locked."
                    );
                }

                category.isLocked = true;
                category.lockedBy = adminId;
                category.lockedAt = new Date();
                category.updatedBy = adminId;
                await category.save({ transaction: t, context: ctx });

                await t.commit();
            } catch (txErr) {
                if (!t.finished) await t.rollback();
                throw txErr;
            }

            audit(req, "category.lock", category, { status_code: 200 });

            /* 🟢 SOCKET: after commit. */
            emitCategoryEvent(req, SOCKET_EVENTS.LOCKED, {
                category: toPublicCategory(category),
                actor: socketActor(req, adminId),
            });

            setNoStore(res);

            logger.info("category.lock.success", () => ({
                ...requestContext(req),
                category_id: id,
                admin_user_id: adminId,
                duration_ms: Date.now() - started,
            }));

            trace("lock.success", { id });

            return res.status(200).json({
                success: true,
                code: "CATEGORY_LOCKED",
                message: "Category locked.",
                data: { category: toPublicCategory(category) },
            });
        } catch (error) {
            if (error && error.status) {
                return sendError(
                    res,
                    error,
                    {
                        status: 400,
                        code: "CATEGORY_LOCK_FAILED",
                        message: "Failed to lock category.",
                    },
                    req
                );
            }
            return next(normalizeSequelizeError(error));
        }
    },

    async unlock(req, res, next) {
        const started = Date.now();
        trace("unlock.enter", () => ({
            ...requestContext(req),
            id: req.params?.id,
        }));

        try {
            const adminId = requireSuperAdminId(req);
            const ctx = actorContext(req, adminId);
            const id = requireUuidParam(req.params?.id);

            let category;

            const t = await sequelize.transaction();
            try {
                category = await Category.findByPk(id, {
                    transaction: t,
                    lock: t.LOCK.UPDATE,
                });
                if (!category) {
                    throw notFoundError(
                        CATEGORY_ERROR_CODES.CATEGORY_NOT_FOUND,
                        `Category not found: ${id}`
                    );
                }

                if (!category.isLocked) {
                    throw conflictError(
                        "CATEGORY_NOT_LOCKED",
                        "Category is not locked."
                    );
                }

                category.isLocked = false;
                category.lockedBy = null;
                category.lockedAt = null;
                category.updatedBy = adminId;
                await category.save({ transaction: t, context: ctx });

                await t.commit();
            } catch (txErr) {
                if (!t.finished) await t.rollback();
                throw txErr;
            }

            audit(req, "category.unlock", category, { status_code: 200 });

            /* 🟢 SOCKET: after commit. */
            emitCategoryEvent(req, SOCKET_EVENTS.UNLOCKED, {
                category: toPublicCategory(category),
                actor: socketActor(req, adminId),
            });

            setNoStore(res);

            logger.info("category.unlock.success", () => ({
                ...requestContext(req),
                category_id: id,
                admin_user_id: adminId,
                duration_ms: Date.now() - started,
            }));

            trace("unlock.success", { id });

            return res.status(200).json({
                success: true,
                code: "CATEGORY_UNLOCKED",
                message: "Category unlocked.",
                data: { category: toPublicCategory(category) },
            });
        } catch (error) {
            if (error && error.status) {
                return sendError(
                    res,
                    error,
                    {
                        status: 400,
                        code: "CATEGORY_UNLOCK_FAILED",
                        message: "Failed to unlock category.",
                    },
                    req
                );
            }
            return next(normalizeSequelizeError(error));
        }
    },

    async activate(req, res, next) {
        const started = Date.now();
        trace("activate.enter", () => ({
            ...requestContext(req),
            id: req.params?.id,
        }));

        try {
            const adminId = requireSuperAdminId(req);
            const ctx = actorContext(req, adminId);
            const id = requireUuidParam(req.params?.id);

            let category;

            const t = await sequelize.transaction();
            try {
                category = await Category.findByPk(id, {
                    transaction: t,
                    lock: t.LOCK.UPDATE,
                });
                if (!category) {
                    throw notFoundError(
                        CATEGORY_ERROR_CODES.CATEGORY_NOT_FOUND,
                        `Category not found: ${id}`
                    );
                }

                if (category.parentId) {
                    const parent = await Category.findByPk(
                        category.parentId,
                        { transaction: t, lock: t.LOCK.UPDATE }
                    );
                    if (!parent) {
                        throw conflictError(
                            "CATEGORY_PARENT_MISSING",
                            "Cannot activate: the parent category no longer exists."
                        );
                    }
                    if (!parent.isActive) {
                        throw conflictError(
                            "CATEGORY_PARENT_INACTIVE",
                            "Cannot activate: the parent category is inactive. Activate the parent first."
                        );
                    }
                }

                if (category.isActive) {
                    throw conflictError(
                        "CATEGORY_ALREADY_ACTIVE",
                        "Category is already active."
                    );
                }

                category.isActive = true;
                category.updatedBy = adminId;
                await category.save({ transaction: t, context: ctx });

                await t.commit();
            } catch (txErr) {
                if (!t.finished) await t.rollback();
                throw txErr;
            }

            audit(req, "category.activate", category, { status_code: 200 });

            /* 🟢 SOCKET: after commit. */
            emitCategoryEvent(req, SOCKET_EVENTS.ACTIVATED, {
                category: toPublicCategory(category),
                actor: socketActor(req, adminId),
            });

            setNoStore(res);

            logger.info("category.activate.success", () => ({
                ...requestContext(req),
                category_id: id,
                admin_user_id: adminId,
                duration_ms: Date.now() - started,
            }));

            trace("activate.success", { id });

            return res.status(200).json({
                success: true,
                code: "CATEGORY_ACTIVATED",
                message: "Category activated.",
                data: { category: toPublicCategory(category) },
            });
        } catch (error) {
            if (error && error.status) {
                return sendError(
                    res,
                    error,
                    {
                        status: 400,
                        code: "CATEGORY_ACTIVATE_FAILED",
                        message: "Failed to activate category.",
                    },
                    req
                );
            }
            return next(normalizeSequelizeError(error));
        }
    },

    async deactivate(req, res, next) {
        const started = Date.now();
        trace("deactivate.enter", () => ({
            ...requestContext(req),
            id: req.params?.id,
            cascade: req.query?.cascade,
        }));

        try {
            const adminId = requireSuperAdminId(req);
            const ctx = actorContext(req, adminId);
            const id = requireUuidParam(req.params?.id);
            const cascade =
                String(req.query?.cascade || "").trim().toLowerCase() ===
                "true";

            const affected = [];

            const t = await sequelize.transaction();
            let category;
            try {
                category = await Category.findByPk(id, {
                    transaction: t,
                    lock: t.LOCK.UPDATE,
                });
                if (!category) {
                    throw notFoundError(
                        CATEGORY_ERROR_CODES.CATEGORY_NOT_FOUND,
                        `Category not found: ${id}`
                    );
                }

                if (!category.isActive) {
                    throw conflictError(
                        "CATEGORY_ALREADY_INACTIVE",
                        "Category is already inactive."
                    );
                }

                category.isActive = false;
                category.updatedBy = adminId;
                await category.save({ transaction: t, context: ctx });
                affected.push(category);

                if (cascade) {
                    let head = 0;
                    const queue = [category.id];
                    const seen = new Set([category.id]);

                    while (head < queue.length) {
                        const parentId = queue[head++];
                        const children = await Category.findAll({
                            where: { parentId },
                            transaction: t,
                        });

                        for (const child of children) {
                            if (seen.has(child.id)) continue;
                            seen.add(child.id);

                            if (seen.size > MAX_CASCADE_NODES) {
                                throw conflictError(
                                    "CATEGORY_CASCADE_TOO_LARGE",
                                    `Deactivation cascade traversed more than ${MAX_CASCADE_NODES} nodes — aborting.`
                                );
                            }

                            queue.push(child.id);

                            if (!child.isActive) continue;

                            child.isActive = false;
                            child.updatedBy = adminId;
                            await child.save({
                                transaction: t,
                                context: ctx,
                            });
                            affected.push(child);
                        }
                    }
                }

                await t.commit();
            } catch (txErr) {
                if (!t.finished) await t.rollback();
                throw txErr;
            }

            audit(req, "category.deactivate", category, {
                status_code: 200,
                metadata: { cascade, affected_count: affected.length },
            });

            /* 🟢 SOCKET: after commit. affected_ids drives per-category rooms. */
            emitCategoryEvent(req, SOCKET_EVENTS.DEACTIVATED, {
                category: toPublicCategory(affected[0]),
                affected_count: affected.length,
                affected_ids: affected.map((c) => c.id),
                cascade,
                actor: socketActor(req, adminId),
            });

            setNoStore(res);

            logger.info("category.deactivate.success", () => ({
                ...requestContext(req),
                category_id: id,
                admin_user_id: adminId,
                cascade,
                affected_count: affected.length,
                duration_ms: Date.now() - started,
            }));

            trace("deactivate.success", {
                id,
                cascade,
                affected_count: affected.length,
            });

            return res.status(200).json({
                success: true,
                code: "CATEGORY_DEACTIVATED",
                message: cascade
                    ? `Category and ${affected.length - 1} descendant(s) deactivated.`
                    : "Category deactivated.",
                data: {
                    category: toPublicCategory(affected[0]),
                    affected: affected.map(toPublicCategory),
                    affected_count: affected.length,
                    cascade,
                },
            });
        } catch (error) {
            if (error && error.status) {
                trace("deactivate.fail", {
                    status: error.status,
                    code: error.code,
                });
                return sendError(
                    res,
                    error,
                    {
                        status: 400,
                        code: "CATEGORY_DEACTIVATE_FAILED",
                        message: "Failed to deactivate category.",
                    },
                    req
                );
            }
            return next(normalizeSequelizeError(error));
        }
    },

    async remove(req, res, next) {
        return superAdminCategoryController.softDelete(req, res, next);
    },
};

/* =========================================================
   TEST HELPERS
========================================================= */

function _resetForTests() {
    const raw = String(process.env.LOG_LEVEL || "info").toLowerCase();
    LOG_LEVEL = LOG_LEVELS[raw] !== undefined ? LOG_LEVELS[raw] : LOG_LEVELS.info;
    socketIO = null;
    handlersAttached = false;
    socketStats.emitted = 0;
    socketStats.failed = 0;
    socketStats.skipped = 0;
    socketStats.handlersAttached = 0;
    return true;
}

/* =========================================================
   EXPORTS
========================================================= */

module.exports = superAdminCategoryController;

module.exports.LIMITS = LIMITS;
module.exports.MAX_CASCADE_NODES = MAX_CASCADE_NODES;
module.exports.MAX_REORDER_ENTRIES = MAX_REORDER_ENTRIES;
module.exports.MAX_BULK_RESTORE = MAX_BULK_RESTORE;
module.exports.CREATE_ALLOWED_FIELDS = CREATE_ALLOWED_FIELDS;
module.exports.UPDATE_ALLOWED_FIELDS = UPDATE_ALLOWED_FIELDS;
module.exports.LIST_ALLOWED_QUERY_KEYS = LIST_ALLOWED_QUERY_KEYS;
module.exports.SAFE_SORT_COLUMNS = SAFE_SORT_COLUMNS;
module.exports.buildOrderClauses = buildOrderClauses;
module.exports.actorContext = actorContext;
module.exports.hasIncomingUpload = hasIncomingUpload;
module.exports.resolveIncomingImageUrl = resolveIncomingImageUrl;
module.exports.isIgnoredClientField = isIgnoredClientField;
module.exports.computeUnexpectedFields = computeUnexpectedFields;
module.exports.toPublicCategory = toPublicCategory;
module.exports.requireSuperAdminId = requireSuperAdminId;
module.exports.requireSuperAdminUuid = requireSuperAdminUuid;
module.exports.requireUuidParam = requireUuidParam;
module.exports.optionalUuid = optionalUuid;
module.exports.normalizeSequelizeError = normalizeSequelizeError;
module.exports.wouldCreateCycle = wouldCreateCycle;
module.exports.cascadeLevels = cascadeLevels;
module.exports.escapeLikeWildcards = escapeLikeWildcards;
module.exports.parseStrictPositiveInt = parseStrictPositiveInt;
module.exports.getDialect = getDialect;
module.exports.caseInsensitiveLikeOp = caseInsensitiveLikeOp;
module.exports.logger = logger;
module.exports.trace = trace;
module.exports.audit = audit;
module.exports._resetForTests = _resetForTests;

/* 🟢 Socket additions */
module.exports.setIO = setIO;
module.exports.attachSocketHandlers = attachSocketHandlers;
module.exports.getSocketStats = getSocketStats;
module.exports.emitCategoryEvent = emitCategoryEvent;
module.exports.resolveCategoryRooms = resolveCategoryRooms;
module.exports.categoryRoom = categoryRoom;
module.exports.SOCKET_EVENTS = SOCKET_EVENTS;
module.exports.SOCKET_ROOM = SOCKET_ROOM;
module.exports.SOCKET_ALSO_GLOBAL = SOCKET_ALSO_GLOBAL;
module.exports.SOCKET_NAMESPACE = SOCKET_NAMESPACE;
module.exports.SOCKET_ENVELOPE_VERSION = SOCKET_ENVELOPE_VERSION;