"use strict";

/**
 * =========================================================
 * SJR CROWNIA
 * GET PRODUCT SERVICE
 * =========================================================
 *
 * FILE:
 * services/seller/product/getProductService.js
 *
 * RESPONSIBILITY
 * ---------------------------------------------------------
 * • Get one seller-owned product
 * • List seller products
 * • Search products
 * • Filter products
 * • Sort products
 * • Pagination
 * • Load all product child records
 * • Enforce seller ownership
 *
 * VALIDATION
 * ---------------------------------------------------------
 * • sellerId*
 * • productId* for getProduct()
 * • UUID v4
 * • Positive seller ID
 * • Page min/max
 * • Limit min/max
 * • Search min/max
 * • Status allow-list
 * • Category UUID
 * • Subcategory UUID
 * • Sub-subcategory UUID
 * • Boolean validation
 * • Sort field allow-list
 * • Sort direction allow-list
 * • Unknown query parameter rejection
 *
 * SECURITY
 * ---------------------------------------------------------
 * • sellerId comes ONLY from authenticated seller
 * • sellerId is NEVER accepted from query/body
 * • Product queries are always scoped by sellerId
 * • productId is validated before database query
 * • Sort fields are allow-listed
 * • Status values are allow-listed
 * • Category IDs are UUID validated
 *
 * NOTES ON ATTRIBUTES
 * ---------------------------------------------------------
 * • No `attributes` restriction is applied to Product,
 *   so ALL columns defined on the Product model
 *   (including `currency`, `price`, `oldPrice`, `taxPercent`,
 *   `discountPercent`, `stockQuantity`, `lowStockAlert`,
 *   `minimumOrderQty`, `unit`, `tags`, dates, etc.)
 *   are returned by both getProduct() and listProducts().
 * • Do NOT add a restricted `attributes` array unless you
 *   intentionally want to reduce payload size.
 *
 * ✅ FIXES IN THIS VERSION
 * ---------------------------------------------------------
 * • require productAssociations at module load so this file
 *   works even when called from scripts/CLI.
 * • normalizeSearch now rejects control characters.
 * • sellerId is coerced to a number when the Product model
 *   declares it as an INTEGER column.
 * • escapeLikeSearch documented + safer default behavior.
 * =========================================================
 */

const { Op } = require("sequelize");

/* =========================================================
   ✅ ASSOCIATIONS
   ---------------------------------------------------------
   Required here (idempotent) so this file works even when
   loaded directly from a script instead of via the controller.
========================================================= */

require("../../../models/seller/productAssociations");

/* =========================================================
   MODEL IMPORTS
========================================================= */

const Product = require("../../../models/seller/product/Product");
const ProductMedia = require("../../../models/seller/product/ProductMedia");
const ProductVariant = require("../../../models/seller/product/ProductVariant");
const ProductSpecification = require("../../../models/seller/product/ProductSpecification");
const ProductDetail = require("../../../models/seller/product/ProductDetail");
const ProductUsageStep = require("../../../models/seller/product/ProductUsageStep");
const ProductNutrition = require("../../../models/seller/product/ProductNutrition");
const ProductShipping = require("../../../models/seller/product/ProductShipping");
const ProductOffer = require("../../../models/seller/product/ProductOffer");
const ProductCoupon = require("../../../models/seller/product/ProductCoupon");
const ProductReward = require("../../../models/seller/product/ProductReward");
const ProductReturnPolicy = require("../../../models/seller/product/ProductReturnPolicy");
const ProductWarranty = require("../../../models/seller/product/ProductWarranty");
const ProductCompliance = require("../../../models/seller/product/ProductCompliance");

/* =========================================================
   VALIDATION SERVICE
========================================================= */

const {
  validateSellerId,
  createError,
} = require("./productValidationService");

/* =========================================================
   PRODUCT STATUS
========================================================= */

const PRODUCT_STATUSES = Object.freeze([
  "DRAFT",
  "PENDING",
  "ACTIVE",
  "INACTIVE",
  "REJECTED",
]);

const PRODUCT_STATUS_SET = new Set(PRODUCT_STATUSES);

/* =========================================================
   SORT FIELDS
========================================================= */

