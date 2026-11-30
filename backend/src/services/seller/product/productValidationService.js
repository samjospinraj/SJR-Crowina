"use strict";

/* =========================================================
   SJR CROWNIA
   PRODUCT VALIDATION SERVICE

   FILE:
   src/services/seller/product/productValidationService.js
========================================================= */

const IS_PRODUCTION = process.env.NODE_ENV === "production";

if (!IS_PRODUCTION) {
  console.log("[productValidationService] LOADED FROM:", __filename);
}

const { Op } = require("sequelize");

const Product = require("../../../models/seller/product/Product");
const Category = require("../../../models/seller/category/Category");
const ProductVariant = require("../../../models/seller/product/ProductVariant");
const ProductUnit = require("../../../models/seller/product/ProductUnit");

/* =========================================================
   CONSTANTS
========================================================= */

const PRODUCT_TYPES = Object.freeze([
  "FOOD_DAIRY", "GROCERY", "ELECTRONICS", "MOBILES", "FASHION",
  "FURNITURE", "BEAUTY", "SPORTS", "AUTOMOTIVE", "BOOKS",
  "TOYS", "JEWELLERY", "PET", "GARDEN", "DIGITAL", "GENERAL",
]);

const PRODUCT_STATUSES = Object.freeze([
  "DRAFT", "PENDING", "ACTIVE", "INACTIVE", "REJECTED",
]);

const VEG_TYPES = Object.freeze([
  "VEG", "NON_VEG", "EGG", "NOT_APPLICABLE",
]);

const MEDIA_TYPES = Object.freeze([
  "MAIN_IMAGE", "GALLERY_IMAGE", "VIDEO", "VIDEO_THUMBNAIL",
]);

const VARIANT_STATUSES = Object.freeze(["ACTIVE", "INACTIVE"]);

const NUTRITION_ALLOWED_PRODUCT_TYPES = Object.freeze(["FOOD_DAIRY"]);

/* India-only currency */
const ALLOWED_CURRENCIES = Object.freeze(["INR"]);
const DEFAULT_CURRENCY = "INR";

const SELLER_ID_MIN = 1;
const SELLER_ID_MAX_BIG = BigInt(Number.MAX_SAFE_INTEGER);

/* Body key cap */
const MAX_BODY_KEYS = 100;

/* =========================================================
   REQUIRED FIELDS (*)
========================================================= */

const REQUIRED_FIELDS = Object.freeze([
  "name", "productType", "categoryId", "price", "stockQuantity", "description",
]);

const DRAFT_REQUIRED_FIELDS = Object.freeze([
  "name", "productType", "categoryId", "price", "stockQuantity",
]);

/* =========================================================
   SUPPORTED FIELDS (WHITELIST)
   ---------------------------------------------------------
   `isDraft` is NOT included — server-controlled.
   `status` is NOT included for create — server-controlled.
   Nested `pricing`, `inventory`, `dates` are supported for
   clients that send the structured form.
========================================================= */

const SUPPORTED_PRODUCT_FIELDS = Object.freeze(new Set([
  /* Identity */
  "name", "productType",

  /* Category */
  "categoryId", "subcategoryId", "subSubcategoryId",

  /* Pricing (flat + nested parent) */
  "price", "oldPrice", "discountPercent", "taxPercent",
  "gstPercent", "gst", "currency",
  "pricing",

  /* Inventory (flat + nested parent) */
  "stockQuantity", "lowStockAlert", "minimumOrderQty", "minOrderQty",
  "inventory",

  /* Unit / SKU */
  "unit", "sku",

  /* Descriptive */
  "brand", "manufacturer", "countryOfOrigin", "badge",
  "shortDescription", "description", "tags",

  /* Regulatory */
  "batchNumber", "fssaiLicenseNumber",

  /* Dates (flat + nested parent) */
  "manufacturingDate", "expiryDate", "returnUntil",
  "dates",

  /* Child sections */
  "media", "variants", "specifications",
  "details",
  "usageSteps",
  "nutrition", "shipping", "offer", "coupon", "reward",
  "returnPolicy", "warranty", "compliance",

  /* Flattened child-section aliases */
  "vegType", "ingredients", "allergens", "nutritionData",
  "servingSize", "netQuantity", "storageInstructions",
  "fssaiLicense",

  "benefits", "usage", "careInstructions", "safetyWarning",
  "whatsInTheBox", "materials", "importantInformation",
  "highlights", "features",
]));

if (!IS_PRODUCTION) {
  console.log(
    "[productValidationService] SUPPORTED_PRODUCT_FIELDS has",
    SUPPORTED_PRODUCT_FIELDS.size,
    "fields | includes usageSteps:",
    SUPPORTED_PRODUCT_FIELDS.has("usageSteps"),
    "| includes details:",
    SUPPORTED_PRODUCT_FIELDS.has("details")
  );
}

/* =========================================================
   NESTED KEY WHITELISTS
========================================================= */

const NESTED_PRICING_FIELDS = Object.freeze(new Set([
  "price", "oldPrice", "discountPercent", "taxPercent", "gstPercent", "currency",
]));

const NESTED_INVENTORY_FIELDS = Object.freeze(new Set([
  "stock", "lowStockAlert", "minimumOrderQty", "minOrderQty", "unit",
]));

const NESTED_DATES_FIELDS = Object.freeze(new Set([
  "manufacturingDate", "expiryDate", "returnUntil",
]));

/* =========================================================
   DETAILS WHITELIST
========================================================= */

const DETAILS_ALLOWED_FIELDS = Object.freeze(new Set([
  "ingredients",
  "benefits",
  "usage",
  "careInstructions",
  "safetyWarning",
  "whatsInTheBox",
  "materials",
  "importantInformation",
  "storageInstructions",
  "allergens",
  "vegType",
  "servingSize",
  "netQuantity",
  "highlights",
  "features",
  "nutritionData",
]));

/* =========================================================
   NUTRITION WHITELIST
========================================================= */

const NUTRITION_ALLOWED_FIELDS = Object.freeze(new Set([
  "vegType",
  "ingredients",
  "allergens",
  "servingSize",
  "netQuantity",
  "batchNumber",
  "fssaiLicense",
  "storageInstructions",
  "nutritionData",
]));

/* =========================================================
   USAGE STEP WHITELIST
========================================================= */

const USAGE_STEP_ALLOWED_FIELDS = Object.freeze(new Set([
  "stepNumber",
  "title",
  "description",
  "image",
  "duration",
]));

/* =========================================================
   FORBIDDEN BODY FIELDS
========================================================= */

const FORBIDDEN_BODY_FIELDS = Object.freeze([
  "sellerId",
  "seller_id",
  "seller",
  "sellerInfo",
  "seller_info",
  "createdBy",
  "updatedBy",
  "createdAt",
  "updatedAt",
  "deletedAt",
  "id",
  "productId",
  "isDraft",
  "status",
]);

/* =========================================================
   FIELD LIMITS
========================================================= */

const FIELD_LIMITS = Object.freeze({
  name: { min: 2, max: 180 },
  productType: { min: 2, max: 40 },

  brand: { min: 2, max: 120 },
  manufacturer: { min: 2, max: 180 },
  countryOfOrigin: { min: 2, max: 100 },
  badge: { min: 2, max: 60 },
  shortDescription: { min: 5, max: 500 },
  description: { min: 20, max: 10000 },

  sku: { min: 2, max: 100 },
  unit: { min: 1, max: 40 },

  batchNumber: { min: 1, max: 100 },
  fssaiLicenseNumber: { min: 5, max: 100 },

  price: { min: 0.01, max: 9999999999.99, decimals: 2 },
  oldPrice: { min: 0.01, max: 9999999999.99, decimals: 2 },
  discountPercent: { min: 0, max: 100, decimals: 2 },
  taxPercent: { min: 0, max: 100, decimals: 2 },
  gstPercent: { min: 0, max: 100, decimals: 2 },

  stockQuantity: { min: 0, max: 1000000000, integer: true },
  lowStockAlert: { min: 0, max: 1000000000, integer: true },
  minimumOrderQty: { min: 1, max: 10, integer: true },

  tags: {
    maxItems: 20,
    minItemLength: 1,
    maxItemLength: 40,
  },
});

/* =========================================================
   SECTION LIMITS
========================================================= */

const SECTION_LIMITS = Object.freeze({
  MAX_DEPTH: 5,
  MAX_OBJECT_KEYS: 100,
  MAX_ARRAY_ITEMS: 200,
  KEY_MIN: 1,
  KEY_MAX: 100,
  STRING_MAX: 5000,

  SPECIFICATIONS_MAX_ITEMS: 100,
  DETAILS_MAX_ITEMS: 100,
  USAGE_STEPS_MAX_ITEMS: 50,
  USAGE_STEP_STRING_MIN: 1,
  USAGE_STEP_STRING_MAX: 1000,

  USAGE_STEP_TITLE_MIN: 1,
  USAGE_STEP_TITLE_MAX: 300,
  USAGE_STEP_DESCRIPTION_MIN: 1,
  USAGE_STEP_DESCRIPTION_MAX: 5000,
});

/* =========================================================
   SECTION SHAPES
   ---------------------------------------------------------
   Used by validateProductSections for defense-in-depth.
========================================================= */

const SECTION_SHAPES = Object.freeze({
  specifications: "array_or_object",
  details: "array_or_object",
  usageSteps: "array",
  shipping: "object",
  offer: "object",
  coupon: "object",
  reward: "object",
  returnPolicy: "object",
  warranty: "object_or_boolean",
  compliance: "object",
});

/* =========================================================
   REQUIRED FIELD RULES
========================================================= */

const REQUIRED_FIELD_RULES = Object.freeze({
  name: {
    required: true, type: "string",
    min: FIELD_LIMITS.name.min, max: FIELD_LIMITS.name.max,
  },
  productType: {
    required: true, type: "enum", values: PRODUCT_TYPES,
    min: FIELD_LIMITS.productType.min, max: FIELD_LIMITS.productType.max,
  },
  categoryId: { required: true, type: "uuid" },
  price: {
    required: true, type: "number",
    min: FIELD_LIMITS.price.min, max: FIELD_LIMITS.price.max,
  },
  stockQuantity: {
    required: true, type: "integer",
    min: FIELD_LIMITS.stockQuantity.min, max: FIELD_LIMITS.stockQuantity.max,
  },
  description: {
    required: true, type: "string",
    min: FIELD_LIMITS.description.min, max: FIELD_LIMITS.description.max,
  },
});

/* =========================================================
   LIMITS (aggregated for logging)
========================================================= */

