"use strict";

import { axiosRequest } from "../../lib/axiosRequest.js";

/* =========================================================
   SJR CROWNIA
   SELLER PRODUCT API — ALIGNED WITH BACKEND ROUTES
   FILE: src/api/seller/productApi.js
   ========================================================= */

const RAW_API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:5000";

const API_BASE_URL = String(RAW_API_BASE_URL).trim().replace(/\/+$/, "");
const SELLER_API_URL = `${API_BASE_URL}/api/seller`;

/* =========================================================
   ✅ NEW: REQUEST TIMEOUT
========================================================= */

const REQUEST_TIMEOUT_MS = 30_000;

/* =========================================================
   STORAGE KEYS
========================================================= */

const PRIMARY_TOKEN_STORAGE_KEY = "sjr_crownia_seller_token";

const TOKEN_STORAGE_KEYS = [
  PRIMARY_TOKEN_STORAGE_KEY,
  "sellerToken", "seller_token",
  "sellerAccessToken", "seller_access_token",
  "sellerJwt", "seller_jwt",
  "accessToken", "access_token",
  "jwt", "token",
  "sjr_crownia_seller_access_token",
  "sjr_crownia_access_token",
];

const AUTH_OBJECT_STORAGE_KEYS = [
  "sjr_crownia_seller", "sellerAuth", "seller_auth",
  "sellerUser", "seller_user",
  "currentSeller", "current_seller",
  "sjr_crownia_auth", "auth", "user",
];

/* Safe keys to extract from stored seller object — never expose secrets */
const SAFE_SELLER_OBJECT_KEYS = [
  "id", "sellerId", "seller_id", "name", "email", "phone",
  "role", "businessName", "business_name", "storeName", "store_name",
  "isVerified", "is_verified", "profileImage", "profile_image",
  "avatar", "logo", "status", "createdAt", "created_at",
];

/* =========================================================
   VALIDATION CONSTANTS
========================================================= */

const PRODUCT_TYPES = new Set([
  "FOOD_DAIRY", "GROCERY", "ELECTRONICS", "MOBILES", "FASHION",
  "FURNITURE", "BEAUTY", "SPORTS", "AUTOMOTIVE", "BOOKS",
  "TOYS", "JEWELLERY", "PET", "GARDEN", "DIGITAL", "GENERAL",
]);

const PRODUCT_STATUSES = new Set([
  "DRAFT", "PENDING", "ACTIVE", "INACTIVE", "REJECTED",
]);

const MEDIA_TYPES = new Set([
  "MAIN_IMAGE", "GALLERY_IMAGE", "VIDEO", "VIDEO_THUMBNAIL",
]);

const OFFER_TYPES = new Set(["FLAT", "PERCENTAGE"]);

const VEG_TYPES = new Set([
  "VEG", "NON_VEG", "EGG", "NOT_APPLICABLE",
]);

const VARIANT_STATUSES = new Set(["ACTIVE", "INACTIVE"]);

const LIMITS = Object.freeze({
  /* Product */
  NAME_MIN: 2, NAME_MAX: 180,
  SHORT_DESCRIPTION_MIN: 5, SHORT_DESCRIPTION_MAX: 500,
  DESCRIPTION_MIN: 20, DESCRIPTION_MAX: 10000,
  SKU_MIN: 2, SKU_MAX: 100,
  BRAND_MIN: 2, BRAND_MAX: 120,
  MANUFACTURER_MIN: 2, MANUFACTURER_MAX: 180,
  COUNTRY_MIN: 2, COUNTRY_MAX: 100,
  BADGE_MIN: 2, BADGE_MAX: 60,
  BATCH_NUMBER_MIN: 1, BATCH_NUMBER_MAX: 100,
  FSSAI_MIN: 5, FSSAI_MAX: 100,
  UNIT_MIN: 1, UNIT_MAX: 40,
  CURRENCY_MIN: 3, CURRENCY_MAX: 10,

  PRICE_MIN: 0.01, PRICE_MAX: 9999999999.99,
  OLD_PRICE_MIN: 0.01, OLD_PRICE_MAX: 9999999999.99,
  PERCENT_MIN: 0, PERCENT_MAX: 100,
  STOCK_MIN: 0, STOCK_MAX: 1000000000,
  LOW_STOCK_MIN: 0, LOW_STOCK_MAX: 1000000000,
  MIN_ORDER_QTY_MIN: 1, MIN_ORDER_QTY_MAX: 10,

  TAG_MIN: 1, TAG_MAX: 40,
  TAGS_MAX_ITEMS: 20,
  DATE_MAX: 100,

  /* Media */
  URL_MIN: 1, URL_MAX: 1000,
  MEDIA_TITLE_MIN: 2, MEDIA_TITLE_MAX: 180,
  SORT_ORDER_MIN: 0, SORT_ORDER_MAX: 1000,
  MAX_MEDIA_ITEMS: 20,
  MAX_MAIN_IMAGES: 1,
  MAX_GALLERY_IMAGES: 5,
  MAX_VIDEOS: 5,
  MAX_VIDEO_THUMBNAILS: 5,

  /* Variants */
  MAX_VARIANTS: 100,
  VARIANT_NAME_MIN: 2, VARIANT_NAME_MAX: 120,
  VARIANT_COLOR_MIN: 2, VARIANT_COLOR_MAX: 80,
  VARIANT_SIZE_MIN: 1, VARIANT_SIZE_MAX: 80,
  VARIANT_MATERIAL_MIN: 2, VARIANT_MATERIAL_MAX: 100,
  VARIANT_WEIGHT_MIN: 0, VARIANT_WEIGHT_MAX: 1000000,
  VARIANT_IMAGE_MIN: 1, VARIANT_IMAGE_MAX: 1000,
  MAX_ATTRIBUTES: 50,
  ATTRIBUTE_KEY_MIN: 1, ATTRIBUTE_KEY_MAX: 100,
  ATTRIBUTE_STRING_MAX: 500,

  /* Specifications */
  MAX_SPECIFICATIONS: 100,
  SPEC_GROUP_MIN: 2, SPEC_GROUP_MAX: 100,
  SPEC_KEY_MIN: 2, SPEC_KEY_MAX: 120,
  SPEC_VALUE_MIN: 1, SPEC_VALUE_MAX: 5000,

  /* Details */
  DETAIL_MIN: 2, DETAIL_MAX: 10000,
  MATERIALS_MIN: 2, MATERIALS_MAX: 2000,
  IMPORTANT_INFO_MIN: 2, IMPORTANT_INFO_MAX: 10000,
  HIGHLIGHTS_MAX_COUNT: 20, HIGHLIGHT_MIN: 2, HIGHLIGHT_MAX: 200,
  FEATURES_MAX_COUNT: 30, FEATURE_MIN: 2, FEATURE_MAX: 200,

  /* Usage steps */
  MAX_USAGE_STEPS: 100,
  STEP_NUMBER_MIN: 1, STEP_NUMBER_MAX: 100,
  STEP_TITLE_MIN: 2, STEP_TITLE_MAX: 150,
  STEP_DESCRIPTION_MIN: 5, STEP_DESCRIPTION_MAX: 5000,

  /* Nutrition */
  INGREDIENTS_MIN: 2, INGREDIENTS_MAX: 10000,
  ALLERGENS_MIN: 2, ALLERGENS_MAX: 5000,
  SERVING_SIZE_MIN: 1, SERVING_SIZE_MAX: 100,
  NET_QUANTITY_MIN: 1, NET_QUANTITY_MAX: 100,
  NUTRITION_BATCH_MIN: 2, NUTRITION_BATCH_MAX: 100,
  NUTRITION_FSSAI_MIN: 2, NUTRITION_FSSAI_MAX: 100,
  STORAGE_INSTRUCTIONS_MIN: 2, STORAGE_INSTRUCTIONS_MAX: 5000,
  NUTRITION_DATA_MAX_FIELDS: 50,

  /* Shipping */
  SHIPPING_CHARGE_MIN: 0, SHIPPING_CHARGE_MAX: 9999999999.99,
  DELIVERY_INFORMATION_MIN: 2, DELIVERY_INFORMATION_MAX: 5000,
  SHIPPING_METHOD_MIN: 2, SHIPPING_METHOD_MAX: 100,
  SHIPPING_FROM_MIN: 2, SHIPPING_FROM_MAX: 180,
  EARLIEST_DELIVERY_MIN: 10, EARLIEST_DELIVERY_MAX: 10,
  MAXIMUM_DELIVERY_MIN: 10, MAXIMUM_DELIVERY_MAX: 10,
  WEIGHT_MIN: 0.001, WEIGHT_MAX: 100000,

  /* Offer */
  OFFER_TITLE_MIN: 2, OFFER_TITLE_MAX: 180,
  OFFER_VALUE_MIN: 0.01, OFFER_VALUE_MAX: 9999999999.99,
  OFFER_PERCENTAGE_MIN: 0.01, OFFER_PERCENTAGE_MAX: 100,
  OFFER_DATE_MIN: 1, OFFER_DATE_MAX: 100,
  MIN_QUANTITY_MIN: 1, MIN_QUANTITY_MAX: 1000000,
  MAX_DISCOUNT_MIN: 0.01, MAX_DISCOUNT_MAX: 9999999999.99,
  USAGE_LIMIT_MIN: 1, USAGE_LIMIT_MAX: 1000000000,

  /* Coupon */
  COUPON_CODE_MIN: 3, COUPON_CODE_MAX: 80,
  COUPON_MIN_ORDER_MIN: 0, COUPON_MIN_ORDER_MAX: 9999999999.99,
  COUPON_DISCOUNT_MIN: 0.01, COUPON_DISCOUNT_MAX: 9999999999.99,
  COUPON_MAX_DISCOUNT_MIN: 0.01, COUPON_MAX_DISCOUNT_MAX: 9999999999.99,
  COUPON_USAGE_LIMIT_MIN: 1, COUPON_USAGE_LIMIT_MAX: 1000000000,
  COUPON_PER_USER_LIMIT_MIN: 1, COUPON_PER_USER_LIMIT_MAX: 1000,
  COUPON_DISCOUNT_TYPES: new Set(["FLAT", "PERCENTAGE"]),

  /* Reward */
  REWARD_MIN_COINS: 0, REWARD_MAX_COINS: 1000000000,
  REWARD_ELIGIBILITY_RULES_MIN: 2, REWARD_ELIGIBILITY_RULES_MAX: 5000,

  /* Return policy */
  RETURN_TEXT_MIN: 2, RETURN_TEXT_MAX: 5000,
  REFUND_METHOD_MIN: 2, REFUND_METHOD_MAX: 100,
  RETURN_WINDOW_MIN: 1, RETURN_WINDOW_MAX: 365,
  NON_RETURNABLE_MIN: 2, NON_RETURNABLE_MAX: 5000,
  REFUND_PROCESSING_MIN: 2, REFUND_PROCESSING_MAX: 100,

  /* Warranty */
  WARRANTY_DURATION_MIN: 2, WARRANTY_DURATION_MAX: 80,
  WARRANTY_TYPE_MIN: 2, WARRANTY_TYPE_MAX: 80,
  WARRANTY_PROVIDER_MIN: 2, WARRANTY_PROVIDER_MAX: 180,
  WARRANTY_DESCRIPTION_MIN: 5, WARRANTY_DESCRIPTION_MAX: 5000,
  WARRANTY_CONDITIONS_MIN: 2, WARRANTY_CONDITIONS_MAX: 5000,
  WARRANTY_EXCLUSIONS_MIN: 2, WARRANTY_EXCLUSIONS_MAX: 5000,
  WARRANTY_SERVICE_CENTER_MIN: 2, WARRANTY_SERVICE_CENTER_MAX: 500,

  /* Compliance */
  CERT_NAME_MIN: 2, CERT_NAME_MAX: 120,
  CERT_NUMBER_MIN: 2, CERT_NUMBER_MAX: 120,
  CERT_BIS_MIN: 2, CERT_BIS_MAX: 120,
  CERT_ISI_MIN: 2, CERT_ISI_MAX: 120,
  CERT_CE_MIN: 2, CERT_CE_MAX: 120,
  CERT_ROHS_MIN: 2, CERT_ROHS_MAX: 120,
  CERT_FSSAI_MIN: 2, CERT_FSSAI_MAX: 120,
  CERT_COUNTRY_MIN: 2, CERT_COUNTRY_MAX: 100,
  CERT_IMPORTER_MIN: 2, CERT_IMPORTER_MAX: 180,
  CERT_LICENSE_MIN: 2, CERT_LICENSE_MAX: 120,
  CERT_REGULATORY_MIN: 2, CERT_REGULATORY_MAX: 5000,
  CERT_SAFETY_MIN: 2, CERT_SAFETY_MAX: 5000,
  MAX_CERTIFICATIONS: 20,

  /* Product units */
  UNIT_NAME_MIN_LENGTH: 1, UNIT_NAME_MAX_LENGTH: 40,
  UNIT_LABEL_MIN: 1, UNIT_LABEL_MAX: 100,

  /* Generic detail field */
  DETAIL_FIELD_MIN: 2, DETAIL_FIELD_MAX: 10000,
});

const PATTERNS = Object.freeze({
  UUID_V4:
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
  SKU: /^[A-Z0-9_-]+$/,
  FSSAI: /^[A-Z0-9./_-]+$/i,
  COUPON_CODE: /^[A-Z0-9_-]+$/,
  UNIT_NAME: /^[A-Z0-9][A-Z0-9 ._/-]*$/,
  CURRENCY: /^[A-Z0-9]+$/,
  DATE_YYYY_MM_DD: /^\d{4}-\d{2}-\d{2}$/,
  CONTROL_CHARS: /[\u0000-\u001F\u007F]/,
  DANGEROUS_URL: /^(javascript|data|vbscript|file):/i,
});

/* =========================================================
   DETAIL FIELDS — aligned with productDetailRoutes.js
========================================================= */

const DETAIL_TEXT_FIELDS = Object.freeze([
  "ingredients",
  "benefits",
  "usage",
  "careInstructions",
  "safetyWarning",
  "whatsInTheBox",
  "materials",
  "importantInformation",
]);

const DETAIL_ARRAY_FIELDS = Object.freeze([
  "highlights",
  "features",
]);

