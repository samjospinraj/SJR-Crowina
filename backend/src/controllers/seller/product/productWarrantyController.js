"use strict";

/* =========================================================
   SJR CROWNIA
   PRODUCT WARRANTY CONTROLLER

   FILE:
   controllers/seller/product/productWarrantyController.js

   PURPOSE
   ---------------------------------------------------------
   • Create / update product warranty
   • One warranty record per product
   • Seller comes only from authenticated request
   • Validate productId
   • Required (*) validation
   • Automatic min/max validation
   • Strict type validation
   • Normalize warranty fields
   • Validate warranty business rules
   • Prevent protected-field tampering
   • Verify seller owns the product
   • Handle Sequelize errors safely
   ========================================================= */

const { isUUID } = require("validator");

const Product = require("../../../models/seller/product/Product");
const ProductWarranty = require("../../../models/seller/product/ProductWarranty");

const {
  upsertOne,
} = require("../../../services/seller/product/productChildService");

const {
  validateWarrantyPayload: validateCentralWarrantyPayload,
} = require("../../../validators/seller/product/productWarrantyValidator");

/* =========================================================
   CONSTANTS
   ---------------------------------------------------------
   These MUST mirror the central validator limits.
   Central validator is authoritative.
   ========================================================= */

const DURATION_MIN_LENGTH = 2;
const DURATION_MAX_LENGTH = 80;

const TYPE_MIN_LENGTH = 2;
const TYPE_MAX_LENGTH = 80;

const PROVIDER_MIN_LENGTH = 2;
const PROVIDER_MAX_LENGTH = 180;

const DESCRIPTION_MIN_LENGTH = 5;
const DESCRIPTION_MAX_LENGTH = 5000;

const CONDITIONS_MIN_LENGTH = 2;
const CONDITIONS_MAX_LENGTH = 5000;

const EXCLUSIONS_MIN_LENGTH = 2;
const EXCLUSIONS_MAX_LENGTH = 5000;

const SERVICE_CENTER_MIN_LENGTH = 2;
const SERVICE_CENTER_MAX_LENGTH = 500;

/* =========================================================
   ALLOWED CLIENT FIELDS
   ========================================================= */

const ALLOWED_FIELDS = new Set([
  "available",
  "duration",
  "type",
  "provider",
  "description",
  "conditions",
  "exclusions",
  "serviceCenter",
]);

/* =========================================================
   PROTECTED FIELDS
   ---------------------------------------------------------
   These fields must NEVER be supplied by the client.
   ========================================================= */

const PROTECTED_FIELDS = new Set([
  "id",
  "warrantyId",
  "productId",
  "sellerId",
  "seller",
  "sellerInfo",
  "createdBy",
  "updatedBy",
  "createdAt",
  "updatedAt",
  "deletedAt",
]);

/* =========================================================
   UUID V4 PATTERN (matches central validator)
   ========================================================= */

const UUID_V4_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/* =========================================================
   SELLER ID
   ---------------------------------------------------------
   Seller ID must come from authenticated server-side data.
   Never trust sellerId from req.body.

   SECURITY NOTE
   -------------
   Only trust `req.seller` — do NOT fall back to req.user or
   req.auth, which may represent a different principal.
   ========================================================= */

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
   PLAIN OBJECT CHECK
   ---------------------------------------------------------
   Strict — rejects class instances, Date, Map, etc.
   ========================================================= */

const isPlainObject = (value) => {
  if (value === null || typeof value !== "object") return false;
  if (Array.isArray(value)) return false;

  const proto = Object.getPrototypeOf(value);

  return proto === Object.prototype || proto === null;
};

/* =========================================================
   HAS OWN PROPERTY
   ========================================================= */

const hasOwn = (object, key) =>
  Object.prototype.hasOwnProperty.call(object, key);

/* =========================================================
   NORMALIZE STRING
   ---------------------------------------------------------
   • Trim leading/trailing spaces
   • Collapse repeated whitespace for SHORT fields only
   • Empty string becomes null

   Long-text fields (description, conditions, exclusions)
   preserve internal whitespace/newlines for formatting.
   ========================================================= */

