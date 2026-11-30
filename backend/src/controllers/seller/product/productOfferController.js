"use strict";

/* =========================================================
   SJR CROWNIA
   PRODUCT OFFER CONTROLLER

   FILE:
   src/controllers/seller/product/productOfferController.js

   RESPONSIBILITY
   ---------------------------------------------------------
   • Create / update product offer
   • Get product offer
   • Delete product offer
   • Validate authenticated seller
   • Validate product UUID v4
   • Validate required (*) fields
   • Validate min / max limits
   • Validate strict data types
   • Validate integer fields
   • Validate date format and date range
   • Validate percentage limits
   • Prevent client ownership override
   • Reject unknown / protected fields
   • Run centralized offer validator
   • Use child-service upsert/delete
   • Verify seller ownership on GET
   • Handle Sequelize errors safely
========================================================= */

/* =========================================================
   DEPENDENCIES
========================================================= */

const { isUUID } = require("validator");

const ProductOffer = require(
  "../../../models/seller/product/ProductOffer"
);

const Product = require(
  "../../../models/seller/product/Product"
);

const {
  upsertOne,
  deleteChildrenByProduct,
} = require(
  "../../../services/seller/product/productChildService"
);

const {
  validateOfferPayload,
} = require(
  "../../../validators/seller/product/productOfferValidator"
);

/* =========================================================
   CONSTANTS
========================================================= */

const OFFER_TYPES = Object.freeze([
  "FLAT",
  "PERCENTAGE",
]);

const TITLE_MIN_LENGTH = 2;
const TITLE_MAX_LENGTH = 180;

const VALUE_MIN = 0.01;
const VALUE_MAX = 9999999999.99;

const DATE_LENGTH = 10;

const MIN_YEAR = 1900;
const MAX_YEAR = 9999;

const MINIMUM_QUANTITY_MIN = 1;
const MINIMUM_QUANTITY_MAX = 1000000;

const MAXIMUM_DISCOUNT_MIN = 0.01;
const MAXIMUM_DISCOUNT_MAX = 9999999999.99;

const USAGE_LIMIT_MIN = 1;
const USAGE_LIMIT_MAX = 1000000000;

/* =========================================================
   ALLOWED FIELDS
========================================================= */

const ALLOWED_FIELDS = new Set([
  "enabled",
  "title",
  "type",
  "value",
  "startDate",
  "endDate",
  "minimumQuantity",
  "maximumDiscount",
  "usageLimit",
]);

/* =========================================================
   PROTECTED FIELDS
========================================================= */

const PROTECTED_FIELDS = new Set([
  "id",
  "offerId",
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
   SELLER ID
========================================================= */

const getSellerId = (req) => {
  return (
    req.seller?.id ??
    req.seller?.sellerId ??
    req.user?.id ??
    req.user?.sellerId ??
    req.auth?.id ??
    req.auth?.sellerId ??
    null
  );
};

/* =========================================================
   PLAIN OBJECT CHECK
========================================================= */

const isPlainObject = (value) => {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype ||
      Object.getPrototypeOf(value) === null)
  );
};

/* =========================================================
   CREATE APPLICATION ERROR
========================================================= */

const createError = (
  message,
  statusCode = 422,
  code = "PRODUCT_OFFER_ERROR",
  details = undefined
) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.code = code;
  if (details !== undefined) {
    error.details = details;
  }
  return error;
};

/* =========================================================
   VALIDATE SELLER
========================================================= */

const requireSeller = (req) => {
  const sellerId = getSellerId(req);

  if (sellerId === null || sellerId === undefined || sellerId === "") {
    throw createError(
      "Seller authentication required.",
      401,
      "SELLER_AUTH_REQUIRED"
    );
  }

  return sellerId;
};

/* =========================================================
   VALIDATE PRODUCT UUID
========================================================= */

const validateProductId = (productId) => {
  if (
    productId === undefined ||
    productId === null ||
    productId === ""
  ) {
    throw createError(
      "Product ID is required.",
      400,
      "PRODUCT_ID_REQUIRED"
    );
  }

  const normalized = String(productId).trim();

  if (!isUUID(normalized, 4)) {
    throw createError(
      "Invalid product ID. Product ID must be a valid UUID v4.",
      400,
      "INVALID_PRODUCT_ID"
    );
  }

  return normalized;
};