const DETAIL_FIELDS = Object.freeze([
  ...DETAIL_TEXT_FIELDS,
  ...DETAIL_ARRAY_FIELDS,
]);

/* =========================================================
   ERROR
========================================================= */

class ProductValidationError extends Error {
  constructor(message, field = "body", code = "PRODUCT_VALIDATION_ERROR") {
    super(message);
    this.name = "ProductValidationError";
    this.field = field;
    this.code = code;
    this.status = 422;
    this.statusCode = 422;
  }
}

const fail = (message, field, code) => {
  throw new ProductValidationError(message, field, code);
};

/* =========================================================
   LOW-LEVEL VALIDATORS
========================================================= */

const isPlainObject = (v) =>
  v !== null && typeof v === "object" && !Array.isArray(v);

const isMissing = (v) =>
  v === undefined ||
  v === null ||
  (typeof v === "string" && v.trim() === "");

const isStrictNumber = (v) =>
  typeof v === "number" && Number.isFinite(v);

const isStrictInteger = (v) =>
  typeof v === "number" && Number.isInteger(v) && Number.isFinite(v);

const vString = (
  value, field,
  { min, max, required = false, pattern, patternMessage, uppercased = false } = {}
) => {
  if (isMissing(value)) {
    if (required) fail(`${field} is required.`, field, "REQUIRED_FIELD");
    return undefined;
  }
  if (typeof value !== "string") fail(`${field} must be a string.`, field, "INVALID_TYPE");
  let normalized = value.trim();
  if (normalized.length === 0) {
    if (required) fail(`${field} cannot be empty.`, field, "EMPTY_FIELD");
    return undefined;
  }
  if (PATTERNS.CONTROL_CHARS.test(normalized)) {
    fail(`${field} contains invalid control characters.`, field, "CONTROL_CHARACTER");
  }
  if (min !== undefined && normalized.length < min) {
    fail(`${field} must contain at least ${min} characters.`, field, "MIN_LENGTH");
  }
  if (max !== undefined && normalized.length > max) {
    fail(`${field} must not exceed ${max} characters.`, field, "MAX_LENGTH");
  }
  if (pattern && !pattern.test(normalized)) {
    fail(patternMessage || `${field} contains invalid characters.`, field, "INVALID_FORMAT");
  }
  if (uppercased) normalized = normalized.toUpperCase();
  return normalized;
};

const vNumber = (
  value, field,
  { min, max, required = false, integer = false } = {}
) => {
  if (isMissing(value)) {
    if (required) fail(`${field} is required.`, field, "REQUIRED_FIELD");
    return undefined;
  }
  if (typeof value === "string") {
    fail(`${field} must be a number, not a numeric string.`, field, "INVALID_NUMBER_TYPE");
  }
  if (!isStrictNumber(value)) fail(`${field} must be a valid number.`, field, "INVALID_NUMBER");
  if (integer && !Number.isInteger(value)) fail(`${field} must be an integer.`, field, "INVALID_INTEGER");
  if (min !== undefined && value < min) fail(`${field} must be at least ${min}.`, field, "MIN_VALUE");
  if (max !== undefined && value > max) fail(`${field} must not exceed ${max}.`, field, "MAX_VALUE");
  return value;
};

const vBoolean = (value, field, { required = false } = {}) => {
  if (value === undefined || value === null) {
    if (required) fail(`${field} is required.`, field, "REQUIRED_FIELD");
    return undefined;
  }
  if (typeof value !== "boolean") fail(`${field} must be a boolean.`, field, "INVALID_BOOLEAN");
  return value;
};

const vUUID = (value, field, { required = false } = {}) => {
  if (isMissing(value)) {
    if (required) fail(`${field} is required.`, field, "REQUIRED_FIELD");
    return undefined;
  }
  if (typeof value !== "string" || !PATTERNS.UUID_V4.test(value.trim())) {
    fail(`${field} must be a valid UUID v4.`, field, "INVALID_UUID");
  }
  return value.trim();
};

const vEnum = (
  value, field, allowedSet,
  { required = false, uppercased = true } = {}
) => {
  if (isMissing(value)) {
    if (required) fail(`${field} is required.`, field, "REQUIRED_FIELD");
    return undefined;
  }
  if (typeof value !== "string") fail(`${field} must be a string.`, field, "INVALID_ENUM_TYPE");
  const normalized = uppercased ? value.trim().toUpperCase() : value.trim();
  if (!allowedSet.has(normalized)) {
    fail(`${field} must be one of: ${Array.from(allowedSet).join(", ")}.`, field, "INVALID_ENUM");
  }
  return normalized;
};

const vDate = (value, field, { required = false } = {}) => {
  if (isMissing(value)) {
    if (required) fail(`${field} is required.`, field, "REQUIRED_FIELD");
    return undefined;
  }
  if (typeof value !== "string") fail(`${field} must be a date string.`, field, "INVALID_DATE_TYPE");
  const trimmed = value.trim();
  if (trimmed.length > LIMITS.DATE_MAX) {
    fail(`${field} must not exceed ${LIMITS.DATE_MAX} characters.`, field, "DATE_MAX_LENGTH");
  }
  if (!PATTERNS.DATE_YYYY_MM_DD.test(trimmed)) {
    fail(`${field} must use YYYY-MM-DD format.`, field, "INVALID_DATE_FORMAT");
  }
  const [year, month, day] = trimmed.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    fail(`${field} is not a valid calendar date.`, field, "INVALID_DATE");
  }
  return trimmed;
};

/* ✅ FIX: reject dangerous URL schemes (javascript:, data:, vbscript:, file:) */
const vUrl = (value, field, { required = false, min = 1, max = 1000 } = {}) => {
  if (isMissing(value)) {
    if (required) fail(`${field} is required.`, field, "REQUIRED_FIELD");
    return undefined;
  }
  if (typeof value !== "string") fail(`${field} must be a string.`, field, "INVALID_URL_TYPE");
  const trimmed = value.trim();
  if (trimmed.length < min) fail(`${field} must contain at least ${min} character.`, field, "URL_MIN");
  if (trimmed.length > max) fail(`${field} must not exceed ${max} characters.`, field, "URL_MAX");
  if (PATTERNS.DANGEROUS_URL.test(trimmed)) {
    fail(`${field} uses a forbidden URL scheme.`, field, "URL_FORBIDDEN_SCHEME");
  }
  return trimmed;
};

const vArray = (value, field, { required = false, maxItems, minItems = 0 } = {}) => {
  if (value === undefined || value === null) {
    if (required) fail(`${field} is required.`, field, "REQUIRED_FIELD");
    return undefined;
  }
  if (!Array.isArray(value)) fail(`${field} must be an array.`, field, "INVALID_ARRAY");
  if (minItems > 0 && value.length < minItems) {
    fail(`${field} must contain at least ${minItems} item(s).`, field, "ARRAY_MIN_ITEMS");
  }
  if (maxItems !== undefined && value.length > maxItems) {
    fail(`${field} must not contain more than ${maxItems} items.`, field, "ARRAY_MAX_ITEMS");
  }
  return value;
};

/* =========================================================
   WEIGHT VALIDATION — preserve the API's string field type
   Accepts numbers and plain / unit-bearing weight strings.
========================================================= */

const normalizeWeightValue = (value, field) => {
  if (isMissing(value)) return undefined;

  if (typeof value === "number") {
    if (!Number.isFinite(value) || value < 0) {
      fail(`${field} must be a valid non-negative number.`, field, "INVALID_WEIGHT");
    }
    return String(value);
  }

  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed === "") return undefined;

    if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
      const num = Number(trimmed);
      if (!Number.isFinite(num) || num < 0) {
        fail(`${field} must be a valid non-negative number.`, field, "INVALID_WEIGHT");
      }
      return trimmed;
    }

    const match = trimmed.match(/^(\d+(?:\.\d+)?)\s*([a-zA-Z]+)$/);
    if (!match) {
      fail(`${field} must be a valid weight (e.g. 500, "500 g", "1.5 kg").`, field, "INVALID_WEIGHT");
    }
    const num = Number(match[1]);
    if (!Number.isFinite(num) || num < 0) {
      fail(`${field} must be a valid non-negative number.`, field, "INVALID_WEIGHT");
    }
    return trimmed;
  }

  /* ✅ FIX: reject booleans/objects/functions explicitly */
  fail(`${field} must be a number or weight string.`, field, "INVALID_WEIGHT");
  return undefined;
};

/* =========================================================
   PRODUCT VALIDATOR
========================================================= */