const PRESERVE_WHITESPACE_FIELDS = new Set([
  "description",
  "conditions",
  "exclusions",
]);

const normalizeString = (value, fieldName = null) => {
  if (value === undefined || value === null) {
    return value;
  }

  if (typeof value !== "string") {
    return value;
  }

  const trimmed = value.trim();

  if (trimmed === "") return null;

  if (
    fieldName !== null &&
    PRESERVE_WHITESPACE_FIELDS.has(fieldName)
  ) {
    return trimmed;
  }

  return trimmed.replace(/[ \t]+/g, " ");
};

/* =========================================================
   STRICT BOOLEAN VALIDATOR
   ========================================================= */

const validateBoolean = (value, fieldName) => {
  if (typeof value !== "boolean") {
    const error = new Error(
      `${fieldName} must be a boolean value (true or false).`
    );

    error.statusCode = 422;
    error.code = `INVALID_WARRANTY_${fieldName
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, "_")}`;

    throw error;
  }

  return true;
};

/* =========================================================
   STRING VALIDATOR
   ========================================================= */

const buildFieldCode = (fieldName, suffix) =>
  `WARRANTY_${fieldName
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")}_${suffix}`;

const validateString = (
  value,
  fieldName,
  {
    required = false,
    min = null,
    max = null,
  } = {}
) => {
  if (value === undefined || value === null) {
    if (required) {
      const error = new Error(`${fieldName} is required.`);
      error.statusCode = 422;
      error.code = buildFieldCode(fieldName, "REQUIRED");
      throw error;
    }
    return true;
  }

  if (typeof value !== "string") {
    const error = new Error(`${fieldName} must be a string.`);
    error.statusCode = 422;
    error.code = buildFieldCode(fieldName, "TYPE");
    throw error;
  }

  const length = value.length;

  if (min !== null && length < min) {
    const error = new Error(
      `${fieldName} must contain at least ${min} characters.`
    );
    error.statusCode = 422;
    error.code = buildFieldCode(fieldName, "TOO_SHORT");
    throw error;
  }

  if (max !== null && length > max) {
    const error = new Error(
      `${fieldName} cannot exceed ${max} characters.`
    );
    error.statusCode = 422;
    error.code = buildFieldCode(fieldName, "TOO_LONG");
    throw error;
  }

  return true;
};

/* =========================================================
   PRODUCT ID VALIDATION
   ========================================================= */

const validateProductId = (productId) => {
  if (
    typeof productId !== "string" ||
    productId.trim() === ""
  ) {
    const error = new Error("Product ID is required.");
    error.statusCode = 400;
    error.code = "PRODUCT_ID_REQUIRED";
    throw error;
  }

  const normalizedProductId = productId.trim().toLowerCase();

  /*
   * Use the same regex as the central validator for
   * consistency. `validator.isUUID` is acceptable but
   * this keeps a single source of truth.
   */
  if (!UUID_V4_PATTERN.test(normalizedProductId)) {
    const error = new Error(
      "Invalid product ID. Product ID must be a UUID v4."
    );
    error.statusCode = 400;
    error.code = "INVALID_PRODUCT_ID";
    throw error;
  }

  /* Also verify with validator for defense-in-depth */
  if (!isUUID(normalizedProductId, 4)) {
    const error = new Error(
      "Invalid product ID. Product ID must be a UUID v4."
    );
    error.statusCode = 400;
    error.code = "INVALID_PRODUCT_ID";
    throw error;
  }

  return normalizedProductId;
};

/* =========================================================
   BODY FIELD SECURITY VALIDATION
   ========================================================= */

const validateAllowedFields = (payload) => {
  if (!isPlainObject(payload)) {
    const error = new Error(
      "Warranty payload must be an object."
    );
    error.statusCode = 422;
    error.code = "INVALID_WARRANTY_PAYLOAD";
    throw error;
  }

  const keys = Object.keys(payload);

  for (const key of keys) {
    if (PROTECTED_FIELDS.has(key)) {
      const error = new Error(
        `Protected field "${key}" cannot be supplied by the client.`
      );
      error.statusCode = 400;
      error.code = "PROTECTED_FIELD";
      throw error;
    }

    if (!ALLOWED_FIELDS.has(key)) {
      const error = new Error(
        `Unsupported warranty field "${key}".`
      );
      error.statusCode = 400;
      error.code = "UNSUPPORTED_WARRANTY_FIELD";
      throw error;
    }
  }

  return true;
};

