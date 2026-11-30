"use strict";

/* =========================================================
   SJR CROWNIA
   SUPER ADMIN CATEGORY INPUT VALIDATION + RATE LIMIT

   FILE:
   src/middleware/super_admin/validateSuperAdminCategoryInput.js

   RESPONSIBILITY
   ---------------------------------------------------------
   • Enforce Content-Type: application/json on write routes
   • Validate :id as a UUID v4
   • Validate category create body
   • Validate category update body
   • Validate category reorder body
   • Validate category bulk-restore body        🆕 r7
   • Validate list query parameters (with bounds + enum)
   • Validate admin action params (restore/unlock/lock/...)
   • Validate hard-delete body (reason required)
   • Reject unknown body / query fields
   • Light per-admin rate limiter (re-exported from the
     canonical rate-limit store)

   FIXES IN THIS REVISION (round 7)
   ---------------------------------------------------------
   • 🆕 ADDED: `validateBulkRestoreBody` — validates
     `{ ids: [...] }` for `POST /super-admin/categories/bulk-restore`
     (service rev 3 `bulkRestore`). Enforces non-empty array,
     max 200 entries, UUID v4, no duplicates, no unknown
     fields.

   • 🔴 FIX (`checkName` control chars): super-admin now
     matches admin middleware rev 4 — rejects control
     characters (`\x00`–`\x08`, `\x0B`, `\x0C`,
     `\x0E`–`\x1F`, `\x7F`). Previously allowed through,
     risking log/renderer corruption.

   • 🔴 FIX (`checkName` name regex): super-admin now
     validates against `SAFE_NAME_REGEX`, matching the
     admin middleware. Emoji and `<>` were previously
     allowed.

   • 🔴 FIX (`lock` action): added to
     `ALLOWED_ADMIN_ACTIONS`. State diagram gives
     admin/superAdmin full lock control. Moderator rev 3
     added `lock` as admin-only — super-admin should
     recognize it too.

   • 🔴 FIX (cascade validation): `validateAdminActionParams`
     now validates `?cascade` for `deactivate` (boolean)
     and strips it from `req.query` for every other action
     (dev-mode warning). Parity with moderator rev 3.

   • 🔴 FIX (bucket key collision): `resolveAdminBucketKey`
     now uses distinct prefixes per principal type
     (`sa:`, `admin:`, `user:`, `mod:`) instead of
     collapsing every principal to `sa:`. Prevents
     cross-contaminating rate-limit buckets when
     `admin.id === superAdmin.id` in dev fixtures.

   • 🆕 ADDED: `AUTH_PREREQUISITE` documentation constant
     — makes the required prior auth gate explicit.

   • 🆕 ADDED: `LIMITS.bulkRestore = { max: 200 }`.

   • 🆕 ADDED: `ALLOWED_SORT_COLUMNS` documentation now
     notes case-sensitivity (mixed camelCase + lowercase).

   • 🆕 ADDED: `SERVICE_CONTRACT` documentation constant —
     lists body fields this middleware accepts that
     `categoryService.updateCategory` will reject.
     Controllers must route them to dedicated endpoints.

   PRESERVED FROM ROUND 6
   ---------------------------------------------------------
   • `sortBy` / `sortOrder` acceptance + strict allow-list.
   • `active`/`isActive` → `status` translation with
     conflict detection.
   • `locked`/`isLocked` → single `locked` key.
   • `parentId="null"` → JS null (root filter);
     `parentId=""` → dropped.
   • Defensive `req.query` try/catch for Express 5.
   • `makeMemoryStore` / `makeRateLimiter` canonical
     loading with fallback.
   • Rate-limiter header set + LRU + maxBuckets.
   • `request_id` echo in every 4xx.
   • Level bounds via `CATEGORY_LEVEL_MIN/MAX`.
   • Admin-action canonicalisation; query `action`
     stripped.
   • Empty-body check strips `undefined` keys.
   • Logger `JSON.stringify` circular guard.
   • `createSuperAdminCategoryRateLimiter` factory.

   AUTH PREREQUISITE
   ---------------------------------------------------------
   Every route using this middleware MUST first pass
   through an auth gate that sets:

     req.authUserId        (integer > 0)
     req.isAdmin           (true)
     req.isSuperAdmin      (true)
     req.authRole          ("SUPERADMIN" | "SUPER_ADMIN")

   This middleware does NOT verify authorization. It trusts
   the upstream gate. Service rev 3 forwards `isAdmin` /
   `role` to the model's auth layer, which will reject
   anything else with 403.

   SERVICE CONTRACT NOTE
   ---------------------------------------------------------
   `CREATE_ALLOWED_FIELDS` and `UPDATE_ALLOWED_FIELDS`
   intentionally permit `parentId`, `level`, `isActive`,
   `isLocked`. The controller MUST dispatch them:

     parentId  → (no service rev 3 method — needs a
                  `moveCategory` addition)
     level     → rejected by service (calculated from parent)
     isActive  → activateCategory / deactivateCategory
     isLocked  → lockCategory / unlockCategory
                  (or Category.lockById / unlockById from
                  model rev 3)

   This middleware keeps them in the allowlist so the
   super-admin's full-control contract (state diagram) is
   expressible once the service grows the endpoints.

   HARD-DELETE REASON
   ---------------------------------------------------------
   Service rev 3 treats `reason` as optional. This
   middleware REQUIRES it — super-admin destructive
   operations are audited. If a future caller needs
   optional reason, route to the admin endpoint instead.
========================================================= */

/* =========================================================
   RATE LIMITER PRIMITIVES — SINGLE SOURCE OF TRUTH
========================================================= */

let canonicalMakeMemoryStore = null;
let canonicalMakeRateLimiter = null;
let canonicalNormalizeIp = null;
let canonicalResolveClientIp = null;

try {
    const mod = require("../../validators/super_admin/rateLimitStore");
    if (mod && typeof mod.makeMemoryStore === "function") {
        canonicalMakeMemoryStore = mod.makeMemoryStore;
    }
} catch {
    /* fall through to minimal */
}