const validateProductPayload = (input, { submit = false, isUpdate = false } = {}) => {
  if (!isPlainObject(input)) {
    fail("Product payload must be a plain object.", "body", "INVALID_BODY");
  }

  const body = { ...input };

  /* PROTECTED FIELDS */
  delete body.sellerId;
  delete body.seller;
  delete body.sellerInfo;
  delete body.createdBy;
  delete body.updatedBy;
  delete body.status;
  delete body.isDraft;
  delete body.productId;

  /* ✅ FIX: also strip obvious server-controlled flags */
  delete body.rejectionReason;
  delete body.approvedBy;
  delete body.approvedAt;

  /* PRODUCT TYPE */
  if (!isUpdate || "productType" in body) {
    body.productType = vEnum(body.productType, "productType", PRODUCT_TYPES, {
      required: !isUpdate || submit,
    });
  }

  /* NAME */
  if (!isUpdate || "name" in body) {
    body.name = vString(body.name, "name", {
      min: LIMITS.NAME_MIN,
      max: LIMITS.NAME_MAX,
      required: !isUpdate || submit,
    });
  }

  /* CATEGORY */
  if (!isUpdate || "categoryId" in body) {
    body.categoryId = vUUID(body.categoryId, "categoryId", {
      required: !isUpdate || submit,
    });
  }

  if ("subcategoryId" in body) {
    body.subcategoryId = vUUID(body.subcategoryId, "subcategoryId");
  }

  if ("subSubcategoryId" in body) {
    body.subSubcategoryId = vUUID(body.subSubcategoryId, "subSubcategoryId");
  }

  /* DESCRIPTION */
  if ("description" in body) {
    body.description = vString(body.description, "description", {
      min: LIMITS.DESCRIPTION_MIN,
      max: LIMITS.DESCRIPTION_MAX,
      required: submit,
    });
  } else if (submit) {
    fail("description is required when submitting.", "description", "REQUIRED_ON_SUBMIT");
  }

  if ("shortDescription" in body) {
    body.shortDescription = vString(body.shortDescription, "shortDescription", {
      min: LIMITS.SHORT_DESCRIPTION_MIN,
      max: LIMITS.SHORT_DESCRIPTION_MAX,
    });
  }

  /* SKU */
  if ("sku" in body) {
    body.sku = vString(body.sku, "sku", {
      min: LIMITS.SKU_MIN,
      max: LIMITS.SKU_MAX,
      pattern: PATTERNS.SKU,
      patternMessage: "sku may contain only uppercase letters, numbers, hyphens and underscores.",
      uppercased: true,
    });
  }

  /* Simple strings */
  const simpleStrings = [
    ["brand", LIMITS.BRAND_MIN, LIMITS.BRAND_MAX],
    ["manufacturer", LIMITS.MANUFACTURER_MIN, LIMITS.MANUFACTURER_MAX],
    ["countryOfOrigin", LIMITS.COUNTRY_MIN, LIMITS.COUNTRY_MAX],
    ["badge", LIMITS.BADGE_MIN, LIMITS.BADGE_MAX],
    ["batchNumber", LIMITS.BATCH_NUMBER_MIN, LIMITS.BATCH_NUMBER_MAX],
  ];
  for (const [field, min, max] of simpleStrings) {
    if (field in body) body[field] = vString(body[field], field, { min, max });
  }

  if ("fssaiLicenseNumber" in body) {
    body.fssaiLicenseNumber = vString(body.fssaiLicenseNumber, "fssaiLicenseNumber", {
      min: LIMITS.FSSAI_MIN,
      max: LIMITS.FSSAI_MAX,
      pattern: PATTERNS.FSSAI,
      patternMessage: "fssaiLicenseNumber contains invalid characters.",
    });
  }

  /* PRICING */
  const pricing = isPlainObject(body.pricing) ? { ...body.pricing } : {};

  const flatPricingFields = [
    "price", "oldPrice", "discountPercent",
    "taxPercent", "gstPercent", "currency",
  ];
  for (const flatKey of flatPricingFields) {
    if (flatKey in body && !(flatKey in pricing)) {
      pricing[flatKey] = body[flatKey];
      delete body[flatKey];
    }
  }

  if (!isUpdate || "price" in pricing) {
    pricing.price = vNumber(pricing.price, "pricing.price", {
      min: LIMITS.PRICE_MIN,
      max: LIMITS.PRICE_MAX,
      required: !isUpdate || submit,
    });
  }
  if ("oldPrice" in pricing) {
    pricing.oldPrice = vNumber(pricing.oldPrice, "pricing.oldPrice", {
      min: LIMITS.OLD_PRICE_MIN, max: LIMITS.OLD_PRICE_MAX,
    });
  }
  if ("discountPercent" in pricing) {
    pricing.discountPercent = vNumber(pricing.discountPercent, "pricing.discountPercent", {
      min: LIMITS.PERCENT_MIN, max: LIMITS.PERCENT_MAX,
    });
  }
  if ("taxPercent" in pricing) {
    pricing.taxPercent = vNumber(pricing.taxPercent, "pricing.taxPercent", {
      min: LIMITS.PERCENT_MIN, max: LIMITS.PERCENT_MAX,
    });
  }
  if ("gstPercent" in pricing) {
    pricing.gstPercent = vNumber(pricing.gstPercent, "pricing.gstPercent", {
      min: LIMITS.PERCENT_MIN, max: LIMITS.PERCENT_MAX,
    });
    if (pricing.taxPercent === undefined) pricing.taxPercent = pricing.gstPercent;
    delete pricing.gstPercent;
  }
  if ("currency" in pricing) {
    pricing.currency = vString(pricing.currency, "pricing.currency", {
      min: LIMITS.CURRENCY_MIN, max: LIMITS.CURRENCY_MAX,
      pattern: PATTERNS.CURRENCY,
      patternMessage: "currency may contain only letters and numbers.",
      uppercased: true,
    });
  }

  if (
    isStrictNumber(pricing.price) &&
    isStrictNumber(pricing.oldPrice) &&
    pricing.oldPrice < pricing.price
  ) {
    fail("pricing.oldPrice cannot be lower than pricing.price.", "pricing.oldPrice", "INVALID_PRICE_RELATION");
  }
  if (
    isStrictNumber(pricing.discountPercent) &&
    pricing.discountPercent > 0 &&
    !isStrictNumber(pricing.oldPrice)
  ) {
    fail("pricing.oldPrice is required when discountPercent > 0.", "pricing.discountPercent", "OLD_PRICE_REQUIRED");
  }

  if (Object.keys(pricing).length > 0) body.pricing = pricing; else delete body.pricing;

  /* INVENTORY */
  const inventory = isPlainObject(body.inventory) ? { ...body.inventory } : {};

  if ("stockQuantity" in body && !("stock" in inventory)) {
    inventory.stock = body.stockQuantity;
    delete body.stockQuantity;
  }
  if ("lowStockAlert" in body && !("lowStockAlert" in inventory)) {
    inventory.lowStockAlert = body.lowStockAlert;
    delete body.lowStockAlert;
  }
  if ("minimumOrderQty" in body && !("minimumOrderQty" in inventory)) {
    inventory.minimumOrderQty = body.minimumOrderQty;
    delete body.minimumOrderQty;
  }
  if ("unit" in body && !("unit" in inventory)) {
    inventory.unit = body.unit;
    delete body.unit;
  }

  if (
    !Object.prototype.hasOwnProperty.call(inventory, "minimumOrderQty") &&
    Object.prototype.hasOwnProperty.call(inventory, "minOrderQty")
  ) {
    inventory.minimumOrderQty = inventory.minOrderQty;
    delete inventory.minOrderQty;
  }

  if (!isUpdate || "stock" in inventory) {
    inventory.stock = vNumber(inventory.stock, "inventory.stock", {
      min: LIMITS.STOCK_MIN, max: LIMITS.STOCK_MAX,
      required: !isUpdate || submit,
      integer: true,
    });
  }
  if ("lowStockAlert" in inventory) {
    inventory.lowStockAlert = vNumber(inventory.lowStockAlert, "inventory.lowStockAlert", {
      min: LIMITS.LOW_STOCK_MIN, max: LIMITS.LOW_STOCK_MAX, integer: true,
    });
  }
  if (!isUpdate || "unit" in inventory) {
    inventory.unit = vString(inventory.unit, "inventory.unit", {
      min: LIMITS.UNIT_MIN, max: LIMITS.UNIT_MAX,
      pattern: PATTERNS.UNIT_NAME,
      patternMessage: "inventory.unit contains invalid characters.",
      required: submit,
      uppercased: true,
    });
  }
  if ("minimumOrderQty" in inventory) {
    inventory.minimumOrderQty = vNumber(inventory.minimumOrderQty, "inventory.minimumOrderQty", {
      min: LIMITS.MIN_ORDER_QTY_MIN, max: LIMITS.MIN_ORDER_QTY_MAX, integer: true,
    });
  }

  if (
    isStrictInteger(inventory.lowStockAlert) &&
    isStrictInteger(inventory.stock) &&
    inventory.lowStockAlert > inventory.stock
  ) {
    fail("inventory.lowStockAlert cannot be greater than inventory.stock.", "inventory.lowStockAlert", "INVALID_LOW_STOCK_ALERT");
  }

  if (Object.keys(inventory).length > 0) body.inventory = inventory; else delete body.inventory;

  /* TAGS */
  if ("tags" in body) {
    const tags = vArray(body.tags, "tags", { maxItems: LIMITS.TAGS_MAX_ITEMS });
    const seen = new Set();
    const normalizedTags = [];
    for (let i = 0; i < tags.length; i += 1) {
      const t = vString(tags[i], `tags[${i}]`, {
        min: LIMITS.TAG_MIN, max: LIMITS.TAG_MAX, required: true,
      });
      const key = t.toLowerCase();
      if (seen.has(key)) fail(`Duplicate tag "${t}" is not allowed.`, `tags[${i}]`, "DUPLICATE_TAG");
      seen.add(key);
      normalizedTags.push(t);
    }
    body.tags = normalizedTags;
  }

  /* DATES — nested */
  const dates = isPlainObject(body.dates) ? { ...body.dates } : {};
  ["manufacturingDate", "expiryDate"].forEach((field) => {
    if (field in body && !(field in dates)) {
      dates[field] = body[field];
      delete body[field];
    }
  });

  if ("manufacturingDate" in dates) {
    dates.manufacturingDate = vDate(dates.manufacturingDate, "dates.manufacturingDate");
  }
  if ("expiryDate" in dates) {
    dates.expiryDate = vDate(dates.expiryDate, "dates.expiryDate");
  }

  if (
    dates.manufacturingDate && dates.expiryDate &&
    dates.expiryDate < dates.manufacturingDate
  ) {
    fail("dates.expiryDate cannot be before dates.manufacturingDate.", "dates.expiryDate", "INVALID_DATE_RANGE");
  }

  if (Object.keys(dates).length > 0) body.dates = dates; else delete body.dates;

  /* returnUntil — flat top-level date */
  if ("returnUntil" in body) {
    body.returnUntil = vDate(body.returnUntil, "returnUntil");
  }

  /* Submit-required */
  if (submit) {
    if (isMissing(body.name)) fail("name is required when submitting.", "name", "REQUIRED_ON_SUBMIT");
    if (isMissing(body.productType)) fail("productType is required when submitting.", "productType", "REQUIRED_ON_SUBMIT");
    if (isMissing(body.categoryId)) fail("categoryId is required when submitting.", "categoryId", "REQUIRED_ON_SUBMIT");
    if (isMissing(body.description)) fail("description is required when submitting.", "description", "REQUIRED_ON_SUBMIT");
    if (!isPlainObject(body.pricing) || isMissing(body.pricing.price)) {
      fail("pricing.price is required when submitting.", "pricing.price", "REQUIRED_ON_SUBMIT");
    }
    if (!isPlainObject(body.inventory) || isMissing(body.inventory.stock)) {
      fail("inventory.stock is required when submitting.", "inventory.stock", "REQUIRED_ON_SUBMIT");
    }
    if (!isPlainObject(body.inventory) || isMissing(body.inventory.unit)) {
      fail("inventory.unit is required when submitting.", "inventory.unit", "REQUIRED_ON_SUBMIT");
    }
  }

  return body;
};

/* =========================================================
   MEDIA VALIDATOR
========================================================= */

const validateSingleMedia = (item, index = 0) => {
  if (!isPlainObject(item)) fail(`media[${index}] must be a plain object.`, `media[${index}]`);
  const out = { ...item };
  const prefix = `media[${index}]`;

  out.type = vEnum(out.type, `${prefix}.type`, MEDIA_TYPES, { required: true });
  out.url = vUrl(out.url, `${prefix}.url`, { required: true, min: LIMITS.URL_MIN, max: LIMITS.URL_MAX });

  if ("title" in out) {
    out.title = vString(out.title, `${prefix}.title`, {
      min: LIMITS.MEDIA_TITLE_MIN, max: LIMITS.MEDIA_TITLE_MAX,
    });
  }
  if ("thumbnailUrl" in out) {
    out.thumbnailUrl = vUrl(out.thumbnailUrl, `${prefix}.thumbnailUrl`, { min: 1, max: 1000 });
  }
  if ("sortOrder" in out) {
    out.sortOrder = vNumber(out.sortOrder, `${prefix}.sortOrder`, {
      min: LIMITS.SORT_ORDER_MIN, max: LIMITS.SORT_ORDER_MAX, integer: true,
    });
  }
  return out;
};

const validateMediaArray = (media) => {
  vArray(media, "media", { required: true, minItems: 1, maxItems: LIMITS.MAX_MEDIA_ITEMS });
  const normalized = media.map((m, i) => validateSingleMedia(m, i));
  const counts = { MAIN_IMAGE: 0, GALLERY_IMAGE: 0, VIDEO: 0, VIDEO_THUMBNAIL: 0 };
  normalized.forEach((m) => { counts[m.type] += 1; });

  if (counts.MAIN_IMAGE > LIMITS.MAX_MAIN_IMAGES) {
    fail(`Only ${LIMITS.MAX_MAIN_IMAGES} MAIN_IMAGE allowed.`, "media", "MAIN_IMAGE_LIMIT");
  }
  if (counts.GALLERY_IMAGE > LIMITS.MAX_GALLERY_IMAGES) {
    fail(`GALLERY_IMAGE max is ${LIMITS.MAX_GALLERY_IMAGES}.`, "media", "GALLERY_IMAGE_LIMIT");
  }
  if (counts.VIDEO > LIMITS.MAX_VIDEOS) {
    fail(`VIDEO max is ${LIMITS.MAX_VIDEOS}.`, "media", "VIDEO_LIMIT");
  }
  if (counts.VIDEO_THUMBNAIL > LIMITS.MAX_VIDEO_THUMBNAILS) {
    fail(`VIDEO_THUMBNAIL max is ${LIMITS.MAX_VIDEO_THUMBNAILS}.`, "media", "VIDEO_THUMBNAIL_LIMIT");
  }
  if (counts.VIDEO_THUMBNAIL > 0 && counts.VIDEO === 0) {
    fail("VIDEO_THUMBNAIL cannot exist without at least one VIDEO.", "media", "VIDEO_THUMBNAIL_WITHOUT_VIDEO");
  }
  return normalized;
};

/* =========================================================
   VARIANT VALIDATOR
   ✅ FIX: strip `imageIndex` — used only by multipart uploads
========================================================= */

const validateVariantPayload = (variant, index = 0) => {
  if (!isPlainObject(variant)) fail(`variants[${index}] must be a plain object.`, `variants[${index}]`);
  const out = { ...variant };
  const prefix = `variants[${index}]`;

  /* Strip local/server metadata and multipart-only fields before sending. */
  delete out.id;
  delete out.variantId;
  delete out.productId;
  delete out.sellerId;
  delete out.createdBy;
  delete out.updatedBy;
  delete out.createdAt;
  delete out.updatedAt;
  delete out.imageIndex;
  delete out.__uploadedImage;

  out.name = vString(out.name, `${prefix}.name`, {
    min: LIMITS.VARIANT_NAME_MIN, max: LIMITS.VARIANT_NAME_MAX, required: true,
  });

  if ("sku" in out && !isMissing(out.sku)) {
    out.sku = vString(out.sku, `${prefix}.sku`, {
      min: LIMITS.SKU_MIN, max: LIMITS.SKU_MAX,
      pattern: PATTERNS.SKU,
      patternMessage: "sku may contain only uppercase letters, numbers, hyphens and underscores.",
      uppercased: true,
    });
  } else {
    delete out.sku;
  }

  out.price = vNumber(out.price, `${prefix}.price`, {
    min: LIMITS.PRICE_MIN, max: LIMITS.PRICE_MAX, required: true,
  });
  out.stock = vNumber(out.stock, `${prefix}.stock`, {
    min: LIMITS.STOCK_MIN, max: LIMITS.STOCK_MAX, required: true, integer: true,
  });

  if ("oldPrice" in out) {
    out.oldPrice = vNumber(out.oldPrice, `${prefix}.oldPrice`, {
      min: LIMITS.OLD_PRICE_MIN, max: LIMITS.OLD_PRICE_MAX,
    });
    if (isStrictNumber(out.oldPrice) && isStrictNumber(out.price) && out.oldPrice < out.price) {
      fail(`${prefix}.oldPrice cannot be lower than ${prefix}.price.`, `${prefix}.oldPrice`, "INVALID_PRICE_RELATION");
    }
  }
  if ("unit" in out) {
    out.unit = vString(out.unit, `${prefix}.unit`, {
      min: LIMITS.UNIT_MIN, max: LIMITS.UNIT_MAX, uppercased: true,
    });
  }
  if ("color" in out) {
    out.color = vString(out.color, `${prefix}.color`, {
      min: LIMITS.VARIANT_COLOR_MIN, max: LIMITS.VARIANT_COLOR_MAX,
    });
  }
  if ("size" in out) {
    out.size = vString(out.size, `${prefix}.size`, {
      min: LIMITS.VARIANT_SIZE_MIN, max: LIMITS.VARIANT_SIZE_MAX,
    });
  }
  if ("material" in out) {
    out.material = vString(out.material, `${prefix}.material`, {
      min: LIMITS.VARIANT_MATERIAL_MIN, max: LIMITS.VARIANT_MATERIAL_MAX,
    });
  }
  if ("weight" in out) {
    out.weight = normalizeWeightValue(out.weight, `${prefix}.weight`);
  }
  if ("image" in out) {
    out.image = vUrl(out.image, `${prefix}.image`, {
      min: LIMITS.VARIANT_IMAGE_MIN, max: LIMITS.VARIANT_IMAGE_MAX,
    });
  }
  if ("status" in out) {
    out.status = vEnum(out.status, `${prefix}.status`, VARIANT_STATUSES);
  }

  if ("attributes" in out && out.attributes !== null) {
    if (!isPlainObject(out.attributes)) {
      fail(`${prefix}.attributes must be a plain object.`, `${prefix}.attributes`);
    }
    const entries = Object.entries(out.attributes);
    if (entries.length > LIMITS.MAX_ATTRIBUTES) {
      fail(`${prefix}.attributes must not exceed ${LIMITS.MAX_ATTRIBUTES} keys.`, `${prefix}.attributes`);
    }
    const normalized = {};
    for (const [k, v] of entries) {
      if (k.length < LIMITS.ATTRIBUTE_KEY_MIN || k.length > LIMITS.ATTRIBUTE_KEY_MAX) {
        fail(`${prefix}.attributes key must be ${LIMITS.ATTRIBUTE_KEY_MIN}–${LIMITS.ATTRIBUTE_KEY_MAX} characters.`, `${prefix}.attributes`);
      }

      if (
        typeof v !== "string" &&
        typeof v !== "number" &&
        typeof v !== "boolean"
      ) {
        fail(
          `${prefix}.attributes.${k} must be string, number or boolean.`,
          `${prefix}.attributes.${k}`
        );
      }

      if (typeof v === "string") {
        const trimmed = v.trim();
        if (trimmed.length > LIMITS.ATTRIBUTE_STRING_MAX) {
          fail(
            `${prefix}.attributes.${k} must not exceed ${LIMITS.ATTRIBUTE_STRING_MAX} characters.`,
            `${prefix}.attributes.${k}`
          );
        }
        normalized[k] = trimmed;
      } else if (typeof v === "number") {
        if (!Number.isFinite(v)) {
          fail(`${prefix}.attributes.${k} must be a finite number.`, `${prefix}.attributes.${k}`);
        }
        normalized[k] = v;
      } else {
        normalized[k] = v;
      }
    }
    out.attributes = normalized;
  }

  return out;
};

