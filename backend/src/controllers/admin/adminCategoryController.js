"use strict";

/* =========================================================
   SJR CROWNIA
   ADMIN CATEGORY CONTROLLER

   FILE:
   src/controllers/admin/adminCategoryController.js

   FIXES IN THIS REVISION (round 8 — sockets completion)
   ---------------------------------------------------------
   • 🟢 ADDED: per-category rooms  →  `category:${id}`
   • 🟢 ADDED: attachSocketHandlers(io)  →  subscribe /
              unsubscribe / ping handlers
   • 🟢 FIXED: double-delivery to SOCKET_ROOM clients when
              SOCKET_ALSO_GLOBAL is on — now uses
              `io.except(rooms)` so clients only receive once
   • 🟢 ADDED: envelope version + request_id
   • 🟢 ADDED: socketStats counters (getSocketStats())
   • 🟢 ADDED: namespace support via
              CATEGORY_SOCKET_NAMESPACE
   • 🟢 ADDED: richer payloads for deactivate (affected_ids)
              and reorder (ids) so per-category rooms get
              fine-grained updates
   • 🟢 ADDED: exported SOCKET_ALSO_GLOBAL, SOCKET_NAMESPACE,
              attachSocketHandlers, getSocketStats
========================================================= */

/* =========================================================
   TRACE HELPER
========================================================= */

const TRACE_SILENT =
    String(process.env.ADMIN_CATEGORY_TRACE_SILENT || "false")
        .toLowerCase() === "true";

function trace(event, fields) {
    if (TRACE_SILENT) return;
    const line = {
        ts: new Date().toISOString(),
        event,
        ...(fields && typeof fields === "object" ? fields : {}),
    };
    try {
        // eslint-disable-next-line no-console
        console.log("[ADMIN_CAT_CTRL]", JSON.stringify(line));
    } catch {
        // eslint-disable-next-line no-console
        console.log("[ADMIN_CAT_CTRL]", event);
    }
}

/* =========================================================
   DEPENDENCIES
========================================================= */

const { Op } = require("sequelize");

const Category = require(
    "../../models/seller/category/Category"
);

const { sequelize } = require("../../config/db");

const adminAuditService = require(
    "../../services/admin/adminAuditService"
);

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
    "../../constants/seller/category/categoryConstants"
);

/* =========================================================
   REAL-TIME (SOCKET.IO) — OPTIONAL
   ---------------------------------------------------------
   The controller stays REST-first. Sockets are an optional
   side-channel:
     • silent by default (no io → no-op)
     • wiring via setIO(io), req.app.get("io"), or req.io
     • events emitted ONLY after DB commit, never from catch
     • payload mirrors the REST response so the frontend
       can reuse its reducers
     • per-category rooms (`category:${id}`) allow fine-
       grained subscriptions from detail screens
========================================================= */

const SOCKET_EVENTS = Object.freeze({
    CREATED:        "category:created",
    UPDATED:        "category:updated",
    DELETED:        "category:deleted",
    RESTORED:       "category:restored",
    REORDERED:      "category:reordered",
    LOCKED:         "category:locked",
    UNLOCKED:       "category:unlocked",
    ACTIVATED:      "category:activated",
    DEACTIVATED:    "category:deactivated",
    HARD_DELETED:   "category:hard_deleted",
    BULK_RESTORED:  "category:bulk_restored",
});

const SOCKET_ROOM = (() => {
    const raw = String(process.env.CATEGORY_SOCKET_ROOM || "").trim();
    return raw || "admin:categories";
})();

const SOCKET_ALSO_GLOBAL =
    String(process.env.CATEGORY_SOCKET_GLOBAL || "false")
        .toLowerCase() === "true";

const SOCKET_NAMESPACE =
    String(process.env.CATEGORY_SOCKET_NAMESPACE || "").trim() || null;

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
    const admin = (req && req.admin) || {};
    return {
        id: adminId,
        role: admin.role || null,
        email: admin.email || null,
        name:
            typeof admin.name === "string" && admin.name
                ? admin.name
                : null,
    };
}

function categoryRoom(id) {
    return `category:${id}`;
}

/**
 * Compute the set of rooms a payload should be broadcast to.
 * Always includes the admin room; also adds per-category rooms
 * based on IDs found in the payload (and optional override).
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
   AUDIT SERVICE VALIDATION
========================================================= */

const AUDIT_RECORD_AVAILABLE =
    adminAuditService &&
    typeof adminAuditService.record === "function";

if (!AUDIT_RECORD_AVAILABLE) {
    // eslint-disable-next-line no-console
    console.warn(
        "[adminCategoryController] adminAuditService.record is not a function. Audit rows will NOT be written for category actions."
    );
}

/* =========================================================
   IMAGE CLEANUP (soft require)
========================================================= */

let deleteCategoryImage = null;
try {
    const mod = require(
        "../../middleware/seller/category/uploadCategoryImage"
    );
    if (mod && typeof mod.deleteCategoryImage === "function") {
        deleteCategoryImage = mod.deleteCategoryImage;
    }
} catch {
    deleteCategoryImage = null;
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
    page:        { min: 1, max: 100000 },
    limit:       { min: 1, max: 200 },
    bulkRestore: { min: 1, max: 200 },
});

const MAX_CASCADE_NODES = 5000;

const UUID_V4_PATTERN =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const NUMERIC_ID_PATTERN = /^\d+$/;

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

/* dialect-aware LIKE operator. */
function caseInsensitiveLikeOp() {
    try {
        const dialect =
            Category && Category.sequelize &&
            typeof Category.sequelize.getDialect === "function"
                ? Category.sequelize.getDialect()
                : "unknown";
        return dialect === "postgres" ? Op.iLike : Op.like;
    } catch {
        return Op.like;
    }
}

/* =========================================================
   STRICT INT PARSER
========================================================= */

function parseStrictInt(value) {
    if (typeof value === "number") {
        return Number.isSafeInteger(value) ? value : null;
    }
    if (typeof value !== "string") return null;
    const trimmed = value.trim();
    if (!/^[+-]?\d+$/.test(trimmed)) return null;
    const n = Number(trimmed);
    return Number.isSafeInteger(n) ? n : null;
}

/* =========================================================
   LOGGER
========================================================= */

const LOG_SILENT =
    String(process.env.ADMIN_CATEGORY_LOG_SILENT || "false")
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

const LOGGER_PREFIX = "[ADMIN_CATEGORY]";

