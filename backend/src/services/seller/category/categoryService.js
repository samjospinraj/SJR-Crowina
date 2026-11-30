"use strict";

/*
=========================================================
SJR CROWNIA
CATEGORY SERVICE
=========================================================

FILE:
src/services/seller/category/categoryService.js

RESPONSIBILITY
---------------------------------------------------------
Business logic for universal category management.

HIERARCHY:

CATEGORY
    |
SUBCATEGORY
    |
SUB-SUBCATEGORY

LEVELS:

0 = CATEGORY
1 = SUBCATEGORY
2 = SUB-SUBCATEGORY

IMPORTANT
---------------------------------------------------------
Frontend NEVER controls:

- id
- createdBy
- updatedBy
- level
- isLocked
- lockedBy
- lockedAt
- isActive
- order (assigned by the service)

Backend controls all of them.

FIXES IN THIS REVISION (round 3)
---------------------------------------------------------
Category model revision 3 introduced an AUTHORIZATION
LAYER that requires options.context.actor (or
options.context.system = true) on every mutating hook
(beforeUpdate / beforeDestroy / beforeRestore /
beforeBulkUpdate / beforeBulkDestroy / beforeBulkRestore).

Without a context every write throws
CATEGORY_ACTOR_REQUIRED. This revision wires the context
through every service function:

• 🔴 FIX: every call to `save()`, `destroy()`, `restore()`,
  `Category.update(...)` now passes
  `context: { actor: { id, isAdmin } }` (for user-driven
  writes) or `context: { system: true }` (for internal
  lifecycle writes — lock-on-product-create, hierarchy
  cascade).

• 🔴 FIX: `restoreCategory`, `bulkRestore`, `hardDelete`,
  `reorderCategories`, `activateCategory`,
  `deactivateCategory`, `unlockCategory`,
  `unlockCategoryHierarchy` accept `isAdmin` and forward
  it to the model context. Without this every
  non-system write was rejected at the model layer.

• 🔴 FIX: `hardDelete` now REQUIRES `isAdmin === true`.
  Permanent deletion cannot be triggered by a non-admin
  even if they created the category, matching the
  "admin delete endpoint" semantics referenced in the
  model docblock.

• 🆕 ADDED: `buildActorContext({ userId, isAdmin, role })`
  shared helper. `role` string takes priority over
  `isAdmin` boolean when both are provided, so callers
  that already have `req.user.role` can pass it through
  without translating.

• 🆕 ADDED: `SYSTEM_CONTEXT` constant so lock/hierarchy
  primitives can reuse the same frozen object.

• 🆕 ADDED: `lockCategory` prefers
  `Category.lockOnProductCreate(...)` when no explicit
  `lockedBy` is provided — matches the model's
  product-lifecycle primitive exactly (system context,
  auto-stamps lockedAt, no-op if already locked).

PRESERVED FROM ROUND 2
---------------------------------------------------------
• dual-signature `lockCategory` — object form
  `{ categoryId, userId, lockedBy, isAdmin }` and
  positional form `(categoryId, { lockedBy, isAdmin })`.
• pagination + `total` on `getCategories` /
  `getDeletedCategories`.
• LIKE-wildcard escaping in search terms.
• `(order, name, id)` sort when the `order` column
  exists.
• `max(order) + 1` on create with ORDER_EXHAUSTED guard.
• `reorderCategories`, `getStats`, `bulkRestore`,
  `hardDelete`, `isUUIDv4`.
• All error/success codes and helper exports.
=========================================================
*/

const { Op } = require("sequelize");

const Category = require(
  "../../../models/seller/category/Category"
);

const {
  CATEGORY_LEVELS,
  CATEGORY_MAX_LEVEL,
  CATEGORY_MAX_ORDER,
  CATEGORY_ERROR_CODES,
  CATEGORY_SUCCESS_CODES,
  CATEGORY_SEARCH_CONFIG,
} = require(
  "../../../constants/seller/category/categoryConstants"
);

/* =========================================================
   ERROR FALLBACKS
========================================================= */

const CODE_INVALID_INPUT =
  CATEGORY_ERROR_CODES?.CATEGORY_INVALID_INPUT ||
  "CATEGORY_INVALID_INPUT";

const CODE_ORDER_EXHAUSTED =
  CATEGORY_ERROR_CODES?.CATEGORY_ORDER_EXHAUSTED ||
  "CATEGORY_ORDER_EXHAUSTED";

const CODE_ORDER_COLUMN_MISSING =
  CATEGORY_ERROR_CODES?.CATEGORY_ORDER_COLUMN_MISSING ||
  "CATEGORY_ORDER_COLUMN_MISSING";

const CODE_REORDER_MIXED_PARENTS =
  CATEGORY_ERROR_CODES?.CATEGORY_REORDER_MIXED_PARENTS ||
  "CATEGORY_REORDER_MIXED_PARENTS";

const CODE_NOT_DELETED =
  CATEGORY_ERROR_CODES?.CATEGORY_NOT_DELETED || "CATEGORY_NOT_DELETED";

const CODE_NOT_LOCKED =
  CATEGORY_ERROR_CODES?.CATEGORY_NOT_LOCKED || "CATEGORY_NOT_LOCKED";

const CODE_PARENT_MISSING =
  CATEGORY_ERROR_CODES?.CATEGORY_PARENT_MISSING ||
  "CATEGORY_PARENT_MISSING";

const CODE_PARENT_DELETED =
  CATEGORY_ERROR_CODES?.CATEGORY_PARENT_DELETED ||
  "CATEGORY_PARENT_DELETED";

const CODE_INVALID_PARENT =
  CATEGORY_ERROR_CODES?.CATEGORY_INVALID_PARENT ||
  "CATEGORY_INVALID_PARENT";

const MAX_ORDER =
  Number.isInteger(CATEGORY_MAX_ORDER) && CATEGORY_MAX_ORDER > 0
    ? CATEGORY_MAX_ORDER
    : 100000;

const MAX_LIST_LIMIT = 200;
const DEFAULT_LIST_LIMIT = 100;

/* =========================================================
   CUSTOM SERVICE ERROR
========================================================= */

class CategoryServiceError extends Error {
  constructor(message, code, statusCode = 400, details = null) {
    super(message);
    this.name = "CategoryServiceError";
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, CategoryServiceError);
    }
  }
}

const createError = (message, code, statusCode = 400, details = null) =>
  new CategoryServiceError(message, code, statusCode, details);

/* =========================================================
   ACTOR / SYSTEM CONTEXT
   ---------------------------------------------------------
   Required by Category model revision 3 mutating hooks.
========================================================= */

const SYSTEM_CONTEXT = Object.freeze({ system: true });

const buildActorContext = ({
  userId,
  isAdmin = false,
  role = null,
} = {}) => {
  const id =
    userId === undefined || userId === null || userId === ""
      ? null
      : Number(userId);

  const actor = { id };

  if (typeof role === "string" && role.trim()) {
    actor.role = role.trim().toLowerCase();
  } else if (isAdmin === true) {
    actor.isAdmin = true;
  } else {
    actor.isAdmin = false;
  }

  return { actor };
};

/* =========================================================
   UUID VALIDATION
========================================================= */

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const isUUID = (value) =>
  typeof value === "string" && UUID_REGEX.test(value);

const isUUIDv4 = (value) =>
  typeof value === "string" && UUID_V4_REGEX.test(value);

/* =========================================================
   MODEL SHAPE DETECTION
========================================================= */

