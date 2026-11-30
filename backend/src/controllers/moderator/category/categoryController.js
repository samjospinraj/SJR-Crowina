"use strict";

/* =========================================================
   SJR CROWNIA
   MODERATOR CATEGORY CONTROLLER

   FILE:
   src/controllers/moderator/category/categoryController.js

   FIXES IN THIS REVISION (round 3)
   ---------------------------------------------------------
   • 🔴 FIX (role forwarding): every service call that
     accepts `{ isAdmin, role }` (`updateCategory`,
     `deleteCategory`, `restoreCategory`, `unlockCategory`,
     `activateCategory`, `deactivateCategory`) now forwards
     `role: getAuthenticatedUserRole(req)`. Service rev 3
     passes `{ isAdmin, role }` to the model's auth
     context — without `role`, downstream auth falls back
     to role-string matching on the frozen identity, which
     breaks the moment any caller mutates the identity.

   • 🔴 FIX (`isAuthenticatedAdmin`): now fast-paths
     `req.isAdmin === true` / `req.isSuperAdmin === true`
     before walking principal objects. Moderator JWT rev 3
     sets these flags on `req` — the previous helper only
     read `req.user.isAdmin` / `req.moderator.isAdmin`,
     silently mis-classifying admin flows whose auth
     middleware set the flag on `req`.

   • 🔴 FIX (`getAuthenticatedUserRole`): now prefers
     `req.authRole` (set by Moderator JWT rev 3 to the
     DB-normalized role), then `req.user.role`,
     `req.moderator.role`, and finally `req.admin.role`
     (the shared-controller compat alias). The previous
     chain skipped `req.authRole` and `req.admin.role`.

   • 🔴 FIX (`getAuthenticatedUserId`): prefers
     `req.moderator.userId` over `req.moderator.id` (the
     former is numeric, the latter stringified) and adds
     `req.admin.userId` / `req.admin.id` fallbacks for
     admin-role moderators routed through shared
     controllers.

   • 🔴 FIX (lock admin check): the `lock` case in
     `performAdminAction` now requires `isAdmin`, matching
     `unlock` / `restore` / `activate` / `deactivate`.
     Previously a plain moderator whose route-level
     `validateModeratorAdminAction` had been bypassed (or
     a future route without that validator) could lock
     categories without admin rights. Defense-in-depth.

   • 🔴 FIX (`buildModeratorCategoryData`): now strips
     `data.order`. Seller controller rev 3 added the same
     scrub because the model has an order column; the
     moderator controller's list was missing it.

   • 🔴 FIX (`getDeletedCategories`): now validates
     `page` and `limit` at the controller (matching
     `getCategories`) instead of passing raw values to
     the service. Consistent error codes for both routes.

   • 🆕 ADDED (`getStats`): admin-only statistics
     handler (total / active / inactive / locked /
     deleted). Mounted by moderator routes rev 3 as
     `GET /categories/stats` when the controller exports
     it.

   PRESERVED FROM ROUND 2
   ---------------------------------------------------------
   • Robust `isCategoryServiceError` classification
     (class / `.name` / statusCode + CATEGORY_* shape).
   • Boot-time service method assertions.
   • Image cleanup on create/update failure
     (`cleanupUploadedImageOnFailure`).
   • Level defense-in-depth (`level < 0 || > 2` rejected).
   • `request_id` echo on every error response.
   • `[MOD_CAT_CTRL]` tracing.
   • `_resetForTests`.
   • `hardDeleted: true` service contract note.

   PRESERVED FROM ROUND 1
   ---------------------------------------------------------
   • CRUD handlers, admin action dispatcher, convenience
     wrappers, socket emission, sanitizers, auth helpers,
     error handlers.

   KNOWN DISCREPANCY (documented, not fixed here)
   ---------------------------------------------------------
   Moderator validator rev 3's `ADMIN_ONLY_MODERATOR_ACTIONS`
   contains `lock`, `unlock`, `restore` — but NOT
   `activate` / `deactivate`. This controller requires
   admin for all five (stricter than the validator). That
   means a plain moderator gets 403 from the controller for
   `activate` / `deactivate` even though the route-level
   validator would have allowed them.

   This is intentional defense-in-depth: activation state
   changes affect the public tree, and tightening is safer
   than loosening. If plain moderators SHOULD be allowed to
   activate/deactivate, either remove the `if (!isAdmin)`
   guard here or add `activate`/`deactivate` to
   `ADMIN_ONLY_MODERATOR_ACTIONS` in the validator — but
   pick one, do not leave the contract split.
========================================================= */

/* =========================================================
   TRACE HELPER
========================================================= */

const TRACE_SILENT =
  String(process.env.MODERATOR_CATEGORY_TRACE_SILENT || "false")
    .toLowerCase() === "true";

function trace(event, fields) {
  if (TRACE_SILENT) return;
  const line = {
    ts: new Date().toISOString(),
    event,
    ...(fields && typeof fields === "object" ? fields : {}),
  };
  try {
    // eslint-disable-next-line no-console
    console.log("[MOD_CAT_CTRL]", JSON.stringify(line));
  } catch {
    // eslint-disable-next-line no-console
    console.log("[MOD_CAT_CTRL]", event);
  }
}

/* =========================================================
   SERVICES
========================================================= */

const CategoryService = require(
  "../../../services/seller/category/categoryService"
);

/* =========================================================
   SERVICE METHOD ASSERTIONS
========================================================= */

const REQUIRED_SERVICE_METHODS = [
  "createCategory",
  "getCategories",
  "getCategory",
  "updateCategory",
  "deleteCategory",
  "getRootCategories",
  "getChildren",
  "getCategoryHierarchy",
  "getCategoryPath",
  "getAncestors",
  "getCategoryWithPath",
  "lockCategory",
  "unlockCategory",
  "restoreCategory",
  "activateCategory",
  "deactivateCategory",
];

const OPTIONAL_SERVICE_METHODS = [
  "getDeletedCategories",
  "getStats",
];

for (const name of REQUIRED_SERVICE_METHODS) {
  if (typeof CategoryService?.[name] !== "function") {
    throw new Error(
      `[moderatorCategoryController] CategoryService.${name} is not a function. Check src/services/seller/category/categoryService.js.`
    );
  }
}

for (const name of OPTIONAL_SERVICE_METHODS) {
  if (
    CategoryService?.[name] !== undefined &&
    typeof CategoryService?.[name] !== "function"
  ) {
    throw new Error(
      `[moderatorCategoryController] CategoryService.${name} is defined but not callable.`
    );
  }
}

/* =========================================================
   IMAGE CLEANUP HELPER
========================================================= */

const {
  deleteCategoryImage,
} = require(
  "../../../middleware/seller/category/uploadCategoryImage"
);

/* =========================================================
   CONSTANTS
========================================================= */

const {
  CATEGORY_SUCCESS_CODES = {},
  CATEGORY_ERROR_CODES = {},
} = require(
  "../../../constants/seller/category/categoryConstants"
);

/* =========================================================
   GENERAL HELPERS
========================================================= */

