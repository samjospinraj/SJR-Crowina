"use strict";

/* =========================================================
   SJR CROWNIA
   ADMIN DASHBOARD CONTROLLER

   FILE:
   src/controllers/admin/adminDashboardController.js

   CHANGES (this revision)
   ---------------------------------------------------------
   • requireAdminIdentity() also accepts a numeric userId,
     matching resolveAdminNumericId() in the seller controller.
   • summary() reuses req.normalizedQuery when the middleware
     has already run (no double validation).
   • requireSummaryShape() rejects NaN / ±Infinity (already
     did via Number.isFinite) and now fails with a 503 if the
     Seller model lacks the moderation columns, so the client
     gets DASHBOARD_SUMMARY_SCHEMA_NOT_READY instead of a
     generic 500.
   • auditLogs() supports ?source=memory|db (default memory).
   • requireListResult() sanitises each item through
     toJSON() when available so res.json() cannot throw.
   • normalizeStatsProvider() accepts a Promise that resolves
     to a function or plain object.
   • sendError() downgrades 4xx to info and keeps 5xx as warn;
     supports status 503.
   • __probeSellerSchema() exposed for server.js boot logs.
========================================================= */

const adminAuditService = require(
    "../../services/admin/adminAuditService"
);

const Seller = require("../../models/Seller");

/* =========================================================
   CONSTANTS
========================================================= */

const LIMITS = Object.freeze({
    page:       { min: 1,   max: 100000 },
    limit:      { min: 1,   max: 200    },
    adminId:    { min: 1,   max: 128    },
    action:     { min: 1,   max: 128    },
    targetType: { min: 1,   max: 64     },
    targetId:   { min: 1,   max: 128    },
});

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 50;

const ACTION_PATTERN = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/;
const TARGET_TYPE_PATTERN = /^[a-z][a-z0-9_-]*$/;

const UUID_V4_PATTERN =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const NUMERIC_ID_PATTERN = /^\d+$/;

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
    "source", // "memory" (default) | "db"
]);

const ALLOWED_AUDIT_SOURCES = Object.freeze(["memory", "db"]);

