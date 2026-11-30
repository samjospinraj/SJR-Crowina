"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER PRODUCT DRAFT CONTROLLER

   FILE:
   src/controllers/seller/product/productDraftController.js
========================================================= */

const { isUUID } = require("validator");

const {
  createProduct,
} = require("../../../services/seller/product/createProductService");

const {
  updateProduct,
} = require("../../../services/seller/product/updateProductService");

const {
  deleteProduct,
} = require("../../../services/seller/product/deleteProductService");

const {
  getProduct,
  listProducts,
} = require("../../../services/seller/product/getProductService");

const {
  validateBasicProductPayload,
} = require(
  "../../../services/seller/product/productValidationService"
);

/* =========================================================
   CONSTANTS
========================================================= */

const IS_PRODUCTION = process.env.NODE_ENV === "production";

const MAX_BODY_KEYS = 100;

/* =========================================================
   LIMITS
========================================================= */

const LIMITS = Object.freeze({
  NAME_MIN: 2,
  NAME_MAX: 180,

  PRODUCT_TYPE_MIN: 2,
  PRODUCT_TYPE_MAX: 40,

  CATEGORY_ID_LENGTH: 36,

  SHORT_DESCRIPTION_MIN: 5,
  SHORT_DESCRIPTION_MAX: 500,

  DESCRIPTION_MIN: 20,
  DESCRIPTION_MAX: 10000,

  BRAND_MIN: 2,
  BRAND_MAX: 120,

  MANUFACTURER_MIN: 2,
  MANUFACTURER_MAX: 180,

  COUNTRY_MIN: 2,
  COUNTRY_MAX: 100,

  BADGE_MIN: 2,
  BADGE_MAX: 60,

  BATCH_NUMBER_MIN: 1,
  BATCH_NUMBER_MAX: 100,

  FSSAI_MIN: 5,
  FSSAI_MAX: 100,

  UNIT_MIN: 1,
  UNIT_MAX: 40,

  SKU_MIN: 2,
  SKU_MAX: 100,

  PRICE_MIN: 0.01,
  PRICE_MAX: 9999999999.99,

  OLD_PRICE_MIN: 0.01,
  OLD_PRICE_MAX: 9999999999.99,

  DISCOUNT_PERCENT_MIN: 0,
  DISCOUNT_PERCENT_MAX: 100,

  TAX_PERCENT_MIN: 0,
  TAX_PERCENT_MAX: 100,

  GST_PERCENT_MIN: 0,
  GST_PERCENT_MAX: 100,

  CURRENCY_MIN: 3,
  CURRENCY_MAX: 10,

  STOCK_MIN: 0,
  STOCK_MAX: 1000000000,

  LOW_STOCK_ALERT_MIN: 0,
  LOW_STOCK_ALERT_MAX: 1000000000,

  MINIMUM_ORDER_QTY_MIN: 1,
  MINIMUM_ORDER_QTY_MAX: 10,

  TAG_MAX_COUNT: 20,
  TAG_MIN: 1,
  TAG_MAX: 40,

  DATE_MAX: 100,

  MEDIA_MAX: 20,
  VARIANTS_MAX: 100,
  SPECIFICATIONS_MAX: 100,
  USAGE_STEPS_MAX: 50,

  SEARCH_MAX: 180,
  PAGE_MIN: 1,
  PAGE_MAX: 1000000,
  LIMIT_MIN: 1,
  LIMIT_MAX: 100,
});

/* =========================================================
   DEFAULTS
   ---------------------------------------------------------
   ✅ FIX: added `currency` default.
========================================================= */

const DEFAULTS = Object.freeze({
  minimumOrderQty: 1,
  lowStockAlert: 5,
  currency: "INR",
});

/* =========================================================
   CANONICAL PRODUCT TYPES
========================================================= */

const PRODUCT_TYPES = new Set([
  "FOOD_DAIRY",
  "GROCERY",
  "ELECTRONICS",
  "MOBILES",
  "FASHION",
  "FURNITURE",
  "BEAUTY",
  "SPORTS",
  "AUTOMOTIVE",
  "BOOKS",
  "TOYS",
  "JEWELLERY",
  "PET",
  "GARDEN",
  "DIGITAL",
  "GENERAL",
]);

/* =========================================================
   ALLOWED CURRENCIES
========================================================= */

const ALLOWED_CURRENCIES = Object.freeze(["INR"]);

/* =========================================================
   ALLOWED PRODUCT FIELDS
   ---------------------------------------------------------
   ✅ FIX: added `currency`, `pricing`, `inventory`, `dates`.
========================================================= */

const ALLOWED_PRODUCT_FIELDS = new Set([
  /* Basic */
  "name",
  "productType",

  /* Category */
  "categoryId",
  "subcategoryId",
  "subSubcategoryId",

  /* Description */
  "shortDescription",
  "description",

  /* Pricing (flat + nested) */
  "price",
  "oldPrice",
  "discountPercent",
  "taxPercent",
  "gstPercent",
  "currency",        // ✅ FIX
  "pricing",         // ✅ FIX (nested parent)

  /* Inventory (flat + nested) */
  "stockQuantity",
  "lowStockAlert",
  "minimumOrderQty",
  "minOrderQty",
  "inventory",       // ✅ FIX (nested parent)

  /* Unit / SKU */
  "unit",
  "sku",

  /* Descriptive */
  "brand",
  "manufacturer",
  "countryOfOrigin",
  "badge",
  "batchNumber",
  "fssaiLicenseNumber",

  /* Dates (flat + nested) */
  "manufacturingDate",
  "expiryDate",
  "returnUntil",
  "dates",           // ✅ FIX (nested parent)

  /* Tags */
  "tags",

  /* Child sections */
  "media",
  "variants",
  "specifications",
  "details",
  "usageSteps",
  "nutrition",
  "shipping",
  "offer",
  "coupon",
  "reward",
  "returnPolicy",
  "warranty",
  "compliance",
]);

/* Frozen array view for consumers / tests */
const ALLOWED_PRODUCT_FIELDS_LIST = Object.freeze([
  ...ALLOWED_PRODUCT_FIELDS,
]);

/* =========================================================
   SERVER CONTROLLED FIELDS
========================================================= */