/* =========================================================
   VALIDATE REQUEST BODY
========================================================= */

const validateRequestBody = (body) => {
  if (!isPlainObject(body)) {
    throw createError(
      "Request body must be a valid object.",
      422,
      "INVALID_REQUEST_BODY"
    );
  }

  if (Object.keys(body).length === 0) {
    throw createError(
      "Request body cannot be empty.",
      422,
      "EMPTY_REQUEST_BODY"
    );
  }

  return body;
};

/* =========================================================
   EXTRACT OFFER PAYLOAD
   ---------------------------------------------------------
   Supported forms:

     1. { offer: { enabled: true, ... } }
     2. { enabled: true, ... }
========================================================= */

const extractOfferPayload = (body) => {
  if (body.offer !== undefined) {
    const topLevelFields = Object.keys(body);

    const invalidTopLevelFields = topLevelFields.filter(
      (field) => field !== "offer"
    );

    if (invalidTopLevelFields.length > 0) {
      throw createError(
        `Unsupported top-level field(s): ${invalidTopLevelFields.join(", ")}.`,
        422,
        "OFFER_INVALID_TOP_LEVEL_FIELDS"
      );
    }

    if (!isPlainObject(body.offer)) {
      throw createError(
        "offer must be a valid object.",
        422,
        "OFFER_INVALID_BODY"
      );
    }

    if (Object.keys(body.offer).length === 0) {
      throw createError(
        "offer cannot be empty.",
        422,
        "OFFER_EMPTY_BODY"
      );
    }

    return body.offer;
  }

  return body;
};

/* =========================================================
   REJECT PROTECTED FIELDS
========================================================= */

const rejectProtectedFields = (payload) => {
  const protectedFields = Object.keys(payload).filter((field) =>
    PROTECTED_FIELDS.has(field)
  );

  if (protectedFields.length > 0) {
    throw createError(
      `Protected offer field(s) cannot be provided by the client: ${protectedFields.join(", ")}.`,
      422,
      "OFFER_PROTECTED_FIELDS"
    );
  }
};

/* =========================================================
   REJECT UNKNOWN FIELDS
========================================================= */

const rejectUnknownFields = (payload) => {
  const unknownFields = Object.keys(payload).filter(
    (field) => !ALLOWED_FIELDS.has(field)
  );

  if (unknownFields.length > 0) {
    throw createError(
      `Unsupported offer field(s): ${unknownFields.join(", ")}.`,
      422,
      "OFFER_INVALID_FIELDS"
    );
  }
};

/* =========================================================
   NORMALIZE STRING
========================================================= */

const normalizeString = (
  value,
  { field, min = 1, max, required = false } = {}
) => {
  if (value === undefined || value === null) {
    if (required) {
      throw createError(
        `${field} is required.`,
        422,
        "OFFER_FIELD_REQUIRED"
      );
    }
    return null;
  }

  if (typeof value !== "string") {
    throw createError(
      `${field} must be a string.`,
      422,
      "OFFER_INVALID_FIELD_TYPE"
    );
  }

  if (
    /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(value)
  ) {
    throw createError(
      `${field} contains invalid control characters.`,
      422,
      "OFFER_INVALID_FIELD_CONTENT"
    );
  }

  const normalized = value.trim();

  if (!normalized) {
    if (required) {
      throw createError(
        `${field} is required.`,
        422,
        "OFFER_FIELD_REQUIRED"
      );
    }
    return null;
  }

  if (normalized.length < min) {
    throw createError(
      `${field} must be at least ${min} characters.`,
      422,
      "OFFER_FIELD_TOO_SHORT"
    );
  }

  if (max !== undefined && normalized.length > max) {
    throw createError(
      `${field} must not exceed ${max} characters.`,
      422,
      "OFFER_FIELD_TOO_LONG"
    );
  }

  return normalized;
};

/* =========================================================
   NORMALIZE BOOLEAN
========================================================= */

const normalizeBoolean = (
  value,
  field,
  defaultValue = false
) => {
  if (value === undefined) {
    return defaultValue;
  }

  if (typeof value !== "boolean") {
    throw createError(
      `${field} must be a boolean value: true or false.`,
      422,
      "OFFER_INVALID_BOOLEAN"
    );
  }

  return value;
};

