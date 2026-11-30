"use strict";

/* =========================================================
   SJR CROWNIA
   PRODUCT DETAIL CONTROLLER

   REQUIRED (*)
   ---------------------------------------------------------
   No individual field is required.

   Product details are OPTIONAL, but at least ONE valid
   detail field must be supplied when saving.

   OPTIONAL TEXT FIELDS
   ---------------------------------------------------------
   ingredients
   benefits
   usage
   careInstructions
   safetyWarning
   whatsInTheBox
   materials
   importantInformation

   OPTIONAL ARRAY FIELDS
   ---------------------------------------------------------
   highlights[]
   features[]
========================================================= */

const { isUUID } = require("validator");

const { sequelize } = require("../../../models");

const ProductDetail = require(
  "../../../models/seller/product/ProductDetail"
);

const Product = require(
  "../../../models/seller/product/Product"
);

const {
  upsertOne,
} = require(
  "../../../services/seller/product/productChildService"
);

const {
  validateDetailPayload,
} = require(
  "../../../validators/seller/product/productDetailValidator"
);

/* =========================================================
   LIMITS
========================================================= */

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

  /* ✅ Allow empty arrays to mean "clear" */
  HIGHLIGHTS_MIN_ITEMS: 0,
  HIGHLIGHTS_MAX_ITEMS: 20,

  HIGHLIGHT_MIN: 2,
  HIGHLIGHT_MAX: 200,

  FEATURES_MIN_ITEMS: 0,
  FEATURES_MAX_ITEMS: 30,

  FEATURE_MIN: 2,
  FEATURE_MAX: 200,
});

/* =========================================================
   TEXT FIELD CONFIGURATION
========================================================= */

const TEXT_FIELDS = Object.freeze([
  ["ingredients", LIMITS.INGREDIENTS_MIN, LIMITS.INGREDIENTS_MAX],
  ["benefits", LIMITS.BENEFITS_MIN, LIMITS.BENEFITS_MAX],
  ["usage", LIMITS.USAGE_MIN, LIMITS.USAGE_MAX],
  ["careInstructions", LIMITS.CARE_MIN, LIMITS.CARE_MAX],
  ["safetyWarning", LIMITS.SAFETY_MIN, LIMITS.SAFETY_MAX],
  ["whatsInTheBox", LIMITS.BOX_MIN, LIMITS.BOX_MAX],
  ["materials", LIMITS.MATERIALS_MIN, LIMITS.MATERIALS_MAX],
  ["importantInformation", LIMITS.IMPORTANT_INFO_MIN, LIMITS.IMPORTANT_INFO_MAX],
]);

/* =========================================================
   ARRAY FIELD CONFIGURATION
========================================================= */

const ARRAY_FIELDS = Object.freeze([
  {
    field: "highlights",
    minItems: LIMITS.HIGHLIGHTS_MIN_ITEMS,
    maxItems: LIMITS.HIGHLIGHTS_MAX_ITEMS,
    itemMin: LIMITS.HIGHLIGHT_MIN,
    itemMax: LIMITS.HIGHLIGHT_MAX,
  },
  {
    field: "features",
    minItems: LIMITS.FEATURES_MIN_ITEMS,
    maxItems: LIMITS.FEATURES_MAX_ITEMS,
    itemMin: LIMITS.FEATURE_MIN,
    itemMax: LIMITS.FEATURE_MAX,
  },
]);

/* =========================================================
   ALLOWED FIELDS
========================================================= */

const ALLOWED_FIELDS = new Set([
  ...TEXT_FIELDS.map(([field]) => field),
  ...ARRAY_FIELDS.map(({ field }) => field),
]);

/* =========================================================
   FORBIDDEN CLIENT-CONTROLLED FIELDS
========================================================= */