const validateVariantArray = (variants) => {
  vArray(variants, "variants", { required: true, maxItems: LIMITS.MAX_VARIANTS });
  const normalized = variants.map((v, i) => validateVariantPayload(v, i));
  const seen = new Set();
  normalized.forEach((v, i) => {
    if (!v.sku) return;
    if (seen.has(v.sku)) fail(`Duplicate variant SKU "${v.sku}".`, `variants[${i}].sku`, "DUPLICATE_SKU");
    seen.add(v.sku);
  });
  return normalized;
};

/* =========================================================
   SPECIFICATION VALIDATOR
========================================================= */

const validateSpecificationPayload = (spec, index = 0) => {
  if (!isPlainObject(spec)) fail(`specifications[${index}] must be a plain object.`, `specifications[${index}]`);
  const out = { ...spec };
  const prefix = `specifications[${index}]`;

  if ("group" in out) {
    out.group = vString(out.group, `${prefix}.group`, {
      min: LIMITS.SPEC_GROUP_MIN, max: LIMITS.SPEC_GROUP_MAX,
    });
  }
  out.key = vString(out.key, `${prefix}.key`, {
    min: LIMITS.SPEC_KEY_MIN, max: LIMITS.SPEC_KEY_MAX, required: true,
  });
  out.value = vString(out.value, `${prefix}.value`, {
    min: LIMITS.SPEC_VALUE_MIN, max: LIMITS.SPEC_VALUE_MAX, required: true,
  });
  out.sortOrder = vNumber(out.sortOrder, `${prefix}.sortOrder`, {
    min: LIMITS.SORT_ORDER_MIN, max: LIMITS.SORT_ORDER_MAX, required: true, integer: true,
  });
  return out;
};

const validateSpecificationArray = (specs) => {
  vArray(specs, "specifications", { required: true, maxItems: LIMITS.MAX_SPECIFICATIONS });
  const normalized = specs.map((s, i) => validateSpecificationPayload(s, i));
  const seen = new Set();
  normalized.forEach((s, i) => {
    const key = `${(s.group || "").toLowerCase()}::${s.key.toLowerCase()}`;
    if (seen.has(key)) fail(`Duplicate specification key "${s.key}".`, `specifications[${i}].key`, "DUPLICATE_SPECIFICATION_KEY");
    seen.add(key);
  });
  return normalized;
};

/* =========================================================
   DETAIL VALIDATOR
========================================================= */

const validateDetailPayload = (input) => {
  if (!isPlainObject(input)) fail("Product details must be a plain object.", "details");

  const details = isPlainObject(input.details) ? { ...input.details } : { ...input };
  const out = {};

  for (const field of DETAIL_TEXT_FIELDS) {
    if (!(field in details)) continue;

    let min = LIMITS.DETAIL_FIELD_MIN;
    let max = LIMITS.DETAIL_FIELD_MAX;

    if (field === "materials") {
      min = LIMITS.MATERIALS_MIN;
      max = LIMITS.MATERIALS_MAX;
    } else if (field === "importantInformation") {
      min = LIMITS.IMPORTANT_INFO_MIN;
      max = LIMITS.IMPORTANT_INFO_MAX;
    }

    out[field] = vString(details[field], field, { min, max });
  }

  for (const field of DETAIL_ARRAY_FIELDS) {
    if (!(field in details)) continue;

    const arr = vArray(details[field], field, {
      maxItems: field === "highlights"
        ? LIMITS.HIGHLIGHTS_MAX_COUNT
        : LIMITS.FEATURES_MAX_COUNT,
    });

    const itemMin = field === "highlights" ? LIMITS.HIGHLIGHT_MIN : LIMITS.FEATURE_MIN;
    const itemMax = field === "highlights" ? LIMITS.HIGHLIGHT_MAX : LIMITS.FEATURE_MAX;

    out[field] = arr.map((item, i) =>
      vString(item, `${field}[${i}]`, { min: itemMin, max: itemMax, required: true })
    );
  }

  if (Object.keys(out).length === 0) {
    fail("At least one product detail field is required.", "details", "EMPTY_DETAILS");
  }

  const unknown = Object.keys(details).filter((f) => !DETAIL_FIELDS.includes(f));
  if (unknown.length > 0) {
    fail(`Unsupported detail field(s): ${unknown.join(", ")}.`, "details", "UNKNOWN_DETAIL_FIELDS");
  }

  return out;
};

/* =========================================================
   USAGE STEP VALIDATOR — stepNumber optional
========================================================= */

const validateUsageStepPayload = (step, index = 0) => {
  if (!isPlainObject(step)) fail(`usageSteps[${index}] must be a plain object.`, `usageSteps[${index}]`);
  const out = {};
  const prefix = `usageSteps[${index}]`;

  /* ✅ stepNumber optional */
  if ("stepNumber" in step && !isMissing(step.stepNumber)) {
    out.stepNumber = vNumber(step.stepNumber, `${prefix}.stepNumber`, {
      min: LIMITS.STEP_NUMBER_MIN,
      max: LIMITS.STEP_NUMBER_MAX,
      integer: true,
    });
  }

  out.title = vString(step.title, `${prefix}.title`, {
    min: LIMITS.STEP_TITLE_MIN, max: LIMITS.STEP_TITLE_MAX, required: true,
  });
  out.description = vString(step.description, `${prefix}.description`, {
    min: LIMITS.STEP_DESCRIPTION_MIN, max: LIMITS.STEP_DESCRIPTION_MAX, required: true,
  });

  /* ✅ FIX: reject unknown fields */
  const unknown = Object.keys(step).filter((k) =>
    !["stepNumber", "title", "description"].includes(k)
  );
  if (unknown.length > 0) {
    fail(`${prefix} contains unsupported field(s): ${unknown.join(", ")}.`, prefix, "UNKNOWN_USAGE_STEP_FIELDS");
  }

  return out;
};

const validateUsageStepArray = (steps) => {
  vArray(steps, "usageSteps", { required: true, maxItems: LIMITS.MAX_USAGE_STEPS });
  const normalized = steps.map((s, i) => validateUsageStepPayload(s, i));

  /* ✅ FIX: check uniqueness of ALL provided stepNumbers */
  const providedNumbers = normalized
    .filter((s) => typeof s.stepNumber === "number")
    .map((s) => s.stepNumber);

  if (providedNumbers.length > 1) {
    const seen = new Set();
    providedNumbers.forEach((n) => {
      if (seen.has(n)) {
        fail(`Duplicate stepNumber ${n}.`, "usageSteps", "DUPLICATE_STEP_NUMBER");
      }
      seen.add(n);
    });
  }

  return normalized;
};

/* =========================================================
   NUTRITION VALIDATOR
========================================================= */

const validateNutritionPayload = (input) => {
  if (!isPlainObject(input)) fail("Nutrition payload must be a plain object.", "nutrition");
  const nutrition = isPlainObject(input.nutrition) ? { ...input.nutrition } : { ...input };
  const out = {};

  if ("vegType" in nutrition) {
    out.vegType = vEnum(nutrition.vegType, "vegType", VEG_TYPES);
  }
  if ("ingredients" in nutrition) {
    out.ingredients = vString(nutrition.ingredients, "ingredients", {
      min: LIMITS.INGREDIENTS_MIN, max: LIMITS.INGREDIENTS_MAX,
    });
  }
  if ("allergens" in nutrition) {
    out.allergens = vString(nutrition.allergens, "allergens", {
      min: LIMITS.ALLERGENS_MIN, max: LIMITS.ALLERGENS_MAX,
    });
  }
  if ("servingSize" in nutrition) {
    out.servingSize = vString(nutrition.servingSize, "servingSize", {
      min: LIMITS.SERVING_SIZE_MIN, max: LIMITS.SERVING_SIZE_MAX,
    });
  }
  if ("netQuantity" in nutrition) {
    out.netQuantity = vString(nutrition.netQuantity, "netQuantity", {
      min: LIMITS.NET_QUANTITY_MIN, max: LIMITS.NET_QUANTITY_MAX,
    });
  }
  if ("batchNumber" in nutrition) {
    out.batchNumber = vString(nutrition.batchNumber, "batchNumber", {
      min: LIMITS.NUTRITION_BATCH_MIN, max: LIMITS.NUTRITION_BATCH_MAX,
    });
  }
  if ("fssaiLicense" in nutrition) {
    out.fssaiLicense = vString(nutrition.fssaiLicense, "fssaiLicense", {
      min: LIMITS.NUTRITION_FSSAI_MIN, max: LIMITS.NUTRITION_FSSAI_MAX,
      pattern: PATTERNS.FSSAI,
      patternMessage: "fssaiLicense contains invalid characters.",
      uppercased: true,
    });
  }
  if ("storageInstructions" in nutrition) {
    out.storageInstructions = vString(nutrition.storageInstructions, "storageInstructions", {
      min: LIMITS.STORAGE_INSTRUCTIONS_MIN, max: LIMITS.STORAGE_INSTRUCTIONS_MAX,
    });
  }

  if ("manufacturingDate" in nutrition && !isMissing(nutrition.manufacturingDate)) {
    out.manufacturingDate = vDate(nutrition.manufacturingDate, "manufacturingDate");
  }
  if ("expiryDate" in nutrition && !isMissing(nutrition.expiryDate)) {
    out.expiryDate = vDate(nutrition.expiryDate, "expiryDate");
  }

  if (
    out.manufacturingDate && out.expiryDate &&
    out.expiryDate < out.manufacturingDate
  ) {
    fail("expiryDate cannot be before manufacturingDate.", "expiryDate", "INVALID_DATE_RANGE");
  }

  if ("nutritionData" in nutrition) {
    const nd = nutrition.nutritionData;
    if (!isPlainObject(nd)) fail("nutritionData must be a plain object.", "nutritionData");
    const entries = Object.entries(nd);
    if (entries.length > LIMITS.NUTRITION_DATA_MAX_FIELDS) {
      fail(`nutritionData max is ${LIMITS.NUTRITION_DATA_MAX_FIELDS} fields.`, "nutritionData");
    }
    for (const [k, v] of entries) {
      if (typeof v !== "string" && typeof v !== "number") {
        fail(`nutritionData.${k} must be string or number.`, `nutritionData.${k}`);
      }
      if (typeof v === "number" && !Number.isFinite(v)) {
        fail(`nutritionData.${k} must be finite.`, `nutritionData.${k}`);
      }
    }
    out.nutritionData = nd;
  }

  if (Object.keys(out).length === 0) {
    fail("At least one nutrition field is required.", "nutrition", "EMPTY_NUTRITION");
  }
  return out;
};

/* =========================================================
   SHIPPING VALIDATOR
========================================================= */

const validateShippingPayload = (input) => {
  if (!isPlainObject(input)) fail("Shipping payload must be a plain object.", "shipping");
  const shipping = isPlainObject(input.shipping) ? { ...input.shipping } : { ...input };
  const out = {};

  out.shippingAvailable = vBoolean(shipping.shippingAvailable, "shippingAvailable") ?? true;
  out.freeShipping = vBoolean(shipping.freeShipping, "freeShipping") ?? false;
  out.codAvailable = vBoolean(shipping.codAvailable, "codAvailable") ?? false;
  out.autoIncreaseShipDate = vBoolean(shipping.autoIncreaseShipDate, "autoIncreaseShipDate") ?? false;

  out.shippingCharge = vNumber(shipping.shippingCharge, "shippingCharge", {
    min: LIMITS.SHIPPING_CHARGE_MIN, max: LIMITS.SHIPPING_CHARGE_MAX, required: true,
  });

  if (out.shippingAvailable === true) {
    out.weight = vNumber(shipping.weight, "weight", {
      min: LIMITS.WEIGHT_MIN, max: LIMITS.WEIGHT_MAX, required: true,
    });
  } else if ("weight" in shipping && !isMissing(shipping.weight)) {
    out.weight = vNumber(shipping.weight, "weight", {
      min: LIMITS.WEIGHT_MIN, max: LIMITS.WEIGHT_MAX,
    });
  }

  if ("length" in shipping) out.length = vNumber(shipping.length, "length", { min: 0.1, max: 100000 });
  if ("width" in shipping) out.width = vNumber(shipping.width, "width", { min: 0.1, max: 100000 });
  if ("height" in shipping) out.height = vNumber(shipping.height, "height", { min: 0.1, max: 100000 });

  if ("packageType" in shipping) out.packageType = vString(shipping.packageType, "packageType", { min: 2, max: 100 });
  if ("shippingMethod" in shipping) out.shippingMethod = vString(shipping.shippingMethod, "shippingMethod", { min: LIMITS.SHIPPING_METHOD_MIN, max: LIMITS.SHIPPING_METHOD_MAX });
  if ("shippingFrom" in shipping) out.shippingFrom = vString(shipping.shippingFrom, "shippingFrom", { min: LIMITS.SHIPPING_FROM_MIN, max: LIMITS.SHIPPING_FROM_MAX });
  if ("deliveryInformation" in shipping) out.deliveryInformation = vString(shipping.deliveryInformation, "deliveryInformation", { min: LIMITS.DELIVERY_INFORMATION_MIN, max: LIMITS.DELIVERY_INFORMATION_MAX });

  const requireDates =
    out.shippingAvailable === true || out.autoIncreaseShipDate === true;

  if (requireDates) {
    if (!("earliestDelivery" in shipping) || isMissing(shipping.earliestDelivery)) {
      fail("earliestDelivery is required when shipping is available.", "earliestDelivery", "REQUIRED_FIELD");
    }
    if (!("maximumDelivery" in shipping) || isMissing(shipping.maximumDelivery)) {
      fail("maximumDelivery is required when shipping is available.", "maximumDelivery", "REQUIRED_FIELD");
    }
  }

  if ("earliestDelivery" in shipping && !isMissing(shipping.earliestDelivery)) {
    out.earliestDelivery = vDate(shipping.earliestDelivery, "earliestDelivery");
  }
  if ("maximumDelivery" in shipping && !isMissing(shipping.maximumDelivery)) {
    out.maximumDelivery = vDate(shipping.maximumDelivery, "maximumDelivery");
  }

  if (out.earliestDelivery && out.maximumDelivery && out.maximumDelivery < out.earliestDelivery) {
    fail("maximumDelivery cannot be before earliestDelivery.", "maximumDelivery", "INVALID_DELIVERY_DATE_RANGE");
  }

  if (out.freeShipping === true && out.shippingCharge !== 0) {
    fail("shippingCharge must be 0 when freeShipping is true.", "shippingCharge", "FREE_SHIPPING_CHARGE_MUST_BE_ZERO");
  }

  /* ✅ FIX: reject unknown fields */
  const allowedShippingFields = new Set([
    "shippingAvailable", "freeShipping", "codAvailable", "autoIncreaseShipDate",
    "shippingCharge", "weight", "length", "width", "height",
    "packageType", "shippingMethod", "shippingFrom", "deliveryInformation",
    "earliestDelivery", "maximumDelivery", "shippingRegions", "shippingRestrictions",
  ]);
  if ("shippingRegions" in shipping) {
    out.shippingRegions = vArray(shipping.shippingRegions, "shippingRegions", { maxItems: 100 });
  }
  if ("shippingRestrictions" in shipping) {
    out.shippingRestrictions = vString(shipping.shippingRestrictions, "shippingRestrictions", { min: 2, max: 5000 });
  }
  const unknown = Object.keys(shipping).filter((k) => !allowedShippingFields.has(k));
  if (unknown.length > 0) {
    fail(`Shipping contains unsupported field(s): ${unknown.join(", ")}.`, "shipping", "UNKNOWN_SHIPPING_FIELDS");
  }

  return out;
};