const LIMITS = Object.freeze({
  PRODUCT_NAME_MIN: FIELD_LIMITS.name.min, PRODUCT_NAME_MAX: FIELD_LIMITS.name.max,
  PRODUCT_TYPE_MIN: FIELD_LIMITS.productType.min, PRODUCT_TYPE_MAX: FIELD_LIMITS.productType.max,
  BRAND_MIN: FIELD_LIMITS.brand.min, BRAND_MAX: FIELD_LIMITS.brand.max,
  SKU_MIN: FIELD_LIMITS.sku.min, SKU_MAX: FIELD_LIMITS.sku.max,
  PRICE_MIN: FIELD_LIMITS.price.min, PRICE_MAX: FIELD_LIMITS.price.max,
  OLD_PRICE_MIN: FIELD_LIMITS.oldPrice.min, OLD_PRICE_MAX: FIELD_LIMITS.oldPrice.max,
  DISCOUNT_MIN: FIELD_LIMITS.discountPercent.min, DISCOUNT_MAX: FIELD_LIMITS.discountPercent.max,
  TAX_MIN: FIELD_LIMITS.taxPercent.min, TAX_MAX: FIELD_LIMITS.taxPercent.max,
  STOCK_MIN: FIELD_LIMITS.stockQuantity.min, STOCK_MAX: FIELD_LIMITS.stockQuantity.max,
  LOW_STOCK_MIN: FIELD_LIMITS.lowStockAlert.min, LOW_STOCK_MAX: FIELD_LIMITS.lowStockAlert.max,
  MINIMUM_ORDER_MIN: FIELD_LIMITS.minimumOrderQty.min, MINIMUM_ORDER_MAX: FIELD_LIMITS.minimumOrderQty.max,
  UNIT_MIN: FIELD_LIMITS.unit.min, UNIT_MAX: FIELD_LIMITS.unit.max,
  BADGE_MIN: FIELD_LIMITS.badge.min, BADGE_MAX: FIELD_LIMITS.badge.max,
  SHORT_DESCRIPTION_MIN: FIELD_LIMITS.shortDescription.min, SHORT_DESCRIPTION_MAX: FIELD_LIMITS.shortDescription.max,
  DESCRIPTION_MIN: FIELD_LIMITS.description.min, DESCRIPTION_MAX: FIELD_LIMITS.description.max,
  MANUFACTURER_MIN: FIELD_LIMITS.manufacturer.min, MANUFACTURER_MAX: FIELD_LIMITS.manufacturer.max,
  COUNTRY_MIN: FIELD_LIMITS.countryOfOrigin.min, COUNTRY_MAX: FIELD_LIMITS.countryOfOrigin.max,
  BATCH_NUMBER_MIN: FIELD_LIMITS.batchNumber.min, BATCH_NUMBER_MAX: FIELD_LIMITS.batchNumber.max,
  FSSAI_MIN: FIELD_LIMITS.fssaiLicenseNumber.min, FSSAI_MAX: FIELD_LIMITS.fssaiLicenseNumber.max,

  TAG_MAX_COUNT: 20, TAG_MIN: 1, TAG_MAX: 40,

  VARIANT_MAX_COUNT: 100,
  VARIANT_NAME_MIN: 2, VARIANT_NAME_MAX: 120,
  VARIANT_SKU_MIN: 2, VARIANT_SKU_MAX: 100,
  VARIANT_PRICE_MIN: 0.01, VARIANT_PRICE_MAX: 9999999999.99,
  VARIANT_STOCK_MIN: 0, VARIANT_STOCK_MAX: 1000000000,
  VARIANT_OLD_PRICE_MIN: 0.01, VARIANT_OLD_PRICE_MAX: 9999999999.99,
  VARIANT_COLOR_MIN: 2, VARIANT_COLOR_MAX: 80,
  VARIANT_SIZE_MIN: 1, VARIANT_SIZE_MAX: 80,
  VARIANT_MATERIAL_MIN: 2, VARIANT_MATERIAL_MAX: 100,
  VARIANT_WEIGHT_MIN: 0, VARIANT_WEIGHT_MAX: 1000000,
  VARIANT_UNIT_MIN: 1, VARIANT_UNIT_MAX: 40,
  VARIANT_IMAGE_MIN: 1, VARIANT_IMAGE_MAX: 1000,
  VARIANT_ATTRIBUTES_MAX: 50,
  VARIANT_ATTRIBUTE_KEY_MIN: 1, VARIANT_ATTRIBUTE_KEY_MAX: 100,
  VARIANT_ATTRIBUTE_STRING_MIN: 1, VARIANT_ATTRIBUTE_STRING_MAX: 500,
  VARIANT_ATTRIBUTE_NUMBER_ABS_MAX: Number.MAX_SAFE_INTEGER,

  MEDIA_URL_MIN: 1, MEDIA_URL_MAX: 1000,
  MEDIA_TITLE_MIN: 2, MEDIA_TITLE_MAX: 180,
  MEDIA_SORT_MIN: 0, MEDIA_SORT_MAX: 1000,
  MAX_MAIN_IMAGES: 1, MAX_GALLERY_IMAGES: 5,
  MAX_VIDEOS: 5, MAX_VIDEO_THUMBNAILS: 5,

  NUTRITION_FIELDS_MAX: 50,
  NUTRITION_KEY_MIN: 1, NUTRITION_KEY_MAX: 100,
  NUTRITION_STRING_MIN: 1, NUTRITION_STRING_MAX: 200,
  NUTRITION_NUMBER_MIN: 0, NUTRITION_NUMBER_MAX: 999999999999,
  NUTRITION_INGREDIENTS_MIN: 2, NUTRITION_INGREDIENTS_MAX: 10000,
  NUTRITION_ALLERGENS_MIN: 2, NUTRITION_ALLERGENS_MAX: 5000,
  NUTRITION_SERVING_SIZE_MIN: 1, NUTRITION_SERVING_SIZE_MAX: 100,
  NUTRITION_NET_QUANTITY_MIN: 1, NUTRITION_NET_QUANTITY_MAX: 100,
  NUTRITION_BATCH_MIN: 2, NUTRITION_BATCH_MAX: 100,
  NUTRITION_FSSAI_MIN: 2, NUTRITION_FSSAI_MAX: 100,
  NUTRITION_STORAGE_MIN: 2, NUTRITION_STORAGE_MAX: 5000,

  UUID_LENGTH: 36,
  MONEY_DECIMAL_PLACES: 2,
  PERCENT_DECIMAL_PLACES: 2,
});

const DEFAULTS = Object.freeze({
  unit: "PCS",
  minimumOrderQty: 1,
  lowStockAlert: 5,
  currency: DEFAULT_CURRENCY,
});

const RESERVED_NUTRITION_KEYS = new Set([
  "__proto__", "prototype", "constructor",
]);

/* =========================================================
   ERROR HELPER
========================================================= */

function createError(message, statusCode = 400, code = "PRODUCT_VALIDATION_ERROR", details = undefined) {
  const error = new Error(message);
  error.name = "ProductValidationServiceError";
  error.statusCode = statusCode;
  error.status = statusCode;
  error.code = code;
  if (details !== undefined) {
    error.details = details;
    error.errors = details;
  }
  return error;
}

/* =========================================================
   BASIC HELPERS
========================================================= */

function isEmpty(value) {
  return value === undefined || value === null ||
    (typeof value === "string" && value.trim() === "");
}

function isProvided(value) { return !isEmpty(value); }

function isPlainObject(value) {
  if (value === null || typeof value !== "object") return false;
  if (Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function isActualNumber(value) {
  return typeof value === "number" && Number.isFinite(value);
}

function isActualInteger(value) {
  return typeof value === "number" && Number.isFinite(value) && Number.isInteger(value);
}

function hasOwn(object, key) {
  return Object.prototype.hasOwnProperty.call(object, key);
}

/* =========================================================
   NUMBER HELPERS
========================================================= */

function countDecimalPlaces(value) {
  if (!isActualNumber(value)) return Infinity;
  const stringValue = String(value);
  if (!stringValue.includes(".")) return 0;
  return stringValue.split(".")[1].length;
}

function validateDecimal(value, fieldName, min, max, decimalPlaces = LIMITS.MONEY_DECIMAL_PLACES) {
  if (!isActualNumber(value)) {
    throw createError(
      `${fieldName} must be a valid number.`,
      400,
      `INVALID_${fieldName.replace(/[^a-zA-Z0-9]/g, "_").toUpperCase()}`
    );
  }
  if (countDecimalPlaces(value) > decimalPlaces) {
    throw createError(
      `${fieldName} cannot contain more than ${decimalPlaces} decimal places.`,
      400,
      "INVALID_DECIMAL_PRECISION"
    );
  }
  if (value < min || value > max) {
    throw createError(
      `${fieldName} must be between ${min} and ${max}.`,
      400,
      "NUMBER_OUT_OF_RANGE"
    );
  }
  return value;
}

/* =========================================================
   NORMALIZERS
========================================================= */

function normalizeSku(value) {
  if (isEmpty(value)) return null;
  return String(value).trim().toUpperCase();
}

function normalizeUnitValue(value) {
  if (isEmpty(value)) return null;
  return String(value).trim().toUpperCase();
}

const WEIGHT_UNIT_TO_GRAMS = Object.freeze({
  g: 1, gm: 1, gms: 1, gram: 1, grams: 1,
  kg: 1000, kgs: 1000, kilogram: 1000, kilograms: 1000,
  mg: 0.001, milligram: 0.001, milligrams: 0.001,
});

function normalizeWeight(value) {
  if (value === undefined || value === null) return null;

  if (typeof value === "number") {
    if (!Number.isFinite(value) || value < 0) return null;
    return value;
  }

  if (typeof value !== "string") return null;

  const trimmed = value.trim();
  if (trimmed === "") return null;

  if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
    const num = Number(trimmed);
    return Number.isFinite(num) && num >= 0 ? num : null;
  }

  const match = trimmed.match(/^(\d+(?:\.\d+)?)\s*([a-zA-Z]+)$/);
  if (!match) return null;

  const num = Number(match[1]);
  if (!Number.isFinite(num) || num < 0) return null;

  const unit = match[2].toLowerCase();
  const multiplier = WEIGHT_UNIT_TO_GRAMS[unit];

  if (multiplier === undefined) return null;

  return num * multiplier;
}

/* =========================================================
   UUID
========================================================= */

function isUUID(value) {
  if (typeof value !== "string") return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value.trim());
}

function validateUUID(value, fieldName = "ID", code = "INVALID_UUID") {
  if (isEmpty(value)) throw createError(`${fieldName} is required.`, 400, `${code}_REQUIRED`);
  if (typeof value !== "string") throw createError(`${fieldName} must be a string UUID.`, 400, code);
  const normalized = value.trim();
  if (normalized.length !== LIMITS.UUID_LENGTH || !isUUID(normalized)) {
    throw createError(`${fieldName} must be a valid UUID v4.`, 400, code);
  }
  return normalized.toLowerCase();
}

function validateOptionalUUID(value, fieldName = "ID", code = "INVALID_UUID") {
  if (isEmpty(value)) return null;
  return validateUUID(value, fieldName, code);
}

/* =========================================================
   ENUM
========================================================= */

function validateEnumField(value, fieldName, allowedValues, code = "INVALID_ENUM") {
  if (isEmpty(value)) throw createError(`${fieldName} is required.`, 400, `${code}_REQUIRED`);
  if (typeof value !== "string") throw createError(`${fieldName} must be a string.`, 400, code);
  const normalized = value.trim().toUpperCase();
  if (!allowedValues.includes(normalized)) {
    throw createError(`Invalid ${fieldName}. Allowed: ${allowedValues.join(", ")}.`, 400, code);
  }
  return normalized;
}

/* =========================================================
   SELLER ID
========================================================= */

function validateSellerId(sellerId) {
  if (isEmpty(sellerId)) throw createError("Authenticated seller is required.", 401, "SELLER_AUTH_REQUIRED");

  const rawType = typeof sellerId;

  let stringValue;

  if (rawType === "number") {
    if (!Number.isFinite(sellerId) || !Number.isInteger(sellerId)) {
      throw createError("Invalid authenticated seller ID.", 401, "INVALID_SELLER_ID");
    }
    stringValue = String(sellerId);
  } else if (rawType === "bigint") {
    stringValue = sellerId.toString();
  } else {
    stringValue = String(sellerId).trim();
  }

  if (!/^\d+$/.test(stringValue)) {
    throw createError("Invalid authenticated seller ID.", 401, "INVALID_SELLER_ID");
  }

  let bigValue;
  try {
    bigValue = BigInt(stringValue);
  } catch {
    throw createError("Invalid authenticated seller ID.", 401, "INVALID_SELLER_ID");
  }

  if (bigValue < BigInt(SELLER_ID_MIN)) {
    throw createError(`Seller ID must be at least ${SELLER_ID_MIN}.`, 401, "SELLER_ID_OUT_OF_RANGE");
  }

  if (bigValue > SELLER_ID_MAX_BIG) {
    throw createError("Seller ID exceeds the maximum supported integer value.", 401, "SELLER_ID_OUT_OF_RANGE");
  }

  return stringValue;
}

/* =========================================================
   PROTECTED BODY FIELDS
========================================================= */

function validateProtectedBodyFields(payload) {
  for (const field of FORBIDDEN_BODY_FIELDS) {
    if (hasOwn(payload, field)) {
      throw createError(`${field} cannot be supplied by the client.`, 403, "PROTECTED_FIELD");
    }
  }
}

/* =========================================================
   SUPPORTED-FIELD VALIDATION
========================================================= */

function validateSupportedFields(payload) {
  if (!isPlainObject(payload)) return;

  const keys = Object.keys(payload);

  if (keys.length > MAX_BODY_KEYS) {
    throw createError(
      `Product payload cannot contain more than ${MAX_BODY_KEYS} fields.`,
      422,
      "TOO_MANY_BODY_FIELDS"
    );
  }

  const unknown = keys.filter(
    (field) => !SUPPORTED_PRODUCT_FIELDS.has(field)
  );

  if (unknown.length === 0) return;

  if (!IS_PRODUCTION) {
    console.error(
      "[validateSupportedFields] unknown fields:",
      unknown.join(", ")
    );
  }

  const details = unknown.map((field) => ({
    field,
    message: `Unsupported product field "${field}".`,
    code: "UNSUPPORTED_FIELD",
  }));

  throw createError(
    "Product validation failed.",
    422,
    "PRODUCT_VALIDATION_ERROR",
    details
  );
}

/* =========================================================
   NESTED OBJECT WHITELIST ENFORCEMENT
========================================================= */

function validateNestedObjectAllowedFields(payload, fieldName, allowedSet) {
  if (!hasOwn(payload, fieldName)) return;

  const value = payload[fieldName];

  if (value === undefined || value === null) return;

  if (!isPlainObject(value)) {
    throw createError(
      `${fieldName} must be an object.`,
      400,
      `INVALID_${fieldName.toUpperCase()}`
    );
  }

  const unknown = Object.keys(value).filter(
    (key) => !allowedSet.has(key)
  );

  if (unknown.length > 0) {
    throw createError(
      `Unsupported nested field(s) in ${fieldName}: ${unknown.join(", ")}.`,
      422,
      "UNSUPPORTED_NESTED_FIELD",
      unknown.map((f) => ({ field: `${fieldName}.${f}` }))
    );
  }
}

