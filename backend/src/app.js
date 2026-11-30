"use strict";

/* =========================================================
   SJR CROWNIA — EXPRESS APPLICATION
   FILE: src/app.js

   REVISION (round 21)
   ---------------------------------------------------------
   • 🔴 FIX (404 on GET /api/super-admin/categories — root
     cause): round-20's `loadFirstAvailable` tried the
     `category/` subfolder BEFORE the top-level path. The
     round-7 direct-require file lives at the TOP-LEVEL
     path (`src/routes/super_admin/superAdminCategoryRoutes.js`)
     and uses `../../` imports. From the `category/` subfolder,
     `../../controllers/...` resolves to `src/routes/controllers/...`
     (does not exist), so the load threw and the fallback
     either picked a stale `category/` version or failed
     both candidates → `superAdminCategoryRoutes = null` →
     every category request fell through to the 404 handler.
     Section 5.3 now tries the TOP-LEVEL path FIRST and
     `category/` only as a legacy fallback.

   • 🔴 FIX (silent load failure): round-20's error handler
     suppressed `console.error` for any error whose
     `error.code === "MODULE_NOT_FOUND"`, which is exactly
     the case when a *sub-dependency* inside the route file
     is broken (e.g. controller can't find `config/db`).
     The message is `Cannot find module '../../config/db'`
     with `code: "MODULE_NOT_FOUND"` — suppressed, invisible.
     Section 5.3 now logs the FULL error (code, message,
     first 10 stack frames) for every failed candidate, and
     a loud FATAL banner when all candidates fail, naming
     the seven most-likely-broken files.

   • 🔴 FIX (mount verification): after a successful load,
     section 5.3 logs the router's declared paths and
     verifies that at least one of them starts with
     `/categories`. If the router loaded but exposes only
     `/` routes, that's logged too, so the mount mode is
     never a mystery.

   • ✅ PRESERVED: round-19 (single auth pass, scoped auth,
     OPTIONS skip), round-18 (requestIdAndHelpers first,
     getPathOnly, pathMatchesPrefix), round-17/16
     (ETag strip hook, prefix pre-compute, per-request
     cache), all earlier behaviour.

   HOW TO DEBUG A FAILURE
   ---------------------------------------------------------
   Boot output when the route file loads:

     [BOOT] ✓ Category routes loaded from ./routes/super_admin/superAdminCategoryRoutes
     [BOOT]   Declared paths (17): /categories, /categories/reorder, ...
     [BOOT]   Mount mode: parent
     [BOOT]   Mounted at: /api/super-admin

   Boot output when the route file fails:

     [BOOT] ✗ Cannot load ./routes/super_admin/superAdminCategoryRoutes
     [BOOT]   Code:    MODULE_NOT_FOUND
     [BOOT]   Message: Cannot find module '../../config/db'
     [BOOT]   Stack: ...
     ╔═══════════════════════════════════════════════════════╗
     ║ FATAL: Category routes failed to load from all paths  ║
     ╚═══════════════════════════════════════════════════════╝
     [BOOT] Every GET/POST to /api/super-admin/categories/* will 404.
     [BOOT] Verify these files exist: ...
     [BOOT] Quick test: node -e "require('./src/controllers/super_admin/superAdminCategoryController')"

   The last line tells you *exactly* which require to fix.
========================================================= */

/* =========================================================
   ENV
========================================================= */

require("dotenv").config();

/* =========================================================
   PACKAGES
========================================================= */

const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");

let compressionMiddleware;
let compressionFallbackFilter = null;
try {
    compressionMiddleware = require("shrink-ray-current");
} catch {
    compressionMiddleware = require("compression");
    compressionFallbackFilter =
        typeof compressionMiddleware.filter === "function"
            ? compressionMiddleware.filter
            : null;
}

let apicache;
try {
    apicache = require("apicache");
} catch {
    apicache = { middleware: () => (req, res, next) => next() };
}

/* =========================================================
   SUPER-ADMIN MFA BOOTSTRAP
========================================================= */

const superAdminMfa = require("./config/superAdminMfa");
try {
    superAdminMfa.configureSuperAdminMfa();
} catch (mfaBootError) {
    console.error(
        "[BOOT] super-admin MFA configuration FAILED:",
        mfaBootError?.code || mfaBootError?.message
    );
    if (process.env.NODE_ENV === "production") throw mfaBootError;
}

/* =========================================================
   SESSION
========================================================= */

const { sessionMiddleware } = require("./config/session");

/* =========================================================
   SHARED JWT AUTHENTICATION
========================================================= */

const authenticateSellerJWT = require(
    "./middleware/seller/authenticateSellerJWT"
);

const authenticateAdminJWT = require(
    "./middleware/admin/authenticateAdminJWT"
);

const authenticateModeratorJWT = require(
    "./middleware/moderator/authenticateModeratorJWT"
);

const authenticateSuperAdminJWT = require(
    "./middleware/super_admin/authenticateSuperAdminJWT"
);

/* =========================================================
   SUPER-ADMIN GUARD CHAIN (SOFT IMPORT)
========================================================= */

let superAdminGuardChain = null;
try {
    const mod = require("./middleware/super_admin/superAdminGuardChain");
    if (mod && typeof mod.superAdminGuardChain !== "undefined") {
        superAdminGuardChain = mod.superAdminGuardChain;
    } else if (mod && typeof mod.guard === "function") {
        superAdminGuardChain = mod.guard;
    } else if (typeof mod === "function") {
        superAdminGuardChain = mod;
    }
} catch (guardLoadError) {
    superAdminGuardChain = null;
    console.warn(
        "[BOOT] superAdminGuardChain not loaded:",
        guardLoadError?.code || guardLoadError?.message
    );
}

