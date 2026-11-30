"use strict";

/* =========================================================
   SJR CROWNIA
   ADMIN DASHBOARD INPUT VALIDATION + RATE LIMIT

   FILE:
   src/middleware/admin/validateAdminDashboardInput.js

   RESPONSIBILITY
   ---------------------------------------------------------
   • Validate GET /admin/dashboard/summary query params
   • Validate GET /admin/dashboard/audit-logs query params
   • Light per-admin rate limiter

   CRITICAL NOTES
   ---------------------------------------------------------
   • NEVER reassign `req.query` — Express 5 / hardened
     IncomingMessage defines it as a getter-only property.
     Instead, expose the normalized values on
     `req.normalizedQuery` and mutate `req.query` in place
     (deleting unallowed keys, overwriting values).

   • `dateRange` is a valid summary query param with the
     enum: today | last_7_days | last_30_days | last_90_days |
     custom. Custom ranges must supply `from` and `to`.

   • Numeric query params must be integers — "1.5" falls
     back to the default instead of silently rounding.

   • `action` and `target_type` are lowercased before
     matching, consistent with how `adminAuditService`
     stores actions.

   • The rate limiter trusts X-Forwarded-For ONLY when
     Express has `trust proxy` enabled.

   • All responses set Cache-Control: no-store.
========================================================= */

/* =========================================================
   LIMITS  (single source of truth)
========================================================= */

const LIMITS = Object.freeze({
    page:       { min: 1, max: 100000 },
    limit:      { min: 1, max: 200    },
    adminId:    { min: 1, max: 128    },
    action:     { min: 1, max: 128    },
    targetType: { min: 1, max: 64     },
    targetId:   { min: 1, max: 128    },
});

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 50;

const ACTION_PATTERN = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/;
const TARGET_TYPE_PATTERN = /^[a-z][a-z0-9_-]*$/;

/* Control characters except tab (0x09), LF (0x0A), CR (0x0D). */
const CONTROL_CHARACTER_REGEX =
    /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

const ALLOWED_AUDIT_QUERY_KEYS = Object.freeze([
    "page",
    "limit",
    "admin_id",
    "action",
    "target_type",
    "target_id",
    "from",
    "to",
]);

/* =========================================================
   SUMMARY QUERY VOCABULARY
========================================================= */

const SUMMARY_QUERY_KEYS = Object.freeze([
    "dateRange",
    "from",
    "to",
]);

const ALLOWED_DATE_RANGES = Object.freeze([
    "today",
    "last_7_days",
    "last_30_days",
    "last_90_days",
    "custom",
]);

const DEFAULT_DATE_RANGE = "last_30_days";

/* =========================================================
   LOGGER
========================================================= */

const LOG_SILENT =
    String(process.env.ADMIN_DASHBOARD_LOG_SILENT || "false")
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

const LOGGER_PREFIX = "[ADMIN_DASHBOARD_MW]";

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

function badRequest(res, code, message) {
    setNoStore(res);
    return res.status(400).json({ success: false, code, message });
}

/**
 * Reject numeric timestamps. Callers must send an ISO-8601
 * string. Returns a Date or null.
 */
function parseDateOrNull(value) {
    if (value === undefined || value === null || value === "") {
        return null;
    }

    if (typeof value === "number") {
        return null;
    }

    const d = new Date(value);
    return Number.isFinite(d.getTime()) ? d : null;
}

/**
 * Parse an integer within [min, max]. Falls back to `fallback`
 * when the input is absent, non-numeric, or not an integer.
 */
function parseIntInRange(value, min, max, fallback) {
    if (value === undefined || value === null || value === "") {
        return fallback;
    }

    const raw = String(value).trim();

    if (!/^-?\d+$/.test(raw)) {
        return fallback;
    }

    const n = Number(raw);

    if (!Number.isSafeInteger(n)) return fallback;

    return Math.min(Math.max(n, min), max);
}

/**
 * Validate a string query param.
 */
function validateStringParam(value, limits, field, options = {}) {
    const { lower = false } = options;

    if (!isPlainString(value)) {
        return { ok: false, message: `${field} must be a string.` };
    }

    const trimmed = value.trim();
    const clean = lower ? trimmed.toLowerCase() : trimmed;

    if (clean.length < limits.min || clean.length > limits.max) {
        return {
            ok: false,
            message: `${field} must be between ${limits.min} and ${limits.max} characters.`,
        };
    }

    if (CONTROL_CHARACTER_REGEX.test(clean)) {
        return {
            ok: false,
            message: `${field} contains invalid control characters.`,
        };
    }

    return { ok: true, value: clean };
}