/* =========================================================
   DETAILS WHITELIST ENFORCEMENT
========================================================= */

function validateDetailsAllowedFields(details) {
  if (details === undefined || details === null) return;

  if (Array.isArray(details)) {
    details.forEach((item, index) => {
      if (!isPlainObject(item)) return;
      for (const key of Object.keys(item)) {
        if (!DETAILS_ALLOWED_FIELDS.has(key)) {
          throw createError(
            `Unknown field 'details[${index}].${key}' is not allowed.`,
            422,
            "UNSUPPORTED_DETAILS_FIELD"
          );
        }
      }
    });
    return;
  }

  if (isPlainObject(details)) {
    for (const key of Object.keys(details)) {
      if (!DETAILS_ALLOWED_FIELDS.has(key)) {
        throw createError(
          `Unknown field 'details.${key}' is not allowed.`,
          422,
          "UNSUPPORTED_DETAILS_FIELD"
        );
      }
    }
  }
}

/* =========================================================
   NUTRITION APPLICABILITY
========================================================= */

function validateNutritionApplicability(productType, hasNutrition) {
  if (!hasNutrition) return;
  const normalizedType = typeof productType === "string" ? productType.trim().toUpperCase() : null;
  if (!NUTRITION_ALLOWED_PRODUCT_TYPES.includes(normalizedType)) {
    throw createError("Nutrition information is only allowed for FOOD_DAIRY products.", 422, "NUTRITION_NOT_APPLICABLE", {
      field: "nutrition", allowedFor: [...NUTRITION_ALLOWED_PRODUCT_TYPES], received: normalizedType,
    });
  }
}

/* =========================================================
   REQUIRED-FIELD VALIDATION
========================================================= */

function validateRequiredFields(payload, options = {}) {
  if (!isPlainObject(payload)) throw createError("Product payload must be an object.", 400, "INVALID_PRODUCT_PAYLOAD");
  const fields = Array.isArray(options.requiredFields) ? options.requiredFields : REQUIRED_FIELDS;
  const errors = [];
  for (const field of fields) {
    const rule = REQUIRED_FIELD_RULES[field];
    if (!rule) {
      errors.push({ field, code: "UNKNOWN_REQUIRED_FIELD", message: `Unknown required field "${field}".` });
      continue;
    }
    const value = payload[field];
    if (!isProvided(value)) {
      errors.push({ field, code: `${field.replace(/([A-Z])/g, "_$1").toUpperCase()}_REQUIRED`, message: `${field} is required.` });
      continue;
    }
    switch (rule.type) {
      case "string": {
        if (typeof value !== "string") { errors.push({ field, code: "INVALID_FIELD_TYPE", message: `${field} must be a string.` }); continue; }
        const normalized = value.trim();
        if (normalized.length < rule.min) errors.push({ field, code: "FIELD_TOO_SHORT", message: `${field} must contain at least ${rule.min} characters.` });
        if (normalized.length > rule.max) errors.push({ field, code: "FIELD_TOO_LONG", message: `${field} cannot exceed ${rule.max} characters.` });
        break;
      }
      case "enum": {
        if (typeof value !== "string") { errors.push({ field, code: "INVALID_FIELD_TYPE", message: `${field} must be a string.` }); continue; }
        const normalized = value.trim().toUpperCase();
        if (!rule.values.includes(normalized)) errors.push({ field, code: "INVALID_ENUM_VALUE", message: `Invalid ${field}. Allowed: ${rule.values.join(", ")}.` });
        break;
      }
      case "number": {
        if (!isActualNumber(value)) { errors.push({ field, code: "INVALID_FIELD_TYPE", message: `${field} must be a valid number.` }); continue; }
        if (value < rule.min || value > rule.max) errors.push({ field, code: "FIELD_OUT_OF_RANGE", message: `${field} must be between ${rule.min} and ${rule.max}.` });
        break;
      }
      case "integer": {
        if (!isActualInteger(value)) { errors.push({ field, code: "INVALID_FIELD_TYPE", message: `${field} must be a whole number.` }); continue; }
        if (value < rule.min || value > rule.max) errors.push({ field, code: "FIELD_OUT_OF_RANGE", message: `${field} must be between ${rule.min} and ${rule.max}.` });
        break;
      }
      case "uuid": {
        if (typeof value !== "string" || !isUUID(value.trim())) errors.push({ field, code: "INVALID_UUID", message: `${field} must be a valid UUID v4.` });
        break;
      }
      default:
        errors.push({ field, code: "UNSUPPORTED_VALIDATION_TYPE", message: `Unsupported validation type for ${field}.` });
    }
  }
  return errors;
}

/* =========================================================
   STRING LENGTH
========================================================= */

function validateStringLength(value, fieldName, min, max, options = {}) {
  const { required = false, strictType = true } = options;
  const codePrefix = fieldName.replace(/[^a-zA-Z0-9]+/g, "_").replace(/([a-z])([A-Z])/g, "$1_$2").toUpperCase();
  if (isEmpty(value)) {
    if (required) throw createError(`${fieldName} is required.`, 400, `${codePrefix}_REQUIRED`);
    return null;
  }
  if (strictType && typeof value !== "string") throw createError(`${fieldName} must be a string.`, 400, `INVALID_${codePrefix}_TYPE`);
  const normalized = String(value).trim();
  if (normalized.length < min) throw createError(`${fieldName} must contain at least ${min} characters.`, 400, `${codePrefix}_TOO_SHORT`);
  if (normalized.length > max) throw createError(`${fieldName} cannot exceed ${max} characters.`, 400, `${codePrefix}_TOO_LONG`);
  return normalized;
}

/* =========================================================
   DATE ONLY
========================================================= */

function normalizeDateOnly(value, fieldName, code) {
  if (typeof value !== "string") throw createError(`${fieldName} must use YYYY-MM-DD format.`, 400, code);
  const normalized = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized)) throw createError(`${fieldName} must use YYYY-MM-DD format.`, 400, code);
  const [year, month, day] = normalized.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    throw createError(`Invalid ${fieldName.toLowerCase()}.`, 400, code);
  }
  return normalized;
}

/* =========================================================
   PRODUCT TYPE / STATUS / CURRENCY
========================================================= */

function validateOptionalProductType(productType) {
  if (isEmpty(productType)) return null;
  if (typeof productType !== "string") throw createError("Product type must be a string.", 400, "INVALID_PRODUCT_TYPE");
  const normalized = productType.trim().toUpperCase();
  if (normalized.length < LIMITS.PRODUCT_TYPE_MIN || normalized.length > LIMITS.PRODUCT_TYPE_MAX) {
    throw createError(`Product type must contain ${LIMITS.PRODUCT_TYPE_MIN}-${LIMITS.PRODUCT_TYPE_MAX} characters.`, 400, "INVALID_PRODUCT_TYPE_LENGTH");
  }
  if (!PRODUCT_TYPES.includes(normalized)) {
    throw createError(`Invalid product type. Allowed: ${PRODUCT_TYPES.join(", ")}.`, 400, "INVALID_PRODUCT_TYPE");
  }
  return normalized;
}

function validateProductStatus(status) {
  return validateEnumField(status, "Product status", PRODUCT_STATUSES, "INVALID_PRODUCT_STATUS");
}

function validateCurrency(currency) {
  if (isEmpty(currency)) return DEFAULT_CURRENCY;
  if (typeof currency !== "string") throw createError("Currency must be a string.", 400, "INVALID_CURRENCY");
  const normalized = currency.trim().toUpperCase();
  if (!ALLOWED_CURRENCIES.includes(normalized)) {
    throw createError(`Invalid currency. Only ${ALLOWED_CURRENCIES.join(", ")} is allowed.`, 400, "INVALID_CURRENCY");
  }
  return normalized;
}

/* =========================================================
   PRODUCT UNIT
========================================================= */

async function validateUnitExists(unit, options = {}) {
  const { transaction } = options;
  const normalized = normalizeUnitValue(unit);
  if (!normalized) return null;
  if (!ProductUnit || typeof ProductUnit.findOne !== "function") {
    throw createError("ProductUnit master model is unavailable.", 500, "PRODUCT_UNIT_MODEL_UNAVAILABLE");
  }
  const found = await ProductUnit.findOne({ where: { name: normalized, isActive: true }, transaction });
  if (!found) throw createError(`Unit "${normalized}" does not exist or is inactive.`, 400, "UNIT_NOT_FOUND");
  return normalized;
}

/* =========================================================
   NESTED pricing / inventory / dates UNWRAP
   ---------------------------------------------------------
   Merges the nested values into the flat shape.
========================================================= */

function unwrapNestedProductObjects(data) {
  if (isPlainObject(data.pricing)) {
    if (data.price === undefined && data.pricing.price !== undefined) data.price = data.pricing.price;
    if (data.oldPrice === undefined && data.pricing.oldPrice !== undefined) data.oldPrice = data.pricing.oldPrice;
    if (data.discountPercent === undefined && data.pricing.discountPercent !== undefined) data.discountPercent = data.pricing.discountPercent;
    if (data.taxPercent === undefined && data.pricing.taxPercent !== undefined) data.taxPercent = data.pricing.taxPercent;
    if (data.gstPercent === undefined && data.pricing.gstPercent !== undefined) data.gstPercent = data.pricing.gstPercent;
    if (data.currency === undefined && data.pricing.currency !== undefined) data.currency = data.pricing.currency;
  }

  if (isPlainObject(data.inventory)) {
    if (data.stockQuantity === undefined && data.inventory.stock !== undefined) data.stockQuantity = data.inventory.stock;
    if (data.lowStockAlert === undefined && data.inventory.lowStockAlert !== undefined) data.lowStockAlert = data.inventory.lowStockAlert;
    if (data.minimumOrderQty === undefined && data.inventory.minimumOrderQty !== undefined) data.minimumOrderQty = data.inventory.minimumOrderQty;
    if (data.minimumOrderQty === undefined && data.inventory.minOrderQty !== undefined) data.minimumOrderQty = data.inventory.minOrderQty;
    if (data.unit === undefined && data.inventory.unit !== undefined) data.unit = data.inventory.unit;
  }

  if (isPlainObject(data.dates)) {
    if (data.manufacturingDate === undefined && data.dates.manufacturingDate !== undefined) data.manufacturingDate = data.dates.manufacturingDate;
    if (data.expiryDate === undefined && data.dates.expiryDate !== undefined) data.expiryDate = data.dates.expiryDate;
    if (data.returnUntil === undefined && data.dates.returnUntil !== undefined) data.returnUntil = data.dates.returnUntil;
  }

  delete data.pricing;
  delete data.inventory;
  delete data.dates;

  return data;
}

/* =========================================================
   BASIC PRODUCT PAYLOAD
========================================================= */

