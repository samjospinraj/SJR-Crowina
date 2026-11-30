"use strict";

/* =========================================================
   SJR CROWNIA
   PRODUCT COMPLIANCE VALIDATOR

   Purpose:
   - Validate ProductCompliance payloads
   - Normalize strings
   - Support category-based conditional requirements
   - Protect against malformed JSON structures
   - Enforce min/max limits
   - Reject unknown fields
   - Reject control characters
   - Reject prototype-pollution keys
========================================================= */

/* =========================================================
   LIMITS
========================================================= */

const MAX_CERTIFICATIONS = 20;

const MIN_CERTIFICATION_NAME_LENGTH = 2;
const MAX_CERTIFICATION_NAME_LENGTH = 120;

const MIN_CERTIFICATION_NUMBER_LENGTH = 2;
const MAX_CERTIFICATION_NUMBER_LENGTH = 120;

const MIN_COMPLIANCE_CODE_LENGTH = 2;
const MAX_COMPLIANCE_CODE_LENGTH = 120;

const MIN_COUNTRY_LENGTH = 2;
const MAX_COUNTRY_LENGTH = 100;

const MIN_MANUFACTURER_LENGTH = 2;
const MAX_MANUFACTURER_LENGTH = 180;

const MIN_IMPORTER_LENGTH = 2;
const MAX_IMPORTER_LENGTH = 180;

const MIN_LICENSE_LENGTH = 2;
const MAX_LICENSE_LENGTH = 120;

const MIN_REGULATORY_LENGTH = 2;
const MAX_REGULATORY_LENGTH = 5000;

const MIN_SAFETY_LENGTH = 2;
const MAX_SAFETY_LENGTH = 5000;

/* =========================================================
   COMPLIANCE CODE FORMAT

   Examples:
   BIS123
   ISI-12345
   CE-2026
   ROHS-001
   FSSAI-123456789
========================================================= */

const COMPLIANCE_CODE_REGEX = /^[A-Za-z0-9./_-]+$/;

/* =========================================================
   CONTROL CHARACTER PATTERN
========================================================= */

const CONTROL_CHARACTER_REGEX = /[\u0000-\u001F\u007F]/;

/* =========================================================
   FORBIDDEN OBJECT KEYS
   ---------------------------------------------------------
   Prototype-pollution guards.
========================================================= */

const FORBIDDEN_KEYS = new Set([
  "__proto__",
  "prototype",
  "constructor",
]);

/* =========================================================
   CERTIFICATION OBJECT FIELDS
========================================================= */

const CERTIFICATION_ALLOWED_FIELDS = Object.freeze([
  "name",
  "number",
]);

const CERTIFICATION_ALLOWED_FIELD_SET = new Set(
  CERTIFICATION_ALLOWED_FIELDS
);

/* =========================================================
   PRODUCT COMPLIANCE FIELDS
========================================================= */

const COMPLIANCE_FIELDS = Object.freeze([
  "certifications",
  "bis",
  "isi",
  "ce",
  "rohs",
  "fssai",
  "countryOfOrigin",
  "manufacturer",
  "importer",
  "license",
  "regulatoryInformation",
  "safetyInformation",
]);

const COMPLIANCE_FIELD_SET = new Set(COMPLIANCE_FIELDS);

/* =========================================================
   CONDITIONALLY REQUIRED FIELDS
   ---------------------------------------------------------
   These are NOT globally required.

   Product category/rule engine can pass:
   {
     requiredFields: [
       "fssai",
       "countryOfOrigin"
     ]
   }
========================================================= */

const CONDITIONAL_REQUIRED_FIELDS = Object.freeze([
  "certifications",
  "bis",
  "isi",
  "ce",
  "rohs",
  "fssai",
  "countryOfOrigin",
  "manufacturer",
  "importer",
  "license",
  "regulatoryInformation",
  "safetyInformation",
]);

const CONDITIONAL_REQUIRED_FIELD_SET = new Set(
  CONDITIONAL_REQUIRED_FIELDS
);

/* =========================================================
   HELPERS
========================================================= */

/**
 * Checks whether a value is a non-empty string.
 */
const isNonEmptyString = (value) =>
  typeof value === "string" && value.trim().length > 0;

/**
 * Checks whether a value is a plain object.
 *
 * Rejects:
 *   null
 *   arrays
 *   class instances
 *   Date / Map / Set
 */
const isPlainObject = (value) => {
  if (value === null || typeof value !== "object") return false;
  if (Array.isArray(value)) return false;

  const prototype = Object.getPrototypeOf(value);

  return prototype === Object.prototype || prototype === null;
};

/**
 * Check for forbidden prototype-pollution keys.
 */
