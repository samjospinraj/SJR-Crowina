"use strict";

/* =========================================================
   SJR CROWNIA
   PRODUCT NUTRITION VALIDATOR

   FILE:
   src/validators/seller/product/productNutritionValidator.js

   PURPOSE
   ---------------------------------------------------------
   • Validate ProductNutrition payload
   • Automatic required (*) validation
   • Support category/rule-engine conditional required fields
   • Automatic type validation
   • Automatic min / max validation
   • UUID v4 validation
   • Enum validation
   • Nutrition JSON validation
   • Date validation
   • Manufacturing / expiry date relationship validation
   • Format validation
   • Normalization
   • No category business rules
     → those belong to the category/rule engine/service

   ✅ FOOD_DAIRY-only model — foodCategory removed.
========================================================= */

/* =========================================================
   ALLOWED ENUM VALUES
========================================================= */

const ALLOWED_VEG_TYPES = Object.freeze([
  "VEG",
  "NON_VEG",
  "EGG",
  "NOT_APPLICABLE",
]);

/* =========================================================
   REQUIRED FIELDS
   ---------------------------------------------------------
   Nutrition is a universal module within FOOD_DAIRY.

   There are NO universally required nutrition fields.

   The category/rule engine can dynamically provide:

   validateNutritionPayload(payload, {
     requiredFields: [
       "ingredients",
       "vegType",
     ],
   });

   NOTE: "foodCategory" is no longer a valid field.
========================================================= */

const REQUIRED_FIELDS = Object.freeze([]);

const CONDITIONAL_REQUIRED_FIELDS = Object.freeze([
  "vegType",
  "ingredients",
  "allergens",
  "servingSize",
  "netQuantity",
  "batchNumber",
  "fssaiLicense",
  "storageInstructions",
  "manufacturingDate",
  "expiryDate",
  "nutritionData",
]);

/* =========================================================
   LIMITS
========================================================= */

const LIMITS = Object.freeze({
  /* Ingredients */
  INGREDIENTS_MIN: 2,
  INGREDIENTS_MAX: 10000,

  /* Allergens */
  ALLERGENS_MIN: 2,
  ALLERGENS_MAX: 5000,

  /* Serving size */
  SERVING_SIZE_MIN: 1,
  SERVING_SIZE_MAX: 100,

  /* Net quantity */
  NET_QUANTITY_MIN: 1,
  NET_QUANTITY_MAX: 100,

  /* Batch number */
  BATCH_MIN: 2,
  BATCH_MAX: 100,

  /* FSSAI */
  FSSAI_MIN: 2,
  FSSAI_MAX: 100,

  /* Storage */
  STORAGE_MIN: 2,
  STORAGE_MAX: 5000,

  /* Nutrition JSON */
  NUTRITION_MAX_FIELDS: 50,

  NUTRITION_KEY_MIN: 1,
  NUTRITION_KEY_MAX: 100,

  NUTRITION_STRING_MIN: 1,
  NUTRITION_STRING_MAX: 200,

  /* Numeric nutrition values */
  NUTRITION_NUMBER_MIN: 0,
  NUTRITION_NUMBER_MAX: 999999999999,

  /* Maximum decimal places for numeric nutrition values */
  NUTRITION_NUMBER_MAX_DECIMALS: 6,

  /* productId */
  UUID_LENGTH: 36,

  /* ISO DATEONLY */
  DATEONLY_LENGTH: 10,

  /* ✅ Cap on requiredFields */
  MAX_REQUIRED_FIELDS: 20,
});

/* =========================================================
   REGEX
========================================================= */

const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const DATEONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const BATCH_NUMBER_REGEX = /^[A-Za-z0-9_./-]+$/;

const FSSAI_REGEX = /^[A-Z0-9./_-]+$/;

/* =========================================================
   RESERVED JSON KEYS
========================================================= */

const RESERVED_NUTRITION_KEYS = new Set([
  "__proto__",
  "prototype",
  "constructor",
]);

/* =========================================================
   HELPERS
========================================================= */