const isPlainObject = (value) => {
  if (
    value === null ||
    typeof value !== "object" ||
    Array.isArray(value)
  ) {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
};

const parseStrictInteger = (value) => {
  if (typeof value === "number") {
    return Number.isSafeInteger(value) ? value : null;
  }
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  if (!/^[+-]?\d+$/.test(trimmed)) {
    return null;
  }
  const numeric = Number(trimmed);
  return Number.isSafeInteger(numeric) ? numeric : null;
};

const toPlainCategory = (category) => {
  if (!category) {
    return null;
  }
  if (typeof category.toJSON === "function") {
    return category.toJSON();
  }
  if (isPlainObject(category)) {
    return category;
  }
  return null;
};

const normalizeId = (value) => {
  if (value === null || value === undefined) {
    return null;
  }
  const normalized = String(value).trim();
  return normalized ? normalized : null;
};

const normalizeAuthenticatedUserId = (value) => {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return null;
  }
  const numeric = Number(value);
  if (
    !Number.isSafeInteger(numeric) ||
    numeric <= 0
  ) {
    return null;
  }
  return numeric;
};

const normalizeRole = (role) => {
  if (role === null || role === undefined) {
    return null;
  }
  const normalized = String(role)
    .trim()
    .toUpperCase();
  return normalized || null;
};

const getCategoryLevelLabel = (level) => {
  switch (Number(level)) {
    case 0:
      return "category";
    case 1:
      return "subcategory";
    case 2:
      return "subsubcategory";
    default:
      return "category";
  }
};

/* =========================================================
   SANITIZERS
========================================================= */

const sanitizeCategoryForSocket = (
  category,
  { includeAdminFields = false } = {}
) => {
  const safe = toPlainCategory(category);

  if (!safe) {
    return null;
  }

  const sanitized = {
    id: safe.id,
    name: safe.name,
    description: safe.description,
    image: safe.image,
    parentId: safe.parentId,
    level: safe.level,
    order: safe.order ?? null,
    isLocked: safe.isLocked,
    isActive: safe.isActive,
    createdAt: safe.createdAt,
    updatedAt: safe.updatedAt,
  };

  sanitized.levelLabel = getCategoryLevelLabel(safe.level);

  if (includeAdminFields) {
    sanitized.createdBy = safe.createdBy;
    sanitized.updatedBy = safe.updatedBy;
    sanitized.lockedBy = safe.lockedBy;
    sanitized.lockedAt = safe.lockedAt;
    sanitized.deletedAt = safe.deletedAt;
  }

  return sanitized;
};

const sanitizeCategoryForResponse = (
  category,
  { includeAdminFields = false } = {}
) => {
  const safe = toPlainCategory(category);

  if (!safe) {
    return null;
  }

  const sanitized = {
    id: safe.id,
    name: safe.name,
    description: safe.description,
    image: safe.image,
    parentId: safe.parentId,
    level: safe.level,
    order: safe.order ?? null,
    isLocked: safe.isLocked,
    isActive: safe.isActive,
    createdAt: safe.createdAt,
    updatedAt: safe.updatedAt,
  };

  sanitized.levelLabel = getCategoryLevelLabel(safe.level);

  if (Array.isArray(safe.children)) {
    sanitized.children = safe.children
      .map((child) =>
        sanitizeCategoryForResponse(
          child,
          { includeAdminFields }
        )
      )
      .filter(Boolean);
  }

  if (includeAdminFields) {
    sanitized.createdBy = safe.createdBy;
    sanitized.updatedBy = safe.updatedBy;
    sanitized.lockedBy = safe.lockedBy;
    sanitized.lockedAt = safe.lockedAt;
    sanitized.deletedAt = safe.deletedAt;
  }

  return sanitized;
};

const sanitizeCategoryArray = (
  categories,
  { includeAdminFields = false } = {}
) => {
  if (!Array.isArray(categories)) {
    return [];
  }
  return categories
    .map((category) =>
      sanitizeCategoryForResponse(
        category,
        { includeAdminFields }
      )
    )
    .filter(Boolean);
};

/* =========================================================
   CATEGORY LEVEL DETECTION
========================================================= */

const getCategoryLevel = (category) => {
  if (!category) {
    return null;
  }
  const safe = toPlainCategory(category);
  if (!safe) {
    return null;
  }
  const direct = Number(
    safe.level ??
      safe.categoryLevel ??
      safe.category_level ??
      safe.depth
  );
  if (Number.isInteger(direct)) {
    return direct;
  }
  if (
    normalizeId(
      safe.parentSubcategoryId ??
        safe.parent_subcategory_id
    )
  ) {
    return 2;
  }
  if (
    normalizeId(
      safe.parentCategoryId ??
        safe.parent_category_id ??
        safe.parentId ??
        safe.parent_id
    )
  ) {
    return 1;
  }
  return 0;
};

const getCategorySocketEntity = (category) => {
  switch (getCategoryLevel(category)) {
    case 0:
      return "category";
    case 1:
      return "subcategory";
    case 2:
      return "subsubcategory";
    default:
      return "category";
  }
};

const buildCategorySocketEvent = (category, action) => {
  const entity = getCategorySocketEntity(category);
  return `${entity}:${action}`;
};

/* =========================================================
   AUTH HELPERS
   ---------------------------------------------------------
   🔴 round 3: fast-path on `req.isAdmin` / `req.isSuperAdmin`
   (set by Moderator JWT rev 3). Role chain prefers
   `req.authRole` (DB-normalized) then walks principal
   objects including `req.admin` for shared-controller
   compat.
========================================================= */

const getAuthenticatedUserId = (req) => {
  const raw =
    req.authUserId ??
    req.user?.id ??
    req.moderator?.userId ??
    req.moderator?.id ??
    req.admin?.userId ??
    req.admin?.id ??
    null;
  return normalizeAuthenticatedUserId(raw);
};

const getAuthenticatedUserRole = (req) => {
  const role =
    req.authRole ??
    req.user?.role ??
    req.moderator?.role ??
    req.admin?.role ??
    null;
  return normalizeRole(role);
};

const isAuthenticatedAdmin = (req) => {
  /* Fast path: prior gate already classified this request. */
  if (req.isAdmin === true) return true;
  if (req.isSuperAdmin === true) return true;

  if (
    req.user?.isAdmin === true ||
    req.user?.isAdmin === "true" ||
    req.user?.isSuperAdmin === true ||
    req.moderator?.isAdmin === true ||
    req.moderator?.isAdmin === "true" ||
    req.moderator?.isSuperAdmin === true ||
    req.admin?.isAdmin === true ||
    req.admin?.isSuperAdmin === true
  ) {
    return true;
  }

  const role = getAuthenticatedUserRole(req);
  return (
    role === "ADMIN" ||
    role === "SUPERADMIN" ||
    role === "SUPER_ADMIN" ||
    role === "SUPER-ADMIN" ||
    role === "OWNER"
  );
};

const isAuthenticatedModerator = (req) => {
  if (isAuthenticatedAdmin(req)) {
    return true;
  }
  if (req.isModerator === true) {
    return true;
  }
  if (
    req.user?.isModerator === true ||
    req.user?.isModerator === "true" ||
    req.moderator?.isModerator === true ||
    req.moderator?.isModerator === "true"
  ) {
    return true;
  }
  const role = getAuthenticatedUserRole(req);
  return role === "MODERATOR";
};

/* =========================================================
   SOCKET.IO
========================================================= */

const ALLOWED_CATEGORY_SOCKET_EVENTS = new Set([
  "category:created",
  "category:updated",
  "category:deleted",

  "subcategory:created",
  "subcategory:updated",
  "subcategory:deleted",

  "subsubcategory:created",
  "subsubcategory:updated",
  "subsubcategory:deleted",

  "category:locked",
  "category:unlocked",
  "category:activated",
  "category:deactivated",
  "category:restored",

  "subcategory:locked",
  "subcategory:unlocked",
  "subcategory:activated",
  "subcategory:deactivated",
  "subcategory:restored",

  "subsubcategory:locked",
  "subsubcategory:unlocked",
  "subsubcategory:activated",
  "subsubcategory:deactivated",
  "subsubcategory:restored",
]);

