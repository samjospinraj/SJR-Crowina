"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER PRODUCT NUTRITION ROUTES

   FILE:
   src/routes/seller/product/productNutritionRoutes.js

   MOUNTED AT:
   /api/seller/products

   ENDPOINTS
   ---------------------------------------------------------
   POST /api/seller/products/:productId/nutrition
   GET  /api/seller/products/:productId/nutrition

   RESPONSIBILITY
   ---------------------------------------------------------
   • Validate productId
   • Validate request body
   • Required (*) validation through category/rule engine
   • Validate min / max limits
   • Strict data types
   • Normalize values
   • Reject sellerId from client
   • Reject productId from body
   • Reject unknown fields
   • Validate nutritionData
   • Validate date relationships
   • Delegate final nutrition rules to central validator
   • Pass only validated/normalized data to controller

   ✅ FOOD_DAIRY-only policy:
      - Controller enforces that the parent product is FOOD_DAIRY
      - Route does not need to know the product type

   SECURITY
   ---------------------------------------------------------
   • Authentication is handled by parent product router.
   • sellerId comes ONLY from authenticated JWT.
   • productId comes ONLY from URL.
   • Product ownership is checked by controller/service.
========================================================= */

const express = require("express");

const router = express.Router({
  mergeParams: true,
});

/* =========================================================
   CONTROLLER
========================================================= */

const productNutritionController = require(
  "../../../controllers/seller/product/productNutritionController"
);

if (
  !productNutritionController ||
  typeof productNutritionController.saveNutrition !== "function"
) {
  throw new TypeError(
    "[SJR CROWNIA] productNutritionController.saveNutrition must be a function."
  );
}

if (
  !productNutritionController ||
  typeof productNutritionController.getNutrition !== "function"
) {
  throw new TypeError(
    "[SJR CROWNIA] productNutritionController.getNutrition must be a function."
  );
}

const {
  saveNutrition,
  getNutrition,
} = productNutritionController;

/* =========================================================
   COMMON PAYLOAD VALIDATOR
========================================================= */

const validatePayload = require(
  "../../../middleware/seller/validatePayload"
);

if (typeof validatePayload !== "function") {
  throw new TypeError(
    "[SJR CROWNIA] middleware/seller/validatePayload must export a function."
  );
}

/* =========================================================
   CENTRAL NUTRITION VALIDATOR
========================================================= */

const nutritionValidatorModule = require(
  "../../../validators/seller/product/productNutritionValidator"
);

if (
  !nutritionValidatorModule ||
  typeof nutritionValidatorModule.validateNutritionPayload !== "function"
) {
  throw new TypeError(
    "[SJR CROWNIA] productNutritionValidator.validateNutritionPayload must be a function."
  );
}

const {
  validateNutritionPayload,
} = nutritionValidatorModule;

/* =========================================================
   CONSTANTS
   ✅ foodCategory limits removed.
========================================================= */

const LIMITS = Object.freeze({
  /* UUID */
  UUID_LENGTH: 36,

  /* Root nutrition strings */
  INGREDIENTS_MIN: 2,
  INGREDIENTS_MAX: 10000,

  ALLERGENS_MIN: 2,
  ALLERGENS_MAX: 5000,

  SERVING_SIZE_MIN: 1,
  SERVING_SIZE_MAX: 100,

  NET_QUANTITY_MIN: 1,
  NET_QUANTITY_MAX: 100,

  BATCH_NUMBER_MIN: 2,
  BATCH_NUMBER_MAX: 100,

  FSSAI_LICENSE_MIN: 2,
  FSSAI_LICENSE_MAX: 100,

  STORAGE_INSTRUCTIONS_MIN: 2,
  STORAGE_INSTRUCTIONS_MAX: 5000,

  /* nutritionData */
  NUTRITION_DATA_MAX_FIELDS: 50,

  NUTRITION_DATA_KEY_MIN: 1,
  NUTRITION_DATA_KEY_MAX: 100,

  NUTRITION_DATA_STRING_MIN: 1,
  NUTRITION_DATA_STRING_MAX: 200,

  NUTRITION_DATA_NUMBER_MIN: 0,
  NUTRITION_DATA_NUMBER_MAX: 999999999999,

  /* Date */
  DATE_MIN_LENGTH: 10,
  DATE_MAX_LENGTH: 100,
});

