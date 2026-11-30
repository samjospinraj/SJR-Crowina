"use strict";

/* =========================================================
   SJR CROWNIA
   MODERATOR SELLER INPUT VALIDATION + RATE LIMIT

   FILE:
   src/middleware/moderator/validateModeratorSellerInput.js

   FIXES (this revision)
   ---------------------------------------------------------
   • SELLER_PERMISSIONS now includes `reactivate`. The
     moderator router exposes POST /sellers/:id/reactivate;
     without this entry, mounting requireSellerPermission
     ("reactivate") threw at boot with "unknown action".
   • assertCategoryScope now matches the Moderator model's
     canAccessCategory semantics for the empty-array case.
     Previously `[]` was treated as unrestricted here but as
     "no access" by the model; the two now agree (empty array
     = no access).
   • makeAuditActionWrapper now patches res.send and res.end
     in addition to res.json — previously a handler that
     returned 204 via res.end() silently skipped the audit.
   • makeAuditActionWrapper now wraps appendFn in
     Promise.resolve so a synchronous throw is caught, not
     uncaught.
   • validateRejectSellerBody now rejects control characters
     in `reason` (consistent with validateSeedSellerBody).
========================================================= */

/* =========================================================
   LIMITS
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

/* =========================================================
   REGEXES
========================================================= */

const UUID_V4 =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const NUMERIC_ID = /^[1-9]\d{0,14}$/;
const NUMERIC_ID_WITH_LEADING_ZEROS = /^\d+$/;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const CONTROL_CHARACTER_REGEX =
    /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

/* =========================================================
   ALLOWED VALUES
========================================================= */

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

/* Per-action permission. FIX: added `reactivate`. */
const SELLER_PERMISSIONS = Object.freeze({
    view:       "seller.view",
    approve:    "seller.approve",
    reject:     "seller.reject",
    suspend:    "seller.suspend",
    reactivate: "seller.reactivate",
});

/* =========================================================
   LOGGER
========================================================= */

const LOG_SILENT =
    String(process.env.MODERATOR_SELLER_LOG_SILENT || "false")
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

const LOGGER_PREFIX = "[MODERATOR_SELLER_MW]";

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
   LOW-LEVEL HELPERS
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

function forbidden(res, code, message) {
    setNoStore(res);
    return res.status(403).json({ success: false, code, message });
}

function unsupportedMediaType(res, message) {
    setNoStore(res);
    return res.status(415).json({
        success: false,
        code: "MODERATOR_UNSUPPORTED_MEDIA_TYPE",
        message,
    });
}

/* =========================================================
   SELLER ID — PURE HELPERS
========================================================= */