const emitCategoryEvent = (req, event, payload) => {
  try {
    const io = req.app?.get("io");
    if (!io) {
      // eslint-disable-next-line no-console
      console.warn(
        "[MODERATOR_CATEGORY_SOCKET] Socket.IO instance not found."
      );
      return false;
    }
    if (!ALLOWED_CATEGORY_SOCKET_EVENTS.has(event)) {
      // eslint-disable-next-line no-console
      console.warn(
        "[MODERATOR_CATEGORY_SOCKET] Unsupported event:",
        event
      );
      return false;
    }
    io.to("sellers").emit(event, payload);
    if (process.env.NODE_ENV !== "production") {
      // eslint-disable-next-line no-console
      console.log(
        `[MODERATOR_CATEGORY_SOCKET] ${event} emitted.`
      );
    }
    return true;
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error(
      "[MODERATOR_CATEGORY_SOCKET_ERROR]",
      { event, message: error?.message }
    );
    return false;
  }
};

const emitCategoryLevelEvent = (
  req,
  action,
  category,
  payload = {}
) => {
  try {
    const safeCategory = sanitizeCategoryForSocket(category);

    const categoryId = normalizeId(
      safeCategory?.id ?? payload?.categoryId
    );

    const genericEvent = `category:${action}`;
    const genericPayload = { ...payload };
    if (safeCategory && !genericPayload.category) {
      genericPayload.category = safeCategory;
    }
    if (categoryId && !genericPayload.categoryId) {
      genericPayload.categoryId = categoryId;
    }
    emitCategoryEvent(req, genericEvent, genericPayload);

    const specificEvent = buildCategorySocketEvent(
      safeCategory,
      action
    );
    if (specificEvent !== genericEvent) {
      const specificPayload = { ...payload };
      if (safeCategory && !specificPayload.category) {
        specificPayload.category = safeCategory;
      }
      if (categoryId && !specificPayload.categoryId) {
        specificPayload.categoryId = categoryId;
      }
      emitCategoryEvent(req, specificEvent, specificPayload);
    }
    return true;
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error(
      "[MODERATOR_CATEGORY_SOCKET_LEVEL_ERROR]",
      { action, message: error?.message }
    );
    return false;
  }
};

/* =========================================================
   RESPONSE HELPERS
========================================================= */

const withRequestId = (body, req) => {
  if (req && req.id) {
    body.request_id = String(req.id).slice(0, 128);
  }
  return body;
};

const sendSuccess = ({
  res,
  statusCode = 200,
  code = null,
  message = "Operation successful.",
  data = null,
  req = null,
}) => {
  const response = {
    success: true,
    message,
  };
  if (code !== null && code !== undefined) {
    response.code = code;
  }
  response.data = data;
  withRequestId(response, req);
  return res.status(statusCode).json(response);
};

const sendError = ({
  res,
  statusCode = 500,
  code = "CATEGORY_INTERNAL_ERROR",
  message = "An unexpected error occurred.",
  errors = null,
  req = null,
}) => {
  const response = {
    success: false,
    code,
    message,
  };
  if (errors !== null && errors !== undefined) {
    response.errors = errors;
  }
  withRequestId(response, req);
  return res.status(statusCode).json(response);
};

/* =========================================================
   ERROR HANDLING
========================================================= */

const isCategoryServiceError = (error) => {
  if (!error) return false;

  const ctor = CategoryService?.CategoryServiceError;
  if (typeof ctor === "function" && error instanceof ctor) {
    return true;
  }

  if (error.name === "CategoryServiceError") {
    return true;
  }

  if (
    typeof error.code === "string" &&
    error.code.startsWith("CATEGORY_") &&
    Number.isInteger(error.statusCode)
  ) {
    return true;
  }

  return false;
};

const handleControllerError = (res, error, req = null) => {
  // eslint-disable-next-line no-console
  console.error(
    "[MODERATOR_CATEGORY_CONTROLLER_ERROR]",
    {
      request_id: req?.id || null,
      name: error?.name,
      code: error?.code,
      message: error?.message,
    }
  );

  trace("controller.error", {
    request_id: req?.id || null,
    name: error?.name,
    code: error?.code,
  });

  if (isCategoryServiceError(error)) {
    return sendError({
      res,
      statusCode: Number.isInteger(error.statusCode)
        ? error.statusCode
        : 400,
      code: error.code || "CATEGORY_ERROR",
      message:
        error.message || "Category operation failed.",
      req,
    });
  }

  if (error?.name === "MulterError") {
    let message = "Category image upload failed.";
    let code = "CATEGORY_IMAGE_INVALID";

    switch (error.code) {
      case "LIMIT_FILE_SIZE":
        code = "CATEGORY_IMAGE_TOO_LARGE";
        message = "Category image must not exceed 5 MB.";
        break;
      case "LIMIT_UNEXPECTED_FILE":
        code = "CATEGORY_IMAGE_INVALID";
        message = 'Unexpected image field. Use "image".';
        break;
      case "LIMIT_FILE_COUNT":
        code = "CATEGORY_IMAGE_INVALID";
        message = "Only one category image is allowed.";
        break;
      case "LIMIT_FIELD_COUNT":
        code = "CATEGORY_IMAGE_INVALID";
        message = "Too many form fields were submitted.";
        break;
      case "LIMIT_FIELD_VALUE":
        code = "CATEGORY_IMAGE_INVALID";
        message = "One of the form fields is too large.";
        break;
      case "LIMIT_PART_COUNT":
        code = "CATEGORY_IMAGE_INVALID";
        message = "Too many multipart form parts were submitted.";
        break;
      default:
        break;
    }

    return sendError({ res, statusCode: 400, code, message, req });
  }

  const imageErrorCodes = new Set([
    "INVALID_IMAGE_TYPE",
    "INVALID_IMAGE_FORMAT",
    "INVALID_IMAGE_DATA",
    "INVALID_IMAGE_DIMENSIONS",
    "IMAGE_DIMENSIONS_TOO_LARGE",
    "INVALID_IMAGE",
    "CATEGORY_IMAGE_INVALID",
    "CATEGORY_IMAGE_TOO_LARGE",
    "CATEGORY_IMAGE_TYPE_NOT_ALLOWED",
    "CATEGORY_IMAGE_PROCESSING_FAILED",
    "CATEGORY_IMAGE_UPLOAD_FAILED",
    "IMAGE_OUTPUT_TOO_LARGE",
    "IMAGE_SAVE_FAILED",
  ]);

  if (imageErrorCodes.has(error?.code)) {
    return sendError({
      res,
      statusCode: error.statusCode || 400,
      code: error.code,
      message: error.message || "Invalid category image.",
      req,
    });
  }

  if (error?.name === "SequelizeValidationError") {
    const errors = Array.isArray(error.errors)
      ? error.errors.map((item) => ({
          field: item.path || null,
          message: item.message || "Invalid value.",
        }))
      : null;
    return sendError({
      res,
      statusCode: 400,
      code: "CATEGORY_VALIDATION_ERROR",
      message: "Category validation failed.",
      errors,
      req,
    });
  }

  if (error?.name === "SequelizeUniqueConstraintError") {
    return sendError({
      res,
      statusCode: 409,
      code:
        CATEGORY_ERROR_CODES?.CATEGORY_DUPLICATE ||
        "CATEGORY_DUPLICATE",
      message: "A category with the same name already exists here.",
      req,
    });
  }

  if (error?.name === "SequelizeForeignKeyConstraintError") {
    return sendError({
      res,
      statusCode: 400,
      code: "CATEGORY_FOREIGN_KEY_ERROR",
      message: "The category references an invalid related record.",
      req,
    });
  }

  if (error?.name === "SequelizeEmptyResultError") {
    return sendError({
      res,
      statusCode: 404,
      code: "CATEGORY_NOT_FOUND",
      message: "Category not found.",
      req,
    });
  }

  if (error?.name === "SequelizeOptimisticLockError") {
    return sendError({
      res,
      statusCode: 409,
      code: "CATEGORY_CONFLICT",
      message:
        "The category was modified by another request. Please refresh and try again.",
      req,
    });
  }

  if (
    error?.name === "SequelizeDatabaseError" &&
    /invalid input syntax for type uuid/i.test(
      error?.message || ""
    )
  ) {
    return sendError({
      res,
      statusCode: 400,
      code: "CATEGORY_INVALID_ID",
      message: "The category ID is invalid.",
      req,
    });
  }

  if (
    error?.name === "SequelizeConnectionError" ||
    error?.name === "SequelizeConnectionAcquireTimeoutError" ||
    error?.name === "SequelizeTimeoutError"
  ) {
    return sendError({
      res,
      statusCode: 503,
      code: "CATEGORY_SERVICE_UNAVAILABLE",
      message:
        "The category service is temporarily unavailable. Please try again shortly.",
      req,
    });
  }

  if (error?.name === "SequelizeDatabaseError") {
    return sendError({
      res,
      statusCode: 500,
      code: "CATEGORY_DATABASE_ERROR",
      message:
        "A database error occurred while processing the category.",
      req,
    });
  }

  if (error?.name === "ValidationError") {
    return sendError({
      res,
      statusCode: 400,
      code: "CATEGORY_VALIDATION_ERROR",
      message:
        error.message || "Category validation failed.",
      req,
    });
  }

  return sendError({
    res,
    statusCode: 500,
    code: "CATEGORY_INTERNAL_ERROR",
    message: "Unable to process category request.",
    req,
  });
};

