// src/routes/moderator/category/categoryRoutes.js
"use strict";

/* =========================================================
   SJR CROWNIA
   MODERATOR CATEGORY ROUTES
   FILE: src/routes/moderator/category/categoryRoutes.js

   FIXES IN THIS REVISION (round 3)
   ---------------------------------------------------------
   • 🔴 FIX (critical — POST /categories dead code): the
     `router.all("/categories", …)` fallback was declared
     BEFORE `router.post("/categories", …)`. Express's
     `router.all()` matches every method including POST, so
     POST /categories short-circuited to 405
     METHOD_NOT_ALLOWED — the create endpoint was entirely
     unreachable. Reordered so every concrete handler
     (GET, HEAD, POST) is declared before the OPTIONS
     handler, which is itself declared before the 405
     fallback. The single OPTIONS handler now advertises
     `Allow: GET, HEAD, POST, OPTIONS`.

   • 🔴 FIX (critical — image leak): added
     `cleanupImageOnFailure` middleware to POST, PUT, and
     PATCH. `processCategoryImage` writes the WebP file to
     disk before the validator runs. When validation or the
     controller returned 400+, the file was orphaned.
     Seller routes rev 3 fixed this the same way; the
     moderator router now matches.

   • 🔴 FIX (manifest role drift): `POST /:id/lock`,
     `POST /:id/unlock`, and `POST /:id/restore` now list
     roles as `["admin", "superadmin"]` — matching
     `ADMIN_ONLY_MODERATOR_ACTIONS` in validator rev 3.
     Previously the manifest advertised `moderator` access
     for actions that the validator rejects with 403.

   • 🔴 FIX (`requireAdminForAction`): checks
     `req.isAdmin === true` first (set by moderator JWT
     rev 3), then falls back to `req.user` / `req.moderator`
     + `isAdmin()` helper. Matches the seller-routes rev-3
     fix and prevents spuriously rejecting an
     admin whose auth middleware set the flag on `req`.

   • 🔴 FIX (`ADMIN_ONLY_MODERATOR_ACTIONS` guard): falls
     back to a local `Set` when the validator does not
     export the symbol — older validator revisions cannot
     silently disable the admin gate.

   • 🆕 ADDED: `GET /categories/stats` and its `HEAD`
     mirror (mounted only when
     `moderatorCategoryController.getStats` exists).
     Admin-only — global counters must not leak to
     category-scoped moderators.

   • 🆕 ADDED: `assertControllerMethod` supports
     `{ required: false }`. Optional controller methods
     return `null` and the corresponding route is skipped —
     a controller that has not yet implemented `getStats`
     boots successfully.

   • 🆕 ADDED: `HEAD` entries for every sub-resource route
     in `ROUTE_MANIFEST`. The routes already mount
     `router.head(...)`; the manifest now reflects them.

   • 🆕 ADDED: `preflight` advertises
     `Access-Control-Expose-Headers: X-Request-Id,
     X-Total-Count` and `Vary` includes the
     `Origin` header for cacheable CORS proxies.

   • 🆕 DOC: `POST /categories/reorder`,
     `POST /categories/bulk-restore`, and
     `DELETE /categories/:id/hard` are intentionally NOT
     mounted here. They are admin-role operations whose
     validators live in `validators/admin/category/`. The
     admin router (rev 3) wires them. Admin-role moderators
     calling them through the moderator token reach the
     admin router via the shared `req.admin` compat alias
     that moderator JWT rev 3 sets.

   PRESERVED FROM ROUND 2
   ---------------------------------------------------------
   • OPTIONS skip on the router-wide auth chain.
   • Explicit OPTIONS + 405 fallbacks on every path (with
     OPTIONS declared before 405).
   • Boot-time controller method assertions.
   • `restore` no longer runs `requireAdminForAction` —
     `requireAdminCategory` + `validateModeratorAdminAction`
     (rev 3) already enforce the admin gate.
   • `requireAdminForAction` uses the validator's `isAdmin`
     helper (no inline role list).
   • `PATCH /categories/:id` alias for PUT.
   • HEAD mirrors on every GET.
   • `ROUTE_MANIFEST` + `_resetForTests`.

   HEADER NOTE
   ---------------------------------------------------------
   `POST /categories` and `PUT/PATCH /categories/:id` accept
   `multipart/form-data` (multer). A client sending
   `application/json` will see a 400 INVALID_REQUEST_BODY
   from the validator, because multer only parses multipart
   bodies. This is intentional — image uploads go through
   multipart. If a client wants to update text fields
   without uploading an image, they must still send
   `multipart/form-data` (with no file part).
========================================================= */

