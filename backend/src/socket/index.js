"use strict";

/* =========================================================
   SJR CROWNIA
   SOCKET.IO CONFIGURATION (SHARED HELPERS)

   FILE:
   src/config/socket.js

   FIXES IN THIS REVISION (round 3 — controllers bridge)
   ---------------------------------------------------------
   • 🟢 ADDED: setSocketIO() and wireSocketControllers().
     Allows category controllers to attach their custom
     event handlers (setIO) and inherit the namespaced io.
   • 🟢 ADDED: admin:categories topic room to getRooms().
   • 🟢 ADDED: categoryRoom(id) helper.
   • 🟢 ADDED: Explicit [SOCKET CONNECTED] and
     [SOCKET DISCONNECTED] console logs.
   • 🟢 PRESERVED: Your robust socketAuthMiddleware with
     the inline JWT adapters (seller, admin, super_admin)
     and moderator session fallback.

   PRESERVED FROM ROUND 2
   ---------------------------------------------------------
   • getSocketIO() cache resolution.
   • requireSocketRole() middleware + requireSocketRoleForEvent().
   • attachSocketIO() idempotency.
========================================================= */

const { sessionMiddleware } = require("./session");

/* =========================================================
   ENVIRONMENT
========================================================= */

const NODE_ENV = process.env.NODE_ENV || "development";
const IS_PRODUCTION = NODE_ENV === "production";

const RAW_FRONTEND_URL =
    process.env.FRONTEND_URL || "http://localhost:5173";
const FRONTEND_ORIGINS = String(RAW_FRONTEND_URL)
    .split(",")
    .map((v) => v.trim().replace(/\/+$/, "").toLowerCase())
    .filter(Boolean);

if (
    !IS_PRODUCTION &&
    !FRONTEND_ORIGINS.includes("http://localhost:5173")
) {
    FRONTEND_ORIGINS.push("http://localhost:5173");
}

if (process.env.CORS_EXTRA_ORIGINS) {
    for (const extra of String(process.env.CORS_EXTRA_ORIGINS).split(",")) {
        const normalized = extra.trim().replace(/\/+$/, "").toLowerCase();
        if (normalized && !FRONTEND_ORIGINS.includes(normalized)) {
            FRONTEND_ORIGINS.push(normalized);
        }
    }
}

/* =========================================================
   ROLE CONSTANTS
========================================================= */

const SOCKET_ROLES = Object.freeze({
    SELLER: "seller",
    ADMIN: "admin",
    MODERATOR: "moderator",
    SUPER_ADMIN: "super_admin",
    GUEST: "guest",
});

const ROLE_ROOMS = Object.freeze({
    seller: "role:seller",
    admin: "role:admin",
    moderator: "role:moderator",
    super_admin: "role:super_admin",
});

const TOPIC_ROOMS = Object.freeze({
    categories: "admin:categories",
});

const CATEGORY_TOPIC_ROOM = TOPIC_ROOMS.categories;
const UUID_V4_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/* =========================================================
   PRIVATE NETWORK DETECTION (dev only)
========================================================= */

const IPV4_LITERAL = /^\d{1,3}(\.\d{1,3}){3}$/;

function isPrivateNetworkOrigin(origin) {
    if (!origin) return false;
    try {
        const { hostname } = new URL(origin);
        const host = hostname.toLowerCase();
        if (
            host === "localhost" ||
            host === "127.0.0.1" ||
            host === "::1"
        ) {
            return true;
        }
        if (IPV4_LITERAL.test(host)) {
            if (
                host.startsWith("10.") ||
                host.startsWith("192.168.") ||
                host.startsWith("169.254.")
            ) {
                return true;
            }
            if (/^172\.(1[6-9]|2\d|3[01])\./.test(host)) return true;
            return false;
        }
        if (/^f[cd][0-9a-f]{0,2}:/i.test(host)) return true;
        if (/^fe[89ab][0-9a-f]?:/i.test(host)) return true;
        return false;
    } catch {
        return false;
    }
}