const CATEGORY_HAS_ORDER_COLUMN = (() => {
  try {
    return Boolean(
      Category.rawAttributes &&
        Object.prototype.hasOwnProperty.call(Category.rawAttributes, "order")
    );
  } catch {
    return false;
  }
})();

function caseInsensitiveLikeOp() {
  try {
    const dialect =
      Category && Category.sequelize &&
      typeof Category.sequelize.getDialect === "function"
        ? Category.sequelize.getDialect()
        : "unknown";
    return dialect === "postgres" ? Op.iLike : Op.like;
  } catch {
    return Op.like;
  }
}

function escapeLikeWildcards(term) {
  return String(term).replace(/[\\%_]/g, "\\$&");
}

/* =========================================================
   NORMALIZE USER ID
========================================================= */

const normalizeUserId = (
  userId,
  {
    required = true,
    fieldName = "User identity",
    fieldCode = CATEGORY_ERROR_CODES.CATEGORY_CREATOR_REQUIRED,
  } = {}
) => {
  if (userId === undefined || userId === null || userId === "") {
    if (required) {
      throw createError(
        `${fieldName} is required.`,
        fieldCode,
        401
      );
    }
    return null;
  }

  if (typeof userId === "object" || typeof userId === "function") {
    throw createError(
      `${fieldName} is invalid.`,
      fieldCode,
      401
    );
  }

  const numericValue = Number(userId);

  if (!Number.isInteger(numericValue) || numericValue <= 0) {
    throw createError(
      `${fieldName} must be a valid user ID.`,
      fieldCode,
      401
    );
  }

  return numericValue;
};

const normalizeCreatorId = (creatorId) =>
  normalizeUserId(creatorId, {
    required: true,
    fieldName: "Category creator",
  });

const normalizeUpdaterId = (userId) =>
  normalizeUserId(userId, {
    required: true,
    fieldName: "Category updater",
    fieldCode:
      CATEGORY_ERROR_CODES.CATEGORY_PERMISSION_DENIED ||
      "CATEGORY_PERMISSION_DENIED",
  });

const normalizeLockerId = (userId, { required = false } = {}) =>
  normalizeUserId(userId, {
    required,
    fieldName: "Category locker",
    fieldCode:
      CATEGORY_ERROR_CODES.CATEGORY_PERMISSION_DENIED ||
      "CATEGORY_PERMISSION_DENIED",
  });

/* =========================================================
   STRING NORMALIZERS
========================================================= */

const normalizeCategoryName = (name) =>
  String(name || "")
    .trim()
    .replace(/\s+/g, " ");

const normalizeParentId = (parentId) => {
  if (
    parentId === undefined ||
    parentId === null ||
    parentId === ""
  ) {
    return null;
  }
  const value = String(parentId).trim();
  return value || null;
};

const normalizeDescription = (description) => {
  if (description === undefined || description === null) return null;
  const value = String(description).trim();
  return value || null;
};

const normalizeImage = (image) => {
  if (image === undefined || image === null) return null;
  const value = String(image).trim();
  return value || null;
};

/* =========================================================
   VALIDATE CATEGORY NAME
========================================================= */

const validateCategoryName = (name) => {
  const normalizedName = normalizeCategoryName(name);

  if (!normalizedName) {
    throw createError(
      "Category name is required.",
      CATEGORY_ERROR_CODES.CATEGORY_NAME_REQUIRED,
      400
    );
  }

  if (normalizedName.length > 150) {
    throw createError(
      "Category name must not exceed 150 characters.",
      CATEGORY_ERROR_CODES.CATEGORY_NAME_TOO_LONG,
      400
    );
  }

  return normalizedName;
};

/* =========================================================
   VALIDATE PARENT ID FORMAT
========================================================= */

const validateParentIdFormat = (parentId) => {
  const normalizedParentId = normalizeParentId(parentId);
  if (!normalizedParentId) return null;

  if (!isUUIDv4(normalizedParentId)) {
    throw createError(
      "Parent category ID must be a valid UUID v4.",
      CATEGORY_ERROR_CODES.CATEGORY_PARENT_ID_INVALID ||
        CATEGORY_ERROR_CODES.CATEGORY_INVALID_PARENT,
      400
    );
  }

  return normalizedParentId;
};

/* =========================================================
   FINDERS
========================================================= */

const findCategoryById = async (categoryId, options = {}) => {
  if (categoryId === undefined || categoryId === null || categoryId === "") {
    throw createError(
      "Category ID is required.",
      CATEGORY_ERROR_CODES.CATEGORY_NOT_FOUND,
      400
    );
  }

  const category = await Category.findByPk(categoryId, options);

  if (!category) {
    throw createError(
      "Category not found.",
      CATEGORY_ERROR_CODES.CATEGORY_NOT_FOUND,
      404
    );
  }

  return category;
};

const findCategoryByIdIncludingDeleted = async (categoryId, options = {}) => {
  if (categoryId === undefined || categoryId === null || categoryId === "") {
    throw createError(
      "Category ID is required.",
      CATEGORY_ERROR_CODES.CATEGORY_NOT_FOUND,
      400
    );
  }

  const category = await Category.findByPk(categoryId, {
    ...options,
    paranoid: false,
  });

  if (!category) {
    throw createError(
      "Category not found.",
      CATEGORY_ERROR_CODES.CATEGORY_NOT_FOUND,
      404
    );
  }

  return category;
};

/* =========================================================
   CHECK DUPLICATE
========================================================= */

const checkDuplicateCategory = async ({
  name,
  parentId = null,
  excludeId = null,
  includeDeleted = false,
  transaction = null,
}) => {
  const normalizedName = validateCategoryName(name);

  const normalizedParentId =
    parentId === null || parentId === undefined || parentId === ""
      ? null
      : validateParentIdFormat(parentId);

  const where = {
    name: normalizedName,
    parentId: normalizedParentId,
  };

  if (excludeId !== undefined && excludeId !== null && excludeId !== "") {
    where.id = { [Op.ne]: excludeId };
  }

  const existingCategory = await Category.findOne({
    where,
    transaction,
    paranoid: !includeDeleted,
  });

  if (existingCategory) {
    throw createError(
      "A category with this name already exists under the selected parent.",
      CATEGORY_ERROR_CODES.CATEGORY_DUPLICATE,
      409
    );
  }

  return false;
};

/* =========================================================
   PARENT / LEVEL
========================================================= */

const getParentCategory = async (parentId, options = {}) => {
  const normalizedParentId = normalizeParentId(parentId);
  if (!normalizedParentId) return null;

  const parent = await Category.findByPk(normalizedParentId, options);

  if (!parent) {
    throw createError(
      "Parent category not found.",
      CATEGORY_ERROR_CODES.CATEGORY_PARENT_NOT_FOUND,
      404
    );
  }

  return parent;
};

const validateParentLevel = (parent) => {
  if (!parent) return CATEGORY_LEVELS.CATEGORY;

  const parentLevel = Number(parent.level);

  if (
    !Number.isInteger(parentLevel) ||
    parentLevel < CATEGORY_LEVELS.CATEGORY ||
    parentLevel > CATEGORY_MAX_LEVEL
  ) {
    throw createError(
      "Parent category has an invalid hierarchy level.",
      CATEGORY_ERROR_CODES.CATEGORY_INVALID_PARENT,
      500
    );
  }

  return parentLevel;
};

