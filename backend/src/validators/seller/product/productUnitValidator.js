"use strict";

/* =========================================================
   SJR CROWNIA
   PRODUCT UNIT VALIDATOR

   FILE:
   src/validators/seller/product/productUnitValidator.js

   PURPOSE
   ---------------------------------------------------------
   • Validate unit name (required *)
   • Validate optional label
   • Automatic required validation
   • Automatic min / max enforcement
   • Strict type validation
   • Character whitelist for unit name
   • Normalize unit name
   • Normalize optional label
   • Apply defaults
   • Reject unknown fields
   • Support dynamic requiredFields
   • Return normalized payload
   • Reject control characters
   • Support bulk validation with duplicate detection
========================================================= */

/* =========================================================
   CONSTANTS
========================================================= */

/* =========================================================
   REQUIRED FIELDS
   ---------------------------------------------------------
   Fields marked with * in the Product Unit form.
========================================================= */

const REQUIRED_FIELDS = Object.freeze(["name"]);

/* =========================================================
   DEFAULTS
========================================================= */

const DEFAULTS = Object.freeze({
  label: null,
});

/* =========================================================
   LIMITS
========================================================= */

const UNIT_LIMITS = Object.freeze({
  NAME: Object.freeze({
    MIN: 1,
    MAX: 40,
  }),

  LABEL: Object.freeze({
    MIN: 1,
    MAX: 100,
  }),

  MAX_UNITS_PER_ARRAY: 500,
});

/* =========================================================
   ALLOWED FIELDS
========================================================= */

const ALLOWED_FIELDS = Object.freeze(["name", "label"]);

const ALLOWED_FIELDS_SET = new Set(ALLOWED_FIELDS);

/* =========================================================
   UNIT NAME PATTERN
   ---------------------------------------------------------
   Rules:
   • Uppercase after normalization
   • Must start with A-Z or 0-9
   • Remaining characters:
       A-Z
       0-9
       space
       .
       /
       -
       _

   Examples:
   • PCS
   • KG
   • ML
   • SQ FT
   • SQ.FT
   • 500ML
   • PACK-6
   • M/S
   • KG/M2
========================================================= */

const UNIT_NAME_PATTERN = /^[A-Z0-9][A-Z0-9 ._/-]*$/;

/* =========================================================
   CONTROL CHARACTER PATTERN
   ---------------------------------------------------------
   Reject U+0000–U+001F (except tab/newline/CR) and U+007F.
========================================================= */

const CONTROL_CHARACTER_PATTERN =
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

/* =========================================================
   HELPERS
========================================================= */

/* =========================================================
   PLAIN OBJECT
========================================================= */

const isPlainObject = (value) => {
  if (value === null || typeof value !== "object") return false;
  if (Array.isArray(value)) return false;

  const prototype = Object.getPrototypeOf(value);

  return prototype === Object.prototype || prototype === null;
};

/* =========================================================
   PROVIDED VALUE
   ---------------------------------------------------------
   • null = missing
   • undefined = missing
   • "" = missing
   • whitespace-only = missing
   • 0 = provided
   • false = provided
========================================================= */

const isProvided = (value) => {
  if (value === undefined || value === null) return false;
  if (typeof value === "string") return value.trim().length > 0;
  return true;
};

/* =========================================================
   NON-EMPTY STRING
========================================================= */

const isNonEmptyString = (value) =>
  typeof value === "string" && value.trim().length > 0;

/* =========================================================
   HAS CONTROL CHARACTERS
========================================================= */

const hasControlCharacters = (value) =>
  typeof value === "string" && CONTROL_CHARACTER_PATTERN.test(value);

/* =========================================================
   UNIT NAME NORMALIZER
   ---------------------------------------------------------
   • Trim leading/trailing spaces
   • Collapse repeated spaces
   • Convert to uppercase
   • Non-strings → null (preserves type signal)
========================================================= */

