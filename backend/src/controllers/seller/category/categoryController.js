"use strict";

/*
=========================================================
SJR CROWNIA
CATEGORY CONTROLLER
=========================================================

FILE:
src/controllers/seller/category/categoryController.js

FIXES IN THIS REVISION (round 3)
---------------------------------------------------------
• 🆕 ADDED: `reorderCategories`, `bulkRestore`, `hardDelete`,
  `lockCategory` controller handlers. Seller routes rev 3
  conditionally mounts these admin-only endpoints when the
  corresponding controller method exists — previously the
  controller exported none, so all four routes were dead.

• 🆕 ADDED: `getStats` handler (admin/moderator routers use
  it; exported here for reuse).

• 🔴 FIX (role forwarding): `updateCategory`,
  `deleteCategory`, `restoreCategory`, `unlockCategory`,
  `activateCategory`, `deactivateCategory` now forward
  `role: getAuthenticatedUserRole(req)` to service rev 3.
  Service rev 3 passes `{ isAdmin, role }` to the model's
  auth context — without `role`, downstream auth falls
  back to role-string matching on the frozen identity,
  which is fragile.

• 🔴 FIX (`isAuthenticatedAdmin`): now fast-paths
  `req.isAdmin === true` / `req.isSuperAdmin === true`
  before walking principal objects. Admin JWT rev 2 and
  Moderator JWT rev 3 set these flags on `req`.

• 🔴 FIX (`getAuthenticatedUserRole`): prefers
  `req.authRole` (set by auth middleware), then falls
  through `req.user.role` → `req.seller.role` →
  `req.moderator.role` → `req.admin.role`. Previously the
  admin role was not consulted, so `req.admin`-only
  principals were classified as non-admin.

• 🔴 FIX (`getAuthenticatedUserId`): adds
  `req.moderator.userId` / `.id` and `req.admin.userId` /
  `.id` fallbacks after the existing chain.

• 🔴 FIX (socket events): the controller now prefers the
  shared `ALLOWED_CATEGORY_SOCKET_EVENTS` from
  `categoryConstants`. Falls back to a local Set when the
  constants module does not export it — prevents drift
  when new events land.

• 🟢 DOC (`hardDeleted`): the `deleteCategory` image-
  cleanup check now documents that `result.hardDeleted`
  is only set by the hard-delete path (which the seller
  router does not mount). Soft-delete keeps the image so
  `POST /:id/restore` returns a valid `image` URL.

PRESERVED FROM ROUND 2
---------------------------------------------------------
• Image cleanup on update — fetches the current image
  when `req.category` was not pre-loaded by a route-level
  loader.
• Image cleanup on delete — only runs when the service
  reports `hardDeleted: true` (soft-delete keeps the
  file).
• Multer passthrough — preserves the middleware's
  `error.code` and `error.message` when already mapped to
  `CATEGORY_*`.
• Service error classification — recognizes the class,
  the `.name` string, and the `statusCode + CATEGORY_*`
  shape.
• `request_id` echoed on every response.
• `Cache-Control: no-store` on every response.
• `total` on `GET /categories`.
• `isAuthenticatedAdmin` considers `req.moderator` /
  `req.admin` principals.
• `order` stripped from `buildCategoryData`.

SOCKET EVENTS
---------------------------------------------------------
Generic:
- category:created / updated / deleted
- category:locked / unlocked / activated / deactivated /
  restored

Level-specific:
- subcategory:*
- subsubcategory:*

IMAGE FLOW
---------------------------------------------------------
multipart/form-data → Multer → Sharp → req.file.url →
Controller → CategoryService → MySQL → Socket.IO.
=========================================================
*/

/* =========================================================
   SERVICES
========================================================= */

const CategoryService = require(
  "../../../services/seller/category/categoryService"
);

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
  CATEGORY_SOCKET_EVENTS = {},
  ALLOWED_CATEGORY_SOCKET_EVENTS: CONSTANT_ALLOWED_SOCKET_EVENTS,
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

const toPlainCategory = (category) => {
  if (!category) return null;
  if (typeof category.toJSON === "function") return category.toJSON();
  if (isPlainObject(category)) return category;
  return null;
};

const getCategoryLevelLabel = (level) => {
  switch (Number(level)) {
    case 0: return "category";
    case 1: return "subcategory";
    case 2: return "subsubcategory";
    default: return "category";
  }
};