const ALLOWED_SORT_FIELDS = Object.freeze([
  "createdAt",
  "updatedAt",
  "name",
  "price",
  "stockQuantity",
  "status",
]);

const ALLOWED_SORT_FIELD_SET = new Set(ALLOWED_SORT_FIELDS);

/* =========================================================
   PAGINATION LIMITS
========================================================= */

const PAGINATION_LIMITS = Object.freeze({
  PAGE_MIN: 1,
  PAGE_MAX: 1_000_000,

  LIMIT_MIN: 1,
  LIMIT_DEFAULT: 20,
  LIMIT_MAX: 100,
});

/* =========================================================
   SEARCH LIMITS
========================================================= */

const SEARCH_LIMITS = Object.freeze({
  MIN: 1,
  MAX: 180,
});

/* =========================================================
   SELLER ID LIMITS
========================================================= */

const SELLER_ID_LIMITS = Object.freeze({
  MIN: 1,
});

/* =========================================================
   QUERY LIMITS
========================================================= */

const ALLOWED_QUERY_FIELDS = Object.freeze([
  "page",
  "limit",
  "search",
  "status",

  "categoryId",
  "subcategoryId",
  "subSubcategoryId",

  "isDraft",

  "sortBy",
  "sortOrder",
]);

const ALLOWED_QUERY_FIELD_SET = new Set(ALLOWED_QUERY_FIELDS);

/* =========================================================
   UUID V4
========================================================= */

const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/* =========================================================
   CONTROL CHARACTERS
========================================================= */

const CONTROL_CHARACTER_PATTERN =
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

/* =========================================================
   PLAIN OBJECT
========================================================= */

function isPlainObject(value) {
  if (value === null || typeof value !== "object") return false;

  const prototype = Object.getPrototypeOf(value);

  return prototype === Object.prototype || prototype === null;
}

/* =========================================================
   ERROR CODE NORMALIZER
========================================================= */

function makeFieldErrorCode(fieldName) {
  return `INVALID_${String(fieldName)
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .toUpperCase()}`;
}

/* =========================================================
   QUERY FIELD VALIDATION
========================================================= */

function validateQueryFields(query) {
  const unknownFields = Object.keys(query).filter(
    (field) => !ALLOWED_QUERY_FIELD_SET.has(field)
  );

  if (unknownFields.length > 0) {
    throw createError(
      `Unsupported query field(s): ${unknownFields.join(", ")}.`,
      400,
      "UNSUPPORTED_PRODUCT_QUERY_FIELD"
    );
  }
}

/* =========================================================
   PRODUCT ID VALIDATION
========================================================= */

function validateProductId(productId) {
  if (productId === undefined || productId === null) {
    throw createError(
      "Product ID is required.",
      400,
      "PRODUCT_ID_REQUIRED"
    );
  }

  if (typeof productId !== "string") {
    throw createError(
      "Product ID must be a string.",
      400,
      "INVALID_PRODUCT_ID"
    );
  }

  const normalizedProductId = productId.trim().toLowerCase();

  if (!normalizedProductId) {
    throw createError(
      "Product ID is required.",
      400,
      "PRODUCT_ID_REQUIRED"
    );
  }

  if (!UUID_V4_REGEX.test(normalizedProductId)) {
    throw createError(
      "Invalid product ID. Product ID must be a valid UUID v4.",
      400,
      "INVALID_PRODUCT_ID"
    );
  }

  return normalizedProductId;
}

/* =========================================================
   UUID FILTER VALIDATION
========================================================= */

function validateUUIDFilter(value, fieldName, errorCode) {
  if (value === undefined || value === null) {
    return null;
  }

  if (typeof value !== "string") {
    throw createError(
      `${fieldName} must be a valid UUID v4.`,
      400,
      errorCode
    );
  }

  const normalized = value.trim().toLowerCase();

  if (!normalized) return null;

  if (!UUID_V4_REGEX.test(normalized)) {
    throw createError(
      `${fieldName} must be a valid UUID v4.`,
      400,
      errorCode
    );
  }

  return normalized;
}

/* =========================================================
   INTEGER PARSER
========================================================= */