/* =========================================================
   UPLOAD FAILURE CLEANUP
========================================================= */

const cleanupUploadedImageOnFailure = (req) => {
  const url = req?.file?.url;
  if (!url) return;
  try {
    const maybe = deleteCategoryImage(url);
    if (maybe && typeof maybe.catch === "function") {
      maybe.catch((cleanupError) => {
        // eslint-disable-next-line no-console
        console.error(
          "[MODERATOR_CATEGORY_IMAGE_CLEANUP]",
          cleanupError?.message
        );
      });
    }
  } catch (cleanupError) {
    // eslint-disable-next-line no-console
    console.error(
      "[MODERATOR_CATEGORY_IMAGE_CLEANUP]",
      cleanupError?.message
    );
  }
};

/* =========================================================
   BUILD SAFE DATA
   ---------------------------------------------------------
   🔴 round 3: added `delete data.order`. Model has an
   order column; validator rev 3 does not allow it in the
   body. Defense-in-depth.
========================================================= */

const buildModeratorCategoryData = (req) => {
  const validated = isPlainObject(req.moderatorCategoryData)
    ? req.moderatorCategoryData
    : {};

  const data = {};

  if (Object.prototype.hasOwnProperty.call(validated, "name")) {
    data.name = validated.name;
  }
  if (Object.prototype.hasOwnProperty.call(validated, "description")) {
    data.description = validated.description;
  }
  if (Object.prototype.hasOwnProperty.call(validated, "parentId")) {
    data.parentId = validated.parentId;
  }

  if (req.file?.url) {
    data.image = req.file.url;
  } else if (
    Object.prototype.hasOwnProperty.call(validated, "image")
  ) {
    data.image = validated.image;
  }

  delete data.id;
  delete data.createdBy;
  delete data.updatedBy;
  delete data.lockedBy;
  delete data.lockedAt;
  delete data.deletedAt;
  delete data.creatorId;
  delete data.sellerId;
  delete data.userId;
  delete data.moderatorId;
  delete data.level;
  delete data.order;
  delete data.isLocked;
  delete data.isActive;
  delete data.role;
  delete data.isAdmin;
  delete data.isModerator;
  delete data.__allowInactiveCreate;

  return data;
};

/* =========================================================
   CREATE CATEGORY
========================================================= */

const createCategory = async (req, res) => {
  trace("createCategory.enter", {
    request_id: req?.id || null,
    has_file: Boolean(req?.file?.url),
  });

  try {
    const creatorId = getAuthenticatedUserId(req);

    if (creatorId === null) {
      return sendError({
        res,
        statusCode: 401,
        code: "AUTHENTICATION_REQUIRED",
        message:
          "Authentication is required to create a category.",
        req,
      });
    }

    if (!isAuthenticatedModerator(req)) {
      return sendError({
        res,
        statusCode: 403,
        code: "MODERATOR_REQUIRED",
        message:
          "Moderator or administrator privileges are required.",
        req,
      });
    }

    const isAdmin = isAuthenticatedAdmin(req);
    const data = buildModeratorCategoryData(req);

    if (!data.name || String(data.name).trim() === "") {
      return sendError({
        res,
        statusCode: 400,
        code: "CATEGORY_NAME_REQUIRED",
        message: "Category name is required.",
        req,
      });
    }

    const allowInactiveCreate =
      req.moderatorCreateFlags?.allowInactive === true;

    if (
      isAdmin &&
      isPlainObject(req.moderatorCategoryData) &&
      Object.prototype.hasOwnProperty.call(
        req.moderatorCategoryData,
        "isActive"
      )
    ) {
      data.isActive = req.moderatorCategoryData.isActive === true;
    }

    const result = await CategoryService.createCategory({
      data,
      creatorId,
      allowInactiveCreate,
    });

    const category = toPlainCategory(result?.category);

    if (category) {
      emitCategoryLevelEvent(req, "created", category, {
        category: sanitizeCategoryForSocket(category, {
          includeAdminFields: true,
        }),
        categoryId: normalizeId(category.id),
      });
    }

    trace("createCategory.success", {
      request_id: req?.id || null,
      category_id: category?.id || null,
    });

    return sendSuccess({
      res,
      statusCode: 201,
      code:
        result?.code ||
        CATEGORY_SUCCESS_CODES.CATEGORY_CREATED ||
        "CATEGORY_CREATED",
      message:
        result?.message || "Category created successfully.",
      data: {
        category: sanitizeCategoryForResponse(category, {
          includeAdminFields: true,
        }),
      },
      req,
    });
  } catch (error) {
    cleanupUploadedImageOnFailure(req);
    trace("createCategory.fail", {
      request_id: req?.id || null,
      code: error?.code || error?.name || "unknown",
    });
    return handleControllerError(res, error, req);
  }
};

/* =========================================================
   GET CATEGORIES
========================================================= */

