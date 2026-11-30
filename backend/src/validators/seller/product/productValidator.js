"use strict";

/* =========================================================
   SJR CROWNIA
   PRODUCT VALIDATOR

   FILE:
   src/validators/seller/product/productValidator.js

   FIXES IN THIS VERSION
   ---------------------------------------------------------
   - DATE CONFLICT FIX: flat vs nested dates compared as
     calendar dates (YYYY-MM-DD).
   - DATE NORMALIZATION: all date fields normalized to
     date-only (YYYY-MM-DD).
   - FALLBACK FIX: flat "" / null no longer blocks the nested
     value (pricing.*, inventory.*, dates.*).
   - Default lowStockAlert is capped at stockQuantity.
   - Child-section unflatten (nutrition / details) kept.
   - `warranty` boolean is normalized to `{ available }`.
   - `warranty.normalized` from the central validator is
     propagated back into the payload.
   - `manufacturingDate` / `expiryDate` removed from the
     nested `nutrition` whitelist (no longer on the model).
   - ✅ `description` removed from DRAFT_REQUIRED_FIELDS.
   - Control-character rejection added for text fields.
   - `discountPercent` consistency check added.
   - Recursion depth guard added.
   - ✅ Numeric flat/nested conflict comparison normalized.
   - ✅ `details` accepts array OR object.
========================================================= */

/* =========================================================
   DEPENDENCIES
========================================================= */

const {
  validateWarrantyPayload,
} = require("./productWarrantyValidator");

/* =========================================================
   CANONICAL PRODUCT TYPES
========================================================= */

