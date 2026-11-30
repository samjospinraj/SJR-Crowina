"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER CATEGORY ROUTES

   FILE:
   src/routes/seller/category/categoryRoutes.js

   PURPOSE
   ---------------------------------------------------------
   • Category CRUD routes
   • Category validation
   • Category image upload (multer + sharp)
   • Multer error handling
   • Category hierarchy / path / ancestors / children
   • Category restore / admin actions
   • JWT-protected seller operations

   FIXES IN THIS REVISION (round 3)
   ---------------------------------------------------------
   • 🔴 FIX (`isAdminPrincipal`): now checks `req.isAdmin
     === true` first. `requireAdmin` (validator rev 3)
     sets `req.isAdmin = true` and `req.authRole`, but the
     seller JWT does not attach a `req.admin` object — so
     the previous helper only fired on `principal.isAdmin`
     inside `req.user`. On admin-role seller tokens where
     `authenticateSellerJWT` set only `req.user` /
     `req.seller` without `isAdmin`, `/categories/deleted`
     stripped `includeDeleted` for admins. The helper also
     now falls back to `req.seller`.

   • 🆕 ADDED: `POST /categories/reorder` (admin-only).
     Wires service rev 3 `reorderCategories({ order })` and
     validator rev 3 `validateReorder`.

   • 🆕 ADDED: `POST /categories/bulk-restore` (admin-only).
     Wires service rev 3 `bulkRestore({ ids })` and
     validator rev 3 `validateBulkRestore`.

   • 🆕 ADDED: `DELETE /categories/:id/hard` (admin-only).
     Wires service rev 3 `hardDelete({ reason })` and
     validator rev 3 `validateHardDeleteBody`. Optional
     body carries `{ reason }`.

   • 🆕 ADDED: `POST /categories/:id/lock` (admin-only).
     Symmetric with existing `POST /:id/unlock`. Wires
     service rev 3 `lockCategory` (system-context write,
     admin gated).

   • 🆕 ADDED: optional controller assertions for
     `reorderCategories`, `bulkRestore`, `hardDelete`,
     `lockCategory` — new routes mount only when the
     controller exposes the handler. A controller that
     has not yet implemented these can upgrade without a
     boot failure; the routes become live as soon as the
     handler lands.

   • 🆕 ADDED: OPTIONS + 405 handlers for the four new
     routes, matching the existing pattern.

   • 🆕 ADDED: ROUTE_MANIFEST entries for the four new
     routes.

   PRESERVED FROM ROUND 2
   ---------------------------------------------------------
   • OPTIONS preflight short-circuit at the router-wide
     auth gate.
   • Every path has an explicit OPTIONS handler and 405
     fallback with `Allow` header.
   • Case-insensitive role detection on
     `stripIncludeDeletedForNonAdmin`, honors
     `SUPER_ADMIN` role variant.
   • Boot-time controller method assertions.
   • HEAD mirrors for every GET route.
   • `_resetForTests` no-op.

   PRESERVED FROM ROUND 1
   ---------------------------------------------------------
   • Middleware order for multipart routes:
       requireAuthenticatedUser
       → uploadCategoryImage.single("image")
       → handleCategoryImageUploadError
       → processCategoryImage (sharp)
       → validateCreateCategory / validateUpdateCategory
       → cleanupImageOnFailure
       → controller
   • Static paths before dynamic `/:id`.
   • Admin-only: /deleted, /restore, /unlock, /activate,
     /deactivate.
   • Cleanup hook that deletes the newly-uploaded image
     when the response status is >= 400.

   IMPORTANT MIDDLEWARE ORDER
   ---------------------------------------------------------
   For multipart routes:

     1. authenticateSellerJWT     (router-level, opts out
                                   for OPTIONS)
     2. requireAuthenticatedUser  (route-level)
     3. validateCategoryId        (route-level, if :id)
     4. uploadCategoryImage.single("image")
     5. handleCategoryImageUploadError
     6. processCategoryImage
     7. validateCreateCategory / validateUpdateCategory
     8. cleanupImageOnFailure
     9. controller

   EXPECTED MOUNTING
   ---------------------------------------------------------
   This router itself applies `authenticateSellerJWT`, so
   it is safe to mount anywhere under `/api/seller/*`.
   Admin-only endpoints rely on `requireAdmin` from
   validator rev 3, which reads `req.isAdmin` /
   `req.authRole` set by the seller JWT for admin-role
   tokens.
========================================================= */