/* =========================================================
   OFFER VALIDATOR
========================================================= */

const validateOfferPayload = (input) => {
  if (!isPlainObject(input)) fail("Offer payload must be a plain object.", "offer");
  const offer = isPlainObject(input.offer) ? { ...input.offer } : { ...input };
  const out = {};

  out.enabled = vBoolean(offer.enabled, "enabled") ?? false;

  if (out.enabled === true) {
    out.title = vString(offer.title, "title", {
      min: LIMITS.OFFER_TITLE_MIN, max: LIMITS.OFFER_TITLE_MAX, required: true,
    });
    out.type = vEnum(offer.type, "type", OFFER_TYPES, { required: true });
    out.value = vNumber(offer.value, "value", {
      min: out.type === "PERCENTAGE" ? LIMITS.OFFER_PERCENTAGE_MIN : LIMITS.OFFER_VALUE_MIN,
      max: out.type === "PERCENTAGE" ? LIMITS.OFFER_PERCENTAGE_MAX : LIMITS.OFFER_VALUE_MAX,
      required: true,
    });
    out.startDate = vDate(offer.startDate, "startDate", { required: true });
    out.endDate = vDate(offer.endDate, "endDate", { required: true });

    if (out.endDate <= out.startDate) {
      fail("endDate must be later than startDate.", "endDate", "OFFER_INVALID_DATE_RANGE");
    }
  } else {
    if (offer.title !== undefined) out.title = offer.title;
    if (offer.type !== undefined) out.type = offer.type;
    if (offer.value !== undefined) out.value = offer.value;
    if (offer.startDate !== undefined) out.startDate = offer.startDate;
    if (offer.endDate !== undefined) out.endDate = offer.endDate;
  }

  if ("minimumQuantity" in offer) {
    out.minimumQuantity = vNumber(offer.minimumQuantity, "minimumQuantity", {
      min: LIMITS.MIN_QUANTITY_MIN, max: LIMITS.MIN_QUANTITY_MAX, integer: true,
    });
  }
  if ("maximumDiscount" in offer) {
    out.maximumDiscount = vNumber(offer.maximumDiscount, "maximumDiscount", {
      min: LIMITS.MAX_DISCOUNT_MIN, max: LIMITS.MAX_DISCOUNT_MAX,
    });
  }
  if ("usageLimit" in offer) {
    out.usageLimit = vNumber(offer.usageLimit, "usageLimit", {
      min: LIMITS.USAGE_LIMIT_MIN, max: LIMITS.USAGE_LIMIT_MAX, integer: true,
    });
  }
  return out;
};

/* =========================================================
   COUPON VALIDATOR
========================================================= */

const validateCouponPayload = (input) => {
  if (!isPlainObject(input)) fail("Coupon payload must be a plain object.", "coupon");
  const coupon = isPlainObject(input.coupon) ? { ...input.coupon } : { ...input };
  const out = {};

  out.enabled = vBoolean(coupon.enabled, "enabled") ?? false;

  if ("code" in coupon) {
    out.code = vString(coupon.code, "code", {
      min: LIMITS.COUPON_CODE_MIN, max: LIMITS.COUPON_CODE_MAX,
      pattern: PATTERNS.COUPON_CODE,
      patternMessage: "code may contain only uppercase letters, numbers, underscores, and hyphens.",
      uppercased: true,
      required: out.enabled === true,
    });
  } else if (out.enabled === true) {
    fail("code is required when coupon is enabled.", "code", "REQUIRED_FIELD");
  }

  if ("discountType" in coupon) {
    out.discountType = vEnum(coupon.discountType, "discountType", LIMITS.COUPON_DISCOUNT_TYPES);
  }
  if ("discount" in coupon) {
    out.discount = vNumber(coupon.discount, "discount", {
      min: LIMITS.COUPON_DISCOUNT_MIN, max: LIMITS.COUPON_DISCOUNT_MAX,
      required: out.enabled === true,
    });
  } else if (out.enabled === true) {
    fail("discount is required when coupon is enabled.", "discount", "REQUIRED_FIELD");
  }

  if ("minimumOrderValue" in coupon) {
    out.minimumOrderValue = vNumber(coupon.minimumOrderValue, "minimumOrderValue", {
      min: LIMITS.COUPON_MIN_ORDER_MIN, max: LIMITS.COUPON_MIN_ORDER_MAX,
    });
  }
  if ("maximumDiscount" in coupon) {
    out.maximumDiscount = vNumber(coupon.maximumDiscount, "maximumDiscount", {
      min: LIMITS.COUPON_MAX_DISCOUNT_MIN, max: LIMITS.COUPON_MAX_DISCOUNT_MAX,
    });
  }

  if (
    out.discountType === "FLAT" &&
    isStrictNumber(out.maximumDiscount) &&
    isStrictNumber(out.discount) &&
    out.maximumDiscount < out.discount
  ) {
    fail("maximumDiscount must be >= discount for FLAT coupons.", "maximumDiscount", "INVALID_MAXIMUM_DISCOUNT");
  }

  if ("startDate" in coupon) out.startDate = vDate(coupon.startDate, "startDate");
  if ("endDate" in coupon) out.endDate = vDate(coupon.endDate, "endDate");
  if (out.startDate && out.endDate && out.endDate <= out.startDate) {
    fail("endDate must be later than startDate.", "endDate", "COUPON_INVALID_DATE_RANGE");
  }
  if ("usageLimit" in coupon) {
    out.usageLimit = vNumber(coupon.usageLimit, "usageLimit", {
      min: LIMITS.COUPON_USAGE_LIMIT_MIN, max: LIMITS.COUPON_USAGE_LIMIT_MAX, integer: true,
    });
  }
  if ("perUserLimit" in coupon) {
    out.perUserLimit = vNumber(coupon.perUserLimit, "perUserLimit", {
      min: LIMITS.COUPON_PER_USER_LIMIT_MIN, max: LIMITS.COUPON_PER_USER_LIMIT_MAX, integer: true,
    });
  }
  if ("applicableProducts" in coupon) {
    out.applicableProducts = vArray(coupon.applicableProducts, "applicableProducts", { maxItems: 500 });
  }
  if ("applicableCategories" in coupon) {
    out.applicableCategories = vArray(coupon.applicableCategories, "applicableCategories", { maxItems: 500 });
  }
  return out;
};

/* =========================================================
   REWARD VALIDATOR
========================================================= */

const validateRewardPayload = (input) => {
  if (!isPlainObject(input)) fail("Reward payload must be a plain object.", "reward");
  const reward = isPlainObject(input.reward) ? { ...input.reward } : { ...input };
  const out = {};

  out.enabled = vBoolean(reward.enabled, "enabled") ?? false;
  out.coinsEarned = vNumber(reward.coinsEarned, "coinsEarned", {
    min: LIMITS.REWARD_MIN_COINS, max: LIMITS.REWARD_MAX_COINS, integer: true,
  }) ?? 0;
  out.coinsRequiredToRedeem = vNumber(reward.coinsRequiredToRedeem, "coinsRequiredToRedeem", {
    min: LIMITS.REWARD_MIN_COINS, max: LIMITS.REWARD_MAX_COINS, integer: true,
  }) ?? 0;
  out.maximumCoinsRedeemable = vNumber(reward.maximumCoinsRedeemable, "maximumCoinsRedeemable", {
    min: LIMITS.REWARD_MIN_COINS, max: LIMITS.REWARD_MAX_COINS, integer: true,
  }) ?? 0;

  if ("eligibilityRules" in reward && !isMissing(reward.eligibilityRules)) {
    out.eligibilityRules = vString(reward.eligibilityRules, "eligibilityRules", {
      min: LIMITS.REWARD_ELIGIBILITY_RULES_MIN, max: LIMITS.REWARD_ELIGIBILITY_RULES_MAX,
    });
  }

  return out;
};

/* =========================================================
   RETURN POLICY VALIDATOR
========================================================= */

const validateReturnPolicyPayload = (input) => {
  if (!isPlainObject(input)) fail("Return policy payload must be a plain object.", "returnPolicy");
  const policy = isPlainObject(input.returnPolicy) ? { ...input.returnPolicy } : { ...input };
  const out = {};

  out.cancellationAvailable = vBoolean(policy.cancellationAvailable, "cancellationAvailable") ?? true;
  out.returnable = vBoolean(policy.returnable, "returnable") ?? false;
  out.replacementAvailable = vBoolean(policy.replacementAvailable, "replacementAvailable") ?? false;
  out.refundAvailable = vBoolean(policy.refundAvailable, "refundAvailable") ?? false;

  if (out.cancellationAvailable === true) {
    out.cancellationPolicy = vString(policy.cancellationPolicy, "cancellationPolicy", {
      min: LIMITS.RETURN_TEXT_MIN, max: LIMITS.RETURN_TEXT_MAX, required: true,
    });
  } else if ("cancellationPolicy" in policy && !isMissing(policy.cancellationPolicy)) {
    out.cancellationPolicy = vString(policy.cancellationPolicy, "cancellationPolicy", {
      min: LIMITS.RETURN_TEXT_MIN, max: LIMITS.RETURN_TEXT_MAX,
    });
  }

  if (out.returnable === true) {
    if (!("returnUntil" in policy) || isMissing(policy.returnUntil)) {
      fail("returnUntil is required when returnable is true.", "returnUntil", "REQUIRED_FIELD");
    }
    out.returnUntil = vDate(policy.returnUntil, "returnUntil");

    out.returnPolicy = vString(policy.returnPolicy, "returnPolicy", {
      min: LIMITS.RETURN_TEXT_MIN, max: LIMITS.RETURN_TEXT_MAX, required: true,
    });
    out.returnConditions = vString(policy.returnConditions, "returnConditions", {
      min: LIMITS.RETURN_TEXT_MIN, max: LIMITS.RETURN_TEXT_MAX, required: true,
    });
    out.refundMethod = vString(policy.refundMethod, "refundMethod", {
      min: LIMITS.REFUND_METHOD_MIN, max: LIMITS.REFUND_METHOD_MAX, required: true,
    });
    out.returnWindow = vNumber(policy.returnWindow, "returnWindow", {
      min: LIMITS.RETURN_WINDOW_MIN, max: LIMITS.RETURN_WINDOW_MAX, integer: true, required: true,
    });
  } else {
    if ("returnUntil" in policy && !isMissing(policy.returnUntil)) {
      out.returnUntil = vDate(policy.returnUntil, "returnUntil");
    }
    if ("returnPolicy" in policy && !isMissing(policy.returnPolicy)) {
      out.returnPolicy = vString(policy.returnPolicy, "returnPolicy", {
        min: LIMITS.RETURN_TEXT_MIN, max: LIMITS.RETURN_TEXT_MAX,
      });
    }
    if ("returnConditions" in policy && !isMissing(policy.returnConditions)) {
      out.returnConditions = vString(policy.returnConditions, "returnConditions", {
        min: LIMITS.RETURN_TEXT_MIN, max: LIMITS.RETURN_TEXT_MAX,
      });
    }
    if ("refundMethod" in policy && !isMissing(policy.refundMethod)) {
      out.refundMethod = vString(policy.refundMethod, "refundMethod", {
        min: LIMITS.REFUND_METHOD_MIN, max: LIMITS.REFUND_METHOD_MAX,
      });
    }
    if ("returnWindow" in policy && !isMissing(policy.returnWindow)) {
      out.returnWindow = vNumber(policy.returnWindow, "returnWindow", {
        min: LIMITS.RETURN_WINDOW_MIN, max: LIMITS.RETURN_WINDOW_MAX, integer: true,
      });
    }
  }

  if ("nonReturnableConditions" in policy && !isMissing(policy.nonReturnableConditions)) {
    out.nonReturnableConditions = vString(policy.nonReturnableConditions, "nonReturnableConditions", {
      min: LIMITS.NON_RETURNABLE_MIN, max: LIMITS.NON_RETURNABLE_MAX,
    });
  }

  if (out.refundAvailable === true) {
    out.refundProcessingTime = vString(policy.refundProcessingTime, "refundProcessingTime", {
      min: LIMITS.REFUND_PROCESSING_MIN, max: LIMITS.REFUND_PROCESSING_MAX, required: true,
    });
  } else if ("refundProcessingTime" in policy && !isMissing(policy.refundProcessingTime)) {
    out.refundProcessingTime = vString(policy.refundProcessingTime, "refundProcessingTime", {
      min: LIMITS.REFUND_PROCESSING_MIN, max: LIMITS.REFUND_PROCESSING_MAX,
    });
  }

  if (out.replacementAvailable === true && out.returnable !== true) {
    fail("replacementAvailable can be true only when returnable is true.", "replacementAvailable", "INVALID_REPLACEMENT");
  }
  return out;
};