function logAt(level, event, payload) {
    if (LOG_SILENT) return;
    if (LOG_LEVELS[level] > LOG_LEVEL) return;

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
        (req && req.admin && req.admin.role) ||
        null;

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

        isLocked: data.isLocked,
        lockedBy: data.lockedBy ?? null,
        lockedAt: data.lockedAt ?? null,

        isActive: data.isActive,

        order: data.order ?? null,

        createdBy: data.createdBy,
        updatedBy: data.updatedBy ?? null,

        created_at: data.createdAt,
        updated_at: data.updatedAt,
        deleted_at: data.deletedAt ?? null,
    };
}

/* =========================================================
   ERROR HELPERS
========================================================= */

const CODE_INVALID_INPUT =
    (CATEGORY_ERROR_CODES && CATEGORY_ERROR_CODES.CATEGORY_INVALID_INPUT) ||
    "CATEGORY_INVALID_INPUT";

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
            CODE_INVALID_INPUT,
            "Request body must be a JSON object."
        );
    }
    return body;
}

function requireAdminId(req) {
    const admin = req.admin;

    if (!admin || typeof admin !== "object") {
        const err = new Error("Admin authentication is required.");
        err.status = 401;
        err.code = "ADMIN_NOT_AUTHENTICATED";
        throw err;
    }

    const candidates = [admin.userId, admin.id];

    for (const raw of candidates) {
        if (typeof raw === "number") {
            if (Number.isInteger(raw) && raw > 0) return raw;
            continue;
        }
        if (typeof raw === "string") {
            const trimmed = raw.trim();
            if (NUMERIC_ID_PATTERN.test(trimmed)) {
                const n = Number(trimmed);
                if (Number.isSafeInteger(n) && n > 0) return n;
            }
        }
    }

    const err = new Error(
        "Admin authentication is malformed (no numeric user id on req.admin)."
    );
    err.status = 401;
    err.code = "ADMIN_NOT_AUTHENTICATED";
    throw err;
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
        CODE_INVALID_INPUT,
        `${field} must be a boolean (true/false).`
    );
}

function validateLevel(value, defaultValue = CATEGORY_LEVELS.CATEGORY) {
    if (value === undefined || value === null || value === "") {
        return defaultValue;
    }
    const n = parseStrictInt(value);
    if (n === null || !isValidCategoryLevel(n)) {
        throw validationError(
            CATEGORY_ERROR_CODES.CATEGORY_INVALID_LEVEL,
            `level must be an integer between ${CATEGORY_LEVELS.CATEGORY} and ${CATEGORY_MAX_LEVEL}.`
        );
    }
    return n;
}

/* =========================================================
   MULTIPART IMAGE DERIVATION
========================================================= */

function deriveImageFromFile(file) {
    if (!file || typeof file !== "object") return null;

    if (typeof file.url === "string" && file.url.trim()) {
        return file.url.trim();
    }

    if (typeof file.location === "string" && file.location.trim()) {
        return file.location.trim();
    }

    if (typeof file.key === "string" && file.key.trim()) {
        const key = file.key.trim().replace(/^\/+/, "");
        if (key.startsWith("http://") || key.startsWith("https://")) {
            return key;
        }
        return `/uploads/categories/${key}`;
    }

    if (typeof file.path === "string" && file.path.trim()) {
        const normalized = file.path.trim().replace(/\\/g, "/");
        const idx = normalized.lastIndexOf("/uploads/");
        if (idx >= 0) {
            return normalized.slice(idx);
        }
    }

    if (typeof file.filename === "string" && file.filename.trim()) {
        return `/uploads/categories/${file.filename.trim()}`;
    }

    return null;
}

function applyMultipartImage(req, body) {
    if (!req || !req.file) return;

    const raw = body.image;
    const asString =
        typeof raw === "string" ? raw.trim() : null;

    const looksReasonable =
        asString &&
        asString.length > 0 &&
        asString.length <= LIMITS.image.max;

    if (looksReasonable) return;

    const derived = deriveImageFromFile(req.file);
    if (derived && derived.length <= LIMITS.image.max) {
        body.image = derived;
        trace("multipart.image.derived", {
            original_length:
                typeof raw === "string" ? raw.length : null,
            derived,
        });
    } else if (derived) {
        trace("multipart.image.rejected", {
            reason: "derived_too_long",
            derived_length: derived.length,
        });
    } else {
        trace("multipart.image.underivable", {
            file_keys: Object.keys(req.file || {}).slice(0, 12),
        });
    }
}

/* =========================================================
   QUERY VALIDATORS
========================================================= */

