"use strict";

/* =========================================================
   SJR CROWNIA
   PRODUCT WARRANTY VALIDATOR

   FILE:
   src/validators/seller/product/productWarrantyValidator.js

   PURPOSE
   ---------------------------------------------------------
   • Validate ProductWarranty payload
   • Required (*) validation
   • Automatic type validation
   • Automatic min / max validation
   • Conditional required validation
   • Strict boolean validation
   • Strict unknown-key rejection
   • UUID v4 validation
   • Support category-specific required fields
   • Payload normalization
   • Cross-field validation
   • Keep product-type business rules separate
========================================================= */


/* =========================================================
   REQUIRED FIELDS
   ---------------------------------------------------------
   Universal required field:
   • available

   Conditional required fields:
   When available = true:
   • duration
   • type
   • provider
   • serviceCenter
========================================================= */

const REQUIRED_FIELDS = Object.freeze([
  "available",
]);


/* =========================================================
   CONDITIONAL REQUIRED FIELDS
========================================================= */

const CONDITIONAL_REQUIRED_FIELDS = Object.freeze({
  AVAILABLE: Object.freeze([
    "duration",
    "type",
    "provider",
    "serviceCenter",
  ]),
});


/* =========================================================
   REQUIRED FIELD RULES
   ---------------------------------------------------------
   Single source of truth for:
   • Required validation
   • Type validation
   • Min/max validation
   • Documentation
========================================================= */

const REQUIRED_FIELD_RULES = Object.freeze({

  /* -------------------------------------------------------
     AVAILABLE *
  ------------------------------------------------------- */

  available: Object.freeze({
    type: "boolean",
    required: true,
    default: false,
  }),


  /* -------------------------------------------------------
     PRODUCT ID
     Optional because service may inject it.
  ------------------------------------------------------- */

  productId: Object.freeze({
    type: "uuid",
    required: false,
  }),


  /* -------------------------------------------------------
     DURATION
  ------------------------------------------------------- */

  duration: Object.freeze({
    type: "string",
    min: 2,
    max: 80,
    required: false,
    requiredWhen: "available === true",
  }),


  /* -------------------------------------------------------
     TYPE
  ------------------------------------------------------- */

  type: Object.freeze({
    type: "string",
    min: 2,
    max: 80,
    required: false,
    requiredWhen: "available === true",
  }),


  /* -------------------------------------------------------
     PROVIDER
  ------------------------------------------------------- */

  provider: Object.freeze({
    type: "string",
    min: 2,
    max: 180,
    required: false,
    requiredWhen: "available === true",
  }),


  /* -------------------------------------------------------
     DESCRIPTION
  ------------------------------------------------------- */

  description: Object.freeze({
    type: "string",
    min: 5,
    max: 5000,
    required: false,
  }),


  /* -------------------------------------------------------
     CONDITIONS
  ------------------------------------------------------- */

  conditions: Object.freeze({
    type: "string",
    min: 2,
    max: 5000,
    required: false,
  }),


  /* -------------------------------------------------------
     EXCLUSIONS
  ------------------------------------------------------- */

  exclusions: Object.freeze({
    type: "string",
    min: 2,
    max: 5000,
    required: false,
  }),


  /* -------------------------------------------------------
     SERVICE CENTER
  ------------------------------------------------------- */

  serviceCenter: Object.freeze({
    type: "string",
    min: 2,
    max: 500,
    required: false,
    requiredWhen: "available === true",
  }),

});


/* =========================================================
   ALLOWED KEYS
   ---------------------------------------------------------
   Strict whitelist.
========================================================= */

const ALLOWED_KEYS = Object.freeze(
  new Set(
    Object.keys(
      REQUIRED_FIELD_RULES
    )
  )
);


/* =========================================================
   LIMITS
========================================================= */

