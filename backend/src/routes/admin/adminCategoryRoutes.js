"use strict";

/* =========================================================
   SJR CROWNIA
   ADMIN CATEGORY ROUTES

   FILE:
   src/routes/admin/adminCategoryRoutes.js

   FIXES IN THIS REVISION (round 5 — sockets re-export)
   ---------------------------------------------------------
   • 🔴 FIX (HEAD /categories was unreachable):
     `router.all("/categories", methodNotAllowed(...))`
     was registered BEFORE `router.head("/categories", ...)`.
     Because Express's `router.all()` matches every method
     (including HEAD), HEAD requests hit the 405 fallback
     and returned 405 even though HEAD is declared in the
     manifest. Moved the HEAD handler to right after GET.

   • 🔴 FIX (same ordering issue, future-proofing):
     `router.head("/categories/:id", ...)` was already
     registered before the 405 fallback for `/:id`, but
     was moved up next to the GET handler for symmetry
     and to prevent regressions.

   • 🟢 ADDED: socket re-exports — `setIO`,
     `attachSocketHandlers`, `getSocketStats`,
     `emitCategoryEvent`, `SOCKET_EVENTS`, `SOCKET_ROOM`,
     `SOCKET_ALSO_GLOBAL`, `SOCKET_NAMESPACE`,
     `SOCKET_ENABLED`. Guarded so an older controller
     that lacks them does not break the router.

   • 🟢 ADDED: `_requireJsonOrMultipart` and
     `_multipartChain` exported for integration tests.

   PRESERVED FROM ROUND 4
   ---------------------------------------------------------
   • Full multipart chain on POST /categories,
     PATCH /categories/:id, PUT /categories/:id.
   • `requireJsonOrMultipart` 415 fast-fail.
   • Router-level `handleCategoryImageUploadError`.
   • trace tags: multipart.enter / accept / reject.

   PRESERVED FROM ROUND 3
   ---------------------------------------------------------
   • All admin-category endpoints from round 3.
   • `assertControllerMethod({ required })`.
   • Static paths before /:id.
   • OPTIONS-before-405 ordering.
   • Per-method rate limiters, role presets, audit hooks,
     body-limit parser, `requireJsonBody` for JSON-only
     routes, `validateEmptyBody` for no-body endpoints,
     HEAD mirrors.
========================================================= */

const express = require("express");

const adminCategoryController = require(
    "../../controllers/admin/adminCategoryController"
);

const requireAdminRole = require(
    "../../validators/admin/auth/requireAdminRole"
);

const auditAdminAction = require(
    "../../validators/admin/auth/auditAdminAction"
);

const {
    requireJsonBody,
    validateCategoryIdParam,
    validateCreateCategoryBody,
    validateUpdateCategoryBody,
    validateReorderCategoriesBody,
    validateBulkRestoreBody,
    validateHardDeleteBody,
    validateListQuery,
    validateEmptyBody,
    makeRateLimiter,
} = require(
    "../../validators/admin/category/validateAdminCategoryInput"
);

/* 🆕 ROUND 4: multipart chain. */
const {
    uploadCategoryImage,
    processCategoryImage,
    handleCategoryImageUploadError,
} = require("../../middleware/seller/category/uploadCategoryImage");

/* =========================================================
   BOOT ASSERTIONS — DEFENSIVE FACTORIES
========================================================= */

if (typeof requireAdminRole !== "function") {
    throw new Error(
        "[adminCategoryRoutes] requireAdminRole is not a function. Check src/validators/admin/auth/requireAdminRole.js."
    );
}

if (typeof auditAdminAction !== "function") {
    throw new Error(
        "[adminCategoryRoutes] auditAdminAction is not a function. Check src/validators/admin/auth/auditAdminAction.js."
    );
}

/* 🆕 ROUND 4: assert the multipart chain is importable. */
if (
    !uploadCategoryImage ||
    typeof uploadCategoryImage.single !== "function"
) {
    throw new Error(
        "[adminCategoryRoutes] uploadCategoryImage is not a multer instance. Check src/middleware/uploadCategoryImage.js."
    );
}

if (typeof processCategoryImage !== "function") {
    throw new Error(
        "[adminCategoryRoutes] processCategoryImage is not a middleware function. Check src/middleware/uploadCategoryImage.js."
    );
}

if (typeof handleCategoryImageUploadError !== "function") {
    throw new Error(
        "[adminCategoryRoutes] handleCategoryImageUploadError is not an error handler. Check src/middleware/uploadCategoryImage.js."
    );
}

