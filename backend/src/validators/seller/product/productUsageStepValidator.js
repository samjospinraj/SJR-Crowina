"use strict";

/* =========================================================
   SJR CROWNIA
   PRODUCT USAGE STEP VALIDATOR

   FILE:
   src/validators/seller/product/productUsageStepValidator.js

   PURPOSE
   ---------------------------------------------------------
   • Validate a single product usage step
   • Validate multiple usage steps
   • Required (*) field validation
   • Automatic min/max validation
   • Strict data-type validation
   • Step number validation
   • ✅ Auto-assign stepNumber when missing
   • Duplicate step number prevention
   • Maximum usage-step limit
   • Unknown-field protection
   • Safe whitespace handling
   • Normalized output
   • Reusable constants/helpers
========================================================= */

/* =========================================================
   REQUIRED FIELDS
========================================================= */

const REQUIRED_FIELDS = Object.freeze([
  "title",
  "description",
]);

/* =========================================================
   OPTIONAL FIELDS
========================================================= */

const OPTIONAL_FIELDS = Object.freeze([
  "stepNumber",
]);

/* =========================================================
   ALLOWED FIELDS
========================================================= */

const ALLOWED_FIELDS = Object.freeze([
  ...REQUIRED_FIELDS,
  ...OPTIONAL_FIELDS,
]);

/* =========================================================
   DEFAULTS
   ---------------------------------------------------------
   stepNumber is intentionally NOT defaulted to a fixed value
   because the service auto-assigns it from the array index.
========================================================= */

const DEFAULTS = Object.freeze({
  stepNumber: null,
});

/* =========================================================
   LIMITS
========================================================= */

const LIMITS = Object.freeze({
  /* Step number */
  STEP_NUMBER_MIN: 1,
  STEP_NUMBER_MAX: 100,

  /* Title */
  TITLE_MIN: 2,
  TITLE_MAX: 150,

  /* Description */
  DESCRIPTION_MIN: 5,
  DESCRIPTION_MAX: 5000,

  /* Collection */
  MAX_STEPS: 100,

  /* ✅ Required fields array cap */
  MAX_REQUIRED_FIELDS: 20,
});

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

/* Provided value — undefined / null / empty string are missing */
const isProvided = (value) =>
  value !== undefined &&
  value !== null &&
  !(typeof value === "string" && value.trim() === "");

const isNonEmptyString = (value) =>
  typeof value === "string" && value.trim().length > 0;

/* Strict integer — rejects "1", true, 1.5 */
const isValidInteger = (value) =>
  typeof value === "number" &&
  Number.isFinite(value) &&
  Number.isInteger(value);

/* Normalize title: trim + collapse internal whitespace */
const normalizeText = (value) => {
  if (typeof value !== "string") return value;
  return value.trim().replace(/\s+/g, " ");
};

/* Normalize description: only outer trim (keeps newlines) */
const normalizeDescription = (value) => {
  if (typeof value !== "string") return value;
  return value.trim();
};

/* =========================================================
   REQUIRED FIELDS VALIDATOR
========================================================= */

const validateRequiredFields = (
  payload,
  errors,
  requiredFields = REQUIRED_FIELDS
) => {
  requiredFields.forEach((field) => {
    if (!isProvided(payload[field])) {
      errors[field] = `${field} is required.`;
    }
  });

  return errors;
};

/* =========================================================
   REQUIRED FIELDS OPTION VALIDATOR
   ---------------------------------------------------------
   ✅ FIX: returns [] on any error (does not fall back to
   REQUIRED_FIELDS) so the caller doesn't get confusing
   default errors when the input config is bad.
========================================================= */