/* =========================================================
   WARRANTY PAYLOAD NORMALIZATION
   ========================================================= */

const normalizeWarranty = (input) => {
  if (!isPlainObject(input)) {
    const error = new Error(
      "Warranty data must be a valid object."
    );
    error.statusCode = 422;
    error.code = "INVALID_WARRANTY_DATA";
    throw error;
  }

  const warranty = {};

  if (hasOwn(input, "available")) {
    warranty.available = input.available;
  }

  const stringFields = [
    "duration",
    "type",
    "provider",
    "description",
    "conditions",
    "exclusions",
    "serviceCenter",
  ];

  for (const field of stringFields) {
    if (hasOwn(input, field)) {
      warranty[field] = normalizeString(input[field], field);
    }
  }

  return warranty;
};

/* =========================================================
   WARRANTY VALIDATION (controller-level)
   ---------------------------------------------------------
   Defense-in-depth. Central validator remains authoritative.
   ========================================================= */

const validateWarrantyPayload = (warranty) => {
  if (!isPlainObject(warranty)) {
    const error = new Error(
      "Warranty data must be a valid object."
    );
    error.statusCode = 422;
    error.code = "INVALID_WARRANTY_DATA";
    throw error;
  }

  if (Object.keys(warranty).length === 0) {
    const error = new Error("Warranty data cannot be empty.");
    error.statusCode = 422;
    error.code = "EMPTY_WARRANTY_DATA";
    throw error;
  }

  if (hasOwn(warranty, "available")) {
    validateBoolean(warranty.available, "available");
  }

  const available = hasOwn(warranty, "available")
    ? warranty.available
    : false;

  /* -------------------------------------------------------
     Conditional vs optional string validation
  ------------------------------------------------------- */

  const requiredWhenAvailable = [
    {
      field: "duration",
      label: "Warranty duration",
      min: DURATION_MIN_LENGTH,
      max: DURATION_MAX_LENGTH,
    },
    {
      field: "type",
      label: "Warranty type",
      min: TYPE_MIN_LENGTH,
      max: TYPE_MAX_LENGTH,
    },
    {
      field: "provider",
      label: "Warranty provider",
      min: PROVIDER_MIN_LENGTH,
      max: PROVIDER_MAX_LENGTH,
    },
    {
      field: "serviceCenter",
      label: "Service center",
      min: SERVICE_CENTER_MIN_LENGTH,
      max: SERVICE_CENTER_MAX_LENGTH,
    },
  ];

  for (const { field, label, min, max } of requiredWhenAvailable) {
    if (available) {
      validateString(warranty[field], label, {
        required: true,
        min,
        max,
      });
    } else if (hasOwn(warranty, field)) {
      validateString(warranty[field], label, {
        required: false,
        min,
        max,
      });
    }
  }

  /* -------------------------------------------------------
     Always-optional string fields
  ------------------------------------------------------- */

  const optionalFields = [
    {
      field: "description",
      label: "Warranty description",
      min: DESCRIPTION_MIN_LENGTH,
      max: DESCRIPTION_MAX_LENGTH,
    },
    {
      field: "conditions",
      label: "Warranty conditions",
      min: CONDITIONS_MIN_LENGTH,
      max: CONDITIONS_MAX_LENGTH,
    },
    {
      field: "exclusions",
      label: "Warranty exclusions",
      min: EXCLUSIONS_MIN_LENGTH,
      max: EXCLUSIONS_MAX_LENGTH,
    },
  ];

  for (const { field, label, min, max } of optionalFields) {
    if (hasOwn(warranty, field)) {
      validateString(warranty[field], label, {
        required: false,
        min,
        max,
      });
    }
  }

  return true;
};

/* =========================================================
   CENTRAL VALIDATOR
   ---------------------------------------------------------
   Returns the normalized payload produced by the central
   validator, or throws.
   ========================================================= */