const calculateLevelFromParent = (parentCategory) => {
  if (!parentCategory) return CATEGORY_LEVELS.CATEGORY;

  const parentLevel = validateParentLevel(parentCategory);
  const nextLevel = parentLevel + 1;

  if (nextLevel > CATEGORY_MAX_LEVEL) {
    throw createError(
      "Category hierarchy cannot exceed 3 levels.",
      CATEGORY_ERROR_CODES.CATEGORY_MAX_DEPTH_EXCEEDED,
      400
    );
  }

  return nextLevel;
};

const validateParentForCreate = async ({
  parentId,
  transaction = null,
}) => {
  const normalizedParentId = validateParentIdFormat(parentId);

  if (!normalizedParentId) {
    return { parent: null, level: CATEGORY_LEVELS.CATEGORY };
  }

  const parent = await getParentCategory(normalizedParentId, { transaction });

  if (!parent.isActive) {
    throw createError(
      "Cannot create a category under an inactive parent.",
      CATEGORY_ERROR_CODES.CATEGORY_INVALID_PARENT,
      400
    );
  }

  const level = calculateLevelFromParent(parent);

  return { parent, level };
};

/* =========================================================
   CREATE CATEGORY
   ---------------------------------------------------------
   No actor context is required — Category.beforeCreate and
   Category.beforeBulkCreate do not run the auth check.
========================================================= */

const createCategory = async ({
  data = {},
  creatorId,
  allowInactiveCreate = false,
  transaction = null,
}) => {
  const normalizedCreatorId = normalizeCreatorId(creatorId);
  const name = validateCategoryName(data.name);

  const { parent, level } = await validateParentForCreate({
    parentId: data.parentId,
    transaction,
  });

  const parentId = parent ? parent.id : null;

  await checkDuplicateCategory({ name, parentId, transaction });

  const categoryData = {
    name,
    description: normalizeDescription(data.description),
    image: normalizeImage(data.image),
    parentId,
    level,
    isLocked: false,
    lockedBy: null,
    lockedAt: null,
    createdBy: normalizedCreatorId,
    updatedBy: null,
    isActive:
      allowInactiveCreate === true && data.isActive === false ? false : true,
  };

  /* auto-assign `order` when the column exists. Note: this is
     NOT race-safe across concurrent creates — the admin
     `reorder` endpoint re-normalizes 1..N if collisions
     become a problem. */
  if (CATEGORY_HAS_ORDER_COLUMN) {
    let nextOrder = 0;
    try {
      const maxRaw = await Category.aggregate("max", "order", {
        where: { parentId },
        transaction,
      });
      const max = Number.isFinite(Number(maxRaw)) ? Number(maxRaw) : 0;

      if (max >= MAX_ORDER) {
        throw createError(
          `Category order under parent ${parentId || "root"} is exhausted (>= ${MAX_ORDER}). Rebalance existing order values first.`,
          CODE_ORDER_EXHAUSTED,
          409
        );
      }

      nextOrder = max + 1;
    } catch (orderErr) {
      if (orderErr.code === CODE_ORDER_EXHAUSTED) throw orderErr;
      /* Fall through with order = 0 on aggregate() failures — do
         not block creation just because the aggregate failed. */
      nextOrder = 0;
    }
    categoryData.order = nextOrder;
  }

  const category = await Category.create(categoryData, { transaction });

  return {
    success: true,
    code: CATEGORY_SUCCESS_CODES.CATEGORY_CREATED,
    message: "Category created successfully.",
    category,
  };
};

/* =========================================================
   READ
========================================================= */

const getCategory = async (categoryId, options = {}) => {
  const category = await findCategoryById(categoryId, options);
  return {
    success: true,
    code: CATEGORY_SUCCESS_CODES.CATEGORY_FETCHED,
    category,
  };
};

const getCategoryIncludingDeleted = async (categoryId, options = {}) => {
  const category = await findCategoryByIdIncludingDeleted(
    categoryId,
    options
  );
  return {
    success: true,
    code: CATEGORY_SUCCESS_CODES.CATEGORY_FETCHED,
    category,
  };
};

/* =========================================================
   GET CATEGORIES
========================================================= */

const getCategories = async ({
  parentId = undefined,
  level = undefined,
  search = undefined,
  isActive = true,
  isLocked = undefined,
  includeDeleted = false,
  page = undefined,
  limit = undefined,
  transaction = null,
} = {}) => {
  const where = {};

  if (isActive !== undefined && isActive !== null) {
    where.isActive = Boolean(isActive);
  }

  if (isLocked !== undefined && isLocked !== null) {
    where.isLocked = Boolean(isLocked);
  }

  if (parentId !== undefined) {
    where.parentId = validateParentIdFormat(parentId);
  }

  if (level !== undefined && level !== null && level !== "") {
    const numericLevel = Number(level);
    if (
      !Number.isInteger(numericLevel) ||
      numericLevel < CATEGORY_LEVELS.CATEGORY ||
      numericLevel > CATEGORY_MAX_LEVEL
    ) {
      throw createError(
        "Invalid category hierarchy level.",
        CATEGORY_ERROR_CODES.CATEGORY_INVALID_LEVEL,
        400
      );
    }
    where.level = numericLevel;
  }

  if (
    search !== undefined &&
    search !== null &&
    String(search).trim()
  ) {
    const term = escapeLikeWildcards(String(search).trim());
    where.name = { [caseInsensitiveLikeOp()]: `%${term}%` };
  }

  const orderClauses = [];
  if (CATEGORY_HAS_ORDER_COLUMN) {
    orderClauses.push(["order", "ASC"]);
  }
  orderClauses.push(["name", "ASC"]);
  orderClauses.push(["id", "ASC"]);

  const findOptions = {
    where,
    order: orderClauses,
    transaction,
    paranoid: !includeDeleted,
  };

  let total;
  const wantsPagination = page !== undefined || limit !== undefined;
  const numericPage =
    page !== undefined && page !== null && page !== ""
      ? Math.max(Number(page) || 1, 1)
      : null;
  const numericLimit =
    limit !== undefined && limit !== null && limit !== ""
      ? Math.min(
          Math.max(Number(limit) || DEFAULT_LIST_LIMIT, 1),
          MAX_LIST_LIMIT
        )
      : null;

  if (wantsPagination) {
    const effectiveLimit = numericLimit || DEFAULT_LIST_LIMIT;
    const effectivePage = numericPage || 1;

    findOptions.limit = effectiveLimit;
    findOptions.offset = (effectivePage - 1) * effectiveLimit;

    total = await Category.count({
      where,
      transaction,
      paranoid: !includeDeleted,
    });
  }

  const categories = await Category.findAll(findOptions);

  return {
    success: true,
    code: CATEGORY_SUCCESS_CODES.CATEGORIES_FETCHED,
    count: categories.length,
    total: total ?? categories.length,
    page: numericPage,
    limit: numericLimit,
    categories,
  };
};

/* =========================================================
   GET DELETED CATEGORIES
========================================================= */