function parseInteger(value) {
  if (typeof value === "number") {
    if (!Number.isSafeInteger(value)) return null;
    return value;
  }

  if (typeof value === "string") {
    const normalized = value.trim();
    if (!normalized) return null;
    if (!/^[+]?\d+$/.test(normalized)) return null;

    const number = Number(normalized);
    if (!Number.isSafeInteger(number)) return null;

    return number;
  }

  return null;
}

/* =========================================================
   PAGE VALIDATION
========================================================= */

function validatePage(value) {
  if (value === undefined || value === null || value === "") {
    return PAGINATION_LIMITS.PAGE_MIN;
  }

  const page = parseInteger(value);

  if (page === null) {
    throw createError(
      `Page must be an integer between ${PAGINATION_LIMITS.PAGE_MIN} and ${PAGINATION_LIMITS.PAGE_MAX}.`,
      400,
      "INVALID_PAGE"
    );
  }

  if (
    page < PAGINATION_LIMITS.PAGE_MIN ||
    page > PAGINATION_LIMITS.PAGE_MAX
  ) {
    throw createError(
      `Page must be between ${PAGINATION_LIMITS.PAGE_MIN} and ${PAGINATION_LIMITS.PAGE_MAX}.`,
      400,
      "PAGE_OUT_OF_RANGE"
    );
  }

  return page;
}

/* =========================================================
   LIMIT VALIDATION
========================================================= */

function validateLimit(value) {
  if (value === undefined || value === null || value === "") {
    return PAGINATION_LIMITS.LIMIT_DEFAULT;
  }

  const limit = parseInteger(value);

  if (limit === null) {
    throw createError(
      `Limit must be an integer between ${PAGINATION_LIMITS.LIMIT_MIN} and ${PAGINATION_LIMITS.LIMIT_MAX}.`,
      400,
      "INVALID_LIMIT"
    );
  }

  if (
    limit < PAGINATION_LIMITS.LIMIT_MIN ||
    limit > PAGINATION_LIMITS.LIMIT_MAX
  ) {
    throw createError(
      `Limit must be between ${PAGINATION_LIMITS.LIMIT_MIN} and ${PAGINATION_LIMITS.LIMIT_MAX}.`,
      400,
      "LIMIT_OUT_OF_RANGE"
    );
  }

  return limit;
}

/* =========================================================
   BOOLEAN VALIDATION
========================================================= */

function parseBoolean(value, fieldName) {
  if (value === true || value === false) return value;

  if (typeof value === "number") {
    if (value === 1) return true;
    if (value === 0) return false;
  }

  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();

    if (normalized === "true" || normalized === "1") return true;
    if (normalized === "false" || normalized === "0") return false;
  }

  throw createError(
    `${fieldName} must be true, false, 1, or 0.`,
    400,
    makeFieldErrorCode(fieldName)
  );
}

/* =========================================================
   SORT DIRECTION
========================================================= */

function normalizeSortDirection(value) {
  if (value === undefined || value === null || value === "") {
    return "DESC";
  }

  if (typeof value !== "string") {
    throw createError(
      "Sort order must be ASC or DESC.",
      400,
      "INVALID_SORT_ORDER"
    );
  }

  const direction = value.trim().toUpperCase();

  if (!["ASC", "DESC"].includes(direction)) {
    throw createError(
      "Sort order must be ASC or DESC.",
      400,
      "INVALID_SORT_ORDER"
    );
  }

  return direction;
}

/* =========================================================
   SORT FIELD
========================================================= */

function normalizeSortField(value) {
  if (value === undefined || value === null || value === "") {
    return "createdAt";
  }

  if (typeof value !== "string") {
    throw createError(
      `Invalid sort field. Allowed values: ${ALLOWED_SORT_FIELDS.join(", ")}.`,
      400,
      "INVALID_SORT_FIELD"
    );
  }

  const sortBy = value.trim();

  if (!ALLOWED_SORT_FIELD_SET.has(sortBy)) {
    throw createError(
      `Invalid sort field. Allowed values: ${ALLOWED_SORT_FIELDS.join(", ")}.`,
      400,
      "INVALID_SORT_FIELD"
    );
  }

  return sortBy;
}

/* =========================================================
   SEARCH NORMALIZATION
========================================================= */