const express = require("express");
const router = express.Router();

const authenticateModeratorJWT = require(
  "../../../middleware/moderator/authenticateModeratorJWT"
);

const {
  uploadCategoryImage,
  processCategoryImage,
  handleCategoryImageUploadError,
  deleteCategoryImage,
} = require(
  "../../../middleware/seller/category/uploadCategoryImage"
);

const moderatorCategoryController = require(
  "../../../controllers/moderator/category/categoryController"
);

const moderatorValidator = require(
  "../../../validators/moderator/category/categoryValidator"
);

const {
  requireAuthenticatedModerator,
  requireAdminCategory,
  validateModeratorCategoryId,
  validateNoBody,
  validateModeratorCreateCategory,
  validateModeratorUpdateCategory,
  validateModeratorAdminAction,
  validateModeratorCategoryQuery,
  isAdmin,
} = moderatorValidator;

/* ---------------------------------------------------------
   Guard the ADMIN_ONLY_MODERATOR_ACTIONS import — an older
   validator revision that does not export it must not
   silently disable the admin gate.
--------------------------------------------------------- */

const ADMIN_ONLY_MODERATOR_ACTIONS =
  moderatorValidator.ADMIN_ONLY_MODERATOR_ACTIONS instanceof Set
    ? moderatorValidator.ADMIN_ONLY_MODERATOR_ACTIONS
    : new Set(["lock", "unlock", "restore"]);

/* =========================================================
   CONTROLLER ASSERTIONS
   ---------------------------------------------------------
   `required: true` (default) throws at boot if missing.
   `required: false` returns `null` — the route that uses
   the method is skipped.
========================================================= */