function validateBasicProductPayload(body = {}, options = {}) {
  const { draft = false, partial = false } = options;

  if (!isPlainObject(body)) throw createError("Product payload must be an object.", 400, "INVALID_PRODUCT_PAYLOAD");

  validateProtectedBodyFields(body);
  validateSupportedFields(body);

  /* Nested object whitelist enforcement */
  validateNestedObjectAllowedFields(body, "pricing", NESTED_PRICING_FIELDS);
  validateNestedObjectAllowedFields(body, "inventory", NESTED_INVENTORY_FIELDS);
  validateNestedObjectAllowedFields(body, "dates", NESTED_DATES_FIELDS);

  /* Deep-copy to avoid mutation */
  const data = { ...body };

  /* Unwrap nested pricing/inventory/dates */
  unwrapNestedProductObjects(data);

  /* Alias normalization */
  if (data.taxPercent === undefined) {
    if (data.gstPercent !== undefined) data.taxPercent = data.gstPercent;
    else if (data.gst !== undefined) data.taxPercent = data.gst;
  }
  if (data.minimumOrderQty === undefined && data.minOrderQty !== undefined) {
    data.minimumOrderQty = data.minOrderQty;
  }
  delete data.gstPercent;
  delete data.gst;
  delete data.minOrderQty;

  /* Status — only allowed for internal callers. Protected body
     fields already reject client-supplied status. If we reach
     here, status is either absent or was set by an internal
     caller on a shallow copy. */
  if (data.status !== undefined && data.status !== null && data.status !== "") {
    data.status = validateProductStatus(data.status);
  } else if (data.status === "" || data.status === null) {
    delete data.status;
  }

  /* isDraft forbidden via FORBIDDEN_BODY_FIELDS */
  if (data.isDraft !== undefined) {
    throw createError("isDraft cannot be supplied by the client.", 403, "PROTECTED_FIELD");
  }

  /* Required fields */
  if (!partial) {
    const requiredFields = draft ? DRAFT_REQUIRED_FIELDS : REQUIRED_FIELDS;
    const errors = validateRequiredFields(data, { requiredFields });
    if (errors.length) throw createError(errors[0].message, 422, "PRODUCT_VALIDATION_ERROR", errors);
  }

  /* Name */
  if (!partial || data.name !== undefined) {
    data.name = validateStringLength(data.name, "Product name", FIELD_LIMITS.name.min, FIELD_LIMITS.name.max, { required: true, strictType: true });
  }

  /* Product type */
  if (!partial || data.productType !== undefined) {
    data.productType = validateOptionalProductType(data.productType);
    if (!partial && !data.productType) throw createError("productType is required.", 400, "PRODUCT_TYPE_REQUIRED");
  }

  /* Brand */
  if (data.brand !== undefined && data.brand !== null && data.brand !== "") {
    data.brand = validateStringLength(data.brand, "Brand", FIELD_LIMITS.brand.min, FIELD_LIMITS.brand.max);
  } else if (data.brand === "") data.brand = null;

  /* Category */
  const categoryProvided = !partial || data.categoryId !== undefined;

  if (categoryProvided) {
    data.categoryId = validateUUID(data.categoryId, "Category", "INVALID_CATEGORY_ID");
  }
  if (data.subcategoryId !== undefined) {
    data.subcategoryId = validateOptionalUUID(data.subcategoryId, "Subcategory", "INVALID_SUBCATEGORY_ID");
  }
  if (data.subSubcategoryId !== undefined) {
    data.subSubcategoryId = validateOptionalUUID(data.subSubcategoryId, "Sub-subcategory", "INVALID_SUB_SUBCATEGORY_ID");

    if (data.subSubcategoryId && !data.subcategoryId && categoryProvided) {
      throw createError(
        "Subcategory is required when sub-subcategory is selected.",
        400,
        "SUBCATEGORY_REQUIRED_FOR_SUB_SUBCATEGORY"
      );
    }
  }

  /* Price */
  if (!partial || data.price !== undefined) {
    data.price = validateDecimal(data.price, "Product price", FIELD_LIMITS.price.min, FIELD_LIMITS.price.max);
  }
  if (data.oldPrice !== undefined && data.oldPrice !== null && data.oldPrice !== "") {
    data.oldPrice = validateDecimal(data.oldPrice, "Old price", FIELD_LIMITS.oldPrice.min, FIELD_LIMITS.oldPrice.max);
  } else if (data.oldPrice === "") data.oldPrice = null;
  if (data.discountPercent !== undefined && data.discountPercent !== null && data.discountPercent !== "") {
    data.discountPercent = validateDecimal(data.discountPercent, "Discount percentage", FIELD_LIMITS.discountPercent.min, FIELD_LIMITS.discountPercent.max, LIMITS.PERCENT_DECIMAL_PLACES);
  } else if (data.discountPercent === "") data.discountPercent = null;
  if (data.taxPercent !== undefined && data.taxPercent !== null && data.taxPercent !== "") {
    data.taxPercent = validateDecimal(data.taxPercent, "Tax percentage", FIELD_LIMITS.taxPercent.min, FIELD_LIMITS.taxPercent.max, LIMITS.PERCENT_DECIMAL_PLACES);
  } else if (data.taxPercent === "") data.taxPercent = null;

  /* Currency */
  if (data.currency !== undefined) {
    data.currency = validateCurrency(data.currency);
  } else if (!partial) {
    data.currency = DEFAULTS.currency;
  }

  /* Stock */
  if (!partial || data.stockQuantity !== undefined) {
    if (!isActualInteger(data.stockQuantity)) throw createError("Valid stock quantity is required.", 400, "INVALID_STOCK");
    if (data.stockQuantity < FIELD_LIMITS.stockQuantity.min || data.stockQuantity > FIELD_LIMITS.stockQuantity.max) {
      throw createError(`Stock quantity must be between ${FIELD_LIMITS.stockQuantity.min} and ${FIELD_LIMITS.stockQuantity.max}.`, 400, "INVALID_STOCK_RANGE");
    }
  }
  if (data.lowStockAlert !== undefined && data.lowStockAlert !== null && data.lowStockAlert !== "") {
    if (!isActualInteger(data.lowStockAlert)) throw createError("Low stock alert must be a whole number.", 400, "INVALID_LOW_STOCK_ALERT");
    if (data.lowStockAlert < FIELD_LIMITS.lowStockAlert.min || data.lowStockAlert > FIELD_LIMITS.lowStockAlert.max) {
      throw createError(`Low stock alert must be between ${FIELD_LIMITS.lowStockAlert.min} and ${FIELD_LIMITS.lowStockAlert.max}.`, 400, "INVALID_LOW_STOCK_ALERT");
    }
  } else if (!partial) data.lowStockAlert = Math.min(DEFAULTS.lowStockAlert, data.stockQuantity);
  if (data.minimumOrderQty !== undefined && data.minimumOrderQty !== null && data.minimumOrderQty !== "") {
    if (!isActualInteger(data.minimumOrderQty)) throw createError("Minimum order quantity must be a whole number.", 400, "INVALID_MINIMUM_ORDER_QTY");
    if (data.minimumOrderQty < FIELD_LIMITS.minimumOrderQty.min || data.minimumOrderQty > FIELD_LIMITS.minimumOrderQty.max) {
      throw createError(`Minimum order quantity must be between ${FIELD_LIMITS.minimumOrderQty.min} and ${FIELD_LIMITS.minimumOrderQty.max}.`, 400, "INVALID_MINIMUM_ORDER_QTY");
    }
  } else if (!partial) data.minimumOrderQty = DEFAULTS.minimumOrderQty;

  /* SKU */
  if (!partial || data.sku !== undefined) {
    if (!isEmpty(data.sku)) {
      if (typeof data.sku !== "string") throw createError("SKU must be a string.", 400, "INVALID_SKU_TYPE");
      data.sku = normalizeSku(data.sku);
      if (data.sku.length < FIELD_LIMITS.sku.min || data.sku.length > FIELD_LIMITS.sku.max) {
        throw createError(`SKU must contain ${FIELD_LIMITS.sku.min}-${FIELD_LIMITS.sku.max} characters.`, 400, "INVALID_SKU_LENGTH");
      }
      if (!/^[A-Z0-9_-]+$/.test(data.sku)) throw createError("SKU may contain only letters, numbers, underscore and hyphen.", 400, "INVALID_SKU_FORMAT");
    } else data.sku = null;
  }

  /* Unit */
  if (data.unit !== undefined && data.unit !== null && data.unit !== "") {
    if (typeof data.unit !== "string") throw createError("Unit must be a string.", 400, "INVALID_UNIT_TYPE");
    const unit = validateStringLength(data.unit, "Unit", FIELD_LIMITS.unit.min, FIELD_LIMITS.unit.max);
    if (!/^[A-Z0-9][A-Z0-9 _./-]*$/i.test(unit)) throw createError("Unit contains invalid characters.", 400, "INVALID_UNIT");
    data.unit = unit.toUpperCase();
  } else if (!partial) data.unit = DEFAULTS.unit;

  /* Badge */
  if (data.badge !== undefined && data.badge !== null) {
    data.badge = validateStringLength(data.badge, "Badge", FIELD_LIMITS.badge.min, FIELD_LIMITS.badge.max);
  }

  /* Short description */
  if (data.shortDescription !== undefined && data.shortDescription !== null && data.shortDescription !== "") {
    data.shortDescription = validateStringLength(data.shortDescription, "Short description", FIELD_LIMITS.shortDescription.min, FIELD_LIMITS.shortDescription.max);
  } else if (data.shortDescription === "") data.shortDescription = null;

  /* Description */
  if (!partial || data.description !== undefined) {
    if (isEmpty(data.description)) {
      if (!draft) throw createError("Product description is required.", 400, "DESCRIPTION_REQUIRED");
      data.description = null;
    } else {
      data.description = validateStringLength(data.description, "Product description", FIELD_LIMITS.description.min, FIELD_LIMITS.description.max, { required: true, strictType: true });
    }
  }

  /* Tags */
  if (data.tags !== undefined && data.tags !== null) {
    if (!Array.isArray(data.tags)) throw createError("Product tags must be an array.", 400, "INVALID_TAGS");
    if (data.tags.length > FIELD_LIMITS.tags.maxItems) throw createError(`Maximum ${FIELD_LIMITS.tags.maxItems} tags are allowed.`, 400, "TOO_MANY_TAGS");
    const tagSet = new Set();
    data.tags = data.tags.map((tag, index) => {
      if (typeof tag !== "string") throw createError(`Tag at index ${index} must be a string.`, 400, "INVALID_TAG_TYPE");
      const normalized = tag.trim();
      if (!normalized) throw createError(`Tag at index ${index} cannot be empty.`, 400, "INVALID_TAG");
      if (normalized.length < FIELD_LIMITS.tags.minItemLength || normalized.length > FIELD_LIMITS.tags.maxItemLength) {
        throw createError(`Tag at index ${index} must contain ${FIELD_LIMITS.tags.minItemLength}-${FIELD_LIMITS.tags.maxItemLength} characters.`, 400, "INVALID_TAG_LENGTH");
      }
      const key = normalized.toLowerCase();
      if (tagSet.has(key)) throw createError(`Duplicate tag "${normalized}".`, 409, "DUPLICATE_TAG");
      tagSet.add(key);
      return normalized;
    });
  }

  /* Dates */
  if (data.manufacturingDate !== undefined && data.manufacturingDate !== null && data.manufacturingDate !== "") {
    data.manufacturingDate = normalizeDateOnly(data.manufacturingDate, "Manufacturing date", "INVALID_MANUFACTURING_DATE");
  } else if (data.manufacturingDate === "") data.manufacturingDate = null;
  if (data.expiryDate !== undefined && data.expiryDate !== null && data.expiryDate !== "") {
    data.expiryDate = normalizeDateOnly(data.expiryDate, "Expiry date", "INVALID_EXPIRY_DATE");
  } else if (data.expiryDate === "") data.expiryDate = null;
  if (data.returnUntil !== undefined && data.returnUntil !== null && data.returnUntil !== "") {
    data.returnUntil = normalizeDateOnly(data.returnUntil, "Return-until date", "INVALID_RETURN_DATE");
  } else if (data.returnUntil === "") data.returnUntil = null;

  /* Country / manufacturer / batch / FSSAI */
  if (data.countryOfOrigin !== undefined && data.countryOfOrigin !== null && data.countryOfOrigin !== "") {
    data.countryOfOrigin = validateStringLength(data.countryOfOrigin, "Country of origin", FIELD_LIMITS.countryOfOrigin.min, FIELD_LIMITS.countryOfOrigin.max);
  } else if (data.countryOfOrigin === "") data.countryOfOrigin = null;
  if (data.manufacturer !== undefined && data.manufacturer !== null && data.manufacturer !== "") {
    data.manufacturer = validateStringLength(data.manufacturer, "Manufacturer", FIELD_LIMITS.manufacturer.min, FIELD_LIMITS.manufacturer.max);
  } else if (data.manufacturer === "") data.manufacturer = null;
  if (data.batchNumber !== undefined && data.batchNumber !== null && data.batchNumber !== "") {
    data.batchNumber = validateStringLength(data.batchNumber, "Batch number", FIELD_LIMITS.batchNumber.min, FIELD_LIMITS.batchNumber.max);
  } else if (data.batchNumber === "") data.batchNumber = null;
  if (data.fssaiLicenseNumber !== undefined && data.fssaiLicenseNumber !== null && data.fssaiLicenseNumber !== "") {
    data.fssaiLicenseNumber = validateStringLength(data.fssaiLicenseNumber, "FSSAI license number", FIELD_LIMITS.fssaiLicenseNumber.min, FIELD_LIMITS.fssaiLicenseNumber.max).toUpperCase();
    if (!/^[A-Z0-9./_-]+$/.test(data.fssaiLicenseNumber)) throw createError("FSSAI license number contains invalid characters.", 400, "INVALID_FSSAI_FORMAT");
  } else if (data.fssaiLicenseNumber === "") data.fssaiLicenseNumber = null;

  /* Stock vs minimum order cross-check */
  if (data.stockQuantity !== undefined && data.stockQuantity > 0 && data.minimumOrderQty !== undefined && data.stockQuantity < data.minimumOrderQty) {
    throw createError("Stock quantity cannot be lower than minimum order quantity.", 400, "INVALID_STOCK_MINIMUM_ORDER");
  }

  return data;
}

/* =========================================================
   CROSS-FIELD VALIDATION
========================================================= */