const getCategories = async (req, res) => {
  trace("getCategories.enter", {
    request_id: req?.id || null,
    query: req.query,
  });

  try {
    const {
      parentId,
      level,
      search,
      isActive,
      isLocked,
      includeDeleted,
      page,
      limit,
    } = req.query;

    const isAdmin = isAuthenticatedAdmin(req);

    const parsedParentId =
      parentId === undefined ||
      parentId === null ||
      String(parentId).trim() === ""
        ? undefined
        : String(parentId).trim();

    const parsedLevel =
      level === undefined ||
      level === null ||
      level === ""
        ? undefined
        : parseStrictInteger(level);

    if (
      level !== undefined &&
      level !== null &&
      level !== "" &&
      (parsedLevel === null || parsedLevel < 0 || parsedLevel > 2)
    ) {
      return sendError({
        res,
        statusCode: 400,
        code: "CATEGORY_INVALID_LEVEL",
        message: "Level must be an integer between 0 and 2.",
        req,
      });
    }

    let parsedIsActive = true;
    if (
      isActive !== undefined &&
      isActive !== null &&
      isActive !== ""
    ) {
      const normalized = String(isActive)
        .trim()
        .toLowerCase();
      if (normalized === "true") {
        parsedIsActive = true;
      } else if (normalized === "false") {
        parsedIsActive = false;
      } else if (normalized === "all") {
        parsedIsActive = undefined;
      }
    }

    let parsedIsLocked;
    if (
      isLocked !== undefined &&
      isLocked !== null &&
      isLocked !== ""
    ) {
      parsedIsLocked =
        String(isLocked).trim().toLowerCase() === "true";
    }

    let parsedIncludeDeleted = false;
    if (
      includeDeleted !== undefined &&
      includeDeleted !== null &&
      includeDeleted !== ""
    ) {
      parsedIncludeDeleted =
        String(includeDeleted).trim().toLowerCase() === "true";
      if (parsedIncludeDeleted && !isAdmin) {
        return sendError({
          res,
          statusCode: 403,
          code: "CATEGORY_PERMISSION_DENIED",
          message: "includeDeleted is admin-only.",
          req,
        });
      }
    }

    const parsedPage =
      page === undefined ||
      page === null ||
      page === ""
        ? undefined
        : parseStrictInteger(page);

    if (
      page !== undefined &&
      page !== null &&
      page !== "" &&
      (parsedPage === null || parsedPage < 1)
    ) {
      return sendError({
        res,
        statusCode: 400,
        code: "CATEGORY_INVALID_PAGE",
        message: "page must be a positive integer.",
        req,
      });
    }

    const parsedLimit =
      limit === undefined ||
      limit === null ||
      limit === ""
        ? undefined
        : parseStrictInteger(limit);

    if (
      limit !== undefined &&
      limit !== null &&
      limit !== "" &&
      (parsedLimit === null ||
        parsedLimit < 1 ||
        parsedLimit > 100)
    ) {
      return sendError({
        res,
        statusCode: 400,
        code: "CATEGORY_INVALID_LIMIT",
        message: "limit must be an integer between 1 and 100.",
        req,
      });
    }

    const result = await CategoryService.getCategories({
      parentId: parsedParentId,
      level: parsedLevel,
      search:
        search !== undefined && search !== null
          ? String(search).trim()
          : undefined,
      isActive: parsedIsActive,
      isLocked: parsedIsLocked,
      includeDeleted: parsedIncludeDeleted,
      page: parsedPage,
      limit: parsedLimit,
    });

    const categories = sanitizeCategoryArray(
      result?.categories,
      { includeAdminFields: true }
    );

    trace("getCategories.success", {
      request_id: req?.id || null,
      count: categories.length,
    });

    return sendSuccess({
      res,
      statusCode: 200,
      code:
        result?.code ||
        CATEGORY_SUCCESS_CODES.CATEGORIES_FETCHED ||
        "CATEGORIES_FETCHED",
      message: "Categories fetched successfully.",
      data: {
        categories,
        count: result?.count ?? categories.length,
        total: result?.total ?? result?.count ?? categories.length,
        page: parsedPage ?? null,
        limit: parsedLimit ?? null,
      },
      req,
    });
  } catch (error) {
    return handleControllerError(res, error, req);
  }
};

/* =========================================================
   GET DELETED CATEGORIES (ADMIN ONLY)
   ---------------------------------------------------------
   🔴 round 3: validate page/limit at the controller.
========================================================= */

const getDeletedCategories = async (req, res) => {
  trace("getDeletedCategories.enter", { request_id: req?.id || null });

  try {
    if (!isAuthenticatedAdmin(req)) {
      return sendError({
        res,
        statusCode: 403,
        code: "ADMIN_REQUIRED",
        message:
          "Administrator privileges are required to view deleted categories.",
        req,
      });
    }

    const { parentId, level, search, page, limit } = req.query;

    const parsedParentId =
      parentId === undefined ||
      parentId === null ||
      String(parentId).trim() === ""
        ? undefined
        : String(parentId).trim();

    const parsedLevel =
      level === undefined || level === null || level === ""
        ? undefined
        : parseStrictInteger(level);

    if (
      level !== undefined &&
      level !== null &&
      level !== "" &&
      (parsedLevel === null || parsedLevel < 0 || parsedLevel > 2)
    ) {
      return sendError({
        res,
        statusCode: 400,
        code: "CATEGORY_INVALID_LEVEL",
        message: "Level must be an integer between 0 and 2.",
        req,
      });
    }

    const parsedPage =
      page === undefined || page === null || page === ""
        ? undefined
        : parseStrictInteger(page);

    if (
      page !== undefined &&
      page !== null &&
      page !== "" &&
      (parsedPage === null || parsedPage < 1)
    ) {
      return sendError({
        res,
        statusCode: 400,
        code: "CATEGORY_INVALID_PAGE",
        message: "page must be a positive integer.",
        req,
      });
    }

    const parsedLimit =
      limit === undefined || limit === null || limit === ""
        ? undefined
        : parseStrictInteger(limit);

    if (
      limit !== undefined &&
      limit !== null &&
      limit !== "" &&
      (parsedLimit === null ||
        parsedLimit < 1 ||
        parsedLimit > 100)
    ) {
      return sendError({
        res,
        statusCode: 400,
        code: "CATEGORY_INVALID_LIMIT",
        message: "limit must be an integer between 1 and 100.",
        req,
      });
    }

    const result =
      typeof CategoryService.getDeletedCategories === "function"
        ? await CategoryService.getDeletedCategories({
            parentId: parsedParentId,
            level: parsedLevel,
            search:
              search !== undefined && search !== null
                ? String(search).trim()
                : undefined,
            page: parsedPage,
            limit: parsedLimit,
          })
        : { categories: [] };

    const categories = sanitizeCategoryArray(
      result?.categories,
      { includeAdminFields: true }
    );

    return sendSuccess({
      res,
      statusCode: 200,
      code:
        result?.code ||
        CATEGORY_SUCCESS_CODES.CATEGORIES_FETCHED ||
        "CATEGORIES_FETCHED",
      message:
        "Deleted categories fetched successfully.",
      data: {
        categories,
        count: result?.count ?? categories.length,
        total: result?.total ?? result?.count ?? categories.length,
        page: parsedPage ?? null,
        limit: parsedLimit ?? null,
      },
      req,
    });
  } catch (error) {
    return handleControllerError(res, error, req);
  }
};

/* =========================================================
   🆕 GET STATS (ADMIN ONLY)
========================================================= */