/* =========================================================
   ENUMS
========================================================= */

const ALLOWED_VEG_TYPES = Object.freeze([
  "VEG",
  "NON_VEG",
  "EGG",
  "NOT_APPLICABLE",
]);

const VEG_TYPE_SET = new Set(ALLOWED_VEG_TYPES);

/* =========================================================
   ✅ RESERVED NUTRITION KEYS
========================================================= */

const RESERVED_NUTRITION_KEYS = new Set([
  "__proto__",
  "prototype",
  "constructor",
]);

/* =========================================================
   ALLOWED ROOT FIELDS
   ✅ foodCategory removed.
========================================================= */

const ALLOWED_NUTRITION_FIELDS = new Set([
  "vegType",
  "ingredients",
  "allergens",
  "nutritionData",
  "servingSize",
  "netQuantity",
  "batchNumber",
  "fssaiLicense",
  "manufacturingDate",
  "expiryDate",
  "storageInstructions",
]);

/* =========================================================
   STRING FIELD CONFIGURATION
   ✅ foodCategory removed.
========================================================= */

const STRING_FIELD_LIMITS = Object.freeze({
  ingredients: {
    min: LIMITS.INGREDIENTS_MIN,
    max: LIMITS.INGREDIENTS_MAX,
  },

  allergens: {
    min: LIMITS.ALLERGENS_MIN,
    max: LIMITS.ALLERGENS_MAX,
  },

  servingSize: {
    min: LIMITS.SERVING_SIZE_MIN,
    max: LIMITS.SERVING_SIZE_MAX,
  },

  netQuantity: {
    min: LIMITS.NET_QUANTITY_MIN,
    max: LIMITS.NET_QUANTITY_MAX,
  },

  batchNumber: {
    min: LIMITS.BATCH_NUMBER_MIN,
    max: LIMITS.BATCH_NUMBER_MAX,
  },

  fssaiLicense: {
    min: LIMITS.FSSAI_LICENSE_MIN,
    max: LIMITS.FSSAI_LICENSE_MAX,
  },

  storageInstructions: {
    min: LIMITS.STORAGE_INSTRUCTIONS_MIN,
    max: LIMITS.STORAGE_INSTRUCTIONS_MAX,
  },
});

/* =========================================================
   REGEX
========================================================= */

const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const ISO_DATE_TIME_REGEX =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/;

const LICENSE_CODE_REGEX = /^[A-Za-z0-9./_-]+$/;

/* =========================================================
   HELPERS
========================================================= */

function isPlainObject(value) {
  if (
    value === null ||
    typeof value !== "object" ||
    Array.isArray(value)
  ) {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);

  return (
    prototype === Object.prototype ||
    prototype === null
  );
}

function hasOwn(object, property) {
  return Object.prototype.hasOwnProperty.call(object, property);
}

function isNonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function isStrictNumber(value) {
  return typeof value === "number" && Number.isFinite(value);
}

function createValidationError(
  message,
  code = "PRODUCT_NUTRITION_VALIDATION_ERROR",
  field = "body",
  details = undefined
) {
  const error = new Error(message);

  error.code = code;
  error.statusCode = 400;
  error.status = 400;
  error.field = field;

  if (details !== undefined) {
    error.details = details;
  }

  return error;
}

/* =========================================================
   PRODUCT ID VALIDATION
========================================================= */