const PRODUCT_TYPES = Object.freeze([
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
   FOOD PRODUCT TYPES (FSSAI COMPLIANCE REQUIRED)
========================================================= */

const FOOD_PRODUCT_TYPES = Object.freeze(["FOOD_DAIRY"]);

/* =========================================================
   CURRENCY - INDIA ONLY
========================================================= */

const DEFAULT_CURRENCY = "INR";
const ALLOWED_CURRENCIES = Object.freeze(["INR"]);

/* =========================================================
   REQUIRED FIELDS (*)
========================================================= */

const REQUIRED_FIELDS = Object.freeze([
  "name",
  "productType",
  "categoryId",
  "price",
  "stockQuantity",
  "description",
]);

/* ✅ FIX: `description` removed — its rule has
   `draftRequired: false`, so it must NOT be listed here. */
const DRAFT_REQUIRED_FIELDS = Object.freeze([
  "name",
  "productType",
  "categoryId",
  "price",
  "stockQuantity",
]);

/* =========================================================
   REQUIRED FIELD RULES
========================================================= */

const REQUIRED_FIELD_RULES = Object.freeze({
  name: { type: "string", min: 2, max: 180, required: true },

  productType: {
    type: "enum",
    values: PRODUCT_TYPES,
    min: 2,
    max: 40,
    required: true,
  },

  categoryId: { type: "uuid-v4", required: true },

  price: {
    type: "number",
    min: 0.01,
    max: 9999999999.99,
    decimalPlaces: 2,
    required: true,
    aliases: ["pricing.price"],
  },

  stockQuantity: {
    type: "integer",
    min: 0,
    max: 1000000000,
    required: true,
    aliases: ["inventory.stock"],
  },

  description: {
    type: "string",
    min: 20,
    max: 10000,
    required: true,
    draftRequired: false,
  },
});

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

/* =========================================================
   LIMITS
========================================================= */

const LIMITS = Object.freeze({
  NAME_MIN: 2,
  NAME_MAX: 180,

  PRODUCT_TYPE_MIN: 2,
  PRODUCT_TYPE_MAX: 40,

  CATEGORY_ID_LENGTH: 36,

  PRICE_MIN: 0.01,
  PRICE_MAX: 9999999999.99,

  OLD_PRICE_MIN: 0.01,
  OLD_PRICE_MAX: 9999999999.99,

  DISCOUNT_MIN: 0,
  DISCOUNT_MAX: 100,

  TAX_MIN: 0,
  TAX_MAX: 100,

  CURRENCY_MIN: 3,
  CURRENCY_MAX: 10,

  STOCK_MIN: 0,
  STOCK_MAX: 1000000000,

  LOW_STOCK_MIN: 0,
  LOW_STOCK_MAX: 1000000000,

  MINIMUM_ORDER_MIN: 1,
  MINIMUM_ORDER_MAX: 10,

  UNIT_MIN: 1,
  UNIT_MAX: 40,

  SKU_MIN: 2,
  SKU_MAX: 100,

  BADGE_MIN: 2,
  BADGE_MAX: 60,

  SHORT_DESCRIPTION_MIN: 5,
  SHORT_DESCRIPTION_MAX: 500,

  DESCRIPTION_MIN: 20,
  DESCRIPTION_MAX: 10000,

  BRAND_MIN: 2,
  BRAND_MAX: 120,

  COUNTRY_MIN: 2,
  COUNTRY_MAX: 100,

  MANUFACTURER_MIN: 2,
  MANUFACTURER_MAX: 180,

  BATCH_NUMBER_MIN: 1,
  BATCH_NUMBER_MAX: 100,

  FSSAI_LICENSE_MIN: 5,
  FSSAI_LICENSE_MAX: 100,

  HSN_MIN: 4,
  HSN_MAX: 20,

  SLUG_MIN: 2,
  SLUG_MAX: 220,

  WEIGHT_MIN: 0,
  WEIGHT_MAX: 9999999.999,

  DIMENSION_MIN: 0,
  DIMENSION_MAX: 999999.99,

  WARRANTY_DAYS_MIN: 0,
  WARRANTY_DAYS_MAX: 3650,

  IMAGE_URL_MAX: 500,
  IMAGES_MAX_COUNT: 20,

  META_TITLE_MIN: 5,
  META_TITLE_MAX: 180,

  META_DESCRIPTION_MIN: 10,
  META_DESCRIPTION_MAX: 320,

  META_KEYWORDS_MAX_COUNT: 30,
  META_KEYWORD_MIN: 2,
  META_KEYWORD_MAX: 50,

  REJECTION_REASON_MIN: 5,
  REJECTION_REASON_MAX: 2000,

  TAG_MAX_COUNT: 20,
  TAG_MIN: 1,
  TAG_MAX: 40,

  MONEY_DECIMAL_PLACES: 2,
  PERCENT_DECIMAL_PLACES: 2,

  DATE_LENGTH_MAX: 100,

  MEDIA_MAX_COUNT: 16,
  SPECIFICATION_MAX_COUNT: 100,

  /* ✅ Recursion guard */
  MAX_NESTED_DEPTH: 10,
});

/* =========================================================
   DEFAULTS
========================================================= */

const DEFAULTS = Object.freeze({
  UNIT: "PCS",
  LOW_STOCK_ALERT: 5,
  MINIMUM_ORDER_QTY: 1,
  CURRENCY: DEFAULT_CURRENCY,
});

/* =========================================================
   CONTROL CHARACTERS
   ---------------------------------------------------------
   Excludes \t, \n, \r (collapsed by normalizers).
========================================================= */

const CONTROL_CHARACTER_PATTERN =
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

/* =========================================================
   FORBIDDEN / SERVER-CONTROLLED FIELDS
========================================================= */

const FRONTEND_CONTROLLED_FIELDS = Object.freeze([
  "sellerId",
  "seller_id",
  "seller",
  "sellerInfo",
  "seller_info",
  "id",
  "productId",
  "createdBy",
  "updatedBy",
  "createdAt",
  "updatedAt",
  "deletedAt",
  "status",
  "publishedAt",
  "viewCount",
  "soldCount",
  "isFeatured",
  "rejectionReason",
  "isDraft",
]);

const FRONTEND_CONTROLLED_FIELD_SET = new Set(FRONTEND_CONTROLLED_FIELDS);

/* =========================================================
   DATE FIELD NAMES
========================================================= */

const DATE_FIELDS = Object.freeze([
  "manufacturingDate",
  "expiryDate",
]);

/* =========================================================
   NUMERIC FIELDS (flat + nested) — used by conflict validator
========================================================= */

const NUMERIC_CONFLICT_FIELDS = Object.freeze([
  ["price", "pricing.price"],
  ["oldPrice", "pricing.oldPrice"],
  ["discountPercent", "pricing.discountPercent"],
  ["taxPercent", "pricing.taxPercent"],
  ["taxPercent", "pricing.gstPercent"],
  ["stockQuantity", "inventory.stock"],
  ["lowStockAlert", "inventory.lowStockAlert"],
  ["minimumOrderQty", "inventory.minimumOrderQty"],
  ["minimumOrderQty", "inventory.minOrderQty"],
]);

/* =========================================================
   CHILD-SECTION UNFLATTEN MAP
========================================================= */

const CHILD_FIELD_UNFLATTEN_MAP = Object.freeze({
  /* --- nutrition --- */
  vegType: { parent: "nutrition", target: "vegType" },
  ingredients: { parent: "nutrition", target: "ingredients" },
  allergens: { parent: "nutrition", target: "allergens" },
  nutritionData: { parent: "nutrition", target: "nutritionData" },
  servingSize: { parent: "nutrition", target: "servingSize" },
  netQuantity: { parent: "nutrition", target: "netQuantity" },
  storageInstructions: { parent: "nutrition", target: "storageInstructions" },
  fssaiLicense: { parent: "nutrition", target: "fssaiLicense" },

  /* --- details --- */
  benefits: { parent: "details", target: "benefits" },
  usage: { parent: "details", target: "usage" },
  careInstructions: { parent: "details", target: "careInstructions" },
  safetyWarning: { parent: "details", target: "safetyWarning" },
  whatsInTheBox: { parent: "details", target: "whatsInTheBox" },
  materials: { parent: "details", target: "materials" },
  importantInformation: { parent: "details", target: "importantInformation" },
  highlights: { parent: "details", target: "highlights" },
  features: { parent: "details", target: "features" },
});

/* =========================================================
   ALLOWED PRODUCT FIELDS
========================================================= */

const ALLOWED_FIELDS = Object.freeze([
  /* Main */
  "name",
  "productType",
  "categoryId",
  "subcategoryId",
  "subSubcategoryId",
  "slug",

  /* Pricing */
  "price",
  "oldPrice",
  "discountPercent",
  "taxPercent",
  "gstPercent",
  "currency",
  "pricing",

  /* Inventory */
  "stockQuantity",
  "lowStockAlert",
  "minimumOrderQty",
  "minOrderQty",
  "unit",
  "inventory",

  /* Dates */
  "dates",
  "manufacturingDate",
  "expiryDate",

  /* Information */
  "sku",
  "badge",
  "shortDescription",
  "description",
  "brand",
  "countryOfOrigin",
  "manufacturer",

  /* Traceability */
  "batchNumber",
  "fssaiLicenseNumber",
  "hsnCode",

  /* Search / SEO */
  "tags",
  "metaTitle",
  "metaDescription",
  "metaKeywords",

  /* Media */
  "thumbnail",
  "images",

  /* Logistics / Returns */
  "weightGrams",
  "lengthCm",
  "widthCm",
  "heightCm",
  "warrantyPeriodDays",
  "isReturnable",

  /* Child sections */
  "warranty",
  "variants",
  "media",
  "specifications",
  "nutrition",
  "details",
  "usageSteps",
  "shipping",
  "offer",
  "coupon",
  "reward",
  "returnPolicy",
  "compliance",

  /* Child-section unflatten SOURCE fields */
  "vegType",
  "ingredients",
  "allergens",
  "nutritionData",
  "servingSize",
  "netQuantity",
  "storageInstructions",
  "fssaiLicense",

  "benefits",
  "usage",
  "careInstructions",
  "safetyWarning",
  "whatsInTheBox",
  "materials",
  "importantInformation",
  "highlights",
  "features",
]);

const ALLOWED_FIELD_SET = new Set(ALLOWED_FIELDS);

/* =========================================================
   ALLOWED NESTED FIELDS
========================================================= */

const NESTED_ALLOWED_FIELDS = Object.freeze({
  pricing: Object.freeze([
    "price",
    "oldPrice",
    "discountPercent",
    "taxPercent",
    "gstPercent",
    "currency",
  ]),

  inventory: Object.freeze([
    "stock",
    "lowStockAlert",
    "minimumOrderQty",
    "minOrderQty",
    "unit",
  ]),

  dates: Object.freeze([
    "manufacturingDate",
    "expiryDate",
  ]),

  nutrition: Object.freeze([
    "vegType",
    "ingredients",
    "allergens",
    "nutritionData",
    "servingSize",
    "netQuantity",
    "batchNumber",
    "fssaiLicense",
    "storageInstructions",
  ]),

  details: Object.freeze([
    "benefits",
    "usage",
    "careInstructions",
    "safetyWarning",
    "whatsInTheBox",
    "materials",
    "importantInformation",
    "highlights",
    "features",

    "vegType",
    "ingredients",
    "allergens",
    "nutritionData",
    "servingSize",
    "netQuantity",
    "storageInstructions",
  ]),
});

/* =========================================================
   PROTECTED NESTED FIELDS
========================================================= */

const NESTED_PROTECTED_FIELDS = Object.freeze([
  "id",
  "productId",
  "sellerId",
  "seller",
  "sellerInfo",
  "createdBy",
  "updatedBy",
  "createdAt",
  "updatedAt",
  "deletedAt",
  "status",
]);

const NESTED_PROTECTED_FIELD_SET = new Set(NESTED_PROTECTED_FIELDS);

/* =========================================================
   DANGEROUS OBJECT KEYS
========================================================= */

const DANGEROUS_KEYS = Object.freeze([
  "__proto__",
  "constructor",
  "prototype",
]);

const DANGEROUS_KEY_SET = new Set(DANGEROUS_KEYS);

/* =========================================================
   HELPERS
========================================================= */

const isPlainObject = (value) => {
  if (value === null || typeof value !== "object") return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
};

const isObject = isPlainObject;

const hasOwn = (object, field) =>
  isPlainObject(object) &&
  Object.prototype.hasOwnProperty.call(object, field);

const hasValue = (value) =>
  value !== undefined &&
  value !== null &&
  !(typeof value === "string" && value.trim() === "");

const isNonEmptyString = (value) =>
  typeof value === "string" && value.trim().length > 0;

const hasControlCharacters = (value) =>
  typeof value === "string" && CONTROL_CHARACTER_PATTERN.test(value);

const isValidNumber = (value) =>
  typeof value === "number" &&
  Number.isFinite(value) &&
  !Number.isNaN(value);

const isValidInteger = (value) =>
  typeof value === "number" &&
  Number.isFinite(value) &&
  Number.isInteger(value);

const isWithinRange = (value, min, max) =>
  isValidNumber(value) && value >= min && value <= max;

const isIntegerWithinRange = (value, min, max) =>
  isValidInteger(value) && value >= min && value <= max;

const isValidUUIDv4 = (value) => {
  if (typeof value !== "string") return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value.trim()
  );
};

const isValidEnumValue = (value, allowed) => {
  if (typeof value !== "string") return false;
  return allowed.includes(value.trim().toUpperCase());
};

const getTrimmedString = (value) =>
  typeof value === "string" ? value.trim() : value;

/* =========================================================
   DECIMAL HELPERS
========================================================= */

const getDecimalPlaces = (value) => {
  if (!isValidNumber(value)) return 0;

  const text = String(value).toLowerCase();

  if (text.includes("e")) {
    const [coefficient, exponentText] = text.split("e");
    const exponent = Number(exponentText);
    if (!Number.isFinite(exponent)) return 0;

    const coefficientParts = coefficient.split(".");
    const coefficientDecimals =
      coefficientParts.length === 2 ? coefficientParts[1].length : 0;

    return Math.max(0, coefficientDecimals - exponent);
  }

  if (!text.includes(".")) return 0;
  return text.split(".")[1].length;
};

const hasValidDecimalPlaces = (
  value,
  maxDecimalPlaces = LIMITS.MONEY_DECIMAL_PLACES
) => {
  if (!isValidNumber(value)) return false;
  return getDecimalPlaces(value) <= maxDecimalPlaces;
};

/* =========================================================
   DATE HELPERS
========================================================= */

const parseDate = (value) => {
  if (!hasValue(value)) return null;
  if (typeof value !== "string") return null;

  const trimmed = value.trim();
  if (!trimmed) return null;

  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);

  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]);
    const day = Number(dateOnlyMatch[3]);

    const date = new Date(Date.UTC(year, month - 1, day));

    if (
      date.getUTCFullYear() !== year ||
      date.getUTCMonth() !== month - 1 ||
      date.getUTCDate() !== day
    ) {
      return null;
    }

    return date;
  }

  const isoDateTime =
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})?$/.test(
      trimmed
    );

  if (!isoDateTime) return null;

  const date = new Date(trimmed);
  if (Number.isNaN(date.getTime())) return null;

  return date;
};

const toDateOnly = (value) => {
  if (!hasValue(value) || typeof value !== "string") return null;

  const trimmed = value.trim();

  if (!parseDate(trimmed)) return null;

  return trimmed.slice(0, 10);
};

const normalizeDateForCompare = (value) => {
  if (typeof value !== "string") return value;
  const dateOnly = toDateOnly(value);
  return dateOnly !== null ? dateOnly : value.trim();
};

/* ✅ Numeric comparison normalizer for flat/nested conflict checks */
const normalizeNumericForCompare = (value) => {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const num = Number(value);
    if (Number.isFinite(num)) return num;
  }
  return value;
};

/* =========================================================
   NESTED VALUE HELPERS
========================================================= */

const getNestedValue = (object, path) => {
  if (!isPlainObject(object)) return undefined;
  if (typeof path !== "string") return undefined;

  const parts = path.split(".");
  let current = object;

  for (const part of parts) {
    if (!isPlainObject(current)) return undefined;
    if (!Object.prototype.hasOwnProperty.call(current, part)) return undefined;
    current = current[part];
  }

  return current;
};

