"use strict";

/* =========================================================
   SJR CROWNIA
   ADMIN PRODUCT INPUT VALIDATION + RATE LIMIT

   FILE:
   src/middleware/admin/validateAdminProductInput.js

   RESPONSIBILITY
   ---------------------------------------------------------
   • Enforce Content-Type: application/json on write routes
   • Validate :id as a UUID v4
   • Validate the optional reject `reason`
   • Validate the optional seed `seller_id`
   • Reject unexpected top-level body fields
   • Light per-admin rate limiter

   DESIGN NOTES
   ---------------------------------------------------------
   • Content-Type check parses the media type essence
     (before ";") and compares it exactly. Substring
     matching would accept "text/plain; note=application/json".
   • The rate limiter trusts X-Forwarded-For ONLY when
     Express has `trust proxy` enabled — otherwise an
     attacker could spoof a new IP per request.
   • All responses set Cache-Control: no-store.
========================================================= */

/* =========================================================
   LIMITS  (single source of truth)
========================================================= */

const LIMITS = Object.freeze({
    reason:   { min: 0, max: 500 },
    sellerId: { min: 1, max: 128 },
});

const UUID_V4 =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/* =========================================================
   LOGGER
   ---------------------------------------------------------
   Set ADMIN_PRODUCT_LOG_SILENT=1 to disable all logs.
========================================================= */

const LOG_SILENT =
    String(process.env.ADMIN_PRODUCT_LOG_SILENT || "false")
        .toLowerCase() === "true";

const LOG_LEVELS = Object.freeze({
    error: 0,
    warn: 1,
    info: 2,
    debug: 3,
});

const LOG_LEVEL = (() => {
    const raw = String(process.env.LOG_LEVEL || "info").toLowerCase();
    return LOG_LEVELS[raw] !== undefined ? LOG_LEVELS[raw] : LOG_LEVELS.info;
})();

const LOGGER_PREFIX = "[ADMIN_PRODUCT_MW]";