const WARRANTY_LIMITS = Object.freeze({

  PRODUCT_ID_LENGTH: 36,

  DURATION: Object.freeze({
    MIN: 2,
    MAX: 80,
  }),

  TYPE: Object.freeze({
    MIN: 2,
    MAX: 80,
  }),

  PROVIDER: Object.freeze({
    MIN: 2,
    MAX: 180,
  }),

  DESCRIPTION: Object.freeze({
    MIN: 5,
    MAX: 5000,
  }),

  CONDITIONS: Object.freeze({
    MIN: 2,
    MAX: 5000,
  }),

  EXCLUSIONS: Object.freeze({
    MIN: 2,
    MAX: 5000,
  }),

  SERVICE_CENTER: Object.freeze({
    MIN: 2,
    MAX: 500,
  }),

});


/* =========================================================
   DEFAULTS
========================================================= */

const DEFAULTS = Object.freeze({
  AVAILABLE: false,
});


/* =========================================================
   HELPERS
========================================================= */


/**
 * Check plain object.
 */
const isPlainObject = (value) => {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    (
      Object.getPrototypeOf(value) === Object.prototype ||
      Object.getPrototypeOf(value) === null
    )
  );
};


/**
 * Check whether value is provided.
 *
 * undefined -> absent
 * null      -> absent
 * ""        -> absent
 * "   "     -> absent
 * false     -> provided
 * 0         -> provided
 */
const isProvided = (value) => {
  return (
    value !== undefined &&
    value !== null &&
    !(
      typeof value === "string" &&
      value.trim() === ""
    )
  );
};


/**
 * Check non-empty string.
 */
const isNonEmptyString = (value) => {
  return (
    typeof value === "string" &&
    value.trim().length > 0
  );
};


/**
 * Normalize optional string.
 *
 * Blank string -> null.
 */
const normalizeOptionalString = (value) => {
  if (
    value === undefined ||
    value === null
  ) {
    return null;
  }

  if (
    typeof value !== "string"
  ) {
    return value;
  }

  const trimmed = value.trim();

  return trimmed === ""
    ? null
    : trimmed;
};


/**
 * Normalize UUID.
 */
const normalizeUUID = (value) => {
  if (
    typeof value !== "string"
  ) {
    return value;
  }

  return value
    .trim()
    .toLowerCase();
};


/**
 * Validate UUID v4.
 */
const isValidUUIDv4 = (value) => {
  if (
    typeof value !== "string"
  ) {
    return false;
  }

  return /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    .test(value.trim());
};


/**
 * Validate boolean strictly.
 */
const isValidBoolean = (value) => {
  return typeof value === "boolean";
};


/* =========================================================
   STRING VALIDATION
========================================================= */


/**
 * Validate string with min/max.
 */
const validateString = (
  value,
  field,
  min,
  max,
  errors,
  label = field
) => {
  if (
    typeof value !== "string"
  ) {
    errors[field] =
      `${label} must be text.`;
    return false;
  }

  const trimmed = value.trim();

  if (trimmed.length === 0) {
    errors[field] =
      `${label} cannot be empty.`;
    return false;
  }

  if (trimmed.length < min) {
    errors[field] =
      `${label} must be at least ${min} characters.`;
    return false;
  }

  if (trimmed.length > max) {
    errors[field] =
      `${label} cannot exceed ${max} characters.`;
    return false;
  }

  return true;
};


/**
 * Validate required string.
 */
const validateRequiredString = (
  payload,
  field,
  min,
  max,
  errors,
  message
) => {
  if (!isProvided(payload[field])) {
    errors[field] =
      message || `${field} is required.`;
    return false;
  }

  return validateString(
    payload[field],
    field,
    min,
    max,
    errors
  );
};


/**
 * Validate required boolean.
 */
const validateRequiredBoolean = (
  payload,
  field,
  errors
) => {
  if (
    payload[field] === undefined ||
    payload[field] === null
  ) {
    errors[field] =
      `${field} is required.`;
    return false;
  }

  if (!isValidBoolean(payload[field])) {
    errors[field] =
      `${field} must be true or false.`;
    return false;
  }

  return true;
};


/**
 * Validate optional boolean.
 */
