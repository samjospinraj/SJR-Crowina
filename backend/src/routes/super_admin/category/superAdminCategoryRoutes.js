"use strict";

/* =========================================================
   SJR CROWNIA
   SUPER ADMIN CATEGORY ROUTES

   FILE:
   src/routes/super_admin/superAdminCategoryRoutes.js
   (also works unchanged from
    src/routes/super_admin/category/superAdminCategoryRoutes.js)

   REVISION (round 13 — sockets re-export)
   ---------------------------------------------------------
   • 🟢 ADDED: socket re-exports — `setIO`,
     `attachSocketHandlers`, `getSocketStats`,
     `emitCategoryEvent`, `SOCKET_EVENTS`, `SOCKET_ROOM`,
     `SOCKET_ALSO_GLOBAL`, `SOCKET_NAMESPACE`,
     `SOCKET_ENABLED`. Guarded so an older controller that
     lacks them does not break the router.
   • 🟢 ADDED: `_requireJsonOrMultipart` and
     `_cleanupImageOnFailure` exported for integration
     tests (mirrors admin-side round-5 hooks).

   PRESERVED FROM ROUND 12
   ---------------------------------------------------------
   • 🆕 multipart image upload on POST /categories,
     PATCH /categories/:id, PUT /categories/:id.
   • requireJsonOrMultipart (fixes 415 on multipart).
   • cleanupImageOnFailure (unlinks fresh files on >=400).
   • validateSuperAdminCategoryIdParam BEFORE multer on
     PATCH / PUT.
   • requireJsonOrMultipart AFTER processCategoryImage.
   • Boot-time assertions on all multer exports.
   • ROUTE_MANIFEST carries multipart flags.

   PRESERVED FROM ROUND 11
   ---------------------------------------------------------
   • POST /:id/lock, /categories/bulk-restore,
     /categories/stats.
   • `assertControllerMethod({ required = false })`.
   • `sortBy` / `sortOrder` accepted end-to-end.
   • CORS applied before auth; OPTIONS skips auth.
   • `wrapAsync` on auth + controllers.
   • `requireFromSrc` path guard.
   • Single auth dispatch.
   • `_stopRateLimiters` best-effort shutdown.
   • Bucket prefixes.
========================================================= */

const path = require("path");
const express = require("express");

/* =========================================================
   SRC-ROOT RESOLUTION
========================================================= */

const ROUTES_SEGMENT = path.sep + "routes" + path.sep;
const routesIndex = __dirname.lastIndexOf(ROUTES_SEGMENT);

if (routesIndex === -1) {
    throw new Error(
        `[superAdminCategoryRoutes] Cannot locate the "routes" folder from ${__dirname}. ` +
            "This file must live somewhere under src/routes/."
    );
}

const SRC_ROOT = __dirname.slice(0, routesIndex);

/* =========================================================
   requireFromSrc
========================================================= */

function requireFromSrc(paths) {
    const list = Array.isArray(paths) ? paths : [paths];
    const tried = [];

    for (const relativePath of list) {
        if (
            relativePath.startsWith("../") ||
            relativePath.startsWith("..\\") ||
            path.isAbsolute(relativePath)
        ) {
            throw new Error(
                `[superAdminCategoryRoutes] requireFromSrc() was called with ` +
                    `"${relativePath}", which is NOT relative to src/. ` +
                    `Pass a path like "controllers/super_admin/..." instead.`
            );
        }

        const absolute = path.join(SRC_ROOT, relativePath);
        try {
            const mod = require(absolute);
            // eslint-disable-next-line no-console
            console.log(
                `[superAdminCategoryRoutes] loaded ${relativePath} ← ${absolute}`
            );
            return mod;
        } catch (error) {
            tried.push({ absolute, error });
        }
    }

    const details = tried
        .map(
            (t) =>
                `  ✗ ${t.absolute}\n      ${t.error?.code || "ERROR"}: ${t.error?.message}`
        )
        .join("\n");

    // eslint-disable-next-line no-console
    console.error(
        `[superAdminCategoryRoutes] FAILED to load all candidates:\n${details}`
    );

    throw tried[0].error;
}