function validateProductId(req, res, next) {
  const productId = req.params && req.params.productId;

  if (productId === undefined || productId === null) {
    return next(
      createValidationError(
        "Product ID is required.",
        "PRODUCT_ID_REQUIRED",
        "params.productId"
      )
    );
  }

  if (typeof productId !== "string") {
    return next(
      createValidationError(
        "Product ID must be a string.",
        "INVALID_PRODUCT_ID_TYPE",
        "params.productId"
      )
    );
  }

  const normalizedProductId = productId.trim().toLowerCase();

  if (!normalizedProductId) {
    return next(
      createValidationError(
        "Product ID is required.",
        "PRODUCT_ID_REQUIRED",
        "params.productId"
      )
    );
  }

  if (normalizedProductId.length < LIMITS.UUID_LENGTH) {
    return next(
      createValidationError(
        `Product ID must contain at least ${LIMITS.UUID_LENGTH} characters.`,
        "PRODUCT_ID_MIN_LENGTH",
        "params.productId"
      )
    );
  }

  if (normalizedProductId.length > LIMITS.UUID_LENGTH) {
    return next(
      createValidationError(
        `Product ID must not exceed ${LIMITS.UUID_LENGTH} characters.`,
        "PRODUCT_ID_MAX_LENGTH",
        "params.productId"
      )
    );
  }

  if (!UUID_V4_REGEX.test(normalizedProductId)) {
    return next(
      createValidationError(
        "Product ID must be a valid UUID v4.",
        "INVALID_PRODUCT_ID",
        "params.productId"
      )
    );
  }

  req.params.productId = normalizedProductId;

  return next();
}

/* =========================================================
   BODY VALIDATION
========================================================= */

function validateNutritionObject(req, res, next) {
  if (req.body === undefined || req.body === null) {
    return next(
      createValidationError(
        "Nutrition payload is required.",
        "PRODUCT_NUTRITION_BODY_REQUIRED",
        "body"
      )
    );
  }

  if (!isPlainObject(req.body)) {
    return next(
      createValidationError(
        "Nutrition payload must be a plain JSON object.",
        "PRODUCT_NUTRITION_BODY_TYPE",
        "body"
      )
    );
  }

  if (Object.keys(req.body).length === 0) {
    return next(
      createValidationError(
        "Nutrition payload cannot be empty.",
        "PRODUCT_NUTRITION_BODY_EMPTY",
        "body"
      )
    );
  }

  return next();
}

/* =========================================================
   SELLER ID PROTECTION
========================================================= */

function rejectClientSellerId(req, res, next) {
  if (isPlainObject(req.body) && hasOwn(req.body, "sellerId")) {
    return next(
      createValidationError(
        "sellerId must not be supplied by the client. Seller identity comes from the authenticated JWT.",
        "CLIENT_SELLER_ID_FORBIDDEN",
        "body.sellerId"
      )
    );
  }

  return next();
}

/* =========================================================
   PRODUCT ID BODY PROTECTION
========================================================= */

function rejectClientProductId(req, res, next) {
  if (isPlainObject(req.body) && hasOwn(req.body, "productId")) {
    return next(
      createValidationError(
        "productId must not be supplied in the nutrition body. Use the URL productId.",
        "CLIENT_PRODUCT_ID_FORBIDDEN",
        "body.productId"
      )
    );
  }

  return next();
}

/* =========================================================
   UNKNOWN FIELD VALIDATION
========================================================= */

function validateNutritionFields(req, res, next) {
  const nutrition = req.body;

  const unknownFields = Object.keys(nutrition).filter(
    (field) => !ALLOWED_NUTRITION_FIELDS.has(field)
  );

  if (unknownFields.length > 0) {
    return next(
      createValidationError(
        "Nutrition contains unsupported field(s).",
        "PRODUCT_NUTRITION_UNKNOWN_FIELD",
        "body",
        {
          fields: unknownFields,
          allowedFields: [...ALLOWED_NUTRITION_FIELDS],
        }
      )
    );
  }

  return next();
}

/* =========================================================
   VEG TYPE VALIDATION
========================================================= */