/* ✅ FIX: proper plain-object check */
const isPlainObject = (value) => {
  if (value === null || typeof value !== "object") return false;
  if (Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
};

const isProvided = (value) => value !== undefined && value !== null;

const hasValue = (value) => {
  if (!isProvided(value)) return false;
  if (typeof value === "string") return value.trim().length > 0;
  return true;
};

const normalizeUUID = (value) => {
  if (typeof value !== "string") return value;
  return value.trim().toLowerCase();
};

const isValidUUIDv4 = (value) => {
  if (typeof value !== "string") return false;
  const uuid = value.trim();
  if (uuid.length !== LIMITS.UUID_LENGTH) return false;
  return UUID_V4_REGEX.test(uuid);
};

const normalizeOptionalText = (value) => {
  if (!isProvided(value)) return null;
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

const normalizeRequiredText = (value) => {
  if (typeof value !== "string") return value;
  return value.trim();
};

const getDecimalPlaces = (value) => {
  if (typeof value !== "number" || !Number.isFinite(value)) return 0;
  const stringValue = String(value);
  if (!stringValue.includes(".")) return 0;
  return stringValue.split(".")[1].length;
};

/* ✅ FIX: removed dead branch; safe-magnitude check added */
const validateNutritionNumber = (value, key) => {
  if (typeof value !== "number") {
    return {
      valid: false,
      message: `Nutrition value for "${key}" must be a number.`,
    };
  }

  if (!Number.isFinite(value)) {
    return {
      valid: false,
      message: `Nutrition value for "${key}" must be a finite number.`,
    };
  }

  if (Math.abs(value) > Number.MAX_SAFE_INTEGER) {
    return {
      valid: false,
      message: `Nutrition value for "${key}" exceeds the safe numeric range.`,
    };
  }

  if (value < LIMITS.NUTRITION_NUMBER_MIN) {
    return {
      valid: false,
      message: `Nutrition value for "${key}" cannot be less than ${LIMITS.NUTRITION_NUMBER_MIN}.`,
    };
  }

  if (value > LIMITS.NUTRITION_NUMBER_MAX) {
    return {
      valid: false,
      message: `Nutrition value for "${key}" cannot exceed ${LIMITS.NUTRITION_NUMBER_MAX}.`,
    };
  }

  if (getDecimalPlaces(value) > LIMITS.NUTRITION_NUMBER_MAX_DECIMALS) {
    return {
      valid: false,
      message: `Nutrition value for "${key}" cannot contain more than ${LIMITS.NUTRITION_NUMBER_MAX_DECIMALS} decimal places.`,
    };
  }

  return { valid: true };
};

/* =========================================================
   REQUIRED FIELDS CONFIGURATION
   ---------------------------------------------------------
   ✅ Removed foodCategory.
   ✅ Added MAX_REQUIRED_FIELDS cap.
========================================================= */

const validateRequiredFields = (payload, requiredFields, errors) => {
  if (!Array.isArray(requiredFields)) {
    errors.requiredFields = "requiredFields must be an array.";
    return;
  }

  /* ✅ Cap on array size */
  if (requiredFields.length > LIMITS.MAX_REQUIRED_FIELDS) {
    errors.requiredFields =
      `requiredFields cannot contain more than ${LIMITS.MAX_REQUIRED_FIELDS} items.`;
    return;
  }

  const seen = new Set();

  for (const field of requiredFields) {
    if (typeof field !== "string") {
      errors.requiredFields = "Every requiredFields entry must be text.";
      continue;
    }

    const normalizedField = field.trim();

    if (!CONDITIONAL_REQUIRED_FIELDS.includes(normalizedField)) {
      errors.requiredFields =
        errors.requiredFields ||
        `Invalid required nutrition field "${field}".`;
      continue;
    }

    if (seen.has(normalizedField)) {
      errors.requiredFields =
        errors.requiredFields ||
        `Duplicate required nutrition field "${normalizedField}".`;
      continue;
    }

    seen.add(normalizedField);

    if (!hasValue(payload[normalizedField])) {
      errors[normalizedField] = `${normalizedField} is required.`;
    }
  }
};

/* =========================================================
   TEXT FIELD
========================================================= */

const checkText = (value, field, min, max, errors, required = false) => {
  if (!hasValue(value)) {
    if (required) {
      errors[field] = `${field} is required.`;
    }
    return null;
  }

  if (typeof value !== "string") {
    errors[field] = `${field} must be text.`;
    return null;
  }

  const trimmed = value.trim();

  if (trimmed.length === 0) {
    if (required) {
      errors[field] = `${field} is required.`;
    } else {
      errors[field] = `${field} cannot be empty.`;
    }
    return null;
  }

  if (trimmed.length < min) {
    errors[field] = `${field} must contain at least ${min} characters.`;
    return null;
  }

  if (trimmed.length > max) {
    errors[field] = `${field} cannot exceed ${max} characters.`;
    return null;
  }

  return trimmed;
};

/* =========================================================
   DATEONLY
========================================================= */

const normalizeAndValidateDateOnly = (
  value,
  field,
  errors,
  required = false
) => {
  if (!hasValue(value)) {
    if (required) {
      errors[field] = `${field} is required.`;
    }
    return null;
  }

  if (typeof value !== "string") {
    errors[field] = `${field} must be a date in YYYY-MM-DD format.`;
    return null;
  }

  const date = value.trim();

  /* ✅ Regex already enforces exact length; length check removed */
  if (!DATEONLY_REGEX.test(date)) {
    errors[field] = `${field} must be in YYYY-MM-DD format.`;
    return null;
  }

  const [year, month, day] = date.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));

  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    errors[field] = `${field} must be a valid calendar date.`;
    return null;
  }

  return date;
};