/* =========================================================
   MODULE RESOLUTION — anchored at `src/`
========================================================= */

const controller = requireFromSrc([
    "controllers/super_admin/superAdminCategoryController",
    "controllers/super_admin/category/superAdminCategoryController",
]);

const authenticateSuperAdminJWT = requireFromSrc([
    "middleware/super_admin/authenticateSuperAdminJWT",
]);

const requireSuperAdminRole = requireFromSrc([
    "validators/super_admin/auth/requireSuperAdminRole",
    "middleware/super_admin/requireSuperAdminRole",
]);

const validator = requireFromSrc([
    "middleware/super_admin/validateSuperAdminCategoryInput",
    "validators/super_admin/validateSuperAdminCategoryInput",
    "validators/super_admin/category/validateSuperAdminCategoryInput",
]);

/* 🆕 round 12: multer + sharp pipeline for multipart uploads. */
const imageUploadModule = requireFromSrc([
    "middleware/seller/category/uploadCategoryImage",
    "middleware/uploadCategoryImage",
]);

/* =========================================================
   VALIDATOR EXPORT ASSERTION
========================================================= */

const {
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
    makeRateLimiter,
    resolveAdminBucketKey,
    isJsonMediaType,
    ALLOWED_ADMIN_ACTIONS,
} = validator;

for (const fn of [
    "requireJsonBody",
    "validateSuperAdminCategoryIdParam",
    "validateCreateCategoryBody",
    "validateUpdateCategoryBody",
    "validateReorderCategoriesBody",
    "validateBulkRestoreBody",
    "validateListQuery",
    "validateEmptyBody",
    "validateHardDeleteBody",
    "validateAdminActionParams",
    "makeRateLimiter",
    "resolveAdminBucketKey",
    "isJsonMediaType",
]) {
    if (typeof validator[fn] !== "function") {
        throw new Error(
            `[superAdminCategoryRoutes] validator.${fn} is not a function.`
        );
    }
}
if (!Array.isArray(ALLOWED_ADMIN_ACTIONS)) {
    throw new Error(
        "[superAdminCategoryRoutes] ALLOWED_ADMIN_ACTIONS is not an array."
    );
}

/* =========================================================
   🆕 IMAGE-UPLOAD EXPORT ASSERTION
========================================================= */

const {
    uploadCategoryImage,
    processCategoryImage,
    handleCategoryImageUploadError,
    deleteCategoryImage,
} = imageUploadModule;

if (
    !uploadCategoryImage ||
    typeof uploadCategoryImage.single !== "function"
) {
    throw new Error(
        "[superAdminCategoryRoutes] uploadCategoryImage.single is not a function. " +
            "Check src/middleware/seller/category/uploadCategoryImage.js — the module must export a multer instance."
    );
}

if (typeof processCategoryImage !== "function") {
    throw new Error(
        "[superAdminCategoryRoutes] processCategoryImage is not a function. " +
            "The sharp pipeline must be exported from the upload-category-image middleware."
    );
}

if (typeof handleCategoryImageUploadError !== "function") {
    throw new Error(
        "[superAdminCategoryRoutes] handleCategoryImageUploadError is not a function. " +
            "The multer-error mapper must be exported from the upload-category-image middleware."
    );
}

if (typeof deleteCategoryImage !== "function") {
    throw new Error(
        "[superAdminCategoryRoutes] deleteCategoryImage is not a function. " +
            "The cleanup helper must be exported from the upload-category-image middleware."
    );
}

/* =========================================================
   ROLE MIDDLEWARE — construct from the factory
========================================================= */

let roleCheck;
try {
    const maybeMw =
        typeof requireSuperAdminRole === "function"
            ? requireSuperAdminRole()
            : null;
    if (typeof maybeMw !== "function") {
        throw new Error(
            "requireSuperAdminRole() did not return a function (expected a factory returning a middleware)."
        );
    }
    roleCheck = maybeMw;
} catch (e) {
    throw new Error(
        "[superAdminCategoryRoutes] Could not construct requireSuperAdminRole middleware: " +
            (e?.message || e)
    );
}