function logAt(level, event, payload) {
    if (LOG_SILENT) return;
    if (LOG_LEVELS[level] > LOG_LEVEL) return;

    const line = {
        ts: new Date().toISOString(),
        level,
        event,
        ...(payload && typeof payload === "object" ? payload : {}),
    };

    const method =
        level === "error" ? "error" : level === "warn" ? "warn" : "log";

    // eslint-disable-next-line no-console
    console[method](LOGGER_PREFIX, JSON.stringify(line));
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

function setNoStore(res) {
    if (typeof res?.set !== "function") return;
    res.set(
        "Cache-Control",
        "no-store, no-cache, must-revalidate, private"
    );
    res.set("Pragma", "no-cache");
}

/**
 * Parse a Content-Type header and return the lowercase media
 * type essence (before any parameters).
 */
function parseContentType(headerValue) {
    if (typeof headerValue !== "string") return "";
    const essence = headerValue.split(";")[0].trim().toLowerCase();
    return essence;
}

function badRequest(res, code, message) {
    setNoStore(res);
    return res.status(400).json({ success: false, code, message });
}

function unsupportedMediaType(res, message) {
    setNoStore(res);
    return res.status(415).json({
        success: false,
        code: "ADMIN_UNSUPPORTED_MEDIA_TYPE",
        message,
    });
}

/* =========================================================
   JSON BODY GUARD
   ---------------------------------------------------------
   Enforces Content-Type: application/json on write routes.
   Routes that accept no body (/approve, /feature, /unfeature)
   still require the header so the contract is uniform.
========================================================= */

function requireJsonBody(req, res, next) {
    const mediaType = parseContentType(req.headers["content-type"]);

    if (mediaType !== "application/json") {
        return unsupportedMediaType(
            res,
            "Content-Type must be application/json."
        );
    }

    /* Express's JSON parser sets req.body = {} when the request
       has no body. Normalize undefined/null just in case. */
    if (req.body === undefined || req.body === null) {
        req.body = {};
    }

    if (typeof req.body !== "object" || Array.isArray(req.body)) {
        return badRequest(
            res,
            "PRODUCT_INVALID_INPUT",
            "Request body must be a JSON object."
        );
    }

    setNoStore(res);

    return next();
}

/* =========================================================
   PARAM VALIDATION
========================================================= */

function validateProductIdParam(req, res, next) {
    const raw = req.params?.id;

    if (!isPlainString(raw)) {
        return badRequest(
            res,
            "PRODUCT_INVALID_ID",
            "Product id must be a valid UUID v4."
        );
    }

    const clean = raw.trim().toLowerCase();

    if (!UUID_V4.test(clean)) {
        return badRequest(
            res,
            "PRODUCT_INVALID_ID",
            "Product id must be a valid UUID v4."
        );
    }

    /* Normalize so downstream code receives a canonical value. */
    req.params.id = clean;

    return next();
}

/* =========================================================
   REJECT VALIDATOR
   ---------------------------------------------------------
   Accepts:
     {} or { reason?: string(0..500) }
========================================================= */

function validateRejectProductBody(req, res, next) {
    const body = req.body || {};

    const allowed = new Set(["reason"]);
    const extra = Object.keys(body).filter((k) => !allowed.has(k));

    if (extra.length > 0) {
        return badRequest(
            res,
            "PRODUCT_INVALID_INPUT",
            `Unexpected fields: ${extra.join(", ")}.`
        );
    }

    if (body.reason === undefined || body.reason === null) {
        req.body.reason = null;
        return next();
    }

    if (!isPlainString(body.reason)) {
        return badRequest(
            res,
            "PRODUCT_INVALID_INPUT",
            "reason must be a string."
        );
    }

    const reason = body.reason.trim();

    if (reason.length > LIMITS.reason.max) {
        return badRequest(
            res,
            "PRODUCT_INVALID_INPUT",
            `reason must be at most ${LIMITS.reason.max} characters.`
        );
    }

    /* Empty after trim → null (not "") so downstream code has
       a single "absent" representation. */
    req.body.reason = reason.length === 0 ? null : reason;

    return next();
}

/* =========================================================
   SEED VALIDATOR
   ---------------------------------------------------------
   Accepts:
     {} or { seller_id?: string(1..128) }
========================================================= */

function validateSeedProductBody(req, res, next) {
    const body = req.body || {};

    const allowed = new Set(["seller_id", "name"]);
    const extra = Object.keys(body).filter((k) => !allowed.has(k));

    if (extra.length > 0) {
        return badRequest(
            res,
            "PRODUCT_INVALID_INPUT",
            `Unexpected fields: ${extra.join(", ")}.`
        );
    }

    if (body.seller_id !== undefined && body.seller_id !== null) {
        if (!isPlainString(body.seller_id)) {
            return badRequest(
                res,
                "PRODUCT_INVALID_INPUT",
                "seller_id must be a string."
            );
        }

        const clean = body.seller_id.trim();

        if (
            clean.length < LIMITS.sellerId.min ||
            clean.length > LIMITS.sellerId.max
        ) {
            return badRequest(
                res,
                "PRODUCT_INVALID_INPUT",
                `seller_id must be between ${LIMITS.sellerId.min} and ${LIMITS.sellerId.max} characters.`
            );
        }

        req.body.seller_id = clean;
    } else {
        req.body.seller_id = null;
    }

    if (body.name !== undefined && body.name !== null) {
        if (!isPlainString(body.name)) {
            return badRequest(
                res,
                "PRODUCT_INVALID_INPUT",
                "name must be a string."
            );
        }

        const clean = body.name.trim();

        if (clean.length === 0) {
            return badRequest(
                res,
                "PRODUCT_INVALID_INPUT",
                "name cannot be blank."
            );
        }

        if (clean.length > 180) {
            return badRequest(
                res,
                "PRODUCT_INVALID_INPUT",
                "name must be at most 180 characters."
            );
        }

        req.body.name = clean;
    }

    return next();
}

/* =========================================================
   EMPTY BODY VALIDATOR
   ---------------------------------------------------------
   For /approve, /feature, /unfeature — no fields allowed.
========================================================= */

function validateEmptyBody(req, res, next) {
    const body = req.body || {};

    const extra = Object.keys(body);

    if (extra.length > 0) {
        return badRequest(
            res,
            "PRODUCT_INVALID_INPUT",
            `Unexpected fields: ${extra.join(", ")}.`
        );
    }

    return next();
}

/* =========================================================
   LIST QUERY VALIDATOR
   ---------------------------------------------------------
   Rejects unknown query keys and validates basic types.
   Range checks (page/limit bounds) remain the controller's
   job — this only rejects obviously malformed input.
========================================================= */

const ALLOWED_LIST_QUERY_KEYS = Object.freeze([
    "page",
    "limit",
    "status",
    "seller_id",
    "search",
    "q",
    "category_id",
    "product_type",
    "featured",
    "stock_lte",
    "sort_by",
    "sort_order",
]);

function validateListQuery(req, res, next) {
    const query = req.query || {};

    const extra = Object.keys(query).filter(
        (k) => !ALLOWED_LIST_QUERY_KEYS.includes(k)
    );

    if (extra.length > 0) {
        return badRequest(
            res,
            "PRODUCT_INVALID_QUERY",
            `Unexpected query parameters: ${extra.join(", ")}.`
        );
    }

    for (const numericKey of ["page", "limit"]) {
        const raw = query[numericKey];
        if (raw === undefined) continue;

        if (!/^\d+$/.test(String(raw))) {
            return badRequest(
                res,
                "PRODUCT_INVALID_QUERY",
                `${numericKey} must be a positive integer.`
            );
        }
    }

    if (query.stock_lte !== undefined) {
        if (!/^\d+$/.test(String(query.stock_lte))) {
            return badRequest(
                res,
                "PRODUCT_INVALID_QUERY",
                "stock_lte must be a non-negative integer."
            );
        }
        if (Number(query.stock_lte) > 100000) {
            return badRequest(
                res,
                "PRODUCT_INVALID_QUERY",
                "stock_lte must not exceed 100000."
            );
        }
    }

    if (query.status !== undefined && typeof query.status !== "string") {
        return badRequest(
            res,
            "PRODUCT_INVALID_QUERY",
            "status must be a string."
        );
    }

    if (
        query.seller_id !== undefined &&
        typeof query.seller_id !== "string"
    ) {
        return badRequest(
            res,
            "PRODUCT_INVALID_QUERY",
            "seller_id must be a string."
        );
    }

    return next();
}

/* =========================================================
   IN-MEMORY RATE LIMITER
   ---------------------------------------------------------
   Per-admin (or per-IP) sliding-window limiter.

   The bucket key is resolved in this order:
     1. req.admin.uuid       (stable across token rotation)
     2. req.admin.userId     (integer)
     3. req.admin.id         (numeric string or UUID)
     4. req.ip               (respects `trust proxy`)
     5. req.socket.remoteAddress
     6. "unknown"

   X-Forwarded-For is consulted ONLY when Express has
   `trust proxy` enabled — otherwise a spoofed header would
   let an attacker claim a new bucket per request.

   Returned middleware exposes `.stop()` for tests and
   hot-reload loops.
========================================================= */

const DEFAULT_RATE_LIMIT = Object.freeze({
    windowMs: 60 * 1000,
    max: 120,
    maxBuckets: 50000,
    key: "default",
    onUnknownIp: "throttle", // "throttle" | "reject" | "allow"
});

const ALLOWED_ON_UNKNOWN_IP = Object.freeze([
    "throttle",
    "reject",
    "allow",
]);

/* Normalize ::ffff:127.0.0.1 → 127.0.0.1, [::1] → ::1,
   take first hop of X-Forwarded-For. */
function normalizeIp(value) {
    if (value === null || value === undefined) return null;
    const raw = String(value).trim();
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

function resolveClientIp(req) {
    if (!req) return "unknown";

    /* req.ip respects `trust proxy` — trust it first. */
    const fromReqIp = normalizeIp(req.ip);
    if (fromReqIp) return fromReqIp;

    /* Raw socket — always trustworthy. */
    const fromSocket = normalizeIp(req.socket?.remoteAddress);
    if (fromSocket) return fromSocket;

    /* Only consult XFF when Express is configured to trust it. */
    const trustProxy =
        typeof req.app?.get === "function"
            ? req.app.get("trust proxy")
            : false;

    if (trustProxy) {
        const xff = req.headers?.["x-forwarded-for"];
        const fromXff = normalizeIp(xff);
        if (fromXff) return fromXff;
    }

    return "unknown";
}

function resolveAdminBucketKey(req) {
    const admin = req.admin;

    if (admin && typeof admin === "object") {
        if (typeof admin.uuid === "string" && admin.uuid) {
            return `admin:${admin.uuid}`;
        }
        if (
            typeof admin.userId === "number" &&
            Number.isInteger(admin.userId) &&
            admin.userId > 0
        ) {
            return `admin:${admin.userId}`;
        }
        if (typeof admin.id === "string" && admin.id) {
            return `admin:${admin.id}`;
        }
        if (
            typeof admin.id === "number" &&
            Number.isInteger(admin.id) &&
            admin.id > 0
        ) {
            return `admin:${admin.id}`;
        }
    }

    const ip = resolveClientIp(req);
    return `ip:${ip}`;
}

function makeRateLimiter(opts = {}) {
    const windowMs =
        Number.isFinite(opts.windowMs) && opts.windowMs > 0
            ? Math.trunc(opts.windowMs)
            : DEFAULT_RATE_LIMIT.windowMs;

    const max =
        Number.isFinite(opts.max) && opts.max > 0
            ? Math.trunc(opts.max)
            : DEFAULT_RATE_LIMIT.max;

    const maxBuckets =
        Number.isFinite(opts.maxBuckets) && opts.maxBuckets > 0
            ? Math.trunc(opts.maxBuckets)
            : DEFAULT_RATE_LIMIT.maxBuckets;

    const key =
        isPlainString(opts.key) && opts.key
            ? opts.key
            : DEFAULT_RATE_LIMIT.key;

    const onUnknownIp = ALLOWED_ON_UNKNOWN_IP.includes(opts.onUnknownIp)
        ? opts.onUnknownIp
        : DEFAULT_RATE_LIMIT.onUnknownIp;

    const keyGenerator =
        typeof opts.keyGenerator === "function"
            ? opts.keyGenerator
            : null;

    const skipIf =
        typeof opts.skipIf === "function" ? opts.skipIf : null;

    const buckets = new Map();

    /* Periodic cleanup so idle buckets don't leak memory. */
    const cleanupTimer = setInterval(() => {
        const now = Date.now();
        for (const [k, times] of buckets.entries()) {
            const kept = times.filter((t) => now - t < windowMs);
            if (kept.length === 0) {
                buckets.delete(k);
            } else {
                buckets.set(k, kept);
            }
        }
    }, windowMs);

    if (typeof cleanupTimer.unref === "function") {
        cleanupTimer.unref();
    }

    function evictOldestIfNeeded() {
        if (buckets.size <= maxBuckets) return;
        const oldestKey = buckets.keys().next().value;
        if (oldestKey !== undefined) buckets.delete(oldestKey);
    }

    function rateLimiter(req, res, next) {
        /* Optional skip hook. */
        if (skipIf) {
            try {
                if (skipIf(req, res)) return next();
            } catch (skipError) {
                logger.warn("ratelimit.skipIf.error", {
                    error_message: skipError?.message || String(skipError),
                });
                /* Fall through to rate limiting (fail closed). */
            }
        }

        let bucketKey;

        if (keyGenerator) {
            try {
                const custom = keyGenerator(req);
                bucketKey =
                    typeof custom === "string" && custom
                        ? custom
                        : resolveAdminBucketKey(req);
            } catch (genError) {
                logger.warn("ratelimit.keyGenerator.error", {
                    error_message: genError?.message || String(genError),
                });
                bucketKey = resolveAdminBucketKey(req);
            }
        } else {
            bucketKey = resolveAdminBucketKey(req);
        }

        /* Handle "unknown" identity. */
        const isUnknown = bucketKey === "ip:unknown";

        if (isUnknown && onUnknownIp === "allow") {
            return next();
        }

        if (isUnknown && onUnknownIp === "reject") {
            return badRequest(
                res,
                "PRODUCT_INVALID_INPUT",
                "Unable to determine client identity for rate limiting."
            );
        }

        const now = Date.now();

        const times = (buckets.get(bucketKey) || []).filter(
            (t) => now - t < windowMs
        );

        if (times.length >= max) {
            const oldest = times[0];
            const retryAfterSec = Math.max(
                1,
                Math.ceil((windowMs - (now - oldest)) / 1000)
            );

            setNoStore(res);
            res.set("Retry-After", String(retryAfterSec));

            logger.warn("ratelimit.blocked", {
                bucket_key: bucketKey,
                limit_key: key,
                retry_after_seconds: retryAfterSec,
            });

            return res.status(429).json({
                success: false,
                code: "ADMIN_RATE_LIMITED",
                message: "Too many requests. Please try again later.",
                retry_after_seconds: retryAfterSec,
                limit_key: key,
            });
        }

        times.push(now);
        buckets.set(bucketKey, times);
        evictOldestIfNeeded();

        return next();
    }

    /* Allow callers (tests, hot-reload) to stop the timer. */
    rateLimiter.stop = function stop() {
        if (cleanupTimer) {
            clearInterval(cleanupTimer);
            cleanupTimer = null;
        }
        buckets.clear();
    };

    rateLimiter.config = Object.freeze({
        windowMs,
        max,
        maxBuckets,
        key,
        onUnknownIp,
    });

    return rateLimiter;
}

/* =========================================================
   EXPORTS
========================================================= */

module.exports = {
    LIMITS,
    DEFAULT_RATE_LIMIT,
    ALLOWED_ON_UNKNOWN_IP,
    ALLOWED_LIST_QUERY_KEYS,

    requireJsonBody,
    validateProductIdParam,
    validateRejectProductBody,
    validateSeedProductBody,
    validateEmptyBody,
    validateListQuery,
    makeRateLimiter,

    /* Exposed for tests / composition. */
    parseContentType,
    normalizeIp,
    resolveClientIp,
    resolveAdminBucketKey,
    logger,
};