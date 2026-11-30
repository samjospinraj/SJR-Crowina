"use strict";

/* =========================================================
   SJR CROWNIA
   PRODUCT COMPLIANCE CONTROLLER

   REQUIRED (*)
   ---------------------------------------------------------
   productId (URL)

   certifications[].name
   certifications[].number
   ---------------------------------------------------------
   certifications itself is OPTIONAL.

   If certifications is supplied:
     - must be an array
     - maximum 20 items
     - every item requires name + number

   OPTIONAL WITH MIN/MAX
   ---------------------------------------------------------
   bis
   isi
   ce
   rohs
   fssai
   countryOfOrigin
   manufacturer
   importer
   license
   regulatoryInformation
   safetyInformation
========================================================= */

const { isUUID } = require("validator");

const ProductCompliance = require(
  "../../../models/seller/product/ProductCompliance"
);

const Product = require(
  "../../../models/seller/product/Product"
);

const {
  upsertOne,
  upsertOneDetailed,
} = require(
  "../../../services/seller/product/productChildService"
);

/* =========================================================
   CONSTANTS
========================================================= */

const UUID_LENGTH = 36;
const MAX_CERTIFICATIONS = 20;

const LIMITS = Object.freeze({
  /* Certification */
  CERT_NAME_MIN: 2,
  CERT_NAME_MAX: 120,

  CERT_NUMBER_MIN: 2,
  CERT_NUMBER_MAX: 120,

  /* Compliance codes */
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

  /* Country */
  COUNTRY_MIN: 2,
  COUNTRY_MAX: 100,

  /* Manufacturer / Importer */
  MANUFACTURER_MIN: 2,
  MANUFACTURER_MAX: 180,

  IMPORTER_MIN: 2,
  IMPORTER_MAX: 180,

  /* License */
  LICENSE_MIN: 2,
  LICENSE_MAX: 120,

  /* Information */
  REGULATORY_MIN: 2,
  REGULATORY_MAX: 5000,

  SAFETY_MIN: 2,
  SAFETY_MAX: 5000,
});

/* =========================================================
   ALLOWED FIELDS
========================================================= */