/* =========================================================
   CONTROLLER METHOD ASSERTION
========================================================= */

function assertControllerMethod(name, { required = true } = {}) {
    const fn = controller && controller[name];
    if (typeof fn !== "function") {
        if (!required) return null;

        const available =
            controller && typeof controller === "object"
                ? Object.keys(controller).filter(
                      (k) => typeof controller[k] === "function"
                  )
                : [];
        // eslint-disable-next-line no-console
        console.error(
            `[superAdminCategoryRoutes] controller.${name} is not a function.`
        );
        // eslint-disable-next-line no-console
        console.error(`  Controller type: ${typeof controller}`);
        // eslint-disable-next-line no-console
        console.error(
            `  Exported functions: ${available.join(", ") || "(none)"}`
        );
        throw new Error(
            `[superAdminCategoryRoutes] controller.${name} is not a function.`
        );
    }
    return fn;
}

const ctrl = Object.freeze({
    list: assertControllerMethod("list"),
    getOne: assertControllerMethod("getOne"),
    create: assertControllerMethod("create"),
    update: assertControllerMethod("update"),
    remove: assertControllerMethod("remove"),
    restore: assertControllerMethod("restore"),
    reorder: assertControllerMethod("reorder"),
    performAdminAction: assertControllerMethod("performAdminAction"),

    bulkRestore: assertControllerMethod("bulkRestore", { required: false }),
    getStats: assertControllerMethod("getStats", { required: false }),
});

/* =========================================================
   ROUTER
========================================================= */

const router = express.Router();

/* =========================================================
   HELPERS
========================================================= */

const RAW_FRONTEND_URL =
    process.env.FRONTEND_URL || "http://localhost:5173";

const ALLOWED_ORIGINS = new Set(
    String(RAW_FRONTEND_URL)
        .split(",")
        .map((v) => v.trim().replace(/\/+$/, "").toLowerCase())
        .filter(Boolean)
);

const ORIGIN_CACHE_MAX = 256;
const originAllowedCache = new Map();

function isOriginAllowed(origin) {
    if (
        typeof origin !== "string" ||
        origin.length === 0 ||
        origin.length > 2048
    ) {
        return false;
    }
    const hit = originAllowedCache.get(origin);
    if (hit !== undefined) return hit;

    const normalized = origin.trim().replace(/\/+$/, "").toLowerCase();
    const allowed = ALLOWED_ORIGINS.has(normalized);

    if (originAllowedCache.size >= ORIGIN_CACHE_MAX) {
        originAllowedCache.clear();
    }
    originAllowedCache.set(origin, allowed);
    return allowed;
}

function applyCorsHeaders(req, res) {
    const origin = req.headers?.origin;
    if (!origin) return;
    if (!isOriginAllowed(origin)) return;

    res.set("Access-Control-Allow-Origin", origin);
    res.set("Access-Control-Allow-Credentials", "true");
    res.set(
        "Vary",
        "Origin, Access-Control-Request-Method, Access-Control-Request-Headers"
    );
}

function corsMiddleware(req, res, next) {
    applyCorsHeaders(req, res);
    next();
}

function noStore(req, res, next) {
    res.set(
        "Cache-Control",
        "no-store, no-cache, must-revalidate, private"
    );
    res.set("Pragma", "no-cache");
    res.set("Expires", "0");
    applyCorsHeaders(req, res);
    next();
}

function wrapAsync(handler) {
    return function wrapped(req, res, next) {
        let settled = false;
        const done = (err) => {
            if (settled) return;
            settled = true;
            if (res && res.headersSent) return;
            next(err);
        };
        try {
            const result = handler(req, res, done);
            if (result && typeof result.then === "function") {
                result.catch(done);
            }
        } catch (err) {
            done(err);
        }
    };
}

function stampAction(name) {
    if (!ALLOWED_ADMIN_ACTIONS.includes(name)) {
        throw new Error(
            `[superAdminCategoryRoutes] stampAction("${name}") is not in ALLOWED_ADMIN_ACTIONS.`
        );
    }
    return function stampActionHandler(req, _res, next) {
        req.params = req.params || {};
        req.params.action = name;
        next();
    };
}