let lastBlockLog = 0;
function logBlockedOrigin(origin) {
    const now = Date.now();
    if (now - lastBlockLog < 1000) return;
    lastBlockLog = now;
    const safe = String(origin || "")
        .replace(/[\r\n\t]/g, " ")
        .slice(0, 200);
    // eslint-disable-next-line no-console
    console.warn(`[SOCKET_CORS] Blocked origin: ${safe}`);
}

/* =========================================================
   ORIGIN RESOLUTION
========================================================= */

function isAllowedSocketOrigin(origin) {
    if (!origin) return true;
    const normalized = String(origin)
        .trim()
        .replace(/\/+$/, "")
        .toLowerCase();
    if (FRONTEND_ORIGINS.includes(normalized)) return true;
    if (!IS_PRODUCTION && isPrivateNetworkOrigin(normalized)) return true;
    return false;
}

function resolveSocketOrigin(origin, callback) {
    if (isAllowedSocketOrigin(origin)) {
        return callback(null, true);
    }
    logBlockedOrigin(origin);
    return callback(null, false);
}

/* =========================================================
   CORS OPTIONS BUILDER
========================================================= */

function buildSocketCorsOptions() {
    return {
        origin: resolveSocketOrigin,
        credentials: true,
        methods: ["GET", "POST", "OPTIONS"],
        allowedHeaders: [
            "Content-Type",
            "Authorization",
            "Accept",
            "Accept-Language",
            "Content-Language",
            "X-Requested-With",
            "X-Request-Id",
            "X-Client",
            "X-Client-Version",
            "X-Seller-Id",
            "X-Admin-Id",
            "X-Moderator-Id",
            "X-Super-Admin-Id",
            "X-MFA-Code",
            "X-Timezone",
        ],
        exposedHeaders: [
            "Content-Length",
            "X-Total-Count",
            "X-Request-Id",
        ],
        maxAge: 86400,
    };
}

/* =========================================================
   TOKEN / ID EXTRACTION HELPERS
========================================================= */

function extractBearerToken(handshake) {
    const auth = handshake?.auth || {};
    if (typeof auth.token === "string" && auth.token) return auth.token;

    const headers = handshake?.headers || {};
    const header = headers.authorization || headers.Authorization;
    if (typeof header === "string" && header.startsWith("Bearer ")) {
        return header.slice(7).trim();
    }
    return null;
}

function extractStringField(obj, key) {
    if (!obj || typeof obj !== "object") return null;
    const v = obj[key];
    if (typeof v === "string" && v) return v;
    if (typeof v === "number" && Number.isInteger(v) && v > 0) return v;
    return null;
}

function safeNormalizeId(value) {
    if (value === null || value === undefined || value === "") return null;
    if (typeof value === "number" && Number.isInteger(value) && value > 0) {
        return String(value);
    }
    if (typeof value !== "string") return null;
    const trimmed = value.trim();
    if (!trimmed) return null;
    if (!/^[A-Za-z0-9._:-]{1,128}$/.test(trimmed)) return null;
    return trimmed;
}

function categoryRoom(id) {
    if (typeof id !== "string") return null;
    const clean = id.trim().toLowerCase();
    if (!UUID_V4_PATTERN.test(clean)) return null;
    return `category:${clean}`;
}

/* =========================================================
   AUTH ADAPTERS
========================================================= */

async function verifySellerToken(token) {
    try {
        // eslint-disable-next-line global-require
        const sellerJwt = require("../middleware/seller/authenticateSellerJWT");
        if (typeof sellerJwt.verifySellerJWT !== "function") {
            return { ok: false, reason: "SELLER_JWT_ADAPTER_MISSING" };
        }
        const payload = await sellerJwt.verifySellerJWT(token);
        if (!payload) {
            return { ok: false, reason: "SELLER_JWT_INVALID" };
        }
        const id = extractStringField(payload, "id") || extractStringField(payload, "userId");
        if (!id) {
            return { ok: false, reason: "SELLER_JWT_INVALID" };
        }
        return {
            ok: true,
            actor: {
                role: SOCKET_ROLES.SELLER,
                id: safeNormalizeId(id),
                email: payload.email || null,
                status: payload.status || "active",
                raw: payload,
            },
        };
    } catch (err) {
        return { ok: false, reason: err?.code || "SELLER_JWT_FAILED" };
    }
}