const validateOptionalBoolean = (
  payload,
  field,
  errors
) => {
  if (
    payload[field] === undefined ||
    payload[field] === null
  ) {
    return true;
  }

  if (!isValidBoolean(payload[field])) {
    errors[field] =
      `${field} must be true or false.`;
    return false;
  }

  return true;
};


/* =========================================================
   PRODUCT ID VALIDATION
========================================================= */

const validateProductId = (
  payload,
  errors
) => {
  if (!isProvided(payload.productId)) {
    return null;
  }

  if (
    typeof payload.productId !== "string"
  ) {
    errors.productId =
      "productId must be text.";
    return null;
  }

  const productId = payload.productId.trim();

  if (
    productId.length !==
    WARRANTY_LIMITS.PRODUCT_ID_LENGTH
  ) {
    errors.productId =
      "productId must contain exactly 36 characters.";
    return null;
  }

  if (!isValidUUIDv4(productId)) {
    errors.productId =
      "productId must be a valid UUID v4.";
    return null;
  }

  return normalizeUUID(productId);
};


/* =========================================================
   CONFIGURED REQUIRED FIELDS
   ---------------------------------------------------------
   Supports category/service-specific requirements.

   Example:

   validateWarrantyPayload(payload, {
     requiredFields: [
       "description"
     ]
   });
========================================================= */

const validateConfiguredRequiredFields = (
  payload,
  errors,
  requiredFields = []
) => {
  if (requiredFields === undefined) {
    return;
  }

  if (!Array.isArray(requiredFields)) {
    errors.requiredFields =
      "requiredFields must be an array.";
    return;
  }

  const uniqueFields = [...new Set(requiredFields)];

  const messages = [];

  uniqueFields.forEach((field) => {
    if (typeof field !== "string") {
      messages.push(
        "Every required field name must be text."
      );
      return;
    }

    if (!ALLOWED_KEYS.has(field)) {
      messages.push(
        `Unsupported required field '${field}'. ` +
        `Allowed fields: ${[...ALLOWED_KEYS].join(", ")}.`
      );
      return;
    }

    if (!isProvided(payload[field])) {
      errors[field] =
        `${field} is required.`;
    }
  });

  if (messages.length > 0) {
    errors.requiredFields =
      messages.join(" ");
  }
};


/* =========================================================
   UNKNOWN KEY REJECTION
========================================================= */

const validateUnknownKeys = (
  payload,
  errors
) => {
  Object.keys(payload).forEach((key) => {
    if (!ALLOWED_KEYS.has(key)) {
      errors[key] =
        `Unknown warranty field "${key}". ` +
        `Allowed fields: ${[...ALLOWED_KEYS].join(", ")}.`;
    }
  });
};


/* =========================================================
   CONDITIONAL REQUIRED VALIDATION
========================================================= */

const validateConditionalFields = (
  payload,
  errors
) => {
  /*
   * Only run the conditional rule when
   * available has been correctly supplied.
   */
  if (payload.available !== true) {
    return;
  }

  const fields =
    CONDITIONAL_REQUIRED_FIELDS.AVAILABLE;

  fields.forEach((field) => {
    const rule = REQUIRED_FIELD_RULES[field];

    if (!rule) {
      return;
    }

    /* ---------------------------------------------------
       Required check
    --------------------------------------------------- */

    if (!isProvided(payload[field])) {
      errors[field] =
        `${field} is required when warranty is available.`;
      return;
    }

    /* ---------------------------------------------------
       String validation
    --------------------------------------------------- */

    validateString(
      payload[field],
      field,
      rule.min,
      rule.max,
      errors
    );
  });
};


/* =========================================================
   OPTIONAL STRING VALIDATION
========================================================= */