const PROTECTED_FIELDS = new Set([
  "id",
  "productId",
  "sellerId",
  "seller_id",
  "createdBy",
  "updatedBy",

  "seller",
  "sellerInfo",
  "seller_info",

  "createdAt",
  "updatedAt",
  "deletedAt",

  "isDraft",
  "status",
  "submit",

  "approvedBy",
  "rejectedBy",
  "approvedAt",
  "rejectedAt",
]);

/* =========================================================
   REQUIRED FINAL SUBMIT FIELDS
========================================================= */

const REQUIRED_ON_SUBMIT = Object.freeze([
  "name",
  "productType",
  "categoryId",
  "price",
  "stockQuantity",
  "unit",
  "description",
]);

/* =========================================================
   CONTROL CHARACTERS
========================================================= */

const CONTROL_CHARACTER_PATTERN =
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

/* =========================================================
   HELPERS
========================================================= */

/**
 * SECURITY: Only trust req.seller.
 */
const getSellerId = (req) => {
  const candidates = [req?.seller?.id, req?.seller?.sellerId];

  for (const candidate of candidates) {
    if (
      candidate !== undefined &&
      candidate !== null &&
      candidate !== ""
    ) {
      return candidate;
    }
  }

  return null;
};

const isPlainObject = (value) => {
  if (value === null || typeof value !== "object") return false;
  if (Array.isArray(value)) return false;

  const prototype = Object.getPrototypeOf(value);

  return prototype === Object.prototype || prototype === null;
};

const hasOwn = (obj, key) =>
  Object.prototype.hasOwnProperty.call(obj, key);

/* =========================================================
   VALIDATION ERROR
========================================================= */

const createValidationError = (
  message,
  code = "PRODUCT_DRAFT_VALIDATION_ERROR",
  statusCode = 422,
  details = undefined
) => {
  const error = new Error(message);

  error.name = "ProductDraftValidationError";
  error.code = code;
  error.statusCode = statusCode;
  error.status = statusCode;

  if (details !== undefined) {
    error.details = details;
  }

  return error;
};

/* =========================================================
   STRING VALIDATOR
========================================================= */

const validateString = (
  value,
  field,
  {
    required = false,
    min,
    max,
    allowNull = true,
  } = {}
) => {
  if (value === undefined) {
    if (required) {
      throw createValidationError(
        `${field} is required.`,
        `${field.toUpperCase()}_REQUIRED`
      );
    }

    if (!allowNull) {
      throw createValidationError(
        `${field} cannot be omitted.`,
        `${field.toUpperCase()}_REQUIRED`
      );
    }

    return undefined;
  }

  if (value === null) {
    if (required) {
      throw createValidationError(
        `${field} is required.`,
        `${field.toUpperCase()}_REQUIRED`
      );
    }

    if (allowNull) return null;

    throw createValidationError(
      `${field} cannot be null.`,
      `${field.toUpperCase()}_NULL`
    );
  }

  if (typeof value !== "string") {
    throw createValidationError(
      `${field} must be a string.`,
      `INVALID_${field.toUpperCase()}`
    );
  }

  if (CONTROL_CHARACTER_PATTERN.test(value)) {
    throw createValidationError(
      `${field} contains invalid control characters.`,
      `${field.toUpperCase()}_INVALID_CHARACTERS`
    );
  }

  const trimmed = value.trim();

  if (trimmed.length === 0) {
    if (required) {
      throw createValidationError(
        `${field} is required.`,
        `${field.toUpperCase()}_REQUIRED`
      );
    }

    return null;
  }

  if (min !== undefined && trimmed.length < min) {
    throw createValidationError(
      `${field} must contain at least ${min} characters.`,
      `${field.toUpperCase()}_MIN_LENGTH`
    );
  }

  if (max !== undefined && trimmed.length > max) {
    throw createValidationError(
      `${field} must not exceed ${max} characters.`,
      `${field.toUpperCase()}_MAX_LENGTH`
    );
  }

  return trimmed;
};

/* =========================================================
   NUMBER VALIDATOR
========================================================= */

const validateNumber = (
  value,
  field,
  {
    required = false,
    min,
    max,
    integer = false,
  } = {}
) => {
  if (value === undefined || value === null || value === "") {
    if (required) {
      throw createValidationError(
        `${field} is required.`,
        `${field.toUpperCase()}_REQUIRED`
      );
    }

    return undefined;
  }

  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw createValidationError(
      `${field} must be a valid number (numeric strings are not accepted).`,
      `INVALID_${field.toUpperCase()}`
    );
  }

  if (integer && !Number.isInteger(value)) {
    throw createValidationError(
      `${field} must be an integer.`,
      `${field.toUpperCase()}_MUST_BE_INTEGER`
    );
  }

  if (min !== undefined && value < min) {
    throw createValidationError(
      `${field} must be at least ${min}.`,
      `${field.toUpperCase()}_MIN_VALUE`
    );
  }

  if (max !== undefined && value > max) {
    throw createValidationError(
      `${field} must not exceed ${max}.`,
      `${field.toUpperCase()}_MAX_VALUE`
    );
  }

  return value;
};

/* =========================================================
   UUID VALIDATOR
========================================================= */

const validateUUID = (
  value,
  field,
  { required = false } = {}
) => {
  if (value === undefined || value === null || value === "") {
    if (required) {
      throw createValidationError(
        `${field} is required.`,
        `${field.toUpperCase()}_REQUIRED`
      );
    }

    return undefined;
  }

  if (typeof value !== "string") {
    throw createValidationError(
      `${field} must be a string.`,
      `INVALID_${field.toUpperCase()}`
    );
  }

  const normalized = value.trim();

  if (!isUUID(normalized, 4)) {
    throw createValidationError(
      `${field} must be a valid UUID v4.`,
      `INVALID_${field.toUpperCase()}`
    );
  }

  return normalized.toLowerCase();
};

/* =========================================================
   PRODUCT ID VALIDATOR
========================================================= */

const validateProductId = (productId) => {
  if (
    productId === undefined ||
    productId === null ||
    productId === ""
  ) {
    throw createValidationError(
      "Product ID is required.",
      "PRODUCT_ID_REQUIRED",
      400
    );
  }

  if (typeof productId !== "string" || !isUUID(productId, 4)) {
    throw createValidationError(
      "Invalid product ID. A UUID v4 value is required.",
      "INVALID_PRODUCT_ID",
      400
    );
  }

  return productId.toLowerCase();
};