/* 🆕 round 12: allow multipart bodies through requireJsonBody. */
function requireJsonOrMultipart(req, res, next) {
    const ct = String(req.headers?.["content-type"] || "").toLowerCase();
    if (ct.startsWith("multipart/form-data")) {
        return next();
    }
    return requireJsonBody(req, res, next);
}

/* 🆕 round 12: cleanup the just-written file when the response
   status is >= 400. Copied from seller routes rev 3 — same
   behaviour: only deletes files the middleware itself created
   (`req.file.optimized === true`). */
function cleanupImageOnFailure(req, res, next) {
    if (res.headersSent) return next();
    if (!req.file || !req.file.path) return next();
    if (req.file.optimized !== true) return next();
    if (typeof req.file.path !== "string") return next();

    const capturedFilename = req.file.filename || null;
    const capturedPath = req.file.path;

    const originalJson = res.json.bind(res);
    const originalSend = res.send.bind(res);

    let cleanedUp = false;

    const cleanup = async () => {
        if (cleanedUp) return;
        cleanedUp = true;

        try {
            const target = capturedFilename || capturedPath;
            const deleted = await deleteCategoryImage(target);

            if (!deleted && process.env.NODE_ENV !== "test") {
                // eslint-disable-next-line no-console
                console.warn(
                    "⚠️ cleanupImageOnFailure could not delete category image:",
                    target
                );
            }
        } catch (cleanupError) {
            // eslint-disable-next-line no-console
            console.error(
                "❌ cleanupImageOnFailure failed:",
                cleanupError
            );
        }
    };

    res.json = function (body) {
        if (res.statusCode >= 400) cleanup();
        return originalJson(body);
    };

    res.send = function (body) {
        if (res.statusCode >= 400) cleanup();
        return originalSend(body);
    };

    res.on("finish", () => {
        if (res.statusCode >= 400) cleanup();
    });

    res.on("close", () => {
        if (!res.writableEnded) cleanup();
    });

    next();
}

function preflight(methods) {
    const allow = methods.join(", ");
    return function preflightHandler(req, res) {
        applyCorsHeaders(req, res);
        res.set("Allow", allow);
        res.set("Access-Control-Allow-Methods", allow);
        res.set(
            "Access-Control-Allow-Headers",
            "Content-Type, Authorization, X-Request-Id"
        );
        res.set(
            "Access-Control-Expose-Headers",
            "X-Request-Id, X-Total-Count"
        );
        res.set("Access-Control-Max-Age", "600");
        res.set(
            "Cache-Control",
            "no-store, no-cache, must-revalidate, private"
        );
        res.set("Pragma", "no-cache");
        res.set("Expires", "0");
        return res.sendStatus(204);
    };
}

function methodNotAllowed(methods) {
    const allow = methods.join(", ");
    return function methodNotAllowedHandler(req, res) {
        applyCorsHeaders(req, res);
        res.set("Allow", allow);
        res.set(
            "Cache-Control",
            "no-store, no-cache, must-revalidate, private"
        );
        res.set("Pragma", "no-cache");
        res.set("Expires", "0");
        const body = {
            success: false,
            code: "METHOD_NOT_ALLOWED",
            message: `Method not allowed. Allowed: ${allow}.`,
        };
        if (req && req.id) body.request_id = String(req.id).slice(0, 128);
        return res.status(405).json(body);
    };
}

/* =========================================================
   AUTH (CORS first, then single auth dispatch)
========================================================= */

const categoryAuthMiddleware = wrapAsync((req, res, next) => {
    if (req.method === "OPTIONS") return next();
    if (req.superAdmin && req.superAdminVerified) {
        return roleCheck(req, res, next);
    }
    return authenticateSuperAdminJWT(req, res, (err) => {
        if (err) return next(err);
        return roleCheck(req, res, next);
    });
});

router.use("/categories", corsMiddleware, categoryAuthMiddleware);

/* =========================================================
   RATE LIMITERS
========================================================= */

