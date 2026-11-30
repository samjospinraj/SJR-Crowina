"use strict";

/*
=========================================================
SJR CROWNIA
CATEGORY VALIDATOR
=========================================================

PURPOSE
---------------------------------------------------------
Validate Category API request data before it reaches
the service/database layer.

CATEGORY HIERARCHY

CATEGORY
   ↓
SUBCATEGORY
   ↓
SUB-SUBCATEGORY

Maximum: 3 levels

FIXES IN THIS REVISION (round 3)
---------------------------------------------------------
• 🔴 FIX (auth fallbacks): `requireAuthenticatedUser` and
  `requireAdmin` now recognize `req.admin` and
  `req.moderator` as principal sources. Admin-token flows
  that use `req.admin` (super-admin impersonation, service
  tokens) previously got 401/403 because only `req.user`
  and `req.seller` were consulted.

• 🔴 FIX (auth context exposure): after `requireAuthenticatedUser`
  runs, `req.isAdmin` and `req.authRole` are set from the
  principal. `requireAdmin` upgrades `req.isAdmin = true`.
  Controllers no longer need to re-derive admin status
  before calling `updateCategory({ isAdmin, role })` —
  they just forward `req.isAdmin` and `req.authRole`.

• 🔴 FIX (search wildcards): `validateCategoryQuery` no
  longer rejects `%` and `_` in `search`. The
  `categoryService` escapes those via
  `escapeLikeWildcards()`, so `"50%"` and `"foo_bar"`
  MUST be searchable literally. The previous rejection
  was a regression vs. service behavior.

• 🆕 ADDED: `validateBulkRestore` middleware for
  `POST /categories/bulk-restore` (body `{ ids: [...] }`).
  Enforces max 200 ids, all UUID v4, no duplicates,
  no unknown fields.

• 🆕 ADDED: `validateReorder` middleware for
  `POST /categories/reorder` (body `{ order: [{id, order}] }`).
  Enforces max 500 entries, UUID v4 ids, integer order
  0..MAX_ORDER, no duplicates, no unknown fields.

• 🆕 ADDED: `validateHardDeleteBody` middleware for
  `POST /categories/:id/hard-delete` (body `{ reason? }`).
  Optional reason must be non-empty text ≤ 500 chars.

• 🆕 ADDED: `stripAdminOnlyQuery` middleware. Silently
  removes `includeDeleted` for non-admin callers. Chain
  AFTER `requireAuthenticatedUser` and BEFORE
  `validateCategoryQuery` on routes that accept
  `includeDeleted` without requiring admin.

• 🆕 ADDED: `requireAdminOnlyQuery` alternative — returns
  403 instead of stripping when a non-admin asks for
  `includeDeleted=true`. Pick one per route.

• 🆕 ADDED: `validateReason` reusable field validator.

• 🆕 ADDED: `isAdminPrincipal` helper (used by both auth
  gates) — single source of truth for the admin check.

• 🆕 ADDED: `ALLOWED_BULK_RESTORE_FIELDS`,
  `ALLOWED_REORDER_FIELDS`, `ALLOWED_HARD_DELETE_FIELDS`
  sets for unknown-field rejection.

PRESERVED FROM ROUND 2
---------------------------------------------------------
• v4-only UUID acceptance.
• Protocol-relative URL rejection in `validateImage`.
• Unknown-field rejection on create/update.
• Case-insensitive + numeric `parseBooleanQuery`.
• Canonical `CATEGORY_*` query error codes.
• Query normalization (typed values written back to
  `req.query`).
• Role normalization (case-insensitive, SUPERADMIN /
  SUPER_ADMIN aliases).
• `validateNoBody` correctly rejects `0`, `false`,
  `true`, numbers, and non-empty strings/arrays.
• Param normalization (lowercased UUIDs).
• `validateCascade` and `validateOrder` field helpers.
• `_resetForTests` no-op.

IMPORTANT
---------------------------------------------------------
This validator DOES NOT decide:

- Whether parentId exists
- Whether parentId belongs to correct level
- Whether parent category is locked
- Whether seller/user owns category
- Whether category is already used by products
- Whether category can be deleted
- Whether category can be edited
- What the final category level should be
- Who created the category

Those rules belong to categoryService.js.

createdBy / updatedBy / lockedBy
---------------------------------------------------------
These MUST NEVER come from frontend.

The authenticated user ID is obtained from:

req.authUserId
or
req.user.id
or
req.seller.id
or
req.admin.id
or
req.moderator.id

The controller/service must set:

createdBy = authenticatedUserId
updatedBy = authenticatedUserId
lockedBy  = authenticatedUserId (when locking)
=========================================================
*/

const {
  CATEGORY_LEVELS,
  CATEGORY_MAX_LEVEL,
  CATEGORY_MAX_ORDER,
  CATEGORY_NAME_MIN_LENGTH,
  CATEGORY_NAME_MAX_LENGTH,
  CATEGORY_DESCRIPTION_MAX_LENGTH,
  CATEGORY_IMAGE_MAX_LENGTH,
  CATEGORY_NAME_REGEX,
  CATEGORY_ERROR_CODES,
} = require("../../../constants/seller/category/categoryConstants");

/* =========================================================
   ERROR CODE FALLBACKS
========================================================= */

const CODE_INVALID_ACTIVE_STATUS =
  CATEGORY_ERROR_CODES?.CATEGORY_INVALID_ACTIVE_STATUS ||
  "CATEGORY_INVALID_ACTIVE_STATUS";

const CODE_INVALID_LOCKED_STATUS =
  CATEGORY_ERROR_CODES?.CATEGORY_INVALID_LOCKED_STATUS ||
  "CATEGORY_INVALID_LOCKED_STATUS";