/* =========================================================
   NORMALIZE DECIMAL
   ---------------------------------------------------------
   ✅ Decimal-places check uses a scaled-integer comparison
      that is IEEE-754 safe even for values near 1e10.
========================================================= */

const normalizeDecimal = (
  value,
  field,
  { required = false, min = VALUE_MIN, max = VALUE_MAX } = {}
) => {
  if (value === undefined || value === null) {
    if (required) {
      throw createError(
        `${field} is required.`,
        422,
        "OFFER_FIELD_REQUIRED"
      );
    }
    return null;
  }

  if (typeof value !== "number") {
    throw createError(
      `${field} must be a number.`,
      422,
      "OFFER_INVALID_NUMBER"
    );
  }

  if (!Number.isFinite(value)) {
    throw createError(
      `${field} must be a finite number.`,
      422,
      "OFFER_INVALID_NUMBER"
    );
  }

  if (value < min) {
    throw createError(
      `${field} must be at least ${min}.`,
      422,
      "OFFER_VALUE_TOO_SMALL"
    );
  }

  if (value > max) {
    throw createError(
      `${field} must not exceed ${max}.`,
      422,
      "OFFER_VALUE_TOO_LARGE"
    );
  }

  /* ✅ Scaled-integer tolerance for decimal-places check */
  const scaled = value * 100;
  const rounded = Math.round(scaled);

  if (!Number.isSafeInteger(rounded)) {
    throw createError(
      `${field} has an invalid decimal precision.`,
      422,
      "OFFER_DECIMAL_PRECISION"
    );
  }

  if (Math.abs(scaled - rounded) > 1e-6) {
    throw createError(
      `${field} must have at most 2 decimal places.`,
      422,
      "OFFER_DECIMAL_PRECISION"
    );
  }

  return rounded / 100;
};

/* =========================================================
   NORMALIZE INTEGER
========================================================= */

const normalizeInteger = (
  value,
  field,
  { required = false, min, max } = {}
) => {
  if (
    value === undefined ||
    value === null ||
    value === ""
  ) {
    if (required) {
      throw createError(
        `${field} is required.`,
        422,
        "OFFER_FIELD_REQUIRED"
      );
    }
    return null;
  }

  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    !Number.isInteger(value)
  ) {
    throw createError(
      `${field} must be an integer.`,
      422,
      "OFFER_INVALID_INTEGER"
    );
  }

  if (min !== undefined && value < min) {
    throw createError(
      `${field} must be at least ${min}.`,
      422,
      "OFFER_INTEGER_TOO_SMALL"
    );
  }

  if (max !== undefined && value > max) {
    throw createError(
      `${field} must not exceed ${max}.`,
      422,
      "OFFER_INTEGER_TOO_LARGE"
    );
  }

  return value;
};

/* =========================================================
   NORMALIZE DATE
========================================================= */

const normalizeDate = (value, field, { required = false } = {}) => {
  if (value === undefined || value === null) {
    if (required) {
      throw createError(
        `${field} is required.`,
        422,
        "OFFER_FIELD_REQUIRED"
      );
    }
    return null;
  }

  if (typeof value !== "string") {
    throw createError(
      `${field} must be a string in YYYY-MM-DD format.`,
      422,
      "OFFER_INVALID_DATE"
    );
  }

  if (
    /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(value)
  ) {
    throw createError(
      `${field} contains invalid characters.`,
      422,
      "OFFER_INVALID_DATE"
    );
  }

  const normalized = value.trim();

  if (!normalized) {
    if (required) {
      throw createError(
        `${field} is required.`,
        422,
        "OFFER_FIELD_REQUIRED"
      );
    }
    return null;
  }

  if (normalized.length !== DATE_LENGTH) {
    throw createError(
      `${field} must use YYYY-MM-DD format.`,
      422,
      "OFFER_INVALID_DATE"
    );
  }

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(normalized);

  if (!match) {
    throw createError(
      `${field} must use YYYY-MM-DD format.`,
      422,
      "OFFER_INVALID_DATE"
    );
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (year < MIN_YEAR || year > MAX_YEAR) {
    throw createError(
      `${field} year must be between ${MIN_YEAR} and ${MAX_YEAR}.`,
      422,
      "OFFER_INVALID_DATE"
    );
  }

  if (month < 1 || month > 12) {
    throw createError(
      `${field} contains an invalid month.`,
      422,
      "OFFER_INVALID_DATE"
    );
  }

  const date = new Date(Date.UTC(year, month - 1, day));

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw createError(
      `${field} is not a valid calendar date.`,
      422,
      "OFFER_INVALID_DATE"
    );
  }

  return normalized;
};

