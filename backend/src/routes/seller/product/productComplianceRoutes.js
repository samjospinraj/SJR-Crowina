"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER PRODUCT COMPLIANCE ROUTES

   FILE:
   src/routes/seller/product/productComplianceRoutes.js

   ROUTES:
   POST   /api/seller/products/:productId/compliance
   PUT    /api/seller/products/:productId/compliance
   PATCH  /api/seller/products/:productId/compliance
   GET    /api/seller/products/:productId/compliance
   DELETE /api/seller/products/:productId/compliance

   RESPONSIBILITIES:
   - Product UUID validation
   - Compliance body structure validation
   - Required (*) structure validation
   - Min / max limits
   - Type validation
   - Seller identity protection
   - Backend-controlled field protection
   - Certification array validation
   - Duplicate detection
   - Final validator execution
========================================================= */

const express = require("express");

const router = express.Router({
  mergeParams: true,
});

/* =========================================================
   CONTROLLER
========================================================= */

const productComplianceController = require(
  "../../../controllers/seller/product/productComplianceController"
);

/* =========================================================
   GENERIC VALIDATION MIDDLEWARE
========================================================= */

const validatePayload = require(
  "../../../middleware/seller/validatePayload"
);

/* =========================================================
   VALIDATOR
========================================================= */

const {
  validateCompliancePayload,
} = require(
  "../../../validators/seller/product/productComplianceValidator"
);

/* =========================================================
   STARTUP SANITY CHECKS
========================================================= */

if (
  !productComplianceController ||
  typeof productComplianceController !== "object"
) {
  throw new TypeError(
    "[SJR CROWNIA] productComplianceController must export an object."
  );
}

const REQUIRED_CONTROLLER_METHODS = Object.freeze([
  "saveCompliance",
  "getCompliance",
  "deleteCompliance",
]);

for (const methodName of REQUIRED_CONTROLLER_METHODS) {
  if (
    typeof productComplianceController[methodName] !== "function"
  ) {
    throw new TypeError(
      `[SJR CROWNIA] productComplianceController.${methodName} must be a function.`
    );
  }
}

if (typeof validatePayload !== "function") {
  throw new TypeError(
    "[SJR CROWNIA] validatePayload must be a function."
  );
}

if (typeof validateCompliancePayload !== "function") {
  throw new TypeError(
    "[SJR CROWNIA] validateCompliancePayload must be a function."
  );
}

/* =========================================================
   CONSTANTS
========================================================= */

const UUID_LENGTH = 36;

const LIMITS = Object.freeze({
  /* UUID */
  UUID_LENGTH,

  /* CERTIFICATIONS */
  MAX_CERTIFICATIONS: 20,

  CERTIFICATION_NAME_MIN: 2,
  CERTIFICATION_NAME_MAX: 120,

  CERTIFICATION_NUMBER_MIN: 2,
  CERTIFICATION_NUMBER_MAX: 120,

  /* REGULATORY CODES */
  BIS_MIN: 2,
  BIS_MAX: 120,

  ISI_MIN: 2,
  ISI_MAX: 120,

  CE_MIN: 2,
  CE_MAX: 120,

  ROHS_MIN: 2,
  ROHS_MAX: 120,

  FSSAI_MIN: 2,
  FSSAI_MAX: 120,

  /* COUNTRY */
  COUNTRY_MIN: 2,
  COUNTRY_MAX: 100,

  /* MANUFACTURER / IMPORTER */
  MANUFACTURER_MIN: 2,
  MANUFACTURER_MAX: 180,

  IMPORTER_MIN: 2,
  IMPORTER_MAX: 180,

  /* LICENSE */
  LICENSE_MIN: 2,
  LICENSE_MAX: 120,

  /* LONG TEXT */
  REGULATORY_INFORMATION_MIN: 2,
  REGULATORY_INFORMATION_MAX: 5000,

  SAFETY_INFORMATION_MIN: 2,
  SAFETY_INFORMATION_MAX: 5000,

  /* BODY */
  MAX_BODY_FIELDS: 20,
});

/* =========================================================
   UUID V4
========================================================= */

const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/* =========================================================
   ALLOWED COMPLIANCE BODY FIELDS
========================================================= */