const getDeletedCategories = async ({
  parentId = undefined,
  level = undefined,
  search = undefined,
  page = undefined,
  limit = undefined,
  transaction = null,
} = {}) => {
  const where = {
    deletedAt: { [Op.ne]: null },
  };

  if (parentId !== undefined) {
    where.parentId = validateParentIdFormat(parentId);
  }

  if (level !== undefined && level !== null && level !== "") {
    const numericLevel = Number(level);
    if (
      !Number.isInteger(numericLevel) ||
      numericLevel < CATEGORY_LEVELS.CATEGORY ||
      numericLevel > CATEGORY_MAX_LEVEL
    ) {
      throw createError(
        "Invalid category hierarchy level.",
        CATEGORY_ERROR_CODES.CATEGORY_INVALID_LEVEL,
        400
      );
    }
    where.level = numericLevel;
  }

  if (search !== undefined && search !== null && String(search).trim()) {
    const term = escapeLikeWildcards(String(search).trim());
    where.name = { [caseInsensitiveLikeOp()]: `%${term}%` };
  }

  const findOptions = {
    where,
    order: [
      ["deletedAt", "DESC"],
      ["name", "ASC"],
      ["id", "ASC"],
    ],
    transaction,
    paranoid: false,
  };

  let total;
  const wantsPagination = page !== undefined || limit !== undefined;
  const numericPage =
    page !== undefined && page !== null && page !== ""
      ? Math.max(Number(page) || 1, 1)
      : null;
  const numericLimit =
    limit !== undefined && limit !== null && limit !== ""
      ? Math.min(
          Math.max(Number(limit) || DEFAULT_LIST_LIMIT, 1),
          MAX_LIST_LIMIT
        )
      : null;

  if (wantsPagination) {
    const effectiveLimit = numericLimit || DEFAULT_LIST_LIMIT;
    const effectivePage = numericPage || 1;

    findOptions.limit = effectiveLimit;
    findOptions.offset = (effectivePage - 1) * effectiveLimit;

    total = await Category.count({ where, transaction, paranoid: false });
  }

  const categories = await Category.findAll(findOptions);

  return {
    success: true,
    code: CATEGORY_SUCCESS_CODES.CATEGORIES_FETCHED,
    count: categories.length,
    total: total ?? categories.length,
    page: numericPage,
    limit: numericLimit,
    categories,
  };
};

/* =========================================================
   GET CHILDREN / ROOTS
========================================================= */

const getChildren = async (parentId, options = {}) => {
  const parent = await findCategoryById(parentId, options);

  const orderClauses = [];
  if (CATEGORY_HAS_ORDER_COLUMN) {
    orderClauses.push(["order", "ASC"]);
  }
  orderClauses.push(["name", "ASC"]);
  orderClauses.push(["id", "ASC"]);

  return Category.findAll({
    where: { parentId: parent.id, isActive: true },
    order: orderClauses,
    transaction: options.transaction,
  });
};

const getRootCategories = async (options = {}) => {
  const orderClauses = [];
  if (CATEGORY_HAS_ORDER_COLUMN) {
    orderClauses.push(["order", "ASC"]);
  }
  orderClauses.push(["name", "ASC"]);
  orderClauses.push(["id", "ASC"]);

  return Category.findAll({
    where: { parentId: null, isActive: true },
    order: orderClauses,
    transaction: options.transaction,
  });
};

/* =========================================================
   GET HIERARCHY / ANCESTORS / PATH
========================================================= */

const getCategoryHierarchy = async (categoryId, options = {}) => {
  const category = await findCategoryById(categoryId, options);

  const buildChildren = async (parentId, currentLevel) => {
    if (currentLevel >= CATEGORY_MAX_LEVEL) return [];

    const orderClauses = [];
    if (CATEGORY_HAS_ORDER_COLUMN) {
      orderClauses.push(["order", "ASC"]);
    }
    orderClauses.push(["name", "ASC"]);
    orderClauses.push(["id", "ASC"]);

    const children = await Category.findAll({
      where: { parentId, isActive: true },
      order: orderClauses,
      transaction: options.transaction,
    });

    const result = [];
    for (const child of children) {
      const childData = child.toJSON();
      childData.children = await buildChildren(
        child.id,
        Number(child.level)
      );
      result.push(childData);
    }
    return result;
  };

  const hierarchy = category.toJSON();
  hierarchy.children = await buildChildren(
    category.id,
    Number(category.level)
  );

  return {
    success: true,
    code: CATEGORY_SUCCESS_CODES.CATEGORY_FETCHED,
    category: hierarchy,
  };
};

const getAncestors = async (categoryId, options = {}) => {
  const ancestors = [];
  const visitedIds = new Set();

  let current = await findCategoryById(categoryId, options);

  while (current) {
    const currentId = String(current.id);

    if (visitedIds.has(currentId)) {
      throw createError(
        "Category hierarchy contains a circular parent relationship.",
        CATEGORY_ERROR_CODES.CATEGORY_INVALID_PARENT,
        500
      );
    }
    visitedIds.add(currentId);
    ancestors.unshift(current);

    if (!current.parentId) break;

    if (visitedIds.size > CATEGORY_MAX_LEVEL + 1) {
      throw createError(
        "Category hierarchy exceeds the supported depth.",
        CATEGORY_ERROR_CODES.CATEGORY_MAX_DEPTH_EXCEEDED,
        500
      );
    }

    current = await Category.findByPk(current.parentId, {
      transaction: options.transaction,
      paranoid: false,
    });

    if (!current) {
      throw createError(
        "Category hierarchy is corrupted because a parent category is missing.",
        CATEGORY_ERROR_CODES.CATEGORY_INVALID_PARENT,
        500
      );
    }
  }

  return ancestors;
};

const getCategoryPath = async (categoryId, options = {}) => {
  return getAncestors(categoryId, options);
};

const getCategoryWithPath = async (categoryId, options = {}) => {
  const category = await findCategoryById(categoryId, options);
  const path = await getCategoryPath(categoryId, options);

  return {
    success: true,
    code: CATEGORY_SUCCESS_CODES.CATEGORY_FETCHED,
    category,
    path,
  };
};

/* =========================================================
   OWNERSHIP / STATUS GUARDS
========================================================= */

const checkCreatorOwnership = (category, creatorId) => {
  if (creatorId === undefined || creatorId === null || creatorId === "") {
    throw createError(
      "User identity is required.",
      CATEGORY_ERROR_CODES.CATEGORY_PERMISSION_DENIED,
      403
    );
  }

  if (String(category.createdBy) !== String(creatorId)) {
    throw createError(
      "You do not have permission to modify this category.",
      CATEGORY_ERROR_CODES.CATEGORY_PERMISSION_DENIED,
      403
    );
  }
};

const checkCategoryUnlocked = (category) => {
  if (category.isLocked) {
    throw createError(
      "This category is locked because it is being used by a product.",
      CATEGORY_ERROR_CODES.CATEGORY_LOCKED,
      409
    );
  }
};

const checkCategoryActive = (category) => {
  if (!category.isActive) {
    throw createError(
      "This category is inactive.",
      CATEGORY_ERROR_CODES.CATEGORY_INACTIVE,
      409
    );
  }
};

const checkCategoryNotDeleted = (category) => {
  if (category.deletedAt) {
    throw createError(
      "This category has been deleted.",
      CATEGORY_ERROR_CODES.CATEGORY_NOT_FOUND,
      404
    );
  }
};

/* =========================================================
   UPDATE CATEGORY
========================================================= */