/* =========================================================
   WARRANTY VALIDATOR
========================================================= */

const validateWarrantyPayload = (input) => {
  if (!isPlainObject(input)) fail("Warranty payload must be a plain object.", "warranty");
  const warranty = isPlainObject(input.warranty) ? { ...input.warranty } : { ...input };
  const out = {};

  out.available = vBoolean(warranty.available, "available") ?? false;

  if (out.available === true) {
    out.duration = vString(warranty.duration, "duration", {
      min: LIMITS.WARRANTY_DURATION_MIN, max: LIMITS.WARRANTY_DURATION_MAX, required: true,
    });
    out.type = vString(warranty.type, "type", {
      min: LIMITS.WARRANTY_TYPE_MIN, max: LIMITS.WARRANTY_TYPE_MAX, required: true,
    });
    out.provider = vString(warranty.provider, "provider", {
      min: LIMITS.WARRANTY_PROVIDER_MIN, max: LIMITS.WARRANTY_PROVIDER_MAX, required: true,
    });
    out.serviceCenter = vString(warranty.serviceCenter, "serviceCenter", {
      min: LIMITS.WARRANTY_SERVICE_CENTER_MIN, max: LIMITS.WARRANTY_SERVICE_CENTER_MAX, required: true,
    });
  } else {
    if ("duration" in warranty && !isMissing(warranty.duration)) out.duration = vString(warranty.duration, "duration", { min: LIMITS.WARRANTY_DURATION_MIN, max: LIMITS.WARRANTY_DURATION_MAX });
    if ("type" in warranty && !isMissing(warranty.type)) out.type = vString(warranty.type, "type", { min: LIMITS.WARRANTY_TYPE_MIN, max: LIMITS.WARRANTY_TYPE_MAX });
    if ("provider" in warranty && !isMissing(warranty.provider)) out.provider = vString(warranty.provider, "provider", { min: LIMITS.WARRANTY_PROVIDER_MIN, max: LIMITS.WARRANTY_PROVIDER_MAX });
    if ("serviceCenter" in warranty && !isMissing(warranty.serviceCenter)) out.serviceCenter = vString(warranty.serviceCenter, "serviceCenter", { min: LIMITS.WARRANTY_SERVICE_CENTER_MIN, max: LIMITS.WARRANTY_SERVICE_CENTER_MAX });
  }

  if ("description" in warranty && !isMissing(warranty.description)) {
    out.description = vString(warranty.description, "description", {
      min: LIMITS.WARRANTY_DESCRIPTION_MIN, max: LIMITS.WARRANTY_DESCRIPTION_MAX,
    });
  }
  if ("conditions" in warranty && !isMissing(warranty.conditions)) {
    out.conditions = vString(warranty.conditions, "conditions", {
      min: LIMITS.WARRANTY_CONDITIONS_MIN, max: LIMITS.WARRANTY_CONDITIONS_MAX,
    });
  }
  if ("exclusions" in warranty && !isMissing(warranty.exclusions)) {
    out.exclusions = vString(warranty.exclusions, "exclusions", {
      min: LIMITS.WARRANTY_EXCLUSIONS_MIN, max: LIMITS.WARRANTY_EXCLUSIONS_MAX,
    });
  }
  return out;
};

/* =========================================================
   COMPLIANCE VALIDATOR
========================================================= */

const validateCompliancePayload = (input) => {
  if (!isPlainObject(input)) fail("Compliance payload must be a plain object.", "compliance");
  const compliance = isPlainObject(input.compliance) ? { ...input.compliance } : { ...input };
  const out = {};

  const stringFields = [
    ["bis", LIMITS.CERT_BIS_MIN, LIMITS.CERT_BIS_MAX],
    ["isi", LIMITS.CERT_ISI_MIN, LIMITS.CERT_ISI_MAX],
    ["ce", LIMITS.CERT_CE_MIN, LIMITS.CERT_CE_MAX],
    ["rohs", LIMITS.CERT_ROHS_MIN, LIMITS.CERT_ROHS_MAX],
    ["fssai", LIMITS.CERT_FSSAI_MIN, LIMITS.CERT_FSSAI_MAX],
    ["countryOfOrigin", LIMITS.CERT_COUNTRY_MIN, LIMITS.CERT_COUNTRY_MAX],
    ["manufacturer", LIMITS.MANUFACTURER_MIN, LIMITS.MANUFACTURER_MAX],
    ["importer", LIMITS.CERT_IMPORTER_MIN, LIMITS.CERT_IMPORTER_MAX],
    ["license", LIMITS.CERT_LICENSE_MIN, LIMITS.CERT_LICENSE_MAX],
    ["regulatoryInformation", LIMITS.CERT_REGULATORY_MIN, LIMITS.CERT_REGULATORY_MAX],
    ["safetyInformation", LIMITS.CERT_SAFETY_MIN, LIMITS.CERT_SAFETY_MAX],
  ];
  for (const [field, min, max] of stringFields) {
    if (field in compliance && !isMissing(compliance[field])) {
      out[field] = vString(compliance[field], field, { min, max });
    }
  }

  if ("certifications" in compliance) {
    const certs = vArray(compliance.certifications, "certifications", { maxItems: LIMITS.MAX_CERTIFICATIONS });
    out.certifications = certs.map((cert, index) => {
      if (!isPlainObject(cert)) fail(`certifications[${index}] must be a plain object.`, `certifications[${index}]`);
      const c = {};
      c.name = vString(cert.name, `certifications[${index}].name`, {
        min: LIMITS.CERT_NAME_MIN, max: LIMITS.CERT_NAME_MAX, required: true,
      });
      c.number = vString(cert.number, `certifications[${index}].number`, {
        min: LIMITS.CERT_NUMBER_MIN, max: LIMITS.CERT_NUMBER_MAX, required: true,
      });
      return c;
    });
  }

  if (Object.keys(out).length === 0) {
    fail("Compliance payload cannot be empty.", "compliance");
  }
  return out;
};

/* =========================================================
   PRODUCT UNIT VALIDATOR
========================================================= */

const validateUnitPayload = (input) => {
  if (!isPlainObject(input)) fail("Unit payload must be a plain object.", "unit");

  const out = {};

  out.name = vString(input.name, "name", {
    min: LIMITS.UNIT_NAME_MIN_LENGTH,
    max: LIMITS.UNIT_NAME_MAX_LENGTH,
    pattern: PATTERNS.UNIT_NAME,
    patternMessage: "name may contain only letters, numbers, spaces, and . / - _.",
    required: true,
    uppercased: true,
  });

  if ("label" in input && !isMissing(input.label)) {
    out.label = vString(input.label, "label", {
      min: LIMITS.UNIT_LABEL_MIN,
      max: LIMITS.UNIT_LABEL_MAX,
    });
  } else {
    out.label = null;
  }

  return out;
};

/* =========================================================
   ✅ NEW: PATCH-specific unit validator
   ---------------------------------------------------------
   PATCH allows partial: at least one of { name, label }.
========================================================= */

const validateUpdateUnitPayload = (input) => {
  if (!isPlainObject(input)) fail("Unit update payload must be a plain object.", "unit");

  const out = {};
  let hasField = false;

  if ("name" in input && !isMissing(input.name)) {
    out.name = vString(input.name, "name", {
      min: LIMITS.UNIT_NAME_MIN_LENGTH,
      max: LIMITS.UNIT_NAME_MAX_LENGTH,
      pattern: PATTERNS.UNIT_NAME,
      patternMessage: "name may contain only letters, numbers, spaces, and . / - _.",
      required: true,
      uppercased: true,
    });
    hasField = true;
  }

  if ("label" in input) {
    if (input.label === null || input.label === "") {
      out.label = null;
    } else {
      out.label = vString(input.label, "label", {
        min: LIMITS.UNIT_LABEL_MIN,
        max: LIMITS.UNIT_LABEL_MAX,
      });
    }
    hasField = true;
  }

  if (!hasField) {
    fail(
      "Unit update payload must include at least one of: name, label.",
      "unit",
      "NO_UPDATE_FIELDS"
    );
  }

  return out;
};

/* =========================================================
   STORAGE HELPERS (SSR-SAFE)
========================================================= */

const hasWindow = () => typeof window !== "undefined";

const getStorageValue = (storage, key) => {
  try {
    if (!storage) return null;
    const value = storage.getItem(key);
    if (value === null || value === undefined) return null;
    const s = String(value).trim();
    return s || null;
  } catch { return null; }
};

const normalizeToken = (value) => {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") return null;
  let token = value.trim();
  if (!token) return null;
  if (token.toLowerCase().startsWith("bearer ")) token = token.slice(7).trim();
  if (token.startsWith('"') && token.endsWith('"')) {
    try {
      const parsed = JSON.parse(token);
      if (typeof parsed === "string") token = parsed.trim();
    } catch { /* keep */ }
  }
  return token || null;
};

const extractTokenFromObject = (value, depth = 0) => {
  if (!value || depth > 4) return null;
  if (typeof value === "string") return normalizeToken(value);
  if (typeof value !== "object" || Array.isArray(value)) return null;
  const keys = [
    "token", "accessToken", "access_token",
    "sellerToken", "seller_token",
    "sellerAccessToken", "seller_access_token",
    "jwt", "idToken", "id_token",
  ];
  for (const key of keys) {
    const t = normalizeToken(value[key]);
    if (t) return t;
  }
  for (const nested of [value.data, value.auth, value.authentication, value.seller, value.user]) {
    const t = extractTokenFromObject(nested, depth + 1);
    if (t) return t;
  }
  return null;
};

const getSellerToken = () => {
  if (!hasWindow()) return null;

  const local = (() => { try { return window.localStorage; } catch { return null; } })();
  const session = (() => { try { return window.sessionStorage; } catch { return null; } })();

  /* ✅ FIX: primary key first */
  const primaryLocal = normalizeToken(getStorageValue(local, PRIMARY_TOKEN_STORAGE_KEY));
  if (primaryLocal) return primaryLocal;

  const primarySession = normalizeToken(getStorageValue(session, PRIMARY_TOKEN_STORAGE_KEY));
  if (primarySession) return primarySession;

  /* Legacy keys */
  for (const key of TOKEN_STORAGE_KEYS) {
    if (key === PRIMARY_TOKEN_STORAGE_KEY) continue;
    const token = normalizeToken(getStorageValue(local, key));
    if (token) return token;
  }

  for (const key of TOKEN_STORAGE_KEYS) {
    if (key === PRIMARY_TOKEN_STORAGE_KEY) continue;
    const token = normalizeToken(getStorageValue(session, key));
    if (token) return token;
  }

  /* Object keys */
  for (const key of AUTH_OBJECT_STORAGE_KEYS) {
    const raw = getStorageValue(local, key);
    if (!raw) continue;
    try {
      const token = extractTokenFromObject(JSON.parse(raw));
      if (token) return token;
    } catch { /* ignore */ }
  }

  for (const key of AUTH_OBJECT_STORAGE_KEYS) {
    const raw = getStorageValue(session, key);
    if (!raw) continue;
    try {
      const token = extractTokenFromObject(JSON.parse(raw));
      if (token) return token;
    } catch { /* ignore */ }
  }

  return null;
};

const clearStoredSellerToken = () => {
  if (!hasWindow()) return;
  const storages = [];
  try { if (window.localStorage) storages.push(window.localStorage); } catch { /* */ }
  try { if (window.sessionStorage) storages.push(window.sessionStorage); } catch { /* */ }
  for (const storage of storages) {
    for (const key of TOKEN_STORAGE_KEYS) {
      try { storage.removeItem(key); } catch { /* */ }
    }
  }
};

const getProductUnitToken = (role) => {
  if (role === "seller") return getSellerToken();

  const keys = role === "super_admin"
    ? [
        "sjr_crownia_super_admin_token",
        "superAdminToken",
        "super_admin_token",
        "superAdminAccessToken",
        "super_admin_access_token",
        "superAdminJwt",
        "super_admin_jwt",
      ]
    : [
        "sjr.admin.accessToken",
        "sjr_crownia_admin_token",
        "adminAccessToken",
        "adminToken",
        "admin_token",
        "admin_access_token",
      ];

  for (const storageName of ["localStorage", "sessionStorage"]) {
    let storage;
    try {
      storage = window?.[storageName];
    } catch {
      storage = null;
    }
    if (!storage) continue;

    for (const key of keys) {
      try {
        const token = normalizeToken(storage.getItem(key));
        if (token) return token;
      } catch {
        /* Storage may be unavailable in private browsing. */
      }
    }
  }

  return null;
};

const getAuthHeaders = (role = "seller") => {
  const token = getProductUnitToken(role);
  if (!token) {
    const roleLabel = role === "super_admin" ? "Super-admin" : role === "admin" ? "Admin" : "Seller";
    const error = new Error(`${roleLabel} authentication token is missing. Please login again.`);
    error.code = `${role.toUpperCase()}_TOKEN_MISSING`;
    error.status = 401;
    error.authError = true;
    throw error;
  }
  return { Authorization: `Bearer ${token}` };
};

/* =========================================================
   URL + HTTP HELPERS
========================================================= */

const buildUrl = (path = "", role = "seller") => {
  const cleanPath = String(path).replace(/^\/+/, "");
  const apiUrl =
    role === "admin"
      ? `${API_BASE_URL}/api/admin`
      : role === "super_admin"
      ? `${API_BASE_URL}/api/super-admin`
      : SELLER_API_URL;
  if (!cleanPath) return apiUrl;
  return `${apiUrl}/${cleanPath}`;
};