const express = require("express");

/* =========================================================
   CONTROLLER
========================================================= */

const categoryController = require(
  "../../../controllers/seller/category/categoryController"
);

/* =========================================================
   AUTHENTICATION
========================================================= */

const authenticateSellerJWT = require(
  "../../../middleware/seller/authenticateSellerJWT"
);

/* =========================================================
   VALIDATORS
========================================================= */

const {
  validateCreateCategory,
  validateUpdateCategory,
  validateCategoryId,
  validateCategoryQuery,
  validateNoBody,
  validateReorder,
  validateBulkRestore,
  validateHardDeleteBody,
  requireAuthenticatedUser,
  requireAdmin,
} = require(
  "../../../validators/seller/category/categoryValidator"
);

/* =========================================================
   CATEGORY IMAGE MIDDLEWARE
========================================================= */

const {
  uploadCategoryImage,
  processCategoryImage,
  handleCategoryImageUploadError,
  deleteCategoryImage,
} = require(
  "../../../middleware/seller/category/uploadCategoryImage"
);

/* =========================================================
   CONTROLLER ASSERTIONS
   ---------------------------------------------------------
   Fail fast at boot if a required controller method is
   missing. Optional methods (used by routes that may not
   yet be implemented on the controller) return `null` —
   the corresponding route is skipped instead of failing
   the whole router.
========================================================= */

function assertControllerMethod(name, { required = true } = {}) {
  const fn = categoryController && categoryController[name];
  if (typeof fn !== "function") {
    if (required) {
      throw new Error(
        `[sellerCategoryRoutes] categoryController.${name} is not a function.`
      );
    }
    return null;
  }
  return fn;
}

const ctrl = Object.freeze({
  createCategory:       assertControllerMethod("createCategory"),
  getCategories:        assertControllerMethod("getCategories"),
  getDeletedCategories: assertControllerMethod("getDeletedCategories"),
  getRootCategories:    assertControllerMethod("getRootCategories"),
  getCategoryHierarchy: assertControllerMethod("getCategoryHierarchy"),
  getCategoryPath:      assertControllerMethod("getCategoryPath"),
  getAncestors:         assertControllerMethod("getAncestors"),
  getChildren:          assertControllerMethod("getChildren"),
  getCategory:          assertControllerMethod("getCategory"),
  updateCategory:       assertControllerMethod("updateCategory"),
  deleteCategory:       assertControllerMethod("deleteCategory"),
  restoreCategory:      assertControllerMethod("restoreCategory"),
  unlockCategory:       assertControllerMethod("unlockCategory"),
  activateCategory:     assertControllerMethod("activateCategory"),
  deactivateCategory:   assertControllerMethod("deactivateCategory"),

  /* New admin actions (service rev 3). Mounted conditionally. */
  reorderCategories: assertControllerMethod("reorderCategories", {
    required: false,
  }),
  bulkRestore: assertControllerMethod("bulkRestore", {
    required: false,
  }),
  hardDelete: assertControllerMethod("hardDelete", {
    required: false,
  }),
  lockCategory: assertControllerMethod("lockCategory", {
    required: false,
  }),
});

/* =========================================================
   ROUTER
========================================================= */

const router = express.Router();

/* =========================================================
   ROUTER-WIDE AUTH — SKIP OPTIONS
========================================================= */

router.use((req, res, next) => {
  if (req.method === "OPTIONS") return next();
  return authenticateSellerJWT(req, res, next);
});

/* =========================================================
   HELPERS
========================================================= */

function preflight(methods) {
  const allow = methods.join(", ");
  return function preflightHandler(_req, res) {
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
      "Vary",
      "Origin, Access-Control-Request-Method, Access-Control-Request-Headers"
    );
    res.set(
      "Cache-Control",
      "no-store, no-cache, must-revalidate, private"
    );
    res.set("Pragma", "no-cache");
    return res.sendStatus(204);
  };
}

function methodNotAllowed(methods) {
  const allow = methods.join(", ");
  return function methodNotAllowedHandler(req, res) {
    res.set("Allow", allow);
    res.set(
      "Cache-Control",
      "no-store, no-cache, must-revalidate, private"
    );
    res.set("Pragma", "no-cache");
    const body = {
      success: false,
      code: "METHOD_NOT_ALLOWED",
      message: `Method not allowed. Allowed: ${allow}.`,
    };
    if (req && req.id) {
      body.request_id = String(req.id).slice(0, 128);
    }
    return res.status(405).json(body);
  };
}