const resolveFieldValue = (payload, field, rule) => {
  if (hasValue(payload[field])) return payload[field];

  if (Array.isArray(rule?.aliases)) {
    for (const alias of rule.aliases) {
      const value = getNestedValue(payload, alias);
      if (hasValue(value)) return value;
    }
  }

  return undefined;
};

const shouldValidateField = (payload, field, partial) => {
  if (!partial) return true;
  if (hasOwn(payload, field)) return true;

  const rule = REQUIRED_FIELD_RULES[field];

  if (Array.isArray(rule?.aliases)) {
    return rule.aliases.some((alias) => {
      const parent = alias.split(".")[0];
      return hasOwn(payload, parent);
    });
  }

  return false;
};

/* =========================================================
   DANGEROUS KEY VALIDATION
========================================================= */

const validateDangerousKeys = (value, errors, path = "", depth = 0) => {
  if (depth > LIMITS.MAX_NESTED_DEPTH) {
    errors[path || "_root"] = `Payload is nested too deeply (max ${LIMITS.MAX_NESTED_DEPTH} levels).`;
    return;
  }

  if (Array.isArray(value)) {
    value.forEach((item, index) => {
      validateDangerousKeys(
        item,
        errors,
        path ? `${path}.${index}` : String(index),
        depth + 1
      );
    });
    return;
  }

  if (!isPlainObject(value)) return;

  Object.keys(value).forEach((key) => {
    const currentPath = path ? `${path}.${key}` : key;

    if (DANGEROUS_KEY_SET.has(key)) {
      errors[currentPath] = `Field '${currentPath}' is not allowed.`;
      return;
    }

    validateDangerousKeys(value[key], errors, currentPath, depth + 1);
  });
};

/* =========================================================
   UNKNOWN FIELD VALIDATION
========================================================= */

const validateUnknownFields = (payload, errors) => {
  Object.keys(payload).forEach((field) => {
    if (ALLOWED_FIELD_SET.has(field)) return;

    if (FRONTEND_CONTROLLED_FIELD_SET.has(field)) {
      errors[field] = `Field '${field}' is server-controlled and cannot be supplied.`;
      return;
    }

    errors[field] = `Unknown product field '${field}' is not allowed.`;
  });

  return errors;
};

/* =========================================================
   NESTED OBJECT VALIDATION
========================================================= */

const validateNestedObject = (payload, objectField, errors) => {
  if (!hasOwn(payload, objectField)) return;

  const value = payload[objectField];

  if (value === null || value === undefined) return;

  /* ✅ `details` may be an array — skip object-only checks in that case */
  if (objectField === "details" && Array.isArray(value)) {
    /* Validate each array item's keys against the allowed set */
    const allowed = NESTED_ALLOWED_FIELDS[objectField] || [];
    const allowedSet = new Set(allowed);
    value.forEach((item, index) => {
      if (!isPlainObject(item)) return;
      Object.keys(item).forEach((key) => {
        if (NESTED_PROTECTED_FIELD_SET.has(key)) {
          errors[`${objectField}.${index}.${key}`] =
            `Field ${objectField}.${key} is protected and cannot be supplied.`;
          return;
        }
        if (DANGEROUS_KEY_SET.has(key)) {
          errors[`${objectField}.${index}.${key}`] =
            `Field ${objectField}.${key} is not allowed.`;
          return;
        }
        if (!allowedSet.has(key)) {
          errors[`${objectField}.${index}.${key}`] =
            `Unknown field '${objectField}.${key}' is not allowed.`;
        }
      });
    });
    return;
  }

  if (!isPlainObject(value)) {
    errors[objectField] = `${objectField} must be a valid object.`;
    return;
  }

  const allowed = NESTED_ALLOWED_FIELDS[objectField] || [];
  const allowedSet = new Set(allowed);

  Object.keys(value).forEach((key) => {
    if (NESTED_PROTECTED_FIELD_SET.has(key)) {
      errors[`${objectField}.${key}`] =
        `Field ${objectField}.${key} is protected and cannot be supplied.`;
      return;
    }

    if (DANGEROUS_KEY_SET.has(key)) {
      errors[`${objectField}.${key}`] =
        `Field ${objectField}.${key} is not allowed.`;
      return;
    }

    if (!allowedSet.has(key)) {
      errors[`${objectField}.${key}`] =
        `Unknown field '${objectField}.${key}' is not allowed.`;
    }
  });

  return errors;
};

/* =========================================================
   CONFLICT VALIDATION
========================================================= */

const validateFlatNestedConflict = (
  payload,
  flatField,
  nestedPath,
  errors,
  options = {}
) => {
  const { normalize = (value) => value, errorField = flatField } = options;

  const flatValue = payload[flatField];
  const nestedValue = getNestedValue(payload, nestedPath);

  if (!hasValue(flatValue) || !hasValue(nestedValue)) return;

  const normalizedFlat = normalize(flatValue);
  const normalizedNested = normalize(nestedValue);

  if (normalizedFlat !== normalizedNested) {
    errors[errorField] =
      `Conflicting values supplied for '${flatField}' (${JSON.stringify(flatValue)}) and '${nestedPath}' (${JSON.stringify(nestedValue)}). Provide only one value or use the same value.`;
  }
};

/* =========================================================
   STRING VALIDATOR
========================================================= */

const validateStringField = (
  payload,
  field,
  min,
  max,
  errors,
  options = {}
) => {
  const {
    required = false,
    label = field,
    partial = false,
    value = undefined,
  } = options;

  if (value === undefined && !shouldValidateField(payload, field, partial)) {
    return;
  }

  const resolved =
    value !== undefined
      ? value
      : resolveFieldValue(payload, field, REQUIRED_FIELD_RULES[field]);

  if (!hasValue(resolved)) {
    if (required) errors[field] = `${label} is required.`;
    return;
  }

  if (typeof resolved !== "string") {
    errors[field] = `${label} must be text.`;
    return;
  }

  if (hasControlCharacters(resolved)) {
    errors[field] = `${label} contains invalid control characters.`;
    return;
  }

  const trimmed = resolved.trim();

  if (!trimmed) {
    if (required) errors[field] = `${label} is required.`;
    return;
  }

  if (trimmed.length < min || trimmed.length > max) {
    errors[field] = `${label} must be between ${min} and ${max} characters.`;
  }
};

/* =========================================================
   NUMBER VALIDATOR
========================================================= */

const validateOptionalNumberField = (
  payload,
  field,
  min,
  max,
  errors,
  label = field,
  partial = false,
  decimalPlaces = LIMITS.MONEY_DECIMAL_PLACES,
  options = {}
) => {
  const { value = undefined, required = false } = options;

  if (value === undefined && !shouldValidateField(payload, field, partial)) {
    return;
  }

  const resolved = value !== undefined ? value : payload[field];

  if (!hasValue(resolved)) {
    if (required) errors[field] = `${label} is required.`;
    return;
  }

  if (!isValidNumber(resolved)) {
    errors[field] = `${label} must be a valid number. Numeric strings are not allowed.`;
    return;
  }

  if (!isWithinRange(resolved, min, max)) {
    errors[field] = `${label} must be between ${min} and ${max}.`;
    return;
  }

  if (!hasValidDecimalPlaces(resolved, decimalPlaces)) {
    errors[field] = `${label} cannot have more than ${decimalPlaces} decimal places.`;
  }
};

/* =========================================================
   INTEGER VALIDATOR
========================================================= */

const validateOptionalIntegerField = (
  payload,
  field,
  min,
  max,
  errors,
  label = field,
  partial = false,
  options = {}
) => {
  const { value = undefined, required = false } = options;

  if (value === undefined && !shouldValidateField(payload, field, partial)) {
    return;
  }

  const resolved = value !== undefined ? value : payload[field];

  if (!hasValue(resolved)) {
    if (required) errors[field] = `${label} is required.`;
    return;
  }

  if (!isValidInteger(resolved)) {
    errors[field] = `${label} must be a whole number. Numeric strings are not allowed.`;
    return;
  }

  if (!isIntegerWithinRange(resolved, min, max)) {
    errors[field] = `${label} must be between ${min} and ${max}.`;
  }
};

/* =========================================================
   UUID VALIDATOR
========================================================= */

const validateOptionalUUIDField = (
  payload,
  field,
  errors,
  label = field,
  partial = false,
  options = {}
) => {
  const { value = undefined, required = false } = options;

  if (value === undefined && !shouldValidateField(payload, field, partial)) {
    return;
  }

  const resolved = value !== undefined ? value : payload[field];

  if (!hasValue(resolved)) {
    if (required) errors[field] = `Valid ${label} (UUID v4) is required.`;
    return;
  }

  if (!isValidUUIDv4(resolved)) {
    errors[field] = `${label} must be a valid UUID v4.`;
  }
};

/* =========================================================
   ENUM VALIDATOR
========================================================= */

