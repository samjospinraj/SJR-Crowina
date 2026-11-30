"use strict";

/* =========================================================
   SJR CROWNIA
   CORS CONFIGURATION
   FILE: src/config/cors.js
========================================================= */

const IS_PRODUCTION = process.env.NODE_ENV === "production";

/* =========================================================
   ALLOWED ORIGINS
========================================================= */

/* Production origins: hard-coded defaults PLUS anything in
   FRONTEND_URL (comma-separated) PLUS CORS_EXTRA_ORIGINS. */
const HARD_CODED_PRODUCTION_ORIGINS = Object.freeze([
    "https://sjrcrownia.com",
    "https://www.sjrcrownia.com",
    "https://app.sjrcrownia.com",
]);

function splitOrigins(raw) {
    return String(raw || "")
        .split(",")
        .map((s) => s.trim().replace(/\/+$/, "").toLowerCase())
        .filter(Boolean);
}

const FRONTEND_URL_ORIGINS = Object.freeze(
    splitOrigins(process.env.FRONTEND_URL)
);

const EXTRA_ORIGINS = Object.freeze(
    splitOrigins(process.env.CORS_EXTRA_ORIGINS)
);

const PRODUCTION_ORIGINS = Object.freeze([
    ...HARD_CODED_PRODUCTION_ORIGINS,
    ...FRONTEND_URL_ORIGINS,
    ...EXTRA_ORIGINS,
]);

const PRODUCTION_ALLOWED_SET = new Set(
    PRODUCTION_ORIGINS.map((o) => o.trim().replace(/\/+$/, "").toLowerCase())
);

/* =========================================================
   ORIGIN HELPERS
   ========================================================= */

function normalizeOrigin(origin) {
    if (typeof origin !== "string") return null;
    const trimmed = origin.trim().replace(/\/+$/, "").toLowerCase();
    return trimmed || null;
}

function isDevOrigin(origin) {
    if (!origin) return true;

    try {
        const url = new URL(origin);
        const host = url.hostname.toLowerCase();

        if (host === "localhost") return true;
        if (host.endsWith(".localhost")) return true;
        if (host === "127.0.0.1") return true;
        if (host === "0.0.0.0") return true;
        if (host === "::1") return true;

        if (/^10\./.test(host)) return true;
        if (/^192\.168\./.test(host)) return true;
        if (/^172\.(1[6-9]|2\d|3[01])\./.test(host)) return true;
        if (host.startsWith("169.254.")) return true;
        if (/^f[cd][0-9a-f]{0,2}:/i.test(host)) return true;
        if (/^fe[89ab][0-9a-f]?:/i.test(host)) return true;
        if (host.endsWith(".local")) return true;

        return false;
    } catch {
        return false;
    }
}

/* =========================================================
   CORS OPTIONS
   ========================================================= */