/* =========================================================
   STRIP INCLUDE-DELETED FOR NON-ADMIN
   ---------------------------------------------------------
   Defence-in-depth for GET /categories and any future
   endpoint that accepts `?includeDeleted=`.

   🔴 round 3: now checks `req.isAdmin === true` first, so
   an admin whose `authenticateSellerJWT` set the flag on
   `req` (rather than on `req.user`) is correctly
   recognized. Also falls back to `req.seller` for JWT
   payloads that land there.
========================================================= */

function normalizeRole(role) {
  if (role === null || role === undefined) return null;
  const normalized = String(role).trim().toUpperCase();
  return normalized || null;
}

function isAdminPrincipal(req) {
  /* Fast path: prior gate (requireAdmin, authenticateXxxJWT)
     already classified this request. */
  if (req.isAdmin === true) return true;
  if (req.isSuperAdmin === true) return true;

  const principal =
    req.user || req.seller || req.moderator || req.admin || null;
  if (!principal || typeof principal !== "object") return false;

  if (
    principal.isAdmin === true ||
    principal.isAdmin === "true" ||
    principal.isSuperAdmin === true
  ) {
    return true;
  }

  const role = normalizeRole(principal.role);
  return (
    role === "ADMIN" ||
    role === "SUPERADMIN" ||
    role === "SUPER_ADMIN" ||
    role === "SUPER-ADMIN" ||
    role === "OWNER"
  );
}

const stripIncludeDeletedForNonAdmin = (req, res, next) => {
  if (!isAdminPrincipal(req) && req.query) {
    delete req.query.includeDeleted;
  }
  next();
};

/* =========================================================
   CLEANUP MIDDLEWARE
   ---------------------------------------------------------
   Deletes the uploaded image if the response is an error.
   MUST be placed AFTER processCategoryImage and BEFORE
   the controller.
========================================================= */

const cleanupImageOnFailure = (req, res, next) => {
  if (res.headersSent) return next();

  const uploadedFilePath =
    req.file && req.file.path ? req.file.path : null;

  if (!uploadedFilePath) return next();

  const shouldCleanup =
    req.file.optimized === true &&
    typeof uploadedFilePath === "string";

  if (!shouldCleanup) return next();

  const capturedFilename = req.file.filename || null;
  const capturedPath = uploadedFilePath;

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
};

/* =========================================================
   CREATE CATEGORY
   POST /api/seller/categories
   ---------------------------------------------------------
   Content-Type: multipart/form-data
   Fields: name, description, parentId, image
========================================================= */

router.post(
  "/categories",
  requireAuthenticatedUser,
  uploadCategoryImage.single("image"),
  handleCategoryImageUploadError,
  processCategoryImage,
  validateCreateCategory,
  cleanupImageOnFailure,
  ctrl.createCategory
);

/* =========================================================
   STATIC GET PATHS — MUST come before /:id
   ========================================================= */

/* GET /categories/root */
router.get(
  "/categories/root",
  requireAuthenticatedUser,
  validateCategoryQuery,
  ctrl.getRootCategories
);

router.head(
  "/categories/root",
  requireAuthenticatedUser,
  validateCategoryQuery,
  ctrl.getRootCategories
);

router.options(
  "/categories/root",
  preflight(["GET", "HEAD", "OPTIONS"])
);

router.all(
  "/categories/root",
  methodNotAllowed(["GET", "HEAD", "OPTIONS"])
);

/* GET /categories/deleted (admin only) */
router.get(
  "/categories/deleted",
  requireAuthenticatedUser,
  requireAdmin,
  stripIncludeDeletedForNonAdmin,
  validateCategoryQuery,
  ctrl.getDeletedCategories
);