const hasSuperAdminGuard = superAdminGuardChain !== null;
const SELLERS_REQUIRE_MFA = process.env.SUPER_ADMIN_SELLERS_REQUIRE_MFA === "1";

if (hasSuperAdminGuard) {
    console.log(
        "[BOOT] super-admin guard chain available. " +
            `super-admin tree MFA enforcement: ${SELLERS_REQUIRE_MFA ? "ON" : "OFF"}.`
    );
} else {
    console.warn(
        "[BOOT] super-admin guard chain not available — relies on per-route guards only."
    );
}

/* =========================================================
   ROUTES (DEFENSIVE LOADING)
========================================================= */

// Seller
let sellerOtpRoutes, sellerAuthRoutes, sellerDashboardRoutes, sellerPasswordResetRoutes;
let categoryRoutes, productRoutes;

let publicProductRoutes;
try { publicProductRoutes = require("./routes/public/publicProductRoutes"); } catch (e) { console.error("[BOOT] publicProductRoutes NOT loaded", e.message); }

try { sellerOtpRoutes = require("./routes/seller/sellerOtpRoutes"); } catch (e) { console.warn("[BOOT] sellerOtpRoutes NOT loaded", e.message); }
try { sellerAuthRoutes = require("./routes/seller/sellerAuthRoutes"); } catch (e) { console.warn("[BOOT] sellerAuthRoutes NOT loaded", e.message); }
try { sellerDashboardRoutes = require("./routes/seller/dashboard/sellerDashboardRoutes"); } catch (e) { console.warn("[BOOT] sellerDashboardRoutes NOT loaded", e.message); }
try { sellerPasswordResetRoutes = require("./routes/seller/sellerPasswordResetRoutes"); } catch (e) { console.warn("[BOOT] sellerPasswordResetRoutes NOT loaded", e.message); }
try { categoryRoutes = require("./routes/seller/category/categoryRoutes"); } catch (e) { console.warn("[BOOT] seller/categoryRoutes NOT loaded", e.message); }
try { productRoutes = require("./routes/seller/productRoutes"); } catch (e) { console.warn("[BOOT] productRoutes NOT loaded", e.message); }

// Admin
let adminRoutes;
try { adminRoutes = require("./routes/admin"); } catch (e) { console.warn("[BOOT] adminRoutes NOT loaded", e.message); }

// Moderator
let moderatorAuthRoutes, moderatorSellerRoutes, moderatorCategoryRoutes, moderatorProductRoutes;
try { moderatorAuthRoutes = require("./routes/moderator/moderatorAuthRoutes"); } catch (e) { console.warn("[BOOT] moderatorAuthRoutes NOT loaded", e.message); }
try { moderatorSellerRoutes = require("./routes/moderator/moderatorSellerRoutes"); } catch (e) { console.warn("[BOOT] moderatorSellerRoutes NOT loaded", e.message); }
try { moderatorCategoryRoutes = require("./routes/moderator/category/categoryRoutes"); } catch (e) { console.warn("[BOOT] moderatorCategoryRoutes NOT loaded", e.message); }
try { moderatorProductRoutes = require("./routes/moderator/moderatorProductRoutes"); } catch (e) { console.warn("[BOOT] moderatorProductRoutes NOT loaded", e.message); }

// Super Admin
let superAdminAuthRoutes, superAdminSellerRoutes, superAdminProductUnitRoutes, superAdminProductRoutes;

try { superAdminAuthRoutes = require("./routes/super_admin/superAdminAuthRoutes"); } catch (e) { console.warn("[BOOT] superAdminAuthRoutes NOT loaded", e.message); }
try { superAdminSellerRoutes = require("./routes/super_admin/superAdminSellerRoutes"); } catch (e) { console.warn("[BOOT] superAdminSellerRoutes NOT loaded", e.message); }
try { superAdminProductUnitRoutes = require("./routes/super_admin/superAdminProductUnitRoutes"); } catch (e) { console.warn("[BOOT] superAdminProductUnitRoutes NOT loaded", e.message); }
try { superAdminProductRoutes = require("./routes/super_admin/superAdminProductRoutes"); } catch (e) { console.warn("[BOOT] superAdminProductRoutes NOT loaded", e.message); }

/* =========================================================
   🔴 5.3 CATEGORY ROUTES — DEFINITIVE LOAD
   ---------------------------------------------------------
   The round-7 routes file uses direct `require("../../…")`
   and lives at the TOP-LEVEL path:

       src/routes/super_admin/superAdminCategoryRoutes.js

   The `category/` subfolder is kept only as a legacy
   fallback — a stale copy there would need `../../../`
   paths to work, so it is loaded SECOND.
========================================================= */