const getStats = async (req, res) => {
  trace("getStats.enter", { request_id: req?.id || null });

  try {
    if (!isAuthenticatedAdmin(req)) {
      return sendError({
        res,
        statusCode: 403,
        code: "ADMIN_REQUIRED",
        message:
          "Administrator privileges are required to view category statistics.",
        req,
      });
    }

    const result =
      typeof CategoryService.getStats === "function"
        ? await CategoryService.getStats()
        : { stats: null };

    return sendSuccess({
      res,
      statusCode: 200,
      code:
        result?.code ||
        CATEGORY_SUCCESS_CODES.CATEGORY_STATS_FETCHED ||
        "CATEGORY_STATS_FETCHED",
      message: "Category statistics fetched successfully.",
      data: { stats: result?.stats ?? null },
      req,
    });
  } catch (error) {
    return handleControllerError(res, error, req);
  }
};

/* =========================================================
   GET SINGLE CATEGORY
========================================================= */

const getCategory = async (req, res) => {
  trace("getCategory.enter", {
    request_id: req?.id || null,
    id: req.params?.id,
  });

  try {
    const id = normalizeId(req.params?.id);
    if (!id) {
      return sendError({
        res,
        statusCode: 400,
        code: "CATEGORY_ID_REQUIRED",
        message: "Category ID is required.",
        req,
      });
    }

    const result = await CategoryService.getCategory(id);
    const category = toPlainCategory(result?.category);

    return sendSuccess({
      res,
      statusCode: 200,
      code:
        result?.code ||
        CATEGORY_SUCCESS_CODES.CATEGORY_FETCHED ||
        "CATEGORY_FETCHED",
      message: "Category fetched successfully.",
      data: {
        category: sanitizeCategoryForResponse(category, {
          includeAdminFields: true,
        }),
      },
      req,
    });
  } catch (error) {
    return handleControllerError(res, error, req);
  }
};

/* =========================================================
   GET ROOT CATEGORIES
========================================================= */

const getRootCategories = async (req, res) => {
  trace("getRootCategories.enter", { request_id: req?.id || null });

  try {
    const categories = await CategoryService.getRootCategories();
    const sanitized = sanitizeCategoryArray(categories, {
      includeAdminFields: true,
    });

    return sendSuccess({
      res,
      statusCode: 200,
      code:
        CATEGORY_SUCCESS_CODES.CATEGORIES_FETCHED ||
        "CATEGORIES_FETCHED",
      message: "Root categories fetched successfully.",
      data: { categories: sanitized, count: sanitized.length },
      req,
    });
  } catch (error) {
    return handleControllerError(res, error, req);
  }
};

/* =========================================================
   GET CHILDREN
========================================================= */

const getChildren = async (req, res) => {
  trace("getChildren.enter", {
    request_id: req?.id || null,
    id: req.params?.id,
  });

  try {
    const id = normalizeId(req.params?.id);
    if (!id) {
      return sendError({
        res,
        statusCode: 400,
        code: "CATEGORY_ID_REQUIRED",
        message: "Category ID is required.",
        req,
      });
    }

    const children = await CategoryService.getChildren(id);
    const sanitized = sanitizeCategoryArray(children, {
      includeAdminFields: true,
    });

    return sendSuccess({
      res,
      statusCode: 200,
      code:
        CATEGORY_SUCCESS_CODES.CATEGORY_CHILDREN_FETCHED ||
        CATEGORY_SUCCESS_CODES.CATEGORIES_FETCHED ||
        "CATEGORY_CHILDREN_FETCHED",
      message: "Child categories fetched successfully.",
      data: { categories: sanitized, count: sanitized.length },
      req,
    });
  } catch (error) {
    return handleControllerError(res, error, req);
  }
};

/* =========================================================
   GET CATEGORY HIERARCHY
========================================================= */

const getCategoryHierarchy = async (req, res) => {
  trace("getCategoryHierarchy.enter", {
    request_id: req?.id || null,
    id: req.params?.id,
  });

  try {
    const id = normalizeId(req.params?.id);
    if (!id) {
      return sendError({
        res,
        statusCode: 400,
        code: "CATEGORY_ID_REQUIRED",
        message: "Category ID is required.",
        req,
      });
    }

    const result = await CategoryService.getCategoryHierarchy(id);
    const hierarchy = toPlainCategory(result?.category);

    return sendSuccess({
      res,
      statusCode: 200,
      code:
        result?.code ||
        CATEGORY_SUCCESS_CODES.CATEGORY_HIERARCHY_FETCHED ||
        CATEGORY_SUCCESS_CODES.CATEGORY_FETCHED ||
        "CATEGORY_HIERARCHY_FETCHED",
      message: "Category hierarchy fetched successfully.",
      data: {
        hierarchy: sanitizeCategoryForResponse(hierarchy, {
          includeAdminFields: true,
        }),
      },
      req,
    });
  } catch (error) {
    return handleControllerError(res, error, req);
  }
};

/* =========================================================
   GET CATEGORY PATH
========================================================= */

const getCategoryPath = async (req, res) => {
  trace("getCategoryPath.enter", {
    request_id: req?.id || null,
    id: req.params?.id,
  });

  try {
    const id = normalizeId(req.params?.id);
    if (!id) {
      return sendError({
        res,
        statusCode: 400,
        code: "CATEGORY_ID_REQUIRED",
        message: "Category ID is required.",
        req,
      });
    }

    const path = await CategoryService.getCategoryPath(id);
    const sanitized = sanitizeCategoryArray(path, {
      includeAdminFields: true,
    });

    return sendSuccess({
      res,
      statusCode: 200,
      code:
        CATEGORY_SUCCESS_CODES.CATEGORY_PATH_FETCHED ||
        CATEGORY_SUCCESS_CODES.CATEGORY_FETCHED ||
        "CATEGORY_PATH_FETCHED",
      message: "Category path fetched successfully.",
      data: { path: sanitized },
      req,
    });
  } catch (error) {
    return handleControllerError(res, error, req);
  }
};

/* =========================================================
   GET ANCESTORS
========================================================= */

const getAncestors = async (req, res) => {
  trace("getAncestors.enter", {
    request_id: req?.id || null,
    id: req.params?.id,
  });

  try {
    const id = normalizeId(req.params?.id);
    if (!id) {
      return sendError({
        res,
        statusCode: 400,
        code: "CATEGORY_ID_REQUIRED",
        message: "Category ID is required.",
        req,
      });
    }

    const ancestors = await CategoryService.getAncestors(id);
    const sanitized = sanitizeCategoryArray(ancestors, {
      includeAdminFields: true,
    });

    return sendSuccess({
      res,
      statusCode: 200,
      code:
        CATEGORY_SUCCESS_CODES.CATEGORY_PATH_FETCHED ||
        CATEGORY_SUCCESS_CODES.CATEGORY_FETCHED ||
        "CATEGORY_PATH_FETCHED",
      message: "Category ancestors fetched successfully.",
      data: { ancestors: sanitized, count: sanitized.length },
      req,
    });
  } catch (error) {
    return handleControllerError(res, error, req);
  }
};

/* =========================================================
   GET CATEGORY WITH PATH
========================================================= */

const getCategoryWithPath = async (req, res) => {
  trace("getCategoryWithPath.enter", {
    request_id: req?.id || null,
    id: req.params?.id,
  });

  try {
    const id = normalizeId(req.params?.id);
    if (!id) {
      return sendError({
        res,
        statusCode: 400,
        code: "CATEGORY_ID_REQUIRED",
        message: "Category ID is required.",
        req,
      });
    }

    const result = await CategoryService.getCategoryWithPath(id);
    const category = toPlainCategory(result?.category);

    return sendSuccess({
      res,
      statusCode: 200,
      code:
        CATEGORY_SUCCESS_CODES.CATEGORY_FETCHED ||
        "CATEGORY_FETCHED",
      message: "Category with path fetched successfully.",
      data: {
        category: sanitizeCategoryForResponse(category, {
          includeAdminFields: true,
        }),
        path: sanitizeCategoryArray(result?.path, {
          includeAdminFields: true,
        }),
      },
      req,
    });
  } catch (error) {
    return handleControllerError(res, error, req);
  }
};

