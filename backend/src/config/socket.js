"use strict";

/* =========================================================
   SJR CROWNIA
   SOCKET.IO CONFIGURATION (SHARED HELPERS)

   FILE:
   src/config/socket.js

   IMPORTANT
   ---------------------------------------------------------
   This module provides SHARED UTILITIES for the Socket.IO
   server. It does NOT own the server instance — that is
   created by `src/server.js#initializeSocketIO()`.

   CONTRACT WITH src/server.js
   ---------------------------------------------------------
   `server.js` authenticates handshakes and populates:

       socket.identity = {
         kind:  "seller" | "admin" | "moderator" | "super_admin",
         id:    "<id or uuid as string>",
         name:  "<display name>",
         email: "<email or undefined>",
         role:  "SELLER" | "ADMIN" | "MODERATOR" | "SUPER_ADMIN",
         … extra fields (storeName, permissions, assignedCategoryIds)
       }

   It then joins these rooms (via joinIdentityRooms()):

       seller      → sellers, role:seller, seller:<id>
       admin       → admins, role:admin, admin:<uuid>,
                     admin:categories
       moderator   → moderators, role:moderator, moderator:<uuid>,
                     admin:categories
       super_admin → super_admins, role:super_admin,
                     admins, role:admin, admin:<uuid>,
                     admin:categories, super_admin:<uuid>

   Every emitter here targets those exact rooms, so
   `emitToAdmin(io, uuid, …)` from a controller reaches the
   same socket the client joined in server.js — no drift.

   FIXES IN THIS REVISION (round 4 — category wiring)
   ---------------------------------------------------------
   • 🟢 ADDED: `wireSocketControllers(io, ...controllers)`.
     Bridges controllers that export `setIO` and
     `attachSocketHandlers` (e.g. adminCategoryController,
     superAdminCategoryController). Calls `setIO(io)` first
     (which handles any internal namespacing), then calls
     `attachSocketHandlers()` with NO argument so the
     handler installs on the SAME namespaced io the
     emitter uses. Previously the only path was two manual
     calls, which silently installed handlers on the root
     namespace when `SOCKET_NAMESPACE` was set.
   • 🟢 ADDED: `categoryRoom(id)` — returns `category:${uuid}`
     for valid UUID v4s, matching the controller convention.
   • 🟢 ADDED: `CATEGORY_TOPIC_ROOM` — alias of
     TOPIC_ROOMS.categories ("admin:categories") for
     readability at call sites.
   • 🟢 ADDED: `emitToRooms(io, rooms, event, payload, opts)`
     — the canonical union + optional global-fallback
     primitive used by the controllers. Uses `io.except()`
     when available so clients subscribed to multiple rooms
     receive exactly one emit when `alsoGlobal: true`.
   • 🟢 ADDED: `emitToCategory`, `emitToCategories`,
     `emitToCategoryTopic` — convenience wrappers built on
     `emitToRooms`.
   • 🟢 ADDED: `_resetWiredControllers()` — re-wire the same
     controller instance in tests.
   • 🟢 `_resetForTests()` also resets wired-controller state.

   PRESERVED FROM ROUND 3
   ---------------------------------------------------------
   • setSocketIO / attachSocketIO / getSocketIO
   • isAllowedSocketOrigin / resolveSocketOrigin
   • requireSocketRole / requireSocketRoleForEvent
   • getRooms / joinRooms / getActor / onConnection
   • emitToSeller / Admin / Moderator / SuperAdmin / Role /
     Identity / broadcastToAllStaff

   EXPORTS
   ---------------------------------------------------------
   Origin helpers
     isAllowedSocketOrigin(origin)  → boolean
     resolveSocketOrigin(origin, cb) — Socket.IO cors callback
     FRONTEND_ORIGINS

   Config builder
     buildSocketCorsOptions()       — one source of truth

   Lifecycle
     attachSocketIO(httpServer, io) — attaches session + optional
                                      connection hook to an
                                      EXISTING io (idempotent)
     getSocketIO([httpServer])      — returns io or null
     setSocketIO(io)                — populates module cache
     wireSocketControllers(io, ...controllers)
                                    — bridge to category (or any)
                                      controllers that export
                                      setIO / attachSocketHandlers

   Role-aware rooms
     SOCKET_ROLES / ROLE_ROOMS / LEGACY_ROOMS / TOPIC_ROOMS
     CATEGORY_TOPIC_ROOM
     getRooms(identity)              → string[]
     joinRooms(socket, identity)     → Promise<string[]>
     getActor(socket)                → { kind, id, … }
     onConnection(socket)            — optional connection hook
     requireSocketRole(...roles)     — middleware only
     requireSocketRoleForEvent(socket, ...roles)(handler)
                                     — per-event guard

   Category helpers
     categoryRoom(id)                → "category:<uuid>" | null
     emitToRooms(io, rooms, event, payload, opts)
     emitToCategory(io, categoryId, event, payload)
     emitToCategories(io, categoryIds, event, payload, opts)
     emitToCategoryTopic(io, event, payload)

   Emitters
     emitToSeller / Admin / Moderator / SuperAdmin / Role /
     Identity / broadcastToAllStaff

   Test / diagnostic helpers
     extractBearerToken / safeNormalizeId
     _resetForTests / _resetWiredControllers
========================================================= */