const writeRateLimiter = makeRateLimiter({
    windowMs: 60 * 1000,
    max: 60,
    keyGenerator: (req) => `sa:cat:write|${resolveAdminBucketKey(req)}`,
});

const deleteRateLimiter = makeRateLimiter({
    windowMs: 60 * 1000,
    max: 20,
    keyGenerator: (req) => `sa:cat:delete|${resolveAdminBucketKey(req)}`,
});

const readRateLimiter = makeRateLimiter({
    windowMs: 60 * 1000,
    max: 600,
    keyGenerator: (req) => `sa:cat:read|${resolveAdminBucketKey(req)}`,
});

/* Only parses JSON bodies. Multipart is handled by multer below. */
const categoryBodyLimit = express.json({
    limit: "32kb",
    type: (req) => isJsonMediaType(req.headers?.["content-type"]),
});

/* =========================================================
   STATIC PATHS FIRST
========================================================= */

router.post(
    "/categories/reorder",
    noStore,
    writeRateLimiter,
    categoryBodyLimit,
    requireJsonBody,
    validateReorderCategoriesBody,
    wrapAsync(ctrl.reorder)
);

router.options(
    "/categories/reorder",
    preflight(["POST", "OPTIONS"])
);

router.all(
    "/categories/reorder",
    methodNotAllowed(["POST", "OPTIONS"])
);

if (ctrl.bulkRestore) {
    router.post(
        "/categories/bulk-restore",
        noStore,
        writeRateLimiter,
        categoryBodyLimit,
        requireJsonBody,
        validateBulkRestoreBody,
        wrapAsync(ctrl.bulkRestore)
    );

    router.options(
        "/categories/bulk-restore",
        preflight(["POST", "OPTIONS"])
    );

    router.all(
        "/categories/bulk-restore",
        methodNotAllowed(["POST", "OPTIONS"])
    );
}

if (ctrl.getStats) {
    router.get(
        "/categories/stats",
        noStore,
        readRateLimiter,
        wrapAsync(ctrl.getStats)
    );

    router.head(
        "/categories/stats",
        noStore,
        readRateLimiter,
        wrapAsync(ctrl.getStats)
    );

    router.options(
        "/categories/stats",
        preflight(["GET", "HEAD", "OPTIONS"])
    );

    router.all(
        "/categories/stats",
        methodNotAllowed(["GET", "HEAD", "OPTIONS"])
    );
}

/* =========================================================
   COLLECTION ROUTES
========================================================= */

router.get(
    "/categories",
    noStore,
    readRateLimiter,
    validateListQuery,
    wrapAsync(ctrl.list)
);

router.head(
    "/categories",
    noStore,
    readRateLimiter,
    validateListQuery,
    wrapAsync(ctrl.list)
);

/* 🆕 round 12: create accepts multipart (file) OR JSON (URL). */
router.post(
    "/categories",
    noStore,
    writeRateLimiter,
    uploadCategoryImage.single("image"),
    handleCategoryImageUploadError,
    processCategoryImage,
    categoryBodyLimit,
    requireJsonOrMultipart,
    validateCreateCategoryBody,
    cleanupImageOnFailure,
    wrapAsync(ctrl.create)
);

router.options(
    "/categories",
    preflight(["GET", "HEAD", "POST", "OPTIONS"])
);

router.all(
    "/categories",
    methodNotAllowed(["GET", "HEAD", "POST", "OPTIONS"])
);

/* =========================================================
   DYNAMIC /:id
========================================================= */

router.get(
    "/categories/:id",
    noStore,
    readRateLimiter,
    validateSuperAdminCategoryIdParam,
    wrapAsync(ctrl.getOne)
);

router.head(
    "/categories/:id",
    noStore,
    readRateLimiter,
    validateSuperAdminCategoryIdParam,
    wrapAsync(ctrl.getOne)
);

/* 🆕 round 12: PATCH accepts multipart OR JSON.
   `validateSuperAdminCategoryIdParam` runs BEFORE multer so an
   invalid UUID fails fast without writing a file. */