function normalizeSearch(value) {
  if (value === undefined || value === null) return null;

  if (typeof value !== "string") {
    throw createError("Search must be text.", 400, "INVALID_SEARCH");
  }

  const search = value.trim();

  if (!search) return null;

  if (CONTROL_CHARACTER_PATTERN.test(search)) {
    throw createError(
      "Search contains invalid control characters.",
      400,
      "INVALID_SEARCH"
    );
  }

  if (search.length < SEARCH_LIMITS.MIN) {
    throw createError(
      `Search must contain at least ${SEARCH_LIMITS.MIN} character.`,
      400,
      "SEARCH_TOO_SHORT"
    );
  }

  if (search.length > SEARCH_LIMITS.MAX) {
    throw createError(
      `Search cannot exceed ${SEARCH_LIMITS.MAX} characters.`,
      400,
      "SEARCH_TOO_LONG"
    );
  }

  return search;
}

/* =========================================================
   LIKE SEARCH ESCAPE
   ---------------------------------------------------------
   Escapes the SQL LIKE metacharacters:
     \  → \\   (backslash first!)
     %  → \%
     _  → \_

   MySQL uses `\` as the default LIKE escape character, so the
   pattern above is safe. For Postgres, you would need to add
   `ESCAPE '\'` explicitly via `Sequelize.literal`.
========================================================= */

function escapeLikeSearch(value) {
  return String(value)
    .replace(/\\/g, "\\\\")
    .replace(/%/g, "\\%")
    .replace(/_/g, "\\_");
}

/* =========================================================
   STATUS VALIDATION
========================================================= */

function normalizeStatus(value) {
  if (value === undefined || value === null || value === "") {
    return null;
  }

  if (typeof value !== "string") {
    throw createError(
      `Invalid product status. Allowed values: ${PRODUCT_STATUSES.join(", ")}.`,
      400,
      "INVALID_PRODUCT_STATUS"
    );
  }

  const status = value.trim().toUpperCase();

  if (!PRODUCT_STATUS_SET.has(status)) {
    throw createError(
      `Invalid product status. Allowed values: ${PRODUCT_STATUSES.join(", ")}.`,
      400,
      "INVALID_PRODUCT_STATUS"
    );
  }

  return status;
}

/* =========================================================
   BUILD PRODUCT INCLUDE
   ---------------------------------------------------------
   Associations are guaranteed to exist because this file
   requires productAssociations at the top.

   `separate: true` is used for hasMany children so that
   multiple hasMany JOINs don't produce a cartesian product.
========================================================= */

function buildInclude() {
  return [
    /* MEDIA */
    {
      model: ProductMedia,
      as: "media",
      required: false,
      separate: true,
      order: [
        ["sortOrder", "ASC"],
        ["id", "ASC"],
      ],
    },

    /* VARIANTS */
    {
      model: ProductVariant,
      as: "variants",
      required: false,
      separate: true,
      order: [
        ["name", "ASC"],
        ["id", "ASC"],
      ],
    },

    /* SPECIFICATIONS */
    {
      model: ProductSpecification,
      as: "specifications",
      required: false,
      separate: true,
      order: [
        ["sortOrder", "ASC"],
        ["id", "ASC"],
      ],
    },

    /* DETAILS (hasOne) */
    {
      model: ProductDetail,
      as: "details",
      required: false,
    },

    /* USAGE STEPS */
    {
      model: ProductUsageStep,
      as: "usageSteps",
      required: false,
      separate: true,
      order: [
        ["stepNumber", "ASC"],
        ["id", "ASC"],
      ],
    },

    /* NUTRITION (hasOne) */
    {
      model: ProductNutrition,
      as: "nutrition",
      required: false,
    },

    /* SHIPPING (hasOne) */
    {
      model: ProductShipping,
      as: "shipping",
      required: false,
    },

    /* OFFER (hasOne) */
    {
      model: ProductOffer,
      as: "offer",
      required: false,
    },

    /* COUPON (hasOne) */
    {
      model: ProductCoupon,
      as: "coupon",
      required: false,
    },

    /* REWARD (hasOne) */
    {
      model: ProductReward,
      as: "reward",
      required: false,
    },

    /* RETURN POLICY (hasOne) */
    {
      model: ProductReturnPolicy,
      as: "returnPolicy",
      required: false,
    },

    /* WARRANTY (hasOne) */
    {
      model: ProductWarranty,
      as: "warranty",
      required: false,
    },

    /* COMPLIANCE (hasOne) */
    {
      model: ProductCompliance,
      as: "compliance",
      required: false,
    },
  ];
}