/* =========================================================
   NORMALIZE OFFER PAYLOAD
========================================================= */

const normalizeOfferPayload = (payload) => {
  if (!isPlainObject(payload)) {
    throw createError(
      "Offer data must be a valid object.",
      422,
      "OFFER_INVALID_BODY"
    );
  }

  if (Object.keys(payload).length === 0) {
    throw createError(
      "Offer data cannot be empty.",
      422,
      "OFFER_EMPTY_BODY"
    );
  }

  const offer = { ...payload };

  rejectProtectedFields(offer);
  rejectUnknownFields(offer);

  /* ENABLED */
  offer.enabled = normalizeBoolean(offer.enabled, "enabled", false);

  /* TITLE */
  offer.title = normalizeString(offer.title, {
    field: "title",
    min: TITLE_MIN_LENGTH,
    max: TITLE_MAX_LENGTH,
    required: offer.enabled,
  });

  /* TYPE */
  if (offer.type === undefined || offer.type === null) {
    if (offer.enabled) {
      throw createError(
        "type is required when offer is enabled.",
        422,
        "OFFER_TYPE_REQUIRED"
      );
    }
    offer.type = null;
  } else {
    if (typeof offer.type !== "string") {
      throw createError(
        "type must be a string.",
        422,
        "OFFER_INVALID_TYPE"
      );
    }

    if (
      /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(offer.type)
    ) {
      throw createError(
        "type contains invalid characters.",
        422,
        "OFFER_INVALID_TYPE"
      );
    }

    const normalizedType = offer.type.trim().toUpperCase();

    if (!normalizedType) {
      if (offer.enabled) {
        throw createError(
          "type is required when offer is enabled.",
          422,
          "OFFER_TYPE_REQUIRED"
        );
      }
      offer.type = null;
    } else if (!OFFER_TYPES.includes(normalizedType)) {
      throw createError(
        `type must be one of: ${OFFER_TYPES.join(", ")}.`,
        422,
        "OFFER_INVALID_TYPE"
      );
    } else {
      offer.type = normalizedType;
    }
  }

  /* VALUE */
  offer.value = normalizeDecimal(offer.value, "value", {
    required: offer.enabled,
    min: VALUE_MIN,
    max: VALUE_MAX,
  });

  /* START DATE */
  offer.startDate = normalizeDate(offer.startDate, "startDate", {
    required: offer.enabled,
  });

  /* END DATE */
  offer.endDate = normalizeDate(offer.endDate, "endDate", {
    required: offer.enabled,
  });

  /* MINIMUM QUANTITY */
  offer.minimumQuantity = normalizeInteger(
    offer.minimumQuantity,
    "minimumQuantity",
    {
      min: MINIMUM_QUANTITY_MIN,
      max: MINIMUM_QUANTITY_MAX,
    }
  );

  /* MAXIMUM DISCOUNT */
  offer.maximumDiscount = normalizeDecimal(
    offer.maximumDiscount,
    "maximumDiscount",
    {
      min: MAXIMUM_DISCOUNT_MIN,
      max: MAXIMUM_DISCOUNT_MAX,
    }
  );

  /* USAGE LIMIT */
  offer.usageLimit = normalizeInteger(offer.usageLimit, "usageLimit", {
    min: USAGE_LIMIT_MIN,
    max: USAGE_LIMIT_MAX,
  });

  /* CROSS-FIELD: enabled */
  if (offer.enabled) {
    if (!offer.type) {
      throw createError(
        "type is required when offer is enabled.",
        422,
        "OFFER_TYPE_REQUIRED"
      );
    }

    if (offer.value === null) {
      throw createError(
        "value is required when offer is enabled.",
        422,
        "OFFER_VALUE_REQUIRED"
      );
    }

    if (offer.startDate === null) {
      throw createError(
        "startDate is required when offer is enabled.",
        422,
        "OFFER_START_DATE_REQUIRED"
      );
    }

    if (offer.endDate === null) {
      throw createError(
        "endDate is required when offer is enabled.",
        422,
        "OFFER_END_DATE_REQUIRED"
      );
    }

    if (
      offer.type === "PERCENTAGE" &&
      (offer.value < 0.01 || offer.value > 100)
    ) {
      throw createError(
        "Percentage offer value must be between 0.01 and 100.",
        422,
        "OFFER_PERCENTAGE_INVALID"
      );
    }
  }

  /* CROSS-FIELD: date range */
  if (
    offer.startDate !== null &&
    offer.endDate !== null &&
    offer.endDate <= offer.startDate
  ) {
    throw createError(
      "endDate must be later than startDate.",
      422,
      "OFFER_INVALID_DATE_RANGE"
    );
  }

  return offer;
};