/* =========================================================
   PRODUCT TYPE VALIDATOR
========================================================= */

const validateProductType = (
  value,
  { required = false } = {}
) => {
  if (value === undefined || value === null || value === "") {
    if (required) {
      throw createValidationError(
        "productType is required.",
        "PRODUCT_TYPE_REQUIRED"
      );
    }

    return undefined;
  }

  if (typeof value !== "string") {
    throw createValidationError(
      "productType must be a string.",
      "INVALID_PRODUCT_TYPE"
    );
  }

  const normalized = value.trim().toUpperCase();

  if (normalized.length < LIMITS.PRODUCT_TYPE_MIN) {
    throw createValidationError(
      `productType must contain at least ${LIMITS.PRODUCT_TYPE_MIN} characters.`,
      "PRODUCT_TYPE_MIN_LENGTH"
    );
  }

  if (normalized.length > LIMITS.PRODUCT_TYPE_MAX) {
    throw createValidationError(
      `productType must not exceed ${LIMITS.PRODUCT_TYPE_MAX} characters.`,
      "PRODUCT_TYPE_MAX_LENGTH"
    );
  }

  if (!PRODUCT_TYPES.has(normalized)) {
    throw createValidationError(
      `productType must be one of: ${[...PRODUCT_TYPES].join(", ")}.`,
      "INVALID_PRODUCT_TYPE"
    );
  }

  return normalized;
};

/* =========================================================
   CURRENCY VALIDATOR — India-only
========================================================= */

const validateCurrency = (value) => {
  if (value === undefined || value === null || value === "") {
    return DEFAULTS.currency;
  }

  if (typeof value !== "string") {
    throw createValidationError(
      "currency must be a string.",
      "INVALID_CURRENCY"
    );
  }

  const normalized = value.trim().toUpperCase();

  if (
    normalized.length < LIMITS.CURRENCY_MIN ||
    normalized.length > LIMITS.CURRENCY_MAX
  ) {
    throw createValidationError(
      `currency must be between ${LIMITS.CURRENCY_MIN} and ${LIMITS.CURRENCY_MAX} characters.`,
      "INVALID_CURRENCY"
    );
  }

  if (!/^[A-Z0-9]+$/.test(normalized)) {
    throw createValidationError(
      "currency may contain only letters and numbers.",
      "INVALID_CURRENCY"
    );
  }

  if (!ALLOWED_CURRENCIES.includes(normalized)) {
    throw createValidationError(
      `Only Indian Rupee (INR) is allowed. Received '${normalized}'.`,
      "INVALID_CURRENCY"
    );
  }

  return normalized;
};

/* =========================================================
   REQUEST BODY VALIDATION
========================================================= */

const validateBody = (body, { allowEmpty = false } = {}) => {
  if (body === undefined || body === null) {
    if (allowEmpty) return {};

    throw createValidationError(
      "Request body is required.",
      "REQUEST_BODY_REQUIRED"
    );
  }

  if (!isPlainObject(body)) {
    throw createValidationError(
      "Request body must be a valid JSON object.",
      "INVALID_REQUEST_BODY"
    );
  }

  const keys = Object.keys(body);

  if (keys.length > MAX_BODY_KEYS) {
    throw createValidationError(
      `Request body contains too many fields. Maximum allowed is ${MAX_BODY_KEYS}.`,
      "TOO_MANY_REQUEST_FIELDS"
    );
  }

  if (!allowEmpty && keys.length === 0) {
    throw createValidationError(
      "At least one product field is required.",
      "EMPTY_PRODUCT_BODY"
    );
  }

  return body;
};

/* =========================================================
   PROTECTED FIELD VALIDATION
========================================================= */

const rejectProtectedFields = (body) => {
  const found = Object.keys(body).filter((field) =>
    PROTECTED_FIELDS.has(field)
  );

  if (found.length > 0) {
    throw createValidationError(
      `Server-controlled field(s) are not allowed: ${found.join(", ")}.`,
      "PROTECTED_FIELDS_NOT_ALLOWED",
      422,
      { fields: found }
    );
  }

  return body;
};

/* =========================================================
   ALLOWED FIELD VALIDATION
========================================================= */

const validateAllowedFields = (body) => {
  const unknown = Object.keys(body).filter(
    (field) => !ALLOWED_PRODUCT_FIELDS.has(field)
  );

  if (unknown.length > 0) {
    throw createValidationError(
      `Unsupported product field(s): ${unknown.join(", ")}.`,
      "UNKNOWN_PRODUCT_FIELDS",
      422,
      { fields: unknown }
    );
  }

  return body;
};

/* =========================================================
   MINIMUM ORDER QTY ALIAS
========================================================= */

const normalizeMinimumOrderQtyAlias = (body) => {
  const hasCanonical = hasOwn(body, "minimumOrderQty");
  const hasAlias = hasOwn(body, "minOrderQty");

  if (hasCanonical && hasAlias) {
    if (body.minimumOrderQty !== body.minOrderQty) {
      throw createValidationError(
        "minimumOrderQty and minOrderQty must match.",
        "CONFLICTING_MIN_ORDER_QTY"
      );
    }

    delete body.minOrderQty;
    return body;
  }

  if (!hasCanonical && hasAlias) {
    body.minimumOrderQty = body.minOrderQty;
    delete body.minOrderQty;
  }

  return body;
};

/* =========================================================
   TAG VALIDATION
========================================================= */

const validateTags = (body) => {
  if (!hasOwn(body, "tags")) return;

  if (body.tags === null) {
    body.tags = null;
    return;
  }

  if (!Array.isArray(body.tags)) {
    throw createValidationError("tags must be an array.", "INVALID_TAGS");
  }

  if (body.tags.length > LIMITS.TAG_MAX_COUNT) {
    throw createValidationError(
      `tags cannot contain more than ${LIMITS.TAG_MAX_COUNT} items.`,
      "TOO_MANY_TAGS"
    );
  }

  const normalized = [];

  for (let i = 0; i < body.tags.length; i++) {
    const tag = body.tags[i];

    if (typeof tag !== "string") {
      throw createValidationError(
        `tags[${i}] must be a string.`,
        "INVALID_TAG",
        422,
        { field: `tags[${i}]` }
      );
    }

    const trimmed = tag.trim();

    if (trimmed.length < LIMITS.TAG_MIN) {
      throw createValidationError(
        `tags[${i}] must contain at least ${LIMITS.TAG_MIN} character.`,
        "TAG_MIN_LENGTH"
      );
    }

    if (trimmed.length > LIMITS.TAG_MAX) {
      throw createValidationError(
        `tags[${i}] must not exceed ${LIMITS.TAG_MAX} characters.`,
        "TAG_MAX_LENGTH"
      );
    }

    normalized.push(trimmed);
  }

  const lower = normalized.map((tag) => tag.toLowerCase());

  if (new Set(lower).size !== lower.length) {
    throw createValidationError(
      "Duplicate tags are not allowed.",
      "DUPLICATE_TAGS"
    );
  }

  body.tags = normalized;
};