const { sessionMiddleware } = require("./session");

/* =========================================================
   ENVIRONMENT
========================================================= */

const NODE_ENV = process.env.NODE_ENV || "development";
const IS_PRODUCTION = NODE_ENV === "production";

const RAW_FRONTEND_URL = process.env.FRONTEND_URL || "http://localhost:5173";
const FRONTEND_ORIGINS = String(RAW_FRONTEND_URL)
    .split(",")
    .map((v) => v.trim().replace(/\/+$/, "").toLowerCase())
    .filter(Boolean);

if (!IS_PRODUCTION && !FRONTEND_ORIGINS.includes("http://localhost:5173")) {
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
   ROLE CONSTANTS  (must mirror src/server.js)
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

const LEGACY_ROOMS = Object.freeze({
    seller: "sellers",
    admin: "admins",
    moderator: "moderators",
    super_admin: "super_admins",
});

/* Canonical topic rooms. Controllers emit here; staff
   sockets join here. Keep in sync with server.js. */
const TOPIC_ROOMS = Object.freeze({
    categories: "admin:categories",
});

/* Convenience alias so call sites don't reach into a nested
   object. Same value as TOPIC_ROOMS.categories. */
const CATEGORY_TOPIC_ROOM = TOPIC_ROOMS.categories;

const UUID_V4_PATTERN =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/* =========================================================
   PRIVATE NETWORK DETECTION (dev only)
========================================================= */

const IPV4_LITERAL = /^\d{1,3}(\.\d{1,3}){3}$/;

function isPrivateNetworkOrigin(origin) {
    if (!origin) return false;
    try {
        const { hostname } = new URL(origin);
        const host = hostname.toLowerCase();
        if (host === "localhost" || host === "127.0.0.1" || host === "::1") return true;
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
    const safe = String(origin || "").replace(/[\r\n\t]/g, " ").slice(0, 200);
    // eslint-disable-next-line no-console
    console.warn(`[SOCKET_CORS] Blocked origin: ${safe}`);
}

/* =========================================================
   ORIGIN RESOLUTION
========================================================= */

function isAllowedSocketOrigin(origin) {
    if (!origin) return true;
    const normalized = String(origin).trim().replace(/\/+$/, "").toLowerCase();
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
        exposedHeaders: ["Content-Length", "X-Total-Count", "X-Request-Id"],
        maxAge: 86400,
    };
}

/* =========================================================
   ID / TOKEN HELPERS
========================================================= */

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

/**
 * Extract a Bearer token from a Socket.IO handshake.
 * Looks first at `handshake.auth.token` (client `auth`
 * payload), then at the `Authorization` header.
 */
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

/* =========================================================
   ROOM HELPERS
   ---------------------------------------------------------
   Mirrors `joinIdentityRooms()` in src/server.js. If you
   change room names in one place, change them here too.
========================================================= */

function getRooms(identity) {
    if (!identity || typeof identity !== "object") return [];
    const kind = identity.kind;
    const id = safeNormalizeId(identity.id);

    const rooms = [];

    switch (kind) {
        case SOCKET_ROLES.SELLER:
            rooms.push(LEGACY_ROOMS.seller);
            rooms.push(ROLE_ROOMS.seller);
            rooms.push(TOPIC_ROOMS.categories);
            if (id) rooms.push(`seller:${id}`);
            break;

        case SOCKET_ROLES.ADMIN:
            rooms.push(LEGACY_ROOMS.admin);
            rooms.push(ROLE_ROOMS.admin);
            rooms.push(TOPIC_ROOMS.categories);
            if (id) rooms.push(`admin:${id}`);
            break;

        case SOCKET_ROLES.MODERATOR:
            rooms.push(LEGACY_ROOMS.moderator);
            rooms.push(ROLE_ROOMS.moderator);
            rooms.push(TOPIC_ROOMS.categories);
            if (id) rooms.push(`moderator:${id}`);
            break;

        case SOCKET_ROLES.SUPER_ADMIN:
            rooms.push(LEGACY_ROOMS.super_admin);
            rooms.push(ROLE_ROOMS.super_admin);
            // Superset of admin so staff-wide emits reach super-admins.
            rooms.push(LEGACY_ROOMS.admin);
            rooms.push(ROLE_ROOMS.admin);
            rooms.push(TOPIC_ROOMS.categories);
            if (id) rooms.push(`super_admin:${id}`);
            break;

        default:
            // Guest — no persistent room.
            break;
    }

    return rooms;
}

async function joinRooms(socket, identity) {
    if (!socket || typeof socket.join !== "function") return [];
    const actor = identity || socket?.data?.identity || socket?.identity;
    const rooms = getRooms(actor);
    for (const room of rooms) {
        try {
            await socket.join(room);
        } catch {
            /* joining should never throw for a valid room name */
        }
    }
    return rooms;
}

/**
 * Resolve the identity attached to a socket by server.js.
 * Prefers `socket.identity`, falls back to
 * `socket.data.identity`, then a guest identity.
 */
function getActor(socket) {
    const identity =
        socket?.identity ||
        socket?.data?.identity ||
        socket?.data?.actor ||
        null;

    if (identity && typeof identity === "object" && identity.kind) {
        return identity;
    }

    return {
        kind: SOCKET_ROLES.GUEST,
        id: null,
        name: "Guest",
        email: null,
        role: "GUEST",
    };
}

/**
 * Build the per-category room name used by the admin and
 * super-admin category controllers. Must stay in sync with
 * `categoryRoom()` in those controllers.
 *
 *   categoryRoom("<uuid-v4>")  →  "category:<uuid-v4>"
 *   categoryRoom("not-a-uuid") →  null
 */
function categoryRoom(id) {
    if (typeof id !== "string") return null;
    const clean = id.trim().toLowerCase();
    if (!UUID_V4_PATTERN.test(clean)) return null;
    return `category:${clean}`;
}

/* =========================================================
   CONNECTION HOOK
   ---------------------------------------------------------
   Optional helper for custom namespaces / scripts that
   build their own `io`. In src/server.js the connection
   handler is defined inline and does this itself, so
   `attachSocketIO()` will NOT add this hook when a
   connection handler already exists.
========================================================= */

async function onConnection(socket) {
    const identity = getActor(socket);

    let rooms = [];
    try {
        rooms = await joinRooms(socket, identity);
    } catch (err) {
        // eslint-disable-next-line no-console
        console.warn("[SOCKET_CONNECTION] joinRooms failed", {
            kind: identity.kind,
            id: identity.id,
            error_message: err?.message || String(err),
        });
    }

    try {
        socket.emit("identity:joined", {
            success: true,
            socketId: socket.id,
            id: identity.id,
            name: identity.name,
            email: identity.email,
            role: identity.role,
            kind: identity.kind,
            rooms,
            authenticated: Boolean(socket.data?.authenticated),
            ts: new Date().toISOString(),
        });
    } catch {
        /* client may disconnect mid-emit */
    }
}

/* =========================================================
   EVENT-LEVEL ROLE GUARDS
   ---------------------------------------------------------
   `requireSocketRole(...)` is MIDDLEWARE ONLY. Use it with
   io.use(...) or io.of("/ns").use(...):

       io.of("/admin").use(requireSocketRole("admin", "super_admin"));

   Socket.IO v4 does NOT pass the socket to event handlers,
   so a per-event guard must capture the socket at
   registration time:

       socket.on(
         "category:update",
         requireSocketRoleForEvent(socket, "admin", "super_admin")(
             async (payload) => { … }
         )
       );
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
        const identity = getActor(socket);
        if (identity && set.has(identity.kind)) return next();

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
            const identity = getActor(socket);
            if (!identity || !set.has(identity.kind)) {
                try {
                    if (socket && typeof socket.emit === "function") {
                        socket.emit("error", {
                            code: "SOCKET_FORBIDDEN",
                            required: [...set],
                        });
                    }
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
   AUTH MIDDLEWARE (compatibility shim)
   ---------------------------------------------------------
   src/server.js owns the real `authenticateSocket` (it
   knows the JWT audiences, moderator session layout,
   seller display lookup, etc.). This export exists only
   as a marker so `attachSocketIO()` can detect whether a
   real auth layer has been installed.

   It is a NO-OP: any invocation forwards with `next()`.
   That way custom scripts that wire `attachSocketIO()`
   without installing auth themselves still connect
   successfully (matching prior behaviour), while
   server.js keeps its strict auth in place.
========================================================= */

function socketAuthMiddleware(_socket, next) {
    return next();
}

/* =========================================================
   MODULE-LEVEL IO CACHE
   ---------------------------------------------------------
   Two entry points populate it:
     • setSocketIO(io)        — lightweight, no wiring
     • attachSocketIO(…, io)  — full wiring (idempotent)
========================================================= */

let _cachedIO = null;
let _attachedIOs = new WeakSet();
let _wiredControllers = new WeakSet();
let _sessionWarningEmitted = false;

function _mirrorToServer(httpServer, io) {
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

/**
 * Populate the module-level cache so `getSocketIO()` (with
 * or without an argument) returns the live io.
 *
 * Does NOT install middleware, an auth layer, or a
 * connection hook. Use `attachSocketIO()` if you want the
 * full wiring.
 *
 * Returns the io instance when it looks valid, otherwise
 * `null` (so callers can `if (setSocketIO(io)) …`).
 */
function setSocketIO(io) {
    if (io && typeof io.emit === "function" && typeof io.to === "function") {
        _cachedIO = io;
        return io;
    }
    _cachedIO = null;
    return null;
}

/* =========================================================
   CONTROLLER BRIDGE
   ---------------------------------------------------------
   Controllers (adminCategoryController,
   superAdminCategoryController, and any future controller
   with the same contract) export:

       setIO(io)                    → returns the io (namespaced)
       attachSocketHandlers([io])   → installs subscribe/ping handlers

   `setIO` may internally wrap `io.of(SOCKET_NAMESPACE)`.
   Calling `attachSocketHandlers(rootIo)` AFTER `setIO(rootIo)`
   would install handlers on the root namespace, not on the
   namespace the emitter uses — a silent bug. This helper
   calls `setIO` first, then `attachSocketHandlers()` with
   NO argument so it inherits the namespaced io.
========================================================= */

function wireSocketControllers(io, ...controllers) {
    if (!io || typeof io.emit !== "function") {
        return {
            ok: false,
            reason: "invalid_io",
            wired: [],
            skipped: controllers.filter(Boolean).length,
        };
    }

    const wired = [];
    const skipped = [];

    for (const controller of controllers) {
        if (!controller || typeof controller !== "object") {
            skipped.push({ reason: "invalid_controller" });
            continue;
        }
        if (_wiredControllers.has(controller)) {
            skipped.push({ reason: "already_wired" });
            continue;
        }

        const entry = {
            name:
                (controller.constructor && controller.constructor.name) ||
                "<anonymous>",
            setIO: false,
            attachSocketHandlers: false,
            errors: [],
        };

        /* 1. setIO first — this may internally namespace. */
        if (typeof controller.setIO === "function") {
            try {
                const result = controller.setIO(io);
                entry.setIO = Boolean(result);
            } catch (err) {
                entry.errors.push({
                    phase: "setIO",
                    message: err?.message || String(err),
                });
            }
        }

        /* 2. attachSocketHandlers with NO arg — inherits the
              namespaced io from step 1. */
        if (typeof controller.attachSocketHandlers === "function") {
            try {
                entry.attachSocketHandlers = Boolean(
                    controller.attachSocketHandlers()
                );
            } catch (err) {
                entry.errors.push({
                    phase: "attachSocketHandlers",
                    message: err?.message || String(err),
                });
            }
        }

        _wiredControllers.add(controller);
        wired.push(entry);
    }

    return {
        ok: wired.length > 0,
        wired,
        skipped,
    };
}

/* =========================================================
   ATTACH SHARED MIDDLEWARE TO AN EXISTING io INSTANCE
   ---------------------------------------------------------
   ORDER (critical):
     1. io.engine.use(sessionMiddleware)
          → needed so `socket.request.session` is populated
            for moderator (cookie) connections.
     2. Do NOT install auth here — server.js already calls
        `io.use(authenticateSocket)` before this helper
        runs. A second auth layer would double-verify
        every handshake.
     3. io.on("connection", onConnection) — fallback only.
        Only attached when nobody else has registered a
        connection handler (server.js does, so this is
        skipped in production).
     4. io.engine.on("connection_error", …) — rate-limited
        diagnostic logger.

   Never creates an `io` instance. Idempotent.
========================================================= */

function attachSocketIO(httpServer, ioInstance) {
    if (!httpServer || typeof httpServer.on !== "function") {
        throw new TypeError(
            "[attachSocketIO] httpServer is required and must be an http.Server."
        );
    }
    if (!ioInstance || typeof ioInstance.use !== "function") {
        throw new TypeError(
            "[attachSocketIO] ioInstance is required. " +
                "Create it with `new Server(httpServer, …)` in server.js first."
        );
    }

    // Idempotency — a second call is a no-op (but still
    // mirrors the io onto httpServer so getSocketIO(server)
    // keeps working if the server object was recreated).
    if (_attachedIOs.has(ioInstance)) {
        _mirrorToServer(httpServer, ioInstance);
        setSocketIO(ioInstance);
        return ioInstance;
    }

    /* 1. Share Express session with the Engine.IO handshake. */
    try {
        ioInstance.engine.use(sessionMiddleware);
    } catch (err) {
        throw new Error(
            "[attachSocketIO] sessionMiddleware could not be attached. " +
                "Ensure initializeSessionStore() ran BEFORE attachSocketIO(). " +
                `Underlying: ${err?.message || err}`
        );
    }

    /* 2. Auth is NOT installed here. server.js owns it. */

    /* 2b. Warn (once) if it looks like no auth middleware
           has been installed yet — the caller probably
           forgot `io.use(authenticateSocket)` before
           calling us. This is diagnostic only. */
    try {
        const hasConnectionHandler =
            typeof ioInstance.listeners === "function" &&
            ioInstance.listeners("connection").length > 0;

        if (!_sessionWarningEmitted && !hasConnectionHandler) {
            _sessionWarningEmitted = true;
            // eslint-disable-next-line no-console
            console.warn(
                "[attachSocketIO] No connection handler or auth middleware detected. " +
                    "If this is src/server.js, verify io.use(authenticateSocket) " +
                    "runs BEFORE attachSocketIO()."
            );
        }
    } catch {
        /* diagnostic only — never fatal */
    }

    /* 3. Only attach a fallback connection hook if nobody
          else has already registered one. */
    try {
        const hasConnectionHandler =
            typeof ioInstance.listeners === "function" &&
            ioInstance.listeners("connection").length > 0;
        if (!hasConnectionHandler) {
            ioInstance.on("connection", onConnection);
        }
    } catch {
        /* listeners() may not exist on very old Socket.IO versions */
    }

    /* 4. Rate-limited connection_error logger. */
    let lastErrorLog = 0;
    const onConnErr = (err) => {
        const now = Date.now();
        if (now - lastErrorLog < 1000) return;
        lastErrorLog = now;
        // eslint-disable-next-line no-console
        console.error("[SOCKET_CONNECTION_ERROR]", {
            code: err?.code,
            message: err?.message,
            context: err?.context,
        });
    };
    try {
        ioInstance.engine.on("connection_error", onConnErr);
    } catch {
        /* some Socket.IO versions expose this differently */
    }

    _attachedIOs.add(ioInstance);
    _mirrorToServer(httpServer, ioInstance);
    setSocketIO(ioInstance);

    return ioInstance;
}

/* =========================================================
   GET EXISTING io
   ---------------------------------------------------------
   Resolution order:
     1. Module-level cache (populated by setSocketIO /
        attachSocketIO).
     2. httpServer._io (mirrored by both helpers).
     3. null.
========================================================= */

function getSocketIO(httpServer) {
    if (_cachedIO && typeof _cachedIO.emit === "function") {
        return _cachedIO;
    }

    if (!httpServer) return null;

    try {
        const io = httpServer._io;
        if (io && typeof io.emit === "function") return io;
    } catch {
        /* ignore */
    }

    return null;
}

/* =========================================================
   EMIT PRIMITIVES
   ---------------------------------------------------------
   All emits are safe to call before any client has
   connected — Socket.IO silently drops emits to empty
   rooms. Return `true` when dispatched, `false` when the
   input was invalid.

   `emitToRooms` is the union + optional global-fallback
   primitive. When `alsoGlobal` is true, every socket in
   the process receives exactly one emit:

       io.to(rooms).emit(...)      // sockets in ANY of `rooms`
       io.except(rooms).emit(...)  // sockets in NONE of `rooms`

   Socket.IO's `to([...])` de-duplicates per socket, so a
   socket joined to multiple target rooms still receives
   only one message.
========================================================= */

function emitToRooms(io, rooms, event, payload, options = {}) {
    if (!io || typeof io.emit !== "function") return false;
    if (typeof event !== "string" || !event) return false;

    const roomList = Array.isArray(rooms)
        ? rooms.filter((r) => typeof r === "string" && r)
        : typeof rooms === "string" && rooms
        ? [rooms]
        : [];

    if (roomList.length === 0) return false;

    const alsoGlobal = Boolean(options.alsoGlobal);

    try {
        if (typeof io.to === "function") {
            io.to(roomList).emit(event, payload);

            if (alsoGlobal) {
                if (typeof io.except === "function") {
                    io.except(roomList).emit(event, payload);
                } else if (typeof io.emit === "function") {
                    // Very old Socket.IO — accept possible
                    // double-delivery rather than drop.
                    io.emit(event, payload);
                }
            }
        } else {
            io.emit(event, payload);
        }
        return true;
    } catch {
        return false;
    }
}

function emitToCategory(io, categoryId, event, payload) {
    const room = categoryRoom(categoryId);
    if (!room) return false;
    return emitToRooms(io, [room], event, payload);
}

function emitToCategories(io, categoryIds, event, payload, options = {}) {
    if (!Array.isArray(categoryIds) || categoryIds.length === 0) return false;
    const rooms = [];
    for (const id of categoryIds) {
        const room = categoryRoom(id);
        if (room) rooms.push(room);
    }
    if (rooms.length === 0) return false;
    return emitToRooms(io, rooms, event, payload, options);
}

function emitToCategoryTopic(io, event, payload, options = {}) {
    return emitToRooms(io, [CATEGORY_TOPIC_ROOM], event, payload, options);
}

/* =========================================================
   EMITTERS (identity-targeted)
========================================================= */

function emitToSeller(io, sellerId, event, payload) {
    if (!io || typeof event !== "string" || !event) return false;
    const id = safeNormalizeId(sellerId);
    if (!id) return false;
    io.to(`seller:${id}`).emit(event, payload);
    return true;
}

function emitToAdmin(io, adminId, event, payload) {
    if (!io || typeof event !== "string" || !event) return false;
    const id = safeNormalizeId(adminId);
    if (!id) return false;
    io.to(`admin:${id}`).emit(event, payload);
    return true;
}

function emitToModerator(io, moderatorId, event, payload) {
    if (!io || typeof event !== "string" || !event) return false;
    const id = safeNormalizeId(moderatorId);
    if (!id) return false;
    io.to(`moderator:${id}`).emit(event, payload);
    return true;
}

function emitToSuperAdmin(io, superAdminId, event, payload) {
    if (!io || typeof event !== "string" || !event) return false;
    const id = safeNormalizeId(superAdminId);
    if (!id) return false;
    io.to(`super_admin:${id}`).emit(event, payload);
    return true;
}

function emitToRole(io, role, event, payload) {
    if (!io || typeof event !== "string" || !event) return false;
    const room = ROLE_ROOMS[role];
    if (!room) return false;
    io.to(room).emit(event, payload);
    return true;
}

/**
 * Route an emit to a specific identity by its { kind, id }.
 * Useful when the identity came out of `req.seller`,
 * `req.admin`, `req.moderator`, or `req.superAdmin`.
 *
 * Accepts either:
 *   { kind: "seller",        id: 42          }
 *   { kind: "admin",         id: "uuid…"     }
 *   { kind: "moderator",     id: "uuid…"     }
 *   { kind: "super_admin",   id: "uuid…"     }
 *   { type: "admin",         uuid: "uuid…"   }
 *   { kind: "admin",         userId: 7       }
 */
function emitToIdentity(io, identity, event, payload) {
    if (!io || !identity || typeof identity !== "object") return false;
    const kind = identity.kind || identity.type || null;
    const id =
        safeNormalizeId(identity.id) ||
        safeNormalizeId(identity.uuid) ||
        safeNormalizeId(identity.userId);

    if (!kind || !id) return false;

    switch (kind) {
        case SOCKET_ROLES.SELLER:
            return emitToSeller(io, id, event, payload);
        case SOCKET_ROLES.ADMIN:
            return emitToAdmin(io, id, event, payload);
        case SOCKET_ROLES.MODERATOR:
            return emitToModerator(io, id, event, payload);
        case SOCKET_ROLES.SUPER_ADMIN:
            return emitToSuperAdmin(io, id, event, payload);
        default:
            return false;
    }
}

/**
 * Broadcast to every staff dashboard (admins, moderators,
 * super-admins). Sellers are intentionally excluded — this
 * is for internal ops notifications only.
 */
function broadcastToAllStaff(io, event, payload) {
    if (!io || typeof event !== "string" || !event) return false;
    io.to(ROLE_ROOMS.admin)
        .to(ROLE_ROOMS.moderator)
        .to(ROLE_ROOMS.super_admin)
        .emit(event, payload);
    return true;
}

/* =========================================================
   TEST HELPERS
========================================================= */

/**
 * Clear module-level caches between tests.
 *
 * WeakSets (`_attachedIOs`, `_wiredControllers`) are
 * re-instantiated rather than `.clear()`'d, since WeakSet
 * has no clear method. If a test needs to re-attach to the
 * SAME io instance, use `_resetForTests({ resetAttachedIOs: true })`.
 */
function _resetForTests(options = {}) {
    _cachedIO = null;
    _sessionWarningEmitted = false;
    _wiredControllers = new WeakSet();

    if (options && options.resetAttachedIOs) {
        _attachedIOs = new WeakSet();
    }
    return true;
}

/**
 * Re-enable wiring for the same controller instances —
 * useful when a test needs to assert the wiring path
 * multiple times.
 */
function _resetWiredControllers() {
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

    /* Lifecycle */
    attachSocketIO,
    getSocketIO,
    setSocketIO,
    wireSocketControllers,

    /* Role-aware rooms */
    SOCKET_ROLES,
    ROLE_ROOMS,
    LEGACY_ROOMS,
    TOPIC_ROOMS,
    CATEGORY_TOPIC_ROOM,
    getRooms,
    joinRooms,
    getActor,
    onConnection,
    requireSocketRole,
    requireSocketRoleForEvent,
    socketAuthMiddleware,

    /* Category helpers */
    categoryRoom,
    emitToRooms,
    emitToCategory,
    emitToCategories,
    emitToCategoryTopic,

    /* Identity emitters */
    emitToSeller,
    emitToAdmin,
    emitToModerator,
    emitToSuperAdmin,
    emitToRole,
    emitToIdentity,
    broadcastToAllStaff,

    /* Test / diagnostic helpers */
    extractBearerToken,
    safeNormalizeId,
    _resetForTests,
    _resetWiredControllers,
};