/* =========================================================
   NUTRITION DATA
========================================================= */

const validateNutritionData = (data, errors, required = false) => {
  if (!hasValue(data)) {
    if (required) {
      errors.nutritionData = "nutritionData is required.";
    }
    return null;
  }

  if (!isPlainObject(data)) {
    errors.nutritionData = "nutritionData must be an object.";
    return null;
  }

  const keys = Object.keys(data);

  if (keys.length === 0) {
    if (required) {
      errors.nutritionData = "nutritionData must contain at least one field.";
    }
    return {};
  }

  if (keys.length > LIMITS.NUTRITION_MAX_FIELDS) {
    errors.nutritionData =
      `nutritionData cannot contain more than ${LIMITS.NUTRITION_MAX_FIELDS} fields.`;
    return null;
  }

  const normalizedData = {};
  const normalizedKeySet = new Set();

  for (const key of keys) {
    const trimmedKey = key.trim();

    if (trimmedKey.length === 0) {
      errors.nutritionData = "Nutrition field name cannot be empty.";
      return null;
    }

    if (trimmedKey.length > LIMITS.NUTRITION_KEY_MAX) {
      errors.nutritionData =
        `Nutrition field "${key}" cannot exceed ${LIMITS.NUTRITION_KEY_MAX} characters.`;
      return null;
    }

    if (RESERVED_NUTRITION_KEYS.has(trimmedKey.toLowerCase())) {
      errors.nutritionData = `Nutrition field "${key}" is not allowed.`;
      return null;
    }

    const normalizedKey = trimmedKey.toLowerCase();

    if (normalizedKeySet.has(normalizedKey)) {
      errors.nutritionData = `Duplicate nutrition field "${trimmedKey}".`;
      return null;
    }

    normalizedKeySet.add(normalizedKey);

    const value = data[key];

    /* STRING */
    if (typeof value === "string") {
      const trimmedValue = value.trim();

      if (trimmedValue.length < LIMITS.NUTRITION_STRING_MIN) {
        errors.nutritionData =
          `Nutrition value for "${trimmedKey}" cannot be empty.`;
        return null;
      }

      if (trimmedValue.length > LIMITS.NUTRITION_STRING_MAX) {
        errors.nutritionData =
          `Nutrition value for "${trimmedKey}" cannot exceed ${LIMITS.NUTRITION_STRING_MAX} characters.`;
        return null;
      }

      normalizedData[trimmedKey] = trimmedValue;
      continue;
    }

    /* NUMBER */
    if (typeof value === "number") {
      const numberValidation = validateNutritionNumber(value, trimmedKey);

      if (!numberValidation.valid) {
        errors.nutritionData = numberValidation.message;
        return null;
      }

      normalizedData[trimmedKey] = value;
      continue;
    }

    /* INVALID */
    errors.nutritionData =
      `Nutrition value for "${trimmedKey}" must be a string or number.`;
    return null;
  }

  return normalizedData;
};