/* =========================================================
   DATE VALIDATION
========================================================= */

const STRICT_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const validateDateField = (body, field, { strict = true } = {}) => {
  if (!hasOwn(body, field)) return;

  const value = body[field];

  if (value === null || value === undefined) {
    body[field] = null;
    return;
  }

  if (typeof value !== "string") {
    throw createValidationError(
      `${field} must be a string.`,
      `INVALID_${field.toUpperCase()}`
    );
  }

  const trimmed = value.trim();

  if (trimmed.length === 0) {
    body[field] = null;
    return;
  }

  if (trimmed.length > LIMITS.DATE_MAX) {
    throw createValidationError(
      `${field} must not exceed ${LIMITS.DATE_MAX} characters.`,
      `${field.toUpperCase()}_MAX_LENGTH`
    );
  }

  if (strict && !STRICT_DATE_REGEX.test(trimmed)) {
    throw createValidationError(
      `${field} must be in YYYY-MM-DD format.`,
      `INVALID_${field.toUpperCase()}`
    );
  }

  const parsed = new Date(trimmed);

  if (Number.isNaN(parsed.getTime())) {
    throw createValidationError(
      `${field} must contain a valid date.`,
      `INVALID_${field.toUpperCase()}`
    );
  }

  if (strict) {
    const [y, m, d] = trimmed.split("-").map(Number);
    const check = new Date(Date.UTC(y, m - 1, d));

    if (
      check.getUTCFullYear() !== y ||
      check.getUTCMonth() !== m - 1 ||
      check.getUTCDate() !== d
    ) {
      throw createValidationError(
        `${field} is not a valid calendar date.`,
        `INVALID_${field.toUpperCase()}`
      );
    }
  }

  body[field] = trimmed;
};

/* =========================================================
   CHILD ARRAY VALIDATION
========================================================= */

const validateChildArrays = (body) => {
  const childArrayLimits = [
    ["media", LIMITS.MEDIA_MAX],
    ["variants", LIMITS.VARIANTS_MAX],
    ["specifications", LIMITS.SPECIFICATIONS_MAX],
    ["usageSteps", LIMITS.USAGE_STEPS_MAX],
  ];

  for (const [field, max] of childArrayLimits) {
    if (!hasOwn(body, field)) continue;

    const value = body[field];

    if (value === null) continue;

    if (!Array.isArray(value)) {
      throw createValidationError(
        `${field} must be an array.`,
        `INVALID_${field.toUpperCase()}`
      );
    }

    if (value.length > max) {
      throw createValidationError(
        `${field} cannot contain more than ${max} items.`,
        `TOO_MANY_${field.toUpperCase()}`
      );
    }

    value.forEach((item, index) => {
      if (!isPlainObject(item)) {
        throw createValidationError(
          `${field}[${index}] must be an object.`,
          `INVALID_${field.toUpperCase()}_ITEM`,
          422,
          { field: `${field}[${index}]` }
        );
      }
    });
  }
};

/* =========================================================
   CROSS-FIELD VALIDATION
========================================================= */

const validateCrossFields = (body, { submit = false } = {}) => {
  if (
    typeof body.oldPrice === "number" &&
    typeof body.price === "number" &&
    body.oldPrice < body.price
  ) {
    throw createValidationError(
      "oldPrice must be greater than or equal to price.",
      "INVALID_OLD_PRICE"
    );
  }

  if (
    typeof body.oldPrice === "number" &&
    typeof body.price === "number" &&
    typeof body.discountPercent === "number" &&
    body.oldPrice > 0
  ) {
    const calculated =
      ((body.oldPrice - body.price) / body.oldPrice) * 100;

    if (Math.abs(calculated - body.discountPercent) > 0.5) {
      throw createValidationError(
        "discountPercent does not match oldPrice and price.",
        "DISCOUNT_PERCENT_MISMATCH"
      );
    }
  }

  if (
    typeof body.minimumOrderQty === "number" &&
    typeof body.stockQuantity === "number" &&
    body.minimumOrderQty > body.stockQuantity
  ) {
    throw createValidationError(
      "minimumOrderQty cannot be greater than stockQuantity.",
      "INVALID_MINIMUM_ORDER_QTY"
    );
  }

  /*
   * ✅ Only enforce when stock is actually available
   * (stock === 0 means out-of-stock; alert can be anything).
   */
  if (
    typeof body.lowStockAlert === "number" &&
    typeof body.stockQuantity === "number" &&
    body.stockQuantity > 0 &&
    body.lowStockAlert > body.stockQuantity
  ) {
    throw createValidationError(
      "lowStockAlert cannot exceed stockQuantity.",
      "INVALID_LOW_STOCK_ALERT"
    );
  }

  if (
    body.manufacturingDate &&
    body.expiryDate &&
    new Date(body.manufacturingDate) > new Date(body.expiryDate)
  ) {
    throw createValidationError(
      "manufacturingDate cannot be later than expiryDate.",
      "INVALID_MANUFACTURING_EXPIRY_DATE"
    );
  }

  if (
    body.manufacturingDate &&
    body.returnUntil &&
    new Date(body.manufacturingDate) > new Date(body.returnUntil)
  ) {
    throw createValidationError(
      "manufacturingDate cannot be later than returnUntil.",
      "INVALID_MANUFACTURING_RETURN_DATE"
    );
  }

  if (
    body.returnUntil &&
    body.expiryDate &&
    new Date(body.returnUntil) > new Date(body.expiryDate)
  ) {
    throw createValidationError(
      "returnUntil cannot be later than expiryDate.",
      "INVALID_RETURN_EXPIRY_DATE"
    );
  }

  if (submit) {
    const missing = [];

    for (const field of REQUIRED_ON_SUBMIT) {
      const value = body[field];

      const missingValue =
        value === undefined ||
        value === null ||
        value === "" ||
        (typeof value === "string" && value.trim() === "");

      if (missingValue) missing.push(field);
    }

    if (missing.length > 0) {
      throw createValidationError(
        `Missing required field(s) on submit: ${missing.join(", ")}.`,
        "REQUIRED_ON_SUBMIT",
        422,
        { missing }
      );
    }
  }
};