const hasForbiddenKeys = (object) => {
  if (!isPlainObject(object)) return false;

  for (const key of Object.keys(object)) {
    if (FORBIDDEN_KEYS.has(key)) return true;
  }

  return false;
};

/**
 * Check for control characters in a string.
 */
const containsControlCharacters = (value) => {
  return (
    typeof value === "string" &&
    CONTROL_CHARACTER_REGEX.test(value)
  );
};

/**
 * Converts blank strings to null and trims valid strings.
 */
const normalizeOptionalString = (value) => {
  if (value === undefined || value === null) {
    return null;
  }

  if (typeof value !== "string") {
    return value;
  }

  const trimmed = value.trim();

  return trimmed === "" ? null : trimmed;
};

/**
 * Trims a required string.
 */
const normalizeRequiredString = (value) => {
  if (typeof value !== "string") {
    return value;
  }

  return value.trim();
};

/**
 * Normalize compliance codes.
 *
 * Stored in uppercase for consistency.
 */
const normalizeComplianceCode = (value) => {
  const normalized = normalizeOptionalString(value);

  if (typeof normalized !== "string") {
    return normalized;
  }

  return normalized.toUpperCase();
};

/**
 * Validate string length.
 */
const validateStringLength = (
  value,
  field,
  min,
  max,
  errors
) => {
  if (typeof value !== "string") {
    errors[field] = `${field} must be text.`;
    return false;
  }

  const trimmed = value.trim();

  if (trimmed.length === 0) {
    errors[field] = `${field} cannot be empty.`;
    return false;
  }

  if (containsControlCharacters(trimmed)) {
    errors[field] = `${field} contains invalid control characters.`;
    return false;
  }

  if (trimmed.length < min) {
    errors[field] = `${field} must contain at least ${min} characters.`;
    return false;
  }

  if (trimmed.length > max) {
    errors[field] = `${field} cannot exceed ${max} characters.`;
    return false;
  }

  return true;
};

/**
 * Validate compliance code format.
 */
const validateComplianceCode = (value, field, errors) => {
  if (
    !validateStringLength(
      value,
      field,
      MIN_COMPLIANCE_CODE_LENGTH,
      MAX_COMPLIANCE_CODE_LENGTH,
      errors
    )
  ) {
    return false;
  }

  const normalized = value.trim();

  if (!COMPLIANCE_CODE_REGEX.test(normalized)) {
    errors[field] =
      `${field} may contain only letters, numbers, dots, slashes, hyphens, and underscores.`;

    return false;
  }

  return true;
};

/**
 * Detect unknown fields.
 */
const getUnknownFields = (object, allowedFieldsOrSet) => {
  const allowed =
    allowedFieldsOrSet instanceof Set
      ? allowedFieldsOrSet
      : new Set(allowedFieldsOrSet);

  return Object.keys(object).filter((field) => !allowed.has(field));
};

/* =========================================================
   TOP-LEVEL UNKNOWN FIELDS
========================================================= */

const validateTopLevelFields = (payload, errors) => {
  const unknownFields = getUnknownFields(
    payload,
    COMPLIANCE_FIELD_SET
  );

  if (unknownFields.length > 0) {
    errors._unknownFields =
      `Unsupported compliance fields: ${unknownFields.join(", ")}.`;
  }

  if (hasForbiddenKeys(payload)) {
    errors._forbiddenKeys =
      "Compliance payload contains forbidden keys.";
  }
};

/* =========================================================
   CERTIFICATION VALIDATION
========================================================= */