/* =========================================================
   CONTROLLER ASSERTIONS
========================================================= */

function assertControllerMethod(name, { required = true } = {}) {
    const fn =
        adminCategoryController &&
        adminCategoryController[name];
    if (typeof fn !== "function") {
        if (required) {
            throw new Error(
                `[adminCategoryRoutes] adminCategoryController.${name} is not a function.`
            );
        }
        return null;
    }
    return fn;
}

const ctrl = Object.freeze({
    /* Round-1 required endpoints. */
    reorder: assertControllerMethod("reorder"),
    list:    assertControllerMethod("list"),
    create:  assertControllerMethod("create"),
    getOne:  assertControllerMethod("getOne"),
    update:  assertControllerMethod("update"),
    restore: assertControllerMethod("restore"),
    remove:  assertControllerMethod("remove"),

    /* Round-3 optional endpoints (mounted only when present). */
    bulkRestore:        assertControllerMethod("bulkRestore",        { required: false }),
    hardDelete:         assertControllerMethod("hardDelete",         { required: false }),
    lockCategory:       assertControllerMethod("lockCategory",       { required: false }),
    unlockCategory:     assertControllerMethod("unlockCategory",     { required: false }),
    activateCategory:   assertControllerMethod("activateCategory",   { required: false }),
    deactivateCategory: assertControllerMethod("deactivateCategory", { required: false }),
    getStats:           assertControllerMethod("getStats",           { required: false }),
    getDeletedCategories: assertControllerMethod("getDeletedCategories", { required: false }),
});

/* =========================================================
   ROUTER
========================================================= */

const router = express.Router();

/* =========================================================
   ROUTE-LEVEL BODY SIZE CAP (JSON only)
========================================================= */

const categoryBodyLimit = express.json({ limit: "32kb" });

/* =========================================================
   RATE LIMITERS
========================================================= */

const writeRateLimiter = makeRateLimiter({
    windowMs: 60 * 1000,
    max: 60,
    key: "admin_category_write",
});

const deleteRateLimiter = makeRateLimiter({
    windowMs: 60 * 1000,
    max: 30,
    key: "admin_category_delete",
});

const readRateLimiter = makeRateLimiter({
    windowMs: 60 * 1000,
    max: 600,
    key: "admin_category_read",
});

/* =========================================================
   ROLE PRESETS
========================================================= */

const writeRoles = requireAdminRole("super_admin", "admin");
const deleteRoles = requireAdminRole("super_admin");

if (typeof writeRoles !== "function") {
    throw new Error(
        "[adminCategoryRoutes] requireAdminRole(...) did not return a middleware function for write roles."
    );
}

if (typeof deleteRoles !== "function") {
    throw new Error(
        "[adminCategoryRoutes] requireAdminRole(...) did not return a middleware function for delete roles."
    );
}

/* =========================================================
   CORS / PREFLIGHT HELPERS
========================================================= */

const RAW_FRONTEND_URL =
    process.env.FRONTEND_URL || "http://localhost:5173";

const ALLOWED_ORIGINS = new Set(
    String(RAW_FRONTEND_URL)
        .split(",")
        .map((v) => v.trim().replace(/\/+$/, "").toLowerCase())
        .filter(Boolean)
);

function applyCorsHeaders(req, res) {
    const origin = req.headers?.origin;
    if (!origin) return;

    const normalized = String(origin)
        .trim()
        .replace(/\/+$/, "")
        .toLowerCase();

    if (!ALLOWED_ORIGINS.has(normalized)) {
        return;
    }

    res.set("Access-Control-Allow-Origin", origin);
    res.set("Access-Control-Allow-Credentials", "true");
    res.set(
        "Vary",
        "Origin, Access-Control-Request-Method, Access-Control-Request-Headers"
    );
}

function withRequestId(body, req) {
    if (req && req.id) {
        body.request_id = String(req.id).slice(0, 128);
    }
    return body;
}

function noStore(_req, res, next) {
    res.set(
        "Cache-Control",
        "no-store, no-cache, must-revalidate, private"
    );
    res.set("Pragma", "no-cache");
    res.set("Expires", "0");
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
        return res.status(405).json(
            withRequestId(
                {
                    success: false,
                    code: "METHOD_NOT_ALLOWED",
                    message: `Method not allowed. Allowed: ${allow}.`,
                },
                req
            )
        );
    };
}