const CANONICAL_RATE_LIMITER_PATHS = [
    "../admin/validateAdminCategoryInput",
    "../admin/rateLimiter",
    "../../admin/rateLimiter",
];

for (const p of CANONICAL_RATE_LIMITER_PATHS) {
    try {
        const mod = require(p);
        if (!mod || typeof mod !== "object") continue;
        if (
            !canonicalMakeRateLimiter &&
            typeof mod.makeRateLimiter === "function"
        ) {
            canonicalMakeRateLimiter = mod.makeRateLimiter;
        }
        if (
            !canonicalNormalizeIp &&
            typeof mod.normalizeIp === "function"
        ) {
            canonicalNormalizeIp = mod.normalizeIp;
        }
        if (
            !canonicalResolveClientIp &&
            typeof mod.resolveClientIp === "function"
        ) {
            canonicalResolveClientIp = mod.resolveClientIp;
        }
        if (
            !canonicalMakeMemoryStore &&
            typeof mod.makeMemoryStore === "function"
        ) {
            canonicalMakeMemoryStore = mod.makeMemoryStore;
        }
        if (
            canonicalMakeRateLimiter &&
            canonicalNormalizeIp &&
            canonicalResolveClientIp
        ) {
            break;
        }
    } catch {
        /* try next path */
    }
}

function minimalMakeMemoryStore() {
    const map = new Map();
    return {
        get: (k) => map.get(k),
        has: (k) => map.has(k),
        set: (k, v) => map.set(k, v),
        delete: (k) => map.delete(k),
        reset: () => map.clear(),
        keys: () => map.keys(),
        entries: () => map.entries(),
        size: () => map.size,
        stats: () => ({ size: map.size }),
        stop: () => map.clear(),
        stopSweep: () => {},
        [Symbol.iterator]: () => map.entries(),
    };
}

const makeMemoryStore = canonicalMakeMemoryStore || minimalMakeMemoryStore;

function minimalMakeRateLimiter(options = {}) {
    const windowMs =
        Number.isFinite(options.windowMs) && options.windowMs > 0
            ? Math.trunc(options.windowMs)
            : 60 * 1000;
    const max =
        Number.isFinite(options.max) && options.max > 0
            ? Math.trunc(options.max)
            : 60;
    const maxBuckets =
        Number.isFinite(options.maxBuckets) && options.maxBuckets > 0
            ? Math.trunc(options.maxBuckets)
            : 50000;
    const store =
        options.store && typeof options.store.get === "function"
            ? options.store
            : minimalMakeMemoryStore();
    const keyGenerator =
        typeof options.keyGenerator === "function"
            ? options.keyGenerator
            : (req) => `default:${req?.ip || "unknown"}`;

    function evictOldestIfNeeded() {
        if (typeof store.size !== "function") return;
        while (store.size() > maxBuckets) {
            if (typeof store.keys !== "function") break;
            const oldest = store.keys().next().value;
            if (oldest === undefined) break;
            store.delete(oldest);
        }
    }

    function middleware(req, res, next) {
        const key = keyGenerator(req);
        const now = Date.now();
        let entry = store.get(key);
        if (!entry || typeof entry.resetAt !== "number" || entry.resetAt <= now) {
            entry = { count: 0, resetAt: now + windowMs, createdAt: now };
            store.set(key, entry);
        } else {
            store.delete(key);
            store.set(key, entry);
        }
        entry.count += 1;
        evictOldestIfNeeded();

        const remaining = Math.max(0, max - entry.count);
        const resetSec = Math.max(0, Math.ceil((entry.resetAt - now) / 1000));

        if (typeof res.set === "function") {
            res.set("X-RateLimit-Limit", String(max));
            res.set("X-RateLimit-Remaining", String(remaining));
            res.set("X-RateLimit-Reset", String(resetSec));
        }

        if (entry.count > max) {
            if (typeof res.set === "function") {
                res.set("Retry-After", String(resetSec));
                res.set(
                    "Cache-Control",
                    "no-store, no-cache, must-revalidate, private"
                );
            }
            const payload = {
                success: false,
                code: "SUPER_ADMIN_RATE_LIMITED",
                message: "Too many requests. Please try again later.",
                retry_after_seconds: resetSec,
            };
            if (req && req.id) {
                payload.request_id = String(req.id).slice(0, 128);
            }
            return res.status(429).json(payload);
        }
        return next();
    }

    middleware.stop = () => {
        if (typeof store.stop === "function") store.stop();
    };
    return middleware;
}

const makeRateLimiter = canonicalMakeRateLimiter || minimalMakeRateLimiter;

function fallbackNormalizeIp(value) {
    if (value === null || value === undefined) return null;
    const raw = String(value).trim();
    if (!raw) return null;
    const first = raw.split(",")[0].trim();
    if (!first) return null;
    let ip =
        first.startsWith("[") && first.endsWith("]")
            ? first.slice(1, -1)
            : first;
    const pct = ip.indexOf("%");
    if (pct !== -1) ip = ip.slice(0, pct);
    return ip.startsWith("::ffff:") ? ip.slice(7) : ip;
}

const normalizeIp = canonicalNormalizeIp || fallbackNormalizeIp;

function fallbackResolveClientIp(req) {
    if (!req) return "unknown";
    const a = normalizeIp(req.ip);
    if (a) return a;
    const b = normalizeIp(req.socket?.remoteAddress);
    if (b) return b;
    const trustProxy =
        typeof req.app?.get === "function"
            ? req.app.get("trust proxy")
            : false;
    if (trustProxy) {
        const c = normalizeIp(req.headers?.["x-forwarded-for"]);
        if (c) return c;
    }
    return "unknown";
}

const resolveClientIp = canonicalResolveClientIp || fallbackResolveClientIp;

/* =========================================================
   SHARED CATEGORY CONSTANTS (defensive — optional)
========================================================= */