const requireProductId = (productId) => {
  if (isMissing(productId)) {
    const error = new Error("Product ID is required.");
    error.code = "PRODUCT_ID_REQUIRED";
    error.status = 400;
    throw error;
  }
  return String(productId).trim();
};

const requireMediaId = (mediaId) => {
  if (isMissing(mediaId)) {
    const error = new Error("Media ID is required.");
    error.code = "MEDIA_ID_REQUIRED";
    error.status = 400;
    throw error;
  }
  return String(mediaId).trim();
};

const requireVariantId = (variantId) => {
  if (isMissing(variantId)) {
    const error = new Error("Variant ID is required.");
    error.code = "VARIANT_ID_REQUIRED";
    error.status = 400;
    throw error;
  }
  return String(variantId).trim();
};

const requireStepId = (stepId) => {
  if (isMissing(stepId)) {
    const error = new Error("Usage step ID is required.");
    error.code = "USAGE_STEP_ID_REQUIRED";
    error.status = 400;
    throw error;
  }
  return String(stepId).trim();
};

/* ✅ NEW: unit ID */
const requireUnitId = (unitId) => {
  if (isMissing(unitId)) {
    const error = new Error("Unit ID is required.");
    error.code = "UNIT_ID_REQUIRED";
    error.status = 400;
    throw error;
  }
  return String(unitId).trim();
};

const parseResponse = async (response, { role = "seller" } = {}) => {
  let result = null;

  if (response.status === 204) {
    if (!response.ok) {
      const error = new Error(`Request failed with status ${response.status}.`);
      error.status = response.status;
      throw error;
    }
    return null;
  }

  const contentType = response.headers.get("content-type") || "";
  if (contentType.toLowerCase().includes("application/json")) {
    try { result = await response.json(); } catch { result = null; }
  } else {
    try {
      const text = await response.text();
      result = text ? { message: text } : null;
    } catch { result = null; }
  }

  if (!response.ok) {
    const message =
      result?.message ||
      result?.error ||
      result?.errors?.[0]?.message ||
      result?.data?.message ||
      `Request failed with status ${response.status}.`;
    const error = new Error(message);
    error.status = response.status;
    error.code = result?.code || result?.errorCode || null;
    /* ✅ FIX: attach field from error body */
    error.field = result?.field || null;
    error.details = result?.details || null;
    error.response = result;
    if (response.status === 401 && role === "seller") {
      error.authError = true;
      clearStoredSellerToken();
    }
    if (response.status === 403) error.authError = true;
    throw error;
  }
  return result;
};

/* ✅ NEW: timeout + abort combo */
const combineSignalWithTimeout = (externalSignal) => {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => {
    try {
      controller.abort(new DOMException("Request timed out.", "TimeoutError"));
    } catch { /* older browsers */ }
  }, REQUEST_TIMEOUT_MS);

  let externalHandler = null;

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
    } else {
      externalHandler = () => controller.abort(externalSignal.reason);
      externalSignal.addEventListener("abort", externalHandler, { once: true });
    }
  }

  const cleanup = () => {
    clearTimeout(timeoutId);
    if (externalSignal && externalHandler) {
      externalSignal.removeEventListener("abort", externalHandler);
    }
  };

  return { signal: controller.signal, cleanup };
};

const jsonRequest = async (
  path,
  { method = "GET", body, signal, role = "seller" } = {}
) => {
  const headers = {
    ...getAuthHeaders(role),
    Accept: "application/json",
    "Content-Type": "application/json",
  };
  const options = { method, headers };
  if (body !== undefined && body !== null && method !== "GET" && method !== "HEAD") {
    options.body = JSON.stringify(body);
  }
  const { signal: composedSignal, cleanup } = combineSignalWithTimeout(signal);
  options.signal = composedSignal;

  let response;
  try {
    response = await axiosRequest(buildUrl(path, role), options);
  } catch (error) {
    cleanup();
    if (error?.name === "AbortError") throw error;
    if (error?.name === "TimeoutError") {
      const timeoutErr = new Error("Request timed out. Please try again.");
      timeoutErr.code = "REQUEST_TIMEOUT";
      timeoutErr.status = 408;
      throw timeoutErr;
    }
    const networkError = new Error("Unable to connect to the seller API.");
    networkError.code = "NETWORK_ERROR";
    networkError.originalError = error;
    throw networkError;
  }
  try {
    return await parseResponse(response, { role });
  } finally {
    cleanup();
  }
};

const formDataRequest = async (path, { method = "POST", body, signal } = {}) => {
  if (!(body instanceof FormData)) throw new Error("This request requires FormData.");
  const headers = { ...getAuthHeaders(), Accept: "application/json" };
  const { signal: composedSignal, cleanup } = combineSignalWithTimeout(signal);

  let response;
  try {
    response = await axiosRequest(buildUrl(path), {
      method,
      headers,
      body,
      signal: composedSignal,
    });
  } catch (error) {
    cleanup();
    if (error?.name === "AbortError") throw error;
    if (error?.name === "TimeoutError") {
      const timeoutErr = new Error("Request timed out. Please try again.");
      timeoutErr.code = "REQUEST_TIMEOUT";
      timeoutErr.status = 408;
      throw timeoutErr;
    }
    const networkError = new Error("Unable to connect to the seller API.");
    networkError.code = "NETWORK_ERROR";
    networkError.originalError = error;
    throw networkError;
  }
  try {
    return await parseResponse(response);
  } finally {
    cleanup();
  }
};

const buildQueryString = (params = {}) => {
  const sp = new URLSearchParams();
  if (!params || typeof params !== "object" || Array.isArray(params)) return "";
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === "") return;
    if (Array.isArray(value)) {
      value.forEach((item) => {
        if (item !== undefined && item !== null && item !== "") sp.append(key, String(item));
      });
      return;
    }
    sp.set(key, String(value));
  });
  return sp.toString();
};

/* =========================================================
   PRODUCT CRUD
========================================================= */

export const createProduct = async (productData, options = {}) => {
  const submit = Boolean(options.submit === true);
  const validated = validateProductPayload(productData, { submit, isUpdate: false });
  const query = submit ? "?submit=true" : "";
  return jsonRequest(`/products${query}`, { method: "POST", body: validated, signal: options.signal });
};

export const createProductsBulk = async (productsArray, options = {}) => {
  if (!Array.isArray(productsArray) || productsArray.length === 0) {
    throw new Error("createProductsBulk requires a non-empty array of products.");
  }
  const submit = Boolean(options.submit === true);
  const validated = productsArray.map((item) =>
    validateProductPayload(item, { submit, isUpdate: false })
  );
  return jsonRequest("/products/bulk", {
    method: "POST",
    body: validated,
    signal: options.signal,
  });
};

export const getProducts = async (params = {}, options = {}) => {
  const query = buildQueryString(params);
  return jsonRequest(query ? `/products?${query}` : "/products", { method: "GET", signal: options.signal });
};

export const getProduct = async (productId, options = {}) => {
  const id = requireProductId(productId);
  return jsonRequest(`/products/${encodeURIComponent(id)}`, { method: "GET", signal: options.signal });
};

export const updateProduct = async (productId, productData, options = {}) => {
  const id = requireProductId(productId);
  const submit = Boolean(options.submit === true);
  const validated = validateProductPayload(productData, { submit, isUpdate: true });
  const query = submit ? "?submit=true" : "";
  return jsonRequest(`/products/${encodeURIComponent(id)}${query}`, {
    method: "PUT", body: validated, signal: options.signal,
  });
};

export const patchProduct = async (productId, productData, options = {}) => {
  const id = requireProductId(productId);
  const submit = Boolean(options.submit === true);
  const validated = validateProductPayload(productData, { submit, isUpdate: true });
  const query = submit ? "?submit=true" : "";
  return jsonRequest(`/products/${encodeURIComponent(id)}${query}`, {
    method: "PATCH", body: validated, signal: options.signal,
  });
};

export const deleteProduct = async (productId, options = {}) => {
  const id = requireProductId(productId);
  return jsonRequest(`/products/${encodeURIComponent(id)}`, { method: "DELETE", signal: options.signal });
};

/* =========================================================
   DRAFTS
========================================================= */

export const createProductDraft = async (productData, options = {}) => {
  const validated = validateProductPayload(productData, { submit: false, isUpdate: false });
  return jsonRequest("/products/drafts", { method: "POST", body: validated, signal: options.signal });
};

export const getProductDrafts = async (params = {}, options = {}) => {
  const query = buildQueryString(params);
  return jsonRequest(query ? `/products/drafts?${query}` : "/products/drafts", {
    method: "GET", signal: options.signal,
  });
};

export const getProductDraft = async (productId, options = {}) => {
  const id = requireProductId(productId);
  return jsonRequest(`/products/drafts/${encodeURIComponent(id)}`, { method: "GET", signal: options.signal });
};

export const updateProductDraft = async (productId, productData, options = {}) => {
  const id = requireProductId(productId);
  const validated = validateProductPayload(productData, { submit: false, isUpdate: true });
  return jsonRequest(`/products/drafts/${encodeURIComponent(id)}`, {
    method: "PUT", body: validated, signal: options.signal,
  });
};

export const deleteProductDraft = async (productId, options = {}) => {
  const id = requireProductId(productId);
  return jsonRequest(`/products/drafts/${encodeURIComponent(id)}`, {
    method: "DELETE", signal: options.signal,
  });
};

export const submitProductDraft = async (productId, productData = {}, options = {}) => {
  const id = requireProductId(productId);
  let body;
  if (productData && Object.keys(productData).length > 0) {
    body = validateProductPayload(productData, { submit: false, isUpdate: true });
  }
  return jsonRequest(`/products/drafts/${encodeURIComponent(id)}/submit`, {
    method: "POST", body, signal: options.signal,
  });
};

/* ✅ NEW: alias matching backend wording */
export const submitProduct = submitProductDraft;

/* =========================================================
   MEDIA
========================================================= */

export const addProductMedia = async (productId, formData, options = {}) => {
  const id = requireProductId(productId);
  return formDataRequest(`/products/${encodeURIComponent(id)}/media`, {
    method: "POST", body: formData, signal: options.signal,
  });
};

export const addProductVideo = async (productId, formData, options = {}) => {
  const id = requireProductId(productId);
  return formDataRequest(`/products/${encodeURIComponent(id)}/media/video`, {
    method: "POST", body: formData, signal: options.signal,
  });
};

export const getProductMedia = async (productId, options = {}) => {
  const id = requireProductId(productId);
  return jsonRequest(`/products/${encodeURIComponent(id)}/media`, {
    method: "GET", signal: options.signal,
  });
};

export const updateProductMedia = async (productId, mediaId, mediaData, options = {}) => {
  const pid = requireProductId(productId);
  const mid = requireMediaId(mediaId);
  const path = `/products/${encodeURIComponent(pid)}/media/${encodeURIComponent(mid)}`;

  if (mediaData instanceof FormData) {
    return formDataRequest(path, { method: "PUT", body: mediaData, signal: options.signal });
  }
  const validated = validateSingleMedia(mediaData, 0);
  return jsonRequest(path, { method: "PUT", body: validated, signal: options.signal });
};

export const deleteProductMedia = async (productId, mediaId, options = {}) => {
  const pid = requireProductId(productId);
  const mid = requireMediaId(mediaId);
  return jsonRequest(
    `/products/${encodeURIComponent(pid)}/media/${encodeURIComponent(mid)}`,
    { method: "DELETE", signal: options.signal }
  );
};

/* =========================================================
   VARIANTS
========================================================= */

export const saveProductVariants = async (productId, variants, options = {}) => {
  const id = requireProductId(productId);
  if (!Array.isArray(variants)) fail("variants must be an array.", "variants", "INVALID_ARRAY");
  const imageFiles = [];
  const imageIndexes = new Map();
  const variantsWithoutFiles = variants.map((variant, index) => {
    if (!isPlainObject(variant)) return variant;
    const { imageFile, ...payload } = variant;
    if (imageFile === undefined || imageFile === null) return payload;
    if (typeof File === "undefined" || !(imageFile instanceof File)) {
      fail(`variants[${index}].imageFile must be a selected image file.`, `variants[${index}].imageFile`, "INVALID_VARIANT_IMAGE_FILE");
    }
    if (payload.image) delete payload.image;
    imageIndexes.set(index, imageFiles.length);
    imageFiles.push(imageFile);
    return payload;
  });
  if (imageFiles.length > 10) {
    fail("You can upload at most 10 variant images in one save.", "variants", "VARIANT_IMAGE_COUNT_EXCEEDED");
  }
  const totalImageBytes = imageFiles.reduce((total, file) => total + file.size, 0);
  if (totalImageBytes > 25 * 1024 * 1024) {
    fail("Variant image uploads must total 25 MB or less per save.", "variants", "VARIANT_IMAGE_TOTAL_SIZE_EXCEEDED");
  }
  const validated = validateVariantArray(variantsWithoutFiles).map((variant, index) => (
    imageIndexes.has(index)
      ? { ...variant, imageIndex: imageIndexes.get(index) }
      : variant
  ));
  const path = `/products/${encodeURIComponent(id)}/variants`;
  if (imageFiles.length > 0) {
    const body = new FormData();
    body.append("variants", JSON.stringify(validated));
    imageFiles.forEach((file) => body.append("images", file, file.name));
    return formDataRequest(path, {
      method: "POST", body, signal: options.signal,
    });
  }
  return jsonRequest(path, {
    method: "POST", body: { variants: validated }, signal: options.signal,
  });
};

export const getProductVariants = async (productId, options = {}) => {
  const id = requireProductId(productId);
  return jsonRequest(`/products/${encodeURIComponent(id)}/variants`, {
    method: "GET", signal: options.signal,
  });
};

export const deleteProductVariant = async (productId, variantId, options = {}) => {
  const pid = requireProductId(productId);
  const vid = requireVariantId(variantId);
  return jsonRequest(
    `/products/${encodeURIComponent(pid)}/variants/${encodeURIComponent(vid)}`,
    { method: "DELETE", signal: options.signal }
  );
};

/* =========================================================
   SPECIFICATIONS
========================================================= */