const normalizeUnitName = (value) => {
  if (value === null || value === undefined) return "";
  if (typeof value !== "string") return null;

  return value.trim().replace(/\s+/g, " ").toUpperCase();
};

/* =========================================================
   LABEL NORMALIZER
   ---------------------------------------------------------
   • Trim leading/trailing spaces
   • Collapse repeated spaces
   • Empty label becomes null
========================================================= */

const normalizeLabel = (value) => {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") return null;

  const text = value.trim().replace(/\s+/g, " ");

  return text.length > 0 ? text : null;
};

/* =========================================================
   REQUIRED FIELDS NORMALIZER
========================================================= */

const normalizeRequiredFields = (requiredFields, errors) => {
  if (requiredFields === undefined) {
    return [...REQUIRED_FIELDS];
  }

  if (!Array.isArray(requiredFields)) {
    errors.requiredFields = "requiredFields must be an array.";
    return [];
  }

  const normalized = [];
  const seen = new Set();

  for (const field of requiredFields) {
    if (typeof field !== "string") {
      errors.requiredFields =
        "requiredFields must contain only field names.";
      return [];
    }

    const normalizedField = field.trim();

    if (!ALLOWED_FIELDS_SET.has(normalizedField)) {
      errors.requiredFields = `Unsupported required field "${normalizedField}".`;
      return [];
    }

    if (seen.has(normalizedField)) continue;

    seen.add(normalizedField);
    normalized.push(normalizedField);
  }

  return normalized;
};

/* =========================================================
   REQUIRED FIELD VALIDATOR
========================================================= */

const validateRequiredField = (payload, field, errors) => {
  if (
    !Object.prototype.hasOwnProperty.call(payload, field) ||
    !isProvided(payload[field])
  ) {
    errors[field] = `${field} is required.`;
    return false;
  }

  return true;
};

/* =========================================================
   UNKNOWN FIELD VALIDATION
========================================================= */

const validateUnknownFields = (payload, errors) => {
  const unknownFields = Object.keys(payload).filter(
    (field) => !ALLOWED_FIELDS_SET.has(field)
  );

  if (unknownFields.length > 0) {
    errors.unknown = `Unsupported field(s): ${unknownFields.join(", ")}.`;
    return false;
  }

  return true;
};

/* =========================================================
   UNIT NAME VALIDATION (INTERNAL)
   ---------------------------------------------------------
   Writes into `errors.name` and returns a boolean.
========================================================= */

const validateUnitNameInternal = (value, errors) => {
  /* TYPE */
  if (typeof value !== "string") {
    errors.name = "Unit name must be text.";
    return false;
  }

  /* NORMALIZE */
  const name = normalizeUnitName(value);

  /* REQUIRED / EMPTY */
  if (name === null || name.length === 0) {
    errors.name = "Unit name is required.";
    return false;
  }

  /* CONTROL CHARS */
  if (hasControlCharacters(name)) {
    errors.name = "Unit name contains invalid control characters.";
    return false;
  }

  /* MIN */
  if (name.length < UNIT_LIMITS.NAME.MIN) {
    errors.name = `Unit name must be at least ${UNIT_LIMITS.NAME.MIN} character${
      UNIT_LIMITS.NAME.MIN === 1 ? "" : "s"
    }.`;
    return false;
  }

  /* MAX */
  if (name.length > UNIT_LIMITS.NAME.MAX) {
    errors.name = `Unit name cannot exceed ${UNIT_LIMITS.NAME.MAX} characters.`;
    return false;
  }

  /* PATTERN */
  if (!UNIT_NAME_PATTERN.test(name)) {
    errors.name =
      "Unit name may contain only letters, numbers, spaces, and . / - _.";
    return false;
  }

  return true;
};

/* =========================================================
   UNIT NAME VALIDATION (PUBLIC)
   ---------------------------------------------------------
   Returns { valid, errors, normalized }.
   Service-compatible shape.
========================================================= */

