"use strict";

/* =========================================================
   SJR CROWNIA
   ADMIN SELLER INPUT VALIDATION + RATE LIMIT

   FILE:
   src/middleware/admin/validateAdminSellerInput.js

   CHANGES (this revision)
   ---------------------------------------------------------
   • :id now accepts BOTH:
       - a positive integer PK (the current Seller model PK),
         e.g. "1", "42", "0007" → normalized to "7"
       - a UUID v4 (for forward compatibility)
   • Added exported pure helpers:
       - isValidSellerId(value)   → boolean
       - parseSellerIdParam(value) → { kind, value } | null
   • validateSellerIdParam now sets:
       - req.params.id  = normalized string form
       - req.sellerId   = { kind: "numeric" | "uuid", value }
   • Everything else is unchanged.
========================================================= */

const LIMITS = Object.freeze({
    reason: { min: 0, max: 500 },
    name:   { min: 1, max: 120 },
    email:  { min: 5, max: 180 },

    list: {
        page:  { min: 1, max: 100000 },
        limit: { min: 1, max: 100 },
        q:     { min: 1, max: 200 },
    },
});

const UUID_V4 =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/* Positive integer PK, 1..15 digits (fits in a JS safe integer
   up to 10^15, well under 2^53-1 ≈ 9.007e15). */
const NUMERIC_ID = /^[1-9]\d{0,14}$/;

/* Leading-zero form, e.g. "0007" — accepted then normalized. */
const NUMERIC_ID_WITH_LEADING_ZEROS = /^\d+$/;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const ALLOWED_LIST_STATUSES = Object.freeze([
    "pending",
    "approved",
    "rejected",
    "suspended",
]);

const ALLOWED_SORT_VALUES = Object.freeze([
    "newest",
    "oldest",
    "name_asc",
    "name_desc",
]);

const DEFAULT_SORT = "newest";

const CONTROL_CHARACTER_REGEX =
    /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

/* =========================================================
   LOGGER
========================================================= */

const LOG_SILENT =
    String(process.env.ADMIN_SELLER_LOG_SILENT || "false")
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

const LOGGER_PREFIX = "[ADMIN_SELLER_MW]";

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