const ALLOWED_FIELDS = new Set([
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

/* =========================================================
   CLIENT-CONTROLLED / FORBIDDEN FIELDS
========================================================= */

const FORBIDDEN_FIELDS = new Set([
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

const CERTIFICATION_ALLOWED_FIELDS = new Set([
  "name",
  "number",
]);

/* =========================================================
   COMPLIANCE CODE FIELDS (uppercased on normalize)
========================================================= */

const COMPLIANCE_CODE_FIELDS = new Set([
  "bis",
  "isi",
  "ce",
  "rohs",
  "fssai",
]);

/* =========================================================
   STRING FIELD CONFIGURATION
========================================================= */

const STRING_FIELDS = Object.freeze([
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
    min: LIMITS.REGULATORY_MIN,
    max: LIMITS.REGULATORY_MAX,
  },
  {
    field: "safetyInformation",
    min: LIMITS.SAFETY_MIN,
    max: LIMITS.SAFETY_MAX,
  },
]);

/* =========================================================
   HELPERS
========================================================= */

/**
 * Get authenticated seller ID.
 *
 * SECURITY: Only trust `req.seller`. Do NOT fall back to
 * `req.user` or `req.auth`, which may represent a different
 * principal (e.g. an admin acting on behalf of a seller).
 */
const getSellerId = (req) => {
  const candidates = [
    req?.seller?.id,
    req?.seller?.sellerId,
  ];

  for (const candidate of candidates) {
    if (
      candidate !== undefined &&
      candidate !== null &&
      candidate !== ""
    ) {
      return candidate;
    }
  }

  return null;
};

/* =========================================================
   ERROR CREATORS
========================================================= */

/**
 * 422-class validation error (semantic).
 */
const createValidationError = (
  message,
  code = "PRODUCT_COMPLIANCE_VALIDATION_ERROR",
  field = "body"
) => {
  const error = new Error(message);

  error.name = "ProductComplianceValidationError";
  error.code = code;
  error.statusCode = 422;
  error.status = 422;
  error.field = field;

  return error;
};

/**
 * 400-class malformed-request error.
 */
const createBadRequestError = (
  message,
  code = "PRODUCT_COMPLIANCE_BAD_REQUEST",
  field = "body"
) => {
  const error = new Error(message);

  error.name = "ProductComplianceBadRequestError";
  error.code = code;
  error.statusCode = 400;
  error.status = 400;
  error.field = field;

  return error;
};

/**
 * 404-class not-found error.
 */
const createNotFoundError = (
  message,
  code = "PRODUCT_COMPLIANCE_NOT_FOUND",
  field = "productId"
) => {
  const error = new Error(message);

  error.name = "ProductComplianceNotFoundError";
  error.code = code;
  error.statusCode = 404;
  error.status = 404;
  error.field = field;

  return error;
};

/* =========================================================
   PLAIN OBJECT
========================================================= */

const isPlainObject = (value) => {
  if (
    value === null ||
    typeof value !== "object" ||
    Array.isArray(value)
  ) {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);

  return prototype === Object.prototype || prototype === null;
};

/* =========================================================
   SELLER AUTHENTICATION
========================================================= */

const requireSeller = (req) => {
  const sellerId = getSellerId(req);

  if (
    sellerId === undefined ||
    sellerId === null ||
    sellerId === ""
  ) {
    const error = new Error("Seller authentication required.");
    error.name = "ProductComplianceAuthError";
    error.code = "SELLER_AUTH_REQUIRED";
    error.statusCode = 401;
    error.status = 401;
    throw error;
  }

  return sellerId;
};

/* =========================================================
   PRODUCT ID VALIDATION
========================================================= */

const validateProductId = (req) => {
  const rawProductId = req.params?.productId;

  if (
    rawProductId === undefined ||
    rawProductId === null ||
    rawProductId === ""
  ) {
    throw createBadRequestError(
      "Product ID is required.",
      "PRODUCT_ID_REQUIRED",
      "productId"
    );
  }

  if (typeof rawProductId !== "string") {
    throw createBadRequestError(
      "Product ID must be a string.",
      "PRODUCT_ID_TYPE",
      "productId"
    );
  }

  const productId = rawProductId.trim();

  if (productId.length === 0) {
    throw createBadRequestError(
      "Product ID is required.",
      "PRODUCT_ID_REQUIRED",
      "productId"
    );
  }

  if (productId.length !== UUID_LENGTH) {
    throw createBadRequestError(
      "Product ID must contain exactly 36 characters.",
      "PRODUCT_ID_LENGTH",
      "productId"
    );
  }

  if (!isUUID(productId, 4)) {
    throw createBadRequestError(
      "Product ID must be a valid UUID v4.",
      "INVALID_PRODUCT_ID",
      "productId"
    );
  }

  return productId.toLowerCase();
};

/* =========================================================
   REQUEST BODY VALIDATION
========================================================= */

const validateRequestBody = (body) => {
  if (body === undefined || body === null) {
    throw createBadRequestError(
      "Request body is required.",
      "COMPLIANCE_BODY_REQUIRED"
    );
  }

  if (!isPlainObject(body)) {
    throw createBadRequestError(
      "Request body must be a plain object.",
      "COMPLIANCE_BODY_TYPE"
    );
  }

  if (Object.keys(body).length === 0) {
    throw createBadRequestError(
      "Request body cannot be empty.",
      "COMPLIANCE_BODY_EMPTY"
    );
  }

  return body;
};

/* =========================================================
   EXTRACT COMPLIANCE DATA
   ---------------------------------------------------------
   Supports both:

   1. Direct:
      { "certifications": [...] }

   2. Wrapped:
      { "compliance": { ... } }

   When the wrapper is used, it MUST be the only key.
========================================================= */

const extractComplianceData = (body) => {
  const hasComplianceWrapper =
    Object.prototype.hasOwnProperty.call(body, "compliance");

  if (!hasComplianceWrapper) {
    return { ...body };
  }

  const bodyKeys = Object.keys(body);

  if (bodyKeys.length !== 1) {
    throw createBadRequestError(
      "When using the compliance wrapper, it must be the only request field.",
      "INVALID_COMPLIANCE_WRAPPER",
      "compliance"
    );
  }

  const compliance = body.compliance;

  if (!isPlainObject(compliance)) {
    throw createBadRequestError(
      "Compliance data must be a plain object.",
      "INVALID_COMPLIANCE_DATA",
      "compliance"
    );
  }

  if (Object.keys(compliance).length === 0) {
    throw createBadRequestError(
      "Compliance data cannot be empty.",
      "COMPLIANCE_DATA_EMPTY",
      "compliance"
    );
  }

  return { ...compliance };
};

/* =========================================================
   FORBIDDEN FIELD VALIDATION
========================================================= */

const rejectForbiddenFields = (compliance) => {
  const forbidden = Object.keys(compliance).filter((field) =>
    FORBIDDEN_FIELDS.has(field)
  );

  if (forbidden.length === 0) return;

  const error = createBadRequestError(
    "Client-controlled fields are not allowed.",
    "COMPLIANCE_FORBIDDEN_FIELDS"
  );

  error.details = forbidden.map((field) => ({
    field,
    message: `${field} is controlled by the server.`,
  }));

  throw error;
};

/* =========================================================
   UNKNOWN FIELD VALIDATION
========================================================= */

const validateAllowedFields = (compliance) => {
  const unknown = Object.keys(compliance).filter(
    (field) => !ALLOWED_FIELDS.has(field)
  );

  if (unknown.length === 0) return;

  const error = createBadRequestError(
    "Compliance request contains unsupported fields.",
    "COMPLIANCE_UNKNOWN_FIELDS"
  );

  error.details = unknown.map((field) => ({
    field,
    message: `${field} is not allowed in compliance data.`,
  }));

  throw error;
};

/* =========================================================
   CONTROL CHARACTER VALIDATION
========================================================= */

const hasControlCharacters = (value) =>
  /[\u0000-\u001F\u007F]/.test(value);

/* =========================================================
   STRING VALIDATION
   ---------------------------------------------------------
   Returns:
     - the trimmed, normalized string
     - null when explicitly null and !required
     - undefined when input is undefined and !required
========================================================= */

const validateStringField = (
  value,
  field,
  min,
  max,
  { required = false } = {}
) => {
  /* -------------------------------------------------------
     Absent / null
  ------------------------------------------------------- */

  if (value === undefined) {
    if (required) {
      throw createValidationError(
        `${field} is required.`,
        "COMPLIANCE_FIELD_REQUIRED",
        field
      );
    }
    return undefined;
  }

  if (value === null || value === "") {
    if (required) {
      throw createValidationError(
        `${field} is required.`,
        "COMPLIANCE_FIELD_REQUIRED",
        field
      );
    }
    return null;
  }

  /* -------------------------------------------------------
     Strict type
  ------------------------------------------------------- */

  if (typeof value !== "string") {
    throw createValidationError(
      `${field} must be a string.`,
      "COMPLIANCE_FIELD_TYPE",
      field
    );
  }

  /* -------------------------------------------------------
     Control characters
  ------------------------------------------------------- */

  if (hasControlCharacters(value)) {
    throw createValidationError(
      `${field} contains invalid control characters.`,
      "COMPLIANCE_CONTROL_CHARACTER",
      field
    );
  }

  const trimmed = value.trim();

  /* -------------------------------------------------------
     Blank string
  ------------------------------------------------------- */

  if (trimmed.length === 0) {
    if (required) {
      throw createValidationError(
        `${field} is required and cannot be blank.`,
        "COMPLIANCE_FIELD_REQUIRED",
        field
      );
    }

    throw createValidationError(
      `${field} cannot be blank when provided.`,
      "COMPLIANCE_BLANK_STRING",
      field
    );
  }

  /* -------------------------------------------------------
     Min / max
  ------------------------------------------------------- */

  if (trimmed.length < min) {
    throw createValidationError(
      `${field} must contain at least ${min} characters.`,
      "COMPLIANCE_MIN_LENGTH",
      field
    );
  }

  if (trimmed.length > max) {
    throw createValidationError(
      `${field} must not exceed ${max} characters.`,
      "COMPLIANCE_MAX_LENGTH",
      field
    );
  }

  return trimmed;
};

/* =========================================================
   COMPLIANCE STRING FIELDS
========================================================= */

const validateComplianceStringFields = (compliance) => {
  const normalized = { ...compliance };

  for (const { field, min, max } of STRING_FIELDS) {
    if (!Object.prototype.hasOwnProperty.call(normalized, field)) {
      continue;
    }

    const value = validateStringField(
      normalized[field],
      field,
      min,
      max,
      { required: false }
    );

    if (value === undefined) {
      delete normalized[field];
      continue;
    }

    /* -----------------------------------------------------
       Uppercase compliance codes for consistency with the
       underlying model normalizer.
    ----------------------------------------------------- */

    if (
      value !== null &&
      COMPLIANCE_CODE_FIELDS.has(field)
    ) {
      normalized[field] = value.toUpperCase();
    } else {
      normalized[field] = value;
    }
  }

  return normalized;
};

/* =========================================================
   CERTIFICATIONS VALIDATION
========================================================= */

const validateCertifications = (certifications) => {
  if (certifications === null) return null;

  if (!Array.isArray(certifications)) {
    throw createValidationError(
      "certifications must be an array.",
      "INVALID_CERTIFICATIONS",
      "certifications"
    );
  }

  if (certifications.length > MAX_CERTIFICATIONS) {
    throw createValidationError(
      `certifications cannot contain more than ${MAX_CERTIFICATIONS} items.`,
      "CERTIFICATIONS_MAX_ITEMS",
      "certifications"
    );
  }

  const normalized = [];
  const seenKeys = new Map();

  for (let index = 0; index < certifications.length; index += 1) {
    const cert = certifications[index];
    const prefix = `certifications[${index}]`;

    /* -----------------------------------------------------
       Object check
    ----------------------------------------------------- */

    if (!isPlainObject(cert)) {
      throw createValidationError(
        `${prefix} must be a plain object.`,
        "CERTIFICATION_OBJECT_TYPE",
        prefix
      );
    }

    /* -----------------------------------------------------
       Unknown certification fields
    ----------------------------------------------------- */

    const unknown = Object.keys(cert).filter(
      (field) => !CERTIFICATION_ALLOWED_FIELDS.has(field)
    );

    if (unknown.length > 0) {
      const error = createValidationError(
        `${prefix} contains unsupported fields.`,
        "CERTIFICATION_UNKNOWN_FIELDS",
        prefix
      );

      error.details = unknown.map((field) => ({
        field: `${prefix}.${field}`,
        message: `${field} is not allowed.`,
      }));

      throw error;
    }

    /* -----------------------------------------------------
       name*
    ----------------------------------------------------- */

    if (!Object.prototype.hasOwnProperty.call(cert, "name")) {
      throw createValidationError(
        `${prefix}.name is required.`,
        "CERTIFICATION_NAME_REQUIRED",
        `${prefix}.name`
      );
    }

    /* -----------------------------------------------------
       number*
    ----------------------------------------------------- */

    if (!Object.prototype.hasOwnProperty.call(cert, "number")) {
      throw createValidationError(
        `${prefix}.number is required.`,
        "CERTIFICATION_NUMBER_REQUIRED",
        `${prefix}.number`
      );
    }

    /* -----------------------------------------------------
       Validate
    ----------------------------------------------------- */

    const name = validateStringField(
      cert.name,
      `${prefix}.name`,
      LIMITS.CERT_NAME_MIN,
      LIMITS.CERT_NAME_MAX,
      { required: true }
    );

    const number = validateStringField(
      cert.number,
      `${prefix}.number`,
      LIMITS.CERT_NUMBER_MIN,
      LIMITS.CERT_NUMBER_MAX,
      { required: true }
    );

    /* -----------------------------------------------------
       Duplicate protection
    ----------------------------------------------------- */

    const duplicateKey =
      `${name.toLowerCase()}::${number.toLowerCase()}`;

    if (seenKeys.has(duplicateKey)) {
      throw createValidationError(
        `${prefix} duplicates another certification (first at index ${seenKeys.get(duplicateKey)}).`,
        "CERTIFICATION_DUPLICATE",
        prefix
      );
    }

    seenKeys.set(duplicateKey, index);

    normalized.push({ name, number });
  }

  return normalized;
};

/* =========================================================
   PREPARE COMPLIANCE DATA
========================================================= */

const prepareComplianceData = (req) => {
  const body = validateRequestBody(req.body);

  const compliance = extractComplianceData(body);

  rejectForbiddenFields(compliance);

  validateAllowedFields(compliance);

  const normalized = { ...compliance };

  /* -------------------------------------------------------
     Certifications
  ------------------------------------------------------- */

  if (
    Object.prototype.hasOwnProperty.call(
      normalized,
      "certifications"
    )
  ) {
    normalized.certifications = validateCertifications(
      normalized.certifications
    );
  }

  /* -------------------------------------------------------
     String fields
  ------------------------------------------------------- */

  return validateComplianceStringFields(normalized);
};

/* =========================================================
   PRODUCT OWNERSHIP
========================================================= */

const verifyProductOwnership = async (
  productId,
  sellerId,
  transaction = null
) => {
  const product = await Product.findOne({
    where: {
      id: productId,
      sellerId,
    },
    attributes: ["id"],
    transaction,
  });

  if (!product) {
    throw createNotFoundError(
      "Product not found or you do not have permission to access it.",
      "PRODUCT_NOT_FOUND",
      "productId"
    );
  }

  return product;
};

/* =========================================================
   ERROR HANDLER
========================================================= */

const handleError = (res, error) => {
  /*
   * Sanitized logging — do NOT dump the full error object.
   */
  console.error(
    "[SJR CROWNIA] Product Compliance Controller Error:",
    {
      name: error?.name,
      code: error?.code,
      statusCode: error?.statusCode,
      message: error?.message,
    }
  );

  /* -------------------------------------------------------
     Our custom error types
  ------------------------------------------------------- */

  const isCustom =
    error?.name === "ProductComplianceValidationError" ||
    error?.name === "ProductComplianceBadRequestError" ||
    error?.name === "ProductComplianceNotFoundError" ||
    error?.name === "ProductComplianceAuthError";

  const hasComplianceCode =
    typeof error?.code === "string" &&
    (error.code.startsWith("COMPLIANCE_") ||
      error.code.startsWith("CERTIFICATION_") ||
      error.code.startsWith("PRODUCT_") ||
      error.code === "SELLER_AUTH_REQUIRED");

  if (isCustom || hasComplianceCode) {
    const status =
      Number.isInteger(error.statusCode) &&
      error.statusCode >= 400 &&
      error.statusCode <= 599
        ? error.statusCode
        : Number.isInteger(error.status) &&
          error.status >= 400 &&
          error.status <= 599
        ? error.status
        : 422;

    return res.status(status).json({
      success: false,
      message: error.message || "Product compliance request failed.",
      code: error.code || "PRODUCT_COMPLIANCE_ERROR",
      ...(error.field ? { field: error.field } : {}),
      ...(error.details !== undefined ? { details: error.details } : {}),
    });
  }

  /* -------------------------------------------------------
     Sequelize validation
  ------------------------------------------------------- */

  if (error?.name === "SequelizeValidationError") {
    return res.status(422).json({
      success: false,
      message: "Product compliance validation failed.",
      code: "PRODUCT_COMPLIANCE_VALIDATION_ERROR",
      errors: Array.isArray(error.errors)
        ? error.errors.map((item) => ({
            field: item.path,
            message: item.message,
            value: item.value,
          }))
        : [],
    });
  }

  /* -------------------------------------------------------
     Unique constraint
  ------------------------------------------------------- */

  if (error?.name === "SequelizeUniqueConstraintError") {
    return res.status(409).json({
      success: false,
      message: "Product compliance already exists.",
      code: "PRODUCT_COMPLIANCE_ALREADY_EXISTS",
      errors: Array.isArray(error.errors)
        ? error.errors.map((item) => ({
            field: item.path,
            message: item.message,
          }))
        : [],
    });
  }

  /* -------------------------------------------------------
     Foreign key
  ------------------------------------------------------- */

  if (error?.name === "SequelizeForeignKeyConstraintError") {
    return res.status(422).json({
      success: false,
      message: "Invalid product or compliance reference.",
      code: "INVALID_PRODUCT_REFERENCE",
    });
  }

  /* -------------------------------------------------------
     Database error
  ------------------------------------------------------- */

  if (error?.name === "SequelizeDatabaseError") {
    return res.status(500).json({
      success: false,
      message:
        "A database error occurred while processing product compliance.",
      code: "PRODUCT_COMPLIANCE_DATABASE_ERROR",
    });
  }

  /* -------------------------------------------------------
     Generic
  ------------------------------------------------------- */

  const statusCode =
    Number.isInteger(error?.statusCode) &&
    error.statusCode >= 400 &&
    error.statusCode <= 599
      ? error.statusCode
      : Number.isInteger(error?.status) &&
        error.status >= 400 &&
        error.status <= 599
      ? error.status
      : 500;

  const safeMessage =
    statusCode >= 500
      ? "Unable to process product compliance."
      : error?.message || "Unable to process product compliance.";

  return res.status(statusCode).json({
    success: false,
    message: safeMessage,
    code: error?.code || "PRODUCT_COMPLIANCE_ERROR",
    ...(error?.details !== undefined ? { details: error.details } : {}),
  });
};

/* =========================================================
   SAVE / CREATE / UPDATE
========================================================= */

exports.saveCompliance = async (req, res) => {
  try {
    const sellerId = requireSeller(req);
    const productId = validateProductId(req);
    const complianceData = prepareComplianceData(req);

    await verifyProductOwnership(productId, sellerId);

    /*
     * upsertOneDetailed returns { record, created }.
     * Fall back to upsertOne if the service doesn't expose
     * the detailed variant.
     */
    let savedCompliance;
    let created = false;

    if (typeof upsertOneDetailed === "function") {
      const result = await upsertOneDetailed({
        Model: ProductCompliance,
        productId,
        sellerId,
        data: complianceData,
      });

      savedCompliance = result.record;
      created = Boolean(result.created);
    } else {
      savedCompliance = await upsertOne({
        Model: ProductCompliance,
        productId,
        sellerId,
        data: complianceData,
      });
    }

    return res.status(created ? 201 : 200).json({
      success: true,
      message: created
        ? "Product compliance information created successfully."
        : "Product compliance information updated successfully.",
      code: "PRODUCT_COMPLIANCE_SAVED",
      data: {
        productId,
        created,
        compliance: savedCompliance,
      },
    });
  } catch (error) {
    return handleError(res, error);
  }
};

/* =========================================================
   ALIASES
========================================================= */

exports.createCompliance = exports.saveCompliance;
exports.updateCompliance = exports.saveCompliance;
exports.upsertCompliance = exports.saveCompliance;
exports.patchCompliance = exports.saveCompliance;

/* =========================================================
   GET
========================================================= */

exports.getCompliance = async (req, res) => {
  try {
    const sellerId = requireSeller(req);
    const productId = validateProductId(req);

    await verifyProductOwnership(productId, sellerId);

    const compliance = await ProductCompliance.findOne({
      where: { productId },
    });

    return res.status(200).json({
      success: true,
      message: "Product compliance fetched successfully.",
      code: "PRODUCT_COMPLIANCE_FETCHED",
      data: {
        productId,
        compliance: compliance || null,
      },
    });
  } catch (error) {
    return handleError(res, error);
  }
};

/* =========================================================
   DELETE
========================================================= */

exports.deleteCompliance = async (req, res) => {
  try {
    const sellerId = requireSeller(req);
    const productId = validateProductId(req);

    await verifyProductOwnership(productId, sellerId);

    const deleted = await ProductCompliance.destroy({
      where: { productId },
    });

    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: "Product compliance not found.",
        code: "PRODUCT_COMPLIANCE_NOT_FOUND",
        data: { productId },
      });
    }

    return res.status(200).json({
      success: true,
      message: "Product compliance deleted successfully.",
      code: "PRODUCT_COMPLIANCE_DELETED",
      data: {
        productId,
        deleted,
      },
    });
  } catch (error) {
    return handleError(res, error);
  }
};