const CODE_INVALID_INCLUDE_DELETED =
  CATEGORY_ERROR_CODES?.CATEGORY_INVALID_INCLUDE_DELETED ||
  "CATEGORY_INVALID_INCLUDE_DELETED";

const CODE_INVALID_CASCADE_FLAG =
  CATEGORY_ERROR_CODES?.CATEGORY_INVALID_CASCADE_FLAG ||
  "CATEGORY_INVALID_CASCADE_FLAG";

const CODE_PAGE_INVALID =
  CATEGORY_ERROR_CODES?.PAGE_INVALID || "PAGE_INVALID";

const CODE_LIMIT_INVALID =
  CATEGORY_ERROR_CODES?.LIMIT_INVALID || "LIMIT_INVALID";

const CODE_SEARCH_INVALID =
  CATEGORY_ERROR_CODES?.SEARCH_INVALID || "SEARCH_INVALID";

const CODE_SEARCH_TOO_LONG =
  CATEGORY_ERROR_CODES?.SEARCH_TOO_LONG || "SEARCH_TOO_LONG";

const CODE_INVALID_INPUT = "CATEGORY_INVALID_INPUT";

const MAX_ORDER =
  Number.isInteger(CATEGORY_MAX_ORDER) && CATEGORY_MAX_ORDER > 0
    ? CATEGORY_MAX_ORDER
    : 100000;

const MAX_BULK_RESTORE_IDS = 200;
const MAX_REORDER_ENTRIES = 500;
const MAX_REASON_LENGTH = 500;

/* =========================================================
   COMMON HELPERS
========================================================= */