router.patch(
    "/categories/:id",
    noStore,
    writeRateLimiter,
    validateSuperAdminCategoryIdParam,
    uploadCategoryImage.single("image"),
    handleCategoryImageUploadError,
    processCategoryImage,
    categoryBodyLimit,
    requireJsonOrMultipart,
    validateUpdateCategoryBody,
    cleanupImageOnFailure,
    wrapAsync(ctrl.update)
);

router.put(
    "/categories/:id",
    noStore,
    writeRateLimiter,
    validateSuperAdminCategoryIdParam,
    uploadCategoryImage.single("image"),
    handleCategoryImageUploadError,
    processCategoryImage,
    categoryBodyLimit,
    requireJsonOrMultipart,
    validateUpdateCategoryBody,
    cleanupImageOnFailure,
    wrapAsync(ctrl.update)
);

router.delete(
    "/categories/:id",
    noStore,
    deleteRateLimiter,
    categoryBodyLimit,
    requireJsonBody,
    validateSuperAdminCategoryIdParam,
    validateEmptyBody,
    wrapAsync(ctrl.remove)
);

/* ---------- Action subresources ---------- */

router.post(
    "/categories/:id/restore",
    noStore,
    writeRateLimiter,
    categoryBodyLimit,
    validateSuperAdminCategoryIdParam,
    stampAction("restore"),
    validateAdminActionParams,
    validateEmptyBody,
    wrapAsync(ctrl.restore)
);

router.options(
    "/categories/:id/restore",
    preflight(["POST", "OPTIONS"])
);

router.all(
    "/categories/:id/restore",
    methodNotAllowed(["POST", "OPTIONS"])
);

router.post(
    "/categories/:id/lock",
    noStore,
    writeRateLimiter,
    categoryBodyLimit,
    validateSuperAdminCategoryIdParam,
    stampAction("lock"),
    validateAdminActionParams,
    validateEmptyBody,
    wrapAsync(ctrl.performAdminAction)
);

router.options(
    "/categories/:id/lock",
    preflight(["POST", "OPTIONS"])
);

router.all(
    "/categories/:id/lock",
    methodNotAllowed(["POST", "OPTIONS"])
);

router.post(
    "/categories/:id/unlock",
    noStore,
    writeRateLimiter,
    categoryBodyLimit,
    validateSuperAdminCategoryIdParam,
    stampAction("unlock"),
    validateAdminActionParams,
    validateEmptyBody,
    wrapAsync(ctrl.performAdminAction)
);

router.options(
    "/categories/:id/unlock",
    preflight(["POST", "OPTIONS"])
);

router.all(
    "/categories/:id/unlock",
    methodNotAllowed(["POST", "OPTIONS"])
);

router.post(
    "/categories/:id/activate",
    noStore,
    writeRateLimiter,
    categoryBodyLimit,
    validateSuperAdminCategoryIdParam,
    stampAction("activate"),
    validateAdminActionParams,
    validateEmptyBody,
    wrapAsync(ctrl.performAdminAction)
);

router.options(
    "/categories/:id/activate",
    preflight(["POST", "OPTIONS"])
);

router.all(
    "/categories/:id/activate",
    methodNotAllowed(["POST", "OPTIONS"])
);

router.post(
    "/categories/:id/deactivate",
    noStore,
    writeRateLimiter,
    categoryBodyLimit,
    validateSuperAdminCategoryIdParam,
    stampAction("deactivate"),
    validateAdminActionParams,
    validateEmptyBody,
    wrapAsync(ctrl.performAdminAction)
);

router.options(
    "/categories/:id/deactivate",
    preflight(["POST", "OPTIONS"])
);

router.all(
    "/categories/:id/deactivate",
    methodNotAllowed(["POST", "OPTIONS"])
);

router.post(
    "/categories/:id/hard-delete",
    noStore,
    deleteRateLimiter,
    categoryBodyLimit,
    requireJsonBody,
    validateSuperAdminCategoryIdParam,
    stampAction("hard-delete"),
    validateAdminActionParams,
    validateHardDeleteBody,
    wrapAsync(ctrl.performAdminAction)
);

router.options(
    "/categories/:id/hard-delete",
    preflight(["POST", "OPTIONS"])
);