async function verifyAdminToken(token) {
    try {
        // eslint-disable-next-line global-require
        const adminJwt = require("../middleware/admin/authenticateAdminJWT");
        if (typeof adminJwt.verifyAdminJWT !== "function") {
            return { ok: false, reason: "ADMIN_JWT_ADAPTER_MISSING" };
        }
        const payload = await adminJwt.verifyAdminJWT(token);
        if (!payload) return { ok: false, reason: "ADMIN_JWT_INVALID" };

        const userId = extractStringField(payload, "userId") || extractStringField(payload, "id");
        if (!userId) return { ok: false, reason: "ADMIN_JWT_INVALID" };

        return {
            ok: true,
            actor: {
                role: SOCKET_ROLES.ADMIN,
                id: safeNormalizeId(userId),
                email: payload.email || null,
                adminRole: payload.role || "admin",
                raw: payload,
            },
        };
    } catch (err) {
        return { ok: false, reason: err?.code || "ADMIN_JWT_FAILED" };
    }
}

async function verifySuperAdminToken(token) {
    try {
        // eslint-disable-next-line global-require
        const superAdminJwt = require("../middleware/super_admin/authenticateSuperAdminJWT");
        if (typeof superAdminJwt.verifySuperAdminJWT !== "function") {
            return { ok: false, reason: "SUPER_ADMIN_JWT_ADAPTER_MISSING" };
        }
        const payload = await superAdminJwt.verifySuperAdminJWT(token);
        if (!payload) {
            return { ok: false, reason: "SUPER_ADMIN_JWT_INVALID" };
        }

        const uuid = extractStringField(payload, "uuid") || extractStringField(payload, "id");
        if (!uuid) {
            return { ok: false, reason: "SUPER_ADMIN_JWT_INVALID" };
        }

        return {
            ok: true,
            actor: {
                role: SOCKET_ROLES.SUPER_ADMIN,
                id: safeNormalizeId(uuid),
                email: payload.email || null,
                mfaVerified: payload.mfa === true || payload.mfaVerified === true,
                raw: payload,
            },
        };
    } catch (err) {
        return {
            ok: false,
            reason: err?.code || "SUPER_ADMIN_JWT_FAILED",
        };
    }
}

function verifyModeratorSession(socket) {
    try {
        const session = socket?.request?.session;
        const moderator = session?.moderator;
        if (!moderator || typeof moderator !== "object") {
            return { ok: false, reason: "MODERATOR_SESSION_MISSING" };
        }

        const userId = extractStringField(moderator, "userId") || extractStringField(moderator, "id");
        if (!userId) {
            return { ok: false, reason: "MODERATOR_SESSION_INVALID" };
        }

        return {
            ok: true,
            actor: {
                role: SOCKET_ROLES.MODERATOR,
                id: safeNormalizeId(userId),
                email: moderator.email || null,
                raw: moderator,
            },
        };
    } catch (err) {
        return {
            ok: false,
            reason: err?.code || "MODERATOR_SESSION_FAILED",
        };
    }
}

/* =========================================================
   AUTH MIDDLEWARE
========================================================= */

async function socketAuthMiddleware(socket, next) {
    const handshake = socket.handshake || {};
    const token = extractBearerToken(handshake);

    if (token) {
        const [seller, admin, superAdmin] = await Promise.all([
            verifySellerToken(token),
            verifyAdminToken(token),
            verifySuperAdminToken(token),
        ]);

        const winner = seller.ok ? seller : admin.ok ? admin : superAdmin.ok ? superAdmin : null;

        if (!winner) {
            const err = new Error("SOCKET_UNAUTHORIZED");
            err.data = {
                code: "SOCKET_UNAUTHORIZED",
                reasons: {
                    seller: seller.reason,
                    admin: admin.reason,
                    super_admin: superAdmin.reason,
                },
            };
            return next(err);
        }

        socket.data.actor = winner.actor;
        socket.data.authenticated = true;
        return next();
    }

    // No bearer → try moderator session.
    const moderator = verifyModeratorSession(socket);
    if (moderator.ok) {
        socket.data.actor = moderator.actor;
        socket.data.authenticated = true;
        return next();
    }

    // Anonymous guest — allowed (e.g. order tracking).
    socket.data.actor = {
        role: SOCKET_ROLES.GUEST,
        id: null,
        email: null,
    };
    socket.data.authenticated = false;
    return next();
}