/* =========================================================
   RUN CENTRAL OFFER VALIDATOR
   ---------------------------------------------------------
   ✅ The validator's `options` argument does NOT accept
      `required` / `allowEmpty`. We pass an empty options
      object and rely on the validator's own rules.
========================================================= */

const runOfferValidator = (offer) => {
  const result = validateOfferPayload(offer, {});

  /* Explicit success (true) */
  if (result === true) {
    return;
  }

  /* Explicit success (object) */
  if (isPlainObject(result) && result.valid === true) {
    return;
  }

  /* Explicit failure shapes */
  if (result === false || result === null || result === undefined) {
    throw createError(
      "Offer validation failed.",
      422,
      "OFFER_VALIDATION_ERROR"
    );
  }

  /* Errors object */
  if (
    isPlainObject(result) &&
    result.errors &&
    typeof result.errors === "object" &&
    Object.keys(result.errors).length > 0
  ) {
    throw createError(
      "Offer validation failed.",
      422,
      "OFFER_VALIDATION_ERROR",
      result.errors
    );
  }

  /* Errors array */
  if (
    isPlainObject(result) &&
    Array.isArray(result.errors) &&
    result.errors.length > 0
  ) {
    throw createError(
      "Offer validation failed.",
      422,
      "OFFER_VALIDATION_ERROR",
      result.errors
    );
  }

  /* Unknown validator response */
  throw createError(
    "Offer validation failed.",
    422,
    "OFFER_VALIDATION_ERROR"
  );
};

/* =========================================================
   VERIFY PRODUCT OWNERSHIP
========================================================= */

const verifyProductOwnership = async (productId, sellerId) => {
  const product = await Product.findOne({
    where: {
      id: productId,
      sellerId,
    },
    attributes: ["id", "sellerId"],
  });

  if (!product) {
    throw createError(
      "Product not found or does not belong to the authenticated seller.",
      404,
      "PRODUCT_NOT_FOUND"
    );
  }

  return product;
};

/* =========================================================
   ERROR HANDLER
========================================================= */

const handleError = (res, error) => {
  console.error(
    "[SJR CROWNIA] Product Offer Controller Error:",
    error
  );

  /* Custom application error */
  if (
    Number.isInteger(error?.statusCode) &&
    error.statusCode >= 400 &&
    error.statusCode <= 599
  ) {
    return res.status(error.statusCode).json({
      success: false,
      message:
        error.message || "Unable to process product offer.",
      code: error.code || "PRODUCT_OFFER_ERROR",
      ...(error.details !== undefined ? { details: error.details } : {}),
    });
  }

  /* Sequelize validation */
  if (error?.name === "SequelizeValidationError") {
    return res.status(422).json({
      success: false,
      message: "Product offer validation failed.",
      code: "PRODUCT_OFFER_VALIDATION_ERROR",
      details: Array.isArray(error.errors)
        ? error.errors.map((item) => ({
            field: item.path,
            message: item.message,
            value: item.value,
          }))
        : [],
    });
  }

  /* Sequelize unique */
  if (error?.name === "SequelizeUniqueConstraintError") {
    return res.status(409).json({
      success: false,
      message: "A product offer already exists for this product.",
      code: "PRODUCT_OFFER_ALREADY_EXISTS",
      details: Array.isArray(error.errors)
        ? error.errors.map((item) => ({
            field: item.path,
            message: item.message,
          }))
        : [],
    });
  }

  /* Sequelize foreign key */
  if (error?.name === "SequelizeForeignKeyConstraintError") {
    return res.status(409).json({
      success: false,
      message: "The product or seller record does not exist.",
      code: "PRODUCT_OFFER_FOREIGN_KEY_ERROR",
    });
  }

  /* Sequelize database */
  if (error?.name === "SequelizeDatabaseError") {
    return res.status(500).json({
      success: false,
      message:
        "A database error occurred while processing the product offer.",
      code: "PRODUCT_OFFER_DATABASE_ERROR",
    });
  }

  /* Optimistic lock */
  if (error?.name === "SequelizeOptimisticLockError") {
    return res.status(409).json({
      success: false,
      message:
        "The product offer was modified by another request. Please try again.",
      code: "PRODUCT_OFFER_CONFLICT",
    });
  }

  /* Default */
  return res.status(500).json({
    success: false,
    message: "Unable to process product offer.",
    code: "PRODUCT_OFFER_ERROR",
  });
};