/* =========================================================
   MAIN VALIDATOR
========================================================= */

const validateNutritionPayload = (payload = {}, options = {}) => {
  const errors = {};
  const normalized = {};

  /* ✅ Payload check */
  if (!isPlainObject(payload)) {
    return {
      valid: false,
      errors: { nutrition: "Nutrition must be an object." },
      normalized: null,
    };
  }

  /* ✅ Options check */
  if (
    options !== undefined &&
    options !== null &&
    !isPlainObject(options)
  ) {
    errors.options = "Validator options must be an object.";
  }

  const safeOptions = isPlainObject(options) ? options : {};
  const providedRequiredFields = safeOptions.requiredFields;

  let requiredFields = [...REQUIRED_FIELDS];

  if (providedRequiredFields !== undefined) {
    if (!Array.isArray(providedRequiredFields)) {
      errors.requiredFields = "requiredFields must be an array.";
    } else {
      requiredFields = [
        ...new Set([...REQUIRED_FIELDS, ...providedRequiredFields]),
      ];
    }
  }

  /* REQUIRED */
  if (!errors.requiredFields) {
    validateRequiredFields(payload, requiredFields, errors);
  }

  /* PRODUCT ID (optional) */
  if (isProvided(payload.productId)) {
    const productId = normalizeUUID(payload.productId);
    if (!isValidUUIDv4(productId)) {
      errors.productId = "productId must be a valid UUID v4.";
    } else {
      normalized.productId = productId;
    }
  }

  /* ✅ FOOD CATEGORY — removed */

  /* VEG TYPE */
  if (hasValue(payload.vegType)) {
    if (typeof payload.vegType !== "string") {
      errors.vegType = "vegType must be text.";
    } else {
      const vegType = payload.vegType.trim().toUpperCase();

      if (!ALLOWED_VEG_TYPES.includes(vegType)) {
        errors.vegType =
          `vegType must be one of: ${ALLOWED_VEG_TYPES.join(", ")}.`;
      } else {
        normalized.vegType = vegType;
      }
    }
  } else if (requiredFields.includes("vegType")) {
    errors.vegType = "vegType is required.";
  }

  /* INGREDIENTS */
  const ingredients = checkText(
    payload.ingredients,
    "ingredients",
    LIMITS.INGREDIENTS_MIN,
    LIMITS.INGREDIENTS_MAX,
    errors,
    requiredFields.includes("ingredients")
  );
  if (ingredients !== null) normalized.ingredients = ingredients;

  /* ALLERGENS */
  const allergens = checkText(
    payload.allergens,
    "allergens",
    LIMITS.ALLERGENS_MIN,
    LIMITS.ALLERGENS_MAX,
    errors,
    requiredFields.includes("allergens")
  );
  if (allergens !== null) normalized.allergens = allergens;

  /* SERVING SIZE */
  const servingSize = checkText(
    payload.servingSize,
    "servingSize",
    LIMITS.SERVING_SIZE_MIN,
    LIMITS.SERVING_SIZE_MAX,
    errors,
    requiredFields.includes("servingSize")
  );
  if (servingSize !== null) normalized.servingSize = servingSize;

  /* NET QUANTITY */
  const netQuantity = checkText(
    payload.netQuantity,
    "netQuantity",
    LIMITS.NET_QUANTITY_MIN,
    LIMITS.NET_QUANTITY_MAX,
    errors,
    requiredFields.includes("netQuantity")
  );
  if (netQuantity !== null) normalized.netQuantity = netQuantity;

  /* STORAGE INSTRUCTIONS */
  const storageInstructions = checkText(
    payload.storageInstructions,
    "storageInstructions",
    LIMITS.STORAGE_MIN,
    LIMITS.STORAGE_MAX,
    errors,
    requiredFields.includes("storageInstructions")
  );
  if (storageInstructions !== null) {
    normalized.storageInstructions = storageInstructions;
  }

  /* BATCH NUMBER */
  if (hasValue(payload.batchNumber)) {
    if (typeof payload.batchNumber !== "string") {
      errors.batchNumber = "batchNumber must be text.";
    } else {
      const batch = payload.batchNumber.trim();

      if (batch.length < LIMITS.BATCH_MIN) {
        errors.batchNumber =
          `batchNumber must contain at least ${LIMITS.BATCH_MIN} characters.`;
      } else if (batch.length > LIMITS.BATCH_MAX) {
        errors.batchNumber =
          `batchNumber cannot exceed ${LIMITS.BATCH_MAX} characters.`;
      } else if (!BATCH_NUMBER_REGEX.test(batch)) {
        errors.batchNumber =
          "batchNumber may contain only letters, numbers, underscore, dot, slash and hyphen.";
      } else {
        normalized.batchNumber = batch;
      }
    }
  } else if (requiredFields.includes("batchNumber")) {
    errors.batchNumber = "batchNumber is required.";
  }

  /* FSSAI LICENSE */
  if (hasValue(payload.fssaiLicense)) {
    if (typeof payload.fssaiLicense !== "string") {
      errors.fssaiLicense = "fssaiLicense must be text.";
    } else {
      const fssai = payload.fssaiLicense.trim().toUpperCase();

      if (fssai.length < LIMITS.FSSAI_MIN) {
        errors.fssaiLicense =
          `fssaiLicense must contain at least ${LIMITS.FSSAI_MIN} characters.`;
      } else if (fssai.length > LIMITS.FSSAI_MAX) {
        errors.fssaiLicense =
          `fssaiLicense cannot exceed ${LIMITS.FSSAI_MAX} characters.`;
      } else if (!FSSAI_REGEX.test(fssai)) {
        errors.fssaiLicense = "fssaiLicense contains invalid characters.";
      } else {
        normalized.fssaiLicense = fssai;
      }
    }
  } else if (requiredFields.includes("fssaiLicense")) {
    errors.fssaiLicense = "fssaiLicense is required.";
  }

  /* MANUFACTURING DATE */
  const manufacturingDate = normalizeAndValidateDateOnly(
    payload.manufacturingDate,
    "manufacturingDate",
    errors,
    requiredFields.includes("manufacturingDate")
  );
  if (manufacturingDate !== null) {
    normalized.manufacturingDate = manufacturingDate;
  }

  /* EXPIRY DATE */
  const expiryDate = normalizeAndValidateDateOnly(
    payload.expiryDate,
    "expiryDate",
    errors,
    requiredFields.includes("expiryDate")
  );
  if (expiryDate !== null) {
    normalized.expiryDate = expiryDate;
  }

  /* DATE RELATIONSHIP */
  if (manufacturingDate && expiryDate) {
    const manufacturingTime = Date.parse(`${manufacturingDate}T00:00:00.000Z`);
    const expiryTime = Date.parse(`${expiryDate}T00:00:00.000Z`);

    if (expiryTime < manufacturingTime) {
      errors.expiryDate = "expiryDate cannot be before manufacturingDate.";
    }
  }

  /* NUTRITION DATA */
  const nutritionData = validateNutritionData(
    payload.nutritionData,
    errors,
    requiredFields.includes("nutritionData")
  );
  if (nutritionData !== null) {
    normalized.nutritionData = nutritionData;
  }

  /* FINAL */
  const valid = Object.keys(errors).length === 0;

  return {
    valid,
    errors,
    normalized: valid ? normalized : null,
  };
};

/* =========================================================
   EXPORTS
========================================================= */

module.exports = {
  /* Main validators */
  validateNutritionPayload,
  validateNutritionData,

  /* Required-field configuration */
  REQUIRED_FIELDS,
  CONDITIONAL_REQUIRED_FIELDS,

  /* Limits */
  LIMITS,

  /* Enum */
  ALLOWED_VEG_TYPES,

  /* Regex */
  UUID_V4_REGEX,
  DATEONLY_REGEX,
  BATCH_NUMBER_REGEX,
  FSSAI_REGEX,

  /* Helpers */
  isPlainObject,
  isProvided,
  hasValue,
  normalizeUUID,
  normalizeOptionalText,
  normalizeRequiredText,
  isValidUUIDv4,
  getDecimalPlaces,
  validateNutritionNumber,
  validateRequiredFields,
  checkText,
  normalizeAndValidateDateOnly,
};