const validateUnitName = (value) => {
  const errors = {};

  const valid = validateUnitNameInternal(value, errors);

  return {
    valid,
    errors,
    normalized: valid ? normalizeUnitName(value) : null,
  };
};

/* =========================================================
   UNIT LABEL VALIDATION (INTERNAL)
========================================================= */

const validateUnitLabelInternal = (value, errors) => {
  /* OPTIONAL */
  if (value === null || value === undefined) {
    return true;
  }

  /* TYPE */
  if (typeof value !== "string") {
    errors.label = "Unit label must be text.";
    return false;
  }

  /* EMPTY */
  if (value.trim() === "") return true;

  /* CONTROL CHARS */
  if (hasControlCharacters(value)) {
    errors.label = "Unit label contains invalid control characters.";
    return false;
  }

  /* NORMALIZE */
  const label = normalizeLabel(value);

  if (label === null) {
    errors.label = "Unit label must be text.";
    return false;
  }

  /* MIN */
  if (label.length < UNIT_LIMITS.LABEL.MIN) {
    errors.label = `Unit label must be at least ${UNIT_LIMITS.LABEL.MIN} character${
      UNIT_LIMITS.LABEL.MIN === 1 ? "" : "s"
    }.`;
    return false;
  }

  /* MAX */
  if (label.length > UNIT_LIMITS.LABEL.MAX) {
    errors.label = `Unit label cannot exceed ${UNIT_LIMITS.LABEL.MAX} characters.`;
    return false;
  }

  return true;
};

/* =========================================================
   UNIT LABEL VALIDATION (PUBLIC)
========================================================= */

const validateUnitLabel = (value) => {
  const errors = {};

  const valid = validateUnitLabelInternal(value, errors);

  return {
    valid,
    errors,
    normalized: valid ? normalizeLabel(value) : null,
  };
};

/* =========================================================
   MAIN VALIDATOR
========================================================= */

const validateUnitPayload = (payload = {}, options = {}) => {
  const errors = {};

  /* PAYLOAD */
  if (!isPlainObject(payload)) {
    return {
      valid: false,
      errors: { unit: "Unit payload must be an object." },
      normalized: null,
    };
  }

  /* OPTIONS */
  if (!isPlainObject(options)) {
    return {
      valid: false,
      errors: { options: "Validator options must be an object." },
      normalized: null,
    };
  }

  /* UNKNOWN FIELDS */
  validateUnknownFields(payload, errors);

  /* REQUIRED FIELDS */
  const requiredFields = normalizeRequiredFields(
    options.requiredFields,
    errors
  );

  for (const field of requiredFields) {
    validateRequiredField(payload, field, errors);
  }

  /* NAME */
  if (isProvided(payload.name)) {
    validateUnitNameInternal(payload.name, errors);
  }

  /* LABEL */
  validateUnitLabelInternal(payload.label, errors);

  /* NORMALIZED */
  const normalized = {};

  /* name */
  if (isProvided(payload.name)) {
    normalized.name = normalizeUnitName(payload.name);
  }

  /* label — preserve presence semantics */
  if (Object.prototype.hasOwnProperty.call(payload, "label")) {
    normalized.label = normalizeLabel(payload.label);
  } else {
    normalized.label = DEFAULTS.label;
  }

  /* RESULT */
  const valid = Object.keys(errors).length === 0;

  return {
    valid,
    errors,
    normalized: valid ? normalized : null,
  };
};

/* =========================================================
   UPDATE VALIDATOR
   ---------------------------------------------------------
   For partial updates where name and/or label is optional.
   Returns a set of fields to apply.
========================================================= */