const validateWithCentralValidator = (warranty) => {
  if (typeof validateCentralWarrantyPayload !== "function") {
    const error = new Error(
      "Product warranty central validator is not configured."
    );
    error.statusCode = 500;
    error.code = "WARRANTY_VALIDATOR_NOT_CONFIGURED";
    throw error;
  }

  const result = validateCentralWarrantyPayload(warranty, {
    requiredFields: [],
  });

  /* -------------------------------------------------------
     Boolean result
  ------------------------------------------------------- */

  if (result === false) {
    const error = new Error("Warranty validation failed.");
    error.statusCode = 422;
    error.code = "WARRANTY_VALIDATION_FAILED";
    throw error;
  }

  /* -------------------------------------------------------
     Object result
  ------------------------------------------------------- */

  if (result && typeof result === "object") {
    if (result.valid === false) {
      const error = new Error(
        result.message ||
          "Warranty validation failed."
      );

      error.statusCode = result.statusCode || 422;
      error.code =
        result.code || "WARRANTY_VALIDATION_FAILED";

      if (result.errors) {
        error.details = result.errors;
      }

      throw error;
    }

    if (result.valid === true) {
      /*
       * Prefer `normalized` if present, else fall back to
       * the input warranty.
       */
      if (
        hasOwn(result, "normalized") &&
        isPlainObject(result.normalized)
      ) {
        return result.normalized;
      }

      return warranty;
    }
  }

  return warranty;
};

/* =========================================================
   PRODUCT OWNERSHIP
   ========================================================= */

const ensureProductOwnership = async (productId, sellerId) => {
  const product = await Product.findOne({
    where: {
      id: productId,
      sellerId,
    },
    attributes: ["id"],
  });

  if (!product) {
    const error = new Error(
      "Product not found or you do not have permission to access it."
    );
    error.statusCode = 404;
    error.code = "PRODUCT_NOT_FOUND";
    throw error;
  }

  return product;
};

/* =========================================================
   ERROR HANDLER
   ========================================================= */

const handleError = (res, error) => {
  /*
   * Log a sanitized summary. Do NOT dump the full error
   * object — it may contain sensitive values.
   */
  console.error(
    "[SJR CROWNIA] Product Warranty Controller Error:",
    {
      name: error?.name,
      code: error?.code,
      statusCode: error?.statusCode,
      message: error?.message,
    }
  );

  /* -------------------------------------------------------
     Application error
  ------------------------------------------------------- */

  if (error?.statusCode) {
    const safeMessage =
      error.statusCode >= 500
        ? "Unable to process product warranty."
        : error.message ||
          "Unable to process product warranty.";

    const payload = {
      success: false,
      message: safeMessage,
      code: error.code || "PRODUCT_WARRANTY_ERROR",
    };

    if (error.details !== undefined) {
      payload.errors = error.details;
    }

    return res.status(error.statusCode).json(payload);
  }

  /* -------------------------------------------------------
     Sequelize validation error
  ------------------------------------------------------- */

  if (error?.name === "SequelizeValidationError") {
    return res.status(422).json({
      success: false,
      message: "Product warranty validation failed.",
      code: "PRODUCT_WARRANTY_VALIDATION_ERROR",
      errors: Array.isArray(error.errors)
        ? error.errors.map((item) => ({
            field: item.path,
            message: item.message,
            value: item.value,
            validatorKey: item.validatorKey,
          }))
        : [],
    });
  }

  /* -------------------------------------------------------
     Sequelize unique constraint
  ------------------------------------------------------- */

  if (error?.name === "SequelizeUniqueConstraintError") {
    return res.status(409).json({
      success: false,
      message:
        "A warranty record already exists for this product.",
      code: "PRODUCT_WARRANTY_ALREADY_EXISTS",
      errors: Array.isArray(error.errors)
        ? error.errors.map((item) => ({
            field: item.path,
            message: item.message,
          }))
        : [],
    });
  }

  /* -------------------------------------------------------
     Sequelize foreign key
  ------------------------------------------------------- */

  if (error?.name === "SequelizeForeignKeyConstraintError") {
    return res.status(409).json({
      success: false,
      message: "Product or seller reference is invalid.",
      code: "PRODUCT_WARRANTY_FOREIGN_KEY_ERROR",
    });
  }

  /* -------------------------------------------------------
     Sequelize database error
  ------------------------------------------------------- */

  if (error?.name === "SequelizeDatabaseError") {
    return res.status(500).json({
      success: false,
      message:
        "Database error occurred while processing warranty.",
      code: "PRODUCT_WARRANTY_DATABASE_ERROR",
    });
  }

  /* -------------------------------------------------------
     Generic error
  ------------------------------------------------------- */

  return res.status(500).json({
    success: false,
    message: "Unable to process product warranty.",
    code: "PRODUCT_WARRANTY_ERROR",
  });
};