router.all(
    "/categories/:id/hard-delete",
    methodNotAllowed(["POST", "OPTIONS"])
);

/* ---------- Bare /:id OPTIONS + 405 ---------- */

router.options(
    "/categories/:id",
    preflight(["GET", "HEAD", "PATCH", "PUT", "DELETE", "OPTIONS"])
);

router.all(
    "/categories/:id",
    methodNotAllowed([
        "GET",
        "HEAD",
        "PATCH",
        "PUT",
        "DELETE",
        "OPTIONS",
    ])
);

/* =========================================================
   EXPORTS
========================================================= */

module.exports = router;

/* =========================================================
   🟢 SOCKET RE-EXPORTS (optional, guarded)
   ---------------------------------------------------------
   Makes `setIO` / `attachSocketHandlers` / `SOCKET_EVENTS`
   importable from the routes module for a single bootstrap
   path. Safe to omit — the controller remains the source
   of truth.
========================================================= */

module.exports.SOCKET_ENABLED =
    typeof controller.setIO === "function";

if (typeof controller.setIO === "function") {
    module.exports.setIO = controller.setIO;
}

if (typeof controller.attachSocketHandlers === "function") {
    module.exports.attachSocketHandlers =
        controller.attachSocketHandlers;
}

if (typeof controller.getSocketStats === "function") {
    module.exports.getSocketStats = controller.getSocketStats;
}

if (typeof controller.emitCategoryEvent === "function") {
    module.exports.emitCategoryEvent =
        controller.emitCategoryEvent;
}

if (controller.SOCKET_EVENTS) {
    module.exports.SOCKET_EVENTS = controller.SOCKET_EVENTS;
}

if (controller.SOCKET_ROOM) {
    module.exports.SOCKET_ROOM = controller.SOCKET_ROOM;
}

if (controller.SOCKET_ALSO_GLOBAL !== undefined) {
    module.exports.SOCKET_ALSO_GLOBAL =
        controller.SOCKET_ALSO_GLOBAL;
}

if (controller.SOCKET_NAMESPACE !== undefined) {
    module.exports.SOCKET_NAMESPACE =
        controller.SOCKET_NAMESPACE;
}

/* =========================================================
   ROUTE MANIFEST
========================================================= */

const freezeEntry = (e) => Object.freeze({ ...e });

const manifestEntries = [
    /* CRUD */
    freezeEntry({ method: "GET",   path: "/categories", protected: true, roles: ["super_admin"] }),
    freezeEntry({ method: "HEAD",  path: "/categories", protected: true, roles: ["super_admin"] }),
    freezeEntry({ method: "POST",  path: "/categories", protected: true, roles: ["super_admin"], multipart: true }),
    freezeEntry({ method: "POST",  path: "/categories/reorder", protected: true, roles: ["super_admin"], bulk: true }),

    /* Optional endpoints */
    freezeEntry({ method: "POST",  path: "/categories/bulk-restore", protected: true, roles: ["super_admin"], bulk: true, optional: !ctrl.bulkRestore }),
    freezeEntry({ method: "GET",   path: "/categories/stats", protected: true, roles: ["super_admin"], optional: !ctrl.getStats }),
    freezeEntry({ method: "HEAD",  path: "/categories/stats", protected: true, roles: ["super_admin"], optional: !ctrl.getStats }),

    /* Dynamic :id */
    freezeEntry({ method: "GET",   path: "/categories/:id", protected: true, roles: ["super_admin"] }),
    freezeEntry({ method: "HEAD",  path: "/categories/:id", protected: true, roles: ["super_admin"] }),
    freezeEntry({ method: "PATCH", path: "/categories/:id", protected: true, roles: ["super_admin"], multipart: true }),
    freezeEntry({ method: "PUT",   path: "/categories/:id", protected: true, roles: ["super_admin"], aliasOf: "PATCH", multipart: true }),
    freezeEntry({ method: "DELETE", path: "/categories/:id", protected: true, roles: ["super_admin"], soft: true }),

    /* Admin actions */
    freezeEntry({ method: "POST", path: "/categories/:id/restore", protected: true, roles: ["super_admin"] }),
    freezeEntry({ method: "POST", path: "/categories/:id/lock", protected: true, roles: ["super_admin"] }),
    freezeEntry({ method: "POST", path: "/categories/:id/unlock", protected: true, roles: ["super_admin"] }),
    freezeEntry({ method: "POST", path: "/categories/:id/activate", protected: true, roles: ["super_admin"] }),
    freezeEntry({ method: "POST", path: "/categories/:id/deactivate", protected: true, roles: ["super_admin"] }),
    freezeEntry({ method: "POST", path: "/categories/:id/hard-delete", protected: true, roles: ["super_admin"], destructive: true }),

    /* Preflight */
    freezeEntry({ method: "OPTIONS", path: "/categories", protected: false }),
    freezeEntry({ method: "OPTIONS", path: "/categories/reorder", protected: false }),
    freezeEntry({ method: "OPTIONS", path: "/categories/bulk-restore", protected: false, optional: !ctrl.bulkRestore }),
    freezeEntry({ method: "OPTIONS", path: "/categories/stats", protected: false, optional: !ctrl.getStats }),
    freezeEntry({ method: "OPTIONS", path: "/categories/:id", protected: false }),
    freezeEntry({ method: "OPTIONS", path: "/categories/:id/restore", protected: false }),
    freezeEntry({ method: "OPTIONS", path: "/categories/:id/lock", protected: false }),
    freezeEntry({ method: "OPTIONS", path: "/categories/:id/unlock", protected: false }),
    freezeEntry({ method: "OPTIONS", path: "/categories/:id/activate", protected: false }),
    freezeEntry({ method: "OPTIONS", path: "/categories/:id/deactivate", protected: false }),
    freezeEntry({ method: "OPTIONS", path: "/categories/:id/hard-delete", protected: false }),
];