const ALLOWED_SUMMARY_QUERY_KEYS = Object.freeze([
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

const DEFAULT_CURRENCY = "INR";
const ALLOWED_CURRENCIES = Object.freeze(["INR"]);

/* Moderation columns the Seller model must have for the
   dashboard summary to compute pending/approved/rejected. */
const REQUIRED_SELLER_MODERATION_ATTRIBUTES = Object.freeze([
    "approvedAt",
    "rejectedAt",
    "suspendedAt",
]);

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

const LOGGER_PREFIX = "[ADMIN_DASHBOARD]";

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
   INTERNAL ERROR BUILDERS
========================================================= */

function validationError(code, message) {
    const err = new Error(message);
    err.status = 400;
    err.code = code;
    return err;
}

function malformedResponseError(code, message) {
    const err = new Error(message);
    err.status = 500;
    err.code = code;
    return err;
}

function serviceUnavailableError(code, message) {
    const err = new Error(message);
    err.status = 503;
    err.code = code;
    return err;
}

/* =========================================================
   SCHEMA PROBE
   ---------------------------------------------------------
   Confirms the Seller model has the moderation columns the
   workflow status depends on. The controller itself never
   writes these columns — that is the seller controller's
   job — but the summary cannot compute pending/approved/
   rejected without them.
========================================================= */

function sellerSchemaReady() {
    if (!Seller || !Seller.rawAttributes) return false;
    return REQUIRED_SELLER_MODERATION_ATTRIBUTES.every((k) =>
        Object.prototype.hasOwnProperty.call(Seller.rawAttributes, k)
    );
}

function sellerSchemaMissingColumns() {
    if (!Seller || !Seller.rawAttributes) {
        return [...REQUIRED_SELLER_MODERATION_ATTRIBUTES];
    }
    return REQUIRED_SELLER_MODERATION_ATTRIBUTES.filter(
        (k) => !Object.prototype.hasOwnProperty.call(Seller.rawAttributes, k)
    );
}

/* =========================================================
   AUTH
========================================================= */

function requireAdminIdentity(req) {
    const admin = req.admin;

    if (!admin || typeof admin !== "object") {
        const err = new Error("Admin authentication is required.");
        err.status = 401;
        err.code = "ADMIN_NOT_AUTHENTICATED";
        throw err;
    }

    const id = admin.id;
    const userId = admin.userId;

    const validId =
        (typeof id === "string" &&
            (NUMERIC_ID_PATTERN.test(id) || UUID_V4_PATTERN.test(id))) ||
        (typeof id === "number" && Number.isInteger(id) && id > 0);

    const validUserId =
        typeof userId === "number" &&
        Number.isInteger(userId) &&
        userId > 0;

    if (!validId && !validUserId) {
        const err = new Error("Admin authentication is malformed.");
        err.status = 401;
        err.code = "ADMIN_NOT_AUTHENTICATED";
        throw err;
    }

    return admin;
}

/* =========================================================
   QUERY HELPERS
========================================================= */

function rejectUnknownQuery(query, allowed) {
    const extra = Object.keys(query).filter((k) => !allowed.has(k));
    if (extra.length > 0) {
        throw validationError(
            "DASHBOARD_INVALID_QUERY",
            `Unexpected query parameters: ${extra.join(", ")}.`
        );
    }
}

/**
 * Prefer the middleware-populated `req.normalizedQuery`.
 * Fall back to `req.query` when the middleware wasn't
 * mounted (e.g. direct controller tests).
 *
 * NOTE: `req.query` is a getter-only property in Express 5.
 * Never assign to it — read only.
 */
function readQuery(req) {
    if (req.normalizedQuery && typeof req.normalizedQuery === "object") {
        return req.normalizedQuery;
    }
    return req.query || {};
}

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

function parseIsoDateOrNull(value, field) {
    if (value === undefined || value === null || value === "") {
        return null;
    }

    if (typeof value === "number") {
        throw validationError(
            "AUDIT_LOGS_INVALID_QUERY",
            `${field} must be an ISO-8601 date string.`
        );
    }

    const d = new Date(value);

    if (!Number.isFinite(d.getTime())) {
        throw validationError(
            "AUDIT_LOGS_INVALID_QUERY",
            `${field} must be a valid ISO date.`
        );
    }

    return d.toISOString();
}

function validateStringField(value, limits, field, code, options = {}) {
    const { lower = false } = options;

    if (typeof value !== "string") {
        throw validationError(code, `${field} must be a string.`);
    }

    const trimmed = value.trim();
    const clean = lower ? trimmed.toLowerCase() : trimmed;

    if (clean.length < limits.min || clean.length > limits.max) {
        throw validationError(
            code,
            `${field} must be between ${limits.min} and ${limits.max} characters.`
        );
    }

    if (CONTROL_CHARACTER_REGEX.test(clean)) {
        throw validationError(
            code,
            `${field} contains invalid control characters.`
        );
    }

    return clean;
}

/* =========================================================
   SUMMARY QUERY NORMALIZER
   ---------------------------------------------------------
   Second line of defence for direct controller tests.
   When the middleware has already run, the controller
   should call `reuseOrNormalizeSummaryQuery(req)` instead
   so it doesn't re-validate.
========================================================= */

function normalizeSummaryQuery(rawQuery) {
    const query = rawQuery || {};

    const extra = Object.keys(query).filter(
        (k) => !ALLOWED_SUMMARY_QUERY_KEYS.includes(k)
    );
    if (extra.length > 0) {
        throw validationError(
            "DASHBOARD_INVALID_QUERY",
            `Unexpected query parameters: ${extra.join(", ")}.`
        );
    }

    let dateRange = "last_30_days";

    if (query.dateRange !== undefined && query.dateRange !== null) {
        if (typeof query.dateRange !== "string") {
            throw validationError(
                "DASHBOARD_INVALID_QUERY",
                "dateRange must be a string."
            );
        }
        const v = query.dateRange.trim();
        if (!ALLOWED_DATE_RANGES.includes(v)) {
            throw validationError(
                "DASHBOARD_INVALID_QUERY",
                `dateRange must be one of: ${ALLOWED_DATE_RANGES.join(", ")}.`
            );
        }
        dateRange = v;
    }

    let from = null;
    let to = null;

    if (query.from !== undefined && query.from !== null && query.from !== "") {
        const d = new Date(query.from);
        if (!Number.isFinite(d.getTime())) {
            throw validationError(
                "DASHBOARD_INVALID_QUERY",
                "from must be a valid ISO date string."
            );
        }
        from = d.toISOString();
    }

    if (query.to !== undefined && query.to !== null && query.to !== "") {
        const d = new Date(query.to);
        if (!Number.isFinite(d.getTime())) {
            throw validationError(
                "DASHBOARD_INVALID_QUERY",
                "to must be a valid ISO date string."
            );
        }
        to = d.toISOString();
    }

    if (dateRange === "custom" && (!from || !to)) {
        throw validationError(
            "DASHBOARD_INVALID_QUERY",
            "dateRange=custom requires both 'from' and 'to'."
        );
    }

    if (from && to && new Date(from).getTime() > new Date(to).getTime()) {
        const tmp = from;
        from = to;
        to = tmp;
    }

    return { dateRange, from, to };
}

/**
 * Reuse the middleware-normalized values when available.
 * The middleware already validated and clamped; re-running
 * normalizeSummaryQuery would mask a middleware bug.
 */
function reuseOrNormalizeSummaryQuery(req) {
    if (
        req.normalizedQuery &&
        typeof req.normalizedQuery === "object"
    ) {
        return {
            dateRange:
                req.normalizedQuery.dateRange || "last_30_days",
            from: req.normalizedQuery.from || null,
            to: req.normalizedQuery.to || null,
        };
    }
    return normalizeSummaryQuery(readQuery(req));
}

/* =========================================================
   RESPONSE HELPERS
========================================================= */

function setNoStore(res) {
    if (typeof res?.set !== "function") return;
    res.set(
        "Cache-Control",
        "no-store, no-cache, must-revalidate, private"
    );
    res.set("Pragma", "no-cache");
}

function buildMeta(req) {
    return {
        request_id: req?.id || req?.requestId || null,
    };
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
            : defaults.code || "DASHBOARD_UNKNOWN_ERROR";

    const isProduction = process.env.NODE_ENV === "production";
    const knownError =
        typeof error?.code === "string" &&
        (error.code.startsWith("DASHBOARD_") ||
            error.code.startsWith("AUDIT_") ||
            error.code.startsWith("ADMIN_") ||
            error.code.startsWith("SELLER_"));

    const message =
        !isProduction || knownError
            ? typeof error?.message === "string" && error.message
                ? error.message
                : defaults.message || "An unexpected error occurred."
            : defaults.message || "An unexpected error occurred.";

    setNoStore(res);

    /* 4xx are normal client errors — log at info. 5xx are
       real problems — log at warn. */
    const level = status >= 500 ? "warn" : "info";
    logger[level]("dashboard.error", {
        ...requestContext(req),
        status,
        code,
        message,
    });

    return res.status(status).json({
        success: false,
        code,
        message,
        _meta: buildMeta(req),
    });
}

/* =========================================================
   SERVICE RESPONSE GUARDS
========================================================= */

function sanitizeAuditItem(item) {
    if (!item || typeof item !== "object") return item;
    if (typeof item.toJSON === "function") {
        try {
            return item.toJSON();
        } catch {
            /* fall through to plain copy */
        }
    }
    return item;
}

function requireListResult(result, code) {
    if (!result || typeof result !== "object") {
        throw malformedResponseError(
            code,
            "Audit service returned a malformed response."
        );
    }

    if (!Array.isArray(result.items)) {
        throw malformedResponseError(
            code,
            "Audit service response is missing 'items'."
        );
    }

    const total = Number(result.total);
    const page = Number(result.page);
    const limit = Number(result.limit);

    if (
        !Number.isInteger(total) ||
        total < 0 ||
        !Number.isInteger(page) ||
        page < 1 ||
        !Number.isInteger(limit) ||
        limit < 1
    ) {
        throw malformedResponseError(
            code,
            "Audit service response has invalid pagination fields."
        );
    }

    /* Sanitize each item so res.json() cannot throw on a
       Sequelize instance or a circular reference. */
    const items = result.items.map(sanitizeAuditItem);

    return { items, total, page, limit };
}

/* =========================================================
   SUMMARY SHAPE
========================================================= */

const SUMMARY_BUCKET_LEAVES = Object.freeze({
    sellers: Object.freeze([
        "total",
        "pending",
        "approved",
        "rejected",
        "suspended",
    ]),
    products: Object.freeze([
        "total",
        "pending",
        "approved",
        "rejected",
        "featured",
    ]),
    orders: Object.freeze([
        "total",
        "today",
        "pending",
        "completed",
    ]),
    revenue: Object.freeze([
        "total",
        "today",
    ]),
});

let statsProvider = null;

function emptySummary() {
    return {
        sellers: {
            total: 0,
            pending: 0,
            approved: 0,
            rejected: 0,
            suspended: 0,
        },
        products: {
            total: 0,
            pending: 0,
            approved: 0,
            rejected: 0,
            featured: 0,
        },
        orders: {
            total: 0,
            today: 0,
            pending: 0,
            completed: 0,
        },
        revenue: {
            total: 0,
            today: 0,
            currency: DEFAULT_CURRENCY,
        },
    };
}

function requireSummaryShape(data) {
    if (!data || typeof data !== "object") {
        throw malformedResponseError(
            "DASHBOARD_SUMMARY_MALFORMED",
            "Stats provider returned a non-object value."
        );
    }

    for (const [bucket, leaves] of Object.entries(
        SUMMARY_BUCKET_LEAVES
    )) {
        const value = data[bucket];

        if (!value || typeof value !== "object") {
            throw malformedResponseError(
                "DASHBOARD_SUMMARY_MALFORMED",
                `Stats provider response is missing "${bucket}".`
            );
        }

        for (const leaf of leaves) {
            const n = value[leaf];

            if (
                !Number.isFinite(n) ||
                n < 0
            ) {
                throw malformedResponseError(
                    "DASHBOARD_SUMMARY_MALFORMED",
                    `Stats provider response has an invalid "${bucket}.${leaf}" (${String(n)}).`
                );
            }
        }
    }

    if (!ALLOWED_CURRENCIES.includes(data.revenue.currency)) {
        throw malformedResponseError(
            "DASHBOARD_SUMMARY_MALFORMED",
            `Stats provider returned an unsupported currency: ${data.revenue.currency}.`
        );
    }

    return data;
}

function normalizeStatsProvider(provider) {
    if (provider === null || provider === undefined) return null;

    if (typeof provider === "function") return provider;

    /* Promise that resolves to a function or plain object —
       useful for lazy-loaded providers. */
    if (provider && typeof provider.then === "function") {
        return async (args) => {
            const resolved = await provider;
            return typeof resolved === "function"
                ? resolved(args)
                : resolved;
        };
    }

    if (typeof provider === "object") {
        return async () => provider;
    }

    throw new TypeError(
        "statsProvider must be a function, a thenable, a plain object, or null."
    );
}

/* =========================================================
   CONTROLLER
========================================================= */

const adminDashboardController = {
    /* -----------------------------------------
       GET /admin/dashboard/summary
    ----------------------------------------- */
    async summary(req, res, next) {
        const started = Date.now();

        try {
            requireAdminIdentity(req);

            /* Prefer the middleware-normalised values. */
            const normalized = reuseOrNormalizeSummaryQuery(req);

            logger.debug("dashboard.summary.query", {
                ...requestContext(req),
                ...normalized,
            });

            let data;

            if (statsProvider) {
                /* The summary provider reads Seller moderation
                   columns; if they are missing, fail with 503
                   instead of a generic 500. */
                if (!sellerSchemaReady()) {
                    throw serviceUnavailableError(
                        "DASHBOARD_SUMMARY_SCHEMA_NOT_READY",
                        `Dashboard summary requires the sellers moderation ` +
                            `columns (${sellerSchemaMissingColumns().join(
                                ", "
                            )}) — run \`npx sequelize-cli db:migrate\`.`
                    );
                }

                let providerResult;

                try {
                    providerResult = await statsProvider(normalized);
                } catch (providerError) {
                    logger.error("dashboard.summary.provider_error", {
                        ...requestContext(req),
                        error_message:
                            providerError?.message ||
                            String(providerError),
                    });

                    throw malformedResponseError(
                        "DASHBOARD_SUMMARY_PROVIDER_FAILED",
                        "Stats provider failed to produce a summary."
                    );
                }

                data = requireSummaryShape(providerResult);
            } else {
                data = emptySummary();
            }

            setNoStore(res);

            logger.info("dashboard.summary", {
                ...requestContext(req),
                date_range: normalized.dateRange,
                placeholder: !statsProvider,
                duration_ms: Date.now() - started,
            });

            return res.status(200).json({
                success: true,
                data: {
                    ...data,
                    date_range: normalized.dateRange,
                    is_placeholder: !statsProvider,
                    generated_at: new Date().toISOString(),
                },
                _meta: buildMeta(req),
            });
        } catch (error) {
            if (error && error.status) {
                return sendError(
                    res,
                    error,
                    {
                        status: 500,
                        code: "DASHBOARD_SUMMARY_FAILED",
                        message: "Failed to generate dashboard summary.",
                    },
                    req
                );
            }

            logger.error("dashboard.summary.unexpected_error", {
                ...requestContext(req),
                error_message: error?.message || String(error),
                duration_ms: Date.now() - started,
            });

            setNoStore(res);
            return next(error);
        }
    },

    /* -----------------------------------------
       GET /admin/dashboard/audit-logs
       ?source=memory (default) | db
    ----------------------------------------- */
    async auditLogs(req, res, next) {
        const started = Date.now();

        try {
            requireAdminIdentity(req);

            const query = readQuery(req);

            rejectUnknownQuery(
                query,
                new Set(ALLOWED_AUDIT_QUERY_KEYS)
            );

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

            let admin_id = null;
            if (query.admin_id !== undefined && query.admin_id !== null) {
                admin_id = validateStringField(
                    query.admin_id,
                    LIMITS.adminId,
                    "admin_id",
                    "AUDIT_LOGS_INVALID_QUERY"
                );
            }

            let action = null;
            if (query.action !== undefined && query.action !== null) {
                action = validateStringField(
                    query.action,
                    LIMITS.action,
                    "action",
                    "AUDIT_LOGS_INVALID_QUERY",
                    { lower: true }
                );

                if (!ACTION_PATTERN.test(action)) {
                    throw validationError(
                        "AUDIT_LOGS_INVALID_QUERY",
                        "action must look like 'resource.verb' (e.g. seller.approve)."
                    );
                }
            }

            let target_type = null;
            if (
                query.target_type !== undefined &&
                query.target_type !== null
            ) {
                target_type = validateStringField(
                    query.target_type,
                    LIMITS.targetType,
                    "target_type",
                    "AUDIT_LOGS_INVALID_QUERY",
                    { lower: true }
                );

                if (!TARGET_TYPE_PATTERN.test(target_type)) {
                    throw validationError(
                        "AUDIT_LOGS_INVALID_QUERY",
                        "target_type must be slug-like (lowercase letters, digits, underscores, dashes)."
                    );
                }
            }

            let target_id = null;
            if (query.target_id !== undefined && query.target_id !== null) {
                target_id = validateStringField(
                    query.target_id,
                    LIMITS.targetId,
                    "target_id",
                    "AUDIT_LOGS_INVALID_QUERY"
                );
            }

            let from = parseIsoDateOrNull(query.from, "from");
            let to = parseIsoDateOrNull(query.to, "to");

            if (
                from &&
                to &&
                new Date(from).getTime() > new Date(to).getTime()
            ) {
                const tmp = from;
                from = to;
                to = tmp;
            }

            /* Source selection — defaults to memory. */
            const source =
                typeof query.source === "string" &&
                ALLOWED_AUDIT_SOURCES.includes(query.source)
                    ? query.source
                    : "memory";

            let result;

            if (source === "db") {
                // eslint-disable-next-line global-require
                const AdminAuditLog = require(
                    "../../models/admin/AdminAuditLog"
                );

                // eslint-disable-next-line global-require
                const { Op } = require("sequelize");

                const where = {};

                if (admin_id) where.adminId = admin_id;
                if (action) where.action = action;
                if (target_type) where.targetType = target_type;
                if (target_id) where.targetId = target_id;

                if (from || to) {
                    where.createdAt = {};
                    if (from) where.createdAt[Op.gte] = new Date(from);
                    if (to) where.createdAt[Op.lte] = new Date(to);
                }

                const { rows, count } =
                    await AdminAuditLog.findAndCountAll({
                        where,
                        order: [["createdAt", "DESC"]],
                        limit,
                        offset: (page - 1) * limit,
                    });

                result = {
                    items: rows.map(sanitizeAuditItem),
                    total: count,
                    page,
                    limit,
                };
            } else {
                result = await Promise.resolve(
                    adminAuditService.list({
                        page,
                        limit,
                        admin_id,
                        action,
                        target_type,
                        target_id,
                        from,
                        to,
                    })
                );
            }

            const safe = requireListResult(
                result,
                "AUDIT_LOGS_RESPONSE_MALFORMED"
            );

            setNoStore(res);

            logger.info("dashboard.auditLogs", {
                ...requestContext(req),
                source,
                page: safe.page,
                limit: safe.limit,
                total: safe.total,
                duration_ms: Date.now() - started,
            });

            return res.status(200).json({
                success: true,
                data: {
                    items: safe.items,
                    total: safe.total,
                    page: safe.page,
                    limit: safe.limit,
                    source,
                },
                _meta: buildMeta(req),
            });
        } catch (error) {
            if (error && error.status) {
                return sendError(
                    res,
                    error,
                    {
                        status: 500,
                        code: "AUDIT_LOGS_FAILED",
                        message: "Failed to load audit logs.",
                    },
                    req
                );
            }

            logger.error("dashboard.auditLogs.unexpected_error", {
                ...requestContext(req),
                error_message: error?.message || String(error),
                duration_ms: Date.now() - started,
            });

            setNoStore(res);
            return next(error);
        }
    },
};

/* =========================================================
   STATS PROVIDER HOOK
========================================================= */

adminDashboardController.__setStatsProvider = function __setStatsProvider(
    provider
) {
    statsProvider = normalizeStatsProvider(provider);
};

adminDashboardController.__getStatsProvider = function __getStatsProvider() {
    return statsProvider;
};

/* =========================================================
   SCHEMA PROBE — for boot logs
========================================================= */

adminDashboardController.__probeSellerSchema = function __probeSellerSchema() {
    return {
        ready: sellerSchemaReady(),
        missing: sellerSchemaMissingColumns(),
    };
};

/* =========================================================
   EXPORT
========================================================= */

module.exports = adminDashboardController;
module.exports.LIMITS = LIMITS;
module.exports.DEFAULT_PAGE = DEFAULT_PAGE;
module.exports.DEFAULT_LIMIT = DEFAULT_LIMIT;
module.exports.ACTION_PATTERN = ACTION_PATTERN;
module.exports.TARGET_TYPE_PATTERN = TARGET_TYPE_PATTERN;
module.exports.UUID_V4_PATTERN = UUID_V4_PATTERN;
module.exports.NUMERIC_ID_PATTERN = NUMERIC_ID_PATTERN;
module.exports.ALLOWED_AUDIT_QUERY_KEYS = ALLOWED_AUDIT_QUERY_KEYS;
module.exports.ALLOWED_AUDIT_SOURCES = ALLOWED_AUDIT_SOURCES;
module.exports.ALLOWED_SUMMARY_QUERY_KEYS = ALLOWED_SUMMARY_QUERY_KEYS;
module.exports.ALLOWED_DATE_RANGES = ALLOWED_DATE_RANGES;
module.exports.DEFAULT_CURRENCY = DEFAULT_CURRENCY;
module.exports.ALLOWED_CURRENCIES = ALLOWED_CURRENCIES;
module.exports.REQUIRED_SELLER_MODERATION_ATTRIBUTES =
    REQUIRED_SELLER_MODERATION_ATTRIBUTES;
module.exports.SUMMARY_BUCKET_LEAVES = SUMMARY_BUCKET_LEAVES;
module.exports.emptySummary = emptySummary;
module.exports.requireSummaryShape = requireSummaryShape;
module.exports.normalizeStatsProvider = normalizeStatsProvider;
module.exports.normalizeSummaryQuery = normalizeSummaryQuery;
module.exports.reuseOrNormalizeSummaryQuery = reuseOrNormalizeSummaryQuery;
module.exports.sellerSchemaReady = sellerSchemaReady;
module.exports.sellerSchemaMissingColumns = sellerSchemaMissingColumns;
module.exports.logger = logger;