const validateOptionalStringFields = (
  payload,
  errors
) => {
  const fields = [
    { field: "duration",     limits: WARRANTY_LIMITS.DURATION },
    { field: "type",         limits: WARRANTY_LIMITS.TYPE },
    { field: "provider",     limits: WARRANTY_LIMITS.PROVIDER },
    { field: "description",  limits: WARRANTY_LIMITS.DESCRIPTION },
    { field: "conditions",   limits: WARRANTY_LIMITS.CONDITIONS },
    { field: "exclusions",   limits: WARRANTY_LIMITS.EXCLUSIONS },
    { field: "serviceCenter",limits: WARRANTY_LIMITS.SERVICE_CENTER },
  ];

  const conditionalFields =
    new Set(CONDITIONAL_REQUIRED_FIELDS.AVAILABLE);

  fields.forEach(({ field, limits }) => {
    /*
     * If available === true, conditional validation already
     * handled required + string validation.
     * Avoid double-validating.
     */
    if (
      payload.available === true &&
      conditionalFields.has(field)
    ) {
      return;
    }

    /*
     * Do not validate absent optional fields.
     */
    if (!isProvided(payload[field])) {
      return;
    }

    validateString(
      payload[field],
      field,
      limits.MIN,
      limits.MAX,
      errors
    );
  });
};


/* =========================================================
   NORMALIZATION
========================================================= */

const normalizeWarrantyPayload = (
  payload
) => {
  const normalized = { ...payload };

  /* -------------------------------------------------------
     AVAILABLE
     -------------------------------------------------------
     Default false.
  ------------------------------------------------------- */

  if (
    normalized.available === undefined ||
    normalized.available === null
  ) {
    normalized.available = DEFAULTS.AVAILABLE;
  }

  /* -------------------------------------------------------
     PRODUCT ID
  ------------------------------------------------------- */

  if (
    typeof normalized.productId === "string"
  ) {
    normalized.productId =
      normalizeUUID(normalized.productId);
  }

  /* -------------------------------------------------------
     STRING FIELDS
  ------------------------------------------------------- */

  const stringFields = [
    "duration",
    "type",
    "provider",
    "description",
    "conditions",
    "exclusions",
    "serviceCenter",
  ];

  stringFields.forEach((field) => {
    normalized[field] =
      normalizeOptionalString(normalized[field]);
  });

  return normalized;
};


/* =========================================================
   LOGGING
========================================================= */


/**
 * Log validator start.
 *
 * Does not log actual warranty values.
 */
const logStart = (
  payload = {},
  options = {}
) => {
  console.log(
    "\n╔══════════════════════════════════════════════════════╗"
  );
  console.log(
    "║  SJR CROWNIA — PRODUCT WARRANTY VALIDATOR            ║"
  );
  console.log(
    "╚══════════════════════════════════════════════════════╝"
  );

  console.log(
    "► REQUIRED (*) FIELDS :",
    REQUIRED_FIELDS.join(", ")
  );

  console.log(
    "► CONDITIONAL FIELDS  :",
    CONDITIONAL_REQUIRED_FIELDS.AVAILABLE.join(", ")
  );

  console.log(
    "► AVAILABLE           :",
    isPlainObject(payload)
      ? payload.available
      : "INVALID"
  );

  console.log(
    "► INCOMING KEYS       :",
    isPlainObject(payload)
      ? Object.keys(payload).join(", ")
      : "INVALID PAYLOAD"
  );

  console.log("► LIMITS              :");
  console.log(JSON.stringify(WARRANTY_LIMITS, null, 2));

  if (
    Array.isArray(options.requiredFields) &&
    options.requiredFields.length > 0
  ) {
    console.log(
      "► CONFIGURED REQUIRED :",
      options.requiredFields.join(", ")
    );
  }

  console.log(
    "──────────────────────────────────────────────────────"
  );
};


/**
 * Log validator result.
 */
const logResult = (errors = {}) => {
  const count = Object.keys(errors).length;

  if (count === 0) {
    console.log(
      "► RESULT              : ✅ PASS"
    );
  } else {
    console.log(
      "► RESULT              : ❌ FAIL"
    );

    Object.entries(errors).forEach(
      ([field, message], index) => {
        console.log(
          `   ${index + 1}. [${field}] → ${message}`
        );
      }
    );
  }

  console.log(
    "══════════════════════════════════════════════════════\n"
  );
};