/* =========================================================
   SAVE / UPSERT WARRANTY
   =========================================================
   POST/PUT/PATCH
   /api/seller/products/:productId/warranty
   ========================================================= */

exports.saveWarranty = async (req, res) => {
  try {
    /* -----------------------------------------------------
       AUTHENTICATION
    ----------------------------------------------------- */

    const sellerId = getSellerId(req);

    if (sellerId === null) {
      return res.status(401).json({
        success: false,
        message: "Seller authentication required.",
        code: "SELLER_AUTH_REQUIRED",
      });
    }

    /* -----------------------------------------------------
       PRODUCT ID
    ----------------------------------------------------- */

    const productId = validateProductId(req.params?.productId);

    /* -----------------------------------------------------
       BODY
    ----------------------------------------------------- */

    if (!isPlainObject(req.body)) {
      return res.status(422).json({
        success: false,
        message: "Request body must be a valid object.",
        code: "INVALID_REQUEST_BODY",
      });
    }

    /* -----------------------------------------------------
       SUPPORT:
         { warranty: {...} }
         OR
         { available: true, ... }
    ----------------------------------------------------- */

    let warrantyPayload;

    if (hasOwn(req.body, "warranty")) {
      const bodyKeys = Object.keys(req.body);

      if (
        bodyKeys.length !== 1 ||
        !isPlainObject(req.body.warranty)
      ) {
        return res.status(422).json({
          success: false,
          message:
            "When using the warranty wrapper, it must be the only request field and must contain an object.",
          code: "INVALID_WARRANTY_WRAPPER",
        });
      }

      warrantyPayload = req.body.warranty;
    } else {
      warrantyPayload = req.body;
    }

    /* -----------------------------------------------------
       SECURITY
    ----------------------------------------------------- */

    validateAllowedFields(warrantyPayload);

    /* -----------------------------------------------------
       NORMALIZE
    ----------------------------------------------------- */

    const warranty = normalizeWarranty(warrantyPayload);

    /* -----------------------------------------------------
       CONTROLLER VALIDATION
    ----------------------------------------------------- */

    validateWarrantyPayload(warranty);

    /* -----------------------------------------------------
       CENTRAL VALIDATOR (returns normalized data)
    ----------------------------------------------------- */

    const finalWarranty = validateWithCentralValidator(warranty);

    /* -----------------------------------------------------
       PRODUCT OWNERSHIP
    ----------------------------------------------------- */

    await ensureProductOwnership(productId, sellerId);

    /* -----------------------------------------------------
       SAVE (correct call signature)
    ----------------------------------------------------- */

    const savedWarranty = await upsertOne({
      Model: ProductWarranty,
      productId,
      sellerId,
      data: finalWarranty,
    });

    /* -----------------------------------------------------
       RESPONSE
    ----------------------------------------------------- */

    return res.status(200).json({
      success: true,
      message: "Product warranty saved successfully.",
      code: "PRODUCT_WARRANTY_SAVED",
      data: {
        productId,
        warranty: savedWarranty,
      },
    });
  } catch (error) {
    return handleError(res, error);
  }
};

/* =========================================================
   BACKWARD COMPATIBILITY
   ========================================================= */

exports.upsertWarranty = exports.saveWarranty;
exports.patchWarranty = exports.saveWarranty;
exports.updateWarranty = exports.saveWarranty;