function validateProductCrossFields(data) {
  if (data.oldPrice !== undefined && data.oldPrice !== null && data.price !== undefined && data.price !== null && data.oldPrice < data.price) {
    throw createError("Old price cannot be lower than current price.", 400, "INVALID_PRICE_COMPARISON");
  }
  if (data.discountPercent !== undefined && data.discountPercent !== null && data.oldPrice !== undefined && data.oldPrice !== null && data.price !== undefined && data.price !== null && data.oldPrice > 0) {
    const calculated = ((data.oldPrice - data.price) / data.oldPrice) * 100;
    if (Math.abs(calculated - data.discountPercent) > 0.5) throw createError("Discount percentage does not match old price and current price.", 400, "DISCOUNT_PRICE_MISMATCH");
  }
  if (data.stockQuantity !== undefined && data.stockQuantity > 0 && data.minimumOrderQty !== undefined && data.stockQuantity < data.minimumOrderQty) {
    throw createError("Stock quantity cannot be lower than minimum order quantity.", 400, "INVALID_STOCK_MINIMUM_ORDER");
  }
  if (data.lowStockAlert !== undefined && data.lowStockAlert !== null && data.stockQuantity !== undefined && data.stockQuantity !== null && data.stockQuantity > 0 && data.lowStockAlert > data.stockQuantity) {
    throw createError("Low stock alert cannot exceed available stock quantity.", 400, "INVALID_LOW_STOCK_ALERT_RANGE");
  }
  if (data.manufacturingDate && data.expiryDate && data.expiryDate < data.manufacturingDate) {
    throw createError("Expiry date cannot be before manufacturing date.", 400, "INVALID_EXPIRY_DATE_RANGE");
  }
  if (data.manufacturingDate && data.returnUntil && data.returnUntil < data.manufacturingDate) {
    throw createError("Return-until date cannot be before manufacturing date.", 400, "INVALID_RETURN_DATE_RANGE_BEFORE_MANUFACTURING");
  }
  if (data.expiryDate && data.returnUntil && data.returnUntil > data.expiryDate) {
    throw createError("Return-until date cannot be after expiry date.", 400, "INVALID_RETURN_DATE_RANGE");
  }
  return true;
}

/* =========================================================
   CATEGORY HIERARCHY
========================================================= */

async function validateCategoryHierarchy({ categoryId, subcategoryId, subSubcategoryId }, options = {}) {
  const { transaction } = options;

  const normalizedCategoryId = validateUUID(categoryId, "Category", "INVALID_CATEGORY_ID");

  const rootCategory = await Category.findOne({ where: { id: normalizedCategoryId }, transaction });
  if (!rootCategory) throw createError("Selected category does not exist.", 404, "CATEGORY_NOT_FOUND");
  if (rootCategory.isActive === false) throw createError("Selected category is inactive.", 400, "CATEGORY_INACTIVE");
  if (rootCategory.level !== undefined && rootCategory.level !== null && Number(rootCategory.level) !== 0) {
    throw createError("Selected category is not a root category.", 400, "INVALID_ROOT_CATEGORY");
  }

  let subcategory = null;
  if (!isEmpty(subcategoryId)) {
    const normalizedSubcategoryId = validateUUID(subcategoryId, "Subcategory", "INVALID_SUBCATEGORY_ID");
    subcategory = await Category.findOne({ where: { id: normalizedSubcategoryId }, transaction });
    if (!subcategory) throw createError("Selected subcategory does not exist.", 404, "SUBCATEGORY_NOT_FOUND");
    if (subcategory.isActive === false) throw createError("Selected subcategory is inactive.", 400, "SUBCATEGORY_INACTIVE");
    if (String(subcategory.parentCategoryId) !== normalizedCategoryId) throw createError("Selected subcategory does not belong to the selected category.", 400, "INVALID_SUBCATEGORY_PARENT");
  }

  let subSubcategory = null;
  if (!isEmpty(subSubcategoryId)) {
    if (!subcategory) throw createError("Subcategory is required when sub-subcategory is selected.", 400, "SUBCATEGORY_REQUIRED_FOR_SUB_SUBCATEGORY");
    const normalizedSubSubcategoryId = validateUUID(subSubcategoryId, "Sub-subcategory", "INVALID_SUB_SUBCATEGORY_ID");
    subSubcategory = await Category.findOne({ where: { id: normalizedSubSubcategoryId }, transaction });
    if (!subSubcategory) throw createError("Selected sub-subcategory does not exist.", 404, "SUB_SUBCATEGORY_NOT_FOUND");
    if (subSubcategory.isActive === false) throw createError("Selected sub-subcategory is inactive.", 400, "SUB_SUBCATEGORY_INACTIVE");
    if (String(subSubcategory.parentCategoryId) !== String(subcategory.id)) throw createError("Selected sub-subcategory does not belong to the selected subcategory.", 400, "INVALID_SUB_SUBCATEGORY_PARENT");
  }

  return { category: rootCategory, subcategory, subSubcategory };
}

/* =========================================================
   OWNERSHIP
========================================================= */

async function getOwnedProduct(productId, sellerId, options = {}) {
  const { transaction, rejectMissing = true } = options;
  const normalizedProductId = validateUUID(productId, "Product", "INVALID_PRODUCT_ID");
  const normalizedSellerId = validateSellerId(sellerId);
  const product = await Product.findOne({ where: { id: normalizedProductId, sellerId: normalizedSellerId }, transaction });
  if (!product && rejectMissing) throw createError("Product not found or you do not have permission to access it.", 404, "PRODUCT_NOT_FOUND");
  return product;
}

/* =========================================================
   PRODUCT SKU
========================================================= */

async function validateProductSku(sku, sellerId, options = {}) {
  const { transaction, excludeProductId = null } = options;
  const normalizedSellerId = validateSellerId(sellerId);
  const normalizedSku = normalizeSku(sku);
  if (!normalizedSku) return;
  const where = { sku: normalizedSku, sellerId: normalizedSellerId };
  if (excludeProductId) where.id = { [Op.ne]: validateUUID(excludeProductId, "Product", "INVALID_PRODUCT_ID") };
  const existing = await Product.findOne({ where, transaction, attributes: ["id", "sku", "sellerId"] });
  if (existing) throw createError(`SKU "${normalizedSku}" is already used by another product.`, 409, "PRODUCT_SKU_EXISTS");
}

/* =========================================================
   VARIANTS
========================================================= */

function validateVariantAttributes(attributes, variantIndex = 0) {
  if (!isPlainObject(attributes)) throw createError(`Variant attributes must be an object at index ${variantIndex}.`, 400, "INVALID_VARIANT_ATTRIBUTES");
  const keys = Object.keys(attributes);
  if (keys.length > LIMITS.VARIANT_ATTRIBUTES_MAX) throw createError(`Variant attributes cannot contain more than ${LIMITS.VARIANT_ATTRIBUTES_MAX} fields at index ${variantIndex}.`, 400, "TOO_MANY_VARIANT_ATTRIBUTES");
  const result = {};
  const keySet = new Set();
  for (const key of keys) {
    const normalizedKey = key.trim();
    if (normalizedKey.length < LIMITS.VARIANT_ATTRIBUTE_KEY_MIN || normalizedKey.length > LIMITS.VARIANT_ATTRIBUTE_KEY_MAX) {
      throw createError(`Variant attribute key "${key}" must contain ${LIMITS.VARIANT_ATTRIBUTE_KEY_MIN}-${LIMITS.VARIANT_ATTRIBUTE_KEY_MAX} characters.`, 400, "INVALID_VARIANT_ATTRIBUTE_KEY");
    }
    const keyLookup = normalizedKey.toLowerCase();
    if (RESERVED_NUTRITION_KEYS.has(keyLookup)) throw createError(`Variant attribute key "${normalizedKey}" is not allowed.`, 400, "INVALID_VARIANT_ATTRIBUTE_KEY");
    if (keySet.has(keyLookup)) throw createError(`Duplicate variant attribute key "${normalizedKey}".`, 409, "DUPLICATE_VARIANT_ATTRIBUTE_KEY");
    keySet.add(keyLookup);
    const value = attributes[key];
    if (typeof value !== "string" && typeof value !== "number" && typeof value !== "boolean") {
      throw createError(`Variant attribute "${normalizedKey}" must be a string, number or boolean.`, 400, "INVALID_VARIANT_ATTRIBUTE_VALUE");
    }
    if (typeof value === "number") {
      if (!Number.isFinite(value)) throw createError(`Variant attribute "${normalizedKey}" must contain a finite number.`, 400, "INVALID_VARIANT_ATTRIBUTE_NUMBER");
      if (Math.abs(value) > LIMITS.VARIANT_ATTRIBUTE_NUMBER_ABS_MAX) {
        throw createError(`Variant attribute "${normalizedKey}" exceeds the maximum supported numeric value.`, 400, "INVALID_VARIANT_ATTRIBUTE_NUMBER");
      }
      result[normalizedKey] = value;
      continue;
    }
    if (typeof value === "string") {
      const normalizedValue = value.trim();
      if (normalizedValue.length < LIMITS.VARIANT_ATTRIBUTE_STRING_MIN) throw createError(`Variant attribute "${normalizedKey}" cannot be empty.`, 400, "INVALID_VARIANT_ATTRIBUTE_VALUE");
      if (normalizedValue.length > LIMITS.VARIANT_ATTRIBUTE_STRING_MAX) throw createError(`Variant attribute "${normalizedKey}" cannot exceed ${LIMITS.VARIANT_ATTRIBUTE_STRING_MAX} characters.`, 400, "VARIANT_ATTRIBUTE_TOO_LONG");
      result[normalizedKey] = normalizedValue;
    } else result[normalizedKey] = value;
  }
  return result;
}

function validateVariants(variants) {
  if (variants === undefined || variants === null) return [];
  if (!Array.isArray(variants)) throw createError("Variants must be an array.", 400, "INVALID_VARIANTS");
  if (variants.length > LIMITS.VARIANT_MAX_COUNT) throw createError(`Maximum ${LIMITS.VARIANT_MAX_COUNT} variants are allowed.`, 400, "TOO_MANY_VARIANTS");
  const skuSet = new Set();
  return variants.map((variant, index) => {
    if (!isPlainObject(variant)) throw createError(`Invalid variant at index ${index}.`, 400, "INVALID_VARIANT");
    const item = { ...variant };
    item.name = validateStringLength(item.name, `Variant name at index ${index}`, LIMITS.VARIANT_NAME_MIN, LIMITS.VARIANT_NAME_MAX, { required: true, strictType: true });
    if (!isEmpty(item.sku)) {
      item.sku = normalizeSku(item.sku);
      if (item.sku.length < LIMITS.VARIANT_SKU_MIN || item.sku.length > LIMITS.VARIANT_SKU_MAX) throw createError(`Variant SKU at index ${index} must contain ${LIMITS.VARIANT_SKU_MIN}-${LIMITS.VARIANT_SKU_MAX} characters.`, 400, "INVALID_VARIANT_SKU_LENGTH");
      if (!/^[A-Z0-9_-]+$/.test(item.sku)) throw createError(`Invalid variant SKU format at index ${index}.`, 400, "INVALID_VARIANT_SKU_FORMAT");
      if (skuSet.has(item.sku)) throw createError(`Duplicate variant SKU "${item.sku}".`, 409, "DUPLICATE_VARIANT_SKU");
      skuSet.add(item.sku);
    } else item.sku = null;
    item.price = validateDecimal(item.price, `Variant price at index ${index}`, LIMITS.VARIANT_PRICE_MIN, LIMITS.VARIANT_PRICE_MAX);
    if (!isActualInteger(item.stock)) throw createError(`Variant stock is required and must be a whole number at index ${index}.`, 400, "VARIANT_STOCK_REQUIRED");
    if (item.stock < LIMITS.VARIANT_STOCK_MIN || item.stock > LIMITS.VARIANT_STOCK_MAX) throw createError(`Variant stock at index ${index} must be between ${LIMITS.VARIANT_STOCK_MIN} and ${LIMITS.VARIANT_STOCK_MAX}.`, 400, "INVALID_VARIANT_STOCK");
    if (!isEmpty(item.oldPrice)) {
      item.oldPrice = validateDecimal(item.oldPrice, `Variant old price at index ${index}`, LIMITS.VARIANT_OLD_PRICE_MIN, LIMITS.VARIANT_OLD_PRICE_MAX);
      if (item.oldPrice < item.price) throw createError(`Variant old price at index ${index} must be greater than or equal to the current price.`, 400, "INVALID_VARIANT_OLD_PRICE");
    } else item.oldPrice = null;
    if (!isEmpty(item.unit)) {
      const unit = String(item.unit).trim().toUpperCase();
      if (unit.length < LIMITS.VARIANT_UNIT_MIN || unit.length > LIMITS.VARIANT_UNIT_MAX) throw createError(`Variant unit at index ${index} must be between ${LIMITS.VARIANT_UNIT_MIN} and ${LIMITS.VARIANT_UNIT_MAX} characters.`, 400, "INVALID_VARIANT_UNIT");
      if (!/^[A-Z0-9][A-Z0-9 _./-]*$/i.test(unit)) throw createError(`Variant unit at index ${index} contains invalid characters.`, 400, "INVALID_VARIANT_UNIT");
      item.unit = unit;
    } else item.unit = DEFAULTS.unit;
    if (!isEmpty(item.image)) {
      const image = String(item.image).trim();
      if (image.length < LIMITS.VARIANT_IMAGE_MIN || image.length > LIMITS.VARIANT_IMAGE_MAX) throw createError(`Variant image at index ${index} must be between ${LIMITS.VARIANT_IMAGE_MIN} and ${LIMITS.VARIANT_IMAGE_MAX} characters.`, 400, "INVALID_VARIANT_IMAGE");
      if (!isValidMediaUrl(image)) throw createError(`Variant image at index ${index} must be a valid HTTP/HTTPS URL or relative path.`, 400, "INVALID_VARIANT_IMAGE_URL");
      item.image = image;
    } else item.image = null;
    if (!isEmpty(item.status)) item.status = validateEnumField(item.status, `Variant status at index ${index}`, VARIANT_STATUSES, "INVALID_VARIANT_STATUS");
    else item.status = "ACTIVE";
    if (!isEmpty(item.color)) item.color = validateStringLength(item.color, `Variant color at index ${index}`, LIMITS.VARIANT_COLOR_MIN, LIMITS.VARIANT_COLOR_MAX); else item.color = null;
    if (!isEmpty(item.size)) item.size = validateStringLength(item.size, `Variant size at index ${index}`, LIMITS.VARIANT_SIZE_MIN, LIMITS.VARIANT_SIZE_MAX); else item.size = null;
    if (!isEmpty(item.material)) item.material = validateStringLength(item.material, `Variant material at index ${index}`, LIMITS.VARIANT_MATERIAL_MIN, LIMITS.VARIANT_MATERIAL_MAX); else item.material = null;
    if (!isEmpty(item.weight)) {
      const normalizedWeight = normalizeWeight(item.weight);
      if (normalizedWeight === null) throw createError(`Variant weight at index ${index} must be a valid non-negative number (e.g. 500, "500 g", "1.5 kg").`, 400, "INVALID_VARIANT_WEIGHT");
      if (normalizedWeight < LIMITS.VARIANT_WEIGHT_MIN || normalizedWeight > LIMITS.VARIANT_WEIGHT_MAX) throw createError(`Variant weight at index ${index} must be between ${LIMITS.VARIANT_WEIGHT_MIN} and ${LIMITS.VARIANT_WEIGHT_MAX} (grams).`, 400, "INVALID_VARIANT_WEIGHT_RANGE");
      item.weight = normalizedWeight;
    } else item.weight = null;
    if (item.attributes !== undefined && item.attributes !== null) item.attributes = validateVariantAttributes(item.attributes, index);
    else item.attributes = {};
    return item;
  });
}