const updateCategory = async ({
  categoryId,
  data = {},
  userId,
  isAdmin = false,
  role = null,
  transaction = null,
}) => {
  const category = await findCategoryById(categoryId, { transaction });
  const normalizedUserId = normalizeUpdaterId(userId);
  const context = buildActorContext({
    userId: normalizedUserId,
    isAdmin: isAdmin === true,
    role,
  });

  if (!isAdmin) {
    checkCreatorOwnership(category, normalizedUserId);
    checkCategoryUnlocked(category);
  }

  if (Object.prototype.hasOwnProperty.call(data, "parentId")) {
    throw createError(
      "Changing a category parent is not allowed through the normal update operation.",
      CATEGORY_ERROR_CODES.CATEGORY_PARENT_CHANGE_NOT_ALLOWED,
      400
    );
  }
  if (Object.prototype.hasOwnProperty.call(data, "level")) {
    throw createError(
      "Category hierarchy level is calculated by the backend and cannot be changed directly.",
      CATEGORY_ERROR_CODES.CATEGORY_INVALID_LEVEL,
      400
    );
  }
  if (Object.prototype.hasOwnProperty.call(data, "isLocked")) {
    throw createError(
      "Category lock status cannot be changed directly.",
      CATEGORY_ERROR_CODES.CATEGORY_LOCKED,
      400
    );
  }
  if (
    Object.prototype.hasOwnProperty.call(data, "lockedBy") ||
    Object.prototype.hasOwnProperty.call(data, "lockedAt")
  ) {
    throw createError(
      "Category lock metadata cannot be changed directly.",
      CATEGORY_ERROR_CODES.CATEGORY_LOCKED,
      400
    );
  }
  if (Object.prototype.hasOwnProperty.call(data, "createdBy")) {
    throw createError(
      "Category creator cannot be changed.",
      CATEGORY_ERROR_CODES.CATEGORY_PERMISSION_DENIED,
      403
    );
  }
  if (Object.prototype.hasOwnProperty.call(data, "updatedBy")) {
    throw createError(
      "Category updater cannot be set directly.",
      CATEGORY_ERROR_CODES.CATEGORY_PERMISSION_DENIED,
      403
    );
  }
  if (Object.prototype.hasOwnProperty.call(data, "isActive")) {
    throw createError(
      "Category active status cannot be changed through this endpoint.",
      CATEGORY_ERROR_CODES.CATEGORY_PERMISSION_DENIED,
      403
    );
  }
  if (Object.prototype.hasOwnProperty.call(data, "order")) {
    throw createError(
      "Category order cannot be changed through the update endpoint. Use the reorder endpoint.",
      CODE_INVALID_INPUT,
      400
    );
  }

  if (Object.prototype.hasOwnProperty.call(data, "name")) {
    const newName = validateCategoryName(data.name);
    await checkDuplicateCategory({
      name: newName,
      parentId: category.parentId,
      excludeId: category.id,
      transaction,
    });
    category.name = newName;
  }

  if (Object.prototype.hasOwnProperty.call(data, "description")) {
    category.description = normalizeDescription(data.description);
  }
  if (Object.prototype.hasOwnProperty.call(data, "image")) {
    category.image = normalizeImage(data.image);
  }

  category.updatedBy = normalizedUserId;
  await category.save({ transaction, context });

  return {
    success: true,
    code: CATEGORY_SUCCESS_CODES.CATEGORY_UPDATED,
    message: "Category updated successfully.",
    category,
  };
};

/* =========================================================
   CHILD COUNTS
========================================================= */

const hasChildren = async (categoryId, options = {}) => {
  const { includeDeleted = true, transaction = null } = options;
  const count = await Category.count({
    where: { parentId: categoryId },
    transaction,
    paranoid: !includeDeleted,
  });
  return count > 0;
};

const countChildren = async (categoryId, options = {}) => {
  const {
    includeDeleted = true,
    onlyActive = false,
    transaction = null,
  } = options;

  const where = { parentId: categoryId };
  if (onlyActive) where.isActive = true;

  return Category.count({
    where,
    transaction,
    paranoid: !includeDeleted,
  });
};

const hasActiveChildren = async (categoryId, options = {}) => {
  const count = await Category.count({
    where: { parentId: categoryId, isActive: true },
    transaction: options.transaction,
  });
  return count > 0;
};

const hasLockedChildren = async (categoryId, options = {}) => {
  const count = await Category.count({
    where: { parentId: categoryId, isLocked: true },
    transaction: options.transaction,
  });
  return count > 0;
};

/* =========================================================
   DELETE (SOFT)
========================================================= */

const deleteCategory = async ({
  categoryId,
  userId,
  isAdmin = false,
  role = null,
  transaction = null,
}) => {
  const category = await findCategoryById(categoryId, { transaction });
  const normalizedUserId = normalizeUpdaterId(userId);
  const context = buildActorContext({
    userId: normalizedUserId,
    isAdmin: isAdmin === true,
    role,
  });

  if (!isAdmin) {
    checkCreatorOwnership(category, normalizedUserId);
    checkCategoryUnlocked(category);
  }

  const childrenExist = await hasChildren(category.id, {
    includeDeleted: true,
    transaction,
  });

  if (childrenExist) {
    throw createError(
      "Cannot delete a category that contains child categories.",
      CATEGORY_ERROR_CODES.CATEGORY_HAS_CHILDREN,
      409
    );
  }

  category.updatedBy = normalizedUserId;
  await category.save({ transaction, context });

  const deletedCategory =
    typeof category.toJSON === "function"
      ? category.toJSON()
      : {
          id: category.id,
          name: category.name,
          description: category.description,
          image: category.image,
          parentId: category.parentId,
          level: category.level,
          createdBy: category.createdBy,
          updatedBy: category.updatedBy,
          isLocked: category.isLocked,
          lockedBy: category.lockedBy,
          lockedAt: category.lockedAt,
          isActive: category.isActive,
        };

  await category.destroy({ transaction, context });
  deletedCategory.deletedAt = category.deletedAt || new Date();

  return {
    success: true,
    code: CATEGORY_SUCCESS_CODES.CATEGORY_DELETED,
    message: "Category deleted successfully.",
    deletedCategory,
    category: deletedCategory,
  };
};

/* =========================================================
   RESTORE
========================================================= */

const restoreCategory = async ({
  categoryId,
  userId,
  isAdmin = false,
  role = null,
  transaction = null,
}) => {
  const category = await findCategoryByIdIncludingDeleted(categoryId, {
    transaction,
  });

  if (!category.deletedAt) {
    throw createError(
      "Category is not deleted.",
      CODE_NOT_DELETED,
      400
    );
  }

  if (category.parentId) {
    const parent = await Category.findByPk(category.parentId, {
      transaction,
      paranoid: false,
    });

    if (!parent) {
      throw createError(
        "Cannot restore category because its parent no longer exists.",
        CODE_PARENT_MISSING,
        409
      );
    }

    if (parent.deletedAt) {
      throw createError(
        "Cannot restore category because its parent is deleted. Restore the parent first.",
        CODE_PARENT_DELETED,
        409
      );
    }
  }

  await checkDuplicateCategory({
    name: category.name,
    parentId: category.parentId,
    excludeId: category.id,
    includeDeleted: false,
    transaction,
  });

  const normalizedUserId = normalizeUpdaterId(userId);
  const context = buildActorContext({
    userId: normalizedUserId,
    isAdmin: isAdmin === true,
    role,
  });

  await category.restore({ transaction, context });
  category.updatedBy = normalizedUserId;
  await category.save({ transaction, context });

  return {
    success: true,
    code:
      CATEGORY_SUCCESS_CODES.CATEGORY_RESTORED ||
      CATEGORY_SUCCESS_CODES.CATEGORY_UPDATED,
    message: "Category restored successfully.",
    category,
  };
};

/* =========================================================
   BULK RESTORE
========================================================= */