/* =========================================================
   🆕 ROUND 4: requireJsonOrMultipart
   ---------------------------------------------------------
   Accepts application/json AND multipart/form-data.
   Returns 415 SUPER_ADMIN_UNSUPPORTED_MEDIA_TYPE for
   anything else. Runs BEFORE any body parser so we fail
   fast without touching the body stream.
========================================================= */

function requireJsonOrMultipart(req, res, next) {
    const raw = String(req.headers["content-type"] || "")
        .trim()
        .toLowerCase();

    /* Strip charset / boundary parameters. */
    const baseType = raw.split(";")[0].trim();

    const isJson = baseType === "application/json";
    const isMultipart = baseType === "multipart/form-data";

    if (isJson || isMultipart) {
        return next();
    }

    const body = withRequestId(
        {
            success: false,
            code: "SUPER_ADMIN_UNSUPPORTED_MEDIA_TYPE",
            message:
                "Content-Type must be application/json or multipart/form-data.",
        },
        req
    );

    res.set(
        "Cache-Control",
        "no-store, no-cache, must-revalidate, private"
    );
    res.set("Pragma", "no-cache");
    return res.status(415).json(body);
}

/* =========================================================
   🆕 ROUND 4: reusable multipart chain for POST/PATCH/PUT
   ========================================================= */

const multipartChain = [
    uploadCategoryImage.single("image"),
    processCategoryImage,
];

/* =========================================================
   STATIC PATHS FIRST — MUST come before /:id
   ========================================================= */

/* -----------------------------------------
   POST /categories/reorder
----------------------------------------- */
router.post(
    "/categories/reorder",
    noStore,
    categoryBodyLimit,
    requireJsonBody,
    writeRateLimiter,
    writeRoles,
    auditAdminAction({
        action: "category.reorder",
        target_type: "category",
    }),
    validateReorderCategoriesBody,
    ctrl.reorder
);

router.options(
    "/categories/reorder",
    preflight(["POST", "OPTIONS"])
);

router.all(
    "/categories/reorder",
    methodNotAllowed(["POST", "OPTIONS"])
);