async function validateVariantSkus(variants, options = {}) {
  const { transaction, productId = null } = options;
  if (!Array.isArray(variants) || variants.length === 0) return;
  const skus = variants.map((v) => normalizeSku(v.sku)).filter(Boolean);
  if (!skus.length) return;
  const where = { sku: { [Op.in]: skus } };
  if (productId) where.productId = { [Op.ne]: validateUUID(productId, "Product", "INVALID_PRODUCT_ID") };
  const existing = await ProductVariant.findAll({ where, transaction, attributes: ["id", "sku", "productId"], limit: 1 });
  if (existing.length) throw createError(`Variant SKU "${existing[0].sku}" is already in use.`, 409, "VARIANT_SKU_EXISTS");
}

async function validateVariantUnits(variants, options = {}) {
  const { transaction } = options;
  if (!Array.isArray(variants) || variants.length === 0) return;

  const units = [
    ...new Set(variants.map((v) => normalizeUnitValue(v.unit)).filter(Boolean)),
  ];

  if (!units.length) return;

  if (!ProductUnit || typeof ProductUnit.findAll !== "function") {
    throw createError("ProductUnit master model is unavailable.", 500, "PRODUCT_UNIT_MODEL_UNAVAILABLE");
  }

  const found = await ProductUnit.findAll({
    where: { name: { [Op.in]: units }, isActive: true },
    attributes: ["name"],
    transaction,
  });

  const foundSet = new Set(found.map((u) => String(u.name).toUpperCase()));
  const missing = units.filter((u) => !foundSet.has(u));

  if (missing.length > 0) {
    throw createError(`Unit(s) not found or inactive: ${missing.join(", ")}.`, 400, "UNIT_NOT_FOUND", { missing });
  }
}

/* =========================================================
   MEDIA
========================================================= */

function isValidMediaUrl(url) {
  if (typeof url !== "string") return false;
  const value = url.trim();
  if (/^https?:\/\/[^\s]+$/i.test(value)) return true;
  if (/^\/[^/\s\\][^\s\\]*$/.test(value)) return true;
  return false;
}

function canonicalizeMediaUrl(url) {
  if (typeof url !== "string") return url;
  const trimmed = url.trim();
  if (!trimmed) return trimmed;

  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return trimmed.length > 1 ? trimmed.replace(/\/+$/, "") : trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    parsed.protocol = parsed.protocol.toLowerCase();
    parsed.hostname = parsed.hostname.toLowerCase();
    let pathname = parsed.pathname;
    if (pathname.length > 1) pathname = pathname.replace(/\/+$/, "");
    return `${parsed.protocol}//${parsed.host}${pathname}${parsed.search || ""}`;
  } catch {
    return trimmed;
  }
}

function validateMedia(media) {
  if (media === undefined || media === null) return [];
  if (!Array.isArray(media)) throw createError("Media must be an array.", 400, "INVALID_MEDIA");

  const counts = { MAIN_IMAGE: 0, GALLERY_IMAGE: 0, VIDEO: 0, VIDEO_THUMBNAIL: 0 };
  const sortOrders = new Set();
  const canonicalUrls = new Set();

  const normalized = media.map((item, index) => {
    if (!isPlainObject(item)) throw createError(`Invalid media item at index ${index}.`, 400, "INVALID_MEDIA_ITEM");
    const value = { ...item };

    if (isEmpty(value.type)) throw createError(`Media type is required at index ${index}.`, 400, "MEDIA_TYPE_REQUIRED");
    value.type = validateEnumField(value.type, `Media type at index ${index}`, MEDIA_TYPES, "INVALID_MEDIA_TYPE");

    if (isEmpty(value.url)) throw createError(`Media URL is required at index ${index}.`, 400, "MEDIA_URL_REQUIRED");
    if (typeof value.url !== "string") throw createError(`Media URL must be a string at index ${index}.`, 400, "INVALID_MEDIA_URL_TYPE");

    value.url = value.url.trim();
    if (value.url.length < LIMITS.MEDIA_URL_MIN || value.url.length > LIMITS.MEDIA_URL_MAX) {
      throw createError(`Media URL at index ${index} must contain ${LIMITS.MEDIA_URL_MIN}-${LIMITS.MEDIA_URL_MAX} characters.`, 400, "INVALID_MEDIA_URL_LENGTH");
    }
    if (!isValidMediaUrl(value.url)) throw createError(`Invalid media URL at index ${index}.`, 400, "INVALID_MEDIA_URL");

    const canonical = canonicalizeMediaUrl(value.url).toLowerCase();
    if (canonicalUrls.has(canonical)) throw createError(`Duplicate media URL at index ${index}.`, 409, "DUPLICATE_MEDIA_URL");
    canonicalUrls.add(canonical);

    value.url = canonicalizeMediaUrl(value.url);

    if (value.thumbnailUrl !== undefined && value.thumbnailUrl !== null && value.thumbnailUrl !== "") {
      value.thumbnailUrl = String(value.thumbnailUrl).trim();
      if (value.thumbnailUrl.length > LIMITS.MEDIA_URL_MAX) throw createError(`Thumbnail URL at index ${index} cannot exceed ${LIMITS.MEDIA_URL_MAX} characters.`, 400, "THUMBNAIL_URL_TOO_LONG");
      if (!isValidMediaUrl(value.thumbnailUrl)) throw createError(`Invalid thumbnail URL at index ${index}.`, 400, "INVALID_THUMBNAIL_URL");
      value.thumbnailUrl = canonicalizeMediaUrl(value.thumbnailUrl);
    } else value.thumbnailUrl = null;

    if (value.title !== undefined && value.title !== null && value.title !== "") {
      value.title = validateStringLength(value.title, `Media title at index ${index}`, LIMITS.MEDIA_TITLE_MIN, LIMITS.MEDIA_TITLE_MAX);
    } else value.title = null;

    if (value.sortOrder === undefined || value.sortOrder === null || value.sortOrder === "") {
      value.sortOrder = index;
    } else {
      if (!isActualInteger(value.sortOrder)) throw createError(`Media sort order at index ${index} must be a whole number.`, 400, "INVALID_MEDIA_SORT_ORDER");
      if (value.sortOrder < LIMITS.MEDIA_SORT_MIN || value.sortOrder > LIMITS.MEDIA_SORT_MAX) throw createError(`Media sort order at index ${index} must be between ${LIMITS.MEDIA_SORT_MIN} and ${LIMITS.MEDIA_SORT_MAX}.`, 400, "INVALID_MEDIA_SORT_ORDER");
    }
    if (sortOrders.has(value.sortOrder)) throw createError(`Duplicate media sortOrder "${value.sortOrder}".`, 409, "DUPLICATE_MEDIA_SORT_ORDER");
    sortOrders.add(value.sortOrder);

    counts[value.type] += 1;
    return value;
  });

  if (counts.MAIN_IMAGE > LIMITS.MAX_MAIN_IMAGES) throw createError("Only one main image is allowed.", 400, "MULTIPLE_MAIN_IMAGES");
  if (counts.GALLERY_IMAGE > LIMITS.MAX_GALLERY_IMAGES) throw createError(`Maximum ${LIMITS.MAX_GALLERY_IMAGES} gallery images are allowed.`, 400, "TOO_MANY_GALLERY_IMAGES");
  if (counts.VIDEO > LIMITS.MAX_VIDEOS) throw createError(`Maximum ${LIMITS.MAX_VIDEOS} videos are allowed.`, 400, "TOO_MANY_VIDEOS");
  if (counts.VIDEO_THUMBNAIL > LIMITS.MAX_VIDEO_THUMBNAILS) throw createError(`Maximum ${LIMITS.MAX_VIDEO_THUMBNAILS} video thumbnails are allowed.`, 400, "TOO_MANY_VIDEO_THUMBNAILS");
  if (counts.VIDEO === 0 && counts.VIDEO_THUMBNAIL > 0) throw createError("Video thumbnails cannot be added without a video.", 400, "VIDEO_REQUIRED_FOR_THUMBNAIL");

  for (const item of normalized) {
    if (item.type === "VIDEO_THUMBNAIL" && item.thumbnailUrl) {
      throw createError("A video thumbnail cannot contain another thumbnail URL.", 400, "INVALID_VIDEO_THUMBNAIL");
    }
  }

  return normalized;
}

/* =========================================================
   NUTRITION
========================================================= */

function validateNutrition(nutrition) {
  if (nutrition === undefined || nutrition === null) return null;
  if (!isPlainObject(nutrition)) throw createError("Nutrition data must be an object.", 400, "INVALID_NUTRITION");

  const result = {};

  for (const key of Object.keys(nutrition)) {
    if (!NUTRITION_ALLOWED_FIELDS.has(key)) continue;
    result[key] = nutrition[key];
  }

  if (result.vegType !== undefined && result.vegType !== null && result.vegType !== "") {
    result.vegType = validateEnumField(result.vegType, "Veg type", VEG_TYPES, "INVALID_VEG_TYPE");
  } else result.vegType = null;

  if (result.ingredients !== undefined && result.ingredients !== null && result.ingredients !== "") {
    result.ingredients = validateStringLength(result.ingredients, "Ingredients", LIMITS.NUTRITION_INGREDIENTS_MIN, LIMITS.NUTRITION_INGREDIENTS_MAX);
  } else result.ingredients = null;

  if (result.allergens !== undefined && result.allergens !== null && result.allergens !== "") {
    result.allergens = validateStringLength(result.allergens, "Allergens", LIMITS.NUTRITION_ALLERGENS_MIN, LIMITS.NUTRITION_ALLERGENS_MAX);
  } else result.allergens = null;

  if (result.servingSize !== undefined && result.servingSize !== null && result.servingSize !== "") {
    result.servingSize = validateStringLength(result.servingSize, "Serving size", LIMITS.NUTRITION_SERVING_SIZE_MIN, LIMITS.NUTRITION_SERVING_SIZE_MAX);
  } else result.servingSize = null;

  if (result.netQuantity !== undefined && result.netQuantity !== null && result.netQuantity !== "") {
    result.netQuantity = validateStringLength(result.netQuantity, "Net quantity", LIMITS.NUTRITION_NET_QUANTITY_MIN, LIMITS.NUTRITION_NET_QUANTITY_MAX);
  } else result.netQuantity = null;

  if (isProvided(result.batchNumber)) {
    result.batchNumber = validateStringLength(result.batchNumber, "Batch number", LIMITS.NUTRITION_BATCH_MIN, LIMITS.NUTRITION_BATCH_MAX);
    if (!/^[A-Za-z0-9][A-Za-z0-9_./-]*$/.test(result.batchNumber)) throw createError("Batch number contains invalid characters.", 400, "INVALID_NUTRITION_BATCH");
  } else result.batchNumber = null;

  if (isProvided(result.fssaiLicense)) {
    result.fssaiLicense = validateStringLength(result.fssaiLicense, "FSSAI license", LIMITS.NUTRITION_FSSAI_MIN, LIMITS.NUTRITION_FSSAI_MAX).toUpperCase();
    if (!/^[A-Z0-9./_-]+$/.test(result.fssaiLicense)) throw createError("FSSAI license contains invalid characters.", 400, "INVALID_NUTRITION_FSSAI");
  } else result.fssaiLicense = null;

  if (isProvided(result.storageInstructions)) {
    result.storageInstructions = validateStringLength(result.storageInstructions, "Storage instructions", LIMITS.NUTRITION_STORAGE_MIN, LIMITS.NUTRITION_STORAGE_MAX);
  } else result.storageInstructions = null;

  if (result.nutritionData !== undefined && result.nutritionData !== null) {
    result.nutritionData = validateNutritionData(result.nutritionData);
  } else result.nutritionData = null;

  return result;
}