/* =========================================================
   MAIN WARRANTY VALIDATOR
========================================================= */

const validateWarrantyPayload = (
  payload = {},
  options = {}
) => {
  const errors = {};

  const { requiredFields = [] } = options;

  /* =====================================================
     START LOG
  ===================================================== */

  logStart(payload, options);

  /* =====================================================
     PAYLOAD OBJECT
  ===================================================== */

  if (!isPlainObject(payload)) {
    errors.warranty =
      "Warranty must be an object.";

    logResult(errors);

    return {
      valid: false,
      errors,
      normalized: null,
    };
  }

  /* =====================================================
     UNKNOWN KEYS
  ===================================================== */

  validateUnknownKeys(payload, errors);

  /* =====================================================
     AVAILABLE *
     -----------------------------------------------------
     Required boolean.
  ===================================================== */

  validateRequiredBoolean(
    payload,
    "available",
    errors
  );

  /* =====================================================
     PRODUCT ID
     -----------------------------------------------------
     Optional because service may inject it.
  ===================================================== */

  const normalizedProductId =
    validateProductId(payload, errors);

  /* =====================================================
     CONDITIONAL REQUIRED FIELDS
     -----------------------------------------------------
     available === true:
       duration *
       type *
       provider *
       serviceCenter *
  ===================================================== */

  validateConditionalFields(payload, errors);

  /* =====================================================
     OPTIONAL STRING FIELDS
  ===================================================== */

  validateOptionalStringFields(payload, errors);

  /* =====================================================
     CONFIGURED REQUIRED FIELDS
     -----------------------------------------------------
     Supports category-specific rules.
  ===================================================== */

  validateConfiguredRequiredFields(
    payload,
    errors,
    requiredFields
  );

  /* =====================================================
     NORMALIZED RESULT
  ===================================================== */

  let normalized = null;

  if (Object.keys(errors).length === 0) {
    normalized =
      normalizeWarrantyPayload(payload);

    if (normalizedProductId !== null) {
      normalized.productId =
        normalizedProductId;
    }
  }

  /* =====================================================
     FINAL RESULT
  ===================================================== */

  const result = {
    valid: Object.keys(errors).length === 0,
    errors,
    normalized,
  };

  logResult(errors);

  return result;
};


/* =========================================================
   EXPORTS
========================================================= */

module.exports = {

  /* -------------------------------------------------------
     REQUIRED FIELD CONTRACT
  ------------------------------------------------------- */

  REQUIRED_FIELDS,
  CONDITIONAL_REQUIRED_FIELDS,
  REQUIRED_FIELD_RULES,
  ALLOWED_KEYS,

  /* -------------------------------------------------------
     LIMITS / DEFAULTS
  ------------------------------------------------------- */

  WARRANTY_LIMITS,
  DEFAULTS,

  /* -------------------------------------------------------
     HELPERS
  ------------------------------------------------------- */

  isPlainObject,
  isProvided,
  isNonEmptyString,
  isValidBoolean,
  isValidUUIDv4,
  normalizeOptionalString,
  normalizeUUID,

  /* -------------------------------------------------------
     FIELD VALIDATORS
  ------------------------------------------------------- */

  validateString,
  validateRequiredString,
  validateRequiredBoolean,
  validateOptionalBoolean,
  validateProductId,
  validateConfiguredRequiredFields,
  validateConditionalFields,
  validateOptionalStringFields,
  validateUnknownKeys,

  /* -------------------------------------------------------
     NORMALIZATION
  ------------------------------------------------------- */

  normalizeWarrantyPayload,

  /* -------------------------------------------------------
     LOGGING
  ------------------------------------------------------- */

  logStart,
  logResult,

  /* -------------------------------------------------------
     MAIN VALIDATOR
  ------------------------------------------------------- */

  validateWarrantyPayload,

};