/* =========================================================
   UPSERT OFFER
   PUT /api/seller/products/:productId/offer
========================================================= */

const upsertOffer = async (req, res) => {
  try {
    const sellerId = requireSeller(req);
    const productId = validateProductId(req.params?.productId);
    const body = validateRequestBody(req.body);
    const sourceOffer = extractOfferPayload(body);
    const offer = normalizeOfferPayload(sourceOffer);

    runOfferValidator(offer);

    /* ✅ Correct object-argument call to upsertOne */
    const savedOffer = await upsertOne({
      Model: ProductOffer,
      productId,
      sellerId,
      data: offer,
    });

    return res.status(200).json({
      success: true,
      message: "Product offer saved successfully.",
      code: "PRODUCT_OFFER_SAVED",
      data: { offer: savedOffer },
    });
  } catch (error) {
    return handleError(res, error);
  }
};

/* =========================================================
   GET OFFER
   GET /api/seller/products/:productId/offer
========================================================= */

const getOffer = async (req, res) => {
  try {
    const sellerId = requireSeller(req);
    const productId = validateProductId(req.params?.productId);

    await verifyProductOwnership(productId, sellerId);

    const offer = await ProductOffer.findOne({
      where: { productId },
    });

    return res.status(200).json({
      success: true,
      message: "Product offer fetched successfully.",
      code: "PRODUCT_OFFER_FETCHED",
      data: { offer: offer || null },
    });
  } catch (error) {
    return handleError(res, error);
  }
};

/* =========================================================
   DELETE OFFER
   DELETE /api/seller/products/:productId/offer
   ---------------------------------------------------------
   ✅ Uses `deleteChildrenByProduct` — the correct API for
      deleting all one-to-one children for a product. The
      previous `deleteChild(ProductOffer, productId, sellerId)`
      call used the product UUID as a child UUID, which never
      matched any row.
========================================================= */

const deleteOffer = async (req, res) => {
  try {
    const sellerId = requireSeller(req);
    const productId = validateProductId(req.params?.productId);

    await verifyProductOwnership(productId, sellerId);

    const result = await deleteChildrenByProduct({
      Model: ProductOffer,
      productId,
      sellerId,
    });

    return res.status(200).json({
      success: true,
      message:
        result.deletedCount > 0
          ? "Product offer deleted successfully."
          : "No offer found for this product.",
      code: "PRODUCT_OFFER_DELETED",
      data: {
        productId,
        deletedCount: result.deletedCount,
      },
    });
  } catch (error) {
    return handleError(res, error);
  }
};

/* =========================================================
   EXPORTS
========================================================= */

exports.upsertOffer = upsertOffer;
exports.saveOffer = upsertOffer;
exports.getOffer = getOffer;
exports.deleteOffer = deleteOffer;

exports.getSellerId = getSellerId;
exports.normalizeOfferPayload = normalizeOfferPayload;
exports.validateProductId = validateProductId;
exports.runOfferValidator = runOfferValidator;
exports.handleError = handleError;
exports.normalizeInteger = normalizeInteger;