let CATEGORY_LEVEL_MIN = 0;
let CATEGORY_LEVEL_MAX = 2;
let SAFE_NAME_REGEX =
    /^[A-Za-z0-9À-ÿ\u0100-\uFFFF][A-Za-z0-9À-ÿ\u0100-\uFFFF\s&'().,\-/]*$/;
try {
    const c = require("../../../constants/seller/category/categoryConstants");
    if (
        c &&
        c.CATEGORY_LEVELS &&
        Number.isInteger(c.CATEGORY_LEVELS.CATEGORY)
    ) {
        CATEGORY_LEVEL_MIN = c.CATEGORY_LEVELS.CATEGORY;
    }
    if (c && Number.isInteger(c.CATEGORY_MAX_LEVEL)) {
        CATEGORY_LEVEL_MAX = c.CATEGORY_MAX_LEVEL;
    }
    if (c && c.CATEGORY_NAME_REGEX instanceof RegExp) {
        SAFE_NAME_REGEX = c.CATEGORY_NAME_REGEX;
    }
} catch {
    /* keep defaults */
}

/* =========================================================
   CONSTANTS
========================================================= */

const UUID_V4 =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/* Control characters except tab (0x09), LF (0x0A), CR (0x0D). */
const CONTROL_CHARACTER_REGEX =
    /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

const BODY_METHODS = Object.freeze(["POST", "PUT", "PATCH"]);
const NO_BODY_METHODS = Object.freeze([
    "GET",
    "HEAD",
    "OPTIONS",
    "DELETE",
]);

const ALLOWED_CATEGORY_STATUS = Object.freeze([
    "active",
    "inactive",
    "locked",
    "deleted",
]);

/* 🔴 FIX: added "lock". State diagram gives admin/superAdmin
   full lock control; moderator rev 3 added lock/unlock/restore
   as admin-only — super-admin recognizes them all. */
const ALLOWED_ADMIN_ACTIONS = Object.freeze([
    "lock",
    "unlock",
    "restore",
    "activate",
    "deactivate",
    "hard-delete",
]);

/* Columns the client may request as `?sortBy=…`.
   Note: values are compared case-sensitively. Lowercase
   columns (`order`, `name`, `level`) must be sent
   lowercase; camelCase columns (`createdAt`, `updatedAt`)
   must be sent camelCase. */
const ALLOWED_SORT_COLUMNS = Object.freeze([
    "order",
    "createdAt",
    "updatedAt",
    "name",
    "level",
]);

const ALLOWED_SORT_ORDERS = Object.freeze(["asc", "desc"]);

/* 🆕 documentation constant — mirrors admin middleware rev 4. */
const AUTH_PREREQUISITE = Object.freeze({
    requiresAuthGate: true,
    setsOnRequest: [
        "authUserId",
        "isAdmin",
        "isSuperAdmin",
        "authRole",
    ],
    note:
        "Mount an auth middleware that sets req.authUserId, req.isAdmin, req.isSuperAdmin, req.authRole before this module's validators run.",
});

/* 🆕 documentation constant — controller-side routing contract. */
const SERVICE_CONTRACT = Object.freeze({
    createAllowedButServiceIgnored: ["isLocked", "level"],
    updateAllowedButServiceRejected: [
        "parentId",
        "level",
        "isLocked",
        "isActive",
    ],
    note:
        "The controller MUST route these fields to dedicated endpoints (activateCategory, deactivateCategory, lockCategory, unlockCategory, or a future moveCategory). Passing them through updateCategory() will surface CATEGORY_INVALID_LEVEL / CATEGORY_LOCKED / CATEGORY_PARENT_CHANGE_NOT_ALLOWED.",
});

/* =========================================================
   LIMITS
========================================================= */

const LIMITS = Object.freeze({
    name:        { min: 2, max: 150 },
    description: { min: 0, max: 2000 },
    image:       { min: 0, max: 500 },
    reason:      { min: 1, max: 500 },
    order:       { min: 0, max: 100000 },
    reorder:     { min: 1, max: 500 },

    /* 🆕 */
    bulkRestore: { max: 200 },

    list: {
        page:   { min: 1, max: 100000 },
        limit:  { min: 1, max: 200 },
        search: { min: 0, max: 180 },
        status: { max: 32 },
    },
});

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

const LOGGER_PREFIX = "[SUPER_ADMIN_CATEGORY_MW]";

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

/* =========================================================
   HELPERS
========================================================= */

function isPlainString(value) {
    return typeof value === "string";
}

function isPlainObject(value) {
    if (value === null || typeof value !== "object") return false;
    const proto = Object.getPrototypeOf(value);
    return proto === Object.prototype || proto === null;
}

function setNoStore(res) {
    if (typeof res?.set !== "function") return;
    res.set(
        "Cache-Control",
        "no-store, no-cache, must-revalidate, private"
    );
    res.set("Pragma", "no-cache");
    res.set("Expires", "0");
}

function withRequestId(payload, req) {
    if (req && req.id) {
        payload.request_id = String(req.id).slice(0, 128);
    }
    return payload;
}

function parseContentType(headerValue) {
    if (typeof headerValue !== "string") return "";
    return headerValue.split(";")[0].trim().toLowerCase();
}

function isJsonMediaType(headerValue) {
    const mediaType = parseContentType(headerValue);
    if (!mediaType) return false;
    if (mediaType === "application/json") return true;
    return mediaType.endsWith("+json");
}

function requestHasBody(req) {
    if (!req) return false;
    if (Number(req.headers?.["content-length"] || 0) > 0) return true;
    if (req.headers?.["transfer-encoding"]) return true;
    if (isPlainObject(req.body) && Object.keys(req.body).length > 0) {
        return true;
    }
    return false;
}

function parseStrictInt(raw) {
    if (raw === undefined || raw === null || raw === "") return null;
    const text = String(raw).trim();
    if (!/^[+-]?\d+$/.test(text)) return null;
    const n = Number(text);
    return Number.isSafeInteger(n) ? n : null;
}

function badRequest(res, code, message, req = null, extra = null) {
    setNoStore(res);
    const payload = { success: false, code, message };
    withRequestId(payload, req);
    if (extra && typeof extra === "object") {
        Object.assign(payload, extra);
    }
    return res.status(400).json(payload);
}

function unsupportedMediaType(res, message, req = null) {
    setNoStore(res);
    const payload = {
        success: false,
        code: "SUPER_ADMIN_UNSUPPORTED_MEDIA_TYPE",
        message,
    };
    withRequestId(payload, req);
    return res.status(415).json(payload);
}

/* =========================================================
   ADMIN BUCKET KEY
   ---------------------------------------------------------
   🔴 FIX: distinct prefixes per principal type. Previously
   every principal collapsed to `sa:<id>`, colliding buckets
   when admin.id === superAdmin.id in test fixtures.
========================================================= */

function resolveAdminBucketKey(req) {
    if (!req || typeof req !== "object") {
        return "ip:unknown";
    }

    if (typeof req.superAdminId === "string" && req.superAdminId) {
        return `sa:${req.superAdminId}`;
    }

    const candidates = [
        { name: "superAdmin", prefix: "sa" },
        { name: "admin", prefix: "admin" },
        { name: "user", prefix: "user" },
        { name: "moderator", prefix: "mod" },
    ];

    for (const { name, prefix } of candidates) {
        const principal = req[name];
        if (!principal || typeof principal !== "object") continue;

        if (typeof principal.uuid === "string" && principal.uuid) {
            return `${prefix}:${principal.uuid}`;
        }
        if (
            typeof principal.userId === "number" &&
            Number.isInteger(principal.userId) &&
            principal.userId > 0
        ) {
            return `${prefix}:${principal.userId}`;
        }
        if (typeof principal.id === "string" && principal.id) {
            return `${prefix}:${principal.id}`;
        }
        if (
            typeof principal.id === "number" &&
            Number.isInteger(principal.id) &&
            principal.id > 0
        ) {
            return `${prefix}:${principal.id}`;
        }
    }

    const ip = resolveClientIp(req);
    return ip === "unknown" ? "ip:unknown" : `ip:${ip}`;
}

/* =========================================================
   JSON BODY GUARD (method-aware)
========================================================= */

function requireJsonBody(req, res, next) {
    const method = String(req?.method || "").toUpperCase();

    if (NO_BODY_METHODS.includes(method)) {
        if (method === "DELETE" && requestHasBody(req)) {
            if (!isJsonMediaType(req.headers?.["content-type"])) {
                return unsupportedMediaType(
                    res,
                    "Content-Type must be application/json.",
                    req
                );
            }
        }
        if (req.body === undefined || req.body === null) {
            req.body = {};
        }
        setNoStore(res);
        return next();
    }

    if (!BODY_METHODS.includes(method)) {
        setNoStore(res);
        return next();
    }

    if (!isJsonMediaType(req.headers?.["content-type"])) {
        return unsupportedMediaType(
            res,
            "Content-Type must be application/json.",
            req
        );
    }

    if (req.body === undefined || req.body === null) {
        req.body = {};
    }

    if (!isPlainObject(req.body)) {
        return badRequest(
            res,
            "CATEGORY_INVALID_INPUT",
            "Request body must be a JSON object.",
            req
        );
    }

    setNoStore(res);
    return next();
}

/* =========================================================
   PARAM VALIDATION
========================================================= */

function validateSuperAdminCategoryIdParam(req, res, next) {
    const raw = req.params?.id;

    if (!isPlainString(raw)) {
        return badRequest(
            res,
            "CATEGORY_INVALID_ID",
            "Category id must be a valid UUID v4.",
            req
        );
    }

    const clean = raw.trim().toLowerCase();

    if (!UUID_V4.test(clean)) {
        return badRequest(
            res,
            "CATEGORY_INVALID_ID",
            "Category id must be a valid UUID v4.",
            req
        );
    }

    req.params.id = clean;

    return next();
}

/* =========================================================
   FIELD-LEVEL CHECKS
========================================================= */

/* 🔴 FIX: control character + name regex checks added
   (parity with admin middleware rev 4). */
function checkName(body, res, req = null) {
    if (!isPlainString(body.name)) {
        return badRequest(
            res,
            "CATEGORY_INVALID_INPUT",
            "name is required and must be a string.",
            req
        );
    }

    const name = body.name.trim();

    if (name.length < LIMITS.name.min) {
        return badRequest(
            res,
            "CATEGORY_INVALID_INPUT",
            `name must be at least ${LIMITS.name.min} characters.`,
            req
        );
    }

    if (name.length > LIMITS.name.max) {
        return badRequest(
            res,
            "CATEGORY_INVALID_INPUT",
            `name must be at most ${LIMITS.name.max} characters.`,
            req
        );
    }

    if (CONTROL_CHARACTER_REGEX.test(name)) {
        return badRequest(
            res,
            "CATEGORY_INVALID_INPUT",
            "name contains invalid control characters.",
            req
        );
    }

    if (!SAFE_NAME_REGEX.test(name)) {
        return badRequest(
            res,
            "CATEGORY_INVALID_INPUT",
            "name contains unsupported characters.",
            req
        );
    }

    body.name = name;
    return null;
}

function checkDescription(body, res, req = null) {
    if (body.description === undefined || body.description === null) {
        return null;
    }

    if (!isPlainString(body.description)) {
        return badRequest(
            res,
            "CATEGORY_INVALID_INPUT",
            "description must be a string.",
            req
        );
    }

    if (body.description.trim().length > LIMITS.description.max) {
        return badRequest(
            res,
            "CATEGORY_INVALID_INPUT",
            `description must be at most ${LIMITS.description.max} characters.`,
            req
        );
    }

    const clean = body.description.trim();
    body.description = clean.length === 0 ? null : clean;
    return null;
}

function checkImage(body, res, req = null) {
    if (body.image === undefined || body.image === null) {
        return null;
    }

    if (!isPlainString(body.image)) {
        return badRequest(
            res,
            "CATEGORY_INVALID_INPUT",
            "image must be a string.",
            req
        );
    }

    const clean = body.image.trim();

    if (clean.length === 0) {
        body.image = null;
        return null;
    }

    if (clean.length > LIMITS.image.max) {
        return badRequest(
            res,
            "CATEGORY_INVALID_INPUT",
            `image must be at most ${LIMITS.image.max} characters.`,
            req
        );
    }

    if (!/^(https?:\/\/[^\s]+|\/(?!\/)[^\s\\]+)$/i.test(clean)) {
        return badRequest(
            res,
            "CATEGORY_INVALID_INPUT",
            "image must be a valid HTTP/HTTPS URL or root-relative path.",
            req
        );
    }

    body.image = clean;
    return null;
}

function checkParentId(body, res, req = null) {
    if (body.parentId === undefined) {
        return null;
    }

    if (body.parentId === null || body.parentId === "") {
        body.parentId = null;
        return null;
    }

    if (!isPlainString(body.parentId)) {
        return badRequest(
            res,
            "CATEGORY_INVALID_INPUT",
            "parentId must be a valid UUID v4 or null.",
            req
        );
    }

    const clean = body.parentId.trim().toLowerCase();

    if (!UUID_V4.test(clean)) {
        return badRequest(
            res,
            "CATEGORY_INVALID_INPUT",
            "parentId must be a valid UUID v4 or null.",
            req
        );
    }

    const selfId =
        typeof req?.params?.id === "string"
            ? req.params.id.trim().toLowerCase()
            : null;

    if (selfId && selfId === clean) {
        return badRequest(
            res,
            "CATEGORY_INVALID_INPUT",
            "parentId cannot reference the category itself.",
            req
        );
    }

    body.parentId = clean;
    return null;
}

function checkBooleanField(body, res, field, req = null) {
    if (body[field] === undefined || body[field] === null) {
        return null;
    }

    const raw = body[field];

    if (typeof raw === "boolean") return null;

    if (typeof raw === "number") {
        if (raw === 1) { body[field] = true; return null; }
        if (raw === 0) { body[field] = false; return null; }
    }

    if (typeof raw === "string") {
        const lower = raw.trim().toLowerCase();
        if (lower === "true" || lower === "1")  { body[field] = true;  return null; }
        if (lower === "false" || lower === "0") { body[field] = false; return null; }
    }

    return badRequest(
        res,
        "CATEGORY_INVALID_INPUT",
        `${field} must be a boolean (true/false).`,
        req
    );
}

function checkLevel(body, res, req = null) {
    if (
        body.level === undefined ||
        body.level === null ||
        body.level === ""
    ) {
        return null;
    }

    if (
        typeof body.level !== "number" ||
        !Number.isInteger(body.level) ||
        body.level < CATEGORY_LEVEL_MIN ||
        body.level > CATEGORY_LEVEL_MAX
    ) {
        return badRequest(
            res,
            "CATEGORY_INVALID_INPUT",
            `level must be an integer between ${CATEGORY_LEVEL_MIN} and ${CATEGORY_LEVEL_MAX}.`,
            req
        );
    }

    return null;
}

/* =========================================================
   CREATE VALIDATOR
========================================================= */

const CREATE_ALLOWED_FIELDS = new Set([
    "name",
    "description",
    "image",
    "parentId",
    "level",
    "isActive",
    "isLocked",
]);

function validateCreateCategoryBody(req, res, next) {
    const body = isPlainObject(req.body) ? req.body : {};

    const extra = Object.keys(body).filter(
        (k) => !CREATE_ALLOWED_FIELDS.has(k)
    );
    if (extra.length > 0) {
        return badRequest(
            res,
            "CATEGORY_INVALID_INPUT",
            `Unexpected fields: ${extra.join(", ")}.`,
            req
        );
    }

    let err;
    if ((err = checkName(body, res, req))) return err;
    if ((err = checkDescription(body, res, req))) return err;
    if ((err = checkImage(body, res, req))) return err;
    if ((err = checkParentId(body, res, req))) return err;
    if ((err = checkLevel(body, res, req))) return err;
    if ((err = checkBooleanField(body, res, "isActive", req))) return err;
    if ((err = checkBooleanField(body, res, "isLocked", req))) return err;

    req.body = body;
    return next();
}

/* =========================================================
   UPDATE VALIDATOR
========================================================= */

const UPDATE_ALLOWED_FIELDS = new Set([
    "name",
    "description",
    "image",
    "parentId",
    "level",
    "isActive",
    "isLocked",
]);

function validateUpdateCategoryBody(req, res, next) {
    const raw = isPlainObject(req.body) ? req.body : {};

    const extra = Object.keys(raw).filter(
        (k) => !UPDATE_ALLOWED_FIELDS.has(k)
    );
    if (extra.length > 0) {
        return badRequest(
            res,
            "CATEGORY_INVALID_INPUT",
            `Unexpected fields: ${extra.join(", ")}.`,
            req
        );
    }

    const body = {};
    for (const [k, v] of Object.entries(raw)) {
        if (v !== undefined) body[k] = v;
    }

    if (Object.keys(body).length === 0) {
        return badRequest(
            res,
            "CATEGORY_INVALID_INPUT",
            "At least one field must be provided to update.",
            req
        );
    }

    let err;
    if (body.name !== undefined && (err = checkName(body, res, req))) return err;
    if ((err = checkDescription(body, res, req))) return err;
    if ((err = checkImage(body, res, req))) return err;
    if ((err = checkParentId(body, res, req))) return err;
    if ((err = checkLevel(body, res, req))) return err;
    if ((err = checkBooleanField(body, res, "isActive", req))) return err;
    if ((err = checkBooleanField(body, res, "isLocked", req))) return err;

    req.body = body;
    return next();
}

/* =========================================================
   REORDER VALIDATOR
========================================================= */

function validateReorderCategoriesBody(req, res, next) {
    const body = isPlainObject(req.body) ? req.body : {};

    const extra = Object.keys(body).filter((k) => k !== "order");
    if (extra.length > 0) {
        return badRequest(
            res,
            "CATEGORY_INVALID_INPUT",
            `Unexpected fields: ${extra.join(", ")}.`,
            req
        );
    }

    if (!Array.isArray(body.order)) {
        return badRequest(
            res,
            "CATEGORY_INVALID_INPUT",
            "order must be an array of { id, order }.",
            req
        );
    }

    if (body.order.length < LIMITS.reorder.min) {
        return badRequest(
            res,
            "CATEGORY_INVALID_INPUT",
            `order must contain at least ${LIMITS.reorder.min} entr${
                LIMITS.reorder.min === 1 ? "y" : "ies"
            }.`,
            req
        );
    }

    if (body.order.length > LIMITS.reorder.max) {
        return badRequest(
            res,
            "CATEGORY_INVALID_INPUT",
            `order may contain at most ${LIMITS.reorder.max} entries.`,
            req
        );
    }

    const seen = new Set();
    const cleaned = [];

    for (let i = 0; i < body.order.length; i += 1) {
        const entry = body.order[i];

        if (
            !entry ||
            typeof entry !== "object" ||
            Array.isArray(entry)
        ) {
            return badRequest(
                res,
                "CATEGORY_INVALID_INPUT",
                `order[${i}] must be an object.`,
                req
            );
        }

        const extraKeys = Object.keys(entry).filter(
            (k) => k !== "id" && k !== "order"
        );
        if (extraKeys.length > 0) {
            return badRequest(
                res,
                "CATEGORY_INVALID_INPUT",
                `order[${i}] contains unexpected fields: ${extraKeys.join(", ")}.`,
                req
            );
        }

        if (!isPlainString(entry.id)) {
            return badRequest(
                res,
                "CATEGORY_INVALID_INPUT",
                `order[${i}].id must be a valid UUID v4.`,
                req
            );
        }

        const id = entry.id.trim().toLowerCase();

        if (!UUID_V4.test(id)) {
            return badRequest(
                res,
                "CATEGORY_INVALID_INPUT",
                `order[${i}].id must be a valid UUID v4.`,
                req
            );
        }

        if (
            typeof entry.order !== "number" ||
            !Number.isInteger(entry.order) ||
            entry.order < LIMITS.order.min ||
            entry.order > LIMITS.order.max
        ) {
            return badRequest(
                res,
                "CATEGORY_INVALID_INPUT",
                `order[${i}].order must be an integer between ${LIMITS.order.min} and ${LIMITS.order.max}.`,
                req
            );
        }

        if (seen.has(id)) {
            return badRequest(
                res,
                "CATEGORY_INVALID_INPUT",
                `Duplicate category id: ${id}.`,
                req
            );
        }

        seen.add(id);
        cleaned.push({ id, order: entry.order });
    }

    req.body = body;
    req.body.order = cleaned;
    return next();
}

/* =========================================================
   🆕 BULK RESTORE VALIDATOR
   Body: { ids: [uuid, ...] }  (max 200, UUID v4, no dupes)
========================================================= */

function validateBulkRestoreBody(req, res, next) {
    const body = isPlainObject(req.body) ? req.body : {};

    const extra = Object.keys(body).filter((k) => k !== "ids");
    if (extra.length > 0) {
        return badRequest(
            res,
            "CATEGORY_INVALID_INPUT",
            `Unexpected fields: ${extra.join(", ")}.`,
            req
        );
    }

    if (!Array.isArray(body.ids)) {
        return badRequest(
            res,
            "CATEGORY_INVALID_INPUT",
            "ids must be an array of category UUIDs.",
            req
        );
    }

    if (body.ids.length === 0) {
        return badRequest(
            res,
            "CATEGORY_INVALID_INPUT",
            "ids must contain at least 1 entry.",
            req
        );
    }

    if (body.ids.length > LIMITS.bulkRestore.max) {
        return badRequest(
            res,
            "CATEGORY_INVALID_INPUT",
            `ids may contain at most ${LIMITS.bulkRestore.max} entries.`,
            req
        );
    }

    const seen = new Set();
    const cleaned = [];

    for (let i = 0; i < body.ids.length; i += 1) {
        const raw = body.ids[i];

        if (!isPlainString(raw)) {
            return badRequest(
                res,
                "CATEGORY_INVALID_INPUT",
                `ids[${i}] must be a valid UUID v4.`,
                req
            );
        }

        const id = raw.trim().toLowerCase();

        if (!UUID_V4.test(id)) {
            return badRequest(
                res,
                "CATEGORY_INVALID_INPUT",
                `ids[${i}] must be a valid UUID v4.`,
                req
            );
        }

        if (seen.has(id)) {
            return badRequest(
                res,
                "CATEGORY_INVALID_INPUT",
                `Duplicate category id: ${id}.`,
                req
            );
        }

        seen.add(id);
        cleaned.push(id);
    }

    req.body = body;
    req.body.ids = cleaned;
    return next();
}

/* =========================================================
   LIST QUERY VALIDATOR
========================================================= */

const ALLOWED_LIST_QUERY_KEYS = Object.freeze([
    "page",
    "limit",
    "status",
    "parentId",
    "level",
    "search",
    "includeDeleted",
    "active",
    "isActive",
    "locked",
    "isLocked",
    "sortBy",
    "sortOrder",
]);

function normalizeBool(raw) {
    if (typeof raw === "boolean") return raw;
    if (typeof raw === "number" && (raw === 0 || raw === 1)) return raw === 1;
    if (typeof raw === "string") {
        const lower = raw.trim().toLowerCase();
        if (lower === "true" || lower === "1") return true;
        if (lower === "false" || lower === "0") return false;
    }
    return null;
}

function validateListQuery(req, res, next) {
    /* Defensive: ensure req.query is a mutable plain object.
       Express 5 makes `req.query` a getter-only property, so
       the assignment is wrapped in try/catch to avoid a
       strict-mode TypeError. */
    if (
        !req.query ||
        typeof req.query !== "object" ||
        Array.isArray(req.query)
    ) {
        try {
            req.query = {};
        } catch {
            return next();
        }
    }
    const query = req.query;

    const extra = Object.keys(query).filter(
        (k) => !ALLOWED_LIST_QUERY_KEYS.includes(k)
    );
    if (extra.length > 0) {
        return badRequest(
            res,
            "CATEGORY_INVALID_QUERY",
            `Unexpected query parameters: ${extra.join(", ")}.`,
            req
        );
    }

    /* page */
    if (query.page !== undefined && query.page !== "") {
        const n = parseStrictInt(query.page);
        if (n === null || n < LIMITS.list.page.min || n > LIMITS.list.page.max) {
            return badRequest(
                res,
                "CATEGORY_INVALID_QUERY",
                `page must be an integer between ${LIMITS.list.page.min} and ${LIMITS.list.page.max}.`,
                req
            );
        }
        req.query.page = n;
    } else {
        delete req.query.page;
    }

    /* limit */
    if (query.limit !== undefined && query.limit !== "") {
        const n = parseStrictInt(query.limit);
        if (n === null || n < LIMITS.list.limit.min || n > LIMITS.list.limit.max) {
            return badRequest(
                res,
                "CATEGORY_INVALID_QUERY",
                `limit must be an integer between ${LIMITS.list.limit.min} and ${LIMITS.list.limit.max}.`,
                req
            );
        }
        req.query.limit = n;
    } else {
        delete req.query.limit;
    }

    /* level */
    if (query.level !== undefined && query.level !== "") {
        const n = parseStrictInt(query.level);
        if (
            n === null ||
            n < CATEGORY_LEVEL_MIN ||
            n > CATEGORY_LEVEL_MAX
        ) {
            return badRequest(
                res,
                "CATEGORY_INVALID_QUERY",
                `level must be an integer between ${CATEGORY_LEVEL_MIN} and ${CATEGORY_LEVEL_MAX}.`,
                req
            );
        }
        req.query.level = n;
    } else {
        delete req.query.level;
    }

    /* search */
    if (query.search !== undefined) {
        if (typeof query.search !== "string") {
            return badRequest(
                res,
                "CATEGORY_INVALID_QUERY",
                "search must be a string.",
                req
            );
        }
        const trimmed = query.search.trim();
        if (trimmed.length > LIMITS.list.search.max) {
            return badRequest(
                res,
                "CATEGORY_INVALID_QUERY",
                `search must be at most ${LIMITS.list.search.max} characters.`,
                req
            );
        }
        req.query.search = trimmed;
    }

    /* parentId — "null" → null (root filter), "" → dropped */
    if (query.parentId !== undefined) {
        if (query.parentId === "null") {
            req.query.parentId = null;
        } else if (query.parentId === "") {
            delete req.query.parentId;
        } else if (
            typeof query.parentId !== "string" ||
            !UUID_V4.test(query.parentId.trim())
        ) {
            return badRequest(
                res,
                "CATEGORY_INVALID_QUERY",
                'parentId must be a valid UUID v4 or "null".',
                req
            );
        } else {
            req.query.parentId = query.parentId.trim().toLowerCase();
        }
    }

    /* status */
    if (query.status !== undefined) {
        if (typeof query.status !== "string") {
            return badRequest(
                res,
                "CATEGORY_INVALID_QUERY",
                "status must be a string.",
                req
            );
        }
        const normalized = query.status.trim().toLowerCase();
        if (normalized === "") {
            delete req.query.status;
        } else {
            if (
                normalized.length > LIMITS.list.status.max ||
                !ALLOWED_CATEGORY_STATUS.includes(normalized)
            ) {
                return badRequest(
                    res,
                    "CATEGORY_INVALID_QUERY",
                    `status must be one of: ${ALLOWED_CATEGORY_STATUS.join(", ")}.`,
                    req
                );
            }
            req.query.status = normalized;
        }
    }

    /* locked / isLocked → locked */
    {
        let rawValue;
        for (const key of ["locked", "isLocked"]) {
            if (query[key] !== undefined) {
                rawValue = query[key];
                break;
            }
        }
        if (rawValue !== undefined) {
            const parsed = normalizeBool(rawValue);
            if (parsed === null) {
                return badRequest(
                    res,
                    "CATEGORY_INVALID_QUERY",
                    "locked must be true or false.",
                    req
                );
            }
            req.query.locked = parsed;
            delete req.query.isLocked;
        }
    }

    /* active / isActive → status */
    {
        let rawValue;
        for (const key of ["active", "isActive"]) {
            if (query[key] !== undefined) {
                rawValue = query[key];
                break;
            }
        }
        if (rawValue !== undefined) {
            const parsed = normalizeBool(rawValue);
            if (parsed === null) {
                return badRequest(
                    res,
                    "CATEGORY_INVALID_QUERY",
                    "active must be true or false.",
                    req
                );
            }
            if (query.status !== undefined) {
                return badRequest(
                    res,
                    "CATEGORY_INVALID_QUERY",
                    "Cannot combine `active`/`isActive` with `status`.",
                    req
                );
            }
            req.query.status = parsed ? "active" : "inactive";
            delete req.query.active;
            delete req.query.isActive;
        }
    }

    /* includeDeleted */
    if (query.includeDeleted !== undefined) {
        const parsed = normalizeBool(query.includeDeleted);
        if (parsed === null) {
            return badRequest(
                res,
                "CATEGORY_INVALID_QUERY",
                "includeDeleted must be true or false.",
                req
            );
        }
        req.query.includeDeleted = parsed;
    }

    /* sortBy */
    if (query.sortBy !== undefined) {
        if (typeof query.sortBy !== "string") {
            return badRequest(
                res,
                "CATEGORY_INVALID_QUERY",
                "sortBy must be a string.",
                req
            );
        }
        const normalized = query.sortBy.trim();
        if (!ALLOWED_SORT_COLUMNS.includes(normalized)) {
            return badRequest(
                res,
                "CATEGORY_INVALID_QUERY",
                `sortBy must be one of: ${ALLOWED_SORT_COLUMNS.join(", ")}.`,
                req
            );
        }
        req.query.sortBy = normalized;
    }

    /* sortOrder */
    if (query.sortOrder !== undefined) {
        if (typeof query.sortOrder !== "string") {
            return badRequest(
                res,
                "CATEGORY_INVALID_QUERY",
                "sortOrder must be a string.",
                req
            );
        }
        const normalized = query.sortOrder.trim().toLowerCase();
        if (!ALLOWED_SORT_ORDERS.includes(normalized)) {
            return badRequest(
                res,
                "CATEGORY_INVALID_QUERY",
                `sortOrder must be one of: ${ALLOWED_SORT_ORDERS.join(", ")}.`,
                req
            );
        }
        req.query.sortOrder = normalized;
    }

    return next();
}

/* =========================================================
   EMPTY BODY VALIDATOR
========================================================= */

function validateEmptyBody(req, res, next) {
    const body = req.body;

    if (body !== undefined && body !== null && !isPlainObject(body)) {
        return badRequest(
            res,
            "CATEGORY_INVALID_INPUT",
            "Request body must be empty.",
            req
        );
    }

    const keys = isPlainObject(body)
        ? Object.keys(body).filter((k) => body[k] !== undefined)
        : [];

    if (keys.length > 0) {
        return badRequest(
            res,
            "CATEGORY_INVALID_INPUT",
            `Unexpected fields: ${keys.join(", ")}.`,
            req
        );
    }

    return next();
}

/* =========================================================
   HARD DELETE BODY VALIDATOR
========================================================= */

function validateHardDeleteBody(req, res, next) {
    const body = isPlainObject(req.body) ? req.body : {};

    const extra = Object.keys(body).filter((k) => k !== "reason");
    if (extra.length > 0) {
        return badRequest(
            res,
            "CATEGORY_INVALID_INPUT",
            `Unexpected fields: ${extra.join(", ")}.`,
            req
        );
    }

    if (!isPlainString(body.reason) || body.reason.trim() === "") {
        return badRequest(
            res,
            "CATEGORY_INVALID_INPUT",
            "reason is required.",
            req
        );
    }

    const clean = body.reason.trim();

    if (clean.length < LIMITS.reason.min) {
        return badRequest(
            res,
            "CATEGORY_INVALID_INPUT",
            `reason must be at least ${LIMITS.reason.min} character.`,
            req
        );
    }

    if (clean.length > LIMITS.reason.max) {
        return badRequest(
            res,
            "CATEGORY_INVALID_INPUT",
            `reason must be at most ${LIMITS.reason.max} characters.`,
            req
        );
    }

    req.body = body;
    req.body.reason = clean;
    return next();
}

/* =========================================================
   ADMIN ACTION PARAMS VALIDATOR
   ---------------------------------------------------------
   🔴 FIX: validates `?cascade` for `deactivate` and strips
   it for all other actions (parity with moderator rev 3).
========================================================= */

function validateAdminActionParams(req, res, next) {
    const raw =
        req.params?.action ??
        req.params?.adminAction ??
        req.query?.action ??
        null;

    if (!isPlainString(raw)) {
        return badRequest(
            res,
            "CATEGORY_INVALID_ACTION",
            "Category action is required.",
            req
        );
    }

    const action = raw.trim().toLowerCase();

    if (!ALLOWED_ADMIN_ACTIONS.includes(action)) {
        return badRequest(
            res,
            "CATEGORY_INVALID_ACTION",
            `Unsupported category action. Allowed: ${ALLOWED_ADMIN_ACTIONS.join(", ")}.`,
            req
        );
    }

    req.params = req.params || {};
    req.params.action = action;

    /* Strip query `action` — controller reads req.params.action. */
    if (
        req.query &&
        typeof req.query === "object" &&
        Object.prototype.hasOwnProperty.call(req.query, "action")
    ) {
        try {
            delete req.query.action;
        } catch {
            /* Non-configurable in strict mode — ignore. */
        }
    }

    /* 🔴 FIX: cascade handling. */
    if (req.query && typeof req.query === "object") {
        if (action === "deactivate") {
            if (req.query.cascade !== undefined) {
                const parsed = normalizeBool(req.query.cascade);
                if (parsed === null) {
                    return badRequest(
                        res,
                        "CATEGORY_INVALID_QUERY",
                        "cascade must be true or false.",
                        req
                    );
                }
                req.query.cascade = parsed;
            }
        } else if (req.query.cascade !== undefined) {
            if (process.env.NODE_ENV !== "production") {
                logger.warn("admin_action.cascade_ignored", {
                    action,
                });
            }
            try {
                delete req.query.cascade;
            } catch {
                /* ignore */
            }
        }
    }

    return next();
}

/* =========================================================
   PER-ADMIN RATE LIMITER FACTORY
========================================================= */

function createSuperAdminCategoryRateLimiter(options = {}) {
    const opts = Object.assign(
        {
            windowMs: 60 * 1000,
            max: 120,
            maxBuckets: 50000,
            keyGenerator: resolveAdminBucketKey,
        },
        options && typeof options === "object" ? options : {}
    );
    return makeRateLimiter(opts);
}

/* =========================================================
   TEST HELPERS
========================================================= */

function _resetForTests() {
    const raw = String(process.env.LOG_LEVEL || "info").toLowerCase();
    LOG_LEVEL = LOG_LEVELS[raw] !== undefined ? LOG_LEVELS[raw] : LOG_LEVELS.info;
}

/* =========================================================
   EXPORTS
========================================================= */

module.exports = {
    /* Config */
    LIMITS,
    ALLOWED_LIST_QUERY_KEYS,
    ALLOWED_CATEGORY_STATUS,
    ALLOWED_ADMIN_ACTIONS,
    ALLOWED_SORT_COLUMNS,
    ALLOWED_SORT_ORDERS,
    CREATE_ALLOWED_FIELDS,
    UPDATE_ALLOWED_FIELDS,
    BODY_METHODS,
    NO_BODY_METHODS,
    UUID_V4,
    LOG_LEVELS,
    LOGGER_PREFIX,
    AUTH_PREREQUISITE,
    SERVICE_CONTRACT,

    /* Guards */
    requireJsonBody,
    validateSuperAdminCategoryIdParam,
    validateCreateCategoryBody,
    validateUpdateCategoryBody,
    validateReorderCategoriesBody,
    validateBulkRestoreBody,
    validateListQuery,
    validateEmptyBody,
    validateHardDeleteBody,
    validateAdminActionParams,

    /* Rate limiter primitives */
    makeRateLimiter,
    makeMemoryStore,
    createSuperAdminCategoryRateLimiter,

    /* Helpers */
    parseContentType,
    isJsonMediaType,
    requestHasBody,
    isPlainObject,
    isPlainString,
    parseStrictInt,
    /* Backwards-compat alias for the old name. */
    parseStrictPositiveInt: parseStrictInt,
    normalizeIp,
    resolveClientIp,
    resolveAdminBucketKey,
    setNoStore,
    withRequestId,
    logger,

    /* Test helper */
    _resetForTests,
};