/**
 * Express 5-safe query writer.
 *
 * `req.query` may be defined as a getter-only property on
 * `IncomingMessage.prototype`. We therefore:
 *   1. Never reassign `req.query`.
 *   2. Mutate it in place (delete + set keys) when possible.
 *   3. Always attach the canonical shape to
 *      `req.normalizedQuery`, which is what the controller
 *      should prefer.
 *
 * If mutation throws (frozen object), we silently swallow —
 * `req.normalizedQuery` is the source of truth.
 */
function applyNormalizedQuery(req, normalized) {
    /* Always expose the canonical shape. */
    req.normalizedQuery = normalized;

    /* Best-effort in-place mutation of req.query. */
    const target = req.query;

    if (target && typeof target === "object") {
        try {
            /* Remove keys that aren't in the normalized shape. */
            for (const key of Object.keys(target)) {
                if (!Object.prototype.hasOwnProperty.call(normalized, key)) {
                    delete target[key];
                }
            }

            /* Overwrite / add keys from the normalized shape. */
            for (const [key, value] of Object.entries(normalized)) {
                if (value === undefined) continue;
                target[key] = value;
            }
        } catch {
            /* Frozen / getter-only — normalizedQuery is still set. */
        }
    }
}

/* =========================================================
   SUMMARY QUERY VALIDATOR
   ---------------------------------------------------------
   Accepts:
     dateRange=today | last_7_days | last_30_days |
               last_90_days | custom
     from=<ISO>   (required when dateRange=custom)
     to=<ISO>     (required when dateRange=custom)

   Any other key is rejected.
========================================================= */

function validateSummaryQuery(req, res, next) {
    const query = req.query || {};

    const extra = Object.keys(query).filter(
        (k) => !SUMMARY_QUERY_KEYS.includes(k)
    );

    if (extra.length > 0) {
        return badRequest(
            res,
            "DASHBOARD_INVALID_QUERY",
            `Unexpected query parameters: ${extra.join(", ")}.`
        );
    }

    /* dateRange */
    let dateRange = DEFAULT_DATE_RANGE;

    if (query.dateRange !== undefined) {
        const result = validateStringParam(
            query.dateRange,
            { min: 1, max: 32 },
            "dateRange"
        );

        if (!result.ok) {
            return badRequest(
                res,
                "DASHBOARD_INVALID_QUERY",
                result.message
            );
        }

        if (!ALLOWED_DATE_RANGES.includes(result.value)) {
            return badRequest(
                res,
                "DASHBOARD_INVALID_QUERY",
                `dateRange must be one of: ${ALLOWED_DATE_RANGES.join(", ")}.`
            );
        }

        dateRange = result.value;
    }

    /* from / to */
    let from = null;
    let to = null;

    if (query.from !== undefined) {
        const d = parseDateOrNull(query.from);
        if (!d) {
            return badRequest(
                res,
                "DASHBOARD_INVALID_QUERY",
                "from must be a valid ISO date string."
            );
        }
        from = d.toISOString();
    }

    if (query.to !== undefined) {
        const d = parseDateOrNull(query.to);
        if (!d) {
            return badRequest(
                res,
                "DASHBOARD_INVALID_QUERY",
                "to must be a valid ISO date string."
            );
        }
        to = d.toISOString();
    }

    /* Custom ranges MUST supply from + to. */
    if (dateRange === "custom" && (!from || !to)) {
        return badRequest(
            res,
            "DASHBOARD_INVALID_QUERY",
            "dateRange=custom requires both 'from' and 'to' ISO date strings."
        );
    }

    /* Swap reversed ranges. */
    if (from && to && new Date(from).getTime() > new Date(to).getTime()) {
        const tmp = from;
        from = to;
        to = tmp;
    }

    applyNormalizedQuery(req, {
        dateRange,
        from,
        to,
    });

    return next();
}

/* =========================================================
   AUDIT LOGS QUERY VALIDATOR
   ---------------------------------------------------------
   Normalizes the query and exposes it on
   `req.normalizedQuery`. Never reassigns `req.query`.
========================================================= */