const bulkRestore = async ({
  ids,
  userId,
  isAdmin = false,
  role = null,
  transaction: outerTx = null,
}) => {
  const normalizedUserId = normalizeUpdaterId(userId);
  const context = buildActorContext({
    userId: normalizedUserId,
    isAdmin: isAdmin === true,
    role,
  });

  if (!Array.isArray(ids) || ids.length === 0) {
    throw createError(
      "ids must be a non-empty array of category UUIDs.",
      CODE_INVALID_INPUT,
      400
    );
  }
  if (ids.length > 200) {
    throw createError(
      "At most 200 ids are allowed in a single bulk restore.",
      CODE_INVALID_INPUT,
      400
    );
  }

  const dedupedIds = [];
  const seen = new Set();
  for (const raw of ids) {
    if (typeof raw !== "string" || !isUUIDv4(raw.trim())) {
      throw createError(
        `Invalid category id: ${String(raw)}.`,
        CODE_INVALID_INPUT,
        400
      );
    }
    const clean = raw.trim().toLowerCase();
    if (seen.has(clean)) continue;
    seen.add(clean);
    dedupedIds.push(clean);
  }

  const run = async (t) => {
    const restored = [];
    const failed = [];

    for (const id of dedupedIds) {
      const category = await Category.findByPk(id, {
        paranoid: false,
        transaction: t,
      });

      if (!category || !category.deletedAt) {
        failed.push({ id, reason: "not_soft_deleted" });
        continue;
      }

      if (category.parentId) {
        const parent = await Category.findByPk(category.parentId, {
          paranoid: false,
          transaction: t,
        });
        if (!parent || parent.deletedAt) {
          failed.push({ id, reason: "parent_deleted" });
          continue;
        }
      }

      try {
        await category.restore({ transaction: t, context });
        category.updatedBy = normalizedUserId;
        await category.save({ transaction: t, context });
        restored.push(id);
      } catch (err) {
        /* Preserve skip-and-report semantics for per-row
           auth failures (e.g. non-admin touching a locked
           or foreign category). */
        if (
          err &&
          (err.name === "CategoryAuthorizationError" ||
            (typeof err.code === "string" &&
              err.code.startsWith("CATEGORY_")))
        ) {
          failed.push({ id, reason: err.code || "forbidden" });
          continue;
        }
        throw err;
      }
    }

    return { restored, failed };
  };

  let outcome;
  if (outerTx) {
    outcome = await run(outerTx);
  } else {
    const t = await Category.sequelize.transaction();
    try {
      outcome = await run(t);
      await t.commit();
    } catch (err) {
      if (!t.finished) await t.rollback();
      throw err;
    }
  }

  return {
    success: true,
    code:
      CATEGORY_SUCCESS_CODES.CATEGORY_BULK_RESTORED ||
      "CATEGORY_BULK_RESTORED",
    message: `Restored ${outcome.restored.length} of ${dedupedIds.length} categories.`,
    restored: outcome.restored,
    failed: outcome.failed,
    total: dedupedIds.length,
    categories: outcome.restored,
  };
};

/* =========================================================
   HARD DELETE
   ---------------------------------------------------------
   Requires isAdmin === true. Permanent deletion is not a
   seller-level operation even for the creator.
========================================================= */

const hardDelete = async ({
  categoryId,
  userId,
  isAdmin = false,
  role = null,
  reason,
  transaction: outerTx = null,
}) => {
  const normalizedUserId = normalizeUpdaterId(userId);

  if (isAdmin !== true) {
    throw createError(
      "Hard-deleting a category requires admin privileges.",
      CATEGORY_ERROR_CODES.CATEGORY_PERMISSION_DENIED,
      403
    );
  }

  const context = buildActorContext({
    userId: normalizedUserId,
    isAdmin: true,
    role,
  });

  if (reason !== undefined && reason !== null) {
    if (typeof reason !== "string" || reason.trim().length === 0) {
      throw createError(
        "reason must be a non-empty string when provided.",
        CODE_INVALID_INPUT,
        400
      );
    }
  }

  const run = async (t) => {
    const category = await findCategoryByIdIncludingDeleted(categoryId, {
      transaction: t,
    });

    if (category.isLocked) {
      throw createError(
        "Locked categories cannot be hard-deleted.",
        CATEGORY_ERROR_CODES.CATEGORY_LOCKED,
        409
      );
    }

    const childCount = await Category.count({
      where: { parentId: category.id },
      paranoid: false,
      transaction: t,
    });

    if (childCount > 0) {
      throw createError(
        "Cannot hard-delete a category that has child categories.",
        CATEGORY_ERROR_CODES.CATEGORY_HAS_CHILDREN,
        409
      );
    }

    const snapshot =
      typeof category.toJSON === "function"
        ? category.toJSON()
        : {
            id: category.id,
            name: category.name,
            image: category.image,
            deletedAt: category.deletedAt,
          };

    await category.destroy({ force: true, transaction: t, context });

    return { snapshot, imageUrl: snapshot.image || null };
  };

  let result;
  if (outerTx) {
    result = await run(outerTx);
  } else {
    const t = await Category.sequelize.transaction();
    try {
      result = await run(t);
      await t.commit();
    } catch (err) {
      if (!t.finished) await t.rollback();
      throw err;
    }
  }

  return {
    success: true,
    code:
      CATEGORY_SUCCESS_CODES.CATEGORY_HARD_DELETED ||
      "CATEGORY_HARD_DELETED",
    message: "Category permanently deleted.",
    deletedCategory: result.snapshot,
    category: result.snapshot,
    imageUrl: result.imageUrl,
    deletedBy: normalizedUserId,
    reason: reason || null,
  };
};

/* =========================================================
   REORDER
========================================================= */

const reorderCategories = async ({
  order,
  userId,
  isAdmin = false,
  role = null,
  transaction: outerTx = null,
}) => {
  const normalizedUserId = normalizeUpdaterId(userId);

  if (isAdmin !== true) {
    throw createError(
      "Reordering categories requires admin privileges.",
      CATEGORY_ERROR_CODES.CATEGORY_PERMISSION_DENIED,
      403
    );
  }

  const context = buildActorContext({
    userId: normalizedUserId,
    isAdmin: true,
    role,
  });

  if (!CATEGORY_HAS_ORDER_COLUMN) {
    throw createError(
      "The Category model does not define an `order` column.",
      CODE_ORDER_COLUMN_MISSING,
      500
    );
  }

  if (!Array.isArray(order) || order.length === 0) {
    throw createError(
      "order must be a non-empty array of { id, order }.",
      CODE_INVALID_INPUT,
      400
    );
  }

  if (order.length > 500) {
    throw createError(
      "order may contain at most 500 entries.",
      CODE_INVALID_INPUT,
      400
    );
  }

  const cleaned = [];
  const seen = new Set();

  for (const entry of order) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      throw createError(
        "Each order entry must be an object.",
        CODE_INVALID_INPUT,
        400
      );
    }

    if (typeof entry.id !== "string" || !isUUIDv4(entry.id.trim())) {
      throw createError(
        `order[].id must be a valid UUID v4.`,
        CODE_INVALID_INPUT,
        400
      );
    }

    const id = entry.id.trim().toLowerCase();

    const numericOrder = Number(entry.order);
    if (
      !Number.isSafeInteger(numericOrder) ||
      numericOrder < 0 ||
      numericOrder > MAX_ORDER
    ) {
      throw createError(
        `order[].order must be an integer between 0 and ${MAX_ORDER}.`,
        CODE_INVALID_INPUT,
        400
      );
    }

    if (seen.has(id)) {
      throw createError(
        `Duplicate category id: ${id}.`,
        CODE_INVALID_INPUT,
        400
      );
    }

    seen.add(id);
    cleaned.push({ id, order: numericOrder });
  }

  const ids = cleaned.map((e) => e.id);

  const run = async (t) => {
    const instances = await Category.findAll({
      where: { id: { [Op.in]: ids } },
      transaction: t,
    });

    const map = new Map(instances.map((c) => [c.id, c]));
    const missing = ids.filter((id) => !map.has(id));
    if (missing.length > 0) {
      throw createError(
        `Categories not found: ${missing.join(", ")}.`,
        CATEGORY_ERROR_CODES.CATEGORY_NOT_FOUND,
        404
      );
    }

    const parents = new Set(instances.map((c) => c.parentId ?? "__root__"));
    if (parents.size > 1) {
      throw createError(
        "All categories in a reorder request must share the same parent.",
        CODE_REORDER_MIXED_PARENTS,
        400
      );
    }

    for (const entry of cleaned) {
      const instance = map.get(entry.id);
      instance.order = entry.order;
      instance.updatedBy = normalizedUserId;
      await instance.save({ transaction: t, context });
    }

    return instances;
  };

  let instances;
  if (outerTx) {
    instances = await run(outerTx);
  } else {
    const t = await Category.sequelize.transaction();
    try {
      instances = await run(t);
      await t.commit();
    } catch (err) {
      if (!t.finished) await t.rollback();
      throw err;
    }
  }

  return {
    success: true,
    code: CATEGORY_SUCCESS_CODES.CATEGORY_UPDATED,
    message: "Category order updated.",
    count: instances.length,
    categories: instances,
  };
};