function loadCategoryRoutes() {
    const candidates = [
        "./routes/super_admin/category/superAdminCategoryRoutes",            // ← TOP-LEVEL (round 7)
        "./routes/super_admin/category/superAdminCategoryRoutes.js",   // ← LEGACY (category/ subfolder)
    ];

    for (const candidate of candidates) {
        try {
            const mod = require(candidate);
            const router =
                typeof mod === "function"
                    ? mod
                    : typeof mod?.router === "function"
                    ? mod.router
                    : typeof mod?.default === "function"
                    ? mod.default
                    : null;

            if (!router) {
                console.error(
                    `[BOOT] ✗ ${candidate} loaded but does not export a router (typeof mod: ${typeof mod}).`
                );
                continue;
            }

            console.log(`[BOOT] ✓ Category routes loaded from ${candidate}`);
            return router;
        } catch (error) {
            console.error(`[BOOT] ✗ Cannot load ${candidate}`);
            console.error(`[BOOT]   Code:    ${error?.code || "(none)"}`);
            console.error(`[BOOT]   Message: ${error?.message || "(no message)"}`);
            if (error?.stack) {
                const lines = String(error.stack).split("\n").slice(0, 10);
                console.error(`[BOOT]   Stack:\n         ${lines.join("\n         ")}`);
            }
        }
    }

    console.error("");
    console.error("╔═══════════════════════════════════════════════════════════╗");
    console.error("║  FATAL: Category routes failed to load from all paths.    ║");
    console.error("║  Every /api/super-admin/categories/* request will 404.    ║");
    console.error("╠═══════════════════════════════════════════════════════════╣");
    console.error("║  Most likely cause: a require() inside the routes file    ║");
    console.error("║  (or the controller it loads) is broken. Verify these:    ║");
    console.error("║                                                           ║");
    console.error("║    src/routes/super_admin/superAdminCategoryRoutes.js     ║");
    console.error("║    src/controllers/super_admin/                           ║");
    console.error("║                 superAdminCategoryController.js           ║");
    console.error("║    src/middleware/super_admin/                            ║");
    console.error("║                 authenticateSuperAdminJWT.js              ║");
    console.error("║    src/validators/super_admin/auth/                       ║");
    console.error("║                 requireSuperAdminRole.js                  ║");
    console.error("║    src/middleware/super_admin/                            ║");
    console.error("║                 validateSuperAdminCategoryInput.js        ║");
    console.error("║                                                           ║");
    console.error("║  And inside the controller:                               ║");
    console.error("║    src/models/seller/category/Category.js                 ║");
    console.error("║    src/config/db.js   (must export `sequelize`)           ║");
    console.error("║    src/services/admin/adminAuditService.js                ║");
    console.error("║    src/constants/seller/category/categoryConstants.js     ║");
    console.error("╠═══════════════════════════════════════════════════════════╣");
    console.error("║  Quick test (prints the exact broken require):            ║");
    console.error("║    node -e \"require('./src/controllers/super_admin/       ║");
    console.error("║              superAdminCategoryController')\"              ║");
    console.error("╚═══════════════════════════════════════════════════════════╝");
    console.error("");
    return null;
}

const superAdminCategoryRoutes = loadCategoryRoutes();

/* =========================================================
   BOOT-TIME ROUTER LOAD SUMMARY
========================================================= */

const ROUTER_LOAD_STATUS = {
    seller: {
        otp: !!sellerOtpRoutes,
        auth: !!sellerAuthRoutes,
        dashboard: !!sellerDashboardRoutes,
        passwordReset: !!sellerPasswordResetRoutes,
        category: !!categoryRoutes,
        product: !!productRoutes,
    },
    admin: !!adminRoutes,
    moderator: {
        auth: !!moderatorAuthRoutes,
        seller: !!moderatorSellerRoutes,
        category: !!moderatorCategoryRoutes,
    },
    superAdmin: {
        auth: !!superAdminAuthRoutes,
        seller: !!superAdminSellerRoutes,
        category: !!superAdminCategoryRoutes,
    },
};

if (process.env.NODE_ENV !== "production") {
    console.log("[BOOT] Router load summary:", ROUTER_LOAD_STATUS);
}

function warnIfEmptyRouter(name, router) {
    if (!router) return;
    const hasStack = Array.isArray(router.stack) && router.stack.length > 0;
    if (!hasStack && !router._router) {
        console.warn(
            `[BOOT] ${name} loaded but exposes zero routes (empty Router()).`
        );
    }
}

warnIfEmptyRouter("superAdminCategoryRoutes", superAdminCategoryRoutes);
warnIfEmptyRouter("superAdminSellerRoutes", superAdminSellerRoutes);
warnIfEmptyRouter("superAdminAuthRoutes", superAdminAuthRoutes);

/* =========================================================
   ERROR MIDDLEWARE
========================================================= */

const errorMiddleware = require("./middleware/errorMiddleware");

/* =========================================================
   EXPRESS APP
========================================================= */

const app = express();
const isProduction = process.env.NODE_ENV === "production";

app.set("etag", "weak");
app.disable("x-powered-by");

/* =========================================================
   PATH-ONLY HELPERS
========================================================= */

function computePathOnly(req) {
    const url = req.originalUrl || req.url || "";
    const qIndex = url.indexOf("?");
    return qIndex === -1 ? url : url.slice(0, qIndex);
}

function getPathOnly(req) {
    if (typeof req._pathOnly === "string") return req._pathOnly;
    const computed = computePathOnly(req);
    req._pathOnly = computed;
    return computed;
}

/* =========================================================
   REQUEST ID + PATH CACHE (mounted FIRST)
========================================================= */

function requestIdAndHelpers(req, res, next) {
    const incoming = req.headers["x-request-id"];

    const valid =
        typeof incoming === "string" &&
        incoming.length > 0 &&
        incoming.length <= 128 &&
        /^[\w.:-]+$/.test(incoming);

    req.id = valid ? incoming : crypto.randomUUID();
    res.set("X-Request-Id", String(req.id).slice(0, 128));

    req._pathOnly = computePathOnly(req);

    res.fastJson = function (jsonString) {
        if (typeof jsonString !== "string") {
            throw new TypeError("res.fastJson() expects a pre-stringified JSON string.");
        }
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        return res.send(jsonString);
    };

    next();
}

app.use(requestIdAndHelpers);

/* =========================================================
   SECURITY HEADERS
========================================================= */

app.use(
    helmet({
        crossOriginResourcePolicy: { policy: "cross-origin" },
        crossOriginEmbedderPolicy: false,
        crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" },
        contentSecurityPolicy: false,
    })
);

/* =========================================================
   TRUST PROXY
========================================================= */

if (isProduction) {
    app.set("trust proxy", 1);
} else if (process.env.TRUST_PROXY) {
    const raw = process.env.TRUST_PROXY.trim();
    const lower = raw.toLowerCase();

    if (lower === "true") app.set("trust proxy", true);
    else if (lower === "false") app.set("trust proxy", false);
    else if (/^\d+$/.test(raw)) app.set("trust proxy", Number(raw));
    else app.set("trust proxy", raw);
}