function validateAuditLogsQuery(req, res, next) {
    const query = req.query || {};

    const extra = Object.keys(query).filter(
        (k) => !ALLOWED_AUDIT_QUERY_KEYS.includes(k)
    );

    if (extra.length > 0) {
        return badRequest(
            res,
            "AUDIT_LOGS_INVALID_QUERY",
            `Unexpected query parameters: ${extra.join(", ")}.`
        );
    }

    /* Pagination — integers only. */
    const page = parseIntInRange(
        query.page,
        LIMITS.page.min,
        LIMITS.page.max,
        DEFAULT_PAGE
    );

    const limit = parseIntInRange(
        query.limit,
        LIMITS.limit.min,
        LIMITS.limit.max,
        DEFAULT_LIMIT
    );

    /* admin_id */
    let admin_id = null;
    if (query.admin_id !== undefined) {
        const result = validateStringParam(
            query.admin_id,
            LIMITS.adminId,
            "admin_id"
        );
        if (!result.ok) {
            return badRequest(
                res,
                "AUDIT_LOGS_INVALID_QUERY",
                result.message
            );
        }
        admin_id = result.value;
    }

    /* action */
    let action = null;
    if (query.action !== undefined) {
        const result = validateStringParam(
            query.action,
            LIMITS.action,
            "action",
            { lower: true }
        );
        if (!result.ok) {
            return badRequest(
                res,
                "AUDIT_LOGS_INVALID_QUERY",
                result.message
            );
        }
        if (!ACTION_PATTERN.test(result.value)) {
            return badRequest(
                res,
                "AUDIT_LOGS_INVALID_QUERY",
                "action must look like 'resource.verb' (e.g. seller.approve)."
            );
        }
        action = result.value;
    }

    /* target_type */
    let target_type = null;
    if (query.target_type !== undefined) {
        const result = validateStringParam(
            query.target_type,
            LIMITS.targetType,
            "target_type",
            { lower: true }
        );
        if (!result.ok) {
            return badRequest(
                res,
                "AUDIT_LOGS_INVALID_QUERY",
                result.message
            );
        }
        if (!TARGET_TYPE_PATTERN.test(result.value)) {
            return badRequest(
                res,
                "AUDIT_LOGS_INVALID_QUERY",
                "target_type must be slug-like (lowercase letters, digits, underscores, dashes)."
            );
        }
        target_type = result.value;
    }

    /* target_id */
    let target_id = null;
    if (query.target_id !== undefined) {
        const result = validateStringParam(
            query.target_id,
            LIMITS.targetId,
            "target_id"
        );
        if (!result.ok) {
            return badRequest(
                res,
                "AUDIT_LOGS_INVALID_QUERY",
                result.message
            );
        }
        target_id = result.value;
    }

    /* from / to */
    let from = null;
    let to = null;

    if (query.from !== undefined) {
        const d = parseDateOrNull(query.from);
        if (!d) {
            return badRequest(
                res,
                "AUDIT_LOGS_INVALID_QUERY",
                "from must be a valid ISO date string."
            );
        }
        from = d.toISOString();
    }

    if (query.to !== undefined) {
        const d = parseDateOrNull(query.to);
        if (!d) {
            return badRequest(
                res,
                "AUDIT_LOGS_INVALID_QUERY",
                "to must be a valid ISO date string."
            );
        }
        to = d.toISOString();
    }

    /* Swap reversed ranges. */
    if (from && to && new Date(from).getTime() > new Date(to).getTime()) {
        const tmp = from;
        from = to;
        to = tmp;
    }

    applyNormalizedQuery(req, {
        page,
        limit,
        admin_id,
        action,
        target_type,
        target_id,
        from,
        to,
    });

    return next();
}

/* =========================================================
   IN-MEMORY RATE LIMITER
   ---------------------------------------------------------
   (Unchanged — but included for completeness.)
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
                "DASHBOARD_INVALID_INPUT",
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
    DEFAULT_PAGE,
    DEFAULT_LIMIT,
    DEFAULT_RATE_LIMIT,
    ALLOWED_ON_UNKNOWN_IP,
    ALLOWED_AUDIT_QUERY_KEYS,
    SUMMARY_QUERY_KEYS,
    ALLOWED_DATE_RANGES,
    DEFAULT_DATE_RANGE,
    ACTION_PATTERN,
    TARGET_TYPE_PATTERN,

    validateSummaryQuery,
    validateAuditLogsQuery,
    makeRateLimiter,

    /* Exposed for tests / composition. */
    parseDateOrNull,
    parseIntInRange,
    validateStringParam,
    applyNormalizedQuery,
    normalizeIp,
    resolveClientIp,
    resolveAdminBucketKey,
    logger,
};