const validateCertifications = (certifications, errors) => {
  if (!Array.isArray(certifications)) {
    errors.certifications = "Certifications must be an array.";
    return;
  }

  if (certifications.length > MAX_CERTIFICATIONS) {
    errors.certifications =
      `Maximum ${MAX_CERTIFICATIONS} certifications are allowed.`;
    /*
     * Short-circuit — validating 25+ items wastes CPU and
     * produces noisy errors.
     */
    return;
  }

  /* -------------------------------------------------------
     Cross-item duplicate maps (name → first index)
  ------------------------------------------------------- */

  const seenNames = new Map();
  const seenNumbers = new Map();

  for (let index = 0; index < certifications.length; index += 1) {
    const certification = certifications[index];
    const prefix = `certifications[${index}]`;

    /* -----------------------------------------------------
       Object check
    ----------------------------------------------------- */

    if (!isPlainObject(certification)) {
      errors[`${prefix}.value`] =
        "Each certification must be an object.";
      continue;
    }

    if (hasForbiddenKeys(certification)) {
      errors[`${prefix}.value`] =
        "Certification contains forbidden keys.";
      continue;
    }

    /* -----------------------------------------------------
       Unknown fields
    ----------------------------------------------------- */

    const unknownFields = getUnknownFields(
      certification,
      CERTIFICATION_ALLOWED_FIELD_SET
    );

    if (unknownFields.length > 0) {
      errors[`${prefix}.unknownFields`] =
        `Unsupported certification fields: ${unknownFields.join(", ")}.`;
    }

    /* -----------------------------------------------------
       Name
    ----------------------------------------------------- */

    const hasName =
      certification.name !== undefined &&
      certification.name !== null &&
      !(
        typeof certification.name === "string" &&
        certification.name.trim() === ""
      );

    if (!hasName) {
      errors[`${prefix}.name`] = "Certification name is required.";
    } else if (
      validateStringLength(
        certification.name,
        `${prefix}.name`,
        MIN_CERTIFICATION_NAME_LENGTH,
        MAX_CERTIFICATION_NAME_LENGTH,
        errors
      )
    ) {
      const normalizedName = certification.name.trim().toLowerCase();

      if (seenNames.has(normalizedName)) {
        errors[`${prefix}.name`] =
          `Duplicate certification name "${certification.name.trim()}" (already used at index ${seenNames.get(normalizedName)}).`;
      } else {
        seenNames.set(normalizedName, index);
      }
    }

    /* -----------------------------------------------------
       Number
    ----------------------------------------------------- */

    const hasNumber =
      certification.number !== undefined &&
      certification.number !== null &&
      !(
        typeof certification.number === "string" &&
        certification.number.trim() === ""
      );

    if (!hasNumber) {
      errors[`${prefix}.number`] = "Certification number is required.";
    } else if (
      validateStringLength(
        certification.number,
        `${prefix}.number`,
        MIN_CERTIFICATION_NUMBER_LENGTH,
        MAX_CERTIFICATION_NUMBER_LENGTH,
        errors
      )
    ) {
      const normalizedNumber = certification.number.trim().toUpperCase();

      if (seenNumbers.has(normalizedNumber)) {
        errors[`${prefix}.number`] =
          `Duplicate certification number "${certification.number.trim()}" (already used at index ${seenNumbers.get(normalizedNumber)}).`;
      } else {
        seenNumbers.set(normalizedNumber, index);
      }
    }
  }
};

/* =========================================================
   NORMALIZE CERTIFICATIONS
========================================================= */

const normalizeCertifications = (certifications) => {
  if (!Array.isArray(certifications)) {
    return certifications;
  }

  return certifications.map((certification) => {
    if (!isPlainObject(certification)) {
      return certification;
    }

    return {
      name:
        typeof certification.name === "string"
          ? certification.name.trim()
          : certification.name,

      number:
        typeof certification.number === "string"
          ? certification.number.trim().toUpperCase()
          : certification.number,
    };
  });
};

/* =========================================================
   MAIN VALIDATOR
========================================================= */