const normalizeRequiredFields = (requiredFields, errors) => {
  /* Default */
  if (requiredFields === undefined) {
    return [...REQUIRED_FIELDS];
  }

  /* Type */
  if (!Array.isArray(requiredFields)) {
    errors.requiredFields = "requiredFields must be an array.";
    return [];
  }

  /* ✅ Cap on array size */
  if (requiredFields.length > LIMITS.MAX_REQUIRED_FIELDS) {
    errors.requiredFields =
      `requiredFields cannot contain more than ${LIMITS.MAX_REQUIRED_FIELDS} items.`;
    return [];
  }

  const normalized = [];
  const seen = new Set();
  let hasError = false;

  for (const field of requiredFields) {
    if (typeof field !== "string") {
      errors.requiredFields =
        "requiredFields must contain only field names.";
      hasError = true;
      continue;
    }

    const normalizedField = field.trim();

    if (!ALLOWED_FIELDS.includes(normalizedField)) {
      errors.requiredFields =
        `Unsupported required field "${normalizedField}".`;
      hasError = true;
      continue;
    }

    if (seen.has(normalizedField)) continue;
    seen.add(normalizedField);
    normalized.push(normalizedField);
  }

  if (hasError) return [];

  return normalized;
};

/* =========================================================
   UNKNOWN FIELD VALIDATION
   ---------------------------------------------------------
   ✅ FIX: per-field errors instead of one aggregate string.
========================================================= */

const validateUnknownFields = (payload, errors) => {
  const unknownFields = Object.keys(payload).filter(
    (field) => !ALLOWED_FIELDS.includes(field)
  );

  if (unknownFields.length > 0) {
    unknownFields.forEach((field) => {
      errors[field] = `"${field}" is not allowed in usage steps.`;
    });
  }

  return errors;
};

/* =========================================================
   STRING MIN / MAX VALIDATOR
========================================================= */

const validateStringLength = (
  value,
  field,
  min,
  max,
  errors,
  required = false
) => {
  if (!isProvided(value)) {
    if (required) {
      errors[field] = `${field} is required.`;
    }
    return false;
  }

  if (typeof value !== "string") {
    errors[field] = `${field} must be a string.`;
    return false;
  }

  const normalized = value.trim();

  if (normalized.length === 0) {
    if (required) {
      errors[field] = `${field} is required.`;
    }
    return false;
  }

  if (normalized.length < min) {
    errors[field] = `${field} must be at least ${min} characters.`;
    return false;
  }

  if (normalized.length > max) {
    errors[field] = `${field} cannot exceed ${max} characters.`;
    return false;
  }

  return true;
};

/* =========================================================
   STEP NUMBER VALIDATOR
========================================================= */

const validateStepNumber = (value, errors) => {
  if (!isProvided(value)) return true;

  if (!isValidInteger(value)) {
    errors.stepNumber = "Step number must be a whole number.";
    return false;
  }

  if (value < LIMITS.STEP_NUMBER_MIN) {
    errors.stepNumber =
      `Step number must be at least ${LIMITS.STEP_NUMBER_MIN}.`;
    return false;
  }

  if (value > LIMITS.STEP_NUMBER_MAX) {
    errors.stepNumber =
      `Step number cannot exceed ${LIMITS.STEP_NUMBER_MAX}.`;
    return false;
  }

  return true;
};

/* =========================================================
   ✅ NORMALIZE USAGE STEP PAYLOAD
   ---------------------------------------------------------
   Accepts stepNumberFallback for auto-assignment.
========================================================= */

const normalizeUsageStepPayload = (payload = {}, options = {}) => {
  if (!isPlainObject(payload)) return payload;

  const { stepNumberFallback = null } = options;

  const normalized = {};

  /* Title */
  if (Object.prototype.hasOwnProperty.call(payload, "title")) {
    normalized.title = normalizeText(payload.title);
  }

  /* Description */
  if (Object.prototype.hasOwnProperty.call(payload, "description")) {
    normalized.description = normalizeDescription(payload.description);
  }

  /* ✅ Step number with fallback */
  if (Object.prototype.hasOwnProperty.call(payload, "stepNumber")) {
    normalized.stepNumber = payload.stepNumber;
  } else {
    normalized.stepNumber =
      stepNumberFallback !== null && stepNumberFallback !== undefined
        ? stepNumberFallback
        : DEFAULTS.stepNumber;
  }

  return normalized;
};

/* =========================================================
   SINGLE USAGE STEP VALIDATOR
========================================================= */