/* =========================================================
   ROOM HELPERS
========================================================= */

function getRooms(actor) {
    if (!actor || typeof actor !== "object") return [];

    const rooms = [];

    switch (actor.role) {
        case SOCKET_ROLES.SELLER:
            if (actor.id) rooms.push(`seller:${actor.id}`);
            rooms.push(ROLE_ROOMS.seller);
            rooms.push(TOPIC_ROOMS.categories);
            break;

        case SOCKET_ROLES.ADMIN:
            if (actor.id) rooms.push(`admin:${actor.id}`);
            rooms.push(ROLE_ROOMS.admin);
            rooms.push(TOPIC_ROOMS.categories); // 🆕 Join admin:categories
            break;

        case SOCKET_ROLES.MODERATOR:
            if (actor.id) rooms.push(`moderator:${actor.id}`);
            rooms.push(ROLE_ROOMS.moderator);
            rooms.push(TOPIC_ROOMS.categories); // 🆕 Join admin:categories
            break;

        case SOCKET_ROLES.SUPER_ADMIN:
            if (actor.id) rooms.push(`super_admin:${actor.id}`);
            rooms.push(ROLE_ROOMS.super_admin);
            // Super admins also join the admin broadcast room
            // so they receive every admin-wide notice.
            rooms.push(ROLE_ROOMS.admin);
            rooms.push(TOPIC_ROOMS.categories); // 🆕 Join admin:categories
            break;

        default:
            // Guest — no persistent room.
            break;
    }

    return rooms;
}

async function joinRooms(socket) {
    const rooms = getRooms(socket.data?.actor);
    for (const room of rooms) {
        try {
            await socket.join(room);
        } catch {
            /* joining a valid room should not throw */
        }
    }
    return rooms;
}

/* =========================================================
   ACTOR ACCESSOR
========================================================= */

function getActor(socket) {
    const actor = socket?.data?.actor;
    if (!actor || typeof actor !== "object") {
        return {
            role: SOCKET_ROLES.GUEST,
            id: null,
            email: null,
        };
    }
    return actor;
}

/* =========================================================
   CONNECTION HOOK
   ========================================================= */

async function onConnection(socket) {
    const actor = getActor(socket);

    let rooms = [];
    try {
        rooms = await joinRooms(socket);
    } catch (err) {
        // eslint-disable-next-line no-console
        console.warn("[SOCKET_CONNECTION] joinRooms failed", {
            role: actor.role,
            id: actor.id,
            error_message: err?.message || String(err),
        });
    }

    // 🟢 SHOW CONNECTED LOG
    console.log(
        `\x1b[32m[SOCKET CONNECTED]\x1b[0m ID: ${socket.id} | Role: ${actor.role} | ActorID: ${actor.id || "anon"} | Rooms: ${rooms.join(", ")}`
    );

    try {
        socket.emit("connected", {
            ok: true,
            role: actor.role,
            id: actor.id,
            rooms,
            authenticated: Boolean(socket.data?.authenticated),
            ts: new Date().toISOString(),
        });
    } catch {
        /* client may disconnect mid-emit */
    }

    // 🟢 SHOW DISCONNECTED LOG
    socket.on("disconnect", (reason) => {
        console.log(
            `\x1b[31m[SOCKET DISCONNECTED]\x1b[0m ID: ${socket.id} | Role: ${actor.role} | ActorID: ${actor.id || "anon"} | Reason: ${reason}`
        );
    });
}