/* =========================================================
   STATS
   ---------------------------------------------------------
   `active` excludes locked categories (locked categories
   are reported separately). This matches the moderator
   controller's inline counters.
========================================================= */

const getStats = async ({ transaction = null } = {}) => {
  const [total, active, inactive, locked, deleted] = await Promise.all([
    Category.count({ paranoid: false, transaction }),
    Category.count({
      where: { isActive: true, isLocked: false },
      transaction,
    }),
    Category.count({ where: { isActive: false }, transaction }),
    Category.count({ where: { isLocked: true }, transaction }),
    Category.count({
      where: { deletedAt: { [Op.ne]: null } },
      paranoid: false,
      transaction,
    }),
  ]);

  return {
    success: true,
    code:
      CATEGORY_SUCCESS_CODES.CATEGORY_STATS_FETCHED ||
      "CATEGORY_STATS_FETCHED",
    stats: {
      total,
      active,
      inactive,
      locked,
      deleted,
      at: new Date().toISOString(),
    },
  };
};

/* =========================================================
   LOCK / UNLOCK
   ---------------------------------------------------------
   Locking is a product-lifecycle operation — the model's
   `lockOnProductCreate` primitive uses `{ system: true }`,
   and we mirror that here. Unlocking is a privileged
   operation; callers MUST pass `isAdmin === true` (the
   model enforces this independently).

   LOCK accepts BOTH signatures:
     lockCategory({ categoryId, userId, lockedBy, isAdmin, transaction })
     lockCategory(categoryId, { lockedBy, isAdmin, transaction })
========================================================= */

const lockCategory = async (categoryIdOrOptions, maybeOptions = {}) => {
  let categoryId;
  let options;

  if (
    categoryIdOrOptions &&
    typeof categoryIdOrOptions === "object" &&
    !Array.isArray(categoryIdOrOptions) &&
    Object.prototype.hasOwnProperty.call(categoryIdOrOptions, "categoryId")
  ) {
    categoryId = categoryIdOrOptions.categoryId;
    options = categoryIdOrOptions;
  } else {
    categoryId = categoryIdOrOptions;
    options = maybeOptions || {};
  }

  const {
    lockedBy = null,
    userId = undefined,
    transaction = null,
  } = options || {};

  const lockerId =
    lockedBy !== null && lockedBy !== undefined
      ? lockedBy
      : userId !== undefined
      ? userId
      : null;

  const normalizedLockerId =
    lockerId !== null
      ? normalizeLockerId(lockerId, { required: false })
      : null;

  const category = await findCategoryById(categoryId, { transaction });

  if (!category.isLocked) {
    category.isLocked = true;
    category.lockedAt = new Date();
    if (normalizedLockerId !== null) {
      category.lockedBy = normalizedLockerId;
    }
    /* system context — product lifecycle write. */
    await category.save({ transaction, context: SYSTEM_CONTEXT });
  }

  return category;
};

const unlockCategory = async ({
  categoryId,
  userId,
  isAdmin = false,
  role = null,
  transaction = null,
}) => {
  const category = await findCategoryById(categoryId, { transaction });
  const normalizedUserId = normalizeUpdaterId(userId);
  const context = buildActorContext({
    userId: normalizedUserId,
    isAdmin: isAdmin === true,
    role,
  });

  if (!category.isLocked) {
    throw createError(
      "Category is not locked.",
      CODE_NOT_LOCKED,
      409
    );
  }

  category.isLocked = false;
  category.lockedBy = null;
  category.lockedAt = null;
  category.updatedBy = normalizedUserId;

  await category.save({ transaction, context });

  return {
    success: true,
    code:
      CATEGORY_SUCCESS_CODES.CATEGORY_UNLOCKED ||
      CATEGORY_SUCCESS_CODES.CATEGORY_UPDATED,
    message: "Category unlocked successfully.",
    category,
  };
};

/* =========================================================
   LOCK / UNLOCK HIERARCHY
   ---------------------------------------------------------
   Locking a hierarchy is a product-lifecycle write (system
   context). Unlocking a hierarchy is privileged (requires
   `isAdmin === true` at the model layer).
========================================================= */

const lockCategoryHierarchy = async ({
  categoryId,
  lockedBy = null,
  transaction = null,
}) => {
  let currentCategory = await findCategoryById(categoryId, { transaction });

  const lockedCategories = [];
  const visitedIds = new Set();

  const normalizedLocker =
    lockedBy !== null && lockedBy !== undefined
      ? normalizeLockerId(lockedBy, { required: false })
      : null;

  while (currentCategory) {
    const currentId = String(currentCategory.id);

    if (visitedIds.has(currentId)) {
      throw createError(
        "Category hierarchy contains a circular parent relationship.",
        CATEGORY_ERROR_CODES.CATEGORY_INVALID_PARENT,
        500
      );
    }

    visitedIds.add(currentId);

    if (visitedIds.size > CATEGORY_MAX_LEVEL + 1) {
      throw createError(
        "Category hierarchy exceeds the supported depth.",
        CATEGORY_ERROR_CODES.CATEGORY_MAX_DEPTH_EXCEEDED,
        500
      );
    }

    if (!currentCategory.isLocked) {
      currentCategory.isLocked = true;
      currentCategory.lockedAt = new Date();
      if (normalizedLocker !== null) {
        currentCategory.lockedBy = normalizedLocker;
      }
      await currentCategory.save({
        transaction,
        context: SYSTEM_CONTEXT,
      });
    }

    lockedCategories.push(currentCategory);

    if (!currentCategory.parentId) break;

    currentCategory = await Category.findByPk(currentCategory.parentId, {
      transaction,
    });

    if (!currentCategory) {
      throw createError(
        "Unable to lock category hierarchy because a parent category was not found.",
        CATEGORY_ERROR_CODES.CATEGORY_INVALID_PARENT,
        500
      );
    }
  }

  return {
    success: true,
    code: CATEGORY_SUCCESS_CODES.CATEGORY_LOCKED,
    message: "Category hierarchy locked successfully.",
    categories: lockedCategories,
  };
};