const isObject = (value) => {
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

/* 🔴 v4-only — matches every other layer in this codebase. */
const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const isUUID = (value) => {
  if (typeof value !== "string") return false;
  return UUID_V4_REGEX.test(value);
};

const isUUIDv4 = isUUID;

const cleanString = (value) => {
  if (typeof value !== "string") return value;
  return value.trim();
};

const normalizeRole = (role) => {
  if (role === null || role === undefined) return null;
  const normalized = String(role).trim().toUpperCase();
  return normalized || null;
};

/* 🔴 case-insensitive and numeric forms. */
const parseBooleanQuery = (value) => {
  if (value === undefined || value === null || value === "") {
    return undefined;
  }
  if (value === true) return true;
  if (value === false) return false;
  if (value === 1) return true;
  if (value === 0) return false;
  if (typeof value === "string") {
    const lower = value.trim().toLowerCase();
    if (lower === "true" || lower === "1") return true;
    if (lower === "false" || lower === "0") return false;
  }
  return null;
};

const containsLikeWildcard = (value) => {
  if (typeof value !== "string") return false;
  return /[%_]/.test(value);
};

/* 🆕 single source of truth for the admin check. */
const isAdminPrincipal = (principal) => {
  if (!principal || typeof principal !== "object") return false;
  if (principal.isAdmin === true) return true;
  if (principal.isAdmin === "true") return true;
  if (principal.isSuperAdmin === true) return true;
  const role = normalizeRole(principal.role);
  return (
    role === "ADMIN" ||
    role === "SUPERADMIN" ||
    role === "SUPER_ADMIN" ||
    role === "SUPER-ADMIN" ||
    role === "OWNER"
  );
};

/* =========================================================
   FIELD VALIDATORS
========================================================= */

const validateCategoryName = (name) => {
  const errors = [];

  if (
    name === undefined ||
    name === null ||
    (typeof name === "string" && name.trim() === "")
  ) {
    errors.push({
      field: "name",
      code:
        CATEGORY_ERROR_CODES?.CATEGORY_NAME_REQUIRED ||
        "CATEGORY_NAME_REQUIRED",
      message: "Category name is required.",
    });
    return errors;
  }

  if (typeof name !== "string") {
    errors.push({
      field: "name",
      code:
        CATEGORY_ERROR_CODES?.CATEGORY_NAME_INVALID ||
        "CATEGORY_NAME_INVALID",
      message: "Category name must be text.",
    });
    return errors;
  }

  const cleanedName = name.trim();

  if (cleanedName.length < CATEGORY_NAME_MIN_LENGTH) {
    errors.push({
      field: "name",
      code:
        CATEGORY_ERROR_CODES?.CATEGORY_NAME_TOO_SHORT ||
        "CATEGORY_NAME_TOO_SHORT",
      message: `Category name must contain at least ${CATEGORY_NAME_MIN_LENGTH} characters.`,
    });
  }

  if (cleanedName.length > CATEGORY_NAME_MAX_LENGTH) {
    errors.push({
      field: "name",
      code:
        CATEGORY_ERROR_CODES?.CATEGORY_NAME_TOO_LONG ||
        "CATEGORY_NAME_TOO_LONG",
      message: `Category name cannot exceed ${CATEGORY_NAME_MAX_LENGTH} characters.`,
    });
  }

  if (
    cleanedName.length > 0 &&
    !CATEGORY_NAME_REGEX.test(cleanedName)
  ) {
    errors.push({
      field: "name",
      code:
        CATEGORY_ERROR_CODES?.CATEGORY_NAME_INVALID ||
        "CATEGORY_NAME_INVALID",
      message: "Category name contains unsupported characters.",
    });
  }

  return errors;
};

const validateDescription = (description) => {
  const errors = [];

  if (
    description === undefined ||
    description === null ||
    description === ""
  ) {
    return errors;
  }

  if (typeof description !== "string") {
    errors.push({
      field: "description",
      code:
        CATEGORY_ERROR_CODES?.CATEGORY_DESCRIPTION_INVALID ||
        "CATEGORY_DESCRIPTION_INVALID",
      message: "Category description must be text.",
    });
    return errors;
  }

  if (description.trim().length > CATEGORY_DESCRIPTION_MAX_LENGTH) {
    errors.push({
      field: "description",
      code:
        CATEGORY_ERROR_CODES?.CATEGORY_DESCRIPTION_TOO_LONG ||
        "CATEGORY_DESCRIPTION_TOO_LONG",
      message: `Category description cannot exceed ${CATEGORY_DESCRIPTION_MAX_LENGTH} characters.`,
    });
  }

  return errors;
};

/* 🔴 reject protocol-relative URLs (`//host/path`). */
const validateImage = (image) => {
  const errors = [];

  if (image === undefined || image === null || image === "") {
    return errors;
  }

  if (typeof image !== "string") {
    errors.push({
      field: "image",
      code:
        CATEGORY_ERROR_CODES?.CATEGORY_IMAGE_INVALID ||
        "CATEGORY_IMAGE_INVALID",
      message: "Category image must be text.",
    });
    return errors;
  }

  const cleanedImage = image.trim();

  if (cleanedImage.length > CATEGORY_IMAGE_MAX_LENGTH) {
    errors.push({
      field: "image",
      code:
        CATEGORY_ERROR_CODES?.CATEGORY_IMAGE_TOO_LONG ||
        CATEGORY_ERROR_CODES?.CATEGORY_IMAGE_TOO_LARGE ||
        "CATEGORY_IMAGE_TOO_LARGE",
      message: `Category image path cannot exceed ${CATEGORY_IMAGE_MAX_LENGTH} characters.`,
    });
  }

  if (cleanedImage.length > 0) {
    const validImagePattern =
      /^(?:https?:\/\/[^\s]+|\/(?!\/)[^\s\\]+)$/i;

    if (!validImagePattern.test(cleanedImage)) {
      errors.push({
        field: "image",
        code:
          CATEGORY_ERROR_CODES?.CATEGORY_IMAGE_INVALID ||
          "CATEGORY_IMAGE_INVALID",
        message:
          "Category image must be an absolute HTTP(S) URL or a root-relative path (not `//host`).",
      });
    }
  }

  return errors;
};

const validateParentId = (parentId) => {
  const errors = [];

  if (
    parentId === undefined ||
    parentId === null ||
    parentId === ""
  ) {
    return errors;
  }

  if (typeof parentId !== "string") {
    errors.push({
      field: "parentId",
      code:
        CATEGORY_ERROR_CODES?.CATEGORY_PARENT_ID_INVALID ||
        CATEGORY_ERROR_CODES?.CATEGORY_INVALID_PARENT ||
        "CATEGORY_PARENT_ID_INVALID",
      message: "Parent category ID must be a valid UUID v4.",
    });
    return errors;
  }

  const cleanedParentId = parentId.trim();

  if (cleanedParentId === "") {
    return errors;
  }

  if (!isUUIDv4(cleanedParentId)) {
    errors.push({
      field: "parentId",
      code:
        CATEGORY_ERROR_CODES?.CATEGORY_PARENT_ID_INVALID ||
        CATEGORY_ERROR_CODES?.CATEGORY_INVALID_PARENT ||
        "CATEGORY_PARENT_ID_INVALID",
      message: "Parent category ID must be a valid UUID v4.",
    });
  }

  return errors;
};

const validateLevel = (level) => {
  const errors = [];

  if (level === undefined || level === null || level === "") {
    return errors;
  }

  if (typeof level !== "number" || !Number.isInteger(level)) {
    errors.push({
      field: "level",
      code:
        CATEGORY_ERROR_CODES?.CATEGORY_INVALID_LEVEL ||
        "CATEGORY_INVALID_LEVEL",
      message: "Category level must be an integer.",
    });
    return errors;
  }

  if (level < CATEGORY_LEVELS.CATEGORY) {
    errors.push({
      field: "level",
      code:
        CATEGORY_ERROR_CODES?.CATEGORY_INVALID_LEVEL ||
        "CATEGORY_INVALID_LEVEL",
      message: "Category level cannot be less than 0.",
    });
  }

  if (level > CATEGORY_MAX_LEVEL) {
    errors.push({
      field: "level",
      code:
        CATEGORY_ERROR_CODES?.CATEGORY_MAX_DEPTH_EXCEEDED ||
        "CATEGORY_MAX_DEPTH_EXCEEDED",
      message: "Category hierarchy cannot exceed 3 levels.",
    });
  }

  return errors;
};

const validateOrder = (order) => {
  const errors = [];

  if (order === undefined || order === null || order === "") {
    return errors;
  }

  if (typeof order !== "number" || !Number.isInteger(order)) {
    errors.push({
      field: "order",
      code: CODE_INVALID_INPUT,
      message: "Category order must be an integer.",
    });
    return errors;
  }

  if (order < 0 || order > MAX_ORDER) {
    errors.push({
      field: "order",
      code: CODE_INVALID_INPUT,
      message: `Category order must be between 0 and ${MAX_ORDER}.`,
    });
  }

  return errors;
};

/* 🆕 reusable reason validator for hard-delete. */
const validateReason = (reason) => {
  const errors = [];

  if (reason === undefined || reason === null) {
    return errors;
  }

  if (typeof reason !== "string") {
    errors.push({
      field: "reason",
      code: CODE_INVALID_INPUT,
      message: "reason must be text.",
    });
    return errors;
  }

  const cleaned = reason.trim();

  if (cleaned.length === 0) {
    errors.push({
      field: "reason",
      code: CODE_INVALID_INPUT,
      message: "reason cannot be empty.",
    });
    return errors;
  }

  if (cleaned.length > MAX_REASON_LENGTH) {
    errors.push({
      field: "reason",
      code: CODE_INVALID_INPUT,
      message: `reason cannot exceed ${MAX_REASON_LENGTH} characters.`,
    });
  }

  return errors;
};

/* 🆕 cascade query flag (for deactivate). */
const validateCascade = (value) => {
  const errors = [];

  if (value === undefined || value === null || value === "") {
    return errors;
  }

  const parsed = parseBooleanQuery(value);
  if (parsed === null) {
    errors.push({
      field: "cascade",
      code: CODE_INVALID_CASCADE_FLAG,
      message: "cascade must be true or false.",
    });
  }

  return errors;
};

/* =========================================================
   FIELD ALLOWLIST / FORBIDDEN LIST
========================================================= */

const ALLOWED_CREATE_FIELDS = new Set([
  "name",
  "description",
  "image",
  "parentId",
]);

const ALLOWED_UPDATE_FIELDS = new Set([
  "name",
  "description",
  "image",
]);

/* 🆕 for bulk-restore. */
const ALLOWED_BULK_RESTORE_FIELDS = new Set(["ids"]);

/* 🆕 for reorder. */
const ALLOWED_REORDER_FIELDS = new Set(["order"]);

/* 🆕 for hard-delete. */
const ALLOWED_HARD_DELETE_FIELDS = new Set(["reason"]);

const CREATE_FORBIDDEN_FIELDS = [
  "id",
  "createdBy",
  "updatedBy",
  "creatorId",
  "userId",
  "sellerId",
  "level",
  "order",
  "isLocked",
  "lockedBy",
  "lockedAt",
  "isActive",
  "deletedAt",
  "__allowInactiveCreate",
];

const UPDATE_FORBIDDEN_FIELDS = [
  "id",
  "parentId",
  "level",
  "order",
  "createdBy",
  "updatedBy",
  "creatorId",
  "userId",
  "sellerId",
  "isLocked",
  "lockedBy",
  "lockedAt",
  "isActive",
  "deletedAt",
  "__allowInactiveCreate",
];

/* =========================================================
   VALIDATE CREATE CATEGORY
========================================================= */

const validateCreateCategory = (req, res, next) => {
  const errors = [];
  const body = req.body;

  if (!isObject(body)) {
    return res.status(400).json({
      success: false,
      code: "INVALID_REQUEST_BODY",
      message: "Request body must be a valid object.",
      errors: [],
    });
  }

  errors.push(...validateCategoryName(body.name));
  errors.push(...validateDescription(body.description));

  if (
    body.image !== undefined &&
    body.image !== null &&
    body.image !== ""
  ) {
    errors.push(...validateImage(body.image));
  }

  errors.push(...validateParentId(body.parentId));

  const receivedForbiddenFields = CREATE_FORBIDDEN_FIELDS.filter(
    (field) => Object.prototype.hasOwnProperty.call(body, field)
  );

  if (receivedForbiddenFields.length > 0) {
    errors.push({
      field: "body",
      code:
        CATEGORY_ERROR_CODES?.FORBIDDEN_FIELDS || "FORBIDDEN_FIELDS",
      message: `The following fields cannot be provided by the client: ${receivedForbiddenFields.join(", ")}.`,
    });
  }

  const unknownFields = Object.keys(body).filter(
    (k) =>
      !ALLOWED_CREATE_FIELDS.has(k) &&
      !CREATE_FORBIDDEN_FIELDS.includes(k)
  );
  if (unknownFields.length > 0) {
    errors.push({
      field: "body",
      code: CODE_INVALID_INPUT,
      message: `Unexpected fields: ${unknownFields.join(", ")}.`,
    });
  }

  if (errors.length > 0) {
    return res.status(400).json({
      success: false,
      code:
        CATEGORY_ERROR_CODES?.CATEGORY_VALIDATION_FAILED ||
        "CATEGORY_VALIDATION_FAILED",
      message: "Category validation failed.",
      errors,
    });
  }

  req.categoryData = {
    name: cleanString(body.name),

    description:
      body.description !== undefined && body.description !== null
        ? cleanString(body.description) || null
        : null,

    image:
      body.image !== undefined && body.image !== null
        ? cleanString(body.image) || null
        : null,

    parentId:
      body.parentId !== undefined &&
      body.parentId !== null &&
      body.parentId !== ""
        ? cleanString(body.parentId).toLowerCase()
        : null,
  };

  next();
};

/* =========================================================
   VALIDATE UPDATE CATEGORY
========================================================= */

const validateUpdateCategory = (req, res, next) => {
  const errors = [];
  const body = req.body;

  if (!isObject(body)) {
    return res.status(400).json({
      success: false,
      code: "INVALID_REQUEST_BODY",
      message: "Request body must be a valid object.",
      errors: [],
    });
  }

  const hasUpdateField = Array.from(ALLOWED_UPDATE_FIELDS).some(
    (field) => Object.prototype.hasOwnProperty.call(body, field)
  );

  if (!hasUpdateField) {
    errors.push({
      field: "body",
      code: CATEGORY_ERROR_CODES?.NO_UPDATE_FIELDS || "NO_UPDATE_FIELDS",
      message: "At least one category field must be provided for update.",
    });
  }

  if (Object.prototype.hasOwnProperty.call(body, "name")) {
    errors.push(...validateCategoryName(body.name));
  }

  if (Object.prototype.hasOwnProperty.call(body, "description")) {
    errors.push(...validateDescription(body.description));
  }

  if (Object.prototype.hasOwnProperty.call(body, "image")) {
    errors.push(...validateImage(body.image));
  }

  const receivedForbiddenFields = UPDATE_FORBIDDEN_FIELDS.filter(
    (field) => Object.prototype.hasOwnProperty.call(body, field)
  );

  if (receivedForbiddenFields.length > 0) {
    errors.push({
      field: "body",
      code:
        CATEGORY_ERROR_CODES?.FORBIDDEN_FIELDS || "FORBIDDEN_FIELDS",
      message: `The following fields cannot be changed through this endpoint: ${receivedForbiddenFields.join(", ")}.`,
    });
  }

  const unknownFields = Object.keys(body).filter(
    (k) =>
      !ALLOWED_UPDATE_FIELDS.has(k) &&
      !UPDATE_FORBIDDEN_FIELDS.includes(k)
  );
  if (unknownFields.length > 0) {
    errors.push({
      field: "body",
      code: CODE_INVALID_INPUT,
      message: `Unexpected fields: ${unknownFields.join(", ")}.`,
    });
  }

  if (errors.length > 0) {
    return res.status(400).json({
      success: false,
      code:
        CATEGORY_ERROR_CODES?.CATEGORY_VALIDATION_FAILED ||
        "CATEGORY_VALIDATION_FAILED",
      message: "Category validation failed.",
      errors,
    });
  }

  const updateData = {};

  if (Object.prototype.hasOwnProperty.call(body, "name")) {
    updateData.name = cleanString(body.name);
  }

  if (Object.prototype.hasOwnProperty.call(body, "description")) {
    updateData.description =
      body.description === null
        ? null
        : cleanString(body.description) || null;
  }

  if (Object.prototype.hasOwnProperty.call(body, "image")) {
    updateData.image =
      body.image === null
        ? null
        : cleanString(body.image) || null;
  }

  req.categoryData = updateData;

  next();
};

/* =========================================================
   🆕 VALIDATE BULK RESTORE
   Body: { ids: [uuid, ...] }  (max 200)
========================================================= */

const validateBulkRestore = (req, res, next) => {
  const body = req.body;
  const errors = [];

  if (!isObject(body)) {
    return res.status(400).json({
      success: false,
      code: "INVALID_REQUEST_BODY",
      message: "Request body must be a valid object.",
      errors: [],
    });
  }

  const unknownFields = Object.keys(body).filter(
    (k) => !ALLOWED_BULK_RESTORE_FIELDS.has(k)
  );
  if (unknownFields.length > 0) {
    errors.push({
      field: "body",
      code: CODE_INVALID_INPUT,
      message: `Unexpected fields: ${unknownFields.join(", ")}.`,
    });
  }

  const ids = body.ids;

  if (!Array.isArray(ids) || ids.length === 0) {
    errors.push({
      field: "ids",
      code: CODE_INVALID_INPUT,
      message: "ids must be a non-empty array of category UUIDs.",
    });
  } else if (ids.length > MAX_BULK_RESTORE_IDS) {
    errors.push({
      field: "ids",
      code: CODE_INVALID_INPUT,
      message: `At most ${MAX_BULK_RESTORE_IDS} ids are allowed in a single bulk restore.`,
    });
  } else {
    const seen = new Set();
    const badIndexes = [];
    const duplicateIndexes = [];

    for (let i = 0; i < ids.length; i += 1) {
      const raw = ids[i];
      if (typeof raw !== "string" || !isUUIDv4(raw.trim())) {
        badIndexes.push(i);
        continue;
      }
      const clean = raw.trim().toLowerCase();
      if (seen.has(clean)) {
        duplicateIndexes.push(i);
        continue;
      }
      seen.add(clean);
    }

    if (badIndexes.length > 0) {
      errors.push({
        field: "ids",
        code: CODE_INVALID_INPUT,
        message: `ids[${badIndexes.join(", ")}] must be valid UUID v4 strings.`,
      });
    }
    if (duplicateIndexes.length > 0) {
      errors.push({
        field: "ids",
        code: CODE_INVALID_INPUT,
        message: `Duplicate ids at indexes: ${duplicateIndexes.join(", ")}.`,
      });
    }
  }

  if (errors.length > 0) {
    return res.status(400).json({
      success: false,
      code:
        CATEGORY_ERROR_CODES?.CATEGORY_VALIDATION_FAILED ||
        "CATEGORY_VALIDATION_FAILED",
      message: "Bulk restore validation failed.",
      errors,
    });
  }

  req.categoryIds = ids.map((id) => id.trim().toLowerCase());
  next();
};

/* =========================================================
   🆕 VALIDATE REORDER
   Body: { order: [{ id: uuid, order: int }, ...] }  (max 500)
========================================================= */

const validateReorder = (req, res, next) => {
  const body = req.body;
  const errors = [];

  if (!isObject(body)) {
    return res.status(400).json({
      success: false,
      code: "INVALID_REQUEST_BODY",
      message: "Request body must be a valid object.",
      errors: [],
    });
  }

  const unknownFields = Object.keys(body).filter(
    (k) => !ALLOWED_REORDER_FIELDS.has(k)
  );
  if (unknownFields.length > 0) {
    errors.push({
      field: "body",
      code: CODE_INVALID_INPUT,
      message: `Unexpected fields: ${unknownFields.join(", ")}.`,
    });
  }

  const order = body.order;

  if (!Array.isArray(order) || order.length === 0) {
    errors.push({
      field: "order",
      code: CODE_INVALID_INPUT,
      message:
        "order must be a non-empty array of { id, order } objects.",
    });
  } else if (order.length > MAX_REORDER_ENTRIES) {
    errors.push({
      field: "order",
      code: CODE_INVALID_INPUT,
      message: `order may contain at most ${MAX_REORDER_ENTRIES} entries.`,
    });
  } else {
    const seen = new Set();

    for (let i = 0; i < order.length; i += 1) {
      const entry = order[i];

      if (
        !entry ||
        typeof entry !== "object" ||
        Array.isArray(entry)
      ) {
        errors.push({
          field: `order[${i}]`,
          code: CODE_INVALID_INPUT,
          message:
            "Each order entry must be an object with { id, order }.",
        });
        continue;
      }

      const entryUnknown = Object.keys(entry).filter(
        (k) => k !== "id" && k !== "order"
      );
      if (entryUnknown.length > 0) {
        errors.push({
          field: `order[${i}]`,
          code: CODE_INVALID_INPUT,
          message: `Unexpected fields in order[${i}]: ${entryUnknown.join(", ")}.`,
        });
      }

      if (
        typeof entry.id !== "string" ||
        !isUUIDv4(entry.id.trim())
      ) {
        errors.push({
          field: `order[${i}].id`,
          code: CODE_INVALID_INPUT,
          message: "order[].id must be a valid UUID v4.",
        });
        continue;
      }

      const cleanId = entry.id.trim().toLowerCase();
      if (seen.has(cleanId)) {
        errors.push({
          field: `order[${i}].id`,
          code: CODE_INVALID_INPUT,
          message: `Duplicate category id: ${cleanId}.`,
        });
        continue;
      }
      seen.add(cleanId);

      const numericOrder = Number(entry.order);
      if (
        !Number.isSafeInteger(numericOrder) ||
        numericOrder < 0 ||
        numericOrder > MAX_ORDER
      ) {
        errors.push({
          field: `order[${i}].order`,
          code: CODE_INVALID_INPUT,
          message: `order[].order must be an integer between 0 and ${MAX_ORDER}.`,
        });
      }
    }
  }

  if (errors.length > 0) {
    return res.status(400).json({
      success: false,
      code:
        CATEGORY_ERROR_CODES?.CATEGORY_VALIDATION_FAILED ||
        "CATEGORY_VALIDATION_FAILED",
      message: "Reorder validation failed.",
      errors,
    });
  }

  req.categoryOrder = order.map((e) => ({
    id: e.id.trim().toLowerCase(),
    order: Number(e.order),
  }));

  next();
};

/* =========================================================
   🆕 VALIDATE HARD DELETE BODY
   Body: { reason?: string }  (all fields optional)
========================================================= */

const validateHardDeleteBody = (req, res, next) => {
  const body = req.body;

  if (body === undefined || body === null) {
    req.categoryReason = null;
    return next();
  }

  if (!isObject(body)) {
    return res.status(400).json({
      success: false,
      code: "INVALID_REQUEST_BODY",
      message: "Request body must be a valid object when provided.",
      errors: [],
    });
  }

  const errors = [];

  const unknownFields = Object.keys(body).filter(
    (k) => !ALLOWED_HARD_DELETE_FIELDS.has(k)
  );
  if (unknownFields.length > 0) {
    errors.push({
      field: "body",
      code: CODE_INVALID_INPUT,
      message: `Unexpected fields: ${unknownFields.join(", ")}.`,
    });
  }

  if (Object.prototype.hasOwnProperty.call(body, "reason")) {
    errors.push(...validateReason(body.reason));
  }

  if (errors.length > 0) {
    return res.status(400).json({
      success: false,
      code:
        CATEGORY_ERROR_CODES?.CATEGORY_VALIDATION_FAILED ||
        "CATEGORY_VALIDATION_FAILED",
      message: "Hard-delete validation failed.",
      errors,
    });
  }

  req.categoryReason =
    body.reason !== undefined && body.reason !== null
      ? String(body.reason).trim()
      : null;

  next();
};

/* =========================================================
   PARAM VALIDATORS
========================================================= */

const validateCategoryId = (req, res, next) => {
  const { id } = req.params;

  if (!id || !isUUIDv4(String(id).trim())) {
    return res.status(400).json({
      success: false,
      code:
        CATEGORY_ERROR_CODES?.CATEGORY_ID_INVALID ||
        "CATEGORY_ID_INVALID",
      message: "Category ID must be a valid UUID v4.",
      errors: [],
    });
  }

  req.params.id = String(id).trim().toLowerCase();
  next();
};

const validateParentCategoryId = (req, res, next) => {
  const { parentId } = req.params;

  if (!parentId || !isUUIDv4(String(parentId).trim())) {
    return res.status(400).json({
      success: false,
      code:
        CATEGORY_ERROR_CODES?.CATEGORY_PARENT_ID_INVALID ||
        "CATEGORY_PARENT_ID_INVALID",
      message: "Parent category ID must be a valid UUID v4.",
      errors: [],
    });
  }

  req.params.parentId = String(parentId).trim().toLowerCase();
  next();
};

/* =========================================================
   QUERY VALIDATOR
========================================================= */

const validateCategoryQuery = (req, res, next) => {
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

  const errors = [];

  if (parentId !== undefined && parentId !== null && parentId !== "") {
    if (!isUUIDv4(String(parentId).trim())) {
      errors.push({
        field: "parentId",
        code:
          CATEGORY_ERROR_CODES?.CATEGORY_PARENT_ID_INVALID ||
          "CATEGORY_PARENT_ID_INVALID",
        message: "parentId must be a valid UUID v4.",
      });
    } else {
      req.query.parentId = String(parentId).trim().toLowerCase();
    }
  }

  if (level !== undefined && level !== null && level !== "") {
    const numericLevel = Number(level);

    if (!Number.isInteger(numericLevel)) {
      errors.push({
        field: "level",
        code:
          CATEGORY_ERROR_CODES?.CATEGORY_INVALID_LEVEL ||
          "CATEGORY_INVALID_LEVEL",
        message: "Level must be an integer.",
      });
    } else if (numericLevel < 0 || numericLevel > CATEGORY_MAX_LEVEL) {
      errors.push({
        field: "level",
        code:
          CATEGORY_ERROR_CODES?.CATEGORY_MAX_DEPTH_EXCEEDED ||
          "CATEGORY_MAX_DEPTH_EXCEEDED",
        message: `Level must be between 0 and ${CATEGORY_MAX_LEVEL}.`,
      });
    } else {
      req.query.level = numericLevel;
    }
  }

  /* 🔴 wildcards (`%`, `_`) are ALLOWED here — the service
     escapes them via escapeLikeWildcards() so users can
     search for "50%" or "foo_bar" literally. */
  if (search !== undefined && search !== null) {
    if (typeof search !== "string") {
      errors.push({
        field: "search",
        code: CODE_SEARCH_INVALID,
        message: "Search value must be text.",
      });
    } else if (search.trim().length > CATEGORY_NAME_MAX_LENGTH) {
      errors.push({
        field: "search",
        code: CODE_SEARCH_TOO_LONG,
        message: `Search value cannot exceed ${CATEGORY_NAME_MAX_LENGTH} characters.`,
      });
    } else if (search.trim().length > 0) {
      req.query.search = search.trim();
    }
  }

  if (isActive !== undefined) {
    const parsed = parseBooleanQuery(isActive);
    if (parsed === null) {
      errors.push({
        field: "isActive",
        code: CODE_INVALID_ACTIVE_STATUS,
        message: "isActive must be true or false.",
      });
    } else if (parsed !== undefined) {
      req.query.isActive = parsed;
    }
  }

  if (isLocked !== undefined) {
    const parsed = parseBooleanQuery(isLocked);
    if (parsed === null) {
      errors.push({
        field: "isLocked",
        code: CODE_INVALID_LOCKED_STATUS,
        message: "isLocked must be true or false.",
      });
    } else if (parsed !== undefined) {
      req.query.isLocked = parsed;
    }
  }

  if (includeDeleted !== undefined) {
    const parsed = parseBooleanQuery(includeDeleted);
    if (parsed === null) {
      errors.push({
        field: "includeDeleted",
        code: CODE_INVALID_INCLUDE_DELETED,
        message: "includeDeleted must be true or false.",
      });
    } else if (parsed !== undefined) {
      req.query.includeDeleted = parsed;
    }
  }

  if (page !== undefined && page !== null && page !== "") {
    const numericPage = Number(page);
    if (!Number.isInteger(numericPage) || numericPage < 1) {
      errors.push({
        field: "page",
        code: CODE_PAGE_INVALID,
        message: "page must be a positive integer.",
      });
    } else {
      req.query.page = numericPage;
    }
  }

  if (limit !== undefined && limit !== null && limit !== "") {
    const numericLimit = Number(limit);
    if (
      !Number.isInteger(numericLimit) ||
      numericLimit < 1 ||
      numericLimit > 100
    ) {
      errors.push({
        field: "limit",
        code: CODE_LIMIT_INVALID,
        message: "limit must be an integer between 1 and 100.",
      });
    } else {
      req.query.limit = numericLimit;
    }
  }

  if (errors.length > 0) {
    return res.status(400).json({
      success: false,
      code:
        CATEGORY_ERROR_CODES?.CATEGORY_QUERY_VALIDATION_FAILED ||
        "CATEGORY_QUERY_VALIDATION_FAILED",
      message: "Category query validation failed.",
      errors,
    });
  }

  next();
};

/* =========================================================
   NO-BODY VALIDATOR
========================================================= */

const validateNoBody = (req, res, next) => {
  const body = req.body;

  /* Accept empty objects, empty arrays, empty strings, null,
     and undefined. Reject everything else (numbers, booleans,
     non-empty strings, non-empty arrays). */
  const isEmptyBody =
    body === undefined ||
    body === null ||
    (typeof body === "string" && body.trim() === "") ||
    (Array.isArray(body) && body.length === 0) ||
    (isObject(body) && Object.keys(body).length === 0);

  if (!isEmptyBody) {
    return res.status(400).json({
      success: false,
      code:
        CATEGORY_ERROR_CODES?.UNEXPECTED_REQUEST_BODY ||
        "UNEXPECTED_REQUEST_BODY",
      message: "This endpoint does not accept a request body.",
      errors: [
        {
          field: "body",
          code:
            CATEGORY_ERROR_CODES?.UNEXPECTED_REQUEST_BODY ||
            "UNEXPECTED_REQUEST_BODY",
          message: "Request body must be empty.",
        },
      ],
    });
  }

  next();
};

/* =========================================================
   AUTH GATES
========================================================= */

/* 🔴 now also accepts req.admin and req.moderator, and
   exposes req.isAdmin / req.authRole for downstream
   controllers. */
const requireAuthenticatedUser = (req, res, next) => {
  /* honor a prior gate's resolved id first. */
  if (
    req.authUserId !== undefined &&
    req.authUserId !== null &&
    Number.isInteger(Number(req.authUserId)) &&
    Number(req.authUserId) > 0
  ) {
    req.authUserId = Number(req.authUserId);
    /* still derive role/isAdmin if not already set */
    if (req.isAdmin === undefined || req.authRole === undefined) {
      const principal =
        req.user || req.admin || req.moderator || req.seller || null;
      if (req.isAdmin === undefined) {
        req.isAdmin = isAdminPrincipal(principal);
      }
      if (req.authRole === undefined) {
        req.authRole = normalizeRole(principal?.role);
      }
    }
    return next();
  }

  const principal =
    req.user || req.admin || req.moderator || req.seller || null;

  const rawId =
    (req.user && req.user.id !== undefined && req.user.id !== null
      ? req.user.id
      : undefined) ??
    (req.admin && req.admin.id !== undefined && req.admin.id !== null
      ? req.admin.id
      : undefined) ??
    (req.moderator &&
    req.moderator.id !== undefined &&
    req.moderator.id !== null
      ? req.moderator.id
      : undefined) ??
    (req.seller && req.seller.id !== undefined && req.seller.id !== null
      ? req.seller.id
      : undefined);

  const numericId = Number(rawId);

  if (
    rawId === undefined ||
    rawId === null ||
    rawId === "" ||
    !Number.isInteger(numericId) ||
    numericId <= 0
  ) {
    return res.status(401).json({
      success: false,
      code:
        CATEGORY_ERROR_CODES?.AUTHENTICATION_REQUIRED ||
        "AUTHENTICATION_REQUIRED",
      message: "Authenticated user is required.",
      errors: [],
    });
  }

  req.authUserId = numericId;

  /* 🔴 expose admin context for the controller/service. */
  if (req.isAdmin === undefined) {
    req.isAdmin = isAdminPrincipal(principal);
  }
  if (req.authRole === undefined) {
    req.authRole = normalizeRole(principal?.role);
  }

  next();
};

/* 🔴 now falls back to req.admin, and always sets req.isAdmin. */
const requireAdmin = (req, res, next) => {
  const principal =
    req.user || req.admin || req.moderator || null;

  if (!isAdminPrincipal(principal)) {
    return res.status(403).json({
      success: false,
      code:
        CATEGORY_ERROR_CODES?.ADMIN_REQUIRED || "ADMIN_REQUIRED",
      message:
        "Administrator privileges are required for this operation.",
      errors: [],
    });
  }

  if (
    req.authUserId === undefined ||
    req.authUserId === null ||
    !Number.isInteger(req.authUserId) ||
    req.authUserId <= 0
  ) {
    return res.status(401).json({
      success: false,
      code:
        CATEGORY_ERROR_CODES?.AUTHENTICATION_REQUIRED ||
        "AUTHENTICATION_REQUIRED",
      message: "Authenticated user is required.",
      errors: [],
    });
  }

  /* 🔴 expose admin context for the controller/service. */
  req.isAdmin = true;
  req.authRole = normalizeRole(principal?.role);

  next();
};

/* =========================================================
   🆕 ADMIN-ONLY QUERY HELPERS
========================================================= */

/* Silently strips `includeDeleted` for non-admin callers.
   Chain after requireAuthenticatedUser, before
   validateCategoryQuery. */
const stripAdminOnlyQuery = (req, res, next) => {
  if (req.isAdmin !== true && req.query && typeof req.query === "object") {
    delete req.query.includeDeleted;
  }
  next();
};

/* Rejects non-admins asking for `includeDeleted=true` with a
   clean 403. Use instead of stripAdminOnlyQuery when the
   caller's intent must be honored. */
const requireAdminOnlyQuery = (req, res, next) => {
  if (
    req.isAdmin !== true &&
    req.query &&
    typeof req.query === "object" &&
    Object.prototype.hasOwnProperty.call(req.query, "includeDeleted")
  ) {
    const parsed = parseBooleanQuery(req.query.includeDeleted);
    if (parsed === true) {
      return res.status(403).json({
        success: false,
        code:
          CATEGORY_ERROR_CODES?.ADMIN_REQUIRED || "ADMIN_REQUIRED",
        message:
          "Administrator privileges are required to include deleted categories.",
        errors: [],
      });
    }
    /* false / invalid — drop it so validateCategoryQuery doesn't re-report. */
    delete req.query.includeDeleted;
  }
  next();
};

/* =========================================================
   TEST HELPERS
========================================================= */

function _resetForTests() {
  // No module-scoped caches to reset.
  return true;
}

/* =========================================================
   EXPORT
========================================================= */

module.exports = {
  /* Body validators */
  validateCreateCategory,
  validateUpdateCategory,
  validateNoBody,
  validateBulkRestore,
  validateReorder,
  validateHardDeleteBody,

  /* Param validators */
  validateCategoryId,
  validateParentCategoryId,

  /* Query validators */
  validateCategoryQuery,

  /* Admin-only query gates */
  stripAdminOnlyQuery,
  requireAdminOnlyQuery,

  /* Auth / role gates */
  requireAuthenticatedUser,
  requireAdmin,

  /* Field validators (reusable) */
  validateCategoryName,
  validateDescription,
  validateImage,
  validateParentId,
  validateLevel,
  validateOrder,
  validateReason,
  validateCascade,

  /* Field allowlists / forbidden lists */
  ALLOWED_CREATE_FIELDS,
  ALLOWED_UPDATE_FIELDS,
  ALLOWED_BULK_RESTORE_FIELDS,
  ALLOWED_REORDER_FIELDS,
  ALLOWED_HARD_DELETE_FIELDS,
  CREATE_FORBIDDEN_FIELDS,
  UPDATE_FORBIDDEN_FIELDS,

  /* Helpers */
  isUUID,
  isUUIDv4,
  UUID_V4_REGEX,
  isObject,
  cleanString,
  normalizeRole,
  parseBooleanQuery,
  containsLikeWildcard,
  isAdminPrincipal,

  /* Test hook */
  _resetForTests,
};