const FORBIDDEN_FIELDS = new Set([
  "id",
  "detailId",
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
   HELPERS
========================================================= */

const hasOwn = (object, key) =>
  Object.prototype.hasOwnProperty.call(object, key);

/* =========================================================
   SELLER ID
========================================================= */

const getSellerId = (req) =>
  req.seller?.id ??
  req.seller?.sellerId ??
  req.user?.id ??
  req.user?.sellerId ??
  req.auth?.id ??
  req.auth?.sellerId ??
  null;

/* =========================================================
   PLAIN OBJECT CHECK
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

  return (
    prototype === Object.prototype ||
    prototype === null
  );
};

/* =========================================================
   VALIDATION ERROR
========================================================= */

const createValidationError = (
  message,
  code = "PRODUCT_DETAIL_VALIDATION_ERROR",
  field = null,
  details = undefined
) => {
  const error = new Error(message);

  error.name = "ProductDetailValidationError";
  error.code = code;
  error.statusCode = 422;
  error.status = 422;

  if (field) {
    error.field = field;
  }

  if (details !== undefined) {
    error.details = details;
  }

  return error;
};

/* =========================================================
   REQUIRE SELLER
========================================================= */

const requireSeller = (req) => {
  const sellerId = getSellerId(req);

  if (
    sellerId === null ||
    sellerId === undefined ||
    sellerId === ""
  ) {
    throw createValidationError(
      "Seller authentication required.",
      "SELLER_AUTH_REQUIRED"
    );
  }

  return sellerId;
};

/* =========================================================
   PRODUCT ID VALIDATION
========================================================= */

const validateProductId = (req) => {
  const productId = req.params?.productId;

  if (!productId) {
    throw createValidationError(
      "Product ID is required.",
      "PRODUCT_ID_REQUIRED",
      "productId"
    );
  }

  if (typeof productId !== "string") {
    throw createValidationError(
      "Product ID must be a string.",
      "INVALID_PRODUCT_ID",
      "productId"
    );
  }

  const normalizedProductId = productId.trim();

  if (!isUUID(normalizedProductId, 4)) {
    throw createValidationError(
      "Product ID must be a valid UUID v4.",
      "INVALID_PRODUCT_ID",
      "productId"
    );
  }

  return normalizedProductId;
};

/* =========================================================
   REQUEST BODY VALIDATION
========================================================= */

const validateRequestBody = (req) => {
  if (
    req.body === undefined ||
    req.body === null
  ) {
    throw createValidationError(
      "Request body is required.",
      "DETAIL_BODY_REQUIRED"
    );
  }

  if (!isPlainObject(req.body)) {
    throw createValidationError(
      "Request body must be a plain object.",
      "INVALID_REQUEST_BODY"
    );
  }

  if (Object.keys(req.body).length === 0) {
    throw createValidationError(
      "Request body cannot be empty.",
      "DETAIL_BODY_EMPTY"
    );
  }

  return req.body;
};

/* =========================================================
   EXTRACT DETAILS PAYLOAD

   Supports both:
     { "ingredients": "...", "benefits": "..." }
   OR:
     { "details": { "ingredients": "...", ... } }
========================================================= */

const extractDetailsPayload = (body) => {
  const payload =
    body.details !== undefined
      ? body.details
      : body;

  if (!isPlainObject(payload)) {
    throw createValidationError(
      "Product details must be a plain object.",
      "INVALID_PRODUCT_DETAILS",
      "details"
    );
  }

  if (Object.keys(payload).length === 0) {
    throw createValidationError(
      "Product details cannot be empty.",
      "PRODUCT_DETAILS_EMPTY",
      "details"
    );
  }

  return { ...payload };
};

/* =========================================================
   FORBIDDEN FIELDS
========================================================= */

const rejectForbiddenFields = (details) => {
  const forbidden = Object.keys(details)
    .filter((field) => FORBIDDEN_FIELDS.has(field));

  if (forbidden.length === 0) {
    return;
  }

  throw createValidationError(
    "Client-controlled product detail fields are not allowed.",
    "PRODUCT_DETAIL_FORBIDDEN_FIELDS",
    null,
    forbidden.map((field) => ({
      field,
      message: `${field} is controlled by the server.`,
    }))
  );
};

/* =========================================================
   UNKNOWN / UNSUPPORTED FIELDS
========================================================= */

const validateAllowedFields = (details) => {
  const unknown = Object.keys(details)
    .filter((field) => !ALLOWED_FIELDS.has(field));

  if (unknown.length === 0) {
    return;
  }

  throw createValidationError(
    "Product details contain unsupported fields.",
    "PRODUCT_DETAIL_UNKNOWN_FIELDS",
    null,
    unknown.map((field) => ({
      field,
      message: `${field} is not allowed in product details.`,
    }))
  );
};

/* =========================================================
   CONTROL CHARACTER VALIDATION
========================================================= */

const hasInvalidControlCharacters = (value) =>
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(value);

/* =========================================================
   TEXT VALIDATOR
========================================================= */

const normalizeText = (value, fieldName, min, max) => {
  if (value === undefined) return undefined;
  if (value === null) return null;

  if (typeof value !== "string") {
    throw createValidationError(
      `${fieldName} must be a string.`,
      "PRODUCT_DETAIL_FIELD_TYPE",
      fieldName
    );
  }

  if (hasInvalidControlCharacters(value)) {
    throw createValidationError(
      `${fieldName} contains invalid control characters.`,
      "PRODUCT_DETAIL_CONTROL_CHARACTER",
      fieldName
    );
  }

  const trimmed = value.trim();

  if (trimmed.length === 0) return null;

  if (trimmed.length < min) {
    throw createValidationError(
      `${fieldName} must contain at least ${min} characters.`,
      "PRODUCT_DETAIL_FIELD_TOO_SHORT",
      fieldName
    );
  }

  if (trimmed.length > max) {
    throw createValidationError(
      `${fieldName} must not exceed ${max} characters.`,
      "PRODUCT_DETAIL_FIELD_TOO_LONG",
      fieldName
    );
  }

  return trimmed;
};

/* =========================================================
   ARRAY FIELD VALIDATOR
========================================================= */

const normalizeArrayField = (value, config) => {
  const { field, minItems, maxItems, itemMin, itemMax } = config;

  if (value === undefined) return undefined;
  if (value === null) return null;

  if (!Array.isArray(value)) {
    throw createValidationError(
      `${field} must be an array.`,
      "PRODUCT_DETAIL_ARRAY_TYPE",
      field
    );
  }

  /* ✅ Empty array means "clear" */
  if (value.length === 0) {
    if (minItems > 0) {
      throw createValidationError(
        `${field} must contain at least ${minItems} item${minItems === 1 ? "" : "s"}.`,
        "PRODUCT_DETAIL_ARRAY_MIN",
        field
      );
    }
    return null;  // ✅ normalize to null so downstream treats it as "not set"
  }

  if (value.length > maxItems) {
    throw createValidationError(
      `${field} must not contain more than ${maxItems} items.`,
      "PRODUCT_DETAIL_ARRAY_MAX",
      field
    );
  }

  const normalized = value.map((item, index) => {
    const itemField = `${field}[${index}]`;

    if (typeof item !== "string") {
      throw createValidationError(
        `${itemField} must be a string.`,
        "PRODUCT_DETAIL_ITEM_TYPE",
        itemField
      );
    }

    if (hasInvalidControlCharacters(item)) {
      throw createValidationError(
        `${itemField} contains invalid control characters.`,
        "PRODUCT_DETAIL_ITEM_CONTROL_CHARACTER",
        itemField
      );
    }

    const trimmed = item.trim();

    if (trimmed.length === 0) {
      throw createValidationError(
        `${itemField} cannot be empty.`,
        "PRODUCT_DETAIL_ITEM_EMPTY",
        itemField
      );
    }

    if (trimmed.length < itemMin) {
      throw createValidationError(
        `${itemField} must contain at least ${itemMin} characters.`,
        "PRODUCT_DETAIL_ITEM_MIN",
        itemField
      );
    }

    if (trimmed.length > itemMax) {
      throw createValidationError(
        `${itemField} must not exceed ${itemMax} characters.`,
        "PRODUCT_DETAIL_ITEM_MAX",
        itemField
      );
    }

    return trimmed;
  });

  /* Prevent duplicate values (case-insensitive) */
  const seen = new Set();

  for (const item of normalized) {
    const key = item.toLowerCase();
    if (seen.has(key)) {
      throw createValidationError(
        `${field} cannot contain duplicate items.`,
        "PRODUCT_DETAIL_DUPLICATE_ITEMS",
        field
      );
    }
    seen.add(key);
  }

  return normalized;
};

/* =========================================================
   NORMALIZE DETAILS
========================================================= */

const normalizeDetails = (input) => {
  if (!isPlainObject(input)) {
    throw createValidationError(
      "Product details must be a valid object.",
      "INVALID_PRODUCT_DETAILS"
    );
  }

  const details = { ...input };

  /* Security validation */
  rejectForbiddenFields(details);
  validateAllowedFields(details);

  /* Text fields */
  for (const [field, min, max] of TEXT_FIELDS) {
    if (hasOwn(details, field)) {
      details[field] = normalizeText(details[field], field, min, max);
    }
  }

  /* Array fields */
  for (const config of ARRAY_FIELDS) {
    const { field } = config;

    if (hasOwn(details, field)) {
      details[field] = normalizeArrayField(details[field], config);
    }
  }

  /* At least one meaningful field */
  const meaningfulFields = Object.keys(details).filter((field) => {
    const value = details[field];

    if (value === undefined || value === null) return false;

    if (typeof value === "string" && value.trim().length === 0) {
      return false;
    }

    if (Array.isArray(value) && value.length === 0) {
      return false;
    }

    return true;
  });

  if (meaningfulFields.length === 0) {
    throw createValidationError(
      "At least one valid product detail field is required.",
      "PRODUCT_DETAILS_EMPTY",
      "details"
    );
  }

  return details;
};

/* =========================================================
   ✅ FIXED CENTRAL VALIDATOR
   ---------------------------------------------------------
   - Accepts productId (required by the validator)
   - Converts object-shape errors to array-shape
========================================================= */

const runCentralValidator = (details, productId) => {
  let result;

  try {
    result = validateDetailPayload(
      { ...details, productId },
      { requiredFields: [] }
    );
  } catch (error) {
    throw createValidationError(
      error.message || "Product detail validator failed.",
      "PRODUCT_DETAIL_VALIDATOR_ERROR",
      null,
      error.details
    );
  }

  /* Normalize errors shape */
  const rawErrors = result?.errors;
  let errors = [];

  if (Array.isArray(rawErrors)) {
    errors = rawErrors;
  } else if (rawErrors && typeof rawErrors === "object") {
    errors = Object.entries(rawErrors).map(([field, message]) => ({
      field,
      message,
    }));
  }

  return {
    valid: Boolean(result?.valid),
    errors,
  };
};

/* =========================================================
   PREPARE DETAILS
========================================================= */

const prepareDetails = (req, productId) => {
  const body = validateRequestBody(req);
  const payload = extractDetailsPayload(body);

  /* Controller-level automatic validation */
  const details = normalizeDetails(payload);

  /* Central validator */
  const validation = runCentralValidator(details, productId);

  if (!validation.valid) {
    throw createValidationError(
      "Product detail validation failed.",
      "PRODUCT_DETAIL_VALIDATION_ERROR",
      null,
      validation.errors
    );
  }

  return details;
};

/* =========================================================
   PRODUCT OWNERSHIP
========================================================= */

const verifyProductOwnership = async (productId, sellerId, transaction = null) => {
  const product = await Product.findOne({
    where: { id: productId, sellerId },
    attributes: ["id"],
    transaction,
  });

  if (!product) {
    throw createValidationError(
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

const handleError = (res, error, defaultMessage = "Unable to process product details.") => {
  console.error("[SJR CROWNIA] Product Detail Controller Error:", error);

  /* Controller validation */
  if (
    error?.name === "ProductDetailValidationError" ||
    error?.code?.startsWith("PRODUCT_DETAIL_") ||
    error?.code?.startsWith("DETAIL_")
  ) {
    const response = {
      success: false,
      message: error.message || "Product detail validation failed.",
      code: error.code || "PRODUCT_DETAIL_VALIDATION_ERROR",
    };

    if (error.field) {
      response.field = error.field;
    }

    if (error.details !== undefined) {
      response.details = error.details;
    }

    return res
      .status(
        Number.isInteger(error.statusCode) ? error.statusCode : 422
      )
      .json(response);
  }

  /* Sequelize validation */
  if (error?.name === "SequelizeValidationError") {
    return res.status(422).json({
      success: false,
      message: "Product detail validation failed.",
      code: "PRODUCT_DETAIL_VALIDATION_ERROR",
      errors:
        error.errors?.map((item) => ({
          field: item.path,
          message: item.message,
          value: item.value,
        })) || [],
    });
  }

  /* Unique constraint */
  if (error?.name === "SequelizeUniqueConstraintError") {
    return res.status(409).json({
      success: false,
      message: "Product details already exist for this product.",
      code: "PRODUCT_DETAIL_ALREADY_EXISTS",
      errors:
        error.errors?.map((item) => ({
          field: item.path,
          message: item.message,
        })) || [],
    });
  }

  /* Foreign key */
  if (error?.name === "SequelizeForeignKeyConstraintError") {
    return res.status(422).json({
      success: false,
      message: "The referenced product or seller does not exist.",
      code: "PRODUCT_DETAIL_FOREIGN_KEY_ERROR",
    });
  }

  /* Database error */
  if (error?.name === "SequelizeDatabaseError") {
    return res.status(500).json({
      success: false,
      message: "Database error while processing product details.",
      code: "PRODUCT_DETAIL_DATABASE_ERROR",
    });
  }

  /* Generic status */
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

  const response = {
    success: false,
    message: error?.message || defaultMessage,
    code: error?.code || "PRODUCT_DETAIL_ERROR",
  };

  if (error?.details !== undefined) {
    response.details = error.details;
  }

  return res.status(statusCode).json(response);
};

/* =========================================================
   ✅ SAVE / UPSERT DETAILS
   ---------------------------------------------------------
   - Wrapped in transaction
   - Object-args call to upsertOne
========================================================= */

const saveDetail = async (req, res) => {
  const transaction = await sequelize.transaction();

  try {
    /* 1. Seller authentication */
    const sellerId = requireSeller(req);

    /* 2. Product ID */
    const productId = validateProductId(req);

    /* 3. Validate + normalize */
    const details = prepareDetails(req, productId);

    /* 4. Verify ownership */
    await verifyProductOwnership(productId, sellerId, transaction);

    /* 5. Upsert child record — object-args signature */
    const savedDetails = await upsertOne({
      Model: ProductDetail,
      productId,
      sellerId,
      data: details,
      transaction,
    });

    await transaction.commit();

    return res.status(200).json({
      success: true,
      message: "Product details saved successfully.",
      code: "PRODUCT_DETAILS_SAVED",
      data: {
        productId,
        details: savedDetails ? savedDetails.toJSON() : null,
      },
    });
  } catch (error) {
    if (!transaction.finished) {
      await transaction.rollback();
    }

    return handleError(res, error, "Unable to save product details.");
  }
};

/* =========================================================
   GET DETAILS
========================================================= */

const getDetails = async (req, res) => {
  try {
    const sellerId = requireSeller(req);
    const productId = validateProductId(req);

    await verifyProductOwnership(productId, sellerId);

    const details = await ProductDetail.findOne({
      where: { productId },
    });

    return res.status(200).json({
      success: true,
      message: "Product details fetched successfully.",
      code: "PRODUCT_DETAILS_FETCHED",
      data: {
        productId,
        details: details ? details.toJSON() : null,
      },
    });
  } catch (error) {
    return handleError(res, error, "Unable to fetch product details.");
  }
};

/* =========================================================
   ✅ DELETE DETAILS
   ---------------------------------------------------------
   Removed redundant findOne — destroy returns count
========================================================= */

const deleteDetail = async (req, res) => {
  const transaction = await sequelize.transaction();

  try {
    const sellerId = requireSeller(req);
    const productId = validateProductId(req);

    await verifyProductOwnership(productId, sellerId, transaction);

    const deleted = await ProductDetail.destroy({
      where: { productId },
      transaction,
    });

    if (!deleted) {
      await transaction.rollback();

      return res.status(404).json({
        success: false,
        message: "Product details not found.",
        code: "PRODUCT_DETAILS_NOT_FOUND",
      });
    }

    await transaction.commit();

    return res.status(200).json({
      success: true,
      message: "Product details deleted successfully.",
      code: "PRODUCT_DETAILS_DELETED",
      data: {
        productId,
        deleted,
      },
    });
  } catch (error) {
    if (!transaction.finished) {
      await transaction.rollback();
    }

    return handleError(res, error, "Unable to delete product details.");
  }
};

/* =========================================================
   EXPORTS
========================================================= */

module.exports = {
  saveDetail,
  getDetails,
  deleteDetail,

  saveDetails: saveDetail,
  deleteDetails: deleteDetail,

  getSellerId,
  requireSeller,
  validateProductId,

  normalizeText,
  normalizeArrayField,
  normalizeDetails,
  prepareDetails,

  handleError,

  LIMITS,
};