/* =========================================================
   PRODUCT FIELD VALIDATION
========================================================= */

const validateProductFields = (
  body,
  { submit = false, create = false } = {}
) => {
  normalizeMinimumOrderQtyAlias(body);

  if (submit) {
    for (const field of REQUIRED_ON_SUBMIT) {
      if (!hasOwn(body, field)) {
        throw createValidationError(
          `${field} is required on submit.`,
          `${field.toUpperCase()}_REQUIRED`
        );
      }
    }
  }

  /* NAME */
  if (hasOwn(body, "name") || submit) {
    body.name = validateString(body.name, "name", {
      required: submit,
      min: LIMITS.NAME_MIN,
      max: LIMITS.NAME_MAX,
    });
  }

  /* PRODUCT TYPE */
  if (hasOwn(body, "productType") || submit) {
    body.productType = validateProductType(body.productType, {
      required: submit,
    });
  }

  /* CATEGORY */
  if (hasOwn(body, "categoryId") || submit) {
    body.categoryId = validateUUID(body.categoryId, "categoryId", {
      required: submit,
    });
  }

  /* SUBCATEGORY */
  if (hasOwn(body, "subcategoryId")) {
    body.subcategoryId = validateUUID(
      body.subcategoryId,
      "subcategoryId"
    );
  }

  /* SUB-SUBCATEGORY */
  if (hasOwn(body, "subSubcategoryId")) {
    body.subSubcategoryId = validateUUID(
      body.subSubcategoryId,
      "subSubcategoryId"
    );
  }

  /* SHORT DESCRIPTION */
  if (hasOwn(body, "shortDescription")) {
    body.shortDescription = validateString(
      body.shortDescription,
      "shortDescription",
      {
        min: LIMITS.SHORT_DESCRIPTION_MIN,
        max: LIMITS.SHORT_DESCRIPTION_MAX,
      }
    );
  }

  /* DESCRIPTION */
  if (hasOwn(body, "description") || submit) {
    body.description = validateString(body.description, "description", {
      required: submit,
      min: LIMITS.DESCRIPTION_MIN,
      max: LIMITS.DESCRIPTION_MAX,
    });
  }

  /* STRING FIELDS */
  const stringFields = [
    ["brand", LIMITS.BRAND_MIN, LIMITS.BRAND_MAX],
    ["manufacturer", LIMITS.MANUFACTURER_MIN, LIMITS.MANUFACTURER_MAX],
    ["countryOfOrigin", LIMITS.COUNTRY_MIN, LIMITS.COUNTRY_MAX],
    ["badge", LIMITS.BADGE_MIN, LIMITS.BADGE_MAX],
    ["batchNumber", LIMITS.BATCH_NUMBER_MIN, LIMITS.BATCH_NUMBER_MAX],
    ["fssaiLicenseNumber", LIMITS.FSSAI_MIN, LIMITS.FSSAI_MAX],
    ["unit", LIMITS.UNIT_MIN, LIMITS.UNIT_MAX],
    ["sku", LIMITS.SKU_MIN, LIMITS.SKU_MAX],
  ];

  for (const [field, min, max] of stringFields) {
    if (hasOwn(body, field) || (field === "unit" && submit)) {
      body[field] = validateString(body[field], field, {
        required: field === "unit" ? submit : false,
        min,
        max,
      });

      if (field === "sku" && body.sku) {
        body.sku = body.sku.toUpperCase();

        if (!/^[A-Z0-9_-]+$/.test(body.sku)) {
          throw createValidationError(
            "sku may contain only uppercase letters, numbers, underscore and hyphen.",
            "INVALID_SKU_FORMAT"
          );
        }
      }

      if (
        field === "fssaiLicenseNumber" &&
        body.fssaiLicenseNumber &&
        !/^[A-Z0-9./_-]+$/i.test(body.fssaiLicenseNumber)
      ) {
        throw createValidationError(
          "fssaiLicenseNumber contains invalid characters.",
          "INVALID_FSSAI_LICENSE_NUMBER"
        );
      }
    }
  }

  /* PRICE */
  if (hasOwn(body, "price") || submit) {
    body.price = validateNumber(body.price, "price", {
      required: submit,
      min: LIMITS.PRICE_MIN,
      max: LIMITS.PRICE_MAX,
    });
  }

  /* OLD PRICE */
  if (hasOwn(body, "oldPrice")) {
    body.oldPrice = validateNumber(body.oldPrice, "oldPrice", {
      min: LIMITS.OLD_PRICE_MIN,
      max: LIMITS.OLD_PRICE_MAX,
    });
  }

  /* DISCOUNT % */
  if (hasOwn(body, "discountPercent")) {
    body.discountPercent = validateNumber(
      body.discountPercent,
      "discountPercent",
      {
        min: LIMITS.DISCOUNT_PERCENT_MIN,
        max: LIMITS.DISCOUNT_PERCENT_MAX,
      }
    );
  }

  /* TAX % */
  if (hasOwn(body, "taxPercent")) {
    body.taxPercent = validateNumber(body.taxPercent, "taxPercent", {
      min: LIMITS.TAX_PERCENT_MIN,
      max: LIMITS.TAX_PERCENT_MAX,
    });
  }

  /* GST % */
  if (hasOwn(body, "gstPercent")) {
    body.gstPercent = validateNumber(body.gstPercent, "gstPercent", {
      min: LIMITS.GST_PERCENT_MIN,
      max: LIMITS.GST_PERCENT_MAX,
    });
  }

  /* ✅ CURRENCY — India-only */
  if (hasOwn(body, "currency")) {
    body.currency = validateCurrency(body.currency);
  }

  /* STOCK */
  if (hasOwn(body, "stockQuantity") || submit) {
    body.stockQuantity = validateNumber(
      body.stockQuantity,
      "stockQuantity",
      {
        required: submit,
        min: LIMITS.STOCK_MIN,
        max: LIMITS.STOCK_MAX,
        integer: true,
      }
    );
  }

  /* LOW STOCK ALERT */
  if (hasOwn(body, "lowStockAlert")) {
    body.lowStockAlert = validateNumber(
      body.lowStockAlert,
      "lowStockAlert",
      {
        min: LIMITS.LOW_STOCK_ALERT_MIN,
        max: LIMITS.LOW_STOCK_ALERT_MAX,
        integer: true,
      }
    );
  }

  /* MINIMUM ORDER QTY */
  if (hasOwn(body, "minimumOrderQty")) {
    body.minimumOrderQty = validateNumber(
      body.minimumOrderQty,
      "minimumOrderQty",
      {
        min: LIMITS.MINIMUM_ORDER_QTY_MIN,
        max: LIMITS.MINIMUM_ORDER_QTY_MAX,
        integer: true,
      }
    );
  }

  /* DEFAULTS (create only) */
  if (create && !hasOwn(body, "minimumOrderQty")) {
    body.minimumOrderQty = DEFAULTS.minimumOrderQty;
  }

  if (create && !hasOwn(body, "lowStockAlert")) {
    body.lowStockAlert = DEFAULTS.lowStockAlert;
  }

  /* ✅ Currency default on create */
  if (create && !hasOwn(body, "currency")) {
    body.currency = DEFAULTS.currency;
  }

  /* TAGS */
  validateTags(body);

  /* DATES */
  validateDateField(body, "manufacturingDate");
  validateDateField(body, "expiryDate");
  validateDateField(body, "returnUntil");

  /* CHILD ARRAYS */
  validateChildArrays(body);

  /* CROSS-FIELDS */
  validateCrossFields(body, { submit });

  return body;
};

