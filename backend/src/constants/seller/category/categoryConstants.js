"use strict";

/*
=========================================================
SJR CROWNIA
CATEGORY CONSTANTS
=========================================================

FILE:
src/constants/seller/category/categoryConstants.js

PURPOSE:
---------------------------------------------------------

Centralized constants for universal category management.

Hierarchy:

LEVEL 0 CATEGORY
    ↓
LEVEL 1 SUBCATEGORY
    ↓
LEVEL 2 SUB-SUBCATEGORY

FIXES IN THIS REVISION (round 3)
---------------------------------------------------------

• 🔴 FIX (model rev 3 authorization codes): added every
  error code the Category model rev 3 throws from its
  auth layer. Previously these were `undefined` on the
  shared registry, so:

      err.code === CATEGORY_ERROR_CODES.CATEGORY_OWNER_FORBIDDEN
      // → undefined === undefined → always false

  Added:
    CATEGORY_ACTOR_REQUIRED
    CATEGORY_ACTOR_INVALID
    CATEGORY_LOCKED_FORBIDDEN
    CATEGORY_OWNER_FORBIDDEN
    CATEGORY_LOCK_FORBIDDEN
    CATEGORY_UNLOCK_FORBIDDEN
    CATEGORY_LOCKED_BULK_FORBIDDEN
    CATEGORY_OWNER_BULK_FORBIDDEN
    CATEGORY_AUTHORIZATION_ERROR

• 🔴 FIX (`CATEGORY_IMAGE_TOO_LONG`): added as an alias
  for `CATEGORY_IMAGE_TOO_LARGE`. The seller validator
  rev 3 references `CATEGORY_IMAGE_TOO_LONG` first and
  falls back to `CATEGORY_IMAGE_TOO_LARGE`. The alias
  keeps the wire code stable (`"CATEGORY_IMAGE_TOO_LARGE"`)
  while making the export complete.

• 🔴 FIX (permissions): added `BULK_RESTORE`,
  `HARD_DELETE`, `REORDER` to `CATEGORY_PERMISSIONS`.
  The permission matrix was missing admin-only actions
  used by rev-3 service functions.

• 🔴 FIX (role aliases): added `SUPER_ADMIN`,
  `SUPER-ADMIN`, `OWNER` to `CATEGORY_MODERATOR_ROLES`
  and `CATEGORY_ADMIN_ROLES`. The moderator validator
  rev 3 accepts these aliases — the constants file must
  match so authorization logic is consistent across
  layers.

• 🆕 ADDED: `CATEGORY_ADMIN_ACTIONS` (superset of
  `CATEGORY_MODERATOR_ACTIONS` plus `hard-delete`).
  Matches super-admin middleware rev 7's
  `ALLOWED_ADMIN_ACTIONS`.

• 🆕 ADDED: boot assertion — every value in
  `CATEGORY_SOCKET_EVENTS` must be unique. Duplicate
  event names would silently coalesce in
  `ALLOWED_CATEGORY_SOCKET_EVENTS`.

• 🆕 ADDED: boot assertion — `CATEGORY_ADMIN_ACTIONS`
  must be a superset of `CATEGORY_MODERATOR_ACTIONS`.
  Prevents drift between the two action lists.

PRESERVED FROM ROUND 2
---------------------------------------------------------

• All error codes referenced by admin / moderator /
  super-admin controllers and validators.
• All success codes.
• `isValidCategoryLevel` (no `null`/`""`/`false`).
• `CATEGORY_MAX_ORDER = 100000`.
• `CATEGORY_UUID_V4_REGEX` + v1-v5 `CATEGORY_UUID_REGEX`.
• `order` in `CATEGORY_SORT_CONFIG.ALLOWED_FIELDS`.
• `CATEGORY_FIELDS.ORDER`.
• Boot assertions on `g` flag and socket event coverage.
• `isValidCategoryOrder`.
• `_resetForTests`.

IMPORTANT:
---------------------------------------------------------

These constants are shared by:

• Validators
• Services
• Controllers
• Routes
• Product services
• Category APIs
• React frontend responses

Do NOT hard-code category business rules in multiple files.
=========================================================
*/

/* =========================================================
   SAFE DEEP FREEZE
========================================================= */

const deepFreeze = (value) => {
  if (value === null || typeof value !== "object") {
    return value;
  }

  if (Object.isFrozen(value)) {
    return value;
  }

  Object.getOwnPropertyNames(value).forEach((key) => {
    deepFreeze(value[key]);
  });

  return Object.freeze(value);
};

/* =========================================================
   CATEGORY LEVELS
========================================================= */

const CATEGORY_LEVELS = deepFreeze({
  CATEGORY: 0,
  SUBCATEGORY: 1,
  SUB_SUBCATEGORY: 2,
});

/* =========================================================
   MAXIMUM HIERARCHY LEVEL
========================================================= */

const CATEGORY_MAX_LEVEL = CATEGORY_LEVELS.SUB_SUBCATEGORY;

/* =========================================================
   MAXIMUM HIERARCHY DEPTH
   ---------------------------------------------------------
   CATEGORY_MAX_DEPTH  (3) = number of levels
   CATEGORY_MAX_LEVEL  (2) = highest numeric level
========================================================= */