/* =========================================================
   EVENT-LEVEL ROLE GUARDS
========================================================= */

function requireSocketRole(...allowedRoles) {
    const set = new Set(allowedRoles.filter(Boolean));

    return function roleGuard(socket, next) {
        if (typeof next !== "function") {
            throw new TypeError(
                "requireSocketRole() must be used as middleware: " +
                    "io.use(requireSocketRole(...)) or " +
                    "io.of(...).use(requireSocketRole(...)). " +
                    "For per-event guards, use " +
                    "requireSocketRoleForEvent(socket, ...roles)."
            );
        }
        const actor = socket?.data?.actor;
        if (actor && set.has(actor.role)) return next();

        const err = new Error("SOCKET_FORBIDDEN");
        err.data = {
            code: "SOCKET_FORBIDDEN",
            required: [...set],
        };
        return next(err);
    };
}

function requireSocketRoleForEvent(socket, ...allowedRoles) {
    const set = new Set(allowedRoles.filter(Boolean));

    return function guard(handler) {
        if (typeof handler !== "function") {
            throw new TypeError(
                "requireSocketRoleForEvent(socket, ...roles)(handler) " +
                    "requires a handler function."
            );
        }

        return async function guardedHandler(...args) {
            const actor = socket?.data?.actor;
            if (!actor || !set.has(actor.role)) {
                try {
                    socket.emit("error", {
                        code: "SOCKET_FORBIDDEN",
                        required: [...set],
                    });
                } catch {
                    /* socket may already be closed */
                }
                return;
            }
            return handler.apply(socket, args);
        };
    };
}

/* =========================================================
   EMITTERS
========================================================= */

function emitToSeller(io, sellerId, event, payload) {
    if (!io) return false;
    const id = safeNormalizeId(sellerId);
    if (!id) return false;
    io.to(`seller:${id}`).emit(event, payload);
    return true;
}

function emitToAdmin(io, adminUserId, event, payload) {
    if (!io) return false;
    const id = safeNormalizeId(adminUserId);
    if (!id) return false;
    io.to(`admin:${id}`).emit(event, payload);
    return true;
}

function emitToModerator(io, moderatorUserId, event, payload) {
    if (!io) return false;
    const id = safeNormalizeId(moderatorUserId);
    if (!id) return false;
    io.to(`moderator:${id}`).emit(event, payload);
    return true;
}

function emitToSuperAdmin(io, uuid, event, payload) {
    if (!io) return false;
    const id = safeNormalizeId(uuid);
    if (!id) return false;
    io.to(`super_admin:${id}`).emit(event, payload);
    return true;
}

function emitToRole(io, role, event, payload) {
    if (!io) return false;
    const room = ROLE_ROOMS[role];
    if (!room) return false;
    io.to(room).emit(event, payload);
    return true;
}

function emitToCategory(io, categoryId, event, payload) {
    if (!io) return false;
    const room = categoryRoom(categoryId);
    if (!room) return false;
    io.to(room).emit(event, payload);
    return true;
}

function broadcastToAllStaff(io, event, payload) {
    if (!io) return false;
    io.to(ROLE_ROOMS.admin)
        .to(ROLE_ROOMS.moderator)
        .to(ROLE_ROOMS.super_admin)
        .emit(event, payload);
    return true;
}

/* =========================================================
   MODULE-LEVEL IO CACHE & CONTROLLER BRIDGE
========================================================= */

let _cachedIO = null;
let _attachedIOs = new WeakSet();
let _wiredControllers = new WeakSet();

function _storeIO(httpServer, io) {
    _cachedIO = io;
    try {
        if (
            httpServer &&
            typeof httpServer === "object" &&
            !Object.isFrozen(httpServer)
        ) {
            httpServer._io = io;
        }
    } catch {
        /* some servers are sealed — ignore */
    }
}

function setSocketIO(io) {
    if (io && typeof io.emit === "function") {
        _cachedIO = io;
        return io;
    }
    _cachedIO = null;
    return null;
}