const validateRequiredEnumField = (
  payload,
  field,
  allowed,
  errors,
  label = field,
  options = {}
) => {
  const {
    value = undefined,
    required = true,
    min = LIMITS.PRODUCT_TYPE_MIN,
    max = LIMITS.PRODUCT_TYPE_MAX,
  } = options;

  const resolved = value !== undefined ? value : payload[field];

  if (!hasValue(resolved)) {
    if (required) errors[field] = `${label} is required.`;
    return;
  }

  if (typeof resolved !== "string") {
    errors[field] = `${label} must be text.`;
    return;
  }

  const normalized = resolved.trim().toUpperCase();

  if (normalized.length < min || normalized.length > max) {
    errors[field] = `${label} must be between ${min} and ${max} characters.`;
    return;
  }

  if (!allowed.includes(normalized)) {
    errors[field] = `Invalid ${label}. Allowed: ${allowed.join(", ")}.`;
  }
};

/* =========================================================
   CURRENCY VALIDATOR - INDIA ONLY (INR)
========================================================= */

const validateCurrencyField = (payload, errors, options = {}) => {
  const { partial = false, required = false, value = undefined } = options;

  let resolved = value;

  if (resolved === undefined) {
    if (hasValue(payload?.currency)) {
      resolved = payload.currency;
    } else {
      const nested = getNestedValue(payload, "pricing.currency");
      if (hasValue(nested)) resolved = nested;
    }
  }

  if (!hasValue(resolved)) {
    if (required && !partial) errors.currency = "Currency is required.";
    return;
  }

  if (typeof resolved !== "string") {
    errors.currency = "Currency must be text.";
    return;
  }

  const normalized = resolved.trim().toUpperCase();

  if (
    normalized.length < LIMITS.CURRENCY_MIN ||
    normalized.length > LIMITS.CURRENCY_MAX
  ) {
    errors.currency = `Currency must be between ${LIMITS.CURRENCY_MIN} and ${LIMITS.CURRENCY_MAX} characters.`;
    return;
  }

  if (!/^[A-Z0-9]+$/.test(normalized)) {
    errors.currency = "Currency may contain only letters and numbers.";
    return;
  }

  if (!ALLOWED_CURRENCIES.includes(normalized)) {
    errors.currency = `Only Indian Rupee (INR) is allowed. Received '${normalized}'.`;
  }
};

/* =========================================================
   REQUIRED FIELD VALIDATION
========================================================= */

const validateRequiredFields = (
  payload,
  errors,
  { draft = false, partial = false } = {}
) => {
  const fields = draft ? DRAFT_REQUIRED_FIELDS : REQUIRED_FIELDS;

  fields.forEach((field) => {
    const rule = REQUIRED_FIELD_RULES[field];
    if (!rule) return;

    if (partial && !shouldValidateField(payload, field, partial)) return;

    const requiredForCurrentMode =
      field === "description" ? !draft : Boolean(rule.required);

    if (rule.type === "string") {
      validateStringField(payload, field, rule.min, rule.max, errors, {
        required: requiredForCurrentMode,
        label:
          field === "name"
            ? "Product name"
            : field === "description"
            ? "Description"
            : field,
        partial,
      });
      return;
    }

    if (rule.type === "enum") {
      const resolved = resolveFieldValue(payload, field, rule);
      validateRequiredEnumField(payload, field, rule.values, errors, field, {
        value: resolved,
        required: requiredForCurrentMode,
        min: rule.min,
        max: rule.max,
      });
      return;
    }

    if (rule.type === "number") {
      const resolved = resolveFieldValue(payload, field, rule);
      validateOptionalNumberField(
        payload,
        field,
        rule.min,
        rule.max,
        errors,
        field,
        partial,
        rule.decimalPlaces || 2,
        { value: resolved, required: requiredForCurrentMode }
      );
      return;
    }

    if (rule.type === "integer") {
      const resolved = resolveFieldValue(payload, field, rule);
      validateOptionalIntegerField(
        payload,
        field,
        rule.min,
        rule.max,
        errors,
        field,
        partial,
        { value: resolved, required: requiredForCurrentMode }
      );
      return;
    }

    if (rule.type === "uuid-v4") {
      const resolved = resolveFieldValue(payload, field, rule);
      validateOptionalUUIDField(payload, field, errors, field, partial, {
        value: resolved,
        required: requiredForCurrentMode,
      });
    }
  });
};

/* =========================================================
   TAG VALIDATION
========================================================= */

const validateTags = (payload, errors, normalized) => {
  if (payload.tags === undefined || payload.tags === null) return;

  if (!Array.isArray(payload.tags)) {
    errors.tags = "Tags must be an array.";
    return;
  }

  if (payload.tags.length > LIMITS.TAG_MAX_COUNT) {
    errors.tags = `Maximum ${LIMITS.TAG_MAX_COUNT} tags are allowed.`;
    return;
  }

  const result = [];
  const seen = new Set();

  payload.tags.forEach((tag, index) => {
    if (typeof tag !== "string") {
      errors[`tags.${index}`] = "Tag must be text.";
      return;
    }

    if (hasControlCharacters(tag)) {
      errors[`tags.${index}`] = "Tag contains invalid control characters.";
      return;
    }

    const value = tag.trim();

    if (value.length < LIMITS.TAG_MIN || value.length > LIMITS.TAG_MAX) {
      errors[`tags.${index}`] = `Tag must be between ${LIMITS.TAG_MIN} and ${LIMITS.TAG_MAX} characters.`;
      return;
    }

    const key = value.toLowerCase();

    if (seen.has(key)) {
      errors[`tags.${index}`] = `Duplicate tag '${value}' is not allowed.`;
      return;
    }

    seen.add(key);
    result.push(value);
  });

  const hasTagErrors = Object.keys(errors).some(
    (key) => key === "tags" || key.startsWith("tags.")
  );

  if (!hasTagErrors) {
    normalized.tags = result;
  }
};

/* =========================================================
   DATE FIELD VALIDATION
========================================================= */

const validateSingleDateValue = (value, label, errorKey, errors) => {
  if (!hasValue(value)) return;

  if (typeof value !== "string") {
    errors[errorKey] = `${label} must be a valid date string.`;
    return;
  }

  const trimmed = value.trim();

  if (trimmed.length > LIMITS.DATE_LENGTH_MAX) {
    errors[errorKey] = `${label} cannot exceed ${LIMITS.DATE_LENGTH_MAX} characters.`;
    return;
  }

  if (!parseDate(trimmed)) {
    errors[errorKey] = `${label} must be a valid date (YYYY-MM-DD).`;
  }
};

const validateDateFields = (payload, errors) => {
  DATE_FIELDS.forEach((field) => {
    validateSingleDateValue(payload[field], field, field, errors);

    const nestedValue = getNestedValue(payload, `dates.${field}`);
    const nestedKey = `dates.${field}`;

    /* ✅ Validate nested under a distinct error key so a flat
       error doesn't mask a nested error (and vice-versa). */
    validateSingleDateValue(nestedValue, nestedKey, nestedKey, errors);
  });
};

/* =========================================================
   DATE RELATIONSHIPS
========================================================= */

const resolveDateValue = (payload, field) =>
  hasValue(payload[field])
    ? payload[field]
    : getNestedValue(payload, `dates.${field}`);

const validateDateRelationships = (payload, errors) => {
  const manufacturing = parseDate(
    resolveDateValue(payload, "manufacturingDate")
  );
  const expiry = parseDate(resolveDateValue(payload, "expiryDate"));

  if (manufacturing && expiry && manufacturing > expiry) {
    errors.expiryDate =
      "Expiry date must be greater than or equal to manufacturing date.";
  }

  if (manufacturing) {
    const today = new Date();
    today.setHours(23, 59, 59, 999);

    if (manufacturing > today) {
      errors.manufacturingDate =
        "Manufacturing date cannot be in the future.";
    }
  }
};

/* =========================================================
   CATEGORY HIERARCHY VALIDATION
========================================================= */

const validateCategoryHierarchy = (
  payload,
  errors,
  { partial = false } = {}
) => {
  const categoryId = payload.categoryId;
  const subcategoryId = payload.subcategoryId;
  const subSubcategoryId = payload.subSubcategoryId;

  if (partial) return;

  if (hasValue(subcategoryId) && !hasValue(categoryId)) {
    errors.categoryId = "categoryId is required when subcategoryId is supplied.";
  }

  if (hasValue(subSubcategoryId) && !hasValue(subcategoryId)) {
    errors.subcategoryId =
      "subcategoryId is required when subSubcategoryId is supplied.";
  }
};

/* =========================================================
   WARRANTY VALIDATION
========================================================= */

const normalizeWarrantyInput = (warranty) => {
  if (typeof warranty === "boolean") {
    return { available: warranty };
  }
  return warranty;
};

