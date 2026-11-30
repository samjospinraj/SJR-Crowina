"use strict";

/* =========================================================
   SJR CROWNIA — PRODUCT DETAIL VALIDATOR
   ---------------------------------------------------------
   Purpose:
   - Validate ProductDetail payload
   - Normalize text values
   - Enforce min/max limits
   - Support category-based conditional requirements
   - Validate productId UUID v4
   - Validate highlights/features arrays
   - Reject duplicate array values
   - Reject control characters
   - Return normalized payload
========================================================= */

/* =========================================================
   CONSTANTS
========================================================= */

/* REQUIRED FIELDS */
const REQUIRED_FIELDS = Object.freeze(["productId"]);

/* CONDITIONAL FIELDS */
const CONDITIONAL_FIELDS = Object.freeze([
  "ingredients",
  "benefits",
  "usage",
  "careInstructions",
  "safetyWarning",
  "whatsInTheBox",
  "materials",
  "importantInformation",
]);

/* Fast lookup */
const CONDITIONAL_FIELD_SET = new Set(CONDITIONAL_FIELDS);

/* LIMITS */
const LIMITS = Object.freeze({
  INGREDIENTS_MIN: 2,
  INGREDIENTS_MAX: 10000,

  BENEFITS_MIN: 2,
  BENEFITS_MAX: 10000,

  USAGE_MIN: 2,
  USAGE_MAX: 10000,

  CARE_MIN: 2,
  CARE_MAX: 10000,

  SAFETY_MIN: 2,
  SAFETY_MAX: 10000,

  BOX_MIN: 2,
  BOX_MAX: 10000,

  MATERIALS_MIN: 2,
  MATERIALS_MAX: 2000,

  IMPORTANT_INFO_MIN: 2,
  IMPORTANT_INFO_MAX: 10000,

  HIGHLIGHTS_MAX_COUNT: 20,
  HIGHLIGHT_MIN: 2,
  HIGHLIGHT_MAX: 200,

  FEATURES_MAX_COUNT: 30,
  FEATURE_MIN: 2,
  FEATURE_MAX: 200,

  UUID_LENGTH: 36,

  MAX_REQUIRED_FIELDS: 100,
});

/* UUID v4 */
const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/*
 * Control characters.
 * Excludes \t (0x09), \n (0x0A), \r (0x0D) — those are
 * collapsed by the trim() + text normalization pipeline.
 */
const CONTROL_CHARACTER_PATTERN =
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

/* Text field rules — single source of truth */
const TEXT_FIELD_RULES = Object.freeze({
  ingredients: {
    min: LIMITS.INGREDIENTS_MIN,
    max: LIMITS.INGREDIENTS_MAX,
  },
  benefits: {
    min: LIMITS.BENEFITS_MIN,
    max: LIMITS.BENEFITS_MAX,
  },
  usage: {
    min: LIMITS.USAGE_MIN,
    max: LIMITS.USAGE_MAX,
  },
  careInstructions: {
    min: LIMITS.CARE_MIN,
    max: LIMITS.CARE_MAX,
  },
  safetyWarning: {
    min: LIMITS.SAFETY_MIN,
    max: LIMITS.SAFETY_MAX,
  },
  whatsInTheBox: {
    min: LIMITS.BOX_MIN,
    max: LIMITS.BOX_MAX,
  },
  materials: {
    min: LIMITS.MATERIALS_MIN,
    max: LIMITS.MATERIALS_MAX,
  },
  importantInformation: {
    min: LIMITS.IMPORTANT_INFO_MIN,
    max: LIMITS.IMPORTANT_INFO_MAX,
  },
});

/* =========================================================
   HELPERS
========================================================= */