router.head(
  "/categories/deleted",
  requireAuthenticatedUser,
  requireAdmin,
  stripIncludeDeletedForNonAdmin,
  validateCategoryQuery,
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

/* =========================================================
   ADMIN-ONLY STATIC PATHS — MUST come before /:id
   ========================================================= */

/* POST /categories/reorder (admin only) */
if (ctrl.reorderCategories) {
  router.post(
    "/categories/reorder",
    requireAuthenticatedUser,
    requireAdmin,
    validateReorder,
    ctrl.reorderCategories
  );

  router.options(
    "/categories/reorder",
    preflight(["POST", "OPTIONS"])
  );

  router.all(
    "/categories/reorder",
    methodNotAllowed(["POST", "OPTIONS"])
  );
}

/* POST /categories/bulk-restore (admin only) */
if (ctrl.bulkRestore) {
  router.post(
    "/categories/bulk-restore",
    requireAuthenticatedUser,
    requireAdmin,
    validateBulkRestore,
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

/* =========================================================
   GET ALL / FILTERED CATEGORIES
   GET /api/seller/categories
   ---------------------------------------------------------
   Query: level, parentId, search, isActive, isLocked,
          includeDeleted (admin only), page, limit
========================================================= */

router.get(
  "/categories",
  requireAuthenticatedUser,
  stripIncludeDeletedForNonAdmin,
  validateCategoryQuery,
  ctrl.getCategories
);

router.head(
  "/categories",
  requireAuthenticatedUser,
  stripIncludeDeletedForNonAdmin,
  validateCategoryQuery,
  ctrl.getCategories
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
   DYNAMIC /:id GET ROUTES
   ========================================================= */

/* GET /categories/:id/hierarchy */
router.get(
  "/categories/:id/hierarchy",
  requireAuthenticatedUser,
  validateCategoryId,
  ctrl.getCategoryHierarchy
);

router.head(
  "/categories/:id/hierarchy",
  requireAuthenticatedUser,
  validateCategoryId,
  ctrl.getCategoryHierarchy
);

router.options(
  "/categories/:id/hierarchy",
  preflight(["GET", "HEAD", "OPTIONS"])
);

router.all(
  "/categories/:id/hierarchy",
  methodNotAllowed(["GET", "HEAD", "OPTIONS"])
);

/* GET /categories/:id/path */
router.get(
  "/categories/:id/path",
  requireAuthenticatedUser,
  validateCategoryId,
  ctrl.getCategoryPath
);

router.head(
  "/categories/:id/path",
  requireAuthenticatedUser,
  validateCategoryId,
  ctrl.getCategoryPath
);

router.options(
  "/categories/:id/path",
  preflight(["GET", "HEAD", "OPTIONS"])
);

router.all(
  "/categories/:id/path",
  methodNotAllowed(["GET", "HEAD", "OPTIONS"])
);

/* GET /categories/:id/ancestors */
router.get(
  "/categories/:id/ancestors",
  requireAuthenticatedUser,
  validateCategoryId,
  ctrl.getAncestors
);

router.head(
  "/categories/:id/ancestors",
  requireAuthenticatedUser,
  validateCategoryId,
  ctrl.getAncestors
);

router.options(
  "/categories/:id/ancestors",
  preflight(["GET", "HEAD", "OPTIONS"])
);

router.all(
  "/categories/:id/ancestors",
  methodNotAllowed(["GET", "HEAD", "OPTIONS"])
);

/* GET /categories/:id/children */
router.get(
  "/categories/:id/children",
  requireAuthenticatedUser,
  validateCategoryId,
  ctrl.getChildren
);

router.head(
  "/categories/:id/children",
  requireAuthenticatedUser,
  validateCategoryId,
  ctrl.getChildren
);

router.options(
  "/categories/:id/children",
  preflight(["GET", "HEAD", "OPTIONS"])
);

router.all(
  "/categories/:id/children",
  methodNotAllowed(["GET", "HEAD", "OPTIONS"])
);

/* GET /categories/:id */
router.get(
  "/categories/:id",
  requireAuthenticatedUser,
  validateCategoryId,
  ctrl.getCategory
);

router.head(
  "/categories/:id",
  requireAuthenticatedUser,
  validateCategoryId,
  ctrl.getCategory
);

/* =========================================================
   UPDATE CATEGORY
   PUT / PATCH /api/seller/categories/:id
   ---------------------------------------------------------
   Content-Type: multipart/form-data
   Allowed fields: name, description, image
========================================================= */

const updateCategoryHandler = [
  requireAuthenticatedUser,
  validateCategoryId,
  uploadCategoryImage.single("image"),
  handleCategoryImageUploadError,
  processCategoryImage,
  validateUpdateCategory,
  cleanupImageOnFailure,
  ctrl.updateCategory,
];

router.put(
  "/categories/:id",
  ...updateCategoryHandler
);

router.patch(
  "/categories/:id",
  ...updateCategoryHandler
);

/* =========================================================
   DELETE CATEGORY
   DELETE /api/seller/categories/:id
========================================================= */

router.delete(
  "/categories/:id",
  requireAuthenticatedUser,
  validateCategoryId,
  validateNoBody,
  ctrl.deleteCategory
);

/* =========================================================
   HARD DELETE (ADMIN ONLY) — 🆕
   DELETE /api/seller/categories/:id/hard
   ---------------------------------------------------------
   Optional body: { reason }
========================================================= */

if (ctrl.hardDelete) {
  router.delete(
    "/categories/:id/hard",
    requireAuthenticatedUser,
    requireAdmin,
    validateCategoryId,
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

/* OPTIONS + 405 for the bare /:id path — declared AFTER
   the concrete methods above so Express has already routed
   them. `router.options` and `router.all` match OPTIONS and
   all remaining methods respectively. */
router.options(
  "/categories/:id",
  preflight([
    "GET",
    "HEAD",
    "PUT",
    "PATCH",
    "DELETE",
    "OPTIONS",
  ])
);

router.all(
  "/categories/:id",
  methodNotAllowed([
    "GET",
    "HEAD",
    "PUT",
    "PATCH",
    "DELETE",
    "OPTIONS",
  ])
);

/* =========================================================
   RESTORE CATEGORY (ADMIN ONLY)
   POST /api/seller/categories/:id/restore
========================================================= */

router.post(
  "/categories/:id/restore",
  requireAuthenticatedUser,
  requireAdmin,
  validateCategoryId,
  validateNoBody,
  ctrl.restoreCategory
);

router.options(
  "/categories/:id/restore",
  preflight(["POST", "OPTIONS"])
);

router.all(
  "/categories/:id/restore",
  methodNotAllowed(["POST", "OPTIONS"])
);

/* =========================================================
   LOCK CATEGORY (ADMIN ONLY) — 🆕
   POST /api/seller/categories/:id/lock
========================================================= */

if (ctrl.lockCategory) {
  router.post(
    "/categories/:id/lock",
    requireAuthenticatedUser,
    requireAdmin,
    validateCategoryId,
    validateNoBody,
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

/* =========================================================
   UNLOCK CATEGORY (ADMIN ONLY)
   POST /api/seller/categories/:id/unlock
========================================================= */

router.post(
  "/categories/:id/unlock",
  requireAuthenticatedUser,
  requireAdmin,
  validateCategoryId,
  validateNoBody,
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

/* =========================================================
   ACTIVATE CATEGORY (ADMIN ONLY)
========================================================= */

router.post(
  "/categories/:id/activate",
  requireAuthenticatedUser,
  requireAdmin,
  validateCategoryId,
  validateNoBody,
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

/* =========================================================
   DEACTIVATE CATEGORY (ADMIN ONLY)
========================================================= */

router.post(
  "/categories/:id/deactivate",
  requireAuthenticatedUser,
  requireAdmin,
  validateCategoryId,
  validateNoBody,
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

/* =========================================================
   EXPORT
========================================================= */

module.exports = router;

/* =========================================================
   ROUTE MANIFEST
========================================================= */

const freezeEntry = (e) => Object.freeze({ ...e });

const ROUTE_MANIFEST = [
  freezeEntry({ method: "POST",    path: "/categories",                     protected: true, roles: ["seller", "admin", "super_admin"] }),
  freezeEntry({ method: "GET",     path: "/categories",                     protected: true, roles: ["seller", "admin", "super_admin"] }),
  freezeEntry({ method: "HEAD",    path: "/categories",                     protected: true, roles: ["seller", "admin", "super_admin"] }),
  freezeEntry({ method: "GET",     path: "/categories/root",                protected: true, roles: ["seller", "admin", "super_admin"] }),
  freezeEntry({ method: "HEAD",    path: "/categories/root",                protected: true, roles: ["seller", "admin", "super_admin"] }),
  freezeEntry({ method: "GET",     path: "/categories/deleted",             protected: true, roles: ["admin", "super_admin"] }),
  freezeEntry({ method: "HEAD",    path: "/categories/deleted",             protected: true, roles: ["admin", "super_admin"] }),
  freezeEntry({ method: "GET",     path: "/categories/:id/hierarchy",       protected: true, roles: ["seller", "admin", "super_admin"] }),
  freezeEntry({ method: "HEAD",    path: "/categories/:id/hierarchy",       protected: true, roles: ["seller", "admin", "super_admin"] }),
  freezeEntry({ method: "GET",     path: "/categories/:id/path",            protected: true, roles: ["seller", "admin", "super_admin"] }),
  freezeEntry({ method: "HEAD",    path: "/categories/:id/path",            protected: true, roles: ["seller", "admin", "super_admin"] }),
  freezeEntry({ method: "GET",     path: "/categories/:id/ancestors",       protected: true, roles: ["seller", "admin", "super_admin"] }),
  freezeEntry({ method: "HEAD",    path: "/categories/:id/ancestors",       protected: true, roles: ["seller", "admin", "super_admin"] }),
  freezeEntry({ method: "GET",     path: "/categories/:id/children",        protected: true, roles: ["seller", "admin", "super_admin"] }),
  freezeEntry({ method: "HEAD",    path: "/categories/:id/children",        protected: true, roles: ["seller", "admin", "super_admin"] }),
  freezeEntry({ method: "GET",     path: "/categories/:id",                 protected: true, roles: ["seller", "admin", "super_admin"] }),
  freezeEntry({ method: "HEAD",    path: "/categories/:id",                 protected: true, roles: ["seller", "admin", "super_admin"] }),
  freezeEntry({ method: "PUT",     path: "/categories/:id",                 protected: true, roles: ["seller", "admin", "super_admin"] }),
  freezeEntry({ method: "PATCH",   path: "/categories/:id",                 protected: true, roles: ["seller", "admin", "super_admin"], aliasOf: "PUT" }),
  freezeEntry({ method: "DELETE",  path: "/categories/:id",                 protected: true, roles: ["seller", "admin", "super_admin"], soft: true }),
  freezeEntry({ method: "POST",    path: "/categories/:id/restore",         protected: true, roles: ["admin", "super_admin"] }),
  freezeEntry({ method: "POST",    path: "/categories/:id/lock",            protected: true, roles: ["admin", "super_admin"], optional: !ctrl.lockCategory }),
  freezeEntry({ method: "POST",    path: "/categories/:id/unlock",          protected: true, roles: ["admin", "super_admin"] }),
  freezeEntry({ method: "POST",    path: "/categories/:id/activate",        protected: true, roles: ["admin", "super_admin"] }),
  freezeEntry({ method: "POST",    path: "/categories/:id/deactivate",      protected: true, roles: ["admin", "super_admin"] }),
  freezeEntry({ method: "POST",    path: "/categories/reorder",             protected: true, roles: ["admin", "super_admin"], optional: !ctrl.reorderCategories }),
  freezeEntry({ method: "POST",    path: "/categories/bulk-restore",        protected: true, roles: ["admin", "super_admin"], optional: !ctrl.bulkRestore }),
  freezeEntry({ method: "DELETE",  path: "/categories/:id/hard",            protected: true, roles: ["admin", "super_admin"], hard: true, optional: !ctrl.hardDelete }),
  freezeEntry({ method: "OPTIONS", path: "/categories",                     protected: false }),
  freezeEntry({ method: "OPTIONS", path: "/categories/root",                protected: false }),
  freezeEntry({ method: "OPTIONS", path: "/categories/deleted",             protected: false }),
  freezeEntry({ method: "OPTIONS", path: "/categories/:id",                 protected: false }),
  freezeEntry({ method: "OPTIONS", path: "/categories/:id/hierarchy",       protected: false }),
  freezeEntry({ method: "OPTIONS", path: "/categories/:id/path",            protected: false }),
  freezeEntry({ method: "OPTIONS", path: "/categories/:id/ancestors",       protected: false }),
  freezeEntry({ method: "OPTIONS", path: "/categories/:id/children",        protected: false }),
  freezeEntry({ method: "OPTIONS", path: "/categories/:id/restore",         protected: false }),
  freezeEntry({ method: "OPTIONS", path: "/categories/:id/lock",            protected: false }),
  freezeEntry({ method: "OPTIONS", path: "/categories/:id/unlock",          protected: false }),
  freezeEntry({ method: "OPTIONS", path: "/categories/:id/activate",        protected: false }),
  freezeEntry({ method: "OPTIONS", path: "/categories/:id/deactivate",      protected: false }),
  freezeEntry({ method: "OPTIONS", path: "/categories/reorder",             protected: false }),
  freezeEntry({ method: "OPTIONS", path: "/categories/bulk-restore",        protected: false }),
  freezeEntry({ method: "OPTIONS", path: "/categories/:id/hard",            protected: false }),
];

module.exports.ROUTE_MANIFEST = Object.freeze(ROUTE_MANIFEST);

/* =========================================================
   TEST HOOKS
========================================================= */

module.exports._resetForTests = function _resetForTests() {
  // No module-scoped caches to reset.
  return true;
};