const validateWarrantySection = (
  payload,
  errors,
  { partial = false } = {}
) => {
  if (partial && !hasOwn(payload, "warranty")) return;

  const warranty = payload.warranty;

  if (warranty === undefined || warranty === null) return;

  const normalizedInput = normalizeWarrantyInput(warranty);

  if (!isPlainObject(normalizedInput)) {
    errors.warranty =
      "warranty must be a boolean or a plain object.";
    return;
  }

  const result = validateWarrantyPayload(normalizedInput);

  if (result.valid) {
    if (isPlainObject(result.normalized)) {
      payload.warranty = result.normalized;
    } else {
      payload.warranty = normalizedInput;
    }
    return;
  }

  const rawErrors = result.errors || {};

  if (Array.isArray(rawErrors)) {
    rawErrors.forEach((err, index) => {
      const field = err?.field || String(index);
      errors[`warranty.${field}`] = err?.message || "Invalid warranty field.";
    });
  } else if (isPlainObject(rawErrors)) {
    Object.entries(rawErrors).forEach(([field, message]) => {
      errors[`warranty.${field}`] = message;
    });
  } else {
    errors.warranty = "Warranty validation failed.";
  }
};

/* =========================================================
   CHILD SECTION BASIC TYPE VALIDATION
========================================================= */

const validateChildSectionTypes = (payload, errors) => {
  const arrayFields = ["variants", "media", "specifications", "usageSteps"];

  const objectFields = [
    "shipping",
    "offer",
    "coupon",
    "reward",
    "returnPolicy",
    "compliance",
    "nutrition",
  ];

  /* ✅ `details` can be an object OR an array */
  const arrayOrObjectFields = ["details"];

  arrayFields.forEach((field) => {
    if (payload[field] === undefined || payload[field] === null) return;

    if (!Array.isArray(payload[field])) {
      errors[field] = `${field} must be an array.`;
      return;
    }

    if (field === "media" && payload[field].length > LIMITS.MEDIA_MAX_COUNT) {
      errors[field] = `Maximum ${LIMITS.MEDIA_MAX_COUNT} media items are allowed.`;
    }

    if (
      field === "specifications" &&
      payload[field].length > LIMITS.SPECIFICATION_MAX_COUNT
    ) {
      errors[field] = `Maximum ${LIMITS.SPECIFICATION_MAX_COUNT} specifications are allowed.`;
    }
  });

  objectFields.forEach((field) => {
    if (payload[field] === undefined || payload[field] === null) return;

    if (!isPlainObject(payload[field])) {
      errors[field] = `${field} must be a valid object.`;
    }
  });

  arrayOrObjectFields.forEach((field) => {
    if (payload[field] === undefined || payload[field] === null) return;

    if (!isPlainObject(payload[field]) && !Array.isArray(payload[field])) {
      errors[field] = `${field} must be a valid object or array.`;
    }
  });
};

/* =========================================================
   STATUS VALIDATION
========================================================= */

const validateStatus = (payload, errors) => {
  if (!hasOwn(payload, "status")) return;

  errors.status =
    "Status is controlled by the backend and cannot be supplied by the seller.";
};

/* =========================================================
   FLAT / NESTED FIELD CONFLICTS
========================================================= */

const validateFieldConflicts = (payload, errors) => {
  /* ✅ Numeric flat/nested conflicts — compare as numbers */
  NUMERIC_CONFLICT_FIELDS.forEach(([flatField, nestedPath]) => {
    validateFlatNestedConflict(payload, flatField, nestedPath, errors, {
      normalize: normalizeNumericForCompare,
      errorField: flatField,
    });
  });

  /* gstPercent flat vs pricing.* */
  validateFlatNestedConflict(
    payload,
    "gstPercent",
    "pricing.taxPercent",
    errors,
    { errorField: "taxPercent", normalize: normalizeNumericForCompare }
  );
  validateFlatNestedConflict(
    payload,
    "gstPercent",
    "pricing.gstPercent",
    errors,
    { errorField: "taxPercent", normalize: normalizeNumericForCompare }
  );

  /* minOrderQty flat vs inventory.* */
  validateFlatNestedConflict(
    payload,
    "minOrderQty",
    "inventory.minimumOrderQty",
    errors,
    { errorField: "minimumOrderQty", normalize: normalizeNumericForCompare }
  );
  validateFlatNestedConflict(
    payload,
    "minOrderQty",
    "inventory.minOrderQty",
    errors,
    { errorField: "minimumOrderQty", normalize: normalizeNumericForCompare }
  );

  /* Currency (case-insensitive) */
  validateFlatNestedConflict(
    payload,
    "currency",
    "pricing.currency",
    errors,
    {
      normalize: (value) =>
        typeof value === "string" ? value.trim().toUpperCase() : value,
    }
  );

  /* Unit (case-insensitive) */
  validateFlatNestedConflict(payload, "unit", "inventory.unit", errors, {
    normalize: (value) =>
      typeof value === "string" ? value.trim().toUpperCase() : value,
  });

  /* Dates */
  DATE_FIELDS.forEach((field) => {
    validateFlatNestedConflict(payload, field, `dates.${field}`, errors, {
      normalize: normalizeDateForCompare,
    });
  });

  /* taxPercent vs gstPercent (flat) */
  if (
    hasValue(payload.taxPercent) &&
    hasValue(payload.gstPercent) &&
    normalizeNumericForCompare(payload.taxPercent) !==
      normalizeNumericForCompare(payload.gstPercent)
  ) {
    errors.taxPercent =
      "taxPercent and gstPercent contain conflicting values.";
  }

  /* minimumOrderQty vs minOrderQty (flat) */
  if (
    hasValue(payload.minimumOrderQty) &&
    hasValue(payload.minOrderQty) &&
    normalizeNumericForCompare(payload.minimumOrderQty) !==
      normalizeNumericForCompare(payload.minOrderQty)
  ) {
    errors.minimumOrderQty =
      "minimumOrderQty and minOrderQty contain conflicting values.";
  }
};

/* =========================================================
   RESOLVED PRODUCT FIELDS VALIDATION
========================================================= */

const validateResolvedProductFields = (
  payload,
  errors,
  { partial = false } = {}
) => {
  const price = resolveFieldValue(
    payload,
    "price",
    REQUIRED_FIELD_RULES.price
  );

  const oldPrice = hasValue(payload.oldPrice)
    ? payload.oldPrice
    : getNestedValue(payload, "pricing.oldPrice");

  const discountPercent = hasValue(payload.discountPercent)
    ? payload.discountPercent
    : getNestedValue(payload, "pricing.discountPercent");

  const taxPercent = hasValue(payload.taxPercent)
    ? payload.taxPercent
    : hasValue(payload.gstPercent)
    ? payload.gstPercent
    : getNestedValue(payload, "pricing.taxPercent") ??
      getNestedValue(payload, "pricing.gstPercent");

  const stock = resolveFieldValue(
    payload,
    "stockQuantity",
    REQUIRED_FIELD_RULES.stockQuantity
  );

  const lowStockAlert = hasValue(payload.lowStockAlert)
    ? payload.lowStockAlert
    : getNestedValue(payload, "inventory.lowStockAlert");

  const minimumOrderQty = hasValue(payload.minimumOrderQty)
    ? payload.minimumOrderQty
    : hasValue(payload.minOrderQty)
    ? payload.minOrderQty
    : getNestedValue(payload, "inventory.minimumOrderQty") ??
      getNestedValue(payload, "inventory.minOrderQty");

  const unit = hasValue(payload.unit)
    ? payload.unit
    : getNestedValue(payload, "inventory.unit");

  validateOptionalNumberField(
    payload,
    "price",
    LIMITS.PRICE_MIN,
    LIMITS.PRICE_MAX,
    errors,
    "Price",
    partial,
    LIMITS.MONEY_DECIMAL_PLACES,
    { value: price, required: !partial }
  );

  if (hasValue(oldPrice)) {
    validateOptionalNumberField(
      payload,
      "oldPrice",
      LIMITS.OLD_PRICE_MIN,
      LIMITS.OLD_PRICE_MAX,
      errors,
      "Old price",
      partial,
      LIMITS.MONEY_DECIMAL_PLACES,
      { value: oldPrice }
    );
  }

  if (hasValue(discountPercent)) {
    validateOptionalNumberField(
      payload,
      "discountPercent",
      LIMITS.DISCOUNT_MIN,
      LIMITS.DISCOUNT_MAX,
      errors,
      "Discount percentage",
      partial,
      LIMITS.PERCENT_DECIMAL_PLACES,
      { value: discountPercent }
    );
  }

  if (hasValue(taxPercent)) {
    validateOptionalNumberField(
      payload,
      "taxPercent",
      LIMITS.TAX_MIN,
      LIMITS.TAX_MAX,
      errors,
      "Tax percentage",
      partial,
      LIMITS.PERCENT_DECIMAL_PLACES,
      { value: taxPercent }
    );
  }

  validateCurrencyField(payload, errors, {
    partial,
    required: false,
  });

  validateOptionalIntegerField(
    payload,
    "stockQuantity",
    LIMITS.STOCK_MIN,
    LIMITS.STOCK_MAX,
    errors,
    "Stock quantity",
    partial,
    { value: stock, required: !partial }
  );

  if (hasValue(lowStockAlert)) {
    validateOptionalIntegerField(
      payload,
      "lowStockAlert",
      LIMITS.LOW_STOCK_MIN,
      LIMITS.LOW_STOCK_MAX,
      errors,
      "Low stock alert",
      partial,
      { value: lowStockAlert }
    );
  }

  if (hasValue(minimumOrderQty)) {
    validateOptionalIntegerField(
      payload,
      "minimumOrderQty",
      LIMITS.MINIMUM_ORDER_MIN,
      LIMITS.MINIMUM_ORDER_MAX,
      errors,
      "Minimum order quantity",
      partial,
      { value: minimumOrderQty }
    );
  }

  if (isValidNumber(price) && isValidNumber(oldPrice) && oldPrice < price) {
    errors.oldPrice =
      "Old price must be greater than or equal to the current price.";
  }

  /* Discount consistency check */
  if (
    isValidNumber(price) &&
    isValidNumber(oldPrice) &&
    isValidNumber(discountPercent) &&
    oldPrice > 0
  ) {
    const calculated = ((oldPrice - price) / oldPrice) * 100;

    if (Math.abs(calculated - discountPercent) > 0.5) {
      errors.discountPercent =
        "Discount percentage does not match the difference between old price and current price.";
    }
  }

  if (
    isValidNumber(discountPercent) &&
    discountPercent > 0 &&
    !hasValue(oldPrice)
  ) {
    errors.discountPercent =
      "Discount percentage cannot be greater than 0 without an old price.";
  }

  if (
    isValidInteger(stock) &&
    stock > 0 &&
    isValidInteger(minimumOrderQty) &&
    minimumOrderQty > stock
  ) {
    errors.minimumOrderQty =
      "Minimum order quantity cannot be greater than available stock.";
  }

  if (
    isValidInteger(stock) &&
    isValidInteger(lowStockAlert) &&
    lowStockAlert > stock
  ) {
    errors.lowStockAlert =
      "Low stock alert cannot be greater than available stock.";
  }

  if (hasValue(unit)) {
    if (typeof unit !== "string") {
      errors.unit = "Unit must be text.";
    } else {
      const normalizedUnit = unit.trim().toUpperCase();

      if (
        normalizedUnit.length < LIMITS.UNIT_MIN ||
        normalizedUnit.length > LIMITS.UNIT_MAX
      ) {
        errors.unit = `Unit must be between ${LIMITS.UNIT_MIN} and ${LIMITS.UNIT_MAX} characters.`;
      }
    }
  }
};