function validateVegType(req, res, next) {
  const nutrition = req.body;

  if (!hasOwn(nutrition, "vegType")) return next();

  if (nutrition.vegType === null || nutrition.vegType === undefined) {
    return next();
  }

  if (typeof nutrition.vegType !== "string") {
    return next(
      createValidationError(
        "vegType must be a string.",
        "NUTRITION_VEG_TYPE_INVALID",
        "body.vegType"
      )
    );
  }

  const normalized = nutrition.vegType.trim().toUpperCase();

  if (!normalized) {
    return next(
      createValidationError(
        "vegType cannot be empty.",
        "NUTRITION_VEG_TYPE_EMPTY",
        "body.vegType"
      )
    );
  }

  if (!VEG_TYPE_SET.has(normalized)) {
    return next(
      createValidationError(
        "vegType must be one of: VEG, NON_VEG, EGG, NOT_APPLICABLE.",
        "NUTRITION_VEG_TYPE_INVALID",
        "body.vegType",
        {
          allowed: ALLOWED_VEG_TYPES,
        }
      )
    );
  }

  req.body.vegType = normalized;

  return next();
}

/* =========================================================
   STRING FIELD VALIDATION
========================================================= */

function validateStringField(nutrition, field, errors, { min, max }) {
  if (!hasOwn(nutrition, field)) return;

  const value = nutrition[field];

  if (value === null) return;

  if (typeof value !== "string") {
    errors[field] = `${field} must be a string.`;
    return;
  }

  const normalized = value.trim();

  if (normalized.length === 0) {
    errors[field] = `${field} cannot be empty.`;
    return;
  }

  if (normalized.length < min) {
    errors[field] = `${field} must contain at least ${min} characters.`;
    return;
  }

  if (normalized.length > max) {
    errors[field] = `${field} must not exceed ${max} characters.`;
    return;
  }

  nutrition[field] = normalized;
}

/* =========================================================
   NUTRITION STRING FIELDS
========================================================= */

function validateNutritionStringFields(req, res, next) {
  const nutrition = req.body;
  const errors = {};

  for (const [field, limits] of Object.entries(STRING_FIELD_LIMITS)) {
    validateStringField(nutrition, field, errors, limits);
  }

  if (Object.keys(errors).length > 0) {
    return next(
      createValidationError(
        "Nutrition string field validation failed.",
        "PRODUCT_NUTRITION_FIELD_VALIDATION_ERROR",
        "body",
        errors
      )
    );
  }

  return next();
}

/* =========================================================
   BATCH NUMBER VALIDATION
========================================================= */

function validateBatchNumber(req, res, next) {
  if (!hasOwn(req.body, "batchNumber")) return next();

  const value = req.body.batchNumber;

  if (value === null) return next();

  if (typeof value !== "string") {
    return next(
      createValidationError(
        "batchNumber must be a string.",
        "BATCH_NUMBER_INVALID_TYPE",
        "body.batchNumber"
      )
    );
  }

  const normalized = value.trim();

  if (normalized.length < LIMITS.BATCH_NUMBER_MIN) {
    return next(
      createValidationError(
        `batchNumber must contain at least ${LIMITS.BATCH_NUMBER_MIN} characters.`,
        "BATCH_NUMBER_MIN_LENGTH",
        "body.batchNumber"
      )
    );
  }

  if (normalized.length > LIMITS.BATCH_NUMBER_MAX) {
    return next(
      createValidationError(
        `batchNumber must not exceed ${LIMITS.BATCH_NUMBER_MAX} characters.`,
        "BATCH_NUMBER_MAX_LENGTH",
        "body.batchNumber"
      )
    );
  }

  if (!LICENSE_CODE_REGEX.test(normalized)) {
    return next(
      createValidationError(
        "batchNumber may contain only letters, numbers, dot, slash, underscore and hyphen.",
        "BATCH_NUMBER_INVALID_FORMAT",
        "body.batchNumber"
      )
    );
  }

  req.body.batchNumber = normalized;

  return next();
}

/* =========================================================
   FSSAI LICENSE VALIDATION
========================================================= */