/**
 * 🟢 BRIDGE: Wires up your controllers (adminCategoryController, etc.)
 * Calls setIO(io) first (namespacing if configured), then 
 * attachSocketHandlers() with no args so it inherits the namespaced io.
 */
function wireSocketControllers(io, ...controllers) {
    if (!io || typeof io.emit !== "function") return { ok: false, wired: [] };

    const wired = [];
    for (const controller of controllers) {
        if (!controller || typeof controller !== "object") continue;
        if (_wiredControllers.has(controller)) continue;

        if (typeof controller.setIO === "function") {
            try { controller.setIO(io); } catch (e) { console.error("[SOCKET_WIRE]", e); }
        }
        if (typeof controller.attachSocketHandlers === "function") {
            try { controller.attachSocketHandlers(); } catch (e) { console.error("[SOCKET_WIRE]", e); }
        }
        _wiredControllers.add(controller);
        wired.push(controller);
    }
    return { ok: wired.length > 0, wired };
}

/* =========================================================
   ATTACH SHARED MIDDLEWARE TO AN EXISTING io INSTANCE
========================================================= */

function attachSocketIO(httpServer, ioInstance) {
    if (!httpServer || typeof httpServer.on !== "function") {
        throw new TypeError("[attachSocketIO] httpServer is required.");
    }
    if (!ioInstance || typeof ioInstance.use !== "function") {
        throw new TypeError("[attachSocketIO] ioInstance is required.");
    }

    if (_attachedIOs.has(ioInstance)) {
        _storeIO(httpServer, ioInstance);
        return ioInstance;
    }

    /* 1. Share Express session with the Engine.IO handshake. */
    try {
        ioInstance.engine.use(sessionMiddleware);
    } catch (err) {
        throw new Error("[attachSocketIO] sessionMiddleware could not be attached.");
    }

    /* 2. Role-aware handshake auth. */
    ioInstance.use(socketAuthMiddleware);

    /* 3. Join role rooms + ack. */
    ioInstance.on("connection", onConnection);

    /* 4. Rate-limited connection_error logger. */
    let lastErrorLog = 0;
    ioInstance.engine.on("connection_error", (err) => {
        const now = Date.now();
        if (now - lastErrorLog < 1000) return;
        lastErrorLog = now;
        console.error("[SOCKET_CONNECTION_ERROR]", {
            code: err?.code,
            message: err?.message,
            context: err?.context,
        });
    });

    _attachedIOs.add(ioInstance);
    _storeIO(httpServer, ioInstance);

    return ioInstance;
}

function getSocketIO(httpServer) {
    if (_cachedIO) return _cachedIO;
    if (!httpServer) return null;
    try {
        const io = httpServer._io;
        if (io && typeof io.emit === "function") return io;
    } catch { /* ignore */ }
    return null;
}

/* =========================================================
   TEST HELPERS
========================================================= */

function _resetForTests() {
    _cachedIO = null;
    _attachedIOs = new WeakSet();
    _wiredControllers = new WeakSet();
    return true;
}

/* =========================================================
   EXPORTS
========================================================= */

module.exports = {
    /* Origin helpers */
    isAllowedSocketOrigin,
    resolveSocketOrigin,
    FRONTEND_ORIGINS,
    isPrivateNetworkOrigin,

    /* Config builder */
    buildSocketCorsOptions,

    /* Lifecycle & Controllers */
    attachSocketIO,
    getSocketIO,
    setSocketIO,
    wireSocketControllers,

    /* Role-aware auth & rooms */
    SOCKET_ROLES,
    ROLE_ROOMS,
    TOPIC_ROOMS,
    CATEGORY_TOPIC_ROOM,
    categoryRoom,
    getRooms,
    joinRooms,
    getActor,
    requireSocketRole,
    requireSocketRoleForEvent,
    socketAuthMiddleware,

    /* Emitters */
    emitToSeller,
    emitToAdmin,
    emitToModerator,
    emitToSuperAdmin,
    emitToRole,
    emitToCategory,
    broadcastToAllStaff,

    /* Test / diagnostic helpers */
    extractBearerToken,
    safeNormalizeId,
    _resetForTests,
};