/* =========================================================
   OPTIONAL MAIN STRING VALIDATION
========================================================= */

const validateOptionalProductStrings = (
  payload,
  errors,
  { partial = false } = {}
) => {
  validateStringField(
    payload,
    "sku",
    LIMITS.SKU_MIN,
    LIMITS.SKU_MAX,
    errors,
    { label: "SKU", partial }
  );

  validateStringField(
    payload,
    "badge",
    LIMITS.BADGE_MIN,
    LIMITS.BADGE_MAX,
    errors,
    { label: "Badge", partial }
  );

  validateStringField(
    payload,
    "shortDescription",
    LIMITS.SHORT_DESCRIPTION_MIN,
    LIMITS.SHORT_DESCRIPTION_MAX,
    errors,
    { label: "Short description", partial }
  );

  validateStringField(
    payload,
    "brand",
    LIMITS.BRAND_MIN,
    LIMITS.BRAND_MAX,
    errors,
    { label: "Brand", partial }
  );

  validateStringField(
    payload,
    "countryOfOrigin",
    LIMITS.COUNTRY_MIN,
    LIMITS.COUNTRY_MAX,
    errors,
    { label: "Country of origin", partial }
  );

  validateStringField(
    payload,
    "manufacturer",
    LIMITS.MANUFACTURER_MIN,
    LIMITS.MANUFACTURER_MAX,
    errors,
    { label: "Manufacturer", partial }
  );

  validateStringField(
    payload,
    "batchNumber",
    LIMITS.BATCH_NUMBER_MIN,
    LIMITS.BATCH_NUMBER_MAX,
    errors,
    { label: "Batch number", partial }
  );

  validateStringField(
    payload,
    "fssaiLicenseNumber",
    LIMITS.FSSAI_LICENSE_MIN,
    LIMITS.FSSAI_LICENSE_MAX,
    errors,
    { label: "FSSAI license number", partial }
  );
};

/* =========================================================
   SEO / LOGISTICS / MEDIA / RETURN-FLAG VALIDATION
   ---------------------------------------------------------
   Parity with Product.js fields that were missing from this
   validator: slug, hsnCode, weightGrams, lengthCm, widthCm,
   heightCm, warrantyPeriodDays, isReturnable, thumbnail,
   images, metaTitle, metaDescription, metaKeywords.
========================================================= */

const isValidHttpUrl = (value) => {
  if (typeof value !== "string" || value.trim() === "") return false;
  try {
    const url = new URL(value.trim());
    return url.protocol === "http:" || url.protocol === "https:";
  } catch (_err) {
    return false;
  }
};

const validateSlugField = (payload, errors, { partial = false } = {}) => {
  if (!shouldValidateField(payload, "slug", partial)) return;

  const raw = payload.slug;

  if (!hasValue(raw)) return;

  if (typeof raw !== "string") {
    errors.slug = "Slug must be text.";
    return;
  }

  /* Validate the slugified form (the model setter slugifies). */
  const slug = slugify(raw);

  if (!slug) return;

  if (slug.length < LIMITS.SLUG_MIN || slug.length > LIMITS.SLUG_MAX) {
    errors.slug = `Slug must be between ${LIMITS.SLUG_MIN} and ${LIMITS.SLUG_MAX} characters.`;
    return;
  }

  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    errors.slug =
      "Slug can contain only lowercase letters, numbers, and single hyphens.";
  }
};

const validateHsnCode = (payload, errors, { partial = false } = {}) => {
  if (!shouldValidateField(payload, "hsnCode", partial)) return;

  const raw = payload.hsnCode;

  if (!hasValue(raw)) return;

  if (typeof raw !== "string") {
    errors.hsnCode = "HSN code must be text.";
    return;
  }

  const value = raw.trim().toUpperCase();

  if (value.length < LIMITS.HSN_MIN || value.length > LIMITS.HSN_MAX) {
    errors.hsnCode = `HSN code must be between ${LIMITS.HSN_MIN} and ${LIMITS.HSN_MAX} characters.`;
    return;
  }

  if (!/^[0-9A-Z]+$/.test(value)) {
    errors.hsnCode = "HSN code can contain only letters and numbers.";
  }
};

const validateShippingMetrics = (
  payload,
  errors,
  { partial = false } = {}
) => {
  validateOptionalNumberField(
    payload,
    "weightGrams",
    LIMITS.WEIGHT_MIN,
    LIMITS.WEIGHT_MAX,
    errors,
    "Weight",
    partial,
    3
  );

  const dimensionFields = [
    ["lengthCm", "Length"],
    ["widthCm", "Width"],
    ["heightCm", "Height"],
  ];

  dimensionFields.forEach(([field, label]) => {
    validateOptionalNumberField(
      payload,
      field,
      LIMITS.DIMENSION_MIN,
      LIMITS.DIMENSION_MAX,
      errors,
      label,
      partial,
      2
    );
  });
};

const validateWarrantyPeriodDays = (
  payload,
  errors,
  { partial = false } = {}
) => {
  validateOptionalIntegerField(
    payload,
    "warrantyPeriodDays",
    LIMITS.WARRANTY_DAYS_MIN,
    LIMITS.WARRANTY_DAYS_MAX,
    errors,
    "Warranty period",
    partial
  );
};

const validateReturnableFlag = (payload, errors) => {
  const value = payload.isReturnable;

  if (value === undefined || value === null) return;

  if (typeof value !== "boolean") {
    errors.isReturnable = "isReturnable must be true or false.";
  }
};

const validateMediaFields = (payload, errors, { partial = false } = {}) => {
  if (shouldValidateField(payload, "thumbnail", partial)) {
    const thumbnail = payload.thumbnail;

    if (hasValue(thumbnail)) {
      if (typeof thumbnail !== "string") {
        errors.thumbnail = "Thumbnail must be a URL string.";
      } else if (thumbnail.trim().length > LIMITS.IMAGE_URL_MAX) {
        errors.thumbnail = `Thumbnail cannot exceed ${LIMITS.IMAGE_URL_MAX} characters.`;
      } else if (!isValidHttpUrl(thumbnail)) {
        errors.thumbnail = "Thumbnail must be a valid HTTP/HTTPS URL.";
      }
    }
  }

  if (!shouldValidateField(payload, "images", partial)) return;

  const images = payload.images;

  if (images === undefined || images === null) return;

  if (!Array.isArray(images)) {
    errors.images = "Images must be an array of URLs.";
    return;
  }

  if (images.length > LIMITS.IMAGES_MAX_COUNT) {
    errors.images = `Maximum ${LIMITS.IMAGES_MAX_COUNT} gallery images are allowed.`;
    return;
  }

  const seen = new Set();

  images.forEach((url, index) => {
    if (typeof url !== "string") {
      errors[`images.${index}`] = "Each image must be a URL string.";
      return;
    }

    const trimmed = url.trim();

    if (trimmed.length > LIMITS.IMAGE_URL_MAX) {
      errors[`images.${index}`] =
        `Each image URL cannot exceed ${LIMITS.IMAGE_URL_MAX} characters.`;
      return;
    }

    if (!isValidHttpUrl(trimmed)) {
      errors[`images.${index}`] =
        "Each image must be a valid HTTP/HTTPS URL.";
      return;
    }

    const key = trimmed.toLowerCase();

    if (seen.has(key)) {
      errors[`images.${index}`] = "Duplicate image URLs are not allowed.";
      return;
    }

    seen.add(key);
  });
};