function validateNutritionData(nutritionData) {
  if (!isPlainObject(nutritionData)) throw createError("nutritionData must be an object.", 400, "INVALID_NUTRITION_DATA");
  const keys = Object.keys(nutritionData);
  if (keys.length > LIMITS.NUTRITION_FIELDS_MAX) throw createError(`nutritionData cannot contain more than ${LIMITS.NUTRITION_FIELDS_MAX} fields.`, 400, "TOO_MANY_NUTRITION_FIELDS");
  const result = {};
  const keySet = new Set();
  for (const key of keys) {
    const normalizedKey = key.trim();
    if (normalizedKey.length < LIMITS.NUTRITION_KEY_MIN || normalizedKey.length > LIMITS.NUTRITION_KEY_MAX) throw createError(`Nutrition field "${key}" must contain ${LIMITS.NUTRITION_KEY_MIN}-${LIMITS.NUTRITION_KEY_MAX} characters.`, 400, "INVALID_NUTRITION_KEY");
    const lookup = normalizedKey.toLowerCase();
    if (RESERVED_NUTRITION_KEYS.has(lookup)) throw createError(`Nutrition field "${normalizedKey}" is not allowed.`, 400, "INVALID_NUTRITION_KEY");
    if (keySet.has(lookup)) throw createError(`Duplicate nutrition field "${normalizedKey}".`, 409, "DUPLICATE_NUTRITION_KEY");
    keySet.add(lookup);
    const value = nutritionData[key];
    if (typeof value !== "string" && typeof value !== "number") throw createError(`Nutrition field "${normalizedKey}" must be a string or number.`, 400, "INVALID_NUTRITION_VALUE");
    if (typeof value === "number") {
      if (!Number.isFinite(value)) throw createError(`Nutrition field "${normalizedKey}" must contain a finite number.`, 400, "INVALID_NUTRITION_NUMBER");
      if (value < LIMITS.NUTRITION_NUMBER_MIN || value > LIMITS.NUTRITION_NUMBER_MAX) throw createError(`Nutrition field "${normalizedKey}" must be between ${LIMITS.NUTRITION_NUMBER_MIN} and ${LIMITS.NUTRITION_NUMBER_MAX}.`, 400, "NUTRITION_NUMBER_RANGE");
      result[normalizedKey] = value;
      continue;
    }
    const normalizedValue = value.trim();
    if (normalizedValue.length < LIMITS.NUTRITION_STRING_MIN) throw createError(`Nutrition field "${normalizedKey}" cannot be empty.`, 400, "INVALID_NUTRITION_VALUE");
    if (normalizedValue.length > LIMITS.NUTRITION_STRING_MAX) throw createError(`Nutrition field "${normalizedKey}" cannot exceed ${LIMITS.NUTRITION_STRING_MAX} characters.`, 400, "NUTRITION_VALUE_TOO_LONG");
    result[normalizedKey] = normalizedValue;
  }
  if (Object.keys(result).length === 0) return null;
  return result;
}

/* =========================================================
   CHILD SECTIONS
========================================================= */

function sanitizeSectionValue(value, path, depth = 0) {
  if (depth > SECTION_LIMITS.MAX_DEPTH) throw createError(`${path} is nested too deeply (max ${SECTION_LIMITS.MAX_DEPTH} levels).`, 400, "SECTION_TOO_DEEP");
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed.length > SECTION_LIMITS.STRING_MAX) throw createError(`${path} cannot exceed ${SECTION_LIMITS.STRING_MAX} characters.`, 400, "SECTION_VALUE_TOO_LONG");
    return trimmed;
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw createError(`${path} must be a finite number.`, 400, "INVALID_SECTION_NUMBER");
    return value;
  }
  if (typeof value === "boolean") return value;

  if (Array.isArray(value)) {
    if (value.length > SECTION_LIMITS.MAX_ARRAY_ITEMS) throw createError(`${path} cannot contain more than ${SECTION_LIMITS.MAX_ARRAY_ITEMS} items.`, 400, "SECTION_TOO_MANY_ITEMS");

    const sanitized = [];
    for (let i = 0; i < value.length; i += 1) {
      const item = sanitizeSectionValue(value[i], `${path}[${i}]`, depth + 1);
      if (item !== undefined) sanitized.push(item);
    }
    return sanitized;
  }

  if (isPlainObject(value)) {
    const keys = Object.keys(value);
    if (keys.length > SECTION_LIMITS.MAX_OBJECT_KEYS) throw createError(`${path} cannot contain more than ${SECTION_LIMITS.MAX_OBJECT_KEYS} fields.`, 400, "SECTION_TOO_MANY_FIELDS");
    const result = {};
    for (const key of keys) {
      const normalizedKey = key.trim();
      if (normalizedKey.length < SECTION_LIMITS.KEY_MIN || normalizedKey.length > SECTION_LIMITS.KEY_MAX) throw createError(`${path} field "${key}" must contain ${SECTION_LIMITS.KEY_MIN}-${SECTION_LIMITS.KEY_MAX} characters.`, 400, "INVALID_SECTION_KEY");
      if (RESERVED_NUTRITION_KEYS.has(normalizedKey.toLowerCase())) throw createError(`${path} field "${normalizedKey}" is not allowed.`, 400, "INVALID_SECTION_KEY");
      const sanitized = sanitizeSectionValue(value[key], `${path}.${normalizedKey}`, depth + 1);
      if (sanitized !== undefined) result[normalizedKey] = sanitized;
    }
    return result;
  }

  throw createError(`${path} contains an unsupported value type.`, 400, "INVALID_SECTION_VALUE");
}

function validateObjectSection(value, sectionName) {
  if (value === undefined || value === null) return null;
  if (!isPlainObject(value)) throw createError(`${sectionName} must be an object.`, 400, `INVALID_${sectionName.toUpperCase()}`);
  const result = sanitizeSectionValue(value, sectionName);
  return Object.keys(result).length === 0 ? null : result;
}

function validateArrayOrObjectSection(value, sectionName, maxItems) {
  if (value === undefined || value === null) return null;
  if (Array.isArray(value)) {
    if (value.length > maxItems) throw createError(`${sectionName} cannot contain more than ${maxItems} items.`, 400, `TOO_MANY_${sectionName.toUpperCase()}`);
    const result = sanitizeSectionValue(value, sectionName);
    return result.length === 0 ? null : result;
  }
  if (isPlainObject(value)) {
    const result = sanitizeSectionValue(value, sectionName);
    if (Object.keys(result).length > maxItems) throw createError(`${sectionName} cannot contain more than ${maxItems} fields.`, 400, `TOO_MANY_${sectionName.toUpperCase()}`);
    return Object.keys(result).length === 0 ? null : result;
  }
  throw createError(`${sectionName} must be an array or an object.`, 400, `INVALID_${sectionName.toUpperCase()}`);
}

function validateSpecifications(specifications) {
  return validateArrayOrObjectSection(specifications, "specifications", SECTION_LIMITS.SPECIFICATIONS_MAX_ITEMS);
}

/* ✅ FIX: if details is an array, flatten/merge into a single object
   because the persistence layer expects an object. */
function normalizeDetailsShape(details) {
  if (details === undefined || details === null) return null;

  if (Array.isArray(details)) {
    /* Reject arrays of non-objects */
    const merged = {};
    details.forEach((item, index) => {
      if (!isPlainObject(item)) {
        throw createError(`details[${index}] must be an object.`, 400, "INVALID_DETAILS_ITEM");
      }
      for (const [key, value] of Object.entries(item)) {
        if (merged[key] !== undefined) {
          /* Later items override earlier ones — acceptable for
             key/value detail arrays. */
        }
        merged[key] = value;
      }
    });
    return merged;
  }

  return details;
}

function validateDetails(details) {
  if (details === undefined || details === null) return null;
  const normalizedShape = normalizeDetailsShape(details);
  validateDetailsAllowedFields(normalizedShape);
  return validateArrayOrObjectSection(normalizedShape, "details", SECTION_LIMITS.DETAILS_MAX_ITEMS);
}

/* ✅ FIX: normalize string usage steps into { stepNumber, title, description }
   objects so downstream services always receive the same shape. */
function normalizeUsageStepItem(step, index) {
  if (typeof step === "string") {
    const trimmed = step.trim();
    if (trimmed.length < SECTION_LIMITS.USAGE_STEP_STRING_MIN || trimmed.length > SECTION_LIMITS.USAGE_STEP_STRING_MAX) {
      throw createError(`Usage step at index ${index} must contain ${SECTION_LIMITS.USAGE_STEP_STRING_MIN}-${SECTION_LIMITS.USAGE_STEP_STRING_MAX} characters.`, 400, "INVALID_USAGE_STEP_LENGTH");
    }
    return {
      stepNumber: index + 1,
      title: trimmed,
      description: trimmed,
    };
  }

  if (isPlainObject(step)) {
    for (const key of Object.keys(step)) {
      if (!USAGE_STEP_ALLOWED_FIELDS.has(key)) {
        throw createError(`Usage step field "${key}" is not allowed at index ${index}.`, 400, "UNSUPPORTED_USAGE_STEP_FIELD");
      }
    }

    const sanitized = sanitizeSectionValue(step, `usageSteps[${index}]`, 1);

    if (!sanitized.title || typeof sanitized.title !== "string") throw createError(`Usage step at index ${index} must have a title.`, 400, "USAGE_STEP_TITLE_REQUIRED");
    if (sanitized.title.length < SECTION_LIMITS.USAGE_STEP_TITLE_MIN || sanitized.title.length > SECTION_LIMITS.USAGE_STEP_TITLE_MAX) throw createError(`Usage step title at index ${index} must contain ${SECTION_LIMITS.USAGE_STEP_TITLE_MIN}-${SECTION_LIMITS.USAGE_STEP_TITLE_MAX} characters.`, 400, "INVALID_USAGE_STEP_TITLE_LENGTH");
    if (!sanitized.description || typeof sanitized.description !== "string") throw createError(`Usage step at index ${index} must have a description.`, 400, "USAGE_STEP_DESCRIPTION_REQUIRED");
    if (sanitized.description.length < SECTION_LIMITS.USAGE_STEP_DESCRIPTION_MIN || sanitized.description.length > SECTION_LIMITS.USAGE_STEP_DESCRIPTION_MAX) throw createError(`Usage step description at index ${index} must contain ${SECTION_LIMITS.USAGE_STEP_DESCRIPTION_MIN}-${SECTION_LIMITS.USAGE_STEP_DESCRIPTION_MAX} characters.`, 400, "INVALID_USAGE_STEP_DESCRIPTION_LENGTH");

    /* ✅ Ensure stepNumber is present */
    if (sanitized.stepNumber === undefined || sanitized.stepNumber === null || sanitized.stepNumber === "") {
      sanitized.stepNumber = index + 1;
    } else {
      if (!isActualInteger(sanitized.stepNumber)) {
        throw createError(`Usage step number at index ${index} must be a whole number.`, 400, "INVALID_USAGE_STEP_NUMBER");
      }
      if (sanitized.stepNumber < 1 || sanitized.stepNumber > 100) {
        throw createError(`Usage step number at index ${index} must be between 1 and 100.`, 400, "INVALID_USAGE_STEP_NUMBER");
      }
    }

    return sanitized;
  }

  throw createError(`Usage step at index ${index} must be a string or an object.`, 400, "INVALID_USAGE_STEP");
}