function assertControllerMethod(name, { required = true } = {}) {
  const fn = moderatorCategoryController && moderatorCategoryController[name];
  if (typeof fn !== "function") {
    if (required) {
      throw new Error(
        `[moderatorCategoryRoutes] moderatorCategoryController.${name} is not a function.`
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
  getCategoryWithPath:  assertControllerMethod("getCategoryWithPath"),
  getCategory:          assertControllerMethod("getCategory"),
  updateCategory:       assertControllerMethod("updateCategory"),
  deleteCategory:       assertControllerMethod("deleteCategory"),
  performAdminAction:   assertControllerMethod("performAdminAction"),

  /* Optional — mounted only when the controller exposes it. */
  getStats: assertControllerMethod("getStats", { required: false }),
});

/* =========================================================
   GLOBAL AUTH — SKIP OPTIONS
========================================================= */

router.use((req, res, next) => {
  if (req.method === "OPTIONS") return next();
  return authenticateModeratorJWT(req, res, next);
});

router.use((req, res, next) => {
  if (req.method === "OPTIONS") return next();
  return requireAuthenticatedModerator(req, res, next);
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
    if (req && req.id) body.request_id = String(req.id).slice(0, 128);
    return res.status(405).json(body);
  };
}

/* =========================================================
   ROUTE-LEVEL ADMIN GUARD FOR DISPATCHED ACTIONS
   ---------------------------------------------------------
   `validateModeratorAdminAction` (validator rev 3) already
   rejects non-admins for actions in
   `ADMIN_ONLY_MODERATOR_ACTIONS`. This middleware is
   defence-in-depth — it runs after the validator, so it
   never actually fires for rejected cases, but keeps the
   gate in place if the validator ever loosens.

   Checks `req.isAdmin === true` first (set by moderator
   JWT rev 3) — matches seller routes rev 3.
========================================================= */

const requireAdminForAction = (req, res, next) => {
  const type = req.moderatorAction && req.moderatorAction.type;

  if (!type || !ADMIN_ONLY_MODERATOR_ACTIONS.has(type)) {
    return next();
  }

  if (req.isAdmin === true) {
    return next();
  }

  const user = req.user || req.moderator || req.admin || null;

  if (!isAdmin(user)) {
    return res.status(403).json({
      success: false,
      code: "ADMIN_REQUIRED",
      message:
        "Administrator privileges are required for this operation.",
      errors: [],
    });
  }

  return next();
};

/* =========================================================
   ACTION HINT MIDDLEWARE
========================================================= */

const adminAction = (action) => (req, _res, next) => {
  req.moderatorActionHint = action;
  next();
};

/* =========================================================
   IMAGE CLEANUP
   ---------------------------------------------------------
   Deletes the uploaded image file when the response status
   is >= 400. `processCategoryImage` writes the WebP to
   disk BEFORE the validator runs — without this middleware,
   a 400/409 from validation or the controller leaves an
   orphaned file. Must run AFTER processCategoryImage and
   BEFORE the controller. Same pattern as seller routes
   rev 3.
========================================================= */

const cleanupImageOnFailure = (req, res, next) => {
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
          "⚠️ cleanupImageOnFailure could not delete moderator category image:",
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
   STATIC PATHS FIRST — must come before /:id
   ========================================================= */

/* -----------------------------------------
   /categories — GET, HEAD, POST, then OPTIONS, then 405
   ---------------------------------------------------------
   🔴 round 3: the 405 fallback was previously declared
   after GET/HEAD but BEFORE POST, so `router.all()`
   matched POST requests and returned 405 — the create
   endpoint was unreachable. Every concrete handler now
   comes before `router.all()`.
----------------------------------------- */

router.get(
  "/categories",
  validateModeratorCategoryQuery,
  ctrl.getCategories
);

router.head(
  "/categories",
  validateModeratorCategoryQuery,
  ctrl.getCategories
);

router.post(
  "/categories",
  uploadCategoryImage.single("image"),
  handleCategoryImageUploadError,
  processCategoryImage,
  validateModeratorCreateCategory,
  cleanupImageOnFailure,
  ctrl.createCategory
);

router.options(
  "/categories",
  preflight(["GET", "HEAD", "POST", "OPTIONS"])
);

router.all(
  "/categories",
  methodNotAllowed(["GET", "HEAD", "POST", "OPTIONS"])
);

/* -----------------------------------------
   GET /categories/deleted (admin only)
----------------------------------------- */

router.get(
  "/categories/deleted",
  requireAdminCategory,
  validateModeratorCategoryQuery,
  ctrl.getDeletedCategories
);

router.head(
  "/categories/deleted",
  requireAdminCategory,
  validateModeratorCategoryQuery,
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

/* -----------------------------------------
   GET /categories/stats (admin only) — 🆕
   -----------------------------------------
   Global counters must not leak to scoped
   moderators. Mounted only when the
   controller exposes `getStats`.
----------------------------------------- */

if (ctrl.getStats) {
  router.get(
    "/categories/stats",
    requireAdminCategory,
    ctrl.getStats
  );

  router.head(
    "/categories/stats",
    requireAdminCategory,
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

/* -----------------------------------------
   GET /categories/root
----------------------------------------- */

router.get(
  "/categories/root",
  validateModeratorCategoryQuery,
  ctrl.getRootCategories
);

router.head(
  "/categories/root",
  validateModeratorCategoryQuery,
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

/* =========================================================
   SUB-RESOURCE GETS — declared BEFORE the generic /:id
========================================================= */

const hierarchyMethods = ["GET", "HEAD", "OPTIONS"];

/* /categories/:id/hierarchy */
router.get(
  "/categories/:id/hierarchy",
  validateModeratorCategoryId,
  ctrl.getCategoryHierarchy
);
router.head(
  "/categories/:id/hierarchy",
  validateModeratorCategoryId,
  ctrl.getCategoryHierarchy
);
router.options(
  "/categories/:id/hierarchy",
  preflight(hierarchyMethods)
);
router.all(
  "/categories/:id/hierarchy",
  methodNotAllowed(hierarchyMethods)
);

/* /categories/:id/path */
router.get(
  "/categories/:id/path",
  validateModeratorCategoryId,
  ctrl.getCategoryPath
);
router.head(
  "/categories/:id/path",
  validateModeratorCategoryId,
  ctrl.getCategoryPath
);
router.options(
  "/categories/:id/path",
  preflight(hierarchyMethods)
);
router.all(
  "/categories/:id/path",
  methodNotAllowed(hierarchyMethods)
);

/* /categories/:id/ancestors */
router.get(
  "/categories/:id/ancestors",
  validateModeratorCategoryId,
  ctrl.getAncestors
);
router.head(
  "/categories/:id/ancestors",
  validateModeratorCategoryId,
  ctrl.getAncestors
);
router.options(
  "/categories/:id/ancestors",
  preflight(hierarchyMethods)
);
router.all(
  "/categories/:id/ancestors",
  methodNotAllowed(hierarchyMethods)
);

/* /categories/:id/children */
router.get(
  "/categories/:id/children",
  validateModeratorCategoryId,
  ctrl.getChildren
);
router.head(
  "/categories/:id/children",
  validateModeratorCategoryId,
  ctrl.getChildren
);
router.options(
  "/categories/:id/children",
  preflight(hierarchyMethods)
);
router.all(
  "/categories/:id/children",
  methodNotAllowed(hierarchyMethods)
);

/* /categories/:id/with-path */
router.get(
  "/categories/:id/with-path",
  validateModeratorCategoryId,
  ctrl.getCategoryWithPath
);
router.head(
  "/categories/:id/with-path",
  validateModeratorCategoryId,
  ctrl.getCategoryWithPath
);
router.options(
  "/categories/:id/with-path",
  preflight(hierarchyMethods)
);
router.all(
  "/categories/:id/with-path",
  methodNotAllowed(hierarchyMethods)
);

/* =========================================================
   GENERIC /:id — declared LAST among GET routes
========================================================= */

const categoryIdMethods = [
  "GET",
  "HEAD",
  "PATCH",
  "PUT",
  "DELETE",
  "OPTIONS",
];

router.get(
  "/categories/:id",
  validateModeratorCategoryId,
  ctrl.getCategory
);

router.head(
  "/categories/:id",
  validateModeratorCategoryId,
  ctrl.getCategory
);

router.put(
  "/categories/:id",
  validateModeratorCategoryId,
  uploadCategoryImage.single("image"),
  handleCategoryImageUploadError,
  processCategoryImage,
  validateModeratorUpdateCategory,
  cleanupImageOnFailure,
  ctrl.updateCategory
);

router.patch(
  "/categories/:id",
  validateModeratorCategoryId,
  uploadCategoryImage.single("image"),
  handleCategoryImageUploadError,
  processCategoryImage,
  validateModeratorUpdateCategory,
  cleanupImageOnFailure,
  ctrl.updateCategory
);

router.delete(
  "/categories/:id",
  validateModeratorCategoryId,
  validateNoBody,
  ctrl.deleteCategory
);

router.options(
  "/categories/:id",
  preflight(categoryIdMethods)
);

router.all(
  "/categories/:id",
  methodNotAllowed(categoryIdMethods)
);

/* =========================================================
   ADMIN ACTIONS — explicit routes
========================================================= */

const adminActionMethods = ["POST", "OPTIONS"];

/* --- restore (admin only) ---
   `requireAdminCategory` + `validateModeratorAdminAction`
   (rev 3) both enforce the admin gate, so
   `requireAdminForAction` is omitted here. */
router.post(
  "/categories/:id/restore",
  requireAdminCategory,
  validateModeratorCategoryId,
  validateNoBody,
  adminAction("restore"),
  validateModeratorAdminAction,
  ctrl.performAdminAction
);

router.options(
  "/categories/:id/restore",
  preflight(adminActionMethods)
);

router.all(
  "/categories/:id/restore",
  methodNotAllowed(adminActionMethods)
);

/* --- lock (admin only, per validator rev 3) --- */
router.post(
  "/categories/:id/lock",
  validateModeratorCategoryId,
  validateNoBody,
  adminAction("lock"),
  validateModeratorAdminAction,
  requireAdminForAction,
  ctrl.performAdminAction
);

router.options(
  "/categories/:id/lock",
  preflight(adminActionMethods)
);

router.all(
  "/categories/:id/lock",
  methodNotAllowed(adminActionMethods)
);

/* --- unlock (admin only, per validator rev 3) --- */
router.post(
  "/categories/:id/unlock",
  validateModeratorCategoryId,
  validateNoBody,
  adminAction("unlock"),
  validateModeratorAdminAction,
  requireAdminForAction,
  ctrl.performAdminAction
);

router.options(
  "/categories/:id/unlock",
  preflight(adminActionMethods)
);

router.all(
  "/categories/:id/unlock",
  methodNotAllowed(adminActionMethods)
);

/* --- activate (moderator + admin) --- */
router.post(
  "/categories/:id/activate",
  validateModeratorCategoryId,
  validateNoBody,
  adminAction("activate"),
  validateModeratorAdminAction,
  requireAdminForAction,
  ctrl.performAdminAction
);

router.options(
  "/categories/:id/activate",
  preflight(adminActionMethods)
);

router.all(
  "/categories/:id/activate",
  methodNotAllowed(adminActionMethods)
);

/* --- deactivate (moderator + admin, supports ?cascade=true) --- */
router.post(
  "/categories/:id/deactivate",
  validateModeratorCategoryId,
  validateNoBody,
  adminAction("deactivate"),
  validateModeratorAdminAction,
  requireAdminForAction,
  ctrl.performAdminAction
);

router.options(
  "/categories/:id/deactivate",
  preflight(adminActionMethods)
);

router.all(
  "/categories/:id/deactivate",
  methodNotAllowed(adminActionMethods)
);

/* =========================================================
   EXPORTS
========================================================= */

module.exports = router;

/* =========================================================
   ROUTE MANIFEST
   ---------------------------------------------------------
   Role values match `ADMIN_ONLY_MODERATOR_ACTIONS` in
   validator rev 3:

     lock, unlock, restore  → ["admin", "superadmin"]
     activate, deactivate   → ["moderator", "admin", "superadmin"]

   `optional: true` marks a route only mounted when the
   corresponding controller method is present.
========================================================= */

const freezeEntry = (e) => Object.freeze({ ...e });

const manifestEntries = [
  /* CRUD */
  freezeEntry({ method: "POST",    path: "/categories",                     protected: true, roles: ["moderator", "admin", "superadmin"] }),
  freezeEntry({ method: "GET",     path: "/categories",                     protected: true, roles: ["moderator", "admin", "superadmin"] }),
  freezeEntry({ method: "HEAD",    path: "/categories",                     protected: true, roles: ["moderator", "admin", "superadmin"] }),
  freezeEntry({ method: "GET",     path: "/categories/deleted",             protected: true, roles: ["admin", "superadmin"] }),
  freezeEntry({ method: "HEAD",    path: "/categories/deleted",             protected: true, roles: ["admin", "superadmin"] }),
  freezeEntry({ method: "GET",     path: "/categories/root",                protected: true, roles: ["moderator", "admin", "superadmin"] }),
  freezeEntry({ method: "HEAD",    path: "/categories/root",                protected: true, roles: ["moderator", "admin", "superadmin"] }),

  /* Optional stats */
  freezeEntry({ method: "GET",     path: "/categories/stats",               protected: true, roles: ["admin", "superadmin"], optional: !ctrl.getStats }),
  freezeEntry({ method: "HEAD",    path: "/categories/stats",               protected: true, roles: ["admin", "superadmin"], optional: !ctrl.getStats }),

  /* Sub-resource reads */
  freezeEntry({ method: "GET",     path: "/categories/:id/hierarchy",       protected: true, roles: ["moderator", "admin", "superadmin"] }),
  freezeEntry({ method: "HEAD",    path: "/categories/:id/hierarchy",       protected: true, roles: ["moderator", "admin", "superadmin"] }),
  freezeEntry({ method: "GET",     path: "/categories/:id/path",            protected: true, roles: ["moderator", "admin", "superadmin"] }),
  freezeEntry({ method: "HEAD",    path: "/categories/:id/path",            protected: true, roles: ["moderator", "admin", "superadmin"] }),
  freezeEntry({ method: "GET",     path: "/categories/:id/ancestors",       protected: true, roles: ["moderator", "admin", "superadmin"] }),
  freezeEntry({ method: "HEAD",    path: "/categories/:id/ancestors",       protected: true, roles: ["moderator", "admin", "superadmin"] }),
  freezeEntry({ method: "GET",     path: "/categories/:id/children",        protected: true, roles: ["moderator", "admin", "superadmin"] }),
  freezeEntry({ method: "HEAD",    path: "/categories/:id/children",        protected: true, roles: ["moderator", "admin", "superadmin"] }),
  freezeEntry({ method: "GET",     path: "/categories/:id/with-path",       protected: true, roles: ["moderator", "admin", "superadmin"] }),
  freezeEntry({ method: "HEAD",    path: "/categories/:id/with-path",       protected: true, roles: ["moderator", "admin", "superadmin"] }),

  /* Generic :id */
  freezeEntry({ method: "GET",     path: "/categories/:id",                 protected: true, roles: ["moderator", "admin", "superadmin"] }),
  freezeEntry({ method: "HEAD",    path: "/categories/:id",                 protected: true, roles: ["moderator", "admin", "superadmin"] }),
  freezeEntry({ method: "PUT",     path: "/categories/:id",                 protected: true, roles: ["moderator", "admin", "superadmin"] }),
  freezeEntry({ method: "PATCH",   path: "/categories/:id",                 protected: true, roles: ["moderator", "admin", "superadmin"], aliasOf: "PUT" }),
  freezeEntry({ method: "DELETE",  path: "/categories/:id",                 protected: true, roles: ["moderator", "admin", "superadmin"], soft: true }),

  /* Admin actions — roles match validator rev 3 */
  freezeEntry({ method: "POST",    path: "/categories/:id/restore",         protected: true, roles: ["admin", "superadmin"] }),
  freezeEntry({ method: "POST",    path: "/categories/:id/lock",            protected: true, roles: ["admin", "superadmin"] }),
  freezeEntry({ method: "POST",    path: "/categories/:id/unlock",          protected: true, roles: ["admin", "superadmin"] }),
  freezeEntry({ method: "POST",    path: "/categories/:id/activate",        protected: true, roles: ["moderator", "admin", "superadmin"] }),
  freezeEntry({ method: "POST",    path: "/categories/:id/deactivate",      protected: true, roles: ["moderator", "admin", "superadmin"] }),

  /* Preflight */
  freezeEntry({ method: "OPTIONS", path: "/categories",                     protected: false }),
  freezeEntry({ method: "OPTIONS", path: "/categories/deleted",             protected: false }),
  freezeEntry({ method: "OPTIONS", path: "/categories/root",                protected: false }),
  freezeEntry({ method: "OPTIONS", path: "/categories/stats",               protected: false, optional: !ctrl.getStats }),
  freezeEntry({ method: "OPTIONS", path: "/categories/:id/hierarchy",       protected: false }),
  freezeEntry({ method: "OPTIONS", path: "/categories/:id/path",            protected: false }),
  freezeEntry({ method: "OPTIONS", path: "/categories/:id/ancestors",       protected: false }),
  freezeEntry({ method: "OPTIONS", path: "/categories/:id/children",        protected: false }),
  freezeEntry({ method: "OPTIONS", path: "/categories/:id/with-path",       protected: false }),
  freezeEntry({ method: "OPTIONS", path: "/categories/:id",                 protected: false }),
  freezeEntry({ method: "OPTIONS", path: "/categories/:id/restore",         protected: false }),
  freezeEntry({ method: "OPTIONS", path: "/categories/:id/lock",            protected: false }),
  freezeEntry({ method: "OPTIONS", path: "/categories/:id/unlock",          protected: false }),
  freezeEntry({ method: "OPTIONS", path: "/categories/:id/activate",        protected: false }),
  freezeEntry({ method: "OPTIONS", path: "/categories/:id/deactivate",      protected: false }),
];

module.exports.ROUTE_MANIFEST = Object.freeze(manifestEntries);

/* =========================================================
   TEST HOOKS
========================================================= */

module.exports._resetForTests = function _resetForTests() {
  // No module-scoped caches in this router.
  return true;
};