function parsePagination(query) {
    const rawPage = query.page;
    const rawLimit = query.limit;

    const page = rawPage === undefined ? 1 : parseStrictInt(rawPage);
    const limit = rawLimit === undefined ? 100 : parseStrictInt(rawLimit);

    if (
        page === null ||
        !Number.isInteger(page) ||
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
        !Number.isInteger(limit) ||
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

function escapeLikeWildcards(term) {
    return String(term).replace(/[\\%_]/g, "\\$&");
}

/* =========================================================
   RESPONSE HELPER
========================================================= */

function setNoStore(res) {
    if (typeof res?.set !== "function") return;
    res.set(
        "Cache-Control",
        "no-store, no-cache, must-revalidate, private"
    );
    res.set("Pragma", "no-cache");
}

function withRequestId(body, req) {
    if (req && req.id) {
        body.request_id = String(req.id).slice(0, 128);
    }
    return body;
}

function sendError(res, error, defaults = {}, req = null) {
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
            error.code.startsWith("ADMIN_"));

    const message =
        !isProduction || knownError
            ? typeof error?.message === "string" && error.message
                ? error.message
                : defaults.message || "An unexpected error occurred."
            : defaults.message || "An unexpected error occurred.";

    setNoStore(res);

    const logFn = status >= 500 ? logger.warn : logger.info;
    logFn("category.error", {
        ...requestContext(req),
        status,
        code,
        message,
    });

    trace("sendError", {
        status,
        code,
        request_id: req?.id || null,
    });

    return res
        .status(status)
        .json(withRequestId({ success: false, code, message }, req));
}

/* =========================================================
   AUDIT
========================================================= */

function audit(req, action, category, extra = {}) {
    if (!AUDIT_RECORD_AVAILABLE) return;

    try {
        const admin = req.admin || null;

        let adminId = null;
        if (admin) {
            if (
                typeof admin.uuid === "string" &&
                UUID_V4_PATTERN.test(admin.uuid)
            ) {
                adminId = admin.uuid;
            } else if (
                typeof admin.id === "string" &&
                UUID_V4_PATTERN.test(admin.id)
            ) {
                adminId = admin.id;
            } else if (
                typeof admin.userId === "number" &&
                Number.isInteger(admin.userId) &&
                admin.userId > 0
            ) {
                adminId = admin.userId;
            } else if (
                typeof admin.id === "number" &&
                Number.isInteger(admin.id) &&
                admin.id > 0
            ) {
                adminId = admin.id;
            }
        }

        trace("audit", {
            action,
            target_id: category?.id || null,
            admin_id: adminId,
            success: extra.success !== false,
        });

        const result = adminAuditService.record({
            admin_id: adminId,
            admin_email: admin?.email || null,
            admin_role: admin?.role || null,

            action,

            target_type: "category",
            target_id: category?.id || null,

            method: req.method,
            path: req.originalUrl || req.url || null,
            status_code: extra.status_code ?? null,

            ip: req.ip || req.socket?.remoteAddress || null,
            user_agent: req.headers?.["user-agent"] || null,

            success: extra.success !== false,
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
    } catch (error) {
        logger.warn("category.audit.failed", {
            ...requestContext(req),
            action,
            error_message: error?.message || String(error),
        });
    }
}

/* =========================================================
   SEQUELIZE ERROR → CONTROLLER ERROR
========================================================= */

function normalizeSequelizeError(error) {
    if (!error || !error.name) return error;

    if (error.name === "SequelizeValidationError") {
        const first = Array.isArray(error.errors) ? error.errors[0] : null;
        const message =
            first?.message || error.message || "Category validation failed.";
        return validationError(CODE_INVALID_INPUT, message);
    }

    if (error.name === "SequelizeUniqueConstraintError") {
        const first = Array.isArray(error.errors) ? error.errors[0] : null;
        const message =
            first?.message || error.message || "Category already exists.";
        return conflictError(CATEGORY_ERROR_CODES.CATEGORY_DUPLICATE, message);
    }

    if (error.name === "SequelizeForeignKeyConstraintError") {
        return conflictError(
            CATEGORY_ERROR_CODES.CATEGORY_HAS_PRODUCTS,
            "Category is referenced by other records."
        );
    }

    if (error.name === "SequelizeOptimisticLockError") {
        return conflictError(
            "CATEGORY_CONFLICT",
            "The category was modified by another request. Refresh and try again."
        );
    }

    if (error.name === "SequelizeEmptyResultError") {
        return notFoundError(
            CATEGORY_ERROR_CODES.CATEGORY_NOT_FOUND,
            "Category not found."
        );
    }

    if (
        error.name === "SequelizeConnectionError" ||
        error.name === "SequelizeConnectionAcquireTimeoutError" ||
        error.name === "SequelizeTimeoutError"
    ) {
        const dbError = new Error(
            "The category service is temporarily unavailable. Please try again shortly."
        );
        dbError.status = 503;
        dbError.code = "CATEGORY_SERVICE_UNAVAILABLE";
        return dbError;
    }

    if (error.name === "SequelizeDatabaseError") {
        if (
            /invalid input syntax for type uuid/i.test(
                error?.message || ""
            )
        ) {
            return validationError(
                "CATEGORY_INVALID_ID",
                "The category ID is invalid."
            );
        }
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
                throw configError(
                    "CATEGORY_CASCADE_TOO_LARGE",
                    `Cascade touched more than ${MAX_CASCADE_NODES} nodes — aborting to protect the hierarchy.`
                );
            }

            const nextLevel = current.level + 1;
            if (nextLevel > CATEGORY_MAX_LEVEL) {
                throw validationError(
                    CATEGORY_ERROR_CODES.CATEGORY_MAX_DEPTH_EXCEEDED,
                    `Category ${child.id} would exceed the maximum level of ${CATEGORY_MAX_LEVEL} after the parent move.`
                );
            }

            if (child.level !== nextLevel) {
                child.level = nextLevel;
                await child.save({ transaction, context });
            }

            queue.push({ id: child.id, level: nextLevel });
        }
    }
}

/* =========================================================
   DEACTIVATE CASCADE HELPER
========================================================= */

async function deactivateCascade(category, adminId, ctx, transaction) {
    const deactivated = [];

    if (category.isActive) {
        category.isActive = false;
        category.updatedBy = adminId;
        await category.save({ transaction, context: ctx });
        deactivated.push(category);
    }

    const children = await Category.findAll({
        where: { parentId: category.id, isActive: true },
        transaction,
    });

    for (const child of children) {
        deactivated.push(
            ...(await deactivateCascade(child, adminId, ctx, transaction))
        );
    }

    return deactivated;
}

/* =========================================================
   CONTROLLER
========================================================= */

const adminCategoryController = {
    /* -----------------------------------------
       LIST
    ----------------------------------------- */
    async list(req, res, next) {
        const started = Date.now();
        trace("list.enter", {
            ...requestContext(req),
            query: req.query,
        });

        try {
            const query = req.query || {};

            const allowed = new Set([
                "page",
                "limit",
                "status",
                "active",
                "isActive",
                "locked",
                "isLocked",
                "parentId",
                "level",
                "search",
                "includeDeleted",
                "sortBy",
                "sortOrder",
            ]);

            const extra = Object.keys(query).filter((k) => !allowed.has(k));
            if (extra.length > 0) {
                throw validationError(
                    "CATEGORY_INVALID_QUERY",
                    `Unexpected query parameters: ${extra.join(", ")}.`
                );
            }

            if (
                query.status !== undefined &&
                (query.active !== undefined ||
                    query.isActive !== undefined ||
                    query.locked !== undefined ||
                    query.isLocked !== undefined)
            ) {
                throw validationError(
                    "CATEGORY_INVALID_QUERY",
                    'Use either "status" or "active"/"isActive"/"locked"/"isLocked", not both.'
                );
            }

            const { page, limit } = parsePagination(query);

            const active =
                parseBooleanFilter(query, "active") !== null
                    ? parseBooleanFilter(query, "active")
                    : parseBooleanFilter(query, "isActive");
            const locked =
                parseBooleanFilter(query, "locked") !== null
                    ? parseBooleanFilter(query, "locked")
                    : parseBooleanFilter(query, "isLocked");
            let includeDeleted = parseBooleanFilter(query, "includeDeleted");

            const where = {};

            if (query.status !== undefined) {
                const raw = String(query.status).trim().toLowerCase();
                if (!raw) {
                    throw validationError(
                        "CATEGORY_INVALID_QUERY",
                        "status must be one of: active, inactive, locked, deleted."
                    );
                }
                if (raw === "active") {
                    where.isActive = true;
                    where.isLocked = false;
                } else if (raw === "inactive") {
                    where.isActive = false;
                } else if (raw === "locked") {
                    where.isLocked = true;
                } else if (raw === "deleted") {
                    includeDeleted = true;
                    where.deletedAt = { [Op.ne]: null };
                } else {
                    throw validationError(
                        "CATEGORY_INVALID_QUERY",
                        `Unknown status "${raw}". Allowed: active, inactive, locked, deleted.`
                    );
                }
            } else {
                if (active !== null) where.isActive = active;
                if (locked !== null) where.isLocked = locked;
            }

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
                        [caseInsensitiveLikeOp()]: `%${escapeLikeWildcards(term)}%`,
                    };
                }
            }

            const SORT_FIELDS = new Set([
                "order",
                "createdAt",
                "updatedAt",
                "name",
                "level",
            ]);
            let sortBy = "order";
            let sortOrder = "ASC";

            if (query.sortBy !== undefined) {
                const raw = String(query.sortBy).trim();
                if (!SORT_FIELDS.has(raw)) {
                    throw validationError(
                        "CATEGORY_INVALID_QUERY",
                        `sortBy must be one of: ${[...SORT_FIELDS].join(", ")}.`
                    );
                }
                sortBy = raw;
            }
            if (query.sortOrder !== undefined) {
                const raw = String(query.sortOrder).trim().toUpperCase();
                if (raw !== "ASC" && raw !== "DESC") {
                    throw validationError(
                        "CATEGORY_INVALID_QUERY",
                        'sortOrder must be "asc" or "desc".'
                    );
                }
                sortOrder = raw;
            }

            const offset = (page - 1) * limit;

            const orderClauses = [];
            if (sortBy === "order" && !CATEGORY_HAS_ORDER_COLUMN) {
                orderClauses.push(["createdAt", sortOrder]);
            } else {
                orderClauses.push([sortBy, sortOrder]);
            }
            if (sortBy !== "id") orderClauses.push(["id", "ASC"]);

            const findOptions = {
                where,
                order: orderClauses,
                limit,
                offset,
            };

            if (includeDeleted === true) {
                findOptions.paranoid = false;
            }

            const { rows, count } = await Category.findAndCountAll(
                findOptions
            );

            setNoStore(res);

            logger.info("category.list", {
                ...requestContext(req),
                page,
                limit,
                total: count,
                sortBy,
                sortOrder,
                duration_ms: Date.now() - started,
            });

            trace("list.success", {
                page,
                limit,
                total: count,
                returned: rows.length,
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

    /* -----------------------------------------
       GET ONE
    ----------------------------------------- */
    async getOne(req, res, next) {
        const started = Date.now();
        trace("getOne.enter", {
            ...requestContext(req),
            id: req.params?.id,
        });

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

            logger.info("category.getOne", {
                ...requestContext(req),
                category_id: id,
                duration_ms: Date.now() - started,
            });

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

    /* -----------------------------------------
       GET DELETED CATEGORIES
    ----------------------------------------- */
    async getDeletedCategories(req, res, next) {
        const started = Date.now();
        trace("getDeletedCategories.enter", {
            ...requestContext(req),
            query: req.query,
        });

        try {
            const query = req.query || {};

            const allowed = new Set([
                "page",
                "limit",
                "parentId",
                "level",
                "search",
            ]);

            const extra = Object.keys(query).filter((k) => !allowed.has(k));
            if (extra.length > 0) {
                throw validationError(
                    "CATEGORY_INVALID_QUERY",
                    `Unexpected query parameters: ${extra.join(", ")}.`
                );
            }

            const { page, limit } = parsePagination(query);

            const where = {
                deletedAt: { [Op.ne]: null },
            };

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
                        [caseInsensitiveLikeOp()]: `%${escapeLikeWildcards(term)}%`,
                    };
                }
            }

            const offset = (page - 1) * limit;

            const { rows, count } = await Category.findAndCountAll({
                where,
                order: [
                    ["deletedAt", "DESC"],
                    ["name", "ASC"],
                    ["id", "ASC"],
                ],
                limit,
                offset,
                paranoid: false,
            });

            setNoStore(res);

            logger.info("category.getDeletedCategories", {
                ...requestContext(req),
                page,
                limit,
                total: count,
                duration_ms: Date.now() - started,
            });

            return res.status(200).json({
                success: true,
                code:
                    CATEGORY_SUCCESS_CODES.CATEGORIES_FETCHED ||
                    "CATEGORIES_FETCHED",
                data: {
                    items: rows.map(toPublicCategory),
                    total: count,
                    page,
                    limit,
                },
            });
        } catch (error) {
            if (error && error.status) {
                return sendError(
                    res,
                    error,
                    {
                        status: 400,
                        code: "CATEGORY_LIST_FAILED",
                        message: "Failed to list deleted categories.",
                    },
                    req
                );
            }
            return next(normalizeSequelizeError(error));
        }
    },

    /* -----------------------------------------
       GET STATS
    ----------------------------------------- */
    async getStats(req, res, next) {
        const started = Date.now();
        trace("getStats.enter", requestContext(req));

        try {
            const [total, active, inactive, locked, deleted] =
                await Promise.all([
                    Category.count({ paranoid: false }),
                    Category.count({
                        where: { isActive: true, isLocked: false },
                    }),
                    Category.count({ where: { isActive: false } }),
                    Category.count({ where: { isLocked: true } }),
                    Category.count({
                        where: { deletedAt: { [Op.ne]: null } },
                        paranoid: false,
                    }),
                ]);

            setNoStore(res);

            logger.info("category.getStats", {
                ...requestContext(req),
                duration_ms: Date.now() - started,
            });

            return res.status(200).json({
                success: true,
                code:
                    CATEGORY_SUCCESS_CODES.CATEGORY_STATS_FETCHED ||
                    "CATEGORY_STATS_FETCHED",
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

    /* -----------------------------------------
       CREATE
    ----------------------------------------- */
    async create(req, res, next) {
        const started = Date.now();
        trace("create.enter", {
            ...requestContext(req),
            body: req.body,
            has_file: Boolean(req.file),
        });

        try {
            const adminId = requireAdminId(req);
            const body = requireBodyObject(req);

            applyMultipartImage(req, body);

            const allowed = new Set([
                "name",
                "description",
                "image",
                "parentId",
                "isActive",
                "isLocked",
            ]);

            const extra = Object.keys(body).filter((k) => !allowed.has(k));
            if (extra.length > 0) {
                throw validationError(
                    CODE_INVALID_INPUT,
                    `Unexpected fields: ${extra.join(", ")}.`
                );
            }

            const name = validateName(body.name);
            const description = validateDescription(body.description);
            const image = validateImage(body.image);
            const parentId = optionalUuid(body.parentId, "parentId");
            const isActive = validateBoolean(body.isActive, "isActive", true);
            const isLocked = validateBoolean(body.isLocked, "isLocked", false);

            let level;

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
            } else {
                level = CATEGORY_LEVELS.CATEGORY;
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
                        { where: { parentId } }
                    );
                    const max = Number.isFinite(Number(maxRaw))
                        ? Number(maxRaw)
                        : 0;

                    if (max >= LIMITS.order.max) {
                        throw conflictError(
                            "CATEGORY_ORDER_EXHAUSTED",
                            `Category order under parent ${parentId || "root"} is exhausted (>= ${LIMITS.order.max}). Rebalance existing order values first.`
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
            });

            audit(req, "category.create", record, { status_code: 201 });

            /* 🟢 SOCKET: after persistence. */
            emitCategoryEvent(req, SOCKET_EVENTS.CREATED, {
                category: toPublicCategory(record),
                actor: socketActor(req, adminId),
            });

            setNoStore(res);

            logger.info("category.create.success", {
                ...requestContext(req),
                category_id: record.id,
                admin_user_id: adminId,
                duration_ms: Date.now() - started,
            });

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

    /* -----------------------------------------
       UPDATE
    ----------------------------------------- */
    async update(req, res, next) {
        const started = Date.now();
        trace("update.enter", {
            ...requestContext(req),
            id: req.params?.id,
            body: req.body,
            has_file: Boolean(req.file),
        });

        try {
            const adminId = requireAdminId(req);
            const id = requireUuidParam(req.params?.id);
            const body = requireBodyObject(req);
            const ctx = actorContext(req, adminId);

            applyMultipartImage(req, body);

            const category = await Category.findByPk(id);
            if (!category) {
                throw notFoundError(
                    CATEGORY_ERROR_CODES.CATEGORY_NOT_FOUND,
                    `Category not found: ${id}`
                );
            }

            const allowed = new Set([
                "name",
                "description",
                "image",
                "parentId",
                "isActive",
                "isLocked",
            ]);

            const extra = Object.keys(body).filter((k) => !allowed.has(k));
            if (extra.length > 0) {
                throw validationError(
                    CODE_INVALID_INPUT,
                    `Unexpected fields: ${extra.join(", ")}.`
                );
            }

            if (Object.keys(body).length === 0) {
                throw validationError(
                    CODE_INVALID_INPUT,
                    "At least one field must be provided to update."
                );
            }

            const previousImage = category.image || null;
            let imageToDelete = null;

            let levelChanged = false;
            let newLevel = category.level;

            if (body.name !== undefined) {
                category.name = validateName(body.name);
            }

            if (body.description !== undefined) {
                category.description = validateDescription(body.description);
            }

            if (body.image !== undefined) {
                const nextImage = validateImage(body.image);
                if (previousImage && previousImage !== nextImage) {
                    imageToDelete = previousImage;
                }
                category.image = nextImage;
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
                    const cycle = await wouldCreateCycle(
                        category.id,
                        newParentId
                    );
                    if (cycle) {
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
                    await cascadeLevels(category.id, category.level, t, ctx);
                }

                await t.commit();
            } catch (txErr) {
                if (!t.finished) await t.rollback();
                throw txErr;
            }

            if (imageToDelete && typeof deleteCategoryImage === "function") {
                try {
                    await deleteCategoryImage(imageToDelete);
                } catch (cleanupError) {
                    logger.warn("category.image.cleanup.failed", {
                        ...requestContext(req),
                        category_id: id,
                        error_message:
                            cleanupError?.message || String(cleanupError),
                    });
                }
            }

            audit(req, "category.update", category, { status_code: 200 });

            /* 🟢 SOCKET: after commit. */
            emitCategoryEvent(req, SOCKET_EVENTS.UPDATED, {
                category: toPublicCategory(category),
                level_changed: levelChanged,
                actor: socketActor(req, adminId),
            });

            setNoStore(res);

            logger.info("category.update.success", {
                ...requestContext(req),
                category_id: id,
                admin_user_id: adminId,
                level_changed: levelChanged,
                duration_ms: Date.now() - started,
            });

            trace("update.success", {
                id,
                level_changed: levelChanged,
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

    /* -----------------------------------------
       REMOVE (soft delete)
    ----------------------------------------- */
    async remove(req, res, next) {
        const started = Date.now();
        trace("remove.enter", {
            ...requestContext(req),
            id: req.params?.id,
        });

        try {
            const adminId = requireAdminId(req);
            const id = requireUuidParam(req.params?.id);
            const ctx = actorContext(req, adminId);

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
                        "Locked categories cannot be deleted. Unlock the category first."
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

                const deletedAt = new Date().toISOString();

                audit(req, "category.delete", category, {
                    status_code: 200,
                });

                /* 🟢 SOCKET: after commit. */
                emitCategoryEvent(req, SOCKET_EVENTS.DELETED, {
                    deleted_id: id,
                    deleted_by: adminId,
                    deleted_at: deletedAt,
                    actor: socketActor(req, adminId),
                });

                setNoStore(res);

                logger.warn("category.delete.success", {
                    ...requestContext(req),
                    category_id: id,
                    admin_user_id: adminId,
                    duration_ms: Date.now() - started,
                });

                trace("remove.success", { id });

                return res.status(200).json({
                    success: true,
                    code: CATEGORY_SUCCESS_CODES.CATEGORY_DELETED,
                    message: "Category deleted.",
                    data: {
                        deleted_id: id,
                        deleted_by: adminId,
                        deleted_at: deletedAt,
                    },
                });
            } catch (txErr) {
                if (!t.finished) await t.rollback();
                throw txErr;
            }
        } catch (error) {
            if (error && error.status) {
                trace("remove.fail", {
                    status: error.status,
                    code: error.code,
                });
                audit(
                    req,
                    "category.delete.failed",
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

    /* -----------------------------------------
       RESTORE
    ----------------------------------------- */
    async restore(req, res, next) {
        const started = Date.now();
        trace("restore.enter", {
            ...requestContext(req),
            id: req.params?.id,
        });

        try {
            const adminId = requireAdminId(req);
            const id = requireUuidParam(req.params?.id);
            const ctx = actorContext(req, adminId);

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
                    const parent = await Category.findByPk(
                        category.parentId,
                        {
                            paranoid: false,
                            transaction: t,
                            lock: t.LOCK.UPDATE,
                        }
                    );

                    if (!parent) {
                        throw conflictError(
                            "CATEGORY_PARENT_MISSING",
                            "Cannot restore: the parent category no longer exists."
                        );
                    }

                    if (parent.deletedAt) {
                        throw conflictError(
                            "CATEGORY_PARENT_DELETED",
                            "Cannot restore: the parent category is soft-deleted."
                        );
                    }
                }

                await category.restore({ transaction: t, context: ctx });
                category.updatedBy = adminId;
                await category.save({ transaction: t, context: ctx });

                await t.commit();

                audit(req, "category.restore", category, {
                    status_code: 200,
                });

                /* 🟢 SOCKET: after commit. */
                emitCategoryEvent(req, SOCKET_EVENTS.RESTORED, {
                    category: toPublicCategory(category),
                    actor: socketActor(req, adminId),
                });

                setNoStore(res);

                logger.info("category.restore.success", {
                    ...requestContext(req),
                    category_id: id,
                    admin_user_id: adminId,
                    duration_ms: Date.now() - started,
                });

                trace("restore.success", { id });

                return res.status(200).json({
                    success: true,
                    code: CATEGORY_SUCCESS_CODES.CATEGORY_UPDATED,
                    message: "Category restored.",
                    data: { category: toPublicCategory(category) },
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

    /* -----------------------------------------
       REORDER
    ----------------------------------------- */
    async reorder(req, res, next) {
        const started = Date.now();
        trace("reorder.enter", {
            ...requestContext(req),
            count: Array.isArray(req.body?.order)
                ? req.body.order.length
                : 0,
        });

        try {
            const adminId = requireAdminId(req);
            const ctx = actorContext(req, adminId);

            if (!CATEGORY_HAS_ORDER_COLUMN) {
                throw configError(
                    "CATEGORY_ORDER_COLUMN_MISSING",
                    "The Category model does not define an `order` column."
                );
            }

            const body = requireBodyObject(req);

            const allowed = new Set(["order"]);
            const extra = Object.keys(body).filter((k) => !allowed.has(k));
            if (extra.length > 0) {
                throw validationError(
                    CODE_INVALID_INPUT,
                    `Unexpected fields: ${extra.join(", ")}.`
                );
            }

            const order = body.order;

            if (!Array.isArray(order)) {
                throw validationError(
                    CODE_INVALID_INPUT,
                    "order must be an array of { id, order }."
                );
            }

            if (
                order.length < LIMITS.reorder.min ||
                order.length > LIMITS.reorder.max
            ) {
                throw validationError(
                    CODE_INVALID_INPUT,
                    `order must contain between ${LIMITS.reorder.min} and ${LIMITS.reorder.max} entries.`
                );
            }

            const cleaned = [];
            const seen = new Set();

            for (const entry of order) {
                if (!entry || typeof entry !== "object") {
                    throw validationError(
                        CODE_INVALID_INPUT,
                        "Each order entry must be an object."
                    );
                }

                const entryId = requireUuidParam(entry.id, "order[].id");

                if (seen.has(entryId)) {
                    throw validationError(
                        CODE_INVALID_INPUT,
                        `Duplicate category id: ${entryId}.`
                    );
                }
                seen.add(entryId);

                const entryOrder = parseStrictInt(entry.order);
                if (
                    entryOrder === null ||
                    entryOrder < LIMITS.order.min ||
                    entryOrder > LIMITS.order.max
                ) {
                    throw validationError(
                        CODE_INVALID_INPUT,
                        `order must be an integer between ${LIMITS.order.min} and ${LIMITS.order.max}.`
                    );
                }

                cleaned.push({ id: entryId, order: entryOrder });
            }

            const ids = cleaned.map((e) => e.id);

            const t = await sequelize.transaction();
            try {
                const instances = await Category.findAll({
                    where: { id: { [Op.in]: ids } },
                    transaction: t,
                });

                const existingMap = new Map(
                    instances.map((c) => [c.id, c])
                );

                const missing = ids.filter(
                    (id) => !existingMap.has(id)
                );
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
                    const instance = existingMap.get(entry.id);
                    if (!instance) continue;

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

            /* 🟢 SOCKET: after commit. */
            emitCategoryEvent(req, SOCKET_EVENTS.REORDERED, {
                ids,
                updated_count: cleaned.length,
                updated_at: updatedAt,
                actor: socketActor(req, adminId),
            });

            setNoStore(res);

            logger.info("category.reorder.success", {
                ...requestContext(req),
                admin_user_id: adminId,
                count: cleaned.length,
                duration_ms: Date.now() - started,
            });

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

    /* -----------------------------------------
       LOCK CATEGORY
    ----------------------------------------- */
    async lockCategory(req, res, next) {
        const started = Date.now();
        trace("lockCategory.enter", {
            ...requestContext(req),
            id: req.params?.id,
        });

        try {
            const adminId = requireAdminId(req);
            const id = requireUuidParam(req.params?.id);
            const ctx = actorContext(req, adminId);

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

                if (!category.isLocked) {
                    category.isLocked = true;
                    category.lockedAt = new Date();
                    category.lockedBy = adminId;
                    category.updatedBy = adminId;
                    await category.save({ transaction: t, context: ctx });
                }

                await t.commit();

                audit(req, "category.lock", category, {
                    status_code: 200,
                });

                /* 🟢 SOCKET: after commit. */
                emitCategoryEvent(req, SOCKET_EVENTS.LOCKED, {
                    category: toPublicCategory(category),
                    actor: socketActor(req, adminId),
                });

                setNoStore(res);

                logger.info("category.lock.success", {
                    ...requestContext(req),
                    category_id: id,
                    admin_user_id: adminId,
                    duration_ms: Date.now() - started,
                });

                return res.status(200).json({
                    success: true,
                    code:
                        CATEGORY_SUCCESS_CODES.CATEGORY_LOCKED ||
                        "CATEGORY_LOCKED",
                    message: "Category locked.",
                    data: { category: toPublicCategory(category) },
                });
            } catch (txErr) {
                if (!t.finished) await t.rollback();
                throw txErr;
            }
        } catch (error) {
            if (error && error.status) {
                audit(
                    req,
                    "category.lock.failed",
                    { id: req.params?.id },
                    { success: false, status_code: error.status }
                );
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

    /* -----------------------------------------
       UNLOCK CATEGORY
    ----------------------------------------- */
    async unlockCategory(req, res, next) {
        const started = Date.now();
        trace("unlockCategory.enter", {
            ...requestContext(req),
            id: req.params?.id,
        });

        try {
            const adminId = requireAdminId(req);
            const id = requireUuidParam(req.params?.id);
            const ctx = actorContext(req, adminId);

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
                    category.isLocked = false;
                    category.lockedAt = null;
                    category.lockedBy = null;
                    category.updatedBy = adminId;
                    await category.save({ transaction: t, context: ctx });
                }

                await t.commit();

                audit(req, "category.unlock", category, {
                    status_code: 200,
                });

                /* 🟢 SOCKET: after commit. */
                emitCategoryEvent(req, SOCKET_EVENTS.UNLOCKED, {
                    category: toPublicCategory(category),
                    actor: socketActor(req, adminId),
                });

                setNoStore(res);

                logger.info("category.unlock.success", {
                    ...requestContext(req),
                    category_id: id,
                    admin_user_id: adminId,
                    duration_ms: Date.now() - started,
                });

                return res.status(200).json({
                    success: true,
                    code:
                        CATEGORY_SUCCESS_CODES.CATEGORY_UNLOCKED ||
                        "CATEGORY_UNLOCKED",
                    message: "Category unlocked.",
                    data: { category: toPublicCategory(category) },
                });
            } catch (txErr) {
                if (!t.finished) await t.rollback();
                throw txErr;
            }
        } catch (error) {
            if (error && error.status) {
                audit(
                    req,
                    "category.unlock.failed",
                    { id: req.params?.id },
                    { success: false, status_code: error.status }
                );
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

    /* -----------------------------------------
       ACTIVATE CATEGORY
    ----------------------------------------- */
    async activateCategory(req, res, next) {
        const started = Date.now();
        trace("activateCategory.enter", {
            ...requestContext(req),
            id: req.params?.id,
        });

        try {
            const adminId = requireAdminId(req);
            const id = requireUuidParam(req.params?.id);
            const ctx = actorContext(req, adminId);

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

                if (category.parentId) {
                    const parent = await Category.findByPk(
                        category.parentId,
                        { transaction: t }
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

                if (!category.isActive) {
                    category.isActive = true;
                    category.updatedBy = adminId;
                    await category.save({ transaction: t, context: ctx });
                }

                await t.commit();

                audit(req, "category.activate", category, {
                    status_code: 200,
                });

                /* 🟢 SOCKET: after commit. */
                emitCategoryEvent(req, SOCKET_EVENTS.ACTIVATED, {
                    category: toPublicCategory(category),
                    actor: socketActor(req, adminId),
                });

                setNoStore(res);

                logger.info("category.activate.success", {
                    ...requestContext(req),
                    category_id: id,
                    admin_user_id: adminId,
                    duration_ms: Date.now() - started,
                });

                return res.status(200).json({
                    success: true,
                    code:
                        CATEGORY_SUCCESS_CODES.CATEGORY_ACTIVATED ||
                        "CATEGORY_ACTIVATED",
                    message: "Category activated.",
                    data: { category: toPublicCategory(category) },
                });
            } catch (txErr) {
                if (!t.finished) await t.rollback();
                throw txErr;
            }
        } catch (error) {
            if (error && error.status) {
                audit(
                    req,
                    "category.activate.failed",
                    { id: req.params?.id },
                    { success: false, status_code: error.status }
                );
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

    /* -----------------------------------------
       DEACTIVATE CATEGORY
    ----------------------------------------- */
    async deactivateCategory(req, res, next) {
        const started = Date.now();
        trace("deactivateCategory.enter", {
            ...requestContext(req),
            id: req.params?.id,
            cascade: req.query?.cascade,
        });

        try {
            const adminId = requireAdminId(req);
            const id = requireUuidParam(req.params?.id);
            const ctx = actorContext(req, adminId);

            const cascade =
                String(req.query?.cascade || "").trim().toLowerCase() ===
                "true";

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

                const deactivated = cascade
                    ? await deactivateCascade(
                          category,
                          adminId,
                          ctx,
                          t
                      )
                    : await (async () => {
                          if (category.isActive) {
                              category.isActive = false;
                              category.updatedBy = adminId;
                              await category.save({
                                  transaction: t,
                                  context: ctx,
                              });
                              return [category];
                          }
                          return [];
                      })();

                await t.commit();

                audit(req, "category.deactivate", category, {
                    status_code: 200,
                });

                /* 🟢 SOCKET: after commit. */
                emitCategoryEvent(req, SOCKET_EVENTS.DEACTIVATED, {
                    category: toPublicCategory(category),
                    affected_ids: deactivated.map((c) => c.id),
                    affected_count: deactivated.length,
                    cascade,
                    actor: socketActor(req, adminId),
                });

                setNoStore(res);

                logger.info("category.deactivate.success", {
                    ...requestContext(req),
                    category_id: id,
                    admin_user_id: adminId,
                    cascade,
                    affected: deactivated.length,
                    duration_ms: Date.now() - started,
                });

                return res.status(200).json({
                    success: true,
                    code:
                        CATEGORY_SUCCESS_CODES.CATEGORY_DEACTIVATED ||
                        "CATEGORY_DEACTIVATED",
                    message: "Category deactivated.",
                    data: {
                        category: toPublicCategory(category),
                        affected: deactivated.map(toPublicCategory),
                        affected_count: deactivated.length,
                        cascade,
                    },
                });
            } catch (txErr) {
                if (!t.finished) await t.rollback();
                throw txErr;
            }
        } catch (error) {
            if (error && error.status) {
                audit(
                    req,
                    "category.deactivate.failed",
                    { id: req.params?.id },
                    { success: false, status_code: error.status }
                );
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

    /* -----------------------------------------
       HARD DELETE
    ----------------------------------------- */
    async hardDelete(req, res, next) {
        const started = Date.now();
        trace("hardDelete.enter", {
            ...requestContext(req),
            id: req.params?.id,
            reason: req.body?.reason,
        });

        try {
            const adminId = requireAdminId(req);
            const id = requireUuidParam(req.params?.id);
            const ctx = actorContext(req, adminId);

            const reason =
                typeof req.body?.reason === "string"
                    ? req.body.reason.trim() || null
                    : null;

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

                if (category.isLocked) {
                    throw conflictError(
                        "CATEGORY_LOCKED",
                        "Locked categories cannot be hard-deleted. Unlock the category first."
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
                        "Cannot hard-delete a category that has child categories."
                    );
                }

                const imageUrl = category.image || null;

                await category.destroy({
                    force: true,
                    transaction: t,
                    context: ctx,
                });

                await t.commit();

                if (imageUrl && typeof deleteCategoryImage === "function") {
                    try {
                        await deleteCategoryImage(imageUrl);
                    } catch (cleanupError) {
                        logger.warn("category.image.cleanup.failed", {
                            ...requestContext(req),
                            category_id: id,
                            error_message:
                                cleanupError?.message ||
                                String(cleanupError),
                        });
                    }
                }

                const deletedAt = new Date().toISOString();

                audit(req, "category.hard_delete", category, {
                    status_code: 200,
                });

                /* 🟢 SOCKET: after commit. */
                emitCategoryEvent(req, SOCKET_EVENTS.HARD_DELETED, {
                    deleted_id: id,
                    deleted_by: adminId,
                    deleted_at: deletedAt,
                    reason: reason || null,
                    actor: socketActor(req, adminId),
                });

                setNoStore(res);

                logger.warn("category.hardDelete.success", {
                    ...requestContext(req),
                    category_id: id,
                    admin_user_id: adminId,
                    reason,
                    duration_ms: Date.now() - started,
                });

                return res.status(200).json({
                    success: true,
                    code:
                        CATEGORY_SUCCESS_CODES.CATEGORY_HARD_DELETED ||
                        "CATEGORY_HARD_DELETED",
                    message: "Category permanently deleted.",
                    data: {
                        deleted_id: id,
                        deleted_by: adminId,
                        hard_deleted: true,
                        reason: reason || null,
                        image_url: imageUrl,
                        deleted_at: deletedAt,
                    },
                });
            } catch (txErr) {
                if (!t.finished) await t.rollback();
                throw txErr;
            }
        } catch (error) {
            if (error && error.status) {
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
                        message: "Failed to hard-delete category.",
                    },
                    req
                );
            }
            return next(normalizeSequelizeError(error));
        }
    },

    /* -----------------------------------------
       BULK RESTORE
    ----------------------------------------- */
    async bulkRestore(req, res, next) {
        const started = Date.now();
        trace("bulkRestore.enter", {
            ...requestContext(req),
            count: Array.isArray(req.body?.ids) ? req.body.ids.length : 0,
        });

        try {
            const adminId = requireAdminId(req);
            const ctx = actorContext(req, adminId);

            const rawIds = req.body?.ids;

            if (!Array.isArray(rawIds) || rawIds.length === 0) {
                throw validationError(
                    CODE_INVALID_INPUT,
                    "ids must be a non-empty array of category UUIDs."
                );
            }
            if (rawIds.length > LIMITS.bulkRestore.max) {
                throw validationError(
                    CODE_INVALID_INPUT,
                    `ids may contain at most ${LIMITS.bulkRestore.max} entries.`
                );
            }

            const ids = [];
            const seen = new Set();
            for (const raw of rawIds) {
                const clean = requireUuidParam(raw, "ids[]");
                if (seen.has(clean)) {
                    throw validationError(
                        CODE_INVALID_INPUT,
                        `Duplicate category id: ${clean}.`
                    );
                }
                seen.add(clean);
                ids.push(clean);
            }

            const restored = [];
            const failed = [];

            const t = await sequelize.transaction();
            try {
                for (const id of ids) {
                    try {
                        const category = await Category.findByPk(id, {
                            paranoid: false,
                            transaction: t,
                            lock: t.LOCK.UPDATE,
                        });

                        if (!category || !category.deletedAt) {
                            failed.push({
                                id,
                                reason: "not_soft_deleted",
                            });
                            continue;
                        }

                        if (category.parentId) {
                            const parent = await Category.findByPk(
                                category.parentId,
                                {
                                    paranoid: false,
                                    transaction: t,
                                }
                            );
                            if (!parent || parent.deletedAt) {
                                failed.push({
                                    id,
                                    reason: "parent_deleted",
                                });
                                continue;
                            }
                        }

                        await category.restore({
                            transaction: t,
                            context: ctx,
                        });
                        category.updatedBy = adminId;
                        await category.save({
                            transaction: t,
                            context: ctx,
                        });
                        restored.push(id);
                    } catch (itemErr) {
                        failed.push({
                            id,
                            reason:
                                (itemErr && itemErr.code) || "error",
                        });
                    }
                }

                await t.commit();
            } catch (txErr) {
                if (!t.finished) await t.rollback();
                throw txErr;
            }

            audit(req, "category.bulk_restore", null, {
                status_code: 200,
            });

            /* 🟢 SOCKET: after commit. */
            emitCategoryEvent(req, SOCKET_EVENTS.BULK_RESTORED, {
                restored,
                failed,
                total: ids.length,
                actor: socketActor(req, adminId),
            });

            setNoStore(res);

            logger.info("category.bulkRestore.success", {
                ...requestContext(req),
                admin_user_id: adminId,
                restored: restored.length,
                failed: failed.length,
                duration_ms: Date.now() - started,
            });

            return res.status(200).json({
                success: true,
                code:
                    CATEGORY_SUCCESS_CODES.CATEGORY_BULK_RESTORED ||
                    "CATEGORY_BULK_RESTORED",
                message: `Restored ${restored.length} of ${ids.length} categories.`,
                data: {
                    restored,
                    failed,
                    total: ids.length,
                },
            });
        } catch (error) {
            if (error && error.status) {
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
   EXPORT
========================================================= */

module.exports = adminCategoryController;
module.exports.LIMITS = LIMITS;
module.exports.MAX_CASCADE_NODES = MAX_CASCADE_NODES;
module.exports.toPublicCategory = toPublicCategory;
module.exports.actorContext = actorContext;
module.exports.requireAdminId = requireAdminId;
module.exports.requireUuidParam = requireUuidParam;
module.exports.optionalUuid = optionalUuid;
module.exports.normalizeSequelizeError = normalizeSequelizeError;
module.exports.wouldCreateCycle = wouldCreateCycle;
module.exports.cascadeLevels = cascadeLevels;
module.exports.deactivateCascade = deactivateCascade;
module.exports.escapeLikeWildcards = escapeLikeWildcards;
module.exports.parseStrictInt = parseStrictInt;
module.exports.deriveImageFromFile = deriveImageFromFile;
module.exports.applyMultipartImage = applyMultipartImage;
module.exports.logger = logger;
module.exports.trace = trace;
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