function validateUsageSteps(usageSteps) {
  if (usageSteps === undefined || usageSteps === null) return null;
  if (!Array.isArray(usageSteps)) throw createError("usageSteps must be an array.", 400, "INVALID_USAGE_STEPS");
  if (usageSteps.length > SECTION_LIMITS.USAGE_STEPS_MAX_ITEMS) throw createError(`Maximum ${SECTION_LIMITS.USAGE_STEPS_MAX_ITEMS} usage steps are allowed.`, 400, "TOO_MANY_USAGE_STEPS");

  const seenStepNumbers = new Set();

  const result = usageSteps.map((step, index) => {
    const normalized = normalizeUsageStepItem(step, index);

    if (seenStepNumbers.has(normalized.stepNumber)) {
      throw createError(`Duplicate usage step number ${normalized.stepNumber}.`, 409, "DUPLICATE_USAGE_STEP");
    }
    seenStepNumbers.add(normalized.stepNumber);

    return normalized;
  });

  return result.length === 0 ? null : result;
}

function validateShipping(shipping) { return validateObjectSection(shipping, "shipping"); }
function validateOffer(offer) { return validateObjectSection(offer, "offer"); }
function validateCoupon(coupon) { return validateObjectSection(coupon, "coupon"); }
function validateReward(reward) { return validateObjectSection(reward, "reward"); }
function validateReturnPolicy(returnPolicy) { return validateObjectSection(returnPolicy, "returnPolicy"); }

/* ✅ FIX: warranty accepts boolean as well as object.
   - `false`  → returns null (meaning "no warranty")
   - `true`   → returns { available: true }
   - object   → sanitized object */
function validateWarranty(warranty) {
  if (warranty === undefined || warranty === null) return null;

  if (typeof warranty === "boolean") {
    if (warranty === false) return null;
    return { available: true };
  }

  if (!isPlainObject(warranty)) {
    throw createError("warranty must be an object or a boolean.", 400, "INVALID_WARRANTY");
  }

  const result = sanitizeSectionValue(warranty, "warranty");
  return Object.keys(result).length === 0 ? null : result;
}

function validateCompliance(compliance) { return validateObjectSection(compliance, "compliance"); }

function validateProductSections(body = {}) {
  const validators = {
    specifications: validateSpecifications,
    details: validateDetails,
    usageSteps: validateUsageSteps,
    shipping: validateShipping,
    offer: validateOffer,
    coupon: validateCoupon,
    reward: validateReward,
    returnPolicy: validateReturnPolicy,
    warranty: validateWarranty,
    compliance: validateCompliance,
  };
  const sections = {};
  for (const name of Object.keys(SECTION_SHAPES)) {
    if (hasOwn(body, name) && body[name] !== undefined) {
      sections[name] = validators[name](body[name]);
    }
  }
  return sections;
}

/* =========================================================
   LOGGING
========================================================= */

function logValidationStart(body, sellerId, options = {}) {
  if (IS_PRODUCTION) return;
  console.log("\n╔══════════════════════════════════════════════════════╗");
  console.log("║  SJR CROWNIA — PRODUCT VALIDATION ENGINE             ║");
  console.log("╚══════════════════════════════════════════════════════╝");
  console.log("► REQUIRED (*) FIELDS :", REQUIRED_FIELDS.join(", "));
  console.log("► DRAFT MODE          :", Boolean(options.draft));
  console.log("► PARTIAL MODE        :", Boolean(options.partial));
  console.log("► SELLER ID           :", sellerId);
  console.log("► INCOMING KEYS       :", Object.keys(body || {}).join(", "));
  console.log("──────────────────────────────────────────────────────");
}

function logLimits() {
  if (IS_PRODUCTION) return;
  console.log("► MIN / MAX LIMITS:");
  console.log(JSON.stringify(LIMITS, null, 2));
  console.log("► SELLER ID LIMITS:");
  console.log({ SELLER_ID_MIN, SELLER_ID_MAX: SELLER_ID_MAX_BIG.toString() });
}

function logValidationErrors(errors = []) {
  if (IS_PRODUCTION) return;
  if (!errors.length) { console.log("► VALIDATION RESULT   : ✅ PASS"); return; }
  console.log("► VALIDATION RESULT   : ❌ FAIL");
  console.log("► ERRORS:");
  errors.forEach((error, index) => { console.log(`   ${index + 1}. [${error.field}] (${error.code}) → ${error.message}`); });
}

function logValidatedData(data) {
  if (IS_PRODUCTION) return;
  console.log("► VALIDATED DATA:");
  console.log(JSON.stringify(data, null, 2));
  console.log("══════════════════════════════════════════════════════\n");
}

/* =========================================================
   COMPLETE CREATE PRODUCT VALIDATION
========================================================= */

async function validateCreateProductPayload(body, sellerId, options = {}) {
  const { transaction, draft = false } = options;

  logValidationStart(body, sellerId, { draft, partial: false });
  logLimits();

  if (!transaction) {
    if (!IS_PRODUCTION) {
      console.warn(
        "[productValidationService] validateCreateProductPayload called without a transaction. " +
          "A mid-operation failure may leave partial data."
      );
    }
  }

  const normalizedSellerId = validateSellerId(sellerId);
  const data = validateBasicProductPayload(body, { draft, partial: false });

  validateProductCrossFields(data);

  await validateCategoryHierarchy(
    {
      categoryId: data.categoryId,
      subcategoryId: data.subcategoryId,
      subSubcategoryId: data.subSubcategoryId,
    },
    { transaction }
  );

  await validateUnitExists(data.unit, { transaction });
  await validateProductSku(data.sku, normalizedSellerId, { transaction });

  const variants = validateVariants(body.variants);
  await validateVariantSkus(variants, { transaction });
  await validateVariantUnits(variants, { transaction });

  const media = validateMedia(body.media);

  validateNutritionApplicability(
    data.productType,
    body.nutrition !== undefined && body.nutrition !== null
  );
  const nutrition = validateNutrition(body.nutrition);

  const sections = validateProductSections(body);
  Object.assign(data, sections);

  /* ✅ Strip raw child sections from `data` — consumers should
     use the returned `variants`, `media`, `nutrition` instead. */
  delete data.variants;
  delete data.media;
  delete data.nutrition;

  if (!draft) {
    const mainImage = media.find((item) => item.type === "MAIN_IMAGE");
    if (!mainImage) throw createError("Main product image is required.", 400, "MAIN_IMAGE_REQUIRED");
  }

  logValidatedData({ data, variants, media, nutrition, sections });

  return {
    sellerId: normalizedSellerId,
    data,
    variants,
    media,
    nutrition,
    sections,
  };
}

/* =========================================================
   UPDATE PRODUCT VALIDATION
========================================================= */

function validateUpdateProductPayload(body = {}, options = {}) {
  if (!isPlainObject(body)) {
    throw createError("Product update payload must be an object.", 400, "INVALID_PRODUCT_UPDATE_PAYLOAD");
  }

  const { existingProductType = null } = options;

  const draft =
    body.status === "DRAFT" ||
    (typeof body.status === "string" && body.status.trim().toUpperCase() === "DRAFT");

  const data = validateBasicProductPayload(body, { draft, partial: true });

  /* NUTRITION */
  let nutrition = null;
  if (body.nutrition !== undefined && body.nutrition !== null) {
    const effectiveType =
      data.productType !== undefined && data.productType !== null
        ? data.productType
        : existingProductType;

    validateNutritionApplicability(effectiveType, true);
    nutrition = validateNutrition(body.nutrition);
    if (nutrition !== null) data.nutrition = nutrition;
  }

  /* SECTIONS */
  const sections = validateProductSections(body);
  Object.assign(data, sections);

  /* MEDIA */
  let media = null;
  if (body.media !== undefined && body.media !== null) {
    media = validateMedia(body.media);
    data.media = media;
  }

  /* VARIANTS */
  let variants = null;
  if (body.variants !== undefined && body.variants !== null) {
    variants = validateVariants(body.variants);
    data.variants = variants;
  }

  /* CROSS FIELDS */
  validateProductCrossFields(data);

  /* ✅ Strip raw child arrays from `data` for consistency with
     validateCreateProductPayload. Callers must use the returned
     top-level `media`, `variants`, `nutrition`, `sections`. */
  delete data.media;
  delete data.variants;
  delete data.nutrition;

  return { data, sections, nutrition, media, variants };
}

async function validateUpdateProductPayloadAsync(body = {}, sellerId, options = {}) {
  if (!isPlainObject(body)) {
    throw createError("Product update payload must be an object.", 400, "INVALID_PRODUCT_UPDATE_PAYLOAD");
  }

  const {
    transaction,
    productId = null,
    existingProductType = null,
  } = options;

  const normalizedSellerId = validateSellerId(sellerId);

  const { data, sections, nutrition, media, variants } =
    validateUpdateProductPayload(body, { existingProductType });

  if (data.categoryId || data.subcategoryId || data.subSubcategoryId) {
    await validateCategoryHierarchy(
      {
        categoryId: data.categoryId,
        subcategoryId: data.subcategoryId,
        subSubcategoryId: data.subSubcategoryId,
      },
      { transaction }
    );
  }

  if (data.unit !== undefined) {
    await validateUnitExists(data.unit, { transaction });
  }

  if (data.sku !== undefined) {
    await validateProductSku(data.sku, normalizedSellerId, {
      transaction,
      excludeProductId: productId,
    });
  }

  if (Array.isArray(variants) && variants.length > 0) {
    await validateVariantSkus(variants, { transaction, productId });
    await validateVariantUnits(variants, { transaction });
  }

  return {
    sellerId: normalizedSellerId,
    data,
    sections,
    nutrition,
    media,
    variants,
  };
}

/* =========================================================
   EXPORTS
========================================================= */

module.exports = {
  /* Constants */
  PRODUCT_TYPES,
  PRODUCT_STATUSES,
  VEG_TYPES,
  MEDIA_TYPES,
  VARIANT_STATUSES,
  NUTRITION_ALLOWED_PRODUCT_TYPES,
  RESERVED_NUTRITION_KEYS,
  ALLOWED_CURRENCIES,
  DEFAULT_CURRENCY,
  LIMITS,
  DEFAULTS,
  FIELD_LIMITS,
  SECTION_LIMITS,
  SECTION_SHAPES,
  SUPPORTED_PRODUCT_FIELDS,
  DETAILS_ALLOWED_FIELDS,
  NUTRITION_ALLOWED_FIELDS,
  USAGE_STEP_ALLOWED_FIELDS,
  REQUIRED_FIELDS,
  DRAFT_REQUIRED_FIELDS,
  REQUIRED_FIELD_RULES,
  FORBIDDEN_BODY_FIELDS,
  SELLER_ID_MIN,
  MAX_BODY_KEYS,

  /* Error */
  createError,

  /* Helpers */
  isEmpty,
  isProvided,
  isPlainObject,
  hasOwn,
  isActualNumber,
  isActualInteger,

  /* Number */
  countDecimalPlaces,
  validateDecimal,

  /* Normalizers */
  normalizeSku,
  normalizeUnitValue,
  normalizeWeight,

  /* UUID / Enum */
  isUUID,
  validateUUID,
  validateOptionalUUID,
  validateEnumField,

  /* Seller / Currency */
  validateSellerId,
  validateCurrency,

  /* Product / Section */
  validateRequiredFields,
  validateSupportedFields,
  validateProtectedBodyFields,
  validateOptionalProductType,
  validateProductStatus,
  validateStringLength,
  validateBasicProductPayload,
  validateProductCrossFields,
  validateUpdateProductPayload,
  validateUpdateProductPayloadAsync,

  /* Nested unwrap */
  unwrapNestedProductObjects,
  validateNestedObjectAllowedFields,

  /* DB-backed */
  validateCategoryHierarchy,
  getOwnedProduct,
  validateUnitExists,
  validateVariantUnits,
  validateProductSku,

  /* Variants */
  validateVariants,
  validateVariantAttributes,
  validateVariantSkus,

  /* Media */
  validateMedia,
  isValidMediaUrl,
  canonicalizeMediaUrl,

  /* Nutrition */
  validateNutritionApplicability,
  validateNutrition,
  validateNutritionData,

  /* Sections */
  sanitizeSectionValue,
  validateSpecifications,
  validateDetails,
  validateUsageSteps,
  validateDetailsAllowedFields,
  validateShipping,
  validateOffer,
  validateCoupon,
  validateReward,
  validateReturnPolicy,
  validateWarranty,
  validateCompliance,
  validateProductSections,

  /* Main */
  validateCreateProductPayload,

  /* Logging */
  logValidationStart,
  logLimits,
  logValidationErrors,
  logValidatedData,

  /* Env flag */
  IS_PRODUCTION,
};