const ALLOWED_BODY_FIELDS = new Set([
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

const WRAPPER_KEY = "compliance";

/* =========================================================
   BACKEND CONTROLLED FIELDS
========================================================= */

const PROTECTED_BODY_FIELDS = new Set([
  "id",
  "complianceId",

  "productId",
  "sellerId",

  "createdBy",
  "updatedBy",

  "createdAt",
  "updatedAt",
  "deletedAt",
]);

const SELLER_FIELD_ALIASES = Object.freeze([
  "sellerId",
  "seller",
  "sellerInfo",
  "seller_id",
]);

/* =========================================================
   CERTIFICATION ALLOWED FIELDS
========================================================= */

const CERTIFICATION_ALLOWED_FIELDS = new Set([
  "name",
  "number",
]);

/* =========================================================
   FORBIDDEN PROTO KEYS
========================================================= */

const FORBIDDEN_PROTO_KEYS = new Set([
  "__proto__",
  "prototype",
  "constructor",
]);

/* =========================================================
   HELPERS
========================================================= */

function isPlainObject(value) {
  if (value === null || typeof value !== "object") {
    return false;
  }

  if (Array.isArray(value)) return false;

  const prototype = Object.getPrototypeOf(value);

  return prototype === Object.prototype || prototype === null;
}

function isEmptyObject(value) {
  return isPlainObject(value) && Object.keys(value).length === 0;
}

function hasOwn(object, property) {
  return (
    object !== null &&
    object !== undefined &&
    Object.prototype.hasOwnProperty.call(object, property)
  );
}

function isString(value) {
  return typeof value === "string";
}

function containsControlCharacters(value) {
  if (!isString(value)) return false;

  /*
   * Allow normal whitespace (space, tab, newline, CR).
   * Reject all other control characters.
   */
  return /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(value);
}

function isValidUUIDv4(value) {
  return (
    typeof value === "string" &&
    value.length === UUID_LENGTH &&
    UUID_V4_REGEX.test(value)
  );
}

/* =========================================================
   VALIDATION ERROR
========================================================= */

function sendValidationError(
  res,
  {
    code,
    field = null,
    message,
    details = null,
    statusCode = 400,
  }
) {
  const status =
    Number.isInteger(statusCode) &&
    statusCode >= 400 &&
    statusCode <= 599
      ? statusCode
      : 400;

  return res.status(status).json({
    success: false,
    code,
    ...(field !== null ? { field } : {}),
    message,
    ...(details !== null ? { details } : {}),
  });
}

/* =========================================================
   PRODUCT ID VALIDATION
========================================================= */

function validateProductId(req, res, next) {
  const productId = req.params?.productId;

  /* REQUIRED */
  if (
    productId === undefined ||
    productId === null ||
    productId === ""
  ) {
    return sendValidationError(res, {
      code: "PRODUCT_ID_REQUIRED",
      field: "productId",
      message: "Product ID is required.",
    });
  }

  /* TYPE */
  if (!isString(productId)) {
    return sendValidationError(res, {
      code: "INVALID_PRODUCT_ID_TYPE",
      field: "productId",
      message: "Product ID must be a string.",
    });
  }

  const normalized = productId.trim();

  if (normalized.length === 0) {
    return sendValidationError(res, {
      code: "PRODUCT_ID_REQUIRED",
      field: "productId",
      message: "Product ID is required.",
    });
  }

  /* LENGTH */
  if (normalized.length !== UUID_LENGTH) {
    return sendValidationError(res, {
      code: "INVALID_PRODUCT_ID_LENGTH",
      field: "productId",
      message: `Product ID must contain exactly ${UUID_LENGTH} characters.`,
    });
  }

  /* UUID v4 */
  if (!isValidUUIDv4(normalized)) {
    return sendValidationError(res, {
      code: "INVALID_PRODUCT_ID",
      field: "productId",
      message: "Product ID must be a valid UUID v4.",
    });
  }

  req.params.productId = normalized.toLowerCase();

  return next();
}

/* =========================================================
   SELLER ID PROTECTION
========================================================= */

function rejectClientSellerId(req, res, next) {
  /* BODY */
  if (isPlainObject(req.body)) {
    for (const field of SELLER_FIELD_ALIASES) {
      if (hasOwn(req.body, field)) {
        return sendValidationError(res, {
          code: "SELLER_ID_NOT_ALLOWED",
          field,
          message: `"${field}" must not be provided by the client. Seller identity comes from the authenticated JWT.`,
          statusCode: 400,
        });
      }
    }
  }

  /* PARAMS */
  if (req.params) {
    for (const field of SELLER_FIELD_ALIASES) {
      if (hasOwn(req.params, field)) {
        return sendValidationError(res, {
          code: "SELLER_ID_NOT_ALLOWED",
          field,
          message: `"${field}" must not be provided in route parameters.`,
        });
      }
    }
  }

  /* QUERY */
  if (req.query) {
    for (const field of SELLER_FIELD_ALIASES) {
      if (hasOwn(req.query, field)) {
        return sendValidationError(res, {
          code: "SELLER_ID_NOT_ALLOWED",
          field,
          message: `"${field}" must not be provided in query parameters.`,
        });
      }
    }
  }

  return next();
}

/* =========================================================
   COMPLIANCE WRAPPER UNWRAPPING
   ---------------------------------------------------------
   Accepts EITHER:
     { ...compliance fields... }
   OR:
     { "compliance": { ...compliance fields... } }
========================================================= */

function unwrapComplianceBody(req, res, next) {
  if (!isPlainObject(req.body)) return next();

  if (!hasOwn(req.body, WRAPPER_KEY)) return next();

  const bodyKeys = Object.keys(req.body);

  if (
    bodyKeys.length !== 1 ||
    !isPlainObject(req.body[WRAPPER_KEY])
  ) {
    return sendValidationError(res, {
      code: "INVALID_COMPLIANCE_WRAPPER",
      field: WRAPPER_KEY,
      message:
        `When using the "${WRAPPER_KEY}" wrapper, it must be the only request field and must contain an object.`,
    });
  }

  const inner = req.body[WRAPPER_KEY];

  if (isEmptyObject(inner)) {
    return sendValidationError(res, {
      code: "EMPTY_COMPLIANCE_BODY",
      field: WRAPPER_KEY,
      message: "Compliance data cannot be empty.",
    });
  }

  req.body = inner;

  return next();
}

/* =========================================================
   BODY STRUCTURE
========================================================= */

function validateComplianceBodyStructure(req, res, next) {
  const body = req.body;

  /* REQUIRED */
  if (body === undefined || body === null) {
    return sendValidationError(res, {
      code: "COMPLIANCE_BODY_REQUIRED",
      field: "body",
      message: "Compliance request body is required.",
    });
  }

  /* OBJECT */
  if (!isPlainObject(body)) {
    return sendValidationError(res, {
      code: "INVALID_COMPLIANCE_BODY",
      field: "body",
      message: "Compliance request body must be a JSON object.",
    });
  }

  /* NOT EMPTY */
  if (isEmptyObject(body)) {
    return sendValidationError(res, {
      code: "EMPTY_COMPLIANCE_BODY",
      field: "body",
      message: "Compliance request body cannot be empty.",
    });
  }

  /* REJECT PROTO-POLLUTION KEYS */
  for (const key of Object.keys(body)) {
    if (FORBIDDEN_PROTO_KEYS.has(key)) {
      return sendValidationError(res, {
        code: "INVALID_COMPLIANCE_BODY",
        field: key,
        message: `"${key}" is not allowed in the compliance body.`,
      });
    }
  }

  /* MAX FIELD COUNT */
  const fieldCount = Object.keys(body).length;

  if (fieldCount > LIMITS.MAX_BODY_FIELDS) {
    return sendValidationError(res, {
      code: "TOO_MANY_COMPLIANCE_FIELDS",
      field: "body",
      message: `Compliance body must not contain more than ${LIMITS.MAX_BODY_FIELDS} fields.`,
    });
  }

  return next();
}

/* =========================================================
   UNKNOWN / PROTECTED BODY FIELD PROTECTION
========================================================= */

function rejectUnsupportedBodyFields(req, res, next) {
  const body = req.body;

  if (!isPlainObject(body)) return next();

  for (const field of Object.keys(body)) {
    if (PROTECTED_BODY_FIELDS.has(field)) {
      return sendValidationError(res, {
        code: "CLIENT_CONTROLLED_FIELD_NOT_ALLOWED",
        field,
        message: `"${field}" must not be provided by the client.`,
      });
    }

    if (!ALLOWED_BODY_FIELDS.has(field)) {
      return sendValidationError(res, {
        code: "UNSUPPORTED_COMPLIANCE_FIELD",
        field,
        message: `Unsupported compliance field "${field}".`,
        details: {
          allowed: [...ALLOWED_BODY_FIELDS],
        },
      });
    }
  }

  return next();
}

/* =========================================================
   OPTIONAL STRING FIELD VALIDATOR
========================================================= */

function validateOptionalStringField(
  value,
  fieldName,
  min,
  max,
  res
) {
  /* OPTIONAL */
  if (value === undefined || value === null) return null;

  /* TYPE */
  if (!isString(value)) {
    return sendValidationError(res, {
      code: `INVALID_${fieldName.toUpperCase()}`,
      field: fieldName,
      message: `${fieldName} must be a string.`,
    });
  }

  const trimmed = value.trim();

  /* Empty → treated as null (caller normalizes) */
  if (trimmed.length === 0) return null;

  /* CONTROL CHARS */
  if (containsControlCharacters(trimmed)) {
    return sendValidationError(res, {
      code: `INVALID_${fieldName.toUpperCase()}`,
      field: fieldName,
      message: `${fieldName} contains invalid control characters.`,
    });
  }

  /* MIN */
  if (trimmed.length < min) {
    return sendValidationError(res, {
      code: `${fieldName.toUpperCase()}_TOO_SHORT`,
      field: fieldName,
      message: `${fieldName} must contain at least ${min} characters.`,
    });
  }

  /* MAX */
  if (trimmed.length > max) {
    return sendValidationError(res, {
      code: `${fieldName.toUpperCase()}_TOO_LONG`,
      field: fieldName,
      message: `${fieldName} must not exceed ${max} characters.`,
    });
  }

  return null;
}

/* =========================================================
   CERTIFICATION REQUIRED FIELD VALIDATOR
========================================================= */

function validateRequiredCertificationField(
  value,
  fieldPath,
  min,
  max,
  res
) {
  /* REQUIRED */
  if (value === undefined || value === null) {
    return sendValidationError(res, {
      code: "CERTIFICATION_FIELD_REQUIRED",
      field: fieldPath,
      message: `${fieldPath} is required.`,
    });
  }

  if (!isString(value)) {
    return sendValidationError(res, {
      code: "INVALID_CERTIFICATION_FIELD_TYPE",
      field: fieldPath,
      message: `${fieldPath} must be a string.`,
    });
  }

  const trimmed = value.trim();

  if (trimmed.length === 0) {
    return sendValidationError(res, {
      code: "CERTIFICATION_FIELD_REQUIRED",
      field: fieldPath,
      message: `${fieldPath} is required and cannot be empty.`,
    });
  }

  if (containsControlCharacters(trimmed)) {
    return sendValidationError(res, {
      code: "INVALID_CERTIFICATION_FIELD",
      field: fieldPath,
      message: `${fieldPath} contains invalid control characters.`,
    });
  }

  if (trimmed.length < min) {
    return sendValidationError(res, {
      code: "CERTIFICATION_FIELD_TOO_SHORT",
      field: fieldPath,
      message: `${fieldPath} must contain at least ${min} characters.`,
    });
  }

  if (trimmed.length > max) {
    return sendValidationError(res, {
      code: "CERTIFICATION_FIELD_TOO_LONG",
      field: fieldPath,
      message: `${fieldPath} must not exceed ${max} characters.`,
    });
  }

  return null;
}

/* =========================================================
   CERTIFICATION STRUCTURE VALIDATION
========================================================= */

function validateCertificationStructure(req, res, next) {
  const certifications = req.body.certifications;

  /* OPTIONAL */
  if (certifications === undefined || certifications === null) {
    return next();
  }

  /* ARRAY */
  if (!Array.isArray(certifications)) {
    return sendValidationError(res, {
      code: "INVALID_CERTIFICATIONS",
      field: "certifications",
      message: "certifications must be an array.",
    });
  }

  /* MAX ITEMS */
  if (certifications.length > LIMITS.MAX_CERTIFICATIONS) {
    return sendValidationError(res, {
      code: "TOO_MANY_CERTIFICATIONS",
      field: "certifications",
      message: `certifications must not contain more than ${LIMITS.MAX_CERTIFICATIONS} items.`,
    });
  }

  const names = new Set();
  const numbers = new Set();

  for (let index = 0; index < certifications.length; index += 1) {
    const cert = certifications[index];
    const prefix = `certifications[${index}]`;

    /* OBJECT */
    if (!isPlainObject(cert)) {
      return sendValidationError(res, {
        code: "INVALID_CERTIFICATION_ITEM",
        field: prefix,
        message: `${prefix} must be an object.`,
      });
    }

    /* ONLY ALLOWED FIELDS */
    for (const field of Object.keys(cert)) {
      if (!CERTIFICATION_ALLOWED_FIELDS.has(field)) {
        return sendValidationError(res, {
          code: "UNSUPPORTED_CERTIFICATION_FIELD",
          field: `${prefix}.${field}`,
          message: `${prefix}.${field} is not allowed.`,
          details: {
            allowed: [...CERTIFICATION_ALLOWED_FIELDS],
          },
        });
      }
    }

    /* NAME * */
    let error = validateRequiredCertificationField(
      cert.name,
      `${prefix}.name`,
      LIMITS.CERTIFICATION_NAME_MIN,
      LIMITS.CERTIFICATION_NAME_MAX,
      res
    );
    if (error) return error;

    /* NUMBER * */
    error = validateRequiredCertificationField(
      cert.number,
      `${prefix}.number`,
      LIMITS.CERTIFICATION_NUMBER_MIN,
      LIMITS.CERTIFICATION_NUMBER_MAX,
      res
    );
    if (error) return error;

    /* NORMALIZE */
    cert.name = cert.name.trim();
    cert.number = cert.number.trim();

    /* DUPLICATE NAME */
    const normalizedName = cert.name.toLowerCase();
    if (names.has(normalizedName)) {
      return sendValidationError(res, {
        code: "DUPLICATE_CERTIFICATION_NAME",
        field: `${prefix}.name`,
        message: "Duplicate certification name is not allowed.",
      });
    }
    names.add(normalizedName);

    /* DUPLICATE NUMBER */
    const normalizedNumber = cert.number.toLowerCase();
    if (numbers.has(normalizedNumber)) {
      return sendValidationError(res, {
        code: "DUPLICATE_CERTIFICATION_NUMBER",
        field: `${prefix}.number`,
        message: "Duplicate certification number is not allowed.",
      });
    }
    numbers.add(normalizedNumber);
  }

  return next();
}

/* =========================================================
   COMPLIANCE STRING FIELD VALIDATION
========================================================= */

const STRING_FIELD_CHECKS = Object.freeze([
  { field: "bis", min: LIMITS.BIS_MIN, max: LIMITS.BIS_MAX },
  { field: "isi", min: LIMITS.ISI_MIN, max: LIMITS.ISI_MAX },
  { field: "ce", min: LIMITS.CE_MIN, max: LIMITS.CE_MAX },
  { field: "rohs", min: LIMITS.ROHS_MIN, max: LIMITS.ROHS_MAX },
  { field: "fssai", min: LIMITS.FSSAI_MIN, max: LIMITS.FSSAI_MAX },
  {
    field: "countryOfOrigin",
    min: LIMITS.COUNTRY_MIN,
    max: LIMITS.COUNTRY_MAX,
  },
  {
    field: "manufacturer",
    min: LIMITS.MANUFACTURER_MIN,
    max: LIMITS.MANUFACTURER_MAX,
  },
  {
    field: "importer",
    min: LIMITS.IMPORTER_MIN,
    max: LIMITS.IMPORTER_MAX,
  },
  {
    field: "license",
    min: LIMITS.LICENSE_MIN,
    max: LIMITS.LICENSE_MAX,
  },
  {
    field: "regulatoryInformation",
    min: LIMITS.REGULATORY_INFORMATION_MIN,
    max: LIMITS.REGULATORY_INFORMATION_MAX,
  },
  {
    field: "safetyInformation",
    min: LIMITS.SAFETY_INFORMATION_MIN,
    max: LIMITS.SAFETY_INFORMATION_MAX,
  },
]);

function validateComplianceStringFields(req, res, next) {
  const body = req.body;

  for (const { field, min, max } of STRING_FIELD_CHECKS) {
    if (!hasOwn(body, field)) continue;

    const error = validateOptionalStringField(
      body[field],
      field,
      min,
      max,
      res
    );

    if (error) return error;

    /*
     * Normalize: trim, blank → null
     */
    if (typeof body[field] === "string") {
      const trimmed = body[field].trim();
      body[field] = trimmed.length > 0 ? trimmed : null;
    }
  }

  return next();
}

/* =========================================================
   BODY NORMALIZATION (final defensive pass)
========================================================= */

function normalizeComplianceBody(req, res, next) {
  const body = req.body;

  if (!isPlainObject(body)) return next();

  for (const { field } of STRING_FIELD_CHECKS) {
    if (typeof body[field] === "string") {
      const trimmed = body[field].trim();
      body[field] = trimmed.length > 0 ? trimmed : null;
    }
  }

  return next();
}

/* =========================================================
   MIRROR VALIDATED DATA
========================================================= */

function attachValidatedCompliance(req, res, next) {
  if (isPlainObject(req.body)) {
    req.validatedCompliance = req.body;
  }
  return next();
}

/* =========================================================
   SAVE COMPLIANCE VALIDATION CHAIN
========================================================= */

const validateSaveCompliance = [
  /* PRODUCT ID * */
  validateProductId,

  /* BODY * */
  validateComplianceBodyStructure,

  /* COMPLIANCE WRAPPER UNWRAP */
  unwrapComplianceBody,

  /* SELLER SECURITY */
  rejectClientSellerId,

  /* PROTECTED / UNKNOWN FIELDS */
  rejectUnsupportedBodyFields,

  /* CERTIFICATIONS */
  validateCertificationStructure,

  /* STRING LIMITS */
  validateComplianceStringFields,

  /* NORMALIZATION */
  normalizeComplianceBody,

  /* FINAL BUSINESS VALIDATION */
  validatePayload(validateCompliancePayload, {
    field: "body",

    message: "Compliance validation failed.",

    code: "PRODUCT_COMPLIANCE_VALIDATION_ERROR",

    attachAs: "validatedCompliance",

    required: true,

    allowEmpty: false,
  }),

  /* MIRROR FOR CONTROLLER */
  attachValidatedCompliance,
];

/* =========================================================
   WRITE ROUTES (POST / PUT / PATCH)
========================================================= */

router.post(
  "/:productId/compliance",
  ...validateSaveCompliance,
  productComplianceController.saveCompliance
);

router.put(
  "/:productId/compliance",
  ...validateSaveCompliance,
  productComplianceController.saveCompliance
);

router.patch(
  "/:productId/compliance",
  ...validateSaveCompliance,
  productComplianceController.saveCompliance
);

/* =========================================================
   GET COMPLIANCE
========================================================= */

router.get(
  "/:productId/compliance",
  validateProductId,
  rejectClientSellerId,
  productComplianceController.getCompliance
);

/* =========================================================
   DELETE COMPLIANCE
========================================================= */

router.delete(
  "/:productId/compliance",
  validateProductId,
  rejectClientSellerId,
  productComplianceController.deleteCompliance
);

/* =========================================================
   EXPORT
========================================================= */

module.exports = router;

/* =========================================================
   TEST EXPORTS
========================================================= */

module.exports.__internal = {
  LIMITS,
  UUID_V4_REGEX,
  UUID_LENGTH,
  ALLOWED_BODY_FIELDS,
  PROTECTED_BODY_FIELDS,
  CERTIFICATION_ALLOWED_FIELDS,
  SELLER_FIELD_ALIASES,
  FORBIDDEN_PROTO_KEYS,
  WRAPPER_KEY,
  STRING_FIELD_CHECKS,
  validateProductId,
  rejectClientSellerId,
  unwrapComplianceBody,
  validateComplianceBodyStructure,
  rejectUnsupportedBodyFields,
  validateOptionalStringField,
  validateRequiredCertificationField,
  validateCertificationStructure,
  validateComplianceStringFields,
  normalizeComplianceBody,
  attachValidatedCompliance,
  sendValidationError,
  isPlainObject,
  isEmptyObject,
  hasOwn,
  isString,
  containsControlCharacters,
  isValidUUIDv4,
};