const validateCompliancePayload = (payload = {}, options = {}) => {
  const errors = {};

  /* =======================================================
     OPTIONS VALIDATION
  ======================================================= */

  if (!isPlainObject(options)) {
    return {
      valid: false,
      errors: { options: "Validator options must be a plain object." },
      normalized: null,
    };
  }

  /* =======================================================
     PAYLOAD VALIDATION
  ======================================================= */

  if (!isPlainObject(payload)) {
    return {
      valid: false,
      errors: { compliance: "Compliance must be a valid object." },
      normalized: null,
    };
  }

  /* =======================================================
     REQUIRED FIELDS CONFIGURATION
  ======================================================= */

  let conditionalRequiredFields = [];

  if (options.requiredFields !== undefined) {
    if (!Array.isArray(options.requiredFields)) {
      return {
        valid: false,
        errors: {
          requiredFields: "requiredFields must be an array.",
        },
        normalized: null,
      };
    }

    const normalized = options.requiredFields.filter(
      (field) =>
        typeof field === "string" &&
        CONDITIONAL_REQUIRED_FIELD_SET.has(field)
    );

    conditionalRequiredFields = [...new Set(normalized)];
  }

  /* =======================================================
     TOP-LEVEL UNKNOWN / FORBIDDEN KEYS
  ======================================================= */

  validateTopLevelFields(payload, errors);

  /* =======================================================
     CERTIFICATIONS
  ======================================================= */

  const hasCertifications =
    payload.certifications !== undefined &&
    payload.certifications !== null;

  if (hasCertifications) {
    validateCertifications(payload.certifications, errors);
  } else if (conditionalRequiredFields.includes("certifications")) {
    errors.certifications =
      "Certifications are required for this product category.";
  }

  /* =======================================================
     COMPLIANCE CODES
  ======================================================= */

  const complianceCodeFields = ["bis", "isi", "ce", "rohs", "fssai"];

  for (const field of complianceCodeFields) {
    const value = payload[field];

    if (
      value !== undefined &&
      value !== null &&
      !(typeof value === "string" && value.trim() === "")
    ) {
      validateComplianceCode(value, field, errors);
    } else if (conditionalRequiredFields.includes(field)) {
      errors[field] = `${field} is required for this product category.`;
    }
  }

  /* =======================================================
     SINGLE STRING FIELDS
  ======================================================= */

  const stringFieldRules = [
    {
      field: "countryOfOrigin",
      min: MIN_COUNTRY_LENGTH,
      max: MAX_COUNTRY_LENGTH,
      conditional: true,
    },
    {
      field: "manufacturer",
      min: MIN_MANUFACTURER_LENGTH,
      max: MAX_MANUFACTURER_LENGTH,
      conditional: true,
    },
    {
      field: "importer",
      min: MIN_IMPORTER_LENGTH,
      max: MAX_IMPORTER_LENGTH,
      conditional: true,
    },
    {
      field: "license",
      min: MIN_LICENSE_LENGTH,
      max: MAX_LICENSE_LENGTH,
      conditional: true,
    },
    {
      field: "regulatoryInformation",
      min: MIN_REGULATORY_LENGTH,
      max: MAX_REGULATORY_LENGTH,
      conditional: true,
    },
    {
      field: "safetyInformation",
      min: MIN_SAFETY_LENGTH,
      max: MAX_SAFETY_LENGTH,
      conditional: true,
    },
  ];

  for (const { field, min, max, conditional } of stringFieldRules) {
    const value = payload[field];

    if (
      value !== undefined &&
      value !== null &&
      !(typeof value === "string" && value.trim() === "")
    ) {
      validateStringLength(value, field, min, max, errors);
    } else if (
      conditional &&
      conditionalRequiredFields.includes(field)
    ) {
      errors[field] = `${field} is required for this product category.`;
    }
  }

  /* =======================================================
     NORMALIZED PAYLOAD
  ======================================================= */

  const normalized = {
    certifications:
      payload.certifications !== undefined
        ? normalizeCertifications(payload.certifications)
        : null,

    bis: normalizeComplianceCode(payload.bis),
    isi: normalizeComplianceCode(payload.isi),
    ce: normalizeComplianceCode(payload.ce),
    rohs: normalizeComplianceCode(payload.rohs),
    fssai: normalizeComplianceCode(payload.fssai),

    countryOfOrigin: normalizeOptionalString(payload.countryOfOrigin),
    manufacturer: normalizeOptionalString(payload.manufacturer),
    importer: normalizeOptionalString(payload.importer),
    license: normalizeOptionalString(payload.license),
    regulatoryInformation: normalizeOptionalString(
      payload.regulatoryInformation
    ),
    safetyInformation: normalizeOptionalString(payload.safetyInformation),
  };

  /* =======================================================
     RESULT
  ======================================================= */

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
  validateCompliancePayload,

  /* Limits */
  MAX_CERTIFICATIONS,

  MIN_CERTIFICATION_NAME_LENGTH,
  MAX_CERTIFICATION_NAME_LENGTH,

  MIN_CERTIFICATION_NUMBER_LENGTH,
  MAX_CERTIFICATION_NUMBER_LENGTH,

  MIN_COMPLIANCE_CODE_LENGTH,
  MAX_COMPLIANCE_CODE_LENGTH,

  MIN_COUNTRY_LENGTH,
  MAX_COUNTRY_LENGTH,

  MIN_MANUFACTURER_LENGTH,
  MAX_MANUFACTURER_LENGTH,

  MIN_IMPORTER_LENGTH,
  MAX_IMPORTER_LENGTH,

  MIN_LICENSE_LENGTH,
  MAX_LICENSE_LENGTH,

  MIN_REGULATORY_LENGTH,
  MAX_REGULATORY_LENGTH,

  MIN_SAFETY_LENGTH,
  MAX_SAFETY_LENGTH,

  /* Fields */
  COMPLIANCE_FIELDS,
  CONDITIONAL_REQUIRED_FIELDS,
  CERTIFICATION_ALLOWED_FIELDS,
  FORBIDDEN_KEYS,

  /* Regex */
  COMPLIANCE_CODE_REGEX,
  CONTROL_CHARACTER_REGEX,

  /* Helpers */
  isNonEmptyString,
  isPlainObject,
  hasForbiddenKeys,
  containsControlCharacters,
  normalizeOptionalString,
  normalizeRequiredString,
  normalizeComplianceCode,
  normalizeCertifications,
  validateStringLength,
  validateComplianceCode,
  validateCertifications,
  getUnknownFields,
};