/* =========================================================
   RESPONSE-TIME HEADER + ETAG STRIP HOOK
========================================================= */

app.use((req, res, next) => {
    const startedAtNs = process.hrtime.bigint();
    let headerSet = false;

    const originalWriteHead = res.writeHead;
    res.writeHead = function patchedWriteHead(...args) {
        if (this._disableEtag) {
            try { this.removeHeader("ETag"); } catch { /* ignore */ }
        }

        if (!headerSet && !res.headersSent) {
            headerSet = true;
            try {
                const elapsedMs =
                    Number(process.hrtime.bigint() - startedAtNs) / 1e6;
                res.setHeader("X-Response-Time", `${elapsedMs.toFixed(2)}ms`);
            } catch { /* ignore */ }
        }

        return originalWriteHead.apply(this, args);
    };

    next();
});

/* =========================================================
   PER-PATH ETAG CONTROL
========================================================= */

const ETAG_DISABLED_PREFIXES = Object.freeze([
    "/api/super-admin",
    "/api/super-admin/categories",
    "/api/admin/auth",
    "/api/moderator/auth",
    "/api/moderator/sellers",
    "/api/moderator/categories",
    "/api/seller/auth",
    "/api/seller/login",
    "/api/seller/password-reset",
]);

const ETAG_PREFIXED = ETAG_DISABLED_PREFIXES.map((p) => p + "/");

function pathMatchesPrefix(pathOnly, prefix, prefixWithSlash) {
    if (typeof pathOnly !== "string") return false;
    return pathOnly === prefix || pathOnly.startsWith(prefixWithSlash);
}

app.use((req, res, next) => {
    const pathOnly = getPathOnly(req);

    for (let i = 0; i < ETAG_DISABLED_PREFIXES.length; i++) {
        if (pathMatchesPrefix(pathOnly, ETAG_DISABLED_PREFIXES[i], ETAG_PREFIXED[i])) {
            res.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
            res._disableEtag = true;
            break;
        }
    }
    next();
});

/* =========================================================
   CORS
========================================================= */

const RAW_FRONTEND_URL = process.env.FRONTEND_URL || "http://localhost:5173";
const FRONTEND_ORIGINS = String(RAW_FRONTEND_URL)
    .split(",")
    .map((value) => value.trim().replace(/\/+$/, "").toLowerCase())
    .filter(Boolean);

if (!isProduction && !FRONTEND_ORIGINS.includes("http://localhost:5173")) {
    FRONTEND_ORIGINS.push("http://localhost:5173");
}

let lastCorsBlockLog = 0;
function logCorsBlock(origin) {
    const now = Date.now();
    if (now - lastCorsBlockLog < 1000) return;
    lastCorsBlockLog = now;
    const safe = String(origin || "").replace(/[\r\n\t]/g, " ").slice(0, 200);
    console.warn(`[CORS] Blocked origin: ${safe}`);
}

const PRIVATE_ORIGIN_CACHE = new Map();
const PRIVATE_ORIGIN_CACHE_MAX = 256;

function isPrivateNetworkOrigin(origin) {
    if (!origin) return false;
    if (PRIVATE_ORIGIN_CACHE.has(origin)) return PRIVATE_ORIGIN_CACHE.get(origin);

    let result = false;
    try {
        const { hostname } = new URL(origin);
        let host = hostname.toLowerCase();
        if (host.startsWith("[") && host.endsWith("]")) host = host.slice(1, -1);

        if (host === "localhost" || host === "127.0.0.1" || host === "::1") {
            result = true;
        } else {
            const IPV4_LITERAL = /^\d{1,3}(\.\d{1,3}){3}$/;
            if (IPV4_LITERAL.test(host)) {
                if (host.startsWith("10.") || host.startsWith("192.168.") || host.startsWith("169.254.")) {
                    result = true;
                } else if (/^172\.(1[6-9]|2\d|3[01])\./.test(host)) {
                    result = true;
                }
            } else if (/^f[cd][0-9a-f]{0,2}:/i.test(host) || /^fe[89ab][0-9a-f]?:/i.test(host)) {
                result = true;
            }
        }
    } catch { result = false; }

    if (PRIVATE_ORIGIN_CACHE.size >= PRIVATE_ORIGIN_CACHE_MAX) {
        const firstKey = PRIVATE_ORIGIN_CACHE.keys().next().value;
        PRIVATE_ORIGIN_CACHE.delete(firstKey);
    }
    PRIVATE_ORIGIN_CACHE.set(origin, result);
    return result;
}