/* =========================================================
   ✅ SELLER ID COERCION
   ---------------------------------------------------------
   `validateSellerId` returns a string. If the Product model
   declares sellerId as an INTEGER column, coerce it here so
   the WHERE clause matches correctly.
========================================================= */

function coerceSellerIdForWhere(normalizedSellerId) {
  const attr = Product.rawAttributes && Product.rawAttributes.sellerId;

  const isInteger =
    attr &&
    attr.type &&
    typeof attr.type.key === "string" &&
    attr.type.key === "INTEGER";

  if (isInteger) {
    const numeric = Number(normalizedSellerId);

    if (!Number.isSafeInteger(numeric) || numeric < SELLER_ID_LIMITS.MIN) {
      throw createError(
        "Seller ID must be a positive integer.",
        400,
        "INVALID_SELLER_ID"
      );
    }

    return numeric;
  }

  return normalizedSellerId;
}

/* =========================================================
   GET ONE SELLER PRODUCT
========================================================= */

async function getProduct(productId, sellerId) {
  const normalizedSellerId = validateSellerId(sellerId);
  const normalizedProductId = validateProductId(productId);

  const sellerIdForWhere =
    coerceSellerIdForWhere(normalizedSellerId);

  logGetStart(normalizedProductId, normalizedSellerId);

  const product = await Product.findOne({
    where: {
      sellerId: sellerIdForWhere,
      id: normalizedProductId,
    },
    include: buildInclude(),
  });

  if (!product) {
    throw createError(
      "Product not found or you do not have permission to access it.",
      404,
      "PRODUCT_NOT_FOUND"
    );
  }

  return product;
}

/* =========================================================
   LIST SELLER PRODUCTS
========================================================= */

