"use strict";

/* =========================================================
   SJR CROWNIA
   GLOBAL ERROR MIDDLEWARE
   FILE: src/middleware/errorMiddleware.js
========================================================= */

const IS_PRODUCTION = process.env.NODE_ENV === "production";

/* =========================================================
   HELPERS
   ========================================================= */

function setNoStore(res) {
    if (typeof res?.set !== "function") return;
    try {
        res.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
        res.set("Pragma", "no-cache");
    } catch {
        /* headers already sent or frozen — ignore */
    }
}

function buildMeta(req) {
    return { request_id: req?.id || req?.requestId || null };
}

function logError(err, req) {
    console.error("==============================================");
    console.error("❌ DATABASE / SERVER ERROR");
    console.error("Name:", err?.name);
    console.error("Message:", err?.message);
    console.error("Code:", err?.code || "n/a");
    console.error("Status:", err?.status || err?.statusCode || "n/a");
    console.error("Method:", req?.method || "n/a");
    console.error("Path:", req?.originalUrl || req?.url || "n/a");
    console.error("Request ID:", req?.id || req?.requestId || "n/a");
    console.error("SQL:", err?.sql || "No SQL available");
    console.error("Original:", err?.original?.message || "No original error");

    if (!IS_PRODUCTION && err?.stack) {
        console.error("Stack:", err.stack);
    }
    console.error("==============================================");
}

function devErrorDetail(err) {
    if (IS_PRODUCTION) return {};
    return {
        error: {
            name: err?.name || null,
            message: err?.message || null,
            code: err?.code || null,
            sql: err?.sql || null,
            original: err?.original?.message || null,
            stack: err?.stack || null,
        },
    };
}

function classifyBodyParserError(err) {
    if (!err) return null;

    const type = typeof err.type === "string" ? err.type : "";
    const status =
        Number.isInteger(err.status) && err.status >= 400
            ? err.status
            : Number.isInteger(err.statusCode) && err.statusCode >= 400
            ? err.statusCode
            : null;

    if (type === "entity.too.large" || status === 413) {
        return {
            httpStatus: 413,
            code: "PAYLOAD_TOO_LARGE",
            message: "Request body exceeds the allowed size.",
        };
    }

    if (type === "charset.unsupported" || type === "encoding.unsupported" || status === 415) {
        return {
            httpStatus: 415,
            code: "UNSUPPORTED_MEDIA_TYPE",
            message: "Request body uses an unsupported charset or encoding.",
        };
    }

    if (
        type === "entity.parse.failed" ||
        err instanceof SyntaxError ||
        err.name === "SyntaxError" ||
        (status === 400 && type === "entity.parse.failed")
    ) {
        return {
            httpStatus: 400,
            code: "INVALID_JSON",
            message: "Request body is not valid JSON.",
        };
    }

    return null;
}

/* =========================================================
   ERROR MIDDLEWARE
   ========================================================= */

// eslint-disable-next-line no-unused-vars
const errorMiddleware = (err, req, res, next) => {
    if (res.headersSent) {
        logError(err, req);
        return next(err);
    }

    logError(err, req);

    /* 1. BODY PARSER ERRORS */
    const bodyParser = classifyBodyParserError(err);
    if (bodyParser) {
        setNoStore(res);
        return res.status(bodyParser.httpStatus).json({
            success: false,
            code: bodyParser.code,
            message: bodyParser.message,
            _meta: buildMeta(req),
            ...devErrorDetail(err),
        });
    }

    /* 2. SEQUELIZE UNIQUE CONSTRAINT */
    if (err?.name === "SequelizeUniqueConstraintError") {
        setNoStore(res);
        return res.status(409).json({
            success: false,
            code: "SEQUELIZE_UNIQUE_CONSTRAINT",
            message: err.errors?.[0]?.message || "Duplicate value already exists.",
            _meta: buildMeta(req),
            ...devErrorDetail(err),
        });
    }

    /* 3. SEQUELIZE VALIDATION */
    if (err?.name === "SequelizeValidationError") {
        setNoStore(res);
        return res.status(400).json({
            success: false,
            code: "SEQUELIZE_VALIDATION_ERROR",
            message: err.errors?.[0]?.message || "Database validation failed.",
            _meta: buildMeta(req),
            ...devErrorDetail(err),
        });
    }

    /* 4. SEQUELIZE CONNECTION / TIMEOUT → 503 */
    if (
        err?.name === "SequelizeConnectionError" ||
        err?.name === "SequelizeConnectionRefusedError" ||
        err?.name === "SequelizeHostNotFoundError" ||
        err?.name === "SequelizeHostNotReachableError" ||
        err?.name === "SequelizeConnectionTimedOutError" ||
        err?.name === "SequelizeTimeoutError"
    ) {
        setNoStore(res);
        try { res.set("Retry-After", "30"); } catch { /* ignore */ }
        return res.status(503).json({
            success: false,
            code: "DATABASE_UNAVAILABLE",
            message: "The service is temporarily unavailable. Please try again in a moment.",
            _meta: buildMeta(req),
            ...devErrorDetail(err),
        });
    }

    /* 5. SEQUELIZE QUERY-LEVEL ERROR → 500 */
    if (err?.name === "SequelizeDatabaseError") {
        setNoStore(res);
        return res.status(500).json({
            success: false,
            code: "DATABASE_ERROR",
            message: "Database error occurred.",
            _meta: buildMeta(req),
            ...devErrorDetail(err),
        });
    }

    /* 6. ✅ FIX: APPLICATION ERRORS WITH .status OR .statusCode */
    const rawStatus =
        Number.isInteger(err?.status) && err.status >= 400
            ? err.status
            : Number.isInteger(err?.statusCode) && err.statusCode >= 400
            ? err.statusCode
            : null;

    if (rawStatus !== null) {
        const status = Math.min(Math.max(rawStatus, 400), 599);
        const code =
            typeof err?.code === "string" && err.code
                ? err.code
                : "APPLICATION_ERROR";
        const message =
            typeof err?.message === "string" && err.message
                ? err.message
                : "Request failed.";
        setNoStore(res);

        /* ✅ FIX: Preserve Retry-After if the error carries it */
        if (Number.isInteger(err?.retryAfterSeconds)) {
            try { res.set("Retry-After", String(err.retryAfterSeconds)); } catch { /* ignore */ }
        }

        return res.status(status).json({
            success: false,
            code,
            message,
            _meta: buildMeta(req),
            ...devErrorDetail(err),
        });
    }

    /* 7. FALLBACK */
    setNoStore(res);
    return res.status(500).json({
        success: false,
        code: "INTERNAL_ERROR",
        message: "Internal server error.",
        _meta: buildMeta(req),
        ...devErrorDetail(err),
    });
};

module.exports = errorMiddleware;
module.exports.classifyBodyParserError = classifyBodyParserError;
module.exports.IS_PRODUCTION = IS_PRODUCTION;