const CATEGORY_MAX_DEPTH = 3;

const CATEGORY_MAX_ANCESTORS = CATEGORY_MAX_LEVEL + 1;

/* =========================================================
   CATEGORY NAME LIMITS
========================================================= */

const CATEGORY_NAME_MIN_LENGTH = 2;

const CATEGORY_NAME_MAX_LENGTH = 150;

/* =========================================================
   DESCRIPTION / IMAGE LIMITS
========================================================= */

const CATEGORY_DESCRIPTION_MAX_LENGTH = 2000;

const CATEGORY_IMAGE_MAX_LENGTH = 500;

/* =========================================================
   ORDER LIMITS
========================================================= */

const CATEGORY_MAX_ORDER = 100000;

/* =========================================================
   CATEGORY NAME REGEX
========================================================= */

const CATEGORY_NAME_REGEX =
  /^[A-Za-z0-9À-ÿ\u0100-\uFFFF][A-Za-z0-9À-ÿ\u0100-\uFFFF\s&'().,\-/]*$/;

/* =========================================================
   UUID REGEXES
   ---------------------------------------------------------
   CATEGORY_UUID_REGEX     — v1..v5 (kept for callers that
                             explicitly accept any RFC 4122
                             version)
   CATEGORY_UUID_V4_REGEX  — v4-only. This is what every
                             validator and controller in the
                             codebase actually uses.
========================================================= */

const CATEGORY_UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const CATEGORY_UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/* =========================================================
   CATEGORY LEVEL NAMES / LABELS
========================================================= */

const CATEGORY_LEVEL_NAMES = deepFreeze({
  0: "CATEGORY",
  1: "SUBCATEGORY",
  2: "SUB_SUBCATEGORY",
});

const CATEGORY_LEVEL_DISPLAY_NAMES = deepFreeze({
  0: "Category",
  1: "Subcategory",
  2: "Sub-Subcategory",
});

const CATEGORY_LEVEL_LABELS = deepFreeze({
  0: "category",
  1: "subcategory",
  2: "subsubcategory",
});

/* =========================================================
   LOCK STATES
========================================================= */

const CATEGORY_LOCK_STATES = deepFreeze({
  UNLOCKED: false,
  LOCKED: true,
});

/* =========================================================
   DEFAULT VALUES
========================================================= */

const CATEGORY_DEFAULTS = deepFreeze({
  IS_LOCKED: false,
  IS_ACTIVE: true,
  LEVEL: CATEGORY_LEVELS.CATEGORY,
  PARENT_ID: null,
  IMAGE: null,
  DESCRIPTION: null,
  ORDER: 0,
});

/* =========================================================
   CATEGORY STATUS
========================================================= */

const CATEGORY_STATUS = deepFreeze({
  ACTIVE: true,
  INACTIVE: false,
});

/* =========================================================
   PERMISSION TYPES
   ---------------------------------------------------------
   🔴 round 3: added BULK_RESTORE, HARD_DELETE, REORDER
========================================================= */

const CATEGORY_PERMISSIONS = deepFreeze({
  CREATE: "create",
  READ: "read",
  UPDATE: "update",
  DELETE: "delete",
  LOCK: "lock",
  UNLOCK: "unlock",
  ACTIVATE: "activate",
  DEACTIVATE: "deactivate",
  RESTORE: "restore",
  /* 🆕 */
  REORDER: "reorder",
  BULK_RESTORE: "bulk-restore",
  HARD_DELETE: "hard-delete",
});

/* =========================================================
   ROLE SETS
   ---------------------------------------------------------
   🔴 round 3: added SUPER_ADMIN / SUPER-ADMIN / OWNER
   aliases to match the moderator validator rev 3's
   MODERATOR_ROLES / ADMIN_ROLES sets.
========================================================= */

const CATEGORY_MODERATOR_ROLES = deepFreeze([
  "MODERATOR",
  "ADMIN",
  "SUPERADMIN",
  "SUPER_ADMIN",
  "SUPER-ADMIN",
  "OWNER",
]);

const CATEGORY_ADMIN_ROLES = deepFreeze([
  "ADMIN",
  "SUPERADMIN",
  "SUPER_ADMIN",
  "SUPER-ADMIN",
  "OWNER",
]);

/* =========================================================
   VALID MODERATOR ACTIONS
========================================================= */

const CATEGORY_MODERATOR_ACTIONS = deepFreeze([
  "lock",
  "unlock",
  "restore",
  "activate",
  "deactivate",
]);

/* 🆕 superset for admin / super-admin routes. Matches
   super-admin middleware rev 7's ALLOWED_ADMIN_ACTIONS. */
const CATEGORY_ADMIN_ACTIONS = deepFreeze([
  "lock",
  "unlock",
  "restore",
  "activate",
  "deactivate",
  "hard-delete",
]);

/* =========================================================
   CREATE / UPDATE FIELD ALLOWLISTS
========================================================= */

const CATEGORY_CREATE_ALLOWED_FIELDS = deepFreeze([
  "name",
  "description",
  "image",
  "parentId",
]);

const CATEGORY_UPDATE_ALLOWED_FIELDS = deepFreeze([
  "name",
  "description",
  "image",
]);

/* =========================================================
   CREATE / UPDATE FORBIDDEN FIELDS
========================================================= */

const CATEGORY_CREATE_FORBIDDEN_FIELDS = deepFreeze([
  "id",
  "createdBy",
  "updatedBy",
  "creatorId",
  "userId",
  "sellerId",
  "moderatorId",
  "level",
  "isLocked",
  "lockedBy",
  "lockedAt",
  "isActive",
  "deletedAt",
  "role",
  "isAdmin",
  "isModerator",
  "__allowInactiveCreate",
]);

const CATEGORY_UPDATE_FORBIDDEN_FIELDS = deepFreeze([
  "id",
  "parentId",
  "level",
  "createdBy",
  "updatedBy",
  "creatorId",
  "userId",
  "sellerId",
  "moderatorId",
  "isLocked",
  "lockedBy",
  "lockedAt",
  "isActive",
  "deletedAt",
  "role",
  "isAdmin",
  "isModerator",
  "__allowInactiveCreate",
]);

/* =========================================================
   SOCKET EVENTS
========================================================= */

const CATEGORY_SOCKET_EVENTS = deepFreeze({
  /* CRUD */
  CATEGORY_CREATED: "category:created",
  CATEGORY_UPDATED: "category:updated",
  CATEGORY_DELETED: "category:deleted",

  SUBCATEGORY_CREATED: "subcategory:created",
  SUBCATEGORY_UPDATED: "subcategory:updated",
  SUBCATEGORY_DELETED: "subcategory:deleted",

  SUBSUBCATEGORY_CREATED: "subsubcategory:created",
  SUBSUBCATEGORY_UPDATED: "subsubcategory:updated",
  SUBSUBCATEGORY_DELETED: "subsubcategory:deleted",

  /* Admin actions */
  CATEGORY_LOCKED: "category:locked",
  CATEGORY_UNLOCKED: "category:unlocked",
  CATEGORY_ACTIVATED: "category:activated",
  CATEGORY_DEACTIVATED: "category:deactivated",
  CATEGORY_RESTORED: "category:restored",

  SUBCATEGORY_LOCKED: "subcategory:locked",
  SUBCATEGORY_UNLOCKED: "subcategory:unlocked",
  SUBCATEGORY_ACTIVATED: "subcategory:activated",
  SUBCATEGORY_DEACTIVATED: "subcategory:deactivated",
  SUBCATEGORY_RESTORED: "subcategory:restored",

  SUBSUBCATEGORY_LOCKED: "subsubcategory:locked",
  SUBSUBCATEGORY_UNLOCKED: "subsubcategory:unlocked",
  SUBSUBCATEGORY_ACTIVATED: "subsubcategory:activated",
  SUBSUBCATEGORY_DEACTIVATED: "subsubcategory:deactivated",
  SUBSUBCATEGORY_RESTORED: "subsubcategory:restored",
});

const ALLOWED_CATEGORY_SOCKET_EVENTS = deepFreeze(
  new Set(Object.values(CATEGORY_SOCKET_EVENTS))
);

/* =========================================================
   CATEGORY ERROR CODES
   ---------------------------------------------------------
   🔴 every code any layer actually returns is present:
   controllers, validators, services, and the model's
   auth layer (round 3 of the model).
========================================================= */

const CATEGORY_ERROR_CODES = deepFreeze({
  /* -----------------------------------------------------
     GENERIC / REQUEST
  ----------------------------------------------------- */
  INVALID_REQUEST_BODY: "INVALID_REQUEST_BODY",
  UNEXPECTED_REQUEST_BODY: "UNEXPECTED_REQUEST_BODY",
  FORBIDDEN_FIELDS: "FORBIDDEN_FIELDS",
  NO_UPDATE_FIELDS: "NO_UPDATE_FIELDS",

  CATEGORY_VALIDATION_FAILED: "CATEGORY_VALIDATION_FAILED",
  CATEGORY_QUERY_VALIDATION_FAILED: "CATEGORY_QUERY_VALIDATION_FAILED",
  CATEGORY_VALIDATION_ERROR: "CATEGORY_VALIDATION_ERROR",

  AUTHENTICATION_REQUIRED: "AUTHENTICATION_REQUIRED",
  MODERATOR_REQUIRED: "MODERATOR_REQUIRED",
  ADMIN_REQUIRED: "ADMIN_REQUIRED",

  SEARCH_INVALID: "SEARCH_INVALID",
  SEARCH_TOO_LONG: "SEARCH_TOO_LONG",
  SEARCH_INVALID_CHARACTERS: "SEARCH_INVALID_CHARACTERS",

  PAGE_INVALID: "PAGE_INVALID",
  LIMIT_INVALID: "LIMIT_INVALID",

  CATEGORY_INVALID_INPUT: "CATEGORY_INVALID_INPUT",
  CATEGORY_INVALID_QUERY: "CATEGORY_INVALID_QUERY",

  /* -----------------------------------------------------
     AUTHORIZATION (🆕 round 3 — model rev 3)
     -----------------------------------------------------
     Thrown by `Category.makeAuthorizationError()` in
     Category.js. The class name is
     `CategoryAuthorizationError`; the `.status` is 403.
  ----------------------------------------------------- */
  CATEGORY_AUTHORIZATION_ERROR: "CATEGORY_AUTHORIZATION_ERROR",
  CATEGORY_ACTOR_REQUIRED: "CATEGORY_ACTOR_REQUIRED",
  CATEGORY_ACTOR_INVALID: "CATEGORY_ACTOR_INVALID",
  CATEGORY_LOCKED_FORBIDDEN: "CATEGORY_LOCKED_FORBIDDEN",
  CATEGORY_OWNER_FORBIDDEN: "CATEGORY_OWNER_FORBIDDEN",
  CATEGORY_LOCK_FORBIDDEN: "CATEGORY_LOCK_FORBIDDEN",
  CATEGORY_UNLOCK_FORBIDDEN: "CATEGORY_UNLOCK_FORBIDDEN",
  CATEGORY_LOCKED_BULK_FORBIDDEN: "CATEGORY_LOCKED_BULK_FORBIDDEN",
  CATEGORY_OWNER_BULK_FORBIDDEN: "CATEGORY_OWNER_BULK_FORBIDDEN",

  /* -----------------------------------------------------
     BASIC
  ----------------------------------------------------- */
  CATEGORY_NOT_FOUND: "CATEGORY_NOT_FOUND",
  CATEGORY_ID_REQUIRED: "CATEGORY_ID_REQUIRED",
  CATEGORY_ID_INVALID: "CATEGORY_ID_INVALID",
  CATEGORY_INVALID_ID: "CATEGORY_INVALID_ID",
  CATEGORY_NAME_REQUIRED: "CATEGORY_NAME_REQUIRED",
  CATEGORY_NAME_INVALID: "CATEGORY_NAME_INVALID",
  CATEGORY_NAME_TOO_SHORT: "CATEGORY_NAME_TOO_SHORT",
  CATEGORY_NAME_TOO_LONG: "CATEGORY_NAME_TOO_LONG",

  /* -----------------------------------------------------
     PARENT
  ----------------------------------------------------- */
  CATEGORY_PARENT_NOT_FOUND: "CATEGORY_PARENT_NOT_FOUND",
  CATEGORY_PARENT_ID_INVALID: "CATEGORY_PARENT_ID_INVALID",
  CATEGORY_INVALID_PARENT: "CATEGORY_INVALID_PARENT",
  CATEGORY_PARENT_INACTIVE: "CATEGORY_PARENT_INACTIVE",
  CATEGORY_PARENT_CHANGE_NOT_ALLOWED: "CATEGORY_PARENT_CHANGE_NOT_ALLOWED",
  CATEGORY_PARENT_MISSING: "CATEGORY_PARENT_MISSING",
  CATEGORY_PARENT_DELETED: "CATEGORY_PARENT_DELETED",

  /* -----------------------------------------------------
     LEVEL / HIERARCHY
  ----------------------------------------------------- */
  CATEGORY_INVALID_LEVEL: "CATEGORY_INVALID_LEVEL",
  CATEGORY_INVALID_ACTION: "CATEGORY_INVALID_ACTION",
  CATEGORY_MAX_DEPTH_EXCEEDED: "CATEGORY_MAX_DEPTH_EXCEEDED",
  CATEGORY_HIERARCHY_CORRUPTED: "CATEGORY_HIERARCHY_CORRUPTED",
  CATEGORY_CIRCULAR_HIERARCHY: "CATEGORY_CIRCULAR_HIERARCHY",
  CATEGORY_CASCADE_TOO_LARGE: "CATEGORY_CASCADE_TOO_LARGE",
  CATEGORY_REORDER_MIXED_PARENTS: "CATEGORY_REORDER_MIXED_PARENTS",

  /* -----------------------------------------------------
     ORDER
  ----------------------------------------------------- */
  CATEGORY_ORDER_EXHAUSTED: "CATEGORY_ORDER_EXHAUSTED",
  CATEGORY_ORDER_COLUMN_MISSING: "CATEGORY_ORDER_COLUMN_MISSING",

  /* -----------------------------------------------------
     DUPLICATE
  ----------------------------------------------------- */
  CATEGORY_DUPLICATE: "CATEGORY_DUPLICATE",

  /* -----------------------------------------------------
     LOCK
  ----------------------------------------------------- */
  CATEGORY_LOCKED: "CATEGORY_LOCKED",
  CATEGORY_ALREADY_LOCKED: "CATEGORY_ALREADY_LOCKED",
  CATEGORY_ALREADY_UNLOCKED: "CATEGORY_ALREADY_UNLOCKED",
  CATEGORY_INVALID_LOCKED_STATUS: "CATEGORY_INVALID_LOCKED_STATUS",
  CATEGORY_NOT_LOCKED: "CATEGORY_NOT_LOCKED",

  /* -----------------------------------------------------
     STATUS
  ----------------------------------------------------- */
  CATEGORY_ALREADY_ACTIVE: "CATEGORY_ALREADY_ACTIVE",
  CATEGORY_ALREADY_INACTIVE: "CATEGORY_ALREADY_INACTIVE",
  CATEGORY_INACTIVE: "CATEGORY_INACTIVE",
  CATEGORY_INVALID_ACTIVE_STATUS: "CATEGORY_INVALID_ACTIVE_STATUS",
  CATEGORY_INVALID_INCLUDE_DELETED: "CATEGORY_INVALID_INCLUDE_DELETED",
  CATEGORY_INVALID_CASCADE_FLAG: "CATEGORY_INVALID_CASCADE_FLAG",
  CATEGORY_NOT_DELETED: "CATEGORY_NOT_DELETED",

  /* -----------------------------------------------------
     CHILDREN / PRODUCTS
  ----------------------------------------------------- */
  CATEGORY_HAS_CHILDREN: "CATEGORY_HAS_CHILDREN",
  CATEGORY_HAS_PRODUCTS: "CATEGORY_HAS_PRODUCTS",
  CATEGORY_PRODUCT_REQUIRED: "CATEGORY_PRODUCT_REQUIRED",

  /* -----------------------------------------------------
     PERMISSION
  ----------------------------------------------------- */
  CATEGORY_PERMISSION_DENIED: "CATEGORY_PERMISSION_DENIED",
  CATEGORY_CREATOR_REQUIRED: "CATEGORY_CREATOR_REQUIRED",

  /* -----------------------------------------------------
     DESCRIPTION
  ----------------------------------------------------- */
  CATEGORY_DESCRIPTION_TOO_LONG: "CATEGORY_DESCRIPTION_TOO_LONG",
  CATEGORY_DESCRIPTION_INVALID: "CATEGORY_DESCRIPTION_INVALID",

  /* -----------------------------------------------------
     IMAGE
  ----------------------------------------------------- */
  CATEGORY_IMAGE_INVALID: "CATEGORY_IMAGE_INVALID",
  CATEGORY_IMAGE_TOO_LARGE: "CATEGORY_IMAGE_TOO_LARGE",
  /* 🆕 alias — seller validator rev 3 references TOO_LONG
     first; aliasing preserves wire format (TOO_LARGE). */
  CATEGORY_IMAGE_TOO_LONG: "CATEGORY_IMAGE_TOO_LARGE",
  CATEGORY_IMAGE_TYPE_NOT_ALLOWED: "CATEGORY_IMAGE_TYPE_NOT_ALLOWED",
  CATEGORY_IMAGE_PROCESSING_FAILED: "CATEGORY_IMAGE_PROCESSING_FAILED",
  CATEGORY_IMAGE_UPLOAD_FAILED: "CATEGORY_IMAGE_UPLOAD_FAILED",
  CATEGORY_IMAGE_DATA_INVALID: "CATEGORY_IMAGE_DATA_INVALID",
  CATEGORY_IMAGE_FORMAT_INVALID: "CATEGORY_IMAGE_FORMAT_INVALID",
  CATEGORY_IMAGE_DIMENSIONS_INVALID: "CATEGORY_IMAGE_DIMENSIONS_INVALID",
  CATEGORY_IMAGE_DIMENSIONS_TOO_LARGE: "CATEGORY_IMAGE_DIMENSIONS_TOO_LARGE",
  CATEGORY_IMAGE_OUTPUT_TOO_LARGE: "CATEGORY_IMAGE_OUTPUT_TOO_LARGE",
  CATEGORY_IMAGE_SAVE_FAILED: "CATEGORY_IMAGE_SAVE_FAILED",

  /* -----------------------------------------------------
     DATABASE / SYSTEM
  ----------------------------------------------------- */
  CATEGORY_FOREIGN_KEY_ERROR: "CATEGORY_FOREIGN_KEY_ERROR",
  CATEGORY_DATABASE_ERROR: "CATEGORY_DATABASE_ERROR",
  CATEGORY_CONFLICT: "CATEGORY_CONFLICT",
  CATEGORY_INTERNAL_ERROR: "CATEGORY_INTERNAL_ERROR",
  CATEGORY_SERVICE_UNAVAILABLE: "CATEGORY_SERVICE_UNAVAILABLE",

  /* -----------------------------------------------------
     UPDATE PROTECTION
  ----------------------------------------------------- */
  CATEGORY_LEVEL_CHANGE_NOT_ALLOWED: "CATEGORY_LEVEL_CHANGE_NOT_ALLOWED",
  CATEGORY_LOCK_CHANGE_NOT_ALLOWED: "CATEGORY_LOCK_CHANGE_NOT_ALLOWED",
  CATEGORY_CREATOR_CHANGE_NOT_ALLOWED: "CATEGORY_CREATOR_CHANGE_NOT_ALLOWED",

  /* -----------------------------------------------------
     PRODUCT INTEGRATION
  ----------------------------------------------------- */
  CATEGORY_PRODUCT_LOCK_FAILED: "CATEGORY_PRODUCT_LOCK_FAILED",

  /* -----------------------------------------------------
     CONTROLLER FALLBACK CODES
  ----------------------------------------------------- */
  CATEGORY_LIST_FAILED: "CATEGORY_LIST_FAILED",
  CATEGORY_CREATE_FAILED: "CATEGORY_CREATE_FAILED",
  CATEGORY_UPDATE_FAILED: "CATEGORY_UPDATE_FAILED",
  CATEGORY_DELETE_FAILED: "CATEGORY_DELETE_FAILED",
  CATEGORY_RESTORE_FAILED: "CATEGORY_RESTORE_FAILED",
  CATEGORY_REORDER_FAILED: "CATEGORY_REORDER_FAILED",
  CATEGORY_HARD_DELETE_FAILED: "CATEGORY_HARD_DELETE_FAILED",
  CATEGORY_LOCK_FAILED: "CATEGORY_LOCK_FAILED",
  CATEGORY_UNLOCK_FAILED: "CATEGORY_UNLOCK_FAILED",
  CATEGORY_ACTIVATE_FAILED: "CATEGORY_ACTIVATE_FAILED",
  CATEGORY_DEACTIVATE_FAILED: "CATEGORY_DEACTIVATE_FAILED",
  CATEGORY_BULK_RESTORE_FAILED: "CATEGORY_BULK_RESTORE_FAILED",
});

/* =========================================================
   IMAGE PIPELINE ERROR CODES
========================================================= */

const CATEGORY_IMAGE_ERROR_CODES = deepFreeze(
  new Set([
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
  ])
);

/* =========================================================
   CATEGORY SUCCESS CODES
========================================================= */

const CATEGORY_SUCCESS_CODES = deepFreeze({
  /* CREATE */
  CATEGORY_CREATED: "CATEGORY_CREATED",

  /* READ */
  CATEGORY_FETCHED: "CATEGORY_FETCHED",
  CATEGORIES_FETCHED: "CATEGORIES_FETCHED",
  CATEGORY_CHILDREN_FETCHED: "CATEGORY_CHILDREN_FETCHED",
  CATEGORY_HIERARCHY_FETCHED: "CATEGORY_HIERARCHY_FETCHED",
  CATEGORY_PATH_FETCHED: "CATEGORY_PATH_FETCHED",
  CATEGORY_STATS_FETCHED: "CATEGORY_STATS_FETCHED",

  /* UPDATE */
  CATEGORY_UPDATED: "CATEGORY_UPDATED",
  CATEGORY_STATUS_UPDATED: "CATEGORY_STATUS_UPDATED",

  /* DELETE / RESTORE */
  CATEGORY_DELETED: "CATEGORY_DELETED",
  CATEGORY_RESTORED: "CATEGORY_RESTORED",
  CATEGORY_BULK_RESTORED: "CATEGORY_BULK_RESTORED",
  CATEGORY_HARD_DELETED: "CATEGORY_HARD_DELETED",

  /* LOCK */
  CATEGORY_LOCKED: "CATEGORY_LOCKED",
  CATEGORY_UNLOCKED: "CATEGORY_UNLOCKED",
  CATEGORY_HIERARCHY_LOCKED: "CATEGORY_HIERARCHY_LOCKED",
  CATEGORY_HIERARCHY_UNLOCKED: "CATEGORY_HIERARCHY_UNLOCKED",

  /* STATUS */
  CATEGORY_ACTIVATED: "CATEGORY_ACTIVATED",
  CATEGORY_DEACTIVATED: "CATEGORY_DEACTIVATED",
});

/* =========================================================
   IMAGE CONFIGURATION
========================================================= */

const CATEGORY_IMAGE_CONFIG = deepFreeze({
  MAX_FILE_SIZE_BYTES: 5 * 1024 * 1024,
  MAX_OUTPUT_SIZE_BYTES: 2 * 1024 * 1024,
  MAX_WIDTH: 1200,
  MAX_HEIGHT: 1200,
  MAX_INPUT_PIXELS: 25_000_000,
  WEBP_QUALITY: 80,
  WEBP_EFFORT: 4,
  MAX_FIELDS: 20,
  MAX_FIELD_SIZE_BYTES: 100 * 1024,
  MAX_PARTS: 25,
  PUBLIC_URL_PREFIX: "/uploads/categories",
  UPLOAD_SUBDIRECTORY: "uploads/categories",
  FILENAME_PREFIX: "category-",
  ALLOWED_MIME_TYPES: deepFreeze([
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
    "image/gif",
  ]),
  ALLOWED_FORMATS: deepFreeze([
    "jpeg",
    "png",
    "webp",
    "gif",
  ]),
  OUTPUT_FORMAT: "webp",
  OUTPUT_EXTENSION: ".webp",
});

/* =========================================================
   SEARCH CONFIGURATION
========================================================= */

const CATEGORY_SEARCH_CONFIG = deepFreeze({
  DEFAULT_LIMIT: 50,
  MAX_LIMIT: 100,
  MIN_SEARCH_LENGTH: 1,
});

/* =========================================================
   SORT CONFIGURATION
========================================================= */

const CATEGORY_SORT_CONFIG = deepFreeze({
  DEFAULT_FIELD: "name",
  DEFAULT_DIRECTION: "ASC",
  ALLOWED_FIELDS: deepFreeze([
    "id",
    "name",
    "level",
    "order",
    "createdAt",
    "updatedAt",
  ]),
  ALLOWED_DIRECTIONS: deepFreeze([
    "ASC",
    "DESC",
  ]),
});

/* =========================================================
   BUSINESS RULES
========================================================= */

const CATEGORY_RULES = deepFreeze({
  NEW_CATEGORY_LOCKED: false,
  NEW_CATEGORY_ACTIVE: true,
  SELLER_OWNERSHIP_REQUIRED: true,
  SELLER_LOCK_PROTECTION: true,
  ADMIN_LOCK_BYPASS: true,
  PREVENT_DELETE_WITH_CHILDREN: true,
  CALCULATE_LEVEL_SERVER_SIDE: true,
  PREVENT_PARENT_CHANGE_ON_UPDATE: true,
  PREVENT_LEVEL_CHANGE_ON_UPDATE: true,
  PREVENT_DIRECT_LOCK_CHANGE: true,
  PREVENT_CREATOR_CHANGE: true,
  LOCK_COMPLETE_HIERARCHY_ON_PRODUCT: true,
  USE_PARANOID_SOFT_DELETE: true,
});

/* =========================================================
   API FIELD NAMES
========================================================= */

const CATEGORY_FIELDS = deepFreeze({
  ID: "id",
  NAME: "name",
  DESCRIPTION: "description",
  IMAGE: "image",
  LEVEL: "level",
  ORDER: "order",
  PARENT_ID: "parentId",
  CREATED_BY: "createdBy",
  UPDATED_BY: "updatedBy",
  IS_LOCKED: "isLocked",
  LOCKED_BY: "lockedBy",
  LOCKED_AT: "lockedAt",
  IS_ACTIVE: "isActive",
  CREATED_AT: "createdAt",
  UPDATED_AT: "updatedAt",
  DELETED_AT: "deletedAt",
});

const CATEGORY_IMAGE_FIELD_NAME = "image";

/* =========================================================
   LEVEL HELPERS
========================================================= */

const isValidCategoryLevel = (level) => {
  if (level === null || level === undefined || level === "") {
    return false;
  }
  if (typeof level === "boolean") {
    return false;
  }
  const numericLevel = Number(level);
  return (
    Number.isInteger(numericLevel) &&
    numericLevel >= CATEGORY_LEVELS.CATEGORY &&
    numericLevel <= CATEGORY_MAX_LEVEL
  );
};

const isValidCategoryOrder = (order) => {
  if (order === null || order === undefined || order === "") {
    return false;
  }
  if (typeof order === "boolean") {
    return false;
  }
  const numericOrder = Number(order);
  return (
    Number.isInteger(numericOrder) &&
    numericOrder >= 0 &&
    numericOrder <= CATEGORY_MAX_ORDER
  );
};

const isRootCategoryLevel = (level) => {
  return Number(level) === CATEGORY_LEVELS.CATEGORY;
};

const isSubcategoryLevel = (level) => {
  return Number(level) === CATEGORY_LEVELS.SUBCATEGORY;
};

const isSubSubcategoryLevel = (level) => {
  return Number(level) === CATEGORY_LEVELS.SUB_SUBCATEGORY;
};

const getCategoryLevelLabel = (level) => {
  const numeric = Number(level);
  return CATEGORY_LEVEL_LABELS[numeric] || CATEGORY_LEVEL_LABELS[0];
};

const getCategoryLevelDisplayName = (level) => {
  const numeric = Number(level);
  return (
    CATEGORY_LEVEL_DISPLAY_NAMES[numeric] ||
    CATEGORY_LEVEL_DISPLAY_NAMES[0]
  );
};

const getNextCategoryLevel = (parentLevel) => {
  const numericParentLevel = Number(parentLevel);
  if (!Number.isInteger(numericParentLevel)) return null;
  if (
    numericParentLevel < CATEGORY_LEVELS.CATEGORY ||
    numericParentLevel >= CATEGORY_MAX_LEVEL
  ) {
    return null;
  }
  return numericParentLevel + 1;
};

/* =========================================================
   BOOT ASSERTIONS
========================================================= */

/* 1. RegExp constants must not carry the `g` flag — it
   makes .test() stateful across calls. */
if (CATEGORY_NAME_REGEX.global) {
  throw new Error(
    "[categoryConstants] CATEGORY_NAME_REGEX must not use the `g` flag."
  );
}

if (CATEGORY_UUID_REGEX.global) {
  throw new Error(
    "[categoryConstants] CATEGORY_UUID_REGEX must not use the `g` flag."
  );
}

if (CATEGORY_UUID_V4_REGEX.global) {
  throw new Error(
    "[categoryConstants] CATEGORY_UUID_V4_REGEX must not use the `g` flag."
  );
}

/* 2. Every socket event value must be present in
   ALLOWED_CATEGORY_SOCKET_EVENTS. */
for (const [key, eventName] of Object.entries(CATEGORY_SOCKET_EVENTS)) {
  if (!ALLOWED_CATEGORY_SOCKET_EVENTS.has(eventName)) {
    throw new Error(
      `[categoryConstants] CATEGORY_SOCKET_EVENTS.${key} = "${eventName}" is not present in ALLOWED_CATEGORY_SOCKET_EVENTS.`
    );
  }
}

/* 3. 🆕 Socket event values must be unique. Two events
   with the same value would silently coalesce in the
   Set above and dispatch ambiguously. */
{
  const socketEventValues = Object.values(CATEGORY_SOCKET_EVENTS);
  const uniqueSocketEventValues = new Set(socketEventValues);
  if (uniqueSocketEventValues.size !== socketEventValues.length) {
    const seen = new Set();
    const duplicates = [];
    for (const v of socketEventValues) {
      if (seen.has(v)) {
        if (!duplicates.includes(v)) duplicates.push(v);
      } else {
        seen.add(v);
      }
    }
    throw new Error(
      `[categoryConstants] Duplicate socket event values detected: ${duplicates.join(", ")}.`
    );
  }
}

/* 4. Every value in CATEGORY_IMAGE_ERROR_CODES should
   also be a key in CATEGORY_ERROR_CODES. Vendor/legacy
   codes live only in the image set — warn, do not throw. */
for (const imageErr of CATEGORY_IMAGE_ERROR_CODES) {
  if (!Object.prototype.hasOwnProperty.call(CATEGORY_ERROR_CODES, imageErr)) {
    // eslint-disable-next-line no-console
    console.warn(
      `[categoryConstants] CATEGORY_IMAGE_ERROR_CODES contains "${imageErr}" which is not in CATEGORY_ERROR_CODES.`
    );
  }
}

/* 5. 🆕 CATEGORY_ADMIN_ACTIONS must be a superset of
   CATEGORY_MODERATOR_ACTIONS. Prevents the two action
   lists from drifting apart. */
for (const action of CATEGORY_MODERATOR_ACTIONS) {
  if (!CATEGORY_ADMIN_ACTIONS.includes(action)) {
    throw new Error(
      `[categoryConstants] CATEGORY_MODERATOR_ACTIONS includes "${action}" but CATEGORY_ADMIN_ACTIONS does not. The admin action list must be a superset.`
    );
  }
}

/* =========================================================
   TEST HELPERS
========================================================= */

function _resetForTests() {
  return true;
}

/* =========================================================
   EXPORT
========================================================= */

module.exports = {
  /* Levels */
  CATEGORY_LEVELS,
  CATEGORY_MAX_LEVEL,
  CATEGORY_MAX_DEPTH,
  CATEGORY_MAX_ANCESTORS,

  /* Name / Description */
  CATEGORY_NAME_MIN_LENGTH,
  CATEGORY_NAME_MAX_LENGTH,
  CATEGORY_NAME_REGEX,

  /* UUIDs */
  CATEGORY_UUID_REGEX,
  CATEGORY_UUID_V4_REGEX,

  CATEGORY_DESCRIPTION_MAX_LENGTH,

  /* Order */
  CATEGORY_MAX_ORDER,

  /* Image */
  CATEGORY_IMAGE_MAX_LENGTH,
  CATEGORY_IMAGE_CONFIG,
  CATEGORY_IMAGE_FIELD_NAME,

  /* Display */
  CATEGORY_LEVEL_NAMES,
  CATEGORY_LEVEL_DISPLAY_NAMES,
  CATEGORY_LEVEL_LABELS,

  /* State */
  CATEGORY_LOCK_STATES,
  CATEGORY_DEFAULTS,
  CATEGORY_STATUS,

  /* Permissions / roles / actions */
  CATEGORY_PERMISSIONS,
  CATEGORY_MODERATOR_ROLES,
  CATEGORY_ADMIN_ROLES,
  CATEGORY_MODERATOR_ACTIONS,
  CATEGORY_ADMIN_ACTIONS,

  /* Field allowlists / forbidden lists */
  CATEGORY_CREATE_ALLOWED_FIELDS,
  CATEGORY_UPDATE_ALLOWED_FIELDS,
  CATEGORY_CREATE_FORBIDDEN_FIELDS,
  CATEGORY_UPDATE_FORBIDDEN_FIELDS,

  /* Socket */
  CATEGORY_SOCKET_EVENTS,
  ALLOWED_CATEGORY_SOCKET_EVENTS,

  /* Business rules */
  CATEGORY_RULES,

  /* API fields */
  CATEGORY_FIELDS,

  /* Search / sort */
  CATEGORY_SEARCH_CONFIG,
  CATEGORY_SORT_CONFIG,

  /* Errors / success / image error set */
  CATEGORY_ERROR_CODES,
  CATEGORY_SUCCESS_CODES,
  CATEGORY_IMAGE_ERROR_CODES,

  /* Helpers */
  isValidCategoryLevel,
  isValidCategoryOrder,
  isRootCategoryLevel,
  isSubcategoryLevel,
  isSubSubcategoryLevel,
  getCategoryLevelLabel,
  getCategoryLevelDisplayName,
  getNextCategoryLevel,

  /* Test hook */
  _resetForTests,
};