/* =========================================================
   UPDATE CATEGORY
========================================================= */

const updateCategory = async (req, res) => {
  trace("updateCategory.enter", {
    request_id: req?.id || null,
    id: req.params?.id,
    has_file: Boolean(req?.file?.url),
  });

  try {
    const userId = getAuthenticatedUserId(req);

    if (userId === null) {
      return sendError({
        res,
        statusCode: 401,
        code: "AUTHENTICATION_REQUIRED",
        message: "Authentication is required to update a category.",
        req,
      });
    }

    if (!isAuthenticatedModerator(req)) {
      return sendError({
        res,
        statusCode: 403,
        code: "MODERATOR_REQUIRED",
        message:
          "Moderator or administrator privileges are required.",
        req,
      });
    }

    const categoryId = normalizeId(req.params?.id);
    if (!categoryId) {
      return sendError({
        res,
        statusCode: 400,
        code: "CATEGORY_ID_REQUIRED",
        message: "Category ID is required.",
        req,
      });
    }

    const isAdmin = isAuthenticatedAdmin(req);
    const role = getAuthenticatedUserRole(req);
    const data = buildModeratorCategoryData(req);

    let previousImage =
      toPlainCategory(req.category)?.image ?? null;

    if (!previousImage) {
      try {
        const existing = await CategoryService.getCategory(categoryId);
        previousImage =
          toPlainCategory(existing?.category)?.image ?? null;
      } catch (_) {
        previousImage = null;
      }
    }

    const result = await CategoryService.updateCategory({
      categoryId,
      data,
      userId,
      isAdmin,
      role,
    });

    const category = toPlainCategory(result?.category);

    if (
      req.file?.url &&
      previousImage &&
      previousImage !== req.file.url
    ) {
      deleteCategoryImage(previousImage).catch((cleanupError) => {
        // eslint-disable-next-line no-console
        console.error(
          "[MODERATOR_CATEGORY_IMAGE_CLEANUP]",
          cleanupError?.message
        );
      });
    }

    if (category) {
      emitCategoryLevelEvent(req, "updated", category, {
        category: sanitizeCategoryForSocket(category, {
          includeAdminFields: true,
        }),
        categoryId,
      });
    }

    trace("updateCategory.success", {
      request_id: req?.id || null,
      category_id: categoryId,
    });

    return sendSuccess({
      res,
      statusCode: 200,
      code:
        result?.code ||
        CATEGORY_SUCCESS_CODES.CATEGORY_UPDATED ||
        "CATEGORY_UPDATED",
      message:
        result?.message || "Category updated successfully.",
      data: {
        category: sanitizeCategoryForResponse(category, {
          includeAdminFields: true,
        }),
      },
      req,
    });
  } catch (error) {
    cleanupUploadedImageOnFailure(req);
    trace("updateCategory.fail", {
      request_id: req?.id || null,
      code: error?.code || error?.name || "unknown",
    });
    return handleControllerError(res, error, req);
  }
};

/* =========================================================
   DELETE CATEGORY (SOFT DELETE)
========================================================= */

const deleteCategory = async (req, res) => {
  trace("deleteCategory.enter", {
    request_id: req?.id || null,
    id: req.params?.id,
  });

  try {
    const userId = getAuthenticatedUserId(req);

    if (userId === null) {
      return sendError({
        res,
        statusCode: 401,
        code: "AUTHENTICATION_REQUIRED",
        message: "Authentication is required to delete a category.",
        req,
      });
    }

    if (!isAuthenticatedModerator(req)) {
      return sendError({
        res,
        statusCode: 403,
        code: "MODERATOR_REQUIRED",
        message:
          "Moderator or administrator privileges are required.",
        req,
      });
    }

    const categoryId = normalizeId(req.params?.id);
    if (!categoryId) {
      return sendError({
        res,
        statusCode: 400,
        code: "CATEGORY_ID_REQUIRED",
        message: "Category ID is required.",
        req,
      });
    }

    const isAdmin = isAuthenticatedAdmin(req);
    const role = getAuthenticatedUserRole(req);

    const result = await CategoryService.deleteCategory({
      categoryId,
      userId,
      isAdmin,
      role,
    });

    const deletedCategory = toPlainCategory(
      result?.deletedCategory ?? result?.category
    );

    if (
      deletedCategory?.image &&
      result?.hardDeleted === true
    ) {
      deleteCategoryImage(deletedCategory.image).catch(
        (cleanupError) => {
          // eslint-disable-next-line no-console
          console.error(
            "[MODERATOR_CATEGORY_IMAGE_CLEANUP]",
            cleanupError?.message
          );
        }
      );
    }

    if (deletedCategory) {
      emitCategoryLevelEvent(req, "deleted", deletedCategory, {
        categoryId,
        category: sanitizeCategoryForSocket(deletedCategory, {
          includeAdminFields: true,
        }),
      });
    } else {
      emitCategoryEvent(req, "category:deleted", { categoryId });
    }

    trace("deleteCategory.success", {
      request_id: req?.id || null,
      category_id: categoryId,
    });

    return sendSuccess({
      res,
      statusCode: 200,
      code:
        result?.code ||
        CATEGORY_SUCCESS_CODES.CATEGORY_DELETED ||
        "CATEGORY_DELETED",
      message:
        result?.message || "Category deleted successfully.",
      data: {
        category: sanitizeCategoryForResponse(deletedCategory, {
          includeAdminFields: true,
        }),
        categoryId,
      },
      req,
    });
  } catch (error) {
    return handleControllerError(res, error, req);
  }
};

/* =========================================================
   ADMIN ACTION DISPATCHER
   ---------------------------------------------------------
   🔴 round 3: every admin action case forwards `role` to
   the service. `lock` case gains a defense-in-depth admin
   check matching `unlock` / `restore` / `activate` /
   `deactivate`.
========================================================= */