/* =========================================================
   CENTRAL PRODUCT VALIDATOR
========================================================= */

const runCentralProductValidator = async (
  body,
  { draft = true, submit = false } = {}
) => {
  if (typeof validateBasicProductPayload !== "function") {
    throw createValidationError(
      "Central product validator is not configured.",
      "PRODUCT_VALIDATOR_NOT_CONFIGURED",
      500
    );
  }

  try {
    validateBasicProductPayload(body, {
      draft,
      partial: !submit,
    });
  } catch (error) {
    if (error && Number.isInteger(error.statusCode)) {
      throw error;
    }

    throw createValidationError(
      error?.message || "Product validation failed.",
      error?.code || "PRODUCT_VALIDATION_FAILED",
      422,
      error?.details
    );
  }

  return body;
};

/* =========================================================
   PREPARE PRODUCT BODY
========================================================= */

const prepareProductBody = async (
  input,
  { submit = false, create = false } = {}
) => {
  const body = validateBody(input, {
    allowEmpty: submit === false,
  });

  rejectProtectedFields(body);
  validateAllowedFields(body);

  const normalized = { ...body };

  validateProductFields(normalized, { submit, create });

  await runCentralProductValidator(normalized, {
    draft: !submit,
    submit,
  });

  return normalized;
};

/* =========================================================
   LIST QUERY VALIDATION
========================================================= */

const validateListQuery = (query = {}) => {
  if (!isPlainObject(query)) {
    throw createValidationError(
      "Invalid query parameters.",
      "INVALID_QUERY_PARAMETERS"
    );
  }

  const allowed = new Set([
    "search",
    "categoryId",
    "subcategoryId",
    "subSubcategoryId",
    "page",
    "limit",
    "sortBy",
    "sortOrder",
  ]);

  const unknown = Object.keys(query).filter(
    (field) => !allowed.has(field)
  );

  if (unknown.length > 0) {
    throw createValidationError(
      `Unsupported query parameter(s): ${unknown.join(", ")}.`,
      "UNKNOWN_QUERY_PARAMETERS",
      422,
      { fields: unknown }
    );
  }

  const normalized = {};

  if (query.search !== undefined) {
    if (typeof query.search !== "string") {
      throw createValidationError(
        "search must be a string.",
        "INVALID_SEARCH"
      );
    }

    const search = query.search.trim();

    if (search.length > LIMITS.SEARCH_MAX) {
      throw createValidationError(
        `search must not exceed ${LIMITS.SEARCH_MAX} characters.`,
        "SEARCH_TOO_LONG"
      );
    }

    if (search.length > 0) normalized.search = search;
  }

  for (const field of [
    "categoryId",
    "subcategoryId",
    "subSubcategoryId",
  ]) {
    if (query[field] === undefined) continue;
    normalized[field] = validateUUID(query[field], field);
  }

  if (query.page !== undefined) {
    if (
      typeof query.page !== "string" ||
      !/^\d+$/.test(query.page)
    ) {
      throw createValidationError(
        "page must be a positive integer.",
        "INVALID_PAGE"
      );
    }

    const page = Number(query.page);

    if (page < LIMITS.PAGE_MIN || page > LIMITS.PAGE_MAX) {
      throw createValidationError(
        `page must be between ${LIMITS.PAGE_MIN} and ${LIMITS.PAGE_MAX}.`,
        "PAGE_OUT_OF_RANGE"
      );
    }

    normalized.page = page;
  }

  if (query.limit !== undefined) {
    if (
      typeof query.limit !== "string" ||
      !/^\d+$/.test(query.limit)
    ) {
      throw createValidationError(
        "limit must be a positive integer.",
        "INVALID_LIMIT"
      );
    }

    const limit = Number(query.limit);

    if (limit < LIMITS.LIMIT_MIN || limit > LIMITS.LIMIT_MAX) {
      throw createValidationError(
        `limit must be between ${LIMITS.LIMIT_MIN} and ${LIMITS.LIMIT_MAX}.`,
        "LIMIT_OUT_OF_RANGE"
      );
    }

    normalized.limit = limit;
  }

  if (query.sortBy !== undefined) {
    if (typeof query.sortBy !== "string") {
      throw createValidationError(
        "sortBy must be a string.",
        "INVALID_SORT_BY"
      );
    }

    const sortBy = query.sortBy.trim();

    const allowedSort = new Set([
      "createdAt",
      "updatedAt",
      "name",
      "price",
      "stockQuantity",
    ]);

    if (!allowedSort.has(sortBy)) {
      throw createValidationError(
        "Invalid sortBy field.",
        "INVALID_SORT_BY"
      );
    }

    normalized.sortBy = sortBy;
  }

  if (query.sortOrder !== undefined) {
    if (typeof query.sortOrder !== "string") {
      throw createValidationError(
        "sortOrder must be a string.",
        "INVALID_SORT_ORDER"
      );
    }

    const sortOrder = query.sortOrder.trim().toUpperCase();

    if (sortOrder !== "ASC" && sortOrder !== "DESC") {
      throw createValidationError(
        "sortOrder must be ASC or DESC.",
        "INVALID_SORT_ORDER"
      );
    }

    normalized.sortOrder = sortOrder;
  }

  return normalized;
};