function parseSellerIdParam(value) {
    if (!isPlainString(value)) return null;

    const raw = value.trim();
    if (!raw) return null;

    const lowered = raw.toLowerCase();
    if (UUID_V4.test(lowered)) {
        return { kind: "uuid", value: lowered };
    }

    if (!NUMERIC_ID_WITH_LEADING_ZEROS.test(raw)) return null;

    const stripped = raw.replace(/^0+/, "");
    if (!stripped) return null;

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
   PARAM VALIDATION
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
   ---------------------------------------------------------
   FIX: reject control characters in `reason` (parity with
   validateSeedSellerBody).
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

    if (CONTROL_CHARACTER_REGEX.test(clean)) {
        return badRequest(
            res,
            "SELLER_INVALID_INPUT",
            "reason contains invalid control characters."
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
   IP HELPERS
========================================================= */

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

/* =========================================================
   MODERATOR BUCKET KEY
========================================================= */

function resolveModeratorBucketKey(req) {
    const mod = req.moderator;

    if (mod && typeof mod === "object") {
        if (typeof mod.uuid === "string" && mod.uuid) {
            return `moderator:${mod.uuid}`;
        }
        if (
            typeof mod.userId === "number" &&
            Number.isInteger(mod.userId) &&
            mod.userId > 0
        ) {
            return `moderator:${mod.userId}`;
        }
        if (typeof mod.id === "string" && mod.id) {
            return `moderator:${mod.id}`;
        }
        if (
            typeof mod.id === "number" &&
            Number.isInteger(mod.id) &&
            mod.id > 0
        ) {
            return `moderator:${mod.id}`;
        }
    }

    return `ip:${resolveClientIp(req)}`;
}

/* =========================================================
   RATE LIMITER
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
                        : resolveModeratorBucketKey(req);
            } catch (genError) {
                logger.warn("ratelimit.keyGenerator.error", {
                    error_message:
                        genError?.message || String(genError),
                });
                bucketKey = resolveModeratorBucketKey(req);
            }
        } else {
            bucketKey = resolveModeratorBucketKey(req);
        }

        const isUnknown = bucketKey === "ip:unknown";

        if (isUnknown && onUnknownIp === "allow") {
            return next();
        }

        if (isUnknown && onUnknownIp === "reject") {
            return forbidden(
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
                code: "MODERATOR_RATE_LIMITED",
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
   PERMISSION GATE
========================================================= */

function requireSellerPermission(action) {
    const requiredPermission = SELLER_PERMISSIONS[action];

    if (!requiredPermission) {
        throw new Error(
            `requireSellerPermission: unknown action "${action}".`
        );
    }

    return function sellerPermissionGuard(req, res, next) {
        const mod = req.moderator;

        if (!mod || typeof mod !== "object") {
            return forbidden(
                res,
                "MODERATOR_NOT_AUTHENTICATED",
                "Moderator identity is required."
            );
        }

        if (mod.isActive === false) {
            return forbidden(
                res,
                "MODERATOR_INACTIVE",
                "This moderator account is inactive."
            );
        }

        const perms = Array.isArray(mod.permissions)
            ? mod.permissions
            : [];

        if (!perms.includes(requiredPermission)) {
            logger.warn("permission.denied", {
                required: requiredPermission,
                moderator_id: mod.uuid || mod.id || null,
                moderator_user_id: mod.userId || null,
            });
            return forbidden(
                res,
                "MODERATOR_PERMISSION_DENIED",
                `You do not have the required permission: ${requiredPermission}.`
            );
        }

        req.requiredSellerPermission = requiredPermission;

        return next();
    };
}

/* =========================================================
   CATEGORY SCOPE HELPER
   ---------------------------------------------------------
   FIX: empty array now means "no access" — matches the
   Moderator model's canAccessCategory().
========================================================= */

function assertCategoryScope(req, categoryId) {
    const mod = req.moderator;
    const assigned = mod?.assignedCategoryIds;

    if (assigned === null || assigned === undefined) {
        return { ok: true };
    }
    if (!Array.isArray(assigned)) {
        return { ok: true };
    }

    const id = Number(categoryId);
    if (!Number.isInteger(id) || id <= 0) {
        return { ok: false, reason: "invalid_category_id" };
    }
    if (!assigned.includes(id)) {
        return { ok: false, reason: "outside_scope" };
    }
    return { ok: true };
}

function requireSellerCategoryScope(req, res, next) {
    const categoryId = req.sellerCategoryId;

    const check = assertCategoryScope(req, categoryId);
    if (check.ok) return next();

    logger.warn("category_scope.denied", {
        moderator_id: req.moderator?.uuid || req.moderator?.id || null,
        category_id: categoryId,
        reason: check.reason,
    });

    return forbidden(
        res,
        "MODERATOR_CATEGORY_OUT_OF_SCOPE",
        "You are not assigned to this category."
    );
}

/* =========================================================
   AUDIT LOG APPENDER
   ---------------------------------------------------------
   FIX: also patch res.send and res.end so 204 responses
   are audited. FIX: wrap appendFn in Promise.resolve so a
   synchronous throw is caught.
========================================================= */

function makeAuditActionWrapper(appendFn) {
    if (typeof appendFn !== "function") {
        return () => (req, res, next) => next();
    }

    return function auditAction(actionName) {
        const safeAction = String(actionName || "seller.unknown");

        return function auditActionMiddleware(req, res, next) {
            const mod = req.moderator || {};

            let emitted = false;
            function emitOnce(body) {
                if (emitted) return;
                emitted = true;

                const success =
                    typeof body?.success === "boolean"
                        ? body.success
                        : res.statusCode >= 200 && res.statusCode < 400;

                const payload = {
                    moderator: {
                        id: mod.uuid || mod.id || null,
                        userId: mod.userId || null,
                        email: mod.email || null,
                        role: mod.role || null,
                    },
                    action: safeAction,
                    permissionUsed: req.requiredSellerPermission || null,
                    targetType: "seller",
                    targetId: req.sellerId?.value || req.params?.id || null,
                    method: req.method || null,
                    path: req.originalUrl || req.url || null,
                    statusCode: res.statusCode,
                    ip: resolveClientIp(req),
                    userAgent: req.headers?.["user-agent"] || null,
                    success,
                    req,
                };

                try {
                    Promise.resolve(appendFn(payload)).catch((err) => {
                        logger.warn("audit.append.failed", {
                            message: err?.message,
                            code: err?.code,
                            action: safeAction,
                        });
                    });
                } catch (syncErr) {
                    logger.warn("audit.append.failed_sync", {
                        message: syncErr?.message,
                        code: syncErr?.code,
                        action: safeAction,
                    });
                }
            }

            const originalJson = res.json.bind(res);
            res.json = function patchedJson(body) {
                try {
                    return originalJson(body);
                } finally {
                    emitOnce(body);
                }
            };

            const originalSend = res.send.bind(res);
            res.send = function patchedSend(body) {
                try {
                    return originalSend(body);
                } finally {
                    emitOnce(body);
                }
            };

            const originalEnd = res.end.bind(res);
            res.end = function patchedEnd(...args) {
                try {
                    return originalEnd(...args);
                } finally {
                    emitOnce(null);
                }
            };

            return next();
        };
    };
}

/* =========================================================
   FACTORY
========================================================= */

function createModeratorSellerMiddleware({
    audit = null,
    rateLimit = DEFAULT_RATE_LIMIT,
} = {}) {
    return {
        requireJsonBody,
        validateSellerIdParam,
        validateEmptyBody,
        validateRejectSellerBody,
        validateSuspendSellerBody,
        validateSeedSellerBody,
        validateListQuery,

        requireSellerPermission,
        requireSellerCategoryScope,

        rateLimiter: makeRateLimiter(rateLimit),

        auditAction: makeAuditActionWrapper(audit),
    };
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
    SELLER_PERMISSIONS,

    requireJsonBody,
    validateSellerIdParam,
    validateEmptyBody,
    validateRejectSellerBody,
    validateSuspendSellerBody,
    validateSeedSellerBody,
    validateListQuery,

    requireSellerPermission,
    requireSellerCategoryScope,
    assertCategoryScope,

    makeRateLimiter,

    createModeratorSellerMiddleware,

    parseContentType,
    normalizeIp,
    resolveClientIp,
    resolveModeratorBucketKey,
    isValidSellerId,
    parseSellerIdParam,
    makeAuditActionWrapper,
    logger,
};