const validateMetaFields = (payload, errors, { partial = false } = {}) => {
  validateStringField(
    payload,
    "metaTitle",
    LIMITS.META_TITLE_MIN,
    LIMITS.META_TITLE_MAX,
    errors,
    { label: "Meta title", partial }
  );

  validateStringField(
    payload,
    "metaDescription",
    LIMITS.META_DESCRIPTION_MIN,
    LIMITS.META_DESCRIPTION_MAX,
    errors,
    { label: "Meta description", partial }
  );

  if (!shouldValidateField(payload, "metaKeywords", partial)) return;

  const keywords = payload.metaKeywords;

  if (keywords === undefined || keywords === null) return;

  if (!Array.isArray(keywords)) {
    errors.metaKeywords = "Meta keywords must be an array.";
    return;
  }

  if (keywords.length > LIMITS.META_KEYWORDS_MAX_COUNT) {
    errors.metaKeywords =
      `Maximum ${LIMITS.META_KEYWORDS_MAX_COUNT} meta keywords are allowed.`;
    return;
  }

  const seen = new Set();

  keywords.forEach((kw, index) => {
    if (typeof kw !== "string") {
      errors[`metaKeywords.${index}`] =
        "Each meta keyword must be a string.";
      return;
    }

    const clean = kw.trim();

    if (
      clean.length < LIMITS.META_KEYWORD_MIN ||
      clean.length > LIMITS.META_KEYWORD_MAX
    ) {
      errors[`metaKeywords.${index}`] =
        `Each meta keyword must be between ${LIMITS.META_KEYWORD_MIN} and ${LIMITS.META_KEYWORD_MAX} characters.`;
      return;
    }

    const key = clean.toLowerCase();

    if (seen.has(key)) {
      errors[`metaKeywords.${index}`] =
        "Duplicate meta keywords are not allowed.";
      return;
    }

    seen.add(key);
  });
};

/* =========================================================
   FOOD COMPLIANCE (non-draft)
   ---------------------------------------------------------
   Mirrors Product.js beforeValidate: a food product that is
   no longer DRAFT must carry FSSAI, batch number, and
   manufacturing / expiry dates.
========================================================= */

const validateFoodCompliance = (
  payload,
  errors,
  { draft = false, partial = false } = {}
) => {
  if (draft || partial) return;

  const productType =
    typeof payload.productType === "string"
      ? payload.productType.trim().toUpperCase()
      : undefined;

  if (!FOOD_PRODUCT_TYPES.includes(productType)) return;

  if (!hasValue(payload.fssaiLicenseNumber)) {
    errors.fssaiLicenseNumber =
      "FSSAI / Food License Number is required for food products on submission.";
  }

  if (!hasValue(payload.batchNumber)) {
    errors.batchNumber =
      "Batch number is required for food products on submission.";
  }

  if (!hasValue(resolveDateValue(payload, "manufacturingDate"))) {
    errors.manufacturingDate =
      "Manufacturing date is required for food products on submission.";
  }

  if (!hasValue(resolveDateValue(payload, "expiryDate"))) {
    errors.expiryDate =
      "Expiry date is required for food products on submission.";
  }
};

/* =========================================================
   UNFLATTEN CHILD FIELDS
========================================================= */

const unflattenChildFields = (payload) => {
  const result = { ...payload };

  for (const [sourceField, config] of Object.entries(
    CHILD_FIELD_UNFLATTEN_MAP
  )) {
    if (!Object.prototype.hasOwnProperty.call(result, sourceField)) continue;

    const rawValue = result[sourceField];

    if (rawValue === undefined || rawValue === null) continue;

    result[config.parent] = isPlainObject(result[config.parent])
      ? { ...result[config.parent] }
      : {};

    if (
      !Object.prototype.hasOwnProperty.call(
        result[config.parent],
        config.target
      )
    ) {
      result[config.parent][config.target] = rawValue;
    }

    delete result[sourceField];
  }

  if (
    isPlainObject(result.nutrition) &&
    Object.keys(result.nutrition).length === 0
  ) {
    delete result.nutrition;
  }

  if (
    isPlainObject(result.details) &&
    Object.keys(result.details).length === 0
  ) {
    delete result.details;
  }

  return result;
};

/* =========================================================
   NORMALIZATION
========================================================= */

const normalizeProductPayload = (payload = {}, options = {}) => {
  const { partial = false } = options;

  if (!isPlainObject(payload)) return payload;

  /* STEP 1: Unflatten child fields FIRST */
  let normalized = unflattenChildFields(payload);

  /* STEP 2: Copy to a fresh object */
  normalized = { ...normalized };

  /* -------------------------------------------------------
     FLAT / NESTED CANONICAL MAPPING
  ------------------------------------------------------- */

  const fillFromNested = (field, ...paths) => {
    if (hasValue(normalized[field])) return;

    for (const path of paths) {
      const value = getNestedValue(normalized, path);
      if (hasValue(value)) {
        normalized[field] = value;
        return;
      }
    }
  };

  fillFromNested("price", "pricing.price");
  fillFromNested("oldPrice", "pricing.oldPrice");
  fillFromNested("discountPercent", "pricing.discountPercent");

  if (!hasValue(normalized.taxPercent) && hasValue(normalized.gstPercent)) {
    normalized.taxPercent = normalized.gstPercent;
  }
  fillFromNested("taxPercent", "pricing.taxPercent", "pricing.gstPercent");

  fillFromNested("currency", "pricing.currency");

  fillFromNested("stockQuantity", "inventory.stock");
  fillFromNested("lowStockAlert", "inventory.lowStockAlert");

  if (
    !hasValue(normalized.minimumOrderQty) &&
    hasValue(normalized.minOrderQty)
  ) {
    normalized.minimumOrderQty = normalized.minOrderQty;
  }
  fillFromNested(
    "minimumOrderQty",
    "inventory.minimumOrderQty",
    "inventory.minOrderQty"
  );

  fillFromNested("unit", "inventory.unit");

  DATE_FIELDS.forEach((field) => {
    fillFromNested(field, `dates.${field}`);
  });

  /* -------------------------------------------------------
     STRING NORMALIZATION
  ------------------------------------------------------- */

  const stringFields = [
    "name",
    "sku",
    "badge",
    "shortDescription",
    "description",
    "brand",
    "countryOfOrigin",
    "manufacturer",
    "batchNumber",
    "fssaiLicenseNumber",
  ];

  stringFields.forEach((field) => {
    if (typeof normalized[field] === "string") {
      normalized[field] = normalized[field].trim();
    } else if (normalized[field] === "") {
      normalized[field] = null;
    }
  });

  /* Convert empty strings to null for other optional string fields */
  ["unit", "currency"].forEach((field) => {
    if (normalized[field] === "") {
      normalized[field] = null;
    }
  });

  if (typeof normalized.productType === "string") {
    normalized.productType = normalized.productType.trim().toUpperCase();
  }

  ["categoryId", "subcategoryId", "subSubcategoryId"].forEach((field) => {
    if (typeof normalized[field] === "string") {
      const value = normalized[field].trim();
      normalized[field] = value ? value.toLowerCase() : null;
    }
  });

  /* CURRENCY */
  if (
    normalized.currency === undefined ||
    normalized.currency === null ||
    (typeof normalized.currency === "string" &&
      normalized.currency.trim() === "")
  ) {
    /* Only apply the default when we're NOT in a partial update,
       OR when the caller explicitly sent a null/empty currency. */
    if (!partial || hasOwn(payload, "currency")) {
      normalized.currency = DEFAULT_CURRENCY;
    }
  } else if (typeof normalized.currency === "string") {
    normalized.currency = normalized.currency.trim().toUpperCase();
  }

  /* UNIT — do NOT silently overwrite an explicit empty string in
     partial mode. Only default when the field is truly absent. */
  if (!partial) {
    if (!hasValue(normalized.unit)) {
      normalized.unit = DEFAULTS.UNIT;
    } else if (typeof normalized.unit === "string") {
      normalized.unit = normalized.unit.trim().toUpperCase();
    }
  } else if (hasOwn(payload, "unit")) {
    if (normalized.unit === null) {
      /* Explicit clear → leave null; service layer will reject */
    } else if (typeof normalized.unit === "string") {
      normalized.unit = normalized.unit.trim().toUpperCase();
    }
  }

  if (!partial) {
    if (!hasValue(normalized.lowStockAlert)) {
      normalized.lowStockAlert = isValidInteger(normalized.stockQuantity)
        ? Math.min(DEFAULTS.LOW_STOCK_ALERT, normalized.stockQuantity)
        : DEFAULTS.LOW_STOCK_ALERT;
    }
  }

  if (!partial) {
    if (!hasValue(normalized.minimumOrderQty)) {
      normalized.minimumOrderQty = DEFAULTS.MINIMUM_ORDER_QTY;
    }
  }

  /* DATES -> date-only */
  DATE_FIELDS.forEach((field) => {
    if (typeof normalized[field] === "string") {
      const value = normalized[field].trim();

      if (!value) {
        normalized[field] = null;
        return;
      }

      const dateOnly = toDateOnly(value);
      normalized[field] = dateOnly !== null ? dateOnly : value;
    }
  });

  if (Array.isArray(normalized.tags)) {
    normalized.tags = normalized.tags.map((tag) =>
      typeof tag === "string" ? tag.trim() : tag
    );
  }

  /* ✅ Strip deprecated nutrition dates */
  if (isPlainObject(normalized.nutrition)) {
    delete normalized.nutrition.manufacturingDate;
    delete normalized.nutrition.expiryDate;
  }

  /* -------------------------------------------------------
     CANONICAL OUTPUT
  ------------------------------------------------------- */

  delete normalized.pricing;
  delete normalized.inventory;
  delete normalized.dates;

  delete normalized.gstPercent;
  delete normalized.minOrderQty;

  return normalized;
};