/* =========================================================
   ERROR HANDLER
========================================================= */

const handleError = (res, error) => {
  if (!IS_PRODUCTION) {
    console.error("[SJR CROWNIA] Product Draft Controller Error:", {
      name: error?.name,
      code: error?.code,
      statusCode: error?.statusCode,
      message: error?.message,
    });
  }

  const isValidationError =
    error?.name === "ProductDraftValidationError" ||
    (Number.isInteger(error?.statusCode) && error.statusCode < 500) ||
    (typeof error?.code === "string" &&
      error.code.includes("VALIDATION"));

  if (isValidationError) {
    return res
      .status(
        Number.isInteger(error.statusCode) ? error.statusCode : 422
      )
      .json({
        success: false,
        message: error.message || "Product validation failed.",
        code: error.code || "PRODUCT_DRAFT_VALIDATION_ERROR",
        ...(error.details !== undefined
          ? { details: error.details }
          : {}),
      });
  }

  if (error?.name === "SequelizeValidationError") {
    return res.status(422).json({
      success: false,
      message: "Product validation failed.",
      code: "PRODUCT_DRAFT_VALIDATION_ERROR",
      errors: Array.isArray(error.errors)
        ? error.errors.map((item) => ({
            field: item.path,
            message: item.message,
            value: item.value,
          }))
        : [],
    });
  }

  if (error?.name === "SequelizeUniqueConstraintError") {
    return res.status(409).json({
      success: false,
      message: "A product with the same unique value already exists.",
      code: "PRODUCT_DRAFT_DUPLICATE_ERROR",
      errors: Array.isArray(error.errors)
        ? error.errors.map((item) => ({
            field: item.path,
            message: item.message,
          }))
        : [],
    });
  }

  if (error?.name === "SequelizeForeignKeyConstraintError") {
    return res.status(422).json({
      success: false,
      message: "One or more referenced records do not exist.",
      code: "PRODUCT_DRAFT_FOREIGN_KEY_ERROR",
    });
  }

  if (error?.name === "SequelizeDatabaseError") {
    return res.status(500).json({
      success: false,
      message: "Database error while processing the product.",
      code: "PRODUCT_DRAFT_DATABASE_ERROR",
    });
  }

  const status =
    Number.isInteger(error?.statusCode) &&
    error.statusCode >= 400 &&
    error.statusCode <= 599
      ? error.statusCode
      : Number.isInteger(error?.status) &&
        error.status >= 400 &&
        error.status <= 599
      ? error.status
      : 500;

  const safeMessage =
    status >= 500
      ? "Unable to process product draft."
      : error?.message || "Unable to process product draft.";

  return res.status(status).json({
    success: false,
    message: safeMessage,
    code: error?.code || "PRODUCT_DRAFT_ERROR",
    ...(error?.details !== undefined ? { details: error.details } : {}),
  });
};

/* =========================================================
   REQUIRE AUTHENTICATED SELLER
========================================================= */

const requireSeller = (req, res) => {
  const sellerId = getSellerId(req);

  if (
    sellerId === null ||
    sellerId === undefined ||
    sellerId === ""
  ) {
    res.status(401).json({
      success: false,
      message: "Seller authentication required.",
      code: "SELLER_AUTH_REQUIRED",
    });

    return null;
  }

  return sellerId;
};

/* =========================================================
   CREATE DRAFT
========================================================= */

exports.createDraft = async (req, res) => {
  try {
    const sellerId = requireSeller(req, res);
    if (!sellerId) return;

    const body = await prepareProductBody(
      req.validatedDraft !== undefined ? req.validatedDraft : req.body,
      {
        submit: false,
        create: true,
      }
    );

    const product = await createProduct({
      sellerId,
      body,
      draft: true,
    });

    return res.status(201).json({
      success: true,
      message: "Product draft saved successfully.",
      code: "PRODUCT_DRAFT_CREATED",
      data: { product },
    });
  } catch (error) {
    return handleError(res, error);
  }
};

/* =========================================================
   LIST DRAFTS
========================================================= */

exports.listDrafts = async (req, res) => {
  try {
    const sellerId = requireSeller(req, res);
    if (!sellerId) return;

    const query = validateListQuery(req.query || {});

    const draftQuery = {
      ...query,
      status: "DRAFT",
    };

    const result = await listProducts(sellerId, draftQuery);

    if (Array.isArray(result)) {
      const limit = result.length || query.limit || 20;
      return res.status(200).json({
        success: true,
        message: "Drafts fetched successfully.",
        code: "PRODUCT_DRAFTS_FETCHED",
        data: {
          drafts: result,
          count: result.length,
          total: result.length,
          page: query.page || 1,
          limit,
          totalPages: result.length > 0 ? 1 : 0,
          pagination: {
            page: query.page || 1,
            limit,
            total: result.length,
            totalPages: result.length > 0 ? 1 : 0,
          },
        },
      });
    }

    const drafts = Array.isArray(result?.products)
      ? result.products
      : [];
    const pagination = result?.pagination || {};
    const total = Number.isFinite(pagination.total)
      ? pagination.total
      : drafts.length;
    const page = Number.isFinite(pagination.page)
      ? pagination.page
      : query.page || 1;
    const limit = Number.isFinite(pagination.limit)
      ? pagination.limit
      : query.limit || drafts.length || 20;
    const totalPages = Number.isFinite(pagination.totalPages)
      ? pagination.totalPages
      : limit > 0
      ? Math.ceil(total / limit)
      : 0;

    return res.status(200).json({
      success: true,
      message: "Drafts fetched successfully.",
      code: "PRODUCT_DRAFTS_FETCHED",
      data: {
        drafts,
        count: drafts.length,
        total,
        page,
        limit,
        totalPages,
        pagination: {
          ...pagination,
          page,
          limit,
          total,
          totalPages,
          hasNextPage:
            typeof pagination.hasNextPage === "boolean"
              ? pagination.hasNextPage
              : page < totalPages,
          hasPreviousPage:
            typeof pagination.hasPreviousPage === "boolean"
              ? pagination.hasPreviousPage
              : page > 1 && totalPages > 0,
        },
      },
    });
  } catch (error) {
    return handleError(res, error);
  }
};