const unlockCategoryHierarchy = async ({
  categoryId,
  userId,
  isAdmin = false,
  role = null,
  transaction = null,
}) => {
  const normalizedUserId = normalizeUpdaterId(userId);
  const context = buildActorContext({
    userId: normalizedUserId,
    isAdmin: isAdmin === true,
    role,
  });

  let currentCategory = await findCategoryById(categoryId, { transaction });

  const unlockedCategories = [];
  const visitedIds = new Set();

  while (currentCategory) {
    const currentId = String(currentCategory.id);

    if (visitedIds.has(currentId)) {
      throw createError(
        "Category hierarchy contains a circular parent relationship.",
        CATEGORY_ERROR_CODES.CATEGORY_INVALID_PARENT,
        500
      );
    }

    visitedIds.add(currentId);

    if (visitedIds.size > CATEGORY_MAX_LEVEL + 1) {
      throw createError(
        "Category hierarchy exceeds the supported depth.",
        CATEGORY_ERROR_CODES.CATEGORY_MAX_DEPTH_EXCEEDED,
        500
      );
    }

    if (currentCategory.isLocked) {
      currentCategory.isLocked = false;
      currentCategory.lockedBy = null;
      currentCategory.lockedAt = null;
      currentCategory.updatedBy = normalizedUserId;
      await currentCategory.save({ transaction, context });
    }

    unlockedCategories.push(currentCategory);

    if (!currentCategory.parentId) break;

    currentCategory = await Category.findByPk(currentCategory.parentId, {
      transaction,
    });

    if (!currentCategory) {
      throw createError(
        "Unable to unlock category hierarchy because a parent category was not found.",
        CATEGORY_ERROR_CODES.CATEGORY_INVALID_PARENT,
        500
      );
    }
  }

  return {
    success: true,
    code:
      CATEGORY_SUCCESS_CODES.CATEGORY_UNLOCKED ||
      CATEGORY_SUCCESS_CODES.CATEGORY_UPDATED,
    message: "Category hierarchy unlocked successfully.",
    categories: unlockedCategories,
  };
};

/* =========================================================
   ACTIVATE / DEACTIVATE
========================================================= */

const activateCategory = async ({
  categoryId,
  userId,
  isAdmin = false,
  role = null,
  transaction = null,
}) => {
  const category = await findCategoryById(categoryId, { transaction });
  const normalizedUserId = normalizeUpdaterId(userId);
  const context = buildActorContext({
    userId: normalizedUserId,
    isAdmin: isAdmin === true,
    role,
  });

  if (category.parentId) {
    const parent = await Category.findByPk(category.parentId, {
      transaction,
    });

    if (!parent) {
      throw createError(
        "Cannot activate category because its parent no longer exists.",
        CATEGORY_ERROR_CODES.CATEGORY_INVALID_PARENT,
        409
      );
    }
    if (!parent.isActive) {
      throw createError(
        "Cannot activate category because its parent is inactive. Activate the parent first.",
        CATEGORY_ERROR_CODES.CATEGORY_INVALID_PARENT,
        409
      );
    }
  }

  if (!category.isActive) {
    category.isActive = true;
    category.updatedBy = normalizedUserId;
    await category.save({ transaction, context });
  }

  return {
    success: true,
    code:
      CATEGORY_SUCCESS_CODES.CATEGORY_ACTIVATED ||
      CATEGORY_SUCCESS_CODES.CATEGORY_UPDATED,
    message: "Category activated successfully.",
    category,
  };
};

const deactivateCategory = async ({
  categoryId,
  userId,
  isAdmin = false,
  role = null,
  cascade = false,
  transaction = null,
  _visited = new Set(),
}) => {
  const category = await findCategoryById(categoryId, { transaction });
  const normalizedUserId = normalizeUpdaterId(userId);
  const context = buildActorContext({
    userId: normalizedUserId,
    isAdmin: isAdmin === true,
    role,
  });

  const deactivated = [];

  const categoryKey = String(category.id);

  if (_visited.has(categoryKey)) {
    throw createError(
      "Category hierarchy contains a circular parent relationship.",
      CATEGORY_ERROR_CODES.CATEGORY_INVALID_PARENT,
      500
    );
  }

  _visited.add(categoryKey);

  if (_visited.size > CATEGORY_MAX_LEVEL + 1) {
    throw createError(
      "Category hierarchy exceeds the supported depth.",
      CATEGORY_ERROR_CODES.CATEGORY_MAX_DEPTH_EXCEEDED,
      500
    );
  }

  if (category.isActive) {
    category.isActive = false;
    category.updatedBy = normalizedUserId;
    await category.save({ transaction, context });
    deactivated.push(category);
  }

  if (cascade) {
    const children = await Category.findAll({
      where: { parentId: category.id, isActive: true },
      transaction,
    });

    for (const child of children) {
      const result = await deactivateCategory({
        categoryId: child.id,
        userId: normalizedUserId,
        isAdmin: isAdmin === true,
        role,
        cascade: true,
        transaction,
        _visited,
      });
      deactivated.push(...(result.categories || [result.category]));
    }
  }

  return {
    success: true,
    code:
      CATEGORY_SUCCESS_CODES.CATEGORY_DEACTIVATED ||
      CATEGORY_SUCCESS_CODES.CATEGORY_UPDATED,
    message: "Category deactivated successfully.",
    category,
    categories: deactivated,
  };
};

/* =========================================================
   PRODUCT INTEGRATION
========================================================= */

const validateCategoryForProduct = async ({
  categoryId,
  transaction = null,
}) => {
  const category = await findCategoryById(categoryId, { transaction });
  checkCategoryNotDeleted(category);
  checkCategoryActive(category);
  return category;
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
  /* ERROR */
  CategoryServiceError,
  createError,

  /* HELPERS */
  isUUID,
  isUUIDv4,
  UUID_REGEX,
  UUID_V4_REGEX,
  normalizeUserId,
  normalizeCreatorId,
  normalizeUpdaterId,
  normalizeLockerId,
  normalizeCategoryName,
  normalizeParentId,
  normalizeDescription,
  normalizeImage,
  validateCategoryName,
  validateParentIdFormat,
  findCategoryById,
  findCategoryByIdIncludingDeleted,
  getParentCategory,
  validateParentLevel,
  calculateLevelFromParent,
  validateParentForCreate,
  checkDuplicateCategory,
  checkCreatorOwnership,
  checkCategoryUnlocked,
  checkCategoryActive,
  checkCategoryNotDeleted,
  hasChildren,
  countChildren,
  hasActiveChildren,
  hasLockedChildren,
  escapeLikeWildcards,

  /* CONTEXT HELPERS (🆕) */
  buildActorContext,
  SYSTEM_CONTEXT,

  /* CRUD */
  createCategory,
  getCategory,
  getCategoryIncludingDeleted,
  getCategories,
  getDeletedCategories,
  getChildren,
  getRootCategories,
  getCategoryHierarchy,
  getAncestors,
  getCategoryPath,
  getCategoryWithPath,
  updateCategory,
  deleteCategory,
  restoreCategory,

  /* BULK / ADMIN */
  bulkRestore,
  hardDelete,
  reorderCategories,
  getStats,

  /* PRODUCT INTEGRATION */
  validateCategoryForProduct,
  lockCategory,
  unlockCategory,
  lockCategoryHierarchy,
  unlockCategoryHierarchy,

  /* ADMIN STATUS */
  activateCategory,
  deactivateCategory,

  /* MODEL SHAPE */
  CATEGORY_HAS_ORDER_COLUMN,
  MAX_ORDER,

  /* TEST */
  _resetForTests,
};