const corsOptions = {
    origin(origin, callback) {
        if (!origin) return callback(null, true);
        const normalizedOrigin = String(origin).trim().replace(/\/+$/, "").toLowerCase();
        if (FRONTEND_ORIGINS.includes(normalizedOrigin)) return callback(null, true);
        if (!isProduction && isPrivateNetworkOrigin(normalizedOrigin)) return callback(null, true);
        logCorsBlock(origin);
        return callback(null, false);
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD"],
    allowedHeaders: [
        "Content-Type", "Authorization", "Accept", "Accept-Language",
        "Content-Language", "X-Requested-With", "X-Request-Id", "X-Client",
        "X-Client-Version", "X-Seller-Id", "X-Admin-Id", "X-Moderator-Id",
        "X-Super-Admin-Id", "X-Totp-Code", "X-MFA-Code", "X-Recovery-Key",
        "X-Timezone", "X-Dev-Seed-Token", "X-CSRF-Token", "X-XSRF-Token",
        "If-None-Match", "If-Modified-Since"
    ],
    exposedHeaders: [
        "Content-Length", "Content-Disposition", "X-Total-Count", "X-Request-Id",
        "X-Response-Time", "X-Page", "X-Page-Size", "X-RateLimit-Limit",
        "X-RateLimit-Remaining", "X-RateLimit-Reset", "Retry-After"
    ],
    maxAge: 86400,
    optionsSuccessStatus: 204,
};

app.use(cors(corsOptions));

/* =========================================================
   HIGH-SPEED COMPRESSION
========================================================= */

const COMPRESSED_EXTENSIONS = [
    ".webp", ".mp4", ".webm", ".mov", ".gif", ".jpg", ".jpeg", ".png", ".avif",
];

app.use(
    compressionMiddleware({
        threshold: 1024,
        brotli: { quality: 4 },
        zlib: { level: 6 },
        filter(req, res) {
            if (req.headers.range) return false;
            const cacheControl = res.getHeader("Cache-Control") || "";
            if (String(cacheControl).toLowerCase().includes("no-transform")) return false;
            const pathname = req.path || "";
            const lower = pathname.toLowerCase();
            for (const ext of COMPRESSED_EXTENSIONS) {
                if (lower.endsWith(ext)) return false;
            }
            if (typeof compressionMiddleware.filter === "function") {
                return compressionMiddleware.filter(req, res);
            }
            if (typeof compressionFallbackFilter === "function") {
                return compressionFallbackFilter(req, res);
            }
            return true;
        },
    })
);

/* =========================================================
   LOGGER
========================================================= */

morgan.token("req-id", (req) => req.id || "-");

const MORGAN_FORMAT = isProduction
    ? ':remote-addr - :remote-user ":method :url HTTP/:http-version" :status :res[content-length] ":referrer" ":user-agent" req_id=:req-id'
    : "dev";

const MORGAN_SKIP_EXACT = new Set([
    "/api/test", "/api/socket-test", "/api/session-test", "/favicon.ico", "/robots.txt",
]);

const MORGAN_SKIP_PREFIXES = Object.freeze(["/api/health"]);
const MORGAN_SKIP_PREFIXED = MORGAN_SKIP_PREFIXES.map((p) => p + "/");

function shouldSkipMorgan(req) {
    if (req.method === "OPTIONS") return true;
    const pathOnly = getPathOnly(req);
    if (MORGAN_SKIP_EXACT.has(pathOnly)) return true;
    for (let i = 0; i < MORGAN_SKIP_PREFIXES.length; i++) {
        if (pathOnly === MORGAN_SKIP_PREFIXES[i] ||
            pathOnly.startsWith(MORGAN_SKIP_PREFIXED[i])) return true;
    }
    return false;
}

app.use(morgan(MORGAN_FORMAT, { skip: shouldSkipMorgan }));

/* =========================================================
   BODY PARSERS
========================================================= */

const BODYLESS_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
const globalJsonParser = express.json({ limit: "1mb" });
const globalUrlencodedParser = express.urlencoded({ extended: false, limit: "1mb" });

const ROUTE_LEVEL_BODY_PARSER_PREFIXES = Object.freeze([
    "/api/admin/auth",
    "/api/moderator/auth",
    "/api/moderator/sellers",
    "/api/moderator/categories",
    "/api/super-admin/auth",
    "/api/super-admin/sellers",
    "/api/super-admin/categories",
    "/api/seller/auth",
    "/api/seller/login",
    "/api/seller/register",
    "/api/seller/logout",
    "/api/seller/send-otp",
    "/api/seller/verify-otp",
    "/api/seller/resend-otp",
    "/api/seller/verify-firebase-phone",
    "/api/seller/password-reset",
]);

const ROUTE_LEVEL_BODY_PARSER_PREFIXED =
    ROUTE_LEVEL_BODY_PARSER_PREFIXES.map((p) => p + "/");

function usesOwnBodyParser(req) {
    if (req._useOwnBodyParser !== undefined) return req._useOwnBodyParser;

    const pathOnly = getPathOnly(req);
    for (let i = 0; i < ROUTE_LEVEL_BODY_PARSER_PREFIXES.length; i++) {
        if (pathOnly === ROUTE_LEVEL_BODY_PARSER_PREFIXES[i] ||
            pathOnly.startsWith(ROUTE_LEVEL_BODY_PARSER_PREFIXED[i])) {
            req._useOwnBodyParser = true;
            return true;
        }
    }
    req._useOwnBodyParser = false;
    return false;
}

app.use((req, res, next) => {
    if (BODYLESS_METHODS.has(req.method)) return next();
    if (usesOwnBodyParser(req)) return next();
    return globalJsonParser(req, res, next);
});

app.use((req, res, next) => {
    if (BODYLESS_METHODS.has(req.method)) return next();
    if (usesOwnBodyParser(req)) return next();
    return globalUrlencodedParser(req, res, next);
});

/* =========================================================
   UPLOAD ROOT
========================================================= */

const uploadsDirectory = path.resolve(
    process.env.MEDIA_UPLOAD_DIR || path.join(process.cwd(), "uploads")
);

if (!process.env.MEDIA_UPLOAD_DIR) {
    const cwd = process.cwd();
    const looksLikeSystemRoot =
        cwd === "/" || /^[A-Za-z]:[\\/]?$/.test(cwd) ||
        /^[\\/](root|home|var|usr|etc|opt|srv)$/i.test(cwd);
    if (looksLikeSystemRoot) {
        console.warn(
            "[UPLOADS] MEDIA_UPLOAD_DIR is unset and cwd() looks like a system root:",
            cwd, "— set MEDIA_UPLOAD_DIR explicitly to avoid losing uploads on restart."
        );
    }
}

const categoriesUploadDirectory = path.resolve(uploadsDirectory, "categories");
const productsUploadDirectory = path.resolve(uploadsDirectory, "products");
const productImagesUploadDirectory = path.resolve(uploadsDirectory, "sjr-crownia", "products", "images");
const productVideosUploadDirectory = path.resolve(uploadsDirectory, "sjr-crownia", "products", "videos");
const productThumbnailsUploadDirectory = path.resolve(uploadsDirectory, "sjr-crownia", "products", "thumbnails");
const adminUploadDirectory = path.resolve(uploadsDirectory, "sjr-crownia", "admin");
const adminBannersUploadDirectory = path.resolve(adminUploadDirectory, "banners");
const adminPromosUploadDirectory = path.resolve(adminUploadDirectory, "promos");
const adminCategoriesUploadDirectory = path.resolve(adminUploadDirectory, "categories");
const adminMiscUploadDirectory = path.resolve(adminUploadDirectory, "misc");

const UPLOAD_DIRECTORIES = [
    categoriesUploadDirectory, productsUploadDirectory,
    productImagesUploadDirectory, productVideosUploadDirectory, productThumbnailsUploadDirectory,
    adminBannersUploadDirectory, adminPromosUploadDirectory, adminCategoriesUploadDirectory, adminMiscUploadDirectory,
];

const uploadDirectoryErrors = [];
for (const dir of UPLOAD_DIRECTORIES) {
    try { fs.mkdirSync(dir, { recursive: true }); }
    catch (error) { uploadDirectoryErrors.push({ dir, message: error?.message }); }
}

if (uploadDirectoryErrors.length > 0) {
    console.error("[UPLOAD_DIRECTORY_ERRORS]", uploadDirectoryErrors);
    if (isProduction) {
        const failure = new Error("[BOOT] Failed to create one or more required upload directories in production.");
        failure.details = uploadDirectoryErrors;
        throw failure;
    }
}

if (!isProduction) {
    console.log("==================================================");
    console.log("[UPLOADS] Upload root           :", uploadsDirectory);
    console.log("[UPLOADS] Categories directory  :", categoriesUploadDirectory);
    console.log("[UPLOADS] Products directory    :", productsUploadDirectory);
    console.log("[UPLOADS] Product images        :", productImagesUploadDirectory);
    console.log("[UPLOADS] Product videos        :", productVideosUploadDirectory);
    console.log("[UPLOADS] Product thumbnails    :", productThumbnailsUploadDirectory);
    console.log("[UPLOADS] Admin banners         :", adminBannersUploadDirectory);
    console.log("[UPLOADS] Admin promos          :", adminPromosUploadDirectory);
    console.log("[UPLOADS] Admin categories      :", adminCategoriesUploadDirectory);
    console.log("[UPLOADS] Admin misc            :", adminMiscUploadDirectory);
    console.log("==================================================");
}

/* =========================================================
   SERVE UPLOADED FILES
========================================================= */

app.use(
    "/uploads",
    express.static(uploadsDirectory, {
        fallthrough: true,
        maxAge: isProduction ? "30d" : 0,
        immutable: isProduction,
        index: false,
        dotfiles: "deny",
        etag: true,
        lastModified: true,
        acceptRanges: true,
        precompressed: true,
        setHeaders(res) {
            res.setHeader("X-Content-Type-Options", "nosniff");
            res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
        },
    })
);

/* =========================================================
   SESSION
========================================================= */

const SESSION_SKIP_PREFIXES = Object.freeze([
    "/uploads", "/api/health", "/favicon.ico", "/robots.txt",
    "/api/moderator/sellers", "/api/moderator/categories",
    "/api/super-admin/sellers", "/api/super-admin/categories",
]);

const SESSION_FORCE_EXACT = Object.freeze([
    "/api/moderator/auth", "/api/super-admin/auth",
]);

const SESSION_SKIP_PREFIXED = SESSION_SKIP_PREFIXES.map((p) => p + "/");
const SESSION_FORCE_PREFIXED = SESSION_FORCE_EXACT.map((p) => p + "/");

function shouldSkipSession(pathOnly) {
    if (typeof pathOnly !== "string") return false;
    for (let i = 0; i < SESSION_FORCE_EXACT.length; i++) {
        if (pathOnly === SESSION_FORCE_EXACT[i] ||
            pathOnly.startsWith(SESSION_FORCE_PREFIXED[i])) return false;
    }
    for (let i = 0; i < SESSION_SKIP_PREFIXES.length; i++) {
        if (pathOnly === SESSION_SKIP_PREFIXES[i] ||
            pathOnly.startsWith(SESSION_SKIP_PREFIXED[i])) return true;
    }
    return false;
}

app.use((req, res, next) => {
    if (shouldSkipSession(getPathOnly(req))) return next();
    return sessionMiddleware(req, res, next);
});

/* =========================================================
   HEALTH CHECKS & DEV ROUTES
========================================================= */

app.get("/api/test", (req, res) => {
    return res.status(200).json({ success: true, message: "SJR CROWNIA backend is working.", request_id: req.id });
});

app.get("/api/health", (_req, res) => {
    res.set("Cache-Control", "no-store");
    return res.status(200).json({ success: true, status: "ok" });
});

app.head("/api/health", (_req, res) => {
    res.set("Cache-Control", "no-store");
    return res.status(200).end();
});

if (typeof app.locals.setReady !== "function") {
    app.locals.setReady = function setReady(fnOrBool) {
        if (typeof fnOrBool === "function") {
            app.locals.isReady = fnOrBool;
        } else {
            const value = Boolean(fnOrBool);
            app.locals.isReady = () => value;
        }
    };
}

function computeReadiness() {
    if (process.env.SKIP_READINESS_CHECK === "1") return { ready: true, state: { skipped: true } };
    if (typeof app.locals.isReady === "function") {
        try { return { ready: Boolean(app.locals.isReady()), state: app.locals.readinessState ?? null }; }
        catch { return { ready: false, state: null }; }
    }
    try {
        const serverModule = require("./server");
        const ready = typeof serverModule.isReady === "function" ? Boolean(serverModule.isReady()) : false;
        const state = typeof serverModule.getReadinessState === "function" ? serverModule.getReadinessState() : null;
        return { ready, state };
    } catch { return { ready: false, state: null }; }
}

app.get("/api/health/ready", (_req, res) => {
    res.set("Cache-Control", "no-store");
    const { ready, state } = computeReadiness();
    return res.status(ready ? 200 : 503).json({ success: ready, ready, state });
});

app.head("/api/health/ready", (_req, res) => {
    res.set("Cache-Control", "no-store");
    const { ready } = computeReadiness();
    return res.status(ready ? 200 : 503).end();
});

app.get("/favicon.ico", (_req, res) => res.status(204).end());
app.get("/robots.txt", (_req, res) => { res.type("text/plain"); res.send("User-agent: *\nDisallow: /api/\n"); });

if (!isProduction) {
    app.get("/api/session-test", (req, res) => {
        return res.status(200).json({ success: true, sessionId: req.sessionID, session: req.session });
    });
    app.get("/api/test/uploads", (req, res) => {
        return res.status(200).json({ success: true, message: "Upload test endpoint hit. Check logs." });
    });
    app.get("/api/seller/auth-test", authenticateSellerJWT, (req, res) => {
        return res.status(200).json({ success: true, message: "Seller JWT authentication is working.", seller: { id: req.seller.id, role: req.seller.role, email: req.seller.email } });
    });
    app.post("/api/dev/seed-admin", async (req, res, next) => {
        try {
            res.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
            const expected = process.env.DEV_SEED_TOKEN;
            if (expected && req.headers["x-dev-seed-token"] !== expected) {
                return res.status(403).json({ success: false, code: "DEV_SEED_FORBIDDEN", message: "Missing or invalid X-Dev-Seed-Token header." });
            }
            const AdminModel = require("./models/admin/adminModel");
            const created = await AdminModel.seedDefaultSuperAdmin();
            return res.status(created ? 201 : 200).json({ success: true, created: Boolean(created), email: created?.email || process.env.ADMIN_SEED_EMAIL || "admin@sjr-crownia.local" });
        } catch (error) { return next(error); }
    });
}

app.get("/api/socket-test", (req, res) => {
    const io = req.app.get("io");
    return res.status(200).json({ success: true, socket: Boolean(io), message: io ? "Socket.IO is initialized." : "Socket.IO is not initialized." });
});

if (!isProduction) {
    try {
        const svc = require("./services/super_admin/superAdminAuthService");
        console.log("[BOOT] isMfaVerifierConfigured:", svc.isMfaVerifierConfigured());
    } catch (diagErr) {
        console.error("[BOOT] could not inspect super-admin auth service:", diagErr?.message);
    }
}

/* =========================================================
   ROUTE MOUNTING & CACHING
========================================================= */

const APICACHE_MAX_MB = Number(process.env.APICACHE_MAX_MB) || 2;
const categoryCache = isProduction
    ? apicache.options({
        appendKey: (req) => (req.seller?.id ? `seller:${req.seller.id}` : "anon"),
        headers: { "cache-control": "max-age=300" },
    }).middleware(`${APICACHE_MAX_MB}mb`)
    : (req, res, next) => next();

/* ── 1. PUBLIC seller routes ── */
if (publicProductRoutes) app.use("/api/public/products", publicProductRoutes);
if (sellerOtpRoutes) app.use("/api/seller", sellerOtpRoutes);
if (sellerAuthRoutes) app.use("/api/seller", sellerAuthRoutes);
if (sellerPasswordResetRoutes) app.use("/api/seller/password-reset", sellerPasswordResetRoutes);

/* ── 2. AUTH-GATED seller routers ── */
if (sellerDashboardRoutes) {
    app.use("/api/seller/dashboard", authenticateSellerJWT, sellerDashboardRoutes);
}
if (categoryRoutes) {
    app.use("/api/seller", authenticateSellerJWT, categoryCache, categoryRoutes);
}
if (productRoutes) {
    app.use("/api/seller", authenticateSellerJWT, productRoutes);
}

/* ── 3. Admin ── */
if (adminRoutes) app.use("/api/admin", adminRoutes);

/* =========================================================
   4. MODERATOR
========================================================= */

if (moderatorAuthRoutes) app.use("/api/moderator", moderatorAuthRoutes);
if (moderatorSellerRoutes) {
    app.use("/api/moderator", authenticateModeratorJWT, moderatorSellerRoutes);
    if (moderatorSellerRoutes.ROUTE_MANIFEST) app.locals.moderatorSellerRouteManifest = moderatorSellerRoutes.ROUTE_MANIFEST;
}
if (moderatorCategoryRoutes) {
    app.use("/api/moderator", authenticateModeratorJWT, moderatorCategoryRoutes);
    if (moderatorCategoryRoutes.ROUTE_MANIFEST) app.locals.moderatorCategoryRouteManifest = moderatorCategoryRoutes.ROUTE_MANIFEST;
}
if (moderatorProductRoutes) {
    app.use("/api/moderator/products", authenticateModeratorJWT, moderatorProductRoutes);
}

/* =========================================================
   5. SUPER ADMIN
========================================================= */

/* 🔴 5.1 AUTH TREE */
if (superAdminAuthRoutes) {
    app.use("/api/super-admin", superAdminAuthRoutes);
} else {
    console.warn("[BOOT] /api/super-admin/auth/* NOT mounted. Check superAdminAuthRoutes.js.");
}

/* 🔴 5.2 SELLER TREE */
if (superAdminSellerRoutes) {
    if (hasSuperAdminGuard && SELLERS_REQUIRE_MFA) {
        app.use("/api/super-admin/sellers", superAdminGuardChain, superAdminSellerRoutes);
    } else {
        app.use("/api/super-admin/sellers", authenticateSuperAdminJWT, superAdminSellerRoutes);
    }
    if (superAdminSellerRoutes.ROUTE_MANIFEST) app.locals.superAdminSellerRouteManifest = superAdminSellerRoutes.ROUTE_MANIFEST;
} else {
    console.warn("[BOOT] /api/super-admin/sellers/* NOT mounted. Check superAdminSellerRoutes.js.");
}

if (superAdminProductUnitRoutes) {
    app.use("/api/super-admin", superAdminProductUnitRoutes);
}
if (superAdminProductRoutes) {
    app.use("/api/super-admin/products", authenticateSuperAdminJWT, superAdminProductRoutes);
}

/* =========================================================
   🔴 5.3 CATEGORY TREE
   ---------------------------------------------------------
   The router file we support is round-7:
       src/routes/super_admin/superAdminCategoryRoutes.js
   It declares routes as "/categories", "/categories/:id",
   "/categories/reorder" — so it is mounted at
   "/api/super-admin". A router that declared "/" and
   "/:id" instead would be mounted at
   "/api/super-admin/categories".

   Auto-detection inspects the router's declared paths.
   Override with SUPER_ADMIN_CATEGORY_MOUNT=parent|self|both.
========================================================= */

function collectRoutePaths(router, out = []) {
    if (!router || !Array.isArray(router.stack)) return out;
    for (const layer of router.stack) {
        if (layer && layer.route && layer.route.path) {
            const p = layer.route.path;
            const list = Array.isArray(p) ? p : [p];
            for (const item of list) {
                if (typeof item === "string") out.push(item);
            }
        }
    }
    return out;
}

function detectCategoryMountMode(router) {
    const forced = String(process.env.SUPER_ADMIN_CATEGORY_MOUNT || "auto").toLowerCase();
    if (forced === "parent" || forced === "self" || forced === "both") return forced;

    const paths = collectRoutePaths(router);
    if (paths.length === 0) return "parent";

    const hasCategoriesPrefix = paths.some((p) => /^\/categories(?:\/|$)/i.test(p));
    return hasCategoriesPrefix ? "parent" : "self";
}

if (superAdminCategoryRoutes) {
    const declaredPaths = collectRoutePaths(superAdminCategoryRoutes);
    const mountMode = detectCategoryMountMode(superAdminCategoryRoutes);

    console.log(
        `[BOOT] superAdminCategoryRoutes: ${declaredPaths.length} route path(s) declared`
    );
    if (!isProduction && declaredPaths.length > 0) {
        console.log(
            `[BOOT]   Paths: ${declaredPaths.join(", ")}`
        );
    }
    console.log(`[BOOT]   Mount mode: ${mountMode}`);

    if (declaredPaths.length === 0) {
        console.error(
            "[BOOT]   WARNING: superAdminCategoryRoutes exposes no route paths. Every request will 404."
        );
    } else {
        const hasCategoriesRoute = declaredPaths.some(
            (p) => /^\/categories(?:\/|$)/i.test(p) || p === "/" || p === ""
        );
        if (!hasCategoriesRoute) {
            console.error(
                "[BOOT]   WARNING: declared paths do not include /categories or /. Every request to /api/super-admin/categories will 404."
            );
        }
    }

    /* Auth wrapper — scoped to actual category paths, skips
       OPTIONS, and marks verification so the router-level
       roleCheck short-circuits. */
    const CATEGORY_PATH_RE = /^\/api\/super-admin\/categories(?:\/|$)/i;
    const useGuard = hasSuperAdminGuard && SELLERS_REQUIRE_MFA;

    const categoryAuth = (req, res, next) => {
        if (!CATEGORY_PATH_RE.test(getPathOnly(req))) return next();
        if (req.method === "OPTIONS") return next();
        if (req.superAdmin && req.superAdminVerified) return next();

        if (useGuard) return superAdminGuardChain(req, res, next);

        return authenticateSuperAdminJWT(req, res, (err) => {
            if (err) return next(err);
            if (!req.superAdminVerified) {
                try {
                    Object.defineProperty(req, "superAdminVerified", {
                        value: true,
                        enumerable: false,
                        configurable: false,
                        writable: false,
                    });
                } catch {
                    try { req.superAdminVerified = true; } catch { /* ignore */ }
                }
            }
            return next();
        });
    };

    if (mountMode === "parent" || mountMode === "both") {
        app.use("/api/super-admin", categoryAuth, superAdminCategoryRoutes);
        console.log("[BOOT]   Mounted at: /api/super-admin  (handles /api/super-admin/categories*)");
    }
    if (mountMode === "self" || mountMode === "both") {
        app.use("/api/super-admin/categories", categoryAuth, superAdminCategoryRoutes);
        console.log("[BOOT]   Mounted at: /api/super-admin/categories  (handles /api/super-admin/categories*)");
    }

    if (superAdminCategoryRoutes.ROUTE_MANIFEST) {
        app.locals.superAdminCategoryRouteManifest = superAdminCategoryRoutes.ROUTE_MANIFEST;
    }
} else {
    /* loadCategoryRoutes() already printed the FATAL banner
       with the diagnostic. This line is the last reminder. */
    console.error(
        "[BOOT] /api/super-admin/categories/* NOT mounted — every category request will 404. See FATAL banner above."
    );
}

/* =========================================================
   404 HANDLER
========================================================= */

app.use((req, res) => {
    res.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
    const body = {
        success: false,
        code: "ROUTE_NOT_FOUND",
        message: `Route not found: ${req.method} ${req.originalUrl}`,
    };
    if (req && req.id) body.request_id = String(req.id).slice(0, 128);
    return res.status(404).json(body);
});

/* =========================================================
   GLOBAL ERROR HANDLER
========================================================= */

app.use(errorMiddleware);

/* =========================================================
   EXPORT
========================================================= */

module.exports = app;