/* =========================================================
   GET WARRANTY
   ========================================================= */

exports.getWarranty = async (req, res) => {
  try {
    const sellerId = getSellerId(req);

    if (sellerId === null) {
      return res.status(401).json({
        success: false,
        message: "Seller authentication required.",
        code: "SELLER_AUTH_REQUIRED",
      });
    }

    const productId = validateProductId(req.params?.productId);

    await ensureProductOwnership(productId, sellerId);

    /*
     * Query by productId ONLY — ownership is already
     * verified against Product. This avoids relying on a
     * `sellerId` column that may not exist on the warranty
     * model.
     */
    const warranty = await ProductWarranty.findOne({
      where: { productId },
    });

    return res.status(200).json({
      success: true,
      message: "Product warranty fetched successfully.",
      code: "PRODUCT_WARRANTY_FETCHED",
      data: {
        productId,
        warranty: warranty || null,
      },
    });
  } catch (error) {
    return handleError(res, error);
  }
};

/* =========================================================
   DELETE WARRANTY
   ========================================================= */

exports.deleteWarranty = async (req, res) => {
  try {
    const sellerId = getSellerId(req);

    if (sellerId === null) {
      return res.status(401).json({
        success: false,
        message: "Seller authentication required.",
        code: "SELLER_AUTH_REQUIRED",
      });
    }

    const productId = validateProductId(req.params?.productId);

    await ensureProductOwnership(productId, sellerId);

    /*
     * Query by productId only (see getWarranty note).
     */
    const deleted = await ProductWarranty.destroy({
      where: { productId },
    });

    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: "Product warranty not found.",
        code: "PRODUCT_WARRANTY_NOT_FOUND",
        data: { productId },
      });
    }

    return res.status(200).json({
      success: true,
      message: "Product warranty deleted successfully.",
      code: "PRODUCT_WARRANTY_DELETED",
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
exports.hasOwn = hasOwn;
exports.normalizeString = normalizeString;
exports.validateBoolean = validateBoolean;
exports.validateString = validateString;
exports.validateProductId = validateProductId;
exports.validateAllowedFields = validateAllowedFields;
exports.normalizeWarranty = normalizeWarranty;
exports.validateWarrantyPayload = validateWarrantyPayload;
exports.validateWithCentralValidator = validateWithCentralValidator;
exports.ensureProductOwnership = ensureProductOwnership;
exports.handleError = handleError;

exports.ALLOWED_FIELDS = ALLOWED_FIELDS;
exports.PROTECTED_FIELDS = PROTECTED_FIELDS;
exports.UUID_V4_PATTERN = UUID_V4_PATTERN;

/* =========================================================
   OPTIONAL CONSTANT EXPORTS
   ========================================================= */

exports.DURATION_MIN_LENGTH = DURATION_MIN_LENGTH;
exports.DURATION_MAX_LENGTH = DURATION_MAX_LENGTH;

exports.TYPE_MIN_LENGTH = TYPE_MIN_LENGTH;
exports.TYPE_MAX_LENGTH = TYPE_MAX_LENGTH;

exports.PROVIDER_MIN_LENGTH = PROVIDER_MIN_LENGTH;
exports.PROVIDER_MAX_LENGTH = PROVIDER_MAX_LENGTH;

exports.DESCRIPTION_MIN_LENGTH = DESCRIPTION_MIN_LENGTH;
exports.DESCRIPTION_MAX_LENGTH = DESCRIPTION_MAX_LENGTH;

exports.CONDITIONS_MIN_LENGTH = CONDITIONS_MIN_LENGTH;
exports.CONDITIONS_MAX_LENGTH = CONDITIONS_MAX_LENGTH;

exports.EXCLUSIONS_MIN_LENGTH = EXCLUSIONS_MIN_LENGTH;
exports.EXCLUSIONS_MAX_LENGTH = EXCLUSIONS_MAX_LENGTH;

exports.SERVICE_CENTER_MIN_LENGTH = SERVICE_CENTER_MIN_LENGTH;
exports.SERVICE_CENTER_MAX_LENGTH = SERVICE_CENTER_MAX_LENGTH;