function parseContentType(headerValue) {
    if (typeof headerValue !== "string") return "";
    return headerValue.split(";")[0].trim().toLowerCase();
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
   SELLER ID — PURE HELPERS
   ========================================================= */

/**
 * Parse a seller id from a route param.
 * Returns:
 *   { kind: "numeric", value: "7" }   for integer PKs
 *   { kind: "uuid",    value: "<lc uuid>" } for UUID v4
 *   null                              if invalid
 *
 * Rules:
 *   - string input only
 *   - trimmed
 *   - numeric form: digits only, optional leading zeros,
 *     normalized (leading zeros stripped), must be >= 1 and
 *     fit in a JS safe integer
 *   - uuid form: canonical UUID v4, case-insensitive
 */
function parseSellerIdParam(value) {
    if (!isPlainString(value)) return null;

    const raw = value.trim();
    if (!raw) return null;

    /* UUID v4 first (it contains dashes, so no overlap). */
    const lowered = raw.toLowerCase();
    if (UUID_V4.test(lowered)) {
        return { kind: "uuid", value: lowered };
    }

    /* Numeric form. */
    if (!NUMERIC_ID_WITH_LEADING_ZEROS.test(raw)) return null;

    const stripped = raw.replace(/^0+/, "");
    if (!stripped) return null; /* "0" or "000" */

    if (!NUMERIC_ID.test(stripped)) return null;

    const n = Number(stripped);
    if (!Number.isSafeInteger(n) || n <= 0) return null;

    return { kind: "numeric", value: String(n) };
}

function isValidSellerId(value) {
    return parseSellerIdParam(value) !== null;
}

/* =========================================================
   JSON BODY GUARD
========================================================= */

function requireJsonBody(req, res, next) {
    const mediaType = parseContentType(req.headers["content-type"]);

    if (!mediaType) {
        if (req.body === undefined || req.body === null) req.body = {};
        return next();
    }

    if (mediaType !== "application/json") {
        return unsupportedMediaType(
            res,
            "Content-Type must be application/json."
        );
    }

    if (req.body === undefined || req.body === null) {
        req.body = {};
    }

    if (
        typeof req.body !== "object" ||
        Array.isArray(req.body) ||
        req.body === null
    ) {
        return badRequest(
            res,
            "SELLER_INVALID_INPUT",
            "Request body must be a JSON object."
        );
    }

    setNoStore(res);

    return next();
}

/* =========================================================
   PARAM VALIDATION  (integer PK OR UUID v4)
========================================================= */

function validateSellerIdParam(req, res, next) {
    const raw = req.params?.id;
    const parsed = parseSellerIdParam(raw);

    if (!parsed) {
        return badRequest(
            res,
            "SELLER_INVALID_ID",
            "Seller id must be a positive integer or a UUID v4."
        );
    }

    /* Normalize for downstream consumers. */
    req.params.id = parsed.value;
    req.sellerId = parsed;

    return next();
}

/* =========================================================
   EMPTY BODY VALIDATOR
========================================================= */

function validateEmptyBody(req, res, next) {
    const body = req.body || {};
    const extra = Object.keys(body);

    if (extra.length > 0) {
        return badRequest(
            res,
            "SELLER_INVALID_INPUT",
            `Unexpected fields: ${extra.join(", ")}.`
        );
    }

    return next();
}

/* =========================================================
   REJECT / SUSPEND BODY VALIDATOR
========================================================= */

function validateRejectSellerBody(req, res, next) {
    const body = req.body || {};

    const allowed = new Set(["reason"]);
    const extra = Object.keys(body).filter((k) => !allowed.has(k));

    if (extra.length > 0) {
        return badRequest(
            res,
            "SELLER_INVALID_INPUT",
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
            "SELLER_INVALID_INPUT",
            "reason must be a string."
        );
    }

    const clean = body.reason.trim();

    if (clean.length > LIMITS.reason.max) {
        return badRequest(
            res,
            "SELLER_INVALID_INPUT",
            `reason must be at most ${LIMITS.reason.max} characters.`
        );
    }

    req.body.reason = clean.length === 0 ? null : clean;

    return next();
}

const validateSuspendSellerBody = validateRejectSellerBody;

/* =========================================================
   SEED BODY VALIDATOR
========================================================= */

function validateSeedSellerBody(req, res, next) {
    const body = req.body || {};

    const allowed = new Set(["name", "email"]);
    const extra = Object.keys(body).filter((k) => !allowed.has(k));

    if (extra.length > 0) {
        return badRequest(
            res,
            "SELLER_INVALID_INPUT",
            `Unexpected fields: ${extra.join(", ")}.`
        );
    }

    if (body.name !== undefined && body.name !== null) {
        if (!isPlainString(body.name)) {
            return badRequest(
                res,
                "SELLER_INVALID_INPUT",
                "name must be a string."
            );
        }

        const clean = body.name.trim();

        if (CONTROL_CHARACTER_REGEX.test(clean)) {
            return badRequest(
                res,
                "SELLER_INVALID_INPUT",
                "name contains invalid control characters."
            );
        }

        if (
            clean.length < LIMITS.name.min ||
            clean.length > LIMITS.name.max
        ) {
            return badRequest(
                res,
                "SELLER_INVALID_INPUT",
                `name must be between ${LIMITS.name.min} and ${LIMITS.name.max} characters.`
            );
        }

        req.body.name = clean;
    } else {
        req.body.name = null;
    }

    if (body.email !== undefined && body.email !== null) {
        if (!isPlainString(body.email)) {
            return badRequest(
                res,
                "SELLER_INVALID_INPUT",
                "email must be a string."
            );
        }

        const clean = body.email.trim().toLowerCase();

        if (
            clean.length < LIMITS.email.min ||
            clean.length > LIMITS.email.max
        ) {
            return badRequest(
                res,
                "SELLER_INVALID_INPUT",
                `email must be between ${LIMITS.email.min} and ${LIMITS.email.max} characters.`
            );
        }

        if (!EMAIL_PATTERN.test(clean)) {
            return badRequest(
                res,
                "SELLER_INVALID_INPUT",
                "email must be a valid address."
            );
        }

        req.body.email = clean;
    } else {
        req.body.email = null;
    }

    return next();
}

/* =========================================================
   LIST QUERY VALIDATOR
========================================================= */

const LIST_ALLOWED_KEYS = Object.freeze([
    "page",
    "limit",
    "status",
    "q",
    "sort",
]);

function validateListQuery(req, res, next) {
    const query = req.query || {};

    const extra = Object.keys(query).filter(
        (k) => !LIST_ALLOWED_KEYS.includes(k)
    );
    if (extra.length > 0) {
        return badRequest(
            res,
            "SELLER_INVALID_QUERY",
            `Unexpected query parameters: ${extra.join(", ")}.`
        );
    }

    /* ---- page ---- */
    let page = 1;
    if (query.page !== undefined && query.page !== "") {
        const raw = String(query.page).trim();
        if (!/^\d+$/.test(raw)) {
            return badRequest(
                res,
                "SELLER_INVALID_QUERY",
                "page must be a positive integer."
            );
        }
        const n = Number(raw);
        if (
            !Number.isSafeInteger(n) ||
            n < LIMITS.list.page.min ||
            n > LIMITS.list.page.max
        ) {
            return badRequest(
                res,
                "SELLER_INVALID_QUERY",
                `page must be between ${LIMITS.list.page.min} and ${LIMITS.list.page.max}.`
            );
        }
        page = n;
    }

    /* ---- limit ---- */
    let limit = 20;
    if (query.limit !== undefined && query.limit !== "") {
        const raw = String(query.limit).trim();
        if (!/^\d+$/.test(raw)) {
            return badRequest(
                res,
                "SELLER_INVALID_QUERY",
                "limit must be a positive integer."
            );
        }
        const n = Number(raw);
        if (
            !Number.isSafeInteger(n) ||
            n < LIMITS.list.limit.min ||
            n > LIMITS.list.limit.max
        ) {
            return badRequest(
                res,
                "SELLER_INVALID_QUERY",
                `limit must be between ${LIMITS.list.limit.min} and ${LIMITS.list.limit.max}.`
            );
        }
        limit = n;
    }

    /* ---- status ---- */
    let status = null;
    if (query.status !== undefined && query.status !== "") {
        if (typeof query.status !== "string") {
            return badRequest(
                res,
                "SELLER_INVALID_QUERY",
                "status must be a string."
            );
        }

        const clean = query.status.trim().toLowerCase();

        if (!ALLOWED_LIST_STATUSES.includes(clean)) {
            return badRequest(
                res,
                "SELLER_INVALID_QUERY",
                `status must be one of: ${ALLOWED_LIST_STATUSES.join(", ")}.`
            );
        }
        status = clean;
    }

    /* ---- q (search) ---- */
    let q = null;
    if (query.q !== undefined && query.q !== "") {
        if (typeof query.q !== "string") {
            return badRequest(
                res,
                "SELLER_INVALID_QUERY",
                "q must be a string."
            );
        }

        const clean = query.q.trim();

        if (
            clean.length < LIMITS.list.q.min ||
            clean.length > LIMITS.list.q.max
        ) {
            return badRequest(
                res,
                "SELLER_INVALID_QUERY",
                `q must be between ${LIMITS.list.q.min} and ${LIMITS.list.q.max} characters.`
            );
        }

        if (CONTROL_CHARACTER_REGEX.test(clean)) {
            return badRequest(
                res,
                "SELLER_INVALID_QUERY",
                "q contains invalid control characters."
            );
        }

        q = clean;
    }

    /* ---- sort ---- */
    let sort = DEFAULT_SORT;
    if (query.sort !== undefined && query.sort !== "") {
        if (typeof query.sort !== "string") {
            return badRequest(
                res,
                "SELLER_INVALID_QUERY",
                "sort must be a string."
            );
        }

        const clean = query.sort.trim().toLowerCase();

        if (!ALLOWED_SORT_VALUES.includes(clean)) {
            return badRequest(
                res,
                "SELLER_INVALID_QUERY",
                `sort must be one of: ${ALLOWED_SORT_VALUES.join(", ")}.`
            );
        }
        sort = clean;
    }

    req.query.page = String(page);
    req.query.limit = String(limit);
    if (status !== null) req.query.status = status;
    else delete req.query.status;
    if (q !== null) req.query.q = q;
    else delete req.query.q;
    req.query.sort = sort;

    req.normalizedQuery = { page, limit, status, q, sort };

    return next();
}

/* =========================================================
   IN-MEMORY RATE LIMITER
========================================================= */

const DEFAULT_RATE_LIMIT = Object.freeze({
    windowMs: 60 * 1000,
    max: 120,
    maxBuckets: 50000,
    key: "default",
    onUnknownIp: "throttle",
});

const ALLOWED_ON_UNKNOWN_IP = Object.freeze([
    "throttle",
    "reject",
    "allow",
]);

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

    const fromReqIp = normalizeIp(req.ip);
    if (fromReqIp) return fromReqIp;

    const fromSocket = normalizeIp(req.socket?.remoteAddress);
    if (fromSocket) return fromSocket;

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

    return `ip:${resolveClientIp(req)}`;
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
        if (skipIf) {
            try {
                if (skipIf(req, res)) return next();
            } catch (skipError) {
                logger.warn("ratelimit.skipIf.error", {
                    error_message:
                        skipError?.message || String(skipError),
                });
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
                    error_message:
                        genError?.message || String(genError),
                });
                bucketKey = resolveAdminBucketKey(req);
            }
        } else {
            bucketKey = resolveAdminBucketKey(req);
        }

        const isUnknown = bucketKey === "ip:unknown";

        if (isUnknown && onUnknownIp === "allow") {
            return next();
        }

        if (isUnknown && onUnknownIp === "reject") {
            return badRequest(
                res,
                "SELLER_INVALID_INPUT",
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
    DEFAULT_SORT,
    ALLOWED_ON_UNKNOWN_IP,
    ALLOWED_LIST_STATUSES,
    ALLOWED_SORT_VALUES,
    LIST_ALLOWED_KEYS,

    requireJsonBody,
    validateSellerIdParam,
    validateEmptyBody,
    validateRejectSellerBody,
    validateSuspendSellerBody,
    validateSeedSellerBody,
    validateListQuery,
    makeRateLimiter,

    /* Exposed for tests / composition. */
    parseContentType,
    normalizeIp,
    resolveClientIp,
    resolveAdminBucketKey,
    isValidSellerId,
    parseSellerIdParam,
    logger,
};