/* Strict plain-object check */
const isPlainObject = (value) => {
  if (value === null || typeof value !== "object") return false;
  if (Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
};

/* Provided value — empty / whitespace-only strings are missing. */
const isProvided = (value) =>
  value !== undefined &&
  value !== null &&
  !(typeof value === "string" && value.trim() === "");

/* Has control characters */
const hasControlCharacters = (value) =>
  typeof value === "string" && CONTROL_CHARACTER_PATTERN.test(value);

/* =========================================================
   UUID
========================================================= */

const normalizeUUID = (value) => {
  if (typeof value !== "string") return value;
  return value.trim().toLowerCase();
};

const isValidUUIDv4 = (value) => {
  if (typeof value !== "string") return false;
  const uuid = normalizeUUID(value);
  return uuid.length === LIMITS.UUID_LENGTH && UUID_V4_REGEX.test(uuid);
};

/* =========================================================
   TEXT NORMALIZATION
========================================================= */

const normalizeOptionalText = (value) => {
  if (
    value === undefined ||
    value === null ||
    (typeof value === "string" && value.trim() === "")
  ) {
    return null;
  }

  if (typeof value !== "string") return null;

  return value.trim();
};

/* =========================================================
   TEXT VALIDATION
========================================================= */

/**
 * Validate an optional text field.
 * Returns the trimmed value, or null on error / absence.
 * Errors are accumulated into `errors`.
 */
const checkText = (value, field, min, max, errors) => {
  /* Optional field not supplied */
  if (!isProvided(value)) return null;

  /* Must be string */
  if (typeof value !== "string") {
    errors[field] = `${field} must be text.`;
    return null;
  }

  const text = value.trim();

  /* Control characters */
  if (hasControlCharacters(text)) {
    errors[field] = `${field} contains invalid control characters.`;
    return null;
  }

  /* Minimum */
  if (text.length < min) {
    errors[field] = `${field} must be at least ${min} characters.`;
    return null;
  }

  /* Maximum */
  if (text.length > max) {
    errors[field] = `${field} cannot exceed ${max} characters.`;
    return null;
  }

  return text;
};

/* =========================================================
   REQUIRED FIELD VALIDATION
========================================================= */

const validateRequiredFields = (payload, errors, missing = []) => {
  REQUIRED_FIELDS.forEach((field) => {
    if (!isProvided(payload[field])) {
      errors[field] = `${field} is required.`;
      missing.push(field);
    }
  });
};

/* =========================================================
   CONDITIONAL REQUIRED FIELD VALIDATION
========================================================= */

const validateConditionalRequiredFields = (
  payload,
  requiredFields,
  errors,
  missing = []
) => {
  if (!Array.isArray(requiredFields)) {
    errors.requiredFields = "requiredFields must be an array.";
    return;
  }

  if (requiredFields.length > LIMITS.MAX_REQUIRED_FIELDS) {
    errors.requiredFields = `requiredFields cannot contain more than ${LIMITS.MAX_REQUIRED_FIELDS} items.`;
    return;
  }

  const seen = new Set();

  requiredFields.forEach((field, index) => {
    if (typeof field !== "string") {
      errors[`requiredFields.${index}`] =
        "Each required field must be text.";
      return;
    }

    const normalizedField = field.trim();

    if (!normalizedField) {
      errors[`requiredFields.${index}`] =
        "Required field name cannot be empty.";
      return;
    }

    if (!CONDITIONAL_FIELD_SET.has(normalizedField)) {
      errors[`requiredFields.${index}`] =
        `"${normalizedField}" is not a valid conditional detail field.`;
      return;
    }

    if (seen.has(normalizedField)) {
      errors[`requiredFields.${index}`] =
        `"${normalizedField}" is duplicated in requiredFields.`;
      return;
    }

    seen.add(normalizedField);

    if (!isProvided(payload[normalizedField])) {
      errors[normalizedField] =
        `${normalizedField} is required for this product category.`;
      missing.push(normalizedField);
    }
  });
};

/* =========================================================
   STRING ARRAY VALIDATION
========================================================= */

const validateStringArray = (
  value,
  field,
  maxCount,
  minLen,
  maxLen,
  errors,
  { allowEmpty = false } = {}
) => {
  if (!isProvided(value)) return null;

  if (!Array.isArray(value)) {
    errors[field] = `${field} must be an array.`;
    return null;
  }

  if (value.length === 0) {
    if (allowEmpty) return [];
    errors[field] = `${field} cannot be an empty array when provided.`;
    return null;
  }

  /* Report but do not abort */
  if (value.length > maxCount) {
    errors[field] = `${field} cannot contain more than ${maxCount} items.`;
  }

  const normalized = [];
  const seen = new Set();

  value.forEach((item, index) => {
    if (typeof item !== "string") {
      errors[`${field}.${index}`] =
        `${field} entry ${index + 1} must be text.`;
      return;
    }

    const trimmed = item.trim();

    if (trimmed.length === 0) {
      errors[`${field}.${index}`] =
        `${field} entry ${index + 1} cannot be empty.`;
      return;
    }

    if (hasControlCharacters(trimmed)) {
      errors[`${field}.${index}`] =
        `${field} entry ${index + 1} contains invalid control characters.`;
      return;
    }

    if (trimmed.length < minLen) {
      errors[`${field}.${index}`] =
        `${field} entry ${index + 1} must be at least ${minLen} characters.`;
      return;
    }

    if (trimmed.length > maxLen) {
      errors[`${field}.${index}`] =
        `${field} entry ${index + 1} cannot exceed ${maxLen} characters.`;
      return;
    }

    const duplicateKey = trimmed.toLowerCase();

    if (seen.has(duplicateKey)) {
      errors[`${field}.${index}`] =
        `${field} entry ${index + 1} is duplicated.`;
      return;
    }

    seen.add(duplicateKey);
    normalized.push(trimmed);
  });

  return normalized.length > 0 ? normalized : null;
};

/* =========================================================
   MAIN VALIDATOR
========================================================= */

/**
 * validateDetailPayload(payload, options)
 *
 * options:
 *   requiredFields    {string[]}  conditional fields to require
 *   strictNormalized  {boolean}   default true — return
 *                                 normalized = null when invalid
 *   allowEmptyArrays  {boolean}   default false — [] is invalid
 *                                 for highlights/features
 */
const validateDetailPayload = (payload = {}, options = {}) => {
  const errors = {};
  const missing = [];

  /* =======================================================
     PAYLOAD
  ======================================================= */

  if (!isPlainObject(payload)) {
    return {
      valid: false,
      errors: { detail: "Product details must be an object." },
      normalized: null,
      missing: [],
    };
  }

  /* =======================================================
     OPTIONS
  ======================================================= */

  if (!isPlainObject(options)) {
    return {
      valid: false,
      errors: { options: "Validation options must be an object." },
      normalized: null,
      missing: [],
    };
  }

  const strictNormalized =
    options.strictNormalized === undefined
      ? true
      : Boolean(options.strictNormalized);

  const allowEmptyArrays = Boolean(options.allowEmptyArrays);

  const requiredFields = Array.isArray(options.requiredFields)
    ? options.requiredFields
    : [];

  /* =======================================================
     REQUIRED FIELDS
  ======================================================= */

  validateRequiredFields(payload, errors, missing);

  /* =======================================================
     CONDITIONAL REQUIRED FIELDS
  ======================================================= */

  validateConditionalRequiredFields(
    payload,
    requiredFields,
    errors,
    missing
  );

  /* =======================================================
     PRODUCT ID *
     -------------------------------------------------------
     Single source of truth — no duplicate block.
  ======================================================= */

  let productId = null;

  if (isProvided(payload.productId)) {
    if (typeof payload.productId !== "string") {
      errors.productId = "productId must be a UUID v4.";
    } else if (!isValidUUIDv4(payload.productId)) {
      errors.productId = "productId must be a valid UUID v4.";
    } else {
      productId = normalizeUUID(payload.productId);
    }
  }
  /* If not provided, validateRequiredFields already added
     "productId is required." */

  /* =======================================================
     TEXT FIELDS
  ======================================================= */

  const textValues = {};

  for (const [field, rule] of Object.entries(TEXT_FIELD_RULES)) {
    textValues[field] = checkText(
      payload[field],
      field,
      rule.min,
      rule.max,
      errors
    );
  }

  /* =======================================================
     HIGHLIGHTS
  ======================================================= */

  const highlights = validateStringArray(
    payload.highlights,
    "highlights",
    LIMITS.HIGHLIGHTS_MAX_COUNT,
    LIMITS.HIGHLIGHT_MIN,
    LIMITS.HIGHLIGHT_MAX,
    errors,
    { allowEmpty: allowEmptyArrays }
  );

  /* =======================================================
     FEATURES
  ======================================================= */

  const features = validateStringArray(
    payload.features,
    "features",
    LIMITS.FEATURES_MAX_COUNT,
    LIMITS.FEATURE_MIN,
    LIMITS.FEATURE_MAX,
    errors,
    { allowEmpty: allowEmptyArrays }
  );

  /* =======================================================
     NORMALIZED PAYLOAD
     -------------------------------------------------------
     When a field has an error, its normalized value is null,
     so callers cannot accidentally persist an invalid value.
  ======================================================= */

  const hasError = (field) =>
    Object.prototype.hasOwnProperty.call(errors, field);

  const normalized = {
    productId,

    ingredients: hasError("ingredients") ? null : textValues.ingredients,
    benefits: hasError("benefits") ? null : textValues.benefits,
    usage: hasError("usage") ? null : textValues.usage,
    careInstructions: hasError("careInstructions")
      ? null
      : textValues.careInstructions,
    safetyWarning: hasError("safetyWarning")
      ? null
      : textValues.safetyWarning,
    whatsInTheBox: hasError("whatsInTheBox")
      ? null
      : textValues.whatsInTheBox,
    materials: hasError("materials") ? null : textValues.materials,
    importantInformation: hasError("importantInformation")
      ? null
      : textValues.importantInformation,

    highlights: hasError("highlights") ? null : highlights,
    features: hasError("features") ? null : features,
  };

  /* =======================================================
     FINAL RESULT
  ======================================================= */

  const valid = Object.keys(errors).length === 0;

  return {
    valid,
    errors,
    normalized: valid || !strictNormalized ? normalized : null,
    missing: valid ? [] : missing,
  };
};

/* =========================================================
   EXPORTS
========================================================= */

module.exports = {
  /* Constants */
  REQUIRED_FIELDS,
  CONDITIONAL_FIELDS,
  CONDITIONAL_FIELD_SET,
  LIMITS,
  TEXT_FIELD_RULES,
  UUID_V4_REGEX,
  CONTROL_CHARACTER_PATTERN,

  /* Helpers */
  isPlainObject,
  isProvided,
  isValidUUIDv4,
  hasControlCharacters,

  /* Normalizers */
  normalizeUUID,
  normalizeOptionalText,

  /* Field validators */
  checkText,
  validateRequiredFields,
  validateConditionalRequiredFields,
  validateStringArray,

  /* Main */
  validateDetailPayload,
};