const corsOptions = {
    origin(origin, callback) {
        if (!origin) {
            return callback(null, true);
        }

        const normalized = normalizeOrigin(origin);

        if (IS_PRODUCTION) {
            if (PRODUCTION_ALLOWED_SET.has(normalized)) {
                return callback(null, true);
            }

            console.warn(`[cors] Blocked origin: ${origin}`);

            const error = new Error(`CORS: origin ${origin} is not allowed.`);
            error.code = "CORS_ORIGIN_NOT_ALLOWED";
            error.status = 403;
            error.origin = origin;
            return callback(error);
        }

        if (isDevOrigin(normalized)) {
            return callback(null, true);
        }

        console.warn(`[cors] Blocked (dev) origin: ${origin}`);

        const error = new Error(`CORS: origin ${origin} is not allowed (dev).`);
        error.code = "CORS_ORIGIN_NOT_ALLOWED";
        error.status = 403;
        error.origin = origin;
        return callback(error);
    },

    allowedHeaders: [
        /* Standard */
        "Accept",
        "Accept-Language",
        "Content-Language",
        "Content-Type",
        "Authorization",

        /* Fetch / XHR */
        "X-Requested-With",

        /* Application tracing */
        "X-Request-Id",
        "X-Client",
        "X-Client-Version",

        /* Role hints — all four tiers */
        "X-Seller-Id",
        "X-Admin-Id",
        "X-Moderator-Id",
        "X-Super-Admin-Id",
        "X-Timezone",

        /* Super-admin auth hints (some SDKs send these) */
        "X-Totp-Code",
        "X-Recovery-Key",

        /* Dev-only seed endpoint */
        "X-Dev-Seed-Token",

        /* Conditional GETs */
        "If-None-Match",
        "If-Modified-Since",
        "If-Match",
        "If-Unmodified-Since",

        /* CSRF — reserved */
        "X-CSRF-Token",
        "X-XSRF-Token",
    ],

    exposedHeaders: [
        "X-Request-Id",
        "X-Total-Count",
        "X-Page",
        "X-Page-Size",

        /* Rate limiters */
        "Retry-After",
        "X-RateLimit-Limit",
        "X-RateLimit-Remaining",
        "X-RateLimit-Reset",
        "RateLimit-Limit",
        "RateLimit-Remaining",
        "RateLimit-Reset",
        "RateLimit-Policy",

        /* Content negotiation */
        "Content-Disposition",
        "Content-Length",
    ],

    methods: [
        "GET",
        "POST",
        "PUT",
        "PATCH",
        "DELETE",
        "OPTIONS",
        "HEAD",
    ],

    credentials: true,
    maxAge: 86_400,
    optionsSuccessStatus: 204,
    preflightContinue: false,
};

/* =========================================================
   MIDDLEWARE WRAPPER
========================================================= */

function createCorsMiddleware(corsPackage) {
    if (!corsPackage || typeof corsPackage !== "function") {
        throw new TypeError(
            "createCorsMiddleware(corsPackage): cors must be a function."
        );
    }

    const stock = corsPackage(corsOptions);

    return function corsWithFixes(req, res, next) {
        const existingVary = res.getHeader("Vary") || "";
        if (!String(existingVary).includes("Origin")) {
            const varyValue = existingVary
                ? `${existingVary}, Origin`
                : "Origin";
            res.setHeader("Vary", varyValue);
        }

        if (
            req.method === "OPTIONS" &&
            String(
                req.headers["access-control-request-private-network"] || ""
            ).toLowerCase() === "true"
        ) {
            res.setHeader("Access-Control-Allow-Private-Network", "true");
        }

        stock(req, res, (err) => {
            if (!err) return next();

            if (
                err.code === "CORS_ORIGIN_NOT_ALLOWED" ||
                Number.isInteger(err.status)
            ) {
                if (res.headersSent) {
                    return next(err);
                }

                try {
                    res.removeHeader("Access-Control-Allow-Origin");
                    res.removeHeader("Access-Control-Allow-Credentials");
                } catch {
                    /* ignore */
                }

                return res
                    .status(Number.isInteger(err.status) ? err.status : 403)
                    .json({
                        success: false,
                        code: err.code || "CORS_ORIGIN_NOT_ALLOWED",
                        message: err.message || "Origin is not allowed by CORS.",
                        origin: err.origin || null,
                    });
            }

            return next(err);
        });
    };
}

/* =========================================================
   EXPORT
========================================================= */

module.exports = corsOptions;
module.exports.createCorsMiddleware = createCorsMiddleware;

module.exports.PRODUCTION_ORIGINS = PRODUCTION_ORIGINS;
module.exports.EXTRA_ORIGINS = EXTRA_ORIGINS;
module.exports.PRODUCTION_ALLOWED_SET = PRODUCTION_ALLOWED_SET;
module.exports.isDevOrigin = isDevOrigin;
module.exports.normalizeOrigin = normalizeOrigin;
module.exports.IS_PRODUCTION = IS_PRODUCTION;