const sanitizeCategoryForSocket = (
  category,
  { includeAdminFields = false } = {}
) => {
  const safe = toPlainCategory(category);
  if (!safe) return null;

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
  { includeAdminFields = false, viewerId = null } = {}
) => {
  const safe = toPlainCategory(category);
  if (!safe) return null;

  const sanitized = {
    id: safe.id,
    name: safe.name,
    description: safe.description,
    image: safe.image,
    parentId: safe.parentId,
    level: safe.level,
    isLocked: safe.isLocked,
    isActive: safe.isActive,
    order: safe.order ?? null,
    createdAt: safe.createdAt,
    updatedAt: safe.updatedAt,
  };

  sanitized.isCreator =
    viewerId !== null &&
    viewerId !== undefined &&
    safe.createdBy !== null &&
    safe.createdBy !== undefined &&
    String(safe.createdBy) === String(viewerId);

  sanitized.levelLabel = getCategoryLevelLabel(safe.level);

  if (Array.isArray(safe.children)) {
    sanitized.children = safe.children
      .map((child) =>
        sanitizeCategoryForResponse(child, { includeAdminFields, viewerId })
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
  { includeAdminFields = false, viewerId = null } = {}
) => {
  if (!Array.isArray(categories)) return [];
  return categories
    .map((c) =>
      sanitizeCategoryForResponse(c, { includeAdminFields, viewerId })
    )
    .filter(Boolean);
};

const normalizeId = (value) => {
  if (value === null || value === undefined) return null;
  const normalized = String(value).trim();
  return normalized || null;
};

const normalizeAuthenticatedUserId = (value) => {
  if (value === null || value === undefined || value === "") return null;
  const numericValue = Number(value);
  if (!Number.isSafeInteger(numericValue) || numericValue <= 0) return null;
  return numericValue;
};

const normalizeRole = (role) => {
  if (role === null || role === undefined) return null;
  const normalized = String(role).trim().toUpperCase();
  return normalized || null;
};

const normalizeCategoryLevel = (value) => {
  if (value === null || value === undefined || value === "") return null;
  const numericLevel = Number(value);
  if (!Number.isInteger(numericLevel)) return null;
  return numericLevel;
};

/* =========================================================
   CATEGORY LEVEL DETECTION
========================================================= */

const getCategoryLevel = (category) => {
  if (!category) return null;
  const safeCategory = toPlainCategory(category);
  if (!safeCategory) return null;

  const directLevel = normalizeCategoryLevel(
    safeCategory.level ??
      safeCategory.categoryLevel ??
      safeCategory.category_level ??
      safeCategory.depth
  );
  if (directLevel !== null) return directLevel;

  const parentSubcategoryId = normalizeId(
    safeCategory.parentSubcategoryId ??
      safeCategory.parent_subcategory_id
  );
  if (parentSubcategoryId) return 2;

  const parentCategoryId = normalizeId(
    safeCategory.parentCategoryId ??
      safeCategory.parent_category_id ??
      safeCategory.parentId ??
      safeCategory.parent_id
  );
  if (parentCategoryId) return 1;

  return 0;
};

const getCategorySocketEntity = (category) => {
  switch (getCategoryLevel(category)) {
    case 0: return "category";
    case 1: return "subcategory";
    case 2: return "subsubcategory";
    default: return "category";
  }
};

const buildCategorySocketEvent = (category, action) => {
  const entity = getCategorySocketEntity(category);
  return `${entity}:${action}`;
};

/* =========================================================
   AUTHENTICATION HELPERS
========================================================= */

const getAuthenticatedUserId = (req) => {
  /* `req.authUserId` is set by authenticateSellerJWT,
     authenticateAdminJWT rev 2, and
     authenticateModeratorJWT rev 3. Falls back to the
     principal object for routers that bypass the auth
     middleware. */
  const rawUserId =
    req.authUserId ??
    req.user?.id ??
    req.seller?.id ??
    req.moderator?.userId ??
    req.moderator?.id ??
    req.admin?.userId ??
    req.admin?.id ??
    null;
  return normalizeAuthenticatedUserId(rawUserId);
};

const getAuthenticatedUserRole = (req) => {
  /* `req.authRole` is set by authenticateAdminJWT rev 2 and
     authenticateModeratorJWT rev 3 — it already reflects
     the DB role, so it wins over token-claim roles. */
  const role =
    req.authRole ??
    req.user?.role ??
    req.seller?.role ??
    req.moderator?.role ??
    req.admin?.role ??
    null;
  return normalizeRole(role);
};

const isAuthenticatedAdmin = (req) => {
  /* Fast path: prior auth gate already classified this
     request. */
  if (req.isAdmin === true) return true;
  if (req.isSuperAdmin === true) return true;

  const principals = [
    req.user || null,
    req.seller || null,
    req.moderator || null,
    req.admin || null,
  ];

  for (const p of principals) {
    if (!p) continue;
    if (p.isAdmin === true || p.isAdmin === "true") return true;
    if (p.isSuperAdmin === true) return true;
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

/* =========================================================
   SOCKET.IO
   ---------------------------------------------------------
   Prefer the shared `ALLOWED_CATEGORY_SOCKET_EVENTS` from
   `categoryConstants`. Fall back to a local Set when the
   constants module does not export it — matches the
   events the current controller has always emitted, so a
   partially-exported constants file cannot break socket
   delivery.
========================================================= */

const LOCAL_ALLOWED_CATEGORY_SOCKET_EVENTS = new Set([
  /* CRUD */
  "category:created",
  "category:updated",
  "category:deleted",

  "subcategory:created",
  "subcategory:updated",
  "subcategory:deleted",

  "subsubcategory:created",
  "subsubcategory:updated",
  "subsubcategory:deleted",

  /* Admin */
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

const ALLOWED_CATEGORY_SOCKET_EVENTS =
  CONSTANT_ALLOWED_SOCKET_EVENTS instanceof Set
    ? CONSTANT_ALLOWED_SOCKET_EVENTS
    : Object.keys(CATEGORY_SOCKET_EVENTS).length > 0
    ? new Set(Object.values(CATEGORY_SOCKET_EVENTS))
    : LOCAL_ALLOWED_CATEGORY_SOCKET_EVENTS;

const emitCategoryEvent = (req, event, payload) => {
  try {
    const io = req.app?.get("io");

    if (!io) {
      // eslint-disable-next-line no-console
      console.warn("[CATEGORY_SOCKET] Socket.IO instance not found.");
      return false;
    }

    if (!ALLOWED_CATEGORY_SOCKET_EVENTS.has(event)) {
      // eslint-disable-next-line no-console
      console.warn("[CATEGORY_SOCKET] Unsupported event:", event);
      return false;
    }

    io.to("sellers").emit(event, payload);

    if (process.env.NODE_ENV !== "production") {
      // eslint-disable-next-line no-console
      console.log(`[CATEGORY_SOCKET] ${event} emitted.`);
    }

    return true;
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error("[CATEGORY_SOCKET_ERROR]", {
      event,
      message: error?.message,
    });
    return false;
  }
};

const emitCategoryLevelEvent = (req, action, category, payload = {}) => {
  try {
    const safeCategory = sanitizeCategoryForSocket(category);
    const categoryId = normalizeId(
      safeCategory?.id ?? payload?.categoryId
    );

    /* Generic */
    const genericEvent = `category:${action}`;
    const genericPayload = { ...payload };
    if (safeCategory && !genericPayload.category) {
      genericPayload.category = safeCategory;
    }
    if (categoryId && !genericPayload.categoryId) {
      genericPayload.categoryId = categoryId;
    }
    emitCategoryEvent(req, genericEvent, genericPayload);

    /* Level-specific */
    const specificEvent = buildCategorySocketEvent(safeCategory, action);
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
    console.error("[CATEGORY_SOCKET_LEVEL_ERROR]", {
      action,
      message: error?.message,
    });
    return false;
  }
};

/* =========================================================
   RESPONSE HELPERS
========================================================= */

const setNoStore = (res) => {
  if (typeof res?.set !== "function") return;
  res.set(
    "Cache-Control",
    "no-store, no-cache, must-revalidate, private"
  );
  res.set("Pragma", "no-cache");
};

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
  const response = { success: true, message };
  if (code !== null && code !== undefined) {
    response.code = code;
  }
  response.data = data;
  withRequestId(response, req);
  setNoStore(res);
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
  const response = { success: false, code, message };
  if (errors !== null && errors !== undefined) {
    response.errors = errors;
  }
  withRequestId(response, req);
  setNoStore(res);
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
  console.error("[CATEGORY_CONTROLLER_ERROR]", {
    request_id: req?.id || null,
    name: error?.name,
    code: error?.code,
    message: error?.message,
  });

  if (isCategoryServiceError(error)) {
    return sendError({
      res,
      statusCode: Number.isInteger(error.statusCode) ? error.statusCode : 400,
      code: error.code || "CATEGORY_ERROR",
      message: error.message || "Category operation failed.",
      req,
    });
  }

  if (error?.name === "MulterError") {
    const alreadyMapped =
      typeof error.code === "string" &&
      error.code.startsWith("CATEGORY_");

    if (alreadyMapped) {
      return sendError({
        res,
        statusCode: error.status || error.statusCode || 400,
        code: error.code,
        message: error.message || "Category image upload failed.",
        req,
      });
    }

    let message = "Category image upload failed.";
    let code = "CATEGORY_IMAGE_INVALID";

    switch (error.code) {
      case "LIMIT_FILE_SIZE":
        code = "CATEGORY_IMAGE_TOO_LARGE";
        message = "Category image must not exceed 5 MB.";
        break;
      case "LIMIT_UNEXPECTED_FILE":
        message = 'Unexpected image field. Use "image".';
        break;
      case "LIMIT_FILE_COUNT":
        message = "Only one category image is allowed.";
        break;
      case "LIMIT_FIELD_COUNT":
        message = "Too many form fields were submitted.";
        break;
      case "LIMIT_FIELD_VALUE":
        message = "One of the form fields is too large.";
        break;
      case "LIMIT_PART_COUNT":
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
    "CATEGORY_IMAGE_DATA_INVALID",
    "CATEGORY_IMAGE_FORMAT_INVALID",
    "CATEGORY_IMAGE_DIMENSIONS_INVALID",
    "CATEGORY_IMAGE_DIMENSIONS_TOO_LARGE",
    "CATEGORY_IMAGE_OUTPUT_TOO_LARGE",
    "CATEGORY_IMAGE_SAVE_FAILED",
    "IMAGE_OUTPUT_TOO_LARGE",
    "IMAGE_SAVE_FAILED",
  ]);

  if (imageErrorCodes.has(error?.code)) {
    return sendError({
      res,
      statusCode: error.status || error.statusCode || 400,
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
        CATEGORY_ERROR_CODES?.CATEGORY_DUPLICATE || "CATEGORY_DUPLICATE",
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
    /invalid input syntax for type uuid/i.test(error?.message || "")
  ) {
    return sendError({
      res,
      statusCode: 400,
      code: "CATEGORY_INVALID_ID",
      message: "The category ID is invalid.",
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
      message: error.message || "Category validation failed.",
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
   BUILD SAFE CATEGORY DATA
========================================================= */

const buildCategoryData = (req, validatedData = {}) => {
  const data = {};

  if (!isPlainObject(validatedData)) return data;

  if (Object.prototype.hasOwnProperty.call(validatedData, "name")) {
    data.name = validatedData.name;
  }
  if (Object.prototype.hasOwnProperty.call(validatedData, "description")) {
    data.description = validatedData.description;
  }
  if (Object.prototype.hasOwnProperty.call(validatedData, "parentId")) {
    data.parentId = validatedData.parentId;
  }

  if (req.file?.url) {
    data.image = req.file.url;
  } else if (
    Object.prototype.hasOwnProperty.call(validatedData, "image")
  ) {
    data.image = validatedData.image;
  }

  /* Security scrub */
  delete data.id;
  delete data.createdBy;
  delete data.updatedBy;
  delete data.lockedBy;
  delete data.lockedAt;
  delete data.deletedAt;
  delete data.creatorId;
  delete data.sellerId;
  delete data.userId;
  delete data.level;
  delete data.order;
  delete data.isLocked;
  delete data.isActive;
  delete data.role;
  delete data.isAdmin;
  delete data.__allowInactiveCreate;

  return data;
};

/* =========================================================
   CREATE CATEGORY
========================================================= */

const createCategory = async (req, res) => {
  try {
    const creatorId = getAuthenticatedUserId(req);
    if (creatorId === null) {
      return sendError({
        res,
        statusCode: 401,
        code: "AUTHENTICATION_REQUIRED",
        message: "Authentication is required to create a category.",
        req,
      });
    }

    const isAdmin = isAuthenticatedAdmin(req);

    const validatedData = isPlainObject(req.categoryData)
      ? req.categoryData
      : {};

    const data = buildCategoryData(req, validatedData);

    if (!data.name || String(data.name).trim() === "") {
      return sendError({
        res,
        statusCode: 400,
        code: "CATEGORY_NAME_REQUIRED",
        message: "Category name is required.",
        req,
      });
    }

    let allowInactiveCreate = false;
    if (isAdmin) {
      const rawIsActive = req.body?.isActive;
      if (rawIsActive === false || rawIsActive === "false") {
        allowInactiveCreate = true;
      }
    }

    const result = await CategoryService.createCategory({
      data,
      creatorId,
      allowInactiveCreate,
    });

    const category = toPlainCategory(result?.category);

    if (category) {
      emitCategoryLevelEvent(req, "created", category, {
        category: sanitizeCategoryForSocket(category),
        categoryId: normalizeId(category.id),
      });
    }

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
          includeAdminFields: isAdmin,
          viewerId: getAuthenticatedUserId(req),
        }),
      },
      req,
    });
  } catch (error) {
    return handleControllerError(res, error, req);
  }
};

/* =========================================================
   GET CATEGORIES
========================================================= */

const getCategories = async (req, res) => {
  try {
    const {
      parentId, level, search, isActive, isLocked,
      includeDeleted, page, limit,
    } = req.query;

    const isAdmin = isAuthenticatedAdmin(req);

    const parsedParentId =
      parentId === undefined ||
      parentId === null ||
      String(parentId).trim() === ""
        ? undefined
        : String(parentId).trim();

    let parsedLevel;
    if (level !== undefined && level !== null && level !== "") {
      parsedLevel = Number(level);
      if (!Number.isInteger(parsedLevel) || parsedLevel < 0) {
        return sendError({
          res,
          statusCode: 400,
          code: "CATEGORY_INVALID_LEVEL",
          message:
            "Category level must be a valid non-negative integer.",
          req,
        });
      }
    }

    let parsedIsActive = true;
    if (isActive !== undefined && isActive !== null && isActive !== "") {
      const normalized = String(isActive).trim().toLowerCase();
      if (normalized === "true") {
        parsedIsActive = true;
      } else if (normalized === "false") {
        parsedIsActive = false;
      } else if (normalized === "all") {
        if (isAdmin) {
          parsedIsActive = undefined;
        } else {
          return sendError({
            res,
            statusCode: 403,
            code: "CATEGORY_INVALID_ACTIVE_STATUS",
            message: "isActive=all is admin-only.",
            req,
          });
        }
      } else {
        return sendError({
          res,
          statusCode: 400,
          code: "CATEGORY_INVALID_ACTIVE_STATUS",
          message: "isActive must be true or false.",
          req,
        });
      }
    }

    let parsedIsLocked;
    if (isLocked !== undefined && isLocked !== null && isLocked !== "") {
      const normalized = String(isLocked).trim().toLowerCase();
      if (normalized === "true") parsedIsLocked = true;
      else if (normalized === "false") parsedIsLocked = false;
      else {
        return sendError({
          res,
          statusCode: 400,
          code: "CATEGORY_INVALID_LOCKED_STATUS",
          message: "isLocked must be true or false.",
          req,
        });
      }
    }

    let parsedIncludeDeleted = false;
    if (
      includeDeleted !== undefined &&
      includeDeleted !== null &&
      includeDeleted !== ""
    ) {
      const normalized = String(includeDeleted).trim().toLowerCase();
      if (normalized === "true") {
        if (!isAdmin) {
          return sendError({
            res,
            statusCode: 403,
            code: "CATEGORY_PERMISSION_DENIED",
            message: "includeDeleted is admin-only.",
            req,
          });
        }
        parsedIncludeDeleted = true;
      } else if (normalized === "false") {
        parsedIncludeDeleted = false;
      } else {
        return sendError({
          res,
          statusCode: 400,
          code: "CATEGORY_INVALID_INCLUDE_DELETED",
          message: "includeDeleted must be true or false.",
          req,
        });
      }
    }

    let parsedPage;
    if (page !== undefined && page !== null && page !== "") {
      const numericPage = Number(page);
      if (!Number.isInteger(numericPage) || numericPage < 1) {
        return sendError({
          res,
          statusCode: 400,
          code: "CATEGORY_INVALID_QUERY",
          message: "page must be a positive integer.",
          req,
        });
      }
      parsedPage = numericPage;
    }

    let parsedLimit;
    if (limit !== undefined && limit !== null && limit !== "") {
      const numericLimit = Number(limit);
      if (
        !Number.isInteger(numericLimit) ||
        numericLimit < 1 ||
        numericLimit > 100
      ) {
        return sendError({
          res,
          statusCode: 400,
          code: "CATEGORY_INVALID_QUERY",
          message: "limit must be an integer between 1 and 100.",
          req,
        });
      }
      parsedLimit = numericLimit;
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

    const categories = sanitizeCategoryArray(result?.categories, {
      includeAdminFields: isAdmin,
      viewerId: getAuthenticatedUserId(req),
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
========================================================= */

const getDeletedCategories = async (req, res) => {
  try {
    const { parentId, level, search } = req.query;

    const parsedParentId =
      parentId === undefined ||
      parentId === null ||
      String(parentId).trim() === ""
        ? undefined
        : String(parentId).trim();

    let parsedLevel;
    if (level !== undefined && level !== null && level !== "") {
      parsedLevel = Number(level);
      if (!Number.isInteger(parsedLevel) || parsedLevel < 0) {
        return sendError({
          res,
          statusCode: 400,
          code: "CATEGORY_INVALID_LEVEL",
          message:
            "Category level must be a valid non-negative integer.",
          req,
        });
      }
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
          })
        : { categories: [] };

    const categories = sanitizeCategoryArray(result?.categories, {
      includeAdminFields: true,
      viewerId: getAuthenticatedUserId(req),
    });

    return sendSuccess({
      res,
      statusCode: 200,
      code:
        result?.code ||
        CATEGORY_SUCCESS_CODES.CATEGORIES_FETCHED ||
        "CATEGORIES_FETCHED",
      message: "Deleted categories fetched successfully.",
      data: {
        categories,
        count: result?.count ?? categories.length,
        total: result?.total ?? result?.count ?? categories.length,
      },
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

    const isAdmin = isAuthenticatedAdmin(req);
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
          includeAdminFields: isAdmin,
          viewerId: getAuthenticatedUserId(req),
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
  try {
    const isAdmin = isAuthenticatedAdmin(req);
    const categories = await CategoryService.getRootCategories();
    const sanitized = sanitizeCategoryArray(categories, {
      includeAdminFields: isAdmin,
      viewerId: getAuthenticatedUserId(req),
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

    const isAdmin = isAuthenticatedAdmin(req);
    const children = await CategoryService.getChildren(id);
    const sanitized = sanitizeCategoryArray(children, {
      includeAdminFields: isAdmin,
      viewerId: getAuthenticatedUserId(req),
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

    const isAdmin = isAuthenticatedAdmin(req);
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
          includeAdminFields: isAdmin,
          viewerId: getAuthenticatedUserId(req),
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

    const isAdmin = isAuthenticatedAdmin(req);
    const categoryPath = await CategoryService.getCategoryPath(id);
    const sanitized = sanitizeCategoryArray(categoryPath, {
      includeAdminFields: isAdmin,
      viewerId: getAuthenticatedUserId(req),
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
   GET CATEGORY ANCESTORS
========================================================= */

const getAncestors = async (req, res) => {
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

    const isAdmin = isAuthenticatedAdmin(req);
    const ancestors = await CategoryService.getAncestors(id);
    const sanitized = sanitizeCategoryArray(ancestors, {
      includeAdminFields: isAdmin,
      viewerId: getAuthenticatedUserId(req),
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

    const isAdmin = isAuthenticatedAdmin(req);
    const result = await CategoryService.getCategoryWithPath(id);
    const category = toPlainCategory(result?.category);

    return sendSuccess({
      res,
      statusCode: 200,
      code:
        CATEGORY_SUCCESS_CODES.CATEGORY_FETCHED || "CATEGORY_FETCHED",
      message: "Category with path fetched successfully.",
      data: {
        category: sanitizeCategoryForResponse(category, {
          includeAdminFields: isAdmin,
          viewerId: getAuthenticatedUserId(req),
        }),
        path: sanitizeCategoryArray(result?.path, {
          includeAdminFields: isAdmin,
          viewerId: getAuthenticatedUserId(req),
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

    const validatedData = isPlainObject(req.categoryData)
      ? req.categoryData
      : {};

    const data = buildCategoryData(req, validatedData);

    /* Fetch the current image when req.category was not
       pre-loaded by a route-level loader — otherwise the
       old .webp is never removed on replacement. */
    let previousImage = toPlainCategory(req.category)?.image ?? null;

    if (!previousImage) {
      try {
        const existing = await CategoryService.getCategory(categoryId);
        previousImage = toPlainCategory(existing?.category)?.image ?? null;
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

    /* Delete the old image only when a NEW file replaced it. */
    if (
      req.file?.url &&
      previousImage &&
      previousImage !== req.file.url
    ) {
      deleteCategoryImage(previousImage).catch((cleanupError) => {
        // eslint-disable-next-line no-console
        console.error(
          "[CATEGORY_IMAGE_CLEANUP]",
          cleanupError?.message
        );
      });
    }

    if (category) {
      emitCategoryLevelEvent(req, "updated", category, {
        category: sanitizeCategoryForSocket(category),
        categoryId,
      });
    }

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
          includeAdminFields: isAdmin,
          viewerId: getAuthenticatedUserId(req),
        }),
      },
      req,
    });
  } catch (error) {
    return handleControllerError(res, error, req);
  }
};

/* =========================================================
   DELETE CATEGORY (SOFT)
========================================================= */

const deleteCategory = async (req, res) => {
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

    /* `result.hardDeleted` is only set by the hard-delete
       path, which the seller router does not mount.
       Soft-delete keeps the image so POST /:id/restore
       returns a valid `image` URL. */
    if (
      deletedCategory?.image &&
      result?.hardDeleted === true
    ) {
      deleteCategoryImage(deletedCategory.image).catch(
        (cleanupError) => {
          // eslint-disable-next-line no-console
          console.error(
            "[CATEGORY_IMAGE_CLEANUP]",
            cleanupError?.message
          );
        }
      );
    }

    if (deletedCategory) {
      emitCategoryLevelEvent(req, "deleted", deletedCategory, {
        categoryId,
        category: sanitizeCategoryForSocket(deletedCategory),
      });
    } else {
      emitCategoryEvent(req, "category:deleted", { categoryId });
    }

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
          includeAdminFields: isAdmin,
          viewerId: getAuthenticatedUserId(req),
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
   RESTORE CATEGORY (ADMIN ONLY)
========================================================= */

const restoreCategory = async (req, res) => {
  try {
    const userId = getAuthenticatedUserId(req);
    if (userId === null) {
      return sendError({
        res,
        statusCode: 401,
        code: "AUTHENTICATION_REQUIRED",
        message: "Authentication is required to restore a category.",
        req,
      });
    }

    if (!isAuthenticatedAdmin(req)) {
      return sendError({
        res,
        statusCode: 403,
        code: "CATEGORY_PERMISSION_DENIED",
        message:
          "Administrator privileges are required to restore a category.",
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

    const role = getAuthenticatedUserRole(req);

    const result = await CategoryService.restoreCategory({
      categoryId,
      userId,
      isAdmin: true,
      role,
    });

    const category = toPlainCategory(result?.category);

    if (category) {
      emitCategoryLevelEvent(req, "restored", category, {
        categoryId,
        category: sanitizeCategoryForSocket(category, {
          includeAdminFields: true,
        }),
      });
    }

    return sendSuccess({
      res,
      statusCode: 200,
      code:
        result?.code ||
        CATEGORY_SUCCESS_CODES.CATEGORY_RESTORED ||
        CATEGORY_SUCCESS_CODES.CATEGORY_UPDATED ||
        "CATEGORY_RESTORED",
      message:
        result?.message || "Category restored successfully.",
      data: {
        category: sanitizeCategoryForResponse(category, {
          includeAdminFields: true,
          viewerId: getAuthenticatedUserId(req),
        }),
      },
      req,
    });
  } catch (error) {
    return handleControllerError(res, error, req);
  }
};

/* =========================================================
   LOCK CATEGORY (ADMIN ONLY)  🆕
   ---------------------------------------------------------
   Service rev 3 `lockCategory` returns the raw Sequelize
   instance (not wrapped in `{ category }`). Emits the
   matching level-specific `:locked` socket event.
========================================================= */

const lockCategory = async (req, res) => {
  try {
    const userId = getAuthenticatedUserId(req);
    if (userId === null) {
      return sendError({
        res,
        statusCode: 401,
        code: "AUTHENTICATION_REQUIRED",
        message: "Authentication is required to lock a category.",
        req,
      });
    }

    if (!isAuthenticatedAdmin(req)) {
      return sendError({
        res,
        statusCode: 403,
        code: "CATEGORY_PERMISSION_DENIED",
        message:
          "Administrator privileges are required to lock a category.",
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

    const role = getAuthenticatedUserRole(req);

    const result = await CategoryService.lockCategory({
      categoryId,
      userId,
      lockedBy: userId,
      isAdmin: true,
      role,
    });

    const category = toPlainCategory(result);

    if (category) {
      emitCategoryLevelEvent(req, "locked", category, {
        categoryId,
        category: sanitizeCategoryForSocket(category, {
          includeAdminFields: true,
        }),
      });
    }

    return sendSuccess({
      res,
      statusCode: 200,
      code:
        CATEGORY_SUCCESS_CODES.CATEGORY_LOCKED ||
        "CATEGORY_LOCKED",
      message: "Category locked successfully.",
      data: {
        category: sanitizeCategoryForResponse(category, {
          includeAdminFields: true,
          viewerId: getAuthenticatedUserId(req),
        }),
      },
      req,
    });
  } catch (error) {
    return handleControllerError(res, error, req);
  }
};

/* =========================================================
   UNLOCK CATEGORY (ADMIN ONLY)
========================================================= */

const unlockCategory = async (req, res) => {
  try {
    const userId = getAuthenticatedUserId(req);
    if (userId === null) {
      return sendError({
        res,
        statusCode: 401,
        code: "AUTHENTICATION_REQUIRED",
        message: "Authentication is required to unlock a category.",
        req,
      });
    }

    if (!isAuthenticatedAdmin(req)) {
      return sendError({
        res,
        statusCode: 403,
        code: "CATEGORY_PERMISSION_DENIED",
        message:
          "Administrator privileges are required to unlock a category.",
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

    const role = getAuthenticatedUserRole(req);

    const result = await CategoryService.unlockCategory({
      categoryId,
      userId,
      isAdmin: true,
      role,
    });

    const category = toPlainCategory(result?.category);

    if (category) {
      emitCategoryLevelEvent(req, "unlocked", category, {
        categoryId,
        category: sanitizeCategoryForSocket(category, {
          includeAdminFields: true,
        }),
      });
    }

    return sendSuccess({
      res,
      statusCode: 200,
      code:
        result?.code ||
        CATEGORY_SUCCESS_CODES.CATEGORY_UNLOCKED ||
        CATEGORY_SUCCESS_CODES.CATEGORY_UPDATED ||
        "CATEGORY_UNLOCKED",
      message:
        result?.message || "Category unlocked successfully.",
      data: {
        category: sanitizeCategoryForResponse(category, {
          includeAdminFields: true,
          viewerId: getAuthenticatedUserId(req),
        }),
      },
      req,
    });
  } catch (error) {
    return handleControllerError(res, error, req);
  }
};

/* =========================================================
   ACTIVATE CATEGORY (ADMIN ONLY)
========================================================= */

const activateCategory = async (req, res) => {
  try {
    const userId = getAuthenticatedUserId(req);
    if (userId === null) {
      return sendError({
        res,
        statusCode: 401,
        code: "AUTHENTICATION_REQUIRED",
        message: "Authentication is required to activate a category.",
        req,
      });
    }

    if (!isAuthenticatedAdmin(req)) {
      return sendError({
        res,
        statusCode: 403,
        code: "CATEGORY_PERMISSION_DENIED",
        message:
          "Administrator privileges are required to activate a category.",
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

    const role = getAuthenticatedUserRole(req);

    const result = await CategoryService.activateCategory({
      categoryId,
      userId,
      isAdmin: true,
      role,
    });

    const category = toPlainCategory(result?.category);

    if (category) {
      emitCategoryLevelEvent(req, "activated", category, {
        categoryId,
        category: sanitizeCategoryForSocket(category, {
          includeAdminFields: true,
        }),
      });
    }

    return sendSuccess({
      res,
      statusCode: 200,
      code:
        result?.code ||
        CATEGORY_SUCCESS_CODES.CATEGORY_ACTIVATED ||
        CATEGORY_SUCCESS_CODES.CATEGORY_UPDATED ||
        "CATEGORY_ACTIVATED",
      message:
        result?.message || "Category activated successfully.",
      data: {
        category: sanitizeCategoryForResponse(category, {
          includeAdminFields: true,
          viewerId: getAuthenticatedUserId(req),
        }),
      },
      req,
    });
  } catch (error) {
    return handleControllerError(res, error, req);
  }
};

/* =========================================================
   DEACTIVATE CATEGORY (ADMIN ONLY)
========================================================= */

const deactivateCategory = async (req, res) => {
  try {
    const userId = getAuthenticatedUserId(req);
    if (userId === null) {
      return sendError({
        res,
        statusCode: 401,
        code: "AUTHENTICATION_REQUIRED",
        message: "Authentication is required to deactivate a category.",
        req,
      });
    }

    if (!isAuthenticatedAdmin(req)) {
      return sendError({
        res,
        statusCode: 403,
        code: "CATEGORY_PERMISSION_DENIED",
        message:
          "Administrator privileges are required to deactivate a category.",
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

    const cascade =
      String(req.query?.cascade || "").trim().toLowerCase() === "true";

    const role = getAuthenticatedUserRole(req);

    const result = await CategoryService.deactivateCategory({
      categoryId,
      userId,
      isAdmin: true,
      role,
      cascade,
    });

    const category = toPlainCategory(result?.category);
    const cascadedCategories = sanitizeCategoryArray(result?.categories, {
      includeAdminFields: true,
      viewerId: getAuthenticatedUserId(req),
    });

    if (category) {
      emitCategoryLevelEvent(req, "deactivated", category, {
        categoryId,
        cascade,
        category: sanitizeCategoryForSocket(category, {
          includeAdminFields: true,
        }),
        categories: cascadedCategories,
      });
    }

    return sendSuccess({
      res,
      statusCode: 200,
      code:
        result?.code ||
        CATEGORY_SUCCESS_CODES.CATEGORY_DEACTIVATED ||
        CATEGORY_SUCCESS_CODES.CATEGORY_UPDATED ||
        "CATEGORY_DEACTIVATED",
      message:
        result?.message || "Category deactivated successfully.",
      data: {
        category: sanitizeCategoryForResponse(category, {
          includeAdminFields: true,
          viewerId: getAuthenticatedUserId(req),
        }),
        categories: cascadedCategories,
        cascade,
      },
      req,
    });
  } catch (error) {
    return handleControllerError(res, error, req);
  }
};

/* =========================================================
   REORDER CATEGORIES (ADMIN ONLY)  🆕
   ---------------------------------------------------------
   Body: { order: [{ id, order }, ...] } — validated by
   `validateReorder` (seller validator rev 3), which writes
   `req.categoryOrder`.
========================================================= */

const reorderCategories = async (req, res) => {
  try {
    const userId = getAuthenticatedUserId(req);
    if (userId === null) {
      return sendError({
        res,
        statusCode: 401,
        code: "AUTHENTICATION_REQUIRED",
        message:
          "Authentication is required to reorder categories.",
        req,
      });
    }

    if (!isAuthenticatedAdmin(req)) {
      return sendError({
        res,
        statusCode: 403,
        code: "CATEGORY_PERMISSION_DENIED",
        message:
          "Administrator privileges are required to reorder categories.",
        req,
      });
    }

    const order = Array.isArray(req.categoryOrder)
      ? req.categoryOrder
      : Array.isArray(req.body?.order)
      ? req.body.order
      : null;

    if (!Array.isArray(order) || order.length === 0) {
      return sendError({
        res,
        statusCode: 400,
        code: "CATEGORY_INVALID_INPUT",
        message: "order must be a non-empty array of { id, order }.",
        req,
      });
    }

    const role = getAuthenticatedUserRole(req);

    const result = await CategoryService.reorderCategories({
      order,
      userId,
      isAdmin: true,
      role,
    });

    const categories = sanitizeCategoryArray(result?.categories, {
      includeAdminFields: true,
      viewerId: getAuthenticatedUserId(req),
    });

    /* Emit per-row "updated" events. */
    for (const category of result?.categories ?? []) {
      emitCategoryLevelEvent(req, "updated", category, {
        categoryId: normalizeId(category.id),
        category: sanitizeCategoryForSocket(category, {
          includeAdminFields: true,
        }),
      });
    }

    return sendSuccess({
      res,
      statusCode: 200,
      code:
        result?.code ||
        CATEGORY_SUCCESS_CODES.CATEGORY_UPDATED ||
        "CATEGORY_UPDATED",
      message:
        result?.message || "Category order updated successfully.",
      data: {
        categories,
        count: result?.count ?? categories.length,
      },
      req,
    });
  } catch (error) {
    return handleControllerError(res, error, req);
  }
};

/* =========================================================
   BULK RESTORE (ADMIN ONLY)  🆕
   ---------------------------------------------------------
   Body: { ids: [...] } — validated by `validateBulkRestore`
   (seller validator rev 3), which writes `req.categoryIds`.
========================================================= */

const bulkRestore = async (req, res) => {
  try {
    const userId = getAuthenticatedUserId(req);
    if (userId === null) {
      return sendError({
        res,
        statusCode: 401,
        code: "AUTHENTICATION_REQUIRED",
        message:
          "Authentication is required to bulk-restore categories.",
        req,
      });
    }

    if (!isAuthenticatedAdmin(req)) {
      return sendError({
        res,
        statusCode: 403,
        code: "CATEGORY_PERMISSION_DENIED",
        message:
          "Administrator privileges are required to bulk-restore categories.",
        req,
      });
    }

    const ids = Array.isArray(req.categoryIds)
      ? req.categoryIds
      : Array.isArray(req.body?.ids)
      ? req.body.ids
      : null;

    if (!Array.isArray(ids) || ids.length === 0) {
      return sendError({
        res,
        statusCode: 400,
        code: "CATEGORY_INVALID_INPUT",
        message: "ids must be a non-empty array of category UUIDs.",
        req,
      });
    }

    const role = getAuthenticatedUserRole(req);

    const result = await CategoryService.bulkRestore({
      ids,
      userId,
      isAdmin: true,
      role,
    });

    /* Emit "restored" per category. */
    for (const id of result?.restored ?? []) {
      emitCategoryLevelEvent(req, "restored", null, {
        categoryId: normalizeId(id),
      });
    }

    return sendSuccess({
      res,
      statusCode: 200,
      code:
        result?.code ||
        CATEGORY_SUCCESS_CODES.CATEGORY_BULK_RESTORED ||
        "CATEGORY_BULK_RESTORED",
      message:
        result?.message ||
        "Categories restored successfully.",
      data: {
        restored: Array.isArray(result?.restored)
          ? [...result.restored]
          : [],
        failed: Array.isArray(result?.failed)
          ? [...result.failed]
          : [],
        total: result?.total ?? ids.length,
      },
      req,
    });
  } catch (error) {
    return handleControllerError(res, error, req);
  }
};

/* =========================================================
   HARD DELETE (ADMIN ONLY)  🆕
   ---------------------------------------------------------
   Body: optional { reason } — validated by
   `validateHardDeleteBody` (seller validator rev 3), which
   writes `req.categoryReason`.
========================================================= */

const hardDelete = async (req, res) => {
  try {
    const userId = getAuthenticatedUserId(req);
    if (userId === null) {
      return sendError({
        res,
        statusCode: 401,
        code: "AUTHENTICATION_REQUIRED",
        message:
          "Authentication is required to hard-delete a category.",
        req,
      });
    }

    if (!isAuthenticatedAdmin(req)) {
      return sendError({
        res,
        statusCode: 403,
        code: "CATEGORY_PERMISSION_DENIED",
        message:
          "Administrator privileges are required to hard-delete a category.",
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

    const reason =
      typeof req.categoryReason === "string"
        ? req.categoryReason
        : typeof req.body?.reason === "string"
        ? String(req.body.reason).trim()
        : null;

    const role = getAuthenticatedUserRole(req);

    const result = await CategoryService.hardDelete({
      categoryId,
      userId,
      isAdmin: true,
      role,
      reason,
    });

    const deletedCategory = toPlainCategory(
      result?.deletedCategory ?? result?.category
    );

    /* Delete the image file — hard-delete is permanent. */
    if (result?.imageUrl) {
      deleteCategoryImage(result.imageUrl).catch((cleanupError) => {
        // eslint-disable-next-line no-console
        console.error(
          "[CATEGORY_IMAGE_CLEANUP]",
          cleanupError?.message
        );
      });
    } else if (deletedCategory?.image) {
      deleteCategoryImage(deletedCategory.image).catch(
        (cleanupError) => {
          // eslint-disable-next-line no-console
          console.error(
            "[CATEGORY_IMAGE_CLEANUP]",
            cleanupError?.message
          );
        }
      );
    }

    emitCategoryLevelEvent(req, "deleted", deletedCategory, {
      categoryId,
      hardDeleted: true,
      reason: reason || null,
    });

    return sendSuccess({
      res,
      statusCode: 200,
      code:
        result?.code ||
        CATEGORY_SUCCESS_CODES.CATEGORY_HARD_DELETED ||
        "CATEGORY_HARD_DELETED",
      message:
        result?.message || "Category permanently deleted.",
      data: {
        category: sanitizeCategoryForResponse(deletedCategory, {
          includeAdminFields: true,
          viewerId: getAuthenticatedUserId(req),
        }),
        categoryId,
        hardDeleted: true,
        reason: reason || null,
        imageUrl: result?.imageUrl ?? deletedCategory?.image ?? null,
      },
      req,
    });
  } catch (error) {
    return handleControllerError(res, error, req);
  }
};

/* =========================================================
   STATS (ADMIN ONLY — reusable)  🆕
========================================================= */

const getStats = async (req, res) => {
  try {
    if (!isAuthenticatedAdmin(req)) {
      return sendError({
        res,
        statusCode: 403,
        code: "CATEGORY_PERMISSION_DENIED",
        message:
          "Administrator privileges are required to view category statistics.",
        req,
      });
    }

    const result = await CategoryService.getStats();

    return sendSuccess({
      res,
      statusCode: 200,
      code:
        result?.code ||
        CATEGORY_SUCCESS_CODES.CATEGORY_STATS_FETCHED ||
        "CATEGORY_STATS_FETCHED",
      message: "Category statistics fetched successfully.",
      data: {
        stats: result?.stats ?? null,
      },
      req,
    });
  } catch (error) {
    return handleControllerError(res, error, req);
  }
};

/* =========================================================
   TEST HOOKS
========================================================= */

function _resetForTests() {
  // No module-scoped caches to reset.
  return true;
}

/* =========================================================
   EXPORTS
========================================================= */

module.exports = {
  /* Category operations */
  createCategory,
  getCategories,
  getDeletedCategories,
  getCategory,
  getRootCategories,
  getChildren,
  getCategoryHierarchy,
  getCategoryPath,
  getAncestors,
  getCategoryWithPath,
  updateCategory,
  deleteCategory,
  restoreCategory,
  unlockCategory,
  activateCategory,
  deactivateCategory,

  /* 🆕 Round-3 admin operations */
  lockCategory,
  reorderCategories,
  bulkRestore,
  hardDelete,
  getStats,

  /* Auth helpers */
  getAuthenticatedUserId,
  getAuthenticatedUserRole,
  isAuthenticatedAdmin,

  /* Data helpers */
  buildCategoryData,
  toPlainCategory,
  sanitizeCategoryForSocket,
  sanitizeCategoryForResponse,
  sanitizeCategoryArray,
  normalizeId,
  normalizeAuthenticatedUserId,
  normalizeRole,
  normalizeCategoryLevel,
  getCategoryLevelLabel,

  /* Error handler */
  handleControllerError,

  /* Socket helpers */
  emitCategoryEvent,
  emitCategoryLevelEvent,
  getCategoryLevel,
  getCategorySocketEntity,
  buildCategorySocketEvent,
  ALLOWED_CATEGORY_SOCKET_EVENTS,

  /* Service reference (tests) */
  CategoryService,

  /* Test hook */
  _resetForTests,
};