/* =========================================================
   GET DRAFT
========================================================= */

exports.getDraft = async (req, res) => {
  try {
    const sellerId = requireSeller(req, res);
    if (!sellerId) return;

    const productId = validateProductId(req.params?.productId);

    const product = await getProduct(productId, sellerId);

    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Draft not found.",
        code: "PRODUCT_DRAFT_NOT_FOUND",
      });
    }

    if (product.status !== "DRAFT") {
      return res.status(409).json({
        success: false,
        message: "This product is not a draft.",
        code: "NOT_A_DRAFT",
        data: {
          productId: product.id,
          status: product.status,
        },
      });
    }

    return res.status(200).json({
      success: true,
      message: "Draft fetched successfully.",
      code: "PRODUCT_DRAFT_FETCHED",
      data: { product },
    });
  } catch (error) {
    return handleError(res, error);
  }
};

/* =========================================================
   UPDATE DRAFT
========================================================= */

exports.updateDraft = async (req, res) => {
  try {
    const sellerId = requireSeller(req, res);
    if (!sellerId) return;

    const productId = validateProductId(req.params?.productId);

    const existing = await getProduct(productId, sellerId);

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: "Draft not found.",
        code: "PRODUCT_DRAFT_NOT_FOUND",
      });
    }

    if (existing.status !== "DRAFT") {
      return res.status(409).json({
        success: false,
        message:
          "Only drafts can be updated via this endpoint. Use the product update endpoint for published products.",
        code: "NOT_A_DRAFT",
        data: {
          productId: existing.id,
          status: existing.status,
        },
      });
    }

    const body = await prepareProductBody(
      req.validatedDraft !== undefined ? req.validatedDraft : req.body,
      {
        submit: false,
        create: false,
      }
    );

    const product = await updateProduct({
      productId,
      sellerId,
      body,
      submit: false,
    });

    return res.status(200).json({
      success: true,
      message: "Product draft updated successfully.",
      code: "PRODUCT_DRAFT_UPDATED",
      data: { product },
    });
  } catch (error) {
    return handleError(res, error);
  }
};

/* =========================================================
   SUBMIT DRAFT
========================================================= */

exports.submitDraft = async (req, res) => {
  try {
    const sellerId = requireSeller(req, res);
    if (!sellerId) return;

    const productId = validateProductId(req.params?.productId);

    let body = {};

    if (req.body !== undefined && req.body !== null) {
      body = validateBody(req.body, { allowEmpty: true });

      rejectProtectedFields(body);
      validateAllowedFields(body);

      body = await prepareProductBody(body, {
        submit: false,
        create: false,
      });
    }

    const product = await updateProduct({
      productId,
      sellerId,
      body,
      submit: true,
    });

    return res.status(200).json({
      success: true,
      message: "Product submitted successfully.",
      code: "PRODUCT_SUBMITTED",
      data: { product },
    });
  } catch (error) {
    return handleError(res, error);
  }
};

/* =========================================================
   DELETE DRAFT
========================================================= */

exports.deleteDraft = async (req, res) => {
  try {
    const sellerId = requireSeller(req, res);
    if (!sellerId) return;

    const productId = validateProductId(req.params?.productId);

    const product = await getProduct(productId, sellerId);

    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Draft not found.",
        code: "PRODUCT_DRAFT_NOT_FOUND",
      });
    }

    if (product.status !== "DRAFT") {
      return res.status(409).json({
        success: false,
        message: "Only drafts can be deleted from this endpoint.",
        code: "NOT_A_DRAFT",
        data: {
          productId: product.id,
          status: product.status,
        },
      });
    }

    await deleteProduct({ productId, sellerId });

    return res.status(200).json({
      success: true,
      message: "Draft deleted successfully.",
      code: "PRODUCT_DRAFT_DELETED",
      data: { productId },
    });
  } catch (error) {
    return handleError(res, error);
  }
};

/* =========================================================
   EXPORT HELPERS
========================================================= */

exports.getSellerId = getSellerId;
exports.validateProductId = validateProductId;
exports.validateBody = validateBody;
exports.validateListQuery = validateListQuery;
exports.validateProductFields = validateProductFields;
exports.prepareProductBody = prepareProductBody;
exports.rejectProtectedFields = rejectProtectedFields;
exports.validateAllowedFields = validateAllowedFields;
exports.validateProductType = validateProductType;
exports.validateCurrency = validateCurrency;
exports.validateUUID = validateUUID;
exports.validateNumber = validateNumber;
exports.validateString = validateString;
exports.validateCrossFields = validateCrossFields;
exports.validateDateField = validateDateField;
exports.normalizeMinimumOrderQtyAlias = normalizeMinimumOrderQtyAlias;
exports.validateTags = validateTags;
exports.validateChildArrays = validateChildArrays;
exports.runCentralProductValidator = runCentralProductValidator;
exports.handleError = handleError;
exports.requireSeller = requireSeller;
exports.isPlainObject = isPlainObject;
exports.hasOwn = hasOwn;
exports.createValidationError = createValidationError;

exports.PRODUCT_TYPES = PRODUCT_TYPES;
exports.ALLOWED_CURRENCIES = ALLOWED_CURRENCIES;
exports.REQUIRED_ON_SUBMIT = REQUIRED_ON_SUBMIT;
exports.DEFAULTS = DEFAULTS;
exports.LIMITS = LIMITS;
exports.PROTECTED_FIELDS = PROTECTED_FIELDS;
exports.ALLOWED_PRODUCT_FIELDS = ALLOWED_PRODUCT_FIELDS;
exports.ALLOWED_PRODUCT_FIELDS_LIST = ALLOWED_PRODUCT_FIELDS_LIST;
exports.CONTROL_CHARACTER_PATTERN = CONTROL_CHARACTER_PATTERN;
exports.STRICT_DATE_REGEX = STRICT_DATE_REGEX;