async function listProducts(sellerId, query = {}) {
  /* SELLER VALIDATION */
  const normalizedSellerId = validateSellerId(sellerId);

  /* SELLER ID SAFETY */
  const numericSellerId = Number(normalizedSellerId);

  if (
    !Number.isSafeInteger(numericSellerId) ||
    numericSellerId < SELLER_ID_LIMITS.MIN
  ) {
    throw createError(
      "Seller ID must be a positive integer.",
      400,
      "INVALID_SELLER_ID"
    );
  }

  /* QUERY DEFAULT */
  if (query === undefined || query === null) query = {};

  if (!isPlainObject(query)) {
    throw createError(
      "Product query must be an object.",
      400,
      "INVALID_PRODUCT_QUERY"
    );
  }

  /* QUERY FIELD VALIDATION */
  validateQueryFields(query);

  /* LOG */
  logListStart(normalizedSellerId, query);

  /* PAGE / LIMIT / OFFSET */
  const page = validatePage(query.page);
  const limit = validateLimit(query.limit);
  const offset = (page - 1) * limit;

  /* WHERE */
  const where = {
    sellerId: coerceSellerIdForWhere(normalizedSellerId),
  };

  /* SEARCH */
  const search = normalizeSearch(query.search);

  if (search) {
    const escapedSearch = escapeLikeSearch(search);
    const searchPattern = `%${escapedSearch}%`;

    where[Op.or] = [
      { name: { [Op.like]: searchPattern } },
      { sku: { [Op.like]: searchPattern } },
      { brand: { [Op.like]: searchPattern } },
    ];
  }

  /* STATUS */
  const status = normalizeStatus(query.status);
  if (status) where.status = status;

  /* CATEGORY */
  const categoryId = validateUUIDFilter(
    query.categoryId,
    "Category ID",
    "INVALID_CATEGORY_ID"
  );
  if (categoryId) where.categoryId = categoryId;

  /* SUBCATEGORY */
  const subcategoryId = validateUUIDFilter(
    query.subcategoryId,
    "Subcategory ID",
    "INVALID_SUBCATEGORY_ID"
  );
  if (subcategoryId) where.subcategoryId = subcategoryId;

  /* SUB-SUBCATEGORY */
  const subSubcategoryId = validateUUIDFilter(
    query.subSubcategoryId,
    "Sub-subcategory ID",
    "INVALID_SUB_SUBCATEGORY_ID"
  );
  if (subSubcategoryId) where.subSubcategoryId = subSubcategoryId;

  /* DRAFT */
  let isDraft = null;
  if (
    query.isDraft !== undefined &&
    query.isDraft !== null &&
    query.isDraft !== ""
  ) {
    isDraft = parseBoolean(query.isDraft, "isDraft");
    where.isDraft = isDraft;
  }

  /* SORT */
  const sortBy = normalizeSortField(query.sortBy);
  const sortDirection = normalizeSortDirection(query.sortOrder);

  /* FINAL QUERY LOG */
  console.log("► PAGE         :", page);
  console.log("► LIMIT        :", limit);
  console.log("► OFFSET       :", offset);
  console.log("► SEARCH       :", search);
  console.log("► STATUS       :", status);
  console.log("► CATEGORY     :", categoryId);
  console.log("► SUBCATEGORY  :", subcategoryId);
  console.log("► SUB-SUBCAT   :", subSubcategoryId);
  console.log("► IS DRAFT     :", isDraft);
  console.log("► SORT BY      :", sortBy);
  console.log("► SORT ORDER   :", sortDirection);
  console.log("════════════════════════════════════════════════════════\n");

  /* DATABASE QUERY */
  const result = await Product.findAndCountAll({
    where,
    include: buildInclude(),

    /**
     * `distinct: true` deduplicates the COUNT when hasOne
     * relations create extra rows. The hasMany relations use
     * `separate: true` and therefore do not affect the count.
     */
    distinct: true,
    col: "id",

    limit,
    offset,

    order: [
      [sortBy, sortDirection],
      ["id", "ASC"],
    ],
  });

  /* TOTAL / TOTAL PAGES */
  const total = Number(result.count);

  const totalPages = total > 0 ? Math.ceil(total / limit) : 0;

  const hasNextPage = page < totalPages;
  const hasPreviousPage = page > 1 && totalPages > 0;

  /* RETURN */
  return {
    products: result.rows,
    pagination: {
      page,
      limit,
      total,
      totalPages,
      hasNextPage,
      hasPreviousPage,
    },
  };
}

/* =========================================================
   LOGGING
========================================================= */

function logGetStart(productId, sellerId) {
  console.log(
    "\n╔══════════════════════════════════════════════════════╗"
  );
  console.log("║  SJR CROWNIA — GET PRODUCT SERVICE                  ║");
  console.log(
    "╚══════════════════════════════════════════════════════╝"
  );
  console.log("► PRODUCT ID :", productId);
  console.log("► SELLER ID  :", sellerId);
  console.log("════════════════════════════════════════════════════════\n");
}

function logListStart(sellerId, query) {
  console.log(
    "\n╔══════════════════════════════════════════════════════╗"
  );
  console.log("║  SJR CROWNIA — LIST PRODUCTS SERVICE                ║");
  console.log(
    "╚══════════════════════════════════════════════════════╝"
  );
  console.log("► SELLER ID :", sellerId);
  console.log("► QUERY     :", JSON.stringify(query || {}));
  console.log("════════════════════════════════════════════════════════\n");
}

/* =========================================================
   EXPORTS
========================================================= */

module.exports = {
  /* Main services */
  getProduct,
  listProducts,

  /* Include builder */
  buildInclude,

  /* Validation helpers */
  validateProductId,
  validateUUIDFilter,
  validatePage,
  validateLimit,
  parseInteger,
  parseBoolean,
  normalizeSearch,
  normalizeStatus,
  normalizeSortField,
  normalizeSortDirection,

  /* Security/helper */
  validateQueryFields,
  escapeLikeSearch,
  coerceSellerIdForWhere,

  /* Constants */
  PRODUCT_STATUSES,
  PRODUCT_STATUS_SET,
  ALLOWED_SORT_FIELDS,
  PAGINATION_LIMITS,
  SEARCH_LIMITS,
};