const validateUsageStepPayload = (payload = {}, options = {}) => {
  const errors = {};

  /* Payload must be a plain object */
  if (!isPlainObject(payload)) {
    return {
      valid: false,
      errors: { usageStep: "Usage step must be an object." },
      normalized: null,
    };
  }

  /* Options must be a plain object */
  if (!isPlainObject(options)) {
    return {
      valid: false,
      errors: { options: "Validator options must be an object." },
      normalized: null,
    };
  }

  /* Unknown fields */
  validateUnknownFields(payload, errors);

  /* Required fields */
  const requiredFields = normalizeRequiredFields(
    options.requiredFields,
    errors
  );

  validateRequiredFields(payload, errors, requiredFields);

  /* Step number (optional) */
  validateStepNumber(payload.stepNumber, errors);

  /* Title */
  validateStringLength(
    payload.title,
    "title",
    LIMITS.TITLE_MIN,
    LIMITS.TITLE_MAX,
    errors,
    requiredFields.includes("title")
  );

  /* Description */
  validateStringLength(
    payload.description,
    "description",
    LIMITS.DESCRIPTION_MIN,
    LIMITS.DESCRIPTION_MAX,
    errors,
    requiredFields.includes("description")
  );

  const valid = Object.keys(errors).length === 0;

  return {
    valid,
    errors,
    normalized: valid
      ? normalizeUsageStepPayload(payload, {
          stepNumberFallback: options.stepNumberFallback,
        })
      : null,
  };
};

/* =========================================================
   ✅ USAGE STEP ARRAY VALIDATOR
   ---------------------------------------------------------
   Auto-assigns stepNumber when missing, using index + 1.
========================================================= */

const validateUsageStepArray = (steps = [], options = {}) => {
  /* Array type */
  if (!Array.isArray(steps)) {
    return {
      valid: false,
      errors: { usageSteps: "Usage steps must be an array." },
      normalized: null,
    };
  }

  /* Max steps */
  if (steps.length > LIMITS.MAX_STEPS) {
    return {
      valid: false,
      errors: {
        usageSteps: `Maximum ${LIMITS.MAX_STEPS} usage steps allowed.`,
      },
      normalized: null,
    };
  }

  /* Options */
  if (!isPlainObject(options)) {
    return {
      valid: false,
      errors: { options: "Validator options must be an object." },
      normalized: null,
    };
  }

  const errors = {};
  const normalized = [];
  const stepNumbers = new Set();

  steps.forEach((step, index) => {
    /* ✅ Auto-assign fallback per index */
    const result = validateUsageStepPayload(step, {
      ...options,
      stepNumberFallback: index + 1,
    });

    /* Copy per-step errors */
    if (!result.valid) {
      Object.entries(result.errors).forEach(([field, message]) => {
        errors[`usageSteps.${index}.${field}`] = message;
      });
    }

    /* ✅ Duplicate detection — include auto-assigned step numbers */
    if (isPlainObject(step)) {
      const rawStepNumber = step.stepNumber;
      const resolvedStepNumber = isProvided(rawStepNumber)
        ? rawStepNumber
        : index + 1;

      /* Only track when it's a valid integer within range */
      if (
        isValidInteger(resolvedStepNumber) &&
        resolvedStepNumber >= LIMITS.STEP_NUMBER_MIN &&
        resolvedStepNumber <= LIMITS.STEP_NUMBER_MAX
      ) {
        if (stepNumbers.has(resolvedStepNumber)) {
          errors[`usageSteps.${index}.stepNumber`] =
            `Duplicate step number ${resolvedStepNumber}.`;
        } else {
          stepNumbers.add(resolvedStepNumber);
        }
      }
    }

    /* Only include valid normalized rows */
    if (result.valid) {
      normalized.push(result.normalized);
    }
  });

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
  /* Validators */
  validateUsageStepPayload,
  validateUsageStepArray,

  /* Normalization */
  normalizeUsageStepPayload,

  /* Constants */
  REQUIRED_FIELDS,
  OPTIONAL_FIELDS,
  ALLOWED_FIELDS,
  DEFAULTS,
  LIMITS,

  /* Helpers */
  isPlainObject,
  isProvided,
  isNonEmptyString,
  isValidInteger,
  normalizeText,
  normalizeDescription,
  normalizeRequiredFields,
  validateRequiredFields,
  validateUnknownFields,
  validateStringLength,
  validateStepNumber,
};