/* =========================================================
   UPDATE EMPTY PAYLOAD VALIDATION
========================================================= */

const validateUpdatePayload = (payload, errors) => {
  const writableFields = ALLOWED_FIELDS.filter(
    (field) =>
      !FRONTEND_CONTROLLED_FIELD_SET.has(field) && hasOwn(payload, field)
  );

  if (writableFields.length === 0 && Object.keys(errors).length === 0) {
    errors.product = "At least one product field is required for update.";
  }
};

/* =========================================================
   LOGGING
========================================================= */

const isProduction = process.env.NODE_ENV === "production";

const logStart = (payload = {}, options = {}) => {
  if (isProduction) return;

  console.log("\n+------------------------------------------------------+");
  console.log("|  SJR CROWNIA - PRODUCT VALIDATOR                     |");
  console.log("+------------------------------------------------------+");
  console.log("> REQUIRED (*)       :", REQUIRED_FIELDS.join(", "));
  console.log("> DRAFT REQUIRED (*) :", DRAFT_REQUIRED_FIELDS.join(", "));
  console.log("> DRAFT MODE         :", Boolean(options.draft));
  console.log("> PARTIAL MODE       :", Boolean(options.partial));
  console.log(
    "> INCOMING KEYS      :",
    isPlainObject(payload) ? Object.keys(payload).join(", ") : "INVALID PAYLOAD"
  );
  console.log("------------------------------------------------------");
};

const logResult = (errors = {}) => {
  if (isProduction) return;

  const count = Object.keys(errors).length;

  if (count === 0) {
    console.log("> RESULT              : PASS");
  } else {
    console.log("> RESULT              : FAIL");

    Object.entries(errors).forEach(([field, message], index) => {
      console.log(`   ${index + 1}. [${field}] -> ${message}`);
    });
  }

  console.log("======================================================\n");
};

/* =========================================================
   MAIN VALIDATOR
========================================================= */

const validateProductPayload = (payload = {}, options = {}) => {
  const { draft = false, partial = false } = options;

  const errors = {};

  logStart(payload, { draft, partial });

  if (!isPlainObject(payload)) {
    errors.product = "Product payload must be a valid object.";
    logResult(errors);
    return { valid: false, errors, normalized: payload };
  }

  /* SECURITY */
  validateDangerousKeys(payload, errors);
  validateUnknownFields(payload, errors);

  /* NESTED OBJECTS */
  validateNestedObject(payload, "pricing", errors);
  validateNestedObject(payload, "inventory", errors);
  validateNestedObject(payload, "dates", errors);
  validateNestedObject(payload, "nutrition", errors);
  validateNestedObject(payload, "details", errors);

  /* FLAT / NESTED CONFLICTS */
  validateFieldConflicts(payload, errors);

  /* REQUIRED (*) */
  validateRequiredFields(payload, errors, { draft, partial });

  /* CATEGORY */
  validateOptionalUUIDField(
    payload,
    "subcategoryId",
    errors,
    "subcategoryId",
    partial
  );
  validateOptionalUUIDField(
    payload,
    "subSubcategoryId",
    errors,
    "subSubcategoryId",
    partial
  );
  validateCategoryHierarchy(payload, errors, { partial });

  /* RESOLVED PRICING / INVENTORY / CURRENCY */
  validateResolvedProductFields(payload, errors, { partial });

  /* OPTIONAL STRINGS */
  validateOptionalProductStrings(payload, errors, { partial });

  /* TAGS */
  const normalizedPayload = normalizeProductPayload(payload, { partial });
  validateTags(payload, errors, normalizedPayload);

  /* DATES */
  validateDateFields(payload, errors);
  validateDateRelationships(payload, errors);

  /* WARRANTY */
  validateWarrantySection(payload, errors, { partial });

  /* CHILD SECTIONS */
  validateChildSectionTypes(payload, errors);

  /* STATUS */
  validateStatus(payload, errors);

  /* EMPTY PARTIAL UPDATE */
  if (partial) {
    validateUpdatePayload(payload, errors);
  }

  const valid = Object.keys(errors).length === 0;

  logResult(errors);

  return { valid, errors, normalized: normalizedPayload };
};

/* =========================================================
   PUBLIC ENTRY POINTS
========================================================= */

const validateProductForSubmission = (payload = {}) =>
  validateProductPayload(payload, { draft: false, partial: false });

const validateProductForDraft = (payload = {}) =>
  validateProductPayload(payload, { draft: true, partial: false });

const validateProductForDraftUpdate = (payload = {}) =>
  validateProductPayload(payload, { draft: true, partial: true });

const validateProductForUpdate = (payload = {}) =>
  validateProductPayload(payload, { draft: false, partial: true });

/* =========================================================
   EXPORTS
========================================================= */

module.exports = {
  /* Constants */
  REQUIRED_FIELDS,
  DRAFT_REQUIRED_FIELDS,
  REQUIRED_FIELD_RULES,
  PRODUCT_TYPES,
  PRODUCT_STATUSES,
  LIMITS,
  DEFAULTS,
  ALLOWED_FIELDS,
  FRONTEND_CONTROLLED_FIELDS,
  FRONTEND_CONTROLLED_FIELD_SET,
  NESTED_ALLOWED_FIELDS,
  NESTED_PROTECTED_FIELDS,
  DANGEROUS_KEYS,
  DATE_FIELDS,
  NUMERIC_CONFLICT_FIELDS,
  CONTROL_CHARACTER_PATTERN,

  /* Currency */
  DEFAULT_CURRENCY,
  ALLOWED_CURRENCIES,

  /* Child-section unflatten */
  CHILD_FIELD_UNFLATTEN_MAP,
  unflattenChildFields,

  /* Helpers */
  isObject,
  isPlainObject,
  hasOwn,
  hasValue,
  isNonEmptyString,
  hasControlCharacters,
  isValidUUIDv4,
  isValidNumber,
  isValidInteger,
  isWithinRange,
  isIntegerWithinRange,
  isValidEnumValue,
  getDecimalPlaces,
  hasValidDecimalPlaces,
  getTrimmedString,
  parseDate,
  toDateOnly,
  normalizeDateForCompare,
  normalizeNumericForCompare,
  getNestedValue,
  resolveFieldValue,
  shouldValidateField,

  /* Validation helpers */
  validateDangerousKeys,
  validateUnknownFields,
  validateNestedObject,
  validateFlatNestedConflict,
  validateStringField,
  validateOptionalNumberField,
  validateOptionalIntegerField,
  validateOptionalUUIDField,
  validateRequiredEnumField,
  validateCurrencyField,
  validateRequiredFields,
  validateTags,
  validateSingleDateValue,
  validateDateFields,
  validateDateRelationships,
  validateCategoryHierarchy,
  normalizeWarrantyInput,
  validateWarrantySection,
  validateChildSectionTypes,
  validateStatus,
  validateFieldConflicts,
  validateResolvedProductFields,
  validateOptionalProductStrings,
  validateUpdatePayload,

  /* Normalization */
  normalizeProductPayload,

  /* Logging */
  logStart,
  logResult,

  /* Main */
  validateProductPayload,
  validateProductForSubmission,
  validateProductForDraft,
  validateProductForDraftUpdate,
  validateProductForUpdate,
};