export const saveProductSpecifications = async (productId, specifications, options = {}) => {
  const id = requireProductId(productId);
  const validated = validateSpecificationArray(specifications);
  return jsonRequest(`/products/${encodeURIComponent(id)}/specifications`, {
    method: "POST", body: { specifications: validated }, signal: options.signal,
  });
};

export const getProductSpecifications = async (productId, options = {}) => {
  const id = requireProductId(productId);
  return jsonRequest(`/products/${encodeURIComponent(id)}/specifications`, {
    method: "GET", signal: options.signal,
  });
};

/* =========================================================
   DETAILS
========================================================= */

export const saveProductDetails = async (productId, details, options = {}) => {
  const id = requireProductId(productId);
  const validated = validateDetailPayload(details);
  return jsonRequest(`/products/${encodeURIComponent(id)}/details`, {
    method: "POST", body: validated, signal: options.signal,
  });
};

export const getProductDetails = async (productId, options = {}) => {
  const id = requireProductId(productId);
  return jsonRequest(`/products/${encodeURIComponent(id)}/details`, {
    method: "GET", signal: options.signal,
  });
};

/* =========================================================
   USAGE STEPS
========================================================= */

export const saveProductUsageSteps = async (productId, usageSteps, options = {}) => {
  const id = requireProductId(productId);
  const validated = validateUsageStepArray(usageSteps);
  return jsonRequest(`/products/${encodeURIComponent(id)}/usage-steps`, {
    method: "POST", body: { usageSteps: validated }, signal: options.signal,
  });
};

export const getProductUsageSteps = async (productId, options = {}) => {
  const id = requireProductId(productId);
  return jsonRequest(`/products/${encodeURIComponent(id)}/usage-steps`, {
    method: "GET", signal: options.signal,
  });
};

export const deleteProductUsageStep = async (productId, stepId, options = {}) => {
  const pid = requireProductId(productId);
  const sid = requireStepId(stepId);
  return jsonRequest(
    `/products/${encodeURIComponent(pid)}/usage-steps/${encodeURIComponent(sid)}`,
    { method: "DELETE", signal: options.signal }
  );
};

/* =========================================================
   NUTRITION
========================================================= */

export const saveProductNutrition = async (productId, nutrition, options = {}) => {
  const id = requireProductId(productId);
  const validated = validateNutritionPayload(nutrition);
  return jsonRequest(`/products/${encodeURIComponent(id)}/nutrition`, {
    method: "POST", body: validated, signal: options.signal,
  });
};

export const getProductNutrition = async (productId, options = {}) => {
  const id = requireProductId(productId);
  return jsonRequest(`/products/${encodeURIComponent(id)}/nutrition`, {
    method: "GET", signal: options.signal,
  });
};

/* =========================================================
   SHIPPING
========================================================= */

export const saveProductShipping = async (productId, shipping, options = {}) => {
  const id = requireProductId(productId);
  const validated = validateShippingPayload(shipping);
  return jsonRequest(`/products/${encodeURIComponent(id)}/shipping`, {
    method: "POST", body: validated, signal: options.signal,
  });
};

export const getProductShipping = async (productId, options = {}) => {
  const id = requireProductId(productId);
  return jsonRequest(`/products/${encodeURIComponent(id)}/shipping`, {
    method: "GET", signal: options.signal,
  });
};

export const disableProductShipping = async (productId, options = {}) => {
  const id = requireProductId(productId);
  return jsonRequest(`/products/${encodeURIComponent(id)}/shipping`, {
    method: "POST",
    body: {
      shippingCharge: 0,
      shippingAvailable: false,
      freeShipping: false,
      codAvailable: false,
      autoIncreaseShipDate: false,
    },
    signal: options.signal,
  });
};

/* =========================================================
   OFFER
========================================================= */

export const saveProductOffer = async (productId, offer, options = {}) => {
  const id = requireProductId(productId);
  const validated = validateOfferPayload(offer);
  return jsonRequest(`/products/${encodeURIComponent(id)}/offer`, {
    method: "PUT", body: validated, signal: options.signal,
  });
};

export const getProductOffer = async (productId, options = {}) => {
  const id = requireProductId(productId);
  return jsonRequest(`/products/${encodeURIComponent(id)}/offer`, {
    method: "GET", signal: options.signal,
  });
};

export const deleteProductOffer = async (productId, options = {}) => {
  const id = requireProductId(productId);
  return jsonRequest(`/products/${encodeURIComponent(id)}/offer`, {
    method: "DELETE", signal: options.signal,
  });
};

/* =========================================================
   COUPON
========================================================= */

export const saveProductCoupon = async (productId, coupon, options = {}) => {
  const id = requireProductId(productId);
  const validated = validateCouponPayload(coupon);
  return jsonRequest(`/products/${encodeURIComponent(id)}/coupon`, {
    method: "PUT", body: validated, signal: options.signal,
  });
};

export const getProductCoupon = async (productId, options = {}) => {
  const id = requireProductId(productId);
  return jsonRequest(`/products/${encodeURIComponent(id)}/coupon`, {
    method: "GET", signal: options.signal,
  });
};

export const deleteProductCoupon = async (productId, options = {}) => {
  const id = requireProductId(productId);
  return jsonRequest(`/products/${encodeURIComponent(id)}/coupon`, {
    method: "DELETE", signal: options.signal,
  });
};

/* =========================================================
   REWARD
========================================================= */

export const saveProductReward = async (productId, reward, options = {}) => {
  const id = requireProductId(productId);
  const validated = validateRewardPayload(reward);
  return jsonRequest(`/products/${encodeURIComponent(id)}/reward`, {
    method: "POST", body: validated, signal: options.signal,
  });
};

export const getProductReward = async (productId, options = {}) => {
  const id = requireProductId(productId);
  return jsonRequest(`/products/${encodeURIComponent(id)}/reward`, {
    method: "GET", signal: options.signal,
  });
};

export const deleteProductReward = async (productId, options = {}) => {
  const id = requireProductId(productId);
  return jsonRequest(`/products/${encodeURIComponent(id)}/reward`, {
    method: "DELETE", signal: options.signal,
  });
};

/* =========================================================
   RETURN POLICY
========================================================= */

export const saveProductReturnPolicy = async (productId, returnPolicy, options = {}) => {
  const id = requireProductId(productId);
  const validated = validateReturnPolicyPayload(returnPolicy);
  return jsonRequest(`/products/${encodeURIComponent(id)}/return-policy`, {
    method: "POST", body: validated, signal: options.signal,
  });
};

export const getProductReturnPolicy = async (productId, options = {}) => {
  const id = requireProductId(productId);
  return jsonRequest(`/products/${encodeURIComponent(id)}/return-policy`, {
    method: "GET", signal: options.signal,
  });
};

export const deleteProductReturnPolicy = async (productId, options = {}) => {
  const id = requireProductId(productId);
  return jsonRequest(`/products/${encodeURIComponent(id)}/return-policy`, {
    method: "DELETE", signal: options.signal,
  });
};

/* =========================================================
   WARRANTY
========================================================= */

export const saveProductWarranty = async (productId, warranty, options = {}) => {
  const id = requireProductId(productId);
  const validated = validateWarrantyPayload(warranty);
  return jsonRequest(`/products/${encodeURIComponent(id)}/warranty`, {
    method: "POST", body: validated, signal: options.signal,
  });
};

export const getProductWarranty = async (productId, options = {}) => {
  const id = requireProductId(productId);
  return jsonRequest(`/products/${encodeURIComponent(id)}/warranty`, {
    method: "GET", signal: options.signal,
  });
};

export const deleteProductWarranty = async (productId, options = {}) => {
  const id = requireProductId(productId);
  return jsonRequest(`/products/${encodeURIComponent(id)}/warranty`, {
    method: "DELETE", signal: options.signal,
  });
};

/* =========================================================
   COMPLIANCE
========================================================= */

export const saveProductCompliance = async (productId, compliance, options = {}) => {
  const id = requireProductId(productId);
  const validated = validateCompliancePayload(compliance);
  return jsonRequest(`/products/${encodeURIComponent(id)}/compliance`, {
    method: "POST", body: validated, signal: options.signal,
  });
};

export const getProductCompliance = async (productId, options = {}) => {
  const id = requireProductId(productId);
  return jsonRequest(`/products/${encodeURIComponent(id)}/compliance`, {
    method: "GET", signal: options.signal,
  });
};

export const deleteProductCompliance = async (productId, options = {}) => {
  const id = requireProductId(productId);
  return jsonRequest(`/products/${encodeURIComponent(id)}/compliance`, {
    method: "DELETE", signal: options.signal,
  });
};

/* =========================================================
   PRODUCT UNITS
========================================================= */

export const getProductUnits = async (options = {}) => {
  return jsonRequest("/product-units", {
    method: "GET",
    signal: options.signal,
    role: options.role,
  });
};

/* ✅ NEW */
export const getProductUnitById = async (unitId, options = {}) => {
  const id = requireUnitId(unitId);
  return jsonRequest(`/product-units/${encodeURIComponent(id)}`, {
    method: "GET", signal: options.signal, role: options.role,
  });
};

export const createProductUnit = async (unitData, options = {}) => {
  const validated = validateUnitPayload(unitData);
  return jsonRequest("/product-units", {
    method: "POST", body: validated, signal: options.signal, role: options.role,
  });
};

/* ✅ NEW */
export const updateProductUnit = async (unitId, unitData, options = {}) => {
  const id = requireUnitId(unitId);
  const validated = validateUnitPayload(unitData);
  return jsonRequest(`/product-units/${encodeURIComponent(id)}`, {
    method: "PUT", body: validated, signal: options.signal, role: options.role,
  });
};

/* ✅ NEW */
export const patchProductUnit = async (unitId, unitData, options = {}) => {
  const id = requireUnitId(unitId);
  const validated = validateUpdateUnitPayload(unitData);
  return jsonRequest(`/product-units/${encodeURIComponent(id)}`, {
    method: "PATCH", body: validated, signal: options.signal, role: options.role,
  });
};

/* ✅ NEW */
export const deleteProductUnit = async (unitId, options = {}) => {
  const id = requireUnitId(unitId);
  return jsonRequest(`/product-units/${encodeURIComponent(id)}`, {
    method: "DELETE", signal: options.signal, role: options.role,
  });
};

/* ✅ NEW */
export const reactivateProductUnit = async (unitId, options = {}) => {
  const id = requireUnitId(unitId);
  return jsonRequest(`/product-units/${encodeURIComponent(id)}/reactivate`, {
    method: "POST", signal: options.signal, role: options.role,
  });
};

/* =========================================================
   AUTH DEBUG
========================================================= */

const getAuthStatus = () => {
  const token = getSellerToken();
  return {
    authenticated: Boolean(token),
    tokenLength: token ? token.length : 0,
    primaryStorageKey: PRIMARY_TOKEN_STORAGE_KEY,
    apiBaseUrl: API_BASE_URL,
    sellerApiUrl: SELLER_API_URL,
  };
};

/* ✅ FIX: filter sensitive fields before returning */
const getStoredSeller = () => {
  if (!hasWindow()) return null;
  const keys = [
    "sjr_crownia_seller", "sellerUser", "seller_user",
    "currentSeller", "current_seller",
  ];
  for (const key of keys) {
    try {
      const raw = window.localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        const safe = {};
        for (const k of SAFE_SELLER_OBJECT_KEYS) {
          if (k in parsed) safe[k] = parsed[k];
        }
        return safe;
      }
    } catch { /* continue */ }
  }
  return null;
};

const clearAuthState = clearStoredSellerToken;

/* =========================================================
   DEFAULT EXPORT
========================================================= */

const productApi = {
  getAuthStatus,
  getStoredSeller,
  clearAuthState,

  createProduct,
  createProductsBulk,
  getProducts,
  getProduct,
  updateProduct,
  patchProduct,
  deleteProduct,

  createProductDraft, getProductDrafts, getProductDraft,
  updateProductDraft, deleteProductDraft, submitProductDraft, submitProduct,

  addProductMedia, addProductVideo, getProductMedia,
  updateProductMedia, deleteProductMedia,

  saveProductVariants, getProductVariants, deleteProductVariant,

  saveProductSpecifications, getProductSpecifications,

  saveProductDetails, getProductDetails,

  saveProductUsageSteps, getProductUsageSteps, deleteProductUsageStep,

  saveProductNutrition, getProductNutrition,

  saveProductShipping, getProductShipping, disableProductShipping,

  saveProductOffer, getProductOffer, deleteProductOffer,

  saveProductCoupon, getProductCoupon, deleteProductCoupon,

  saveProductReward, getProductReward, deleteProductReward,

  saveProductReturnPolicy, getProductReturnPolicy, deleteProductReturnPolicy,

  saveProductWarranty, getProductWarranty, deleteProductWarranty,

  saveProductCompliance, getProductCompliance, deleteProductCompliance,

  getProductUnits, getProductUnitById, createProductUnit,
  updateProductUnit, patchProductUnit, deleteProductUnit,
  reactivateProductUnit,
};

export {
  API_BASE_URL,
  SELLER_API_URL,
  REQUEST_TIMEOUT_MS,
  getSellerToken,
  getAuthHeaders,
  buildUrl,
  parseResponse,
  buildQueryString,
  clearStoredSellerToken,
  clearAuthState,
  getAuthStatus,
  getStoredSeller,
  ProductValidationError,
  LIMITS,
  PRODUCT_TYPES,
  PRODUCT_STATUSES,
  MEDIA_TYPES,
  OFFER_TYPES,
  VEG_TYPES,
  VARIANT_STATUSES,
  DETAIL_FIELDS,
  DETAIL_TEXT_FIELDS,
  DETAIL_ARRAY_FIELDS,
  validateProductPayload,
  validateSingleMedia,
  validateMediaArray,
  validateVariantPayload,
  validateVariantArray,
  validateSpecificationPayload,
  validateSpecificationArray,
  validateDetailPayload,
  validateUsageStepPayload,
  validateUsageStepArray,
  validateNutritionPayload,
  validateShippingPayload,
  validateOfferPayload,
  validateCouponPayload,
  validateRewardPayload,
  validateReturnPolicyPayload,
  validateWarrantyPayload,
  validateCompliancePayload,
  validateUnitPayload,
  validateUpdateUnitPayload,
  normalizeWeightValue,
};

export default productApi;