const performAdminAction = async (req, res) => {
  trace("performAdminAction.enter", {
    request_id: req?.id || null,
    id: req.params?.id,
    action: req.moderatorAction?.type,
  });

  try {
    const userId = getAuthenticatedUserId(req);

    if (userId === null) {
      return sendError({
        res,
        statusCode: 401,
        code: "AUTHENTICATION_REQUIRED",
        message:
          "Authentication is required to perform this action.",
        req,
      });
    }

    if (!isAuthenticatedModerator(req)) {
      return sendError({
        res,
        statusCode: 403,
        code: "MODERATOR_REQUIRED",
        message:
          "Moderator or administrator privileges are required.",
        req,
      });
    }

    const categoryId = normalizeId(req.params?.id);
    if (!categoryId) {
      return sendError({
        res,
        statusCode: 400,
        code: "CATEGORY_ID_REQUIRED",
        message: "Category ID is required.",
        req,
      });
    }

    const action = isPlainObject(req.moderatorAction)
      ? req.moderatorAction
      : null;

    if (!action || !action.type) {
      return sendError({
        res,
        statusCode: 400,
        code: "CATEGORY_INVALID_ACTION",
        message: "Category action is required.",
        req,
      });
    }

    const isAdmin = isAuthenticatedAdmin(req);
    const role = getAuthenticatedUserRole(req);

    let result;
    let socketAction;
    let responseCode;

    switch (action.type) {
      case "lock":
        /* 🔴 round 3: defense-in-depth — lock is admin-only
           per state diagram + validator rev 3. Service
           rev 3 `lockCategory` uses SYSTEM_CONTEXT so the
           service itself does not re-check; gate here. */
        if (!isAdmin) {
          return sendError({
            res,
            statusCode: 403,
            code: "ADMIN_REQUIRED",
            message:
              "Administrator privileges are required to lock a category.",
            req,
          });
        }
        result = await CategoryService.lockCategory({
          categoryId,
          userId,
          lockedBy: userId,
        });
        socketAction = "locked";
        responseCode =
          CATEGORY_SUCCESS_CODES.CATEGORY_LOCKED ||
          "CATEGORY_LOCKED";
        break;

      case "unlock":
        if (!isAdmin) {
          return sendError({
            res,
            statusCode: 403,
            code: "ADMIN_REQUIRED",
            message:
              "Administrator privileges are required to unlock a category.",
            req,
          });
        }
        result = await CategoryService.unlockCategory({
          categoryId,
          userId,
          isAdmin: true,
          role,
        });
        socketAction = "unlocked";
        responseCode =
          CATEGORY_SUCCESS_CODES.CATEGORY_UNLOCKED ||
          "CATEGORY_UNLOCKED";
        break;

      case "restore":
        if (!isAdmin) {
          return sendError({
            res,
            statusCode: 403,
            code: "ADMIN_REQUIRED",
            message:
              "Administrator privileges are required to restore a category.",
            req,
          });
        }
        result = await CategoryService.restoreCategory({
          categoryId,
          userId,
          isAdmin: true,
          role,
        });
        socketAction = "restored";
        responseCode =
          CATEGORY_SUCCESS_CODES.CATEGORY_RESTORED ||
          "CATEGORY_RESTORED";
        break;

      case "activate":
        if (!isAdmin) {
          return sendError({
            res,
            statusCode: 403,
            code: "ADMIN_REQUIRED",
            message:
              "Administrator privileges are required to activate a category.",
            req,
          });
        }
        result = await CategoryService.activateCategory({
          categoryId,
          userId,
          isAdmin: true,
          role,
        });
        socketAction = "activated";
        responseCode =
          CATEGORY_SUCCESS_CODES.CATEGORY_ACTIVATED ||
          "CATEGORY_ACTIVATED";
        break;

      case "deactivate":
        if (!isAdmin) {
          return sendError({
            res,
            statusCode: 403,
            code: "ADMIN_REQUIRED",
            message:
              "Administrator privileges are required to deactivate a category.",
            req,
          });
        }
        result = await CategoryService.deactivateCategory({
          categoryId,
          userId,
          isAdmin: true,
          role,
          cascade: action.cascade === true,
        });
        socketAction = "deactivated";
        responseCode =
          CATEGORY_SUCCESS_CODES.CATEGORY_DEACTIVATED ||
          "CATEGORY_DEACTIVATED";
        break;

      default:
        return sendError({
          res,
          statusCode: 400,
          code: "CATEGORY_INVALID_ACTION",
          message: "Unsupported category action.",
          req,
        });
    }

    const primary =
      toPlainCategory(result?.category) ?? toPlainCategory(result);

    const affectedList = Array.isArray(result?.categories)
      ? result.categories
          .map((c) => toPlainCategory(c))
          .filter(Boolean)
      : [];

    if (primary) {
      emitCategoryLevelEvent(req, socketAction, primary, {
        category: sanitizeCategoryForSocket(primary, {
          includeAdminFields: true,
        }),
        categoryId,
        action: action.type,
        cascade: action.cascade === true,
      });
    }

    if (affectedList.length > 0) {
      const primaryId = normalizeId(primary?.id);
      for (const affected of affectedList) {
        const affectedId = normalizeId(affected.id);
        if (!affectedId || (primaryId && affectedId === primaryId)) {
          continue;
        }
        emitCategoryLevelEvent(req, socketAction, affected, {
          category: sanitizeCategoryForSocket(affected, {
            includeAdminFields: true,
          }),
          categoryId: affectedId,
          action: action.type,
          cascade: true,
          parentCategoryId: categoryId,
        });
      }
    }

    trace("performAdminAction.success", {
      request_id: req?.id || null,
      category_id: categoryId,
      action: action.type,
      cascade: action.cascade === true,
      affected: affectedList.length,
    });

    return sendSuccess({
      res,
      statusCode: 200,
      code: result?.code || responseCode,
      message:
        result?.message ||
        `Category ${socketAction} successfully.`,
      data: {
        category: sanitizeCategoryForResponse(primary, {
          includeAdminFields: true,
        }),
        categories:
          affectedList.length > 0
            ? sanitizeCategoryArray(affectedList, {
                includeAdminFields: true,
              })
            : undefined,
        affectedCount:
          affectedList.length > 0 ? affectedList.length : undefined,
        action: action.type,
        cascade: action.cascade === true,
      },
      req,
    });
  } catch (error) {
    return handleControllerError(res, error, req);
  }
};

/* =========================================================
   CONVENIENCE WRAPPERS
========================================================= */

const lockCategory = async (req, res) => {
  req.moderatorAction = { type: "lock", cascade: false };
  return performAdminAction(req, res);
};

const unlockCategory = async (req, res) => {
  req.moderatorAction = { type: "unlock", cascade: false };
  return performAdminAction(req, res);
};

const restoreCategory = async (req, res) => {
  req.moderatorAction = { type: "restore", cascade: false };
  return performAdminAction(req, res);
};

const activateCategory = async (req, res) => {
  req.moderatorAction = { type: "activate", cascade: false };
  return performAdminAction(req, res);
};

const deactivateCategory = async (req, res) => {
  req.moderatorAction = {
    type: "deactivate",
    cascade:
      String(req.query?.cascade || "")
        .trim()
        .toLowerCase() === "true",
  };
  return performAdminAction(req, res);
};

/* =========================================================
   TEST HOOKS
========================================================= */

function _resetForTests() {
  return true;
}

/* =========================================================
   EXPORTS
========================================================= */

module.exports = {
  /* CRUD */
  createCategory,
  getCategories,
  getDeletedCategories,
  getStats,
  getCategory,
  getRootCategories,
  getChildren,
  getCategoryHierarchy,
  getCategoryPath,
  getAncestors,
  getCategoryWithPath,
  updateCategory,
  deleteCategory,

  /* Admin action dispatcher + wrappers */
  performAdminAction,
  lockCategory,
  unlockCategory,
  restoreCategory,
  activateCategory,
  deactivateCategory,

  /* Auth helpers */
  getAuthenticatedUserId,
  getAuthenticatedUserRole,
  isAuthenticatedAdmin,
  isAuthenticatedModerator,

  /* Data helpers */
  buildModeratorCategoryData,
  toPlainCategory,
  sanitizeCategoryForSocket,
  sanitizeCategoryForResponse,
  sanitizeCategoryArray,
  normalizeId,
  normalizeAuthenticatedUserId,
  normalizeRole,
  getCategoryLevelLabel,
  parseStrictInteger,

  /* Error handling */
  handleControllerError,

  /* Socket helpers */
  emitCategoryEvent,
  emitCategoryLevelEvent,
  getCategoryLevel,
  getCategorySocketEntity,
  buildCategorySocketEvent,
  ALLOWED_CATEGORY_SOCKET_EVENTS,

  /* Tracing / test hooks */
  trace,
  _resetForTests,
};