module.exports.ROUTE_MANIFEST = Object.freeze(manifestEntries);

/* =========================================================
   TEST HOOKS
========================================================= */

module.exports._rateLimiters = Object.freeze({
    write: writeRateLimiter,
    delete: deleteRateLimiter,
    read: readRateLimiter,
});

module.exports._getRateLimitStats = function _getRateLimitStats() {
    const limiters = {
        write: writeRateLimiter,
        delete: deleteRateLimiter,
        read: readRateLimiter,
    };
    const out = {};
    for (const [name, limiter] of Object.entries(limiters)) {
        if (!limiter || typeof limiter !== "function") {
            out[name] = { present: false };
            continue;
        }
        const info = {
            present: true,
            stoppable: typeof limiter.stop === "function",
        };
        const store = limiter._store || limiter.store;
        if (store && typeof store.stats === "function") {
            try {
                info.store = store.stats();
            } catch { /* ignore */ }
        }
        out[name] = info;
    }
    return out;
};

module.exports._stopRateLimiters = function _stopRateLimiters() {
    for (const limiter of [
        writeRateLimiter,
        deleteRateLimiter,
        readRateLimiter,
    ]) {
        if (limiter && typeof limiter.stop === "function") {
            try {
                limiter.stop();
            } catch { /* best-effort */ }
        }
    }
};

module.exports._isOriginAllowed = isOriginAllowed;

/* 🟢 round 13: expose middleware + pipeline for integration tests. */
module.exports._requireJsonOrMultipart = requireJsonOrMultipart;
module.exports._cleanupImageOnFailure = cleanupImageOnFailure;
module.exports._multipartPipeline = Object.freeze({
    upload: uploadCategoryImage.single("image"),
    uploadErrorHandler: handleCategoryImageUploadError,
    processImage: processCategoryImage,
    jsonParser: categoryBodyLimit,
});

module.exports._modulePaths = Object.freeze({
    srcRoot: SRC_ROOT,
    controller: "controllers/super_admin/superAdminCategoryController",
    authenticateSuperAdminJWT: "middleware/super_admin/authenticateSuperAdminJWT",
    requireSuperAdminRole: "validators/super_admin/auth/requireSuperAdminRole",
    validator: "middleware/super_admin/validateSuperAdminCategoryInput",
    imageUploadModule: "middleware/seller/category/uploadCategoryImage",
});