/* -----------------------------------------
   POST /categories/bulk-restore
----------------------------------------- */
if (ctrl.bulkRestore) {
    router.post(
        "/categories/bulk-restore",
        noStore,
        categoryBodyLimit,
        requireJsonBody,
        writeRateLimiter,
        writeRoles,
        auditAdminAction({
            action: "category.bulk_restore",
            target_type: "category",
        }),
        validateBulkRestoreBody,
        ctrl.bulkRestore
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

/* -----------------------------------------
   GET /categories/deleted
----------------------------------------- */
if (ctrl.getDeletedCategories) {
    router.get(
        "/categories/deleted",
        noStore,
        readRateLimiter,
        validateListQuery,
        ctrl.getDeletedCategories
    );

    router.head(
        "/categories/deleted",
        noStore,
        readRateLimiter,
        validateListQuery,
        ctrl.getDeletedCategories
    );

    router.options(
        "/categories/deleted",
        preflight(["GET", "HEAD", "OPTIONS"])
    );

    router.all(
        "/categories/deleted",
        methodNotAllowed(["GET", "HEAD", "OPTIONS"])
    );
}

/* -----------------------------------------
   GET /categories/stats
----------------------------------------- */
if (ctrl.getStats) {
    router.get(
        "/categories/stats",
        noStore,
        readRateLimiter,
        ctrl.getStats
    );

    router.head(
        "/categories/stats",
        noStore,
        readRateLimiter,
        ctrl.getStats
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
    ctrl.list
);

/* 🟢 FIX: HEAD /categories must come BEFORE the 405 fallback,
   otherwise `router.all(...)` fires first and returns 405. */
router.head(
    "/categories",
    noStore,
    readRateLimiter,
    validateListQuery,
    ctrl.list
);

/* 🔴 ROUND 4: mount the multipart chain. */
router.post(
    "/categories",
    noStore,
    requireJsonOrMultipart,      // 🆕 fail fast on bad Content-Type
    multipartChain[0],           // multer.single("image")
    multipartChain[1],           // processCategoryImage
    categoryBodyLimit,           // express.json (skips multipart)
    writeRateLimiter,
    writeRoles,
    auditAdminAction({
        action: "category.create",
        target_type: "category",
        target_from_response: "data.category.id",
    }),
    validateCreateCategoryBody,
    ctrl.create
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
   DYNAMIC /:id ROUTES — MUST come after static paths
   ========================================================= */

router.get(
    "/categories/:id",
    noStore,
    readRateLimiter,
    validateCategoryIdParam,
    ctrl.getOne
);

/* 🟢 FIX: HEAD /categories/:id kept adjacent to GET for symmetry
   and to guarantee it runs before the 405 fallback below. */
router.head(
    "/categories/:id",
    noStore,
    readRateLimiter,
    validateCategoryIdParam,
    ctrl.getOne
);

/* 🔴 ROUND 4: mount the multipart chain. */
router.patch(
    "/categories/:id",
    noStore,
    requireJsonOrMultipart,      // 🆕
    multipartChain[0],           // multer.single("image")
    multipartChain[1],           // processCategoryImage
    categoryBodyLimit,
    writeRateLimiter,
    validateCategoryIdParam,
    writeRoles,
    auditAdminAction({
        action: "category.update",
        target_type: "category",
        target_from_params: "id",
    }),
    validateUpdateCategoryBody,
    ctrl.update
);

/* 🔴 ROUND 4: mount the multipart chain. */
router.put(
    "/categories/:id",
    noStore,
    requireJsonOrMultipart,      // 🆕
    multipartChain[0],           // multer.single("image")
    multipartChain[1],           // processCategoryImage
    categoryBodyLimit,
    writeRateLimiter,
    validateCategoryIdParam,
    writeRoles,
    auditAdminAction({
        action: "category.update",
        target_type: "category",
        target_from_params: "id",
    }),
    validateUpdateCategoryBody,
    ctrl.update
);

/* -----------------------------------------
   POST /categories/:id/restore
----------------------------------------- */
router.post(
    "/categories/:id/restore",
    noStore,
    categoryBodyLimit,
    writeRateLimiter,
    validateCategoryIdParam,
    writeRoles,
    auditAdminAction({
        action: "category.restore",
        target_type: "category",
        target_from_params: "id",
    }),
    validateEmptyBody,
    ctrl.restore
);

router.options(
    "/categories/:id/restore",
    preflight(["POST", "OPTIONS"])
);

router.all(
    "/categories/:id/restore",
    methodNotAllowed(["POST", "OPTIONS"])
);

/* -----------------------------------------
   POST /categories/:id/lock
----------------------------------------- */
if (ctrl.lockCategory) {
    router.post(
        "/categories/:id/lock",
        noStore,
        categoryBodyLimit,
        writeRateLimiter,
        validateCategoryIdParam,
        writeRoles,
        auditAdminAction({
            action: "category.lock",
            target_type: "category",
            target_from_params: "id",
        }),
        validateEmptyBody,
        ctrl.lockCategory
    );

    router.options(
        "/categories/:id/lock",
        preflight(["POST", "OPTIONS"])
    );

    router.all(
        "/categories/:id/lock",
        methodNotAllowed(["POST", "OPTIONS"])
    );
}

/* -----------------------------------------
   POST /categories/:id/unlock
----------------------------------------- */
if (ctrl.unlockCategory) {
    router.post(
        "/categories/:id/unlock",
        noStore,
        categoryBodyLimit,
        writeRateLimiter,
        validateCategoryIdParam,
        writeRoles,
        auditAdminAction({
            action: "category.unlock",
            target_type: "category",
            target_from_params: "id",
        }),
        validateEmptyBody,
        ctrl.unlockCategory
    );

    router.options(
        "/categories/:id/unlock",
        preflight(["POST", "OPTIONS"])
    );

    router.all(
        "/categories/:id/unlock",
        methodNotAllowed(["POST", "OPTIONS"])
    );
}

/* -----------------------------------------
   POST /categories/:id/activate
----------------------------------------- */
if (ctrl.activateCategory) {
    router.post(
        "/categories/:id/activate",
        noStore,
        categoryBodyLimit,
        writeRateLimiter,
        validateCategoryIdParam,
        writeRoles,
        auditAdminAction({
            action: "category.activate",
            target_type: "category",
            target_from_params: "id",
        }),
        validateEmptyBody,
        ctrl.activateCategory
    );

    router.options(
        "/categories/:id/activate",
        preflight(["POST", "OPTIONS"])
    );

    router.all(
        "/categories/:id/activate",
        methodNotAllowed(["POST", "OPTIONS"])
    );
}

/* -----------------------------------------
   POST /categories/:id/deactivate
----------------------------------------- */
if (ctrl.deactivateCategory) {
    router.post(
        "/categories/:id/deactivate",
        noStore,
        categoryBodyLimit,
        writeRateLimiter,
        validateCategoryIdParam,
        writeRoles,
        auditAdminAction({
            action: "category.deactivate",
            target_type: "category",
            target_from_params: "id",
        }),
        validateEmptyBody,
        ctrl.deactivateCategory
    );

    router.options(
        "/categories/:id/deactivate",
        preflight(["POST", "OPTIONS"])
    );

    router.all(
        "/categories/:id/deactivate",
        methodNotAllowed(["POST", "OPTIONS"])
    );
}

/* -----------------------------------------
   DELETE /categories/:id (soft delete)
----------------------------------------- */
router.delete(
    "/categories/:id",
    noStore,
    categoryBodyLimit,
    deleteRateLimiter,
    validateCategoryIdParam,
    deleteRoles,
    auditAdminAction({
        action: "category.delete",
        target_type: "category",
        target_from_params: "id",
    }),
    validateEmptyBody,
    ctrl.remove
);

/* -----------------------------------------
   DELETE /categories/:id/hard
----------------------------------------- */
if (ctrl.hardDelete) {
    router.delete(
        "/categories/:id/hard",
        noStore,
        categoryBodyLimit,
        deleteRateLimiter,
        validateCategoryIdParam,
        deleteRoles,
        auditAdminAction({
            action: "category.hard_delete",
            target_type: "category",
            target_from_params: "id",
        }),
        validateHardDeleteBody,
        ctrl.hardDelete
    );

    router.options(
        "/categories/:id/hard",
        preflight(["DELETE", "OPTIONS"])
    );

    router.all(
        "/categories/:id/hard",
        methodNotAllowed(["DELETE", "OPTIONS"])
    );
}

/* =========================================================
   HEAD MIRRORS FOR OTHER COLLECTION PATHS
   (the /categories and /categories/:id HEAD handlers are
    registered above, next to their GET handlers, so they
    are guaranteed to fire BEFORE the 405 fallbacks)
========================================================= */

/* (none remaining — moved above) */

/* =========================================================
   OPTIONS PREFLIGHT FOR REMAINING PATHS
========================================================= */

router.options(
    "/categories/:id",
    preflight(["GET", "HEAD", "PATCH", "PUT", "DELETE", "OPTIONS"])
);

/* =========================================================
   405 FALLBACKS FOR REMAINING PATHS
========================================================= */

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
   🆕 ROUND 4: ROUTER-LEVEL MULTER ERROR HANDLER
   ---------------------------------------------------------
   Catches `LIMIT_FILE_SIZE`, `LIMIT_UNEXPECTED_FILE`,
   `LIMIT_FIELD_VALUE`, etc. from any route and rewrites
   them to canonical `CATEGORY_IMAGE_*` 400s. Non-multer
   errors pass through untouched (`next(error)`).
========================================================= */

router.use(handleCategoryImageUploadError);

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
    typeof adminCategoryController.setIO === "function";

if (typeof adminCategoryController.setIO === "function") {
    module.exports.setIO = adminCategoryController.setIO;
}

if (typeof adminCategoryController.attachSocketHandlers === "function") {
    module.exports.attachSocketHandlers =
        adminCategoryController.attachSocketHandlers;
}

if (typeof adminCategoryController.getSocketStats === "function") {
    module.exports.getSocketStats =
        adminCategoryController.getSocketStats;
}

if (typeof adminCategoryController.emitCategoryEvent === "function") {
    module.exports.emitCategoryEvent =
        adminCategoryController.emitCategoryEvent;
}

if (adminCategoryController.SOCKET_EVENTS) {
    module.exports.SOCKET_EVENTS =
        adminCategoryController.SOCKET_EVENTS;
}

if (adminCategoryController.SOCKET_ROOM) {
    module.exports.SOCKET_ROOM =
        adminCategoryController.SOCKET_ROOM;
}

if (adminCategoryController.SOCKET_ALSO_GLOBAL !== undefined) {
    module.exports.SOCKET_ALSO_GLOBAL =
        adminCategoryController.SOCKET_ALSO_GLOBAL;
}

if (adminCategoryController.SOCKET_NAMESPACE !== undefined) {
    module.exports.SOCKET_NAMESPACE =
        adminCategoryController.SOCKET_NAMESPACE;
}

/* =========================================================
   ROUTE MANIFEST
========================================================= */

const manifestEntries = [
    /* CRUD */
    { method: "GET",    path: "/categories",             protected: true, roles: "any-admin" },
    { method: "HEAD",   path: "/categories",             protected: true, roles: "any-admin" },
    { method: "GET",    path: "/categories/:id",         protected: true, roles: "any-admin" },
    { method: "HEAD",   path: "/categories/:id",         protected: true, roles: "any-admin" },
    { method: "POST",   path: "/categories",             protected: true, roles: ["super_admin", "admin"], multipart: true },
    { method: "POST",   path: "/categories/reorder",     protected: true, roles: ["super_admin", "admin"], bulk: true },
    { method: "PATCH",  path: "/categories/:id",         protected: true, roles: ["super_admin", "admin"], multipart: true },
    { method: "PUT",    path: "/categories/:id",         protected: true, roles: ["super_admin", "admin"], aliasOf: "PATCH", multipart: true },
    { method: "POST",   path: "/categories/:id/restore", protected: true, roles: ["super_admin", "admin"] },
    { method: "DELETE", path: "/categories/:id",         protected: true, roles: ["super_admin"] },

    /* Optional — mounted only when controller method exists */
    { method: "POST",   path: "/categories/bulk-restore",     protected: true, roles: ["super_admin", "admin"], bulk: true, optional: !ctrl.bulkRestore },
    { method: "DELETE", path: "/categories/:id/hard",         protected: true, roles: ["super_admin"], hard: true, optional: !ctrl.hardDelete },
    { method: "POST",   path: "/categories/:id/lock",         protected: true, roles: ["super_admin", "admin"], optional: !ctrl.lockCategory },
    { method: "POST",   path: "/categories/:id/unlock",       protected: true, roles: ["super_admin", "admin"], optional: !ctrl.unlockCategory },
    { method: "POST",   path: "/categories/:id/activate",     protected: true, roles: ["super_admin", "admin"], optional: !ctrl.activateCategory },
    { method: "POST",   path: "/categories/:id/deactivate",   protected: true, roles: ["super_admin", "admin"], optional: !ctrl.deactivateCategory },
    { method: "GET",    path: "/categories/deleted",          protected: true, roles: "any-admin", optional: !ctrl.getDeletedCategories },
    { method: "HEAD",   path: "/categories/deleted",          protected: true, roles: "any-admin", optional: !ctrl.getDeletedCategories },
    { method: "GET",    path: "/categories/stats",            protected: true, roles: "any-admin", optional: !ctrl.getStats },
    { method: "HEAD",   path: "/categories/stats",            protected: true, roles: "any-admin", optional: !ctrl.getStats },

    /* Preflight */
    { method: "OPTIONS", path: "/categories",                     protected: false },
    { method: "OPTIONS", path: "/categories/reorder",             protected: false },
    { method: "OPTIONS", path: "/categories/:id",                 protected: false },
    { method: "OPTIONS", path: "/categories/:id/restore",         protected: false },
    { method: "OPTIONS", path: "/categories/bulk-restore",        protected: false, optional: !ctrl.bulkRestore },
    { method: "OPTIONS", path: "/categories/:id/hard",            protected: false, optional: !ctrl.hardDelete },
    { method: "OPTIONS", path: "/categories/:id/lock",            protected: false, optional: !ctrl.lockCategory },
    { method: "OPTIONS", path: "/categories/:id/unlock",          protected: false, optional: !ctrl.unlockCategory },
    { method: "OPTIONS", path: "/categories/:id/activate",        protected: false, optional: !ctrl.activateCategory },
    { method: "OPTIONS", path: "/categories/:id/deactivate",      protected: false, optional: !ctrl.deactivateCategory },
    { method: "OPTIONS", path: "/categories/deleted",             protected: false, optional: !ctrl.getDeletedCategories },
    { method: "OPTIONS", path: "/categories/stats",               protected: false, optional: !ctrl.getStats },
];

module.exports.ROUTE_MANIFEST = Object.freeze(
    manifestEntries.map(Object.freeze)
);

/* =========================================================
   TEST HOOKS
========================================================= */

module.exports._rateLimiters = Object.freeze({
    write: writeRateLimiter,
    delete: deleteRateLimiter,
    read: readRateLimiter,
});

module.exports._stopRateLimiters = function _stopRateLimiters() {
    for (const limiter of [
        writeRateLimiter,
        deleteRateLimiter,
        readRateLimiter,
    ]) {
        if (limiter && typeof limiter.stop === "function") {
            limiter.stop();
        }
    }
};

module.exports._requireJsonOrMultipart = requireJsonOrMultipart;
module.exports._multipartChain = Object.freeze(multipartChain.slice());

module.exports._resetForTests = function _resetForTests() {
    // No module-scoped caches to reset.
    return true;
};