const validateUpdateUnitPayload = (payload = {}, options = {}) => {
  const errors = {};

  if (!isPlainObject(payload)) {
    return {
      valid: false,
      errors: { unit: "Unit payload must be an object." },
      normalized: null,
    };
  }

  if (!isPlainObject(options)) {
    return {
      valid: false,
      errors: { options: "Validator options must be an object." },
      normalized: null,
    };
  }

  /* UNKNOWN FIELDS */
  validateUnknownFields(payload, errors);

  /* AT LEAST ONE FIELD */
  const providedFields = Object.keys(payload).filter((field) =>
    ALLOWED_FIELDS_SET.has(field)
  );

  if (providedFields.length === 0) {
    errors.updateData = "At least one unit field must be provided for update.";
    return {
      valid: false,
      errors,
      normalized: null,
    };
  }

  /* NAME */
  if (Object.prototype.hasOwnProperty.call(payload, "name")) {
    if (!isProvided(payload.name)) {
      errors.name = "Unit name cannot be empty.";
    } else {
      validateUnitNameInternal(payload.name, errors);
    }
  }

  /* LABEL */
  if (Object.prototype.hasOwnProperty.call(payload, "label")) {
    validateUnitLabelInternal(payload.label, errors);
  }

  /* NORMALIZED */
  const normalized = {};

  if (Object.prototype.hasOwnProperty.call(payload, "name") && !errors.name) {
    normalized.name = normalizeUnitName(payload.name);
  }

  if (
    Object.prototype.hasOwnProperty.call(payload, "label") &&
    !errors.label
  ) {
    normalized.label = normalizeLabel(payload.label);
  }

  const valid = Object.keys(errors).length === 0;

  return {
    valid,
    errors,
    normalized: valid ? normalized : null,
  };
};

/* =========================================================
   ARRAY VALIDATOR
   ---------------------------------------------------------
   Bulk-validates an array of units with duplicate detection.
========================================================= */

const validateUnitArray = (units = [], options = {}) => {
  const errors = {};

  /* ARRAY TYPE */
  if (!Array.isArray(units)) {
    return {
      valid: false,
      errors: { units: "Units must be an array." },
      normalized: null,
    };
  }

  /* MAX */
  if (units.length > UNIT_LIMITS.MAX_UNITS_PER_ARRAY) {
    return {
      valid: false,
      errors: {
        units: `Units cannot contain more than ${UNIT_LIMITS.MAX_UNITS_PER_ARRAY} items.`,
      },
      normalized: null,
    };
  }

  const normalized = [];
  const seenNames = new Set();

  /* VALIDATE EACH */
  for (let index = 0; index < units.length; index += 1) {
    const unit = units[index];

    const result = validateUnitPayload(unit, options);

    if (!result.valid) {
      errors[index] = result.errors;
      continue;
    }

    const normalizedUnit = result.normalized;
    const normalizedName = normalizedUnit.name;
    const duplicateKey = normalizedName.toUpperCase();

    if (seenNames.has(duplicateKey)) {
      errors[index] = {
        name: `Duplicate unit name "${normalizedName}".`,
      };
      continue;
    }

    seenNames.add(duplicateKey);
    normalized.push(normalizedUnit);
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    normalized: Object.keys(errors).length === 0 ? normalized : null,
  };
};

/* =========================================================
   EXPORTS
========================================================= */

module.exports = {
  /* Main validators */
  validateUnitPayload,
  validateUpdateUnitPayload,
  validateUnitArray,

  /* Constants */
  REQUIRED_FIELDS,
  DEFAULTS,
  UNIT_LIMITS,
  ALLOWED_FIELDS,
  UNIT_NAME_PATTERN,
  CONTROL_CHARACTER_PATTERN,

  /* Helpers */
  isPlainObject,
  isProvided,
  isNonEmptyString,
  hasControlCharacters,
  normalizeUnitName,
  normalizeLabel,
  normalizeRequiredFields,

  /* Field validators */
  validateRequiredField,
  validateUnknownFields,
  validateUnitName,
  validateUnitLabel,

  /* Internal (used by service where necessary) */
  validateUnitNameInternal,
  validateUnitLabelInternal,
};