/* =========================================================
   TEST / HELPER EXPORTS
========================================================= */

exports.getSellerId = getSellerId;

exports.isPlainObject = isPlainObject;

exports.requireSeller = requireSeller;

exports.validateProductId = validateProductId;

exports.validateRequestBody = validateRequestBody;

exports.extractComplianceData = extractComplianceData;

exports.rejectForbiddenFields = rejectForbiddenFields;

exports.validateAllowedFields = validateAllowedFields;

exports.validateStringField = validateStringField;

exports.validateCertifications = validateCertifications;

exports.validateComplianceStringFields =
  validateComplianceStringFields;

exports.prepareComplianceData = prepareComplianceData;

exports.verifyProductOwnership = verifyProductOwnership;

exports.handleError = handleError;

exports.createValidationError = createValidationError;
exports.createBadRequestError = createBadRequestError;
exports.createNotFoundError = createNotFoundError;

exports.LIMITS = LIMITS;

exports.ALLOWED_FIELDS = ALLOWED_FIELDS;

exports.FORBIDDEN_FIELDS = FORBIDDEN_FIELDS;

exports.CERTIFICATION_ALLOWED_FIELDS =
  CERTIFICATION_ALLOWED_FIELDS;

exports.COMPLIANCE_CODE_FIELDS = COMPLIANCE_CODE_FIELDS;

exports.STRING_FIELDS = STRING_FIELDS;

exports.MAX_CERTIFICATIONS = MAX_CERTIFICATIONS;

exports.UUID_LENGTH = UUID_LENGTH;