function validateFssaiLicense(req, res, next) {
  if (!hasOwn(req.body, "fssaiLicense")) return next();

  const value = req.body.fssaiLicense;

  if (value === null) return next();

  if (typeof value !== "string") {
    return next(
      createValidationError(
        "fssaiLicense must be a string.",
        "FSSAI_LICENSE_INVALID_TYPE",
        "body.fssaiLicense"
      )
    );
  }

  const normalized = value.trim().toUpperCase();

  if (normalized.length < LIMITS.FSSAI_LICENSE_MIN) {
    return next(
      createValidationError(
        `fssaiLicense must contain at least ${LIMITS.FSSAI_LICENSE_MIN} characters.`,
        "FSSAI_LICENSE_MIN_LENGTH",
        "body.fssaiLicense"
      )
    );
  }

  if (normalized.length > LIMITS.FSSAI_LICENSE_MAX) {
    return next(
      createValidationError(
        `fssaiLicense must not exceed ${LIMITS.FSSAI_LICENSE_MAX} characters.`,
        "FSSAI_LICENSE_MAX_LENGTH",
        "body.fssaiLicense"
      )
    );
  }

  if (!/^[A-Z0-9./_-]+$/.test(normalized)) {
    return next(
      createValidationError(
        "fssaiLicense may contain only letters, numbers, dot, slash, underscore and hyphen.",
        "FSSAI_LICENSE_INVALID_FORMAT",
        "body.fssaiLicense"
      )
    );
  }

  req.body.fssaiLicense = normalized;

  return next();
}

/* =========================================================
   STRICT DATE VALIDATION
========================================================= */

function parseStrictDate(value) {
  if (typeof value !== "string") return null;

  const normalized = value.trim();

  if (!normalized) return null;

  if (
    normalized.length < LIMITS.DATE_MIN_LENGTH ||
    normalized.length > LIMITS.DATE_MAX_LENGTH
  ) {
    return null;
  }

  let date;

  if (DATE_ONLY_REGEX.test(normalized)) {
    const [year, month, day] = normalized.split("-").map(Number);

    date = new Date(Date.UTC(year, month - 1, day));

    if (
      date.getUTCFullYear() !== year ||
      date.getUTCMonth() !== month - 1 ||
      date.getUTCDate() !== day
    ) {
      return null;
    }

    return date;
  }

  if (!ISO_DATE_TIME_REGEX.test(normalized)) return null;

  const timestamp = Date.parse(normalized);

  if (!Number.isFinite(timestamp)) return null;

  date = new Date(timestamp);

  if (Number.isNaN(date.getTime())) return null;

  return date;
}

/* =========================================================
   MANUFACTURING / EXPIRY DATE VALIDATION
========================================================= */

function validateNutritionDates(req, res, next) {
  const nutrition = req.body;
  const errors = {};

  for (const field of ["manufacturingDate", "expiryDate"]) {
    if (!hasOwn(nutrition, field)) continue;

    const value = nutrition[field];

    if (value === null) continue;

    if (typeof value !== "string") {
      errors[field] = `${field} must be a string.`;
      continue;
    }

    const trimmed = value.trim();

    if (!trimmed) {
      errors[field] = `${field} cannot be empty.`;
      continue;
    }

    const parsed = parseStrictDate(trimmed);

    if (!parsed) {
      errors[field] = `${field} must be a valid date in YYYY-MM-DD or ISO datetime format.`;
      continue;
    }

    nutrition[field] = trimmed;
  }

  if (Object.keys(errors).length > 0) {
    return next(
      createValidationError(
        "Nutrition date validation failed.",
        "PRODUCT_NUTRITION_DATE_VALIDATION_ERROR",
        "body",
        errors
      )
    );
  }

  if (
    hasOwn(nutrition, "manufacturingDate") &&
    hasOwn(nutrition, "expiryDate") &&
    nutrition.manufacturingDate !== null &&
    nutrition.expiryDate !== null
  ) {
    const manufacturingDate = parseStrictDate(nutrition.manufacturingDate);
    const expiryDate = parseStrictDate(nutrition.expiryDate);

    if (
      manufacturingDate &&
      expiryDate &&
      expiryDate.getTime() < manufacturingDate.getTime()
    ) {
      return next(
        createValidationError(
          "expiryDate must be greater than or equal to manufacturingDate.",
          "EXPIRY_DATE_BEFORE_MANUFACTURING_DATE",
          "body.expiryDate"
        )
      );
    }
  }

  return next();
}

/* =========================================================
   NUTRITION DATA VALIDATION
   ✅ Adds reserved-key rejection.
   ✅ Uses consistent error key naming.
========================================================= */

function validateNutritionData(req, res, next) {
  const nutritionData = req.body.nutritionData;

  if (nutritionData === undefined || nutritionData === null) {
    return next();
  }

  if (!isPlainObject(nutritionData)) {
    return next(
      createValidationError(
        "nutritionData must be a plain object.",
        "NUTRITION_DATA_INVALID",
        "body.nutritionData"
      )
    );
  }

  const entries = Object.entries(nutritionData);

  if (entries.length > LIMITS.NUTRITION_DATA_MAX_FIELDS) {
    return next(
      createValidationError(
        `nutritionData must not contain more than ${LIMITS.NUTRITION_DATA_MAX_FIELDS} fields.`,
        "NUTRITION_DATA_MAX_FIELDS",
        "body.nutritionData",
        {
          min: 0,
          max: LIMITS.NUTRITION_DATA_MAX_FIELDS,
          actual: entries.length,
        }
      )
    );
  }

  const errors = {};
  const normalizedData = {};
  const normalizedKeySet = new Set();

  for (const [originalKey, value] of entries) {
    const key = originalKey.trim();

    if (key.length < LIMITS.NUTRITION_DATA_KEY_MIN) {
      errors[originalKey] =
        `Nutrition data key must contain at least ${LIMITS.NUTRITION_DATA_KEY_MIN} character.`;
      continue;
    }

    if (key.length > LIMITS.NUTRITION_DATA_KEY_MAX) {
      errors[originalKey] =
        `Nutrition data key must not exceed ${LIMITS.NUTRITION_DATA_KEY_MAX} characters.`;
      continue;
    }

    if (RESERVED_NUTRITION_KEYS.has(key.toLowerCase())) {
      errors[originalKey] =
        `Nutrition data key "${key}" is not allowed.`;
      continue;
    }

    const duplicateKey = key.toLowerCase();

    if (normalizedKeySet.has(duplicateKey)) {
      errors[originalKey] = "Duplicate nutrition data key is not allowed.";
      continue;
    }

    normalizedKeySet.add(duplicateKey);

    /* STRING VALUE */
    if (typeof value === "string") {
      const normalizedValue = value.trim();

      if (normalizedValue.length < LIMITS.NUTRITION_DATA_STRING_MIN) {
        errors[originalKey] =
          `Nutrition data string value must contain at least ${LIMITS.NUTRITION_DATA_STRING_MIN} character.`;
        continue;
      }

      if (normalizedValue.length > LIMITS.NUTRITION_DATA_STRING_MAX) {
        errors[originalKey] =
          `Nutrition data string value must not exceed ${LIMITS.NUTRITION_DATA_STRING_MAX} characters.`;
        continue;
      }

      normalizedData[key] = normalizedValue;
      continue;
    }

    /* NUMBER VALUE */
    if (typeof value === "number") {
      if (!Number.isFinite(value)) {
        errors[originalKey] = "Nutrition data number must be finite.";
        continue;
      }

      if (
        value < LIMITS.NUTRITION_DATA_NUMBER_MIN ||
        value > LIMITS.NUTRITION_DATA_NUMBER_MAX
      ) {
        errors[originalKey] =
          `Nutrition data number must be between ${LIMITS.NUTRITION_DATA_NUMBER_MIN} and ${LIMITS.NUTRITION_DATA_NUMBER_MAX}.`;
        continue;
      }

      normalizedData[key] = value;
      continue;
    }

    errors[originalKey] =
      "Nutrition data value must be a string or finite number.";
  }

  if (Object.keys(errors).length > 0) {
    return next(
      createValidationError(
        "nutritionData validation failed.",
        "NUTRITION_DATA_FIELD_VALIDATION_ERROR",
        "body.nutritionData",
        errors
      )
    );
  }

  req.body.nutritionData = normalizedData;

  return next();
}

/* =========================================================
   NORMALIZE OPTIONAL NULL VALUES
========================================================= */

function normalizeOptionalNutritionFields(req, res, next) {
  const fields = Object.keys(STRING_FIELD_LIMITS);

  for (const field of fields) {
    if (!hasOwn(req.body, field)) continue;

    if (req.body[field] === null) continue;

    if (typeof req.body[field] === "string") {
      const normalized = req.body[field].trim();
      req.body[field] = normalized || null;
    }
  }

  return next();
}

/* =========================================================
   CENTRAL NUTRITION VALIDATION
   ---------------------------------------------------------
   This is the SINGLE call to the central validator.
========================================================= */

function validateNutritionWithCentralValidator(req, res, next) {
  try {
    const result = validateNutritionPayload(req.body, {
      required: true,
      allowEmpty: false,
      productId: req.params.productId,
    });

    if (!result) {
      return next(
        createValidationError(
          "Nutrition validator returned no result.",
          "PRODUCT_NUTRITION_VALIDATOR_EMPTY_RESULT"
        )
      );
    }

    if (result.valid === false) {
      return next(
        createValidationError(
          "Nutrition validation failed.",
          "PRODUCT_NUTRITION_VALIDATION_ERROR",
          "body",
          result.errors || {}
        )
      );
    }

    if (result.success === false) {
      return next(
        createValidationError(
          "Nutrition validation failed.",
          "PRODUCT_NUTRITION_VALIDATION_ERROR",
          "body",
          result.errors || {}
        )
      );
    }

    if (
      result.errors &&
      isPlainObject(result.errors) &&
      Object.keys(result.errors).length > 0
    ) {
      return next(
        createValidationError(
          "Nutrition validation failed.",
          "PRODUCT_NUTRITION_VALIDATION_ERROR",
          "body",
          result.errors
        )
      );
    }

    /* Prefer normalized output */
    if (result.normalized && isPlainObject(result.normalized)) {
      req.body = result.normalized;
    } else if (result.data && isPlainObject(result.data)) {
      req.body = result.data;
    }

    return next();
  } catch (error) {
    return next(error);
  }
}

/* =========================================================
   ✅ REMOVED validateFinalPayload
   ---------------------------------------------------------
   The central validator above already ran once. Running it
   again is redundant and could confuse the pipeline.

   If you need to attach the validated result to req for
   downstream use, do it inside `validateNutritionWithCentralValidator`
   (e.g., req.validatedNutrition = result.normalized).
========================================================= */

/* =========================================================
   ROUTE
   ---------------------------------------------------------
   POST
   /api/seller/products/:productId/nutrition
========================================================= */

router.post(
  "/:productId/nutrition",

  /* 1. productId* */
  validateProductId,

  /* 2. body* */
  validateNutritionObject,

  /* 3. sellerId security */
  rejectClientSellerId,

  /* 4. productId security */
  rejectClientProductId,

  /* 5. unknown fields */
  validateNutritionFields,

  /* 6. optional blank normalization */
  normalizeOptionalNutritionFields,

  /* 7. vegType enum */
  validateVegType,

  /* 8. string min/max */
  validateNutritionStringFields,

  /* 9. batch number format */
  validateBatchNumber,

  /* 10. FSSAI format */
  validateFssaiLicense,

  /* 11. dates + date relationship */
  validateNutritionDates,

  /* 12. nutritionData object */
  validateNutritionData,

  /* 13. category/rule-engine validation (single call) */
  validateNutritionWithCentralValidator,

  /* 14. controller */
  saveNutrition
);

/* =========================================================
   GET
   ---------------------------------------------------------
   GET
   /api/seller/products/:productId/nutrition
========================================================= */

router.get(
  "/:productId/nutrition",

  /* productId* */
  validateProductId,

  /* controller */
  getNutrition
);

/* =========================================================
   EXPORT
========================================================= */

module.exports = router;