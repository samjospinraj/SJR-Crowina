"use strict";

/* =========================================================
   SJR CROWNIA
   PRODUCT SHIPPING CONTROLLER

   Spec section 10:
   ---------------------------------------------------------
   shippingAvailable, weight, length, width, height,
   packageType, shippingCharge*, freeShipping,
   deliveryInformation, shippingRegions, codAvailable,
   shippingRestrictions, earliestDelivery, maximumDelivery,
   shippingMethod, shippingFrom, autoIncreaseShipDate
   ========================================================= */

const { isUUID } = require("validator");

const Product = require("../../../models/seller/product/Product");
const ProductShipping = require("../../../models/seller/product/ProductShipping");

const { upsertOne } = require("../../../services/seller/product/productChildService");
const {
  validateShippingPayload,
} = require("../../../validators/seller/product/productShippingValidator");

/* =========================================================
   LIMITS
   ---------------------------------------------------------
   ✅ Removed DELIVERY_TIME_* — the model has no deliveryTime
      column; deliveryInformation is the canonical field.
========================================================= */

const LIMITS = Object.freeze({
  SHIPPING_CHARGE_MIN: 0,
  SHIPPING_CHARGE_MAX: 9999999999.99,

  DELIVERY_INFORMATION_MIN: 2,
  DELIVERY_INFORMATION_MAX: 5000,

  SHIPPING_METHOD_MIN: 2,
  SHIPPING_METHOD_MAX: 100,

  SHIPPING_FROM_MIN: 2,
  SHIPPING_FROM_MAX: 180,

  WEIGHT_MIN: 0.001,
  WEIGHT_MAX: 1000000,

  LENGTH_MIN: 0.1,
  LENGTH_MAX: 100000,

  WIDTH_MIN: 0.1,
  WIDTH_MAX: 100000,

  HEIGHT_MIN: 0.1,
  HEIGHT_MAX: 100000,

  PACKAGE_TYPE_MIN: 2,
  PACKAGE_TYPE_MAX: 60,

  SHIPPING_REGIONS_MAX: 100,
  SHIPPING_REGION_MIN: 2,
  SHIPPING_REGION_MAX: 100,

  SHIPPING_RESTRICTIONS_MIN: 2,
  SHIPPING_RESTRICTIONS_MAX: 5000,
});

const DATE_LENGTH = 10;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const MIN_YEAR = 1900;
const MAX_YEAR = 9999;

/* =========================================================
   ✅ ALLOWED FIELDS
   ---------------------------------------------------------
   • Removed `deliveryTime`   — no model column, no validator
   • Added   `autoIncreaseShipDate` — new boolean on the model
========================================================= */

const ALLOWED_FIELDS = new Set([
  "shippingAvailable",
  "shippingCharge",
  "freeShipping",
  "weight",
  "length",
  "width",
  "height",
  "packageType",
  "shippingMethod",
  "shippingFrom",
  "deliveryInformation",
  "shippingRegions",
  "codAvailable",
  "shippingRestrictions",
  "earliestDelivery",
  "maximumDelivery",

  /* ✅ New */
  "autoIncreaseShipDate",
]);

const PROTECTED_FIELDS = new Set([
  "id",
  "shippingId",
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

const getSellerId = (req) =>
  req.seller?.id ||
  req.seller?.sellerId ||
  req.user?.id ||
  req.user?.sellerId ||
  req.auth?.id ||
  req.auth?.sellerId ||
  null;

const isPlainObject = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const hasOwn = (obj, k) => Object.prototype.hasOwnProperty.call(obj, k);

const isEmptyObject = (v) => isPlainObject(v) && Object.keys(v).length === 0;

const createValidationError = (
  message,
  code = "PRODUCT_SHIPPING_VALIDATION_ERROR",
  details = undefined,
  statusCode = 422
) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.code = code;
  if (details !== undefined) {
    error.details = details;
  }
  return error;
};

const hasMeaningfulValue = (obj, field) => {
  if (!hasOwn(obj, field)) return false;

  const v = obj[field];

  if (v === undefined || v === null) return false;

  if (typeof v === "string" && v.trim() === "") return false;

  return true;
};

/* =========================================================
   AUTH / ID
========================================================= */

const requireSeller = (req) => {
  const sellerId = getSellerId(req);

  if (sellerId === null || sellerId === undefined || sellerId === "") {
    throw createValidationError(
      "Seller authentication required.",
      "SELLER_AUTH_REQUIRED",
      undefined,
      401
    );
  }

  return sellerId;
};

const validateProductId = (req) => {
  const productId = req.params?.productId;

  if (!productId) {
    throw createValidationError(
      "Product ID is required.",
      "PRODUCT_ID_REQUIRED",
      undefined,
      400
    );
  }

  if (typeof productId !== "string" || !isUUID(productId, 4)) {
    throw createValidationError(
      "Product ID must be a valid UUID v4.",
      "INVALID_PRODUCT_ID",
      undefined,
      400
    );
  }

  return productId;
};

const assertProductOwnership = async (productId, sellerId) => {
  const product = await Product.findOne({
    where: { id: productId, sellerId },
    attributes: ["id"],
  });

  if (!product) {
    throw createValidationError(
      "Product not found or not owned by authenticated seller.",
      "PRODUCT_NOT_FOUND_OR_NOT_OWNED",
      undefined,
      404
    );
  }

  return product;
};

/* =========================================================
   FIELD VALIDATORS
========================================================= */

const normalizeBoolean = (value, field, defaultValue) => {
  if (value === undefined) {
    return defaultValue;
  }

  if (typeof value !== "boolean") {
    throw createValidationError(
      `${field} must be a boolean value: true or false.`,
      "INVALID_SHIPPING_BOOLEAN",
      {
        field,
        expected: "boolean",
        actual: typeof value,
      }
    );
  }

  return value;
};

const normalizeDecimal = (value, field, { required = false, min, max } = {}) => {
  const isBlank =
    value === undefined ||
    value === null ||
    (typeof value === "string" && value.trim() === "");

  if (isBlank) {
    if (required) {
      throw createValidationError(
        `${field} is required.`,
        "SHIPPING_FIELD_REQUIRED",
        { field }
      );
    }
    return null;
  }

  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw createValidationError(
      `${field} must be a finite number.`,
      "INVALID_SHIPPING_NUMBER",
      { field }
    );
  }

  if (min !== undefined && value < min) {
    throw createValidationError(
      `${field} must be at least ${min}.`,
      "SHIPPING_VALUE_TOO_SMALL",
      { field }
    );
  }

  if (max !== undefined && value > max) {
    throw createValidationError(
      `${field} must not exceed ${max}.`,
      "SHIPPING_VALUE_TOO_LARGE",
      { field }
    );
  }

  return value;
};

const normalizeString = (value, { field, min = 1, max, required = false } = {}) => {
  if (value === undefined || value === null) {
    if (required) {
      throw createValidationError(
        `${field} is required.`,
        "SHIPPING_FIELD_REQUIRED",
        { field }
      );
    }
    return null;
  }

  if (typeof value !== "string") {
    throw createValidationError(
      `${field} must be a string.`,
      "INVALID_SHIPPING_FIELD_TYPE",
      { field, expected: "string", actual: typeof value }
    );
  }

  const normalized = value.trim();

  if (!normalized) {
    if (required) {
      throw createValidationError(
        `${field} is required.`,
        "SHIPPING_FIELD_REQUIRED",
        { field }
      );
    }
    return null;
  }

  if (normalized.length < min) {
    throw createValidationError(
      `${field} must be at least ${min} characters.`,
      "SHIPPING_FIELD_TOO_SHORT",
      { field, min, actual: normalized.length }
    );
  }

  if (max !== undefined && normalized.length > max) {
    throw createValidationError(
      `${field} must not exceed ${max} characters.`,
      "SHIPPING_FIELD_TOO_LONG",
      { field, max, actual: normalized.length }
    );
  }

  return normalized;
};

const normalizeShippingRegions = (value, field) => {
  if (value === undefined || value === null) return undefined;

  if (!Array.isArray(value)) {
    throw createValidationError(
      `${field} must be an array.`,
      "SHIPPING_REGIONS_TYPE",
      { field }
    );
  }

  if (value.length > LIMITS.SHIPPING_REGIONS_MAX) {
    throw createValidationError(
      `${field} must not contain more than ${LIMITS.SHIPPING_REGIONS_MAX} items.`,
      "SHIPPING_REGIONS_MAX",
      { field }
    );
  }

  return value.map((item, i) => {
    if (typeof item !== "string") {
      throw createValidationError(
        `${field}[${i}] must be a string.`,
        "SHIPPING_REGION_TYPE",
        { field: `${field}[${i}]` }
      );
    }

    const trimmed = item.trim();

    if (trimmed.length < LIMITS.SHIPPING_REGION_MIN) {
      throw createValidationError(
        `${field}[${i}] must contain at least ${LIMITS.SHIPPING_REGION_MIN} characters.`,
        "SHIPPING_REGION_MIN",
        { field: `${field}[${i}]` }
      );
    }

    if (trimmed.length > LIMITS.SHIPPING_REGION_MAX) {
      throw createValidationError(
        `${field}[${i}] must not exceed ${LIMITS.SHIPPING_REGION_MAX} characters.`,
        "SHIPPING_REGION_MAX",
        { field: `${field}[${i}]` }
      );
    }

    return trimmed;
  });
};

const normalizeDate = (value, field, { required = false } = {}) => {
  if (
    value === undefined ||
    value === null ||
    (typeof value === "string" && value.trim() === "")
  ) {
    if (required) {
      throw createValidationError(
        `${field} is required.`,
        "SHIPPING_DATE_REQUIRED",
        { field }
      );
    }
    return null;
  }

  if (typeof value !== "string") {
    throw createValidationError(
      `${field} must be a date string in YYYY-MM-DD format.`,
      "INVALID_SHIPPING_DATE",
      { field }
    );
  }

  const normalized = value.trim();

  if (normalized.length !== DATE_LENGTH || !DATE_REGEX.test(normalized)) {
    throw createValidationError(
      `${field} must use YYYY-MM-DD format.`,
      "INVALID_SHIPPING_DATE_FORMAT",
      { field }
    );
  }

  const [year, month, day] = normalized.split("-").map(Number);

  if (year < MIN_YEAR || year > MAX_YEAR) {
    throw createValidationError(
      `${field} year must be between ${MIN_YEAR} and ${MAX_YEAR}.`,
      "SHIPPING_DATE_YEAR_OUT_OF_RANGE",
      { field }
    );
  }

  const date = new Date(Date.UTC(year, month - 1, day));

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw createValidationError(
      `${field} is not a valid calendar date.`,
      "INVALID_SHIPPING_CALENDAR_DATE",
      { field }
    );
  }

  return normalized;
};

/* =========================================================
   FIELD SECURITY
========================================================= */

const validateShippingObject = (shipping) => {
  if (!isPlainObject(shipping)) {
    throw createValidationError(
      "Shipping data must be a valid object.",
      "INVALID_SHIPPING_BODY"
    );
  }

  if (isEmptyObject(shipping)) {
    throw createValidationError(
      "Shipping data cannot be empty.",
      "EMPTY_SHIPPING_BODY"
    );
  }
};

const validateShippingFields = (shipping) => {
  for (const field of Object.keys(shipping)) {
    if (PROTECTED_FIELDS.has(field)) {
      throw createValidationError(
        `${field} cannot be provided by the client.`,
        "PROTECTED_SHIPPING_FIELD",
        { field }
      );
    }

    if (!ALLOWED_FIELDS.has(field)) {
      throw createValidationError(
        `Unknown shipping field: ${field}.`,
        "UNKNOWN_SHIPPING_FIELD",
        {
          field,
          allowedFields: Array.from(ALLOWED_FIELDS),
        }
      );
    }
  }
};

/* =========================================================
   NORMALIZE PAYLOAD
========================================================= */

const normalizeShippingPayload = (payload) => {
  validateShippingObject(payload);
  validateShippingFields(payload);

  const shipping = {};

  shipping.shippingAvailable = normalizeBoolean(
    payload.shippingAvailable,
    "shippingAvailable",
    true
  );

  shipping.shippingCharge = normalizeDecimal(
    payload.shippingCharge,
    "shippingCharge",
    {
      required: true,
      min: LIMITS.SHIPPING_CHARGE_MIN,
      max: LIMITS.SHIPPING_CHARGE_MAX,
    }
  );

  shipping.freeShipping = normalizeBoolean(
    payload.freeShipping,
    "freeShipping",
    false
  );

  shipping.codAvailable = normalizeBoolean(
    payload.codAvailable,
    "codAvailable",
    false
  );

  /* ✅ NEW — autoIncreaseShipDate boolean */
  if (hasOwn(payload, "autoIncreaseShipDate")) {
    shipping.autoIncreaseShipDate = normalizeBoolean(
      payload.autoIncreaseShipDate,
      "autoIncreaseShipDate",
      false
    );
  }

  /* =======================================================
     DIMENSIONS / WEIGHT
  ======================================================= */

  if (hasOwn(payload, "weight")) {
    shipping.weight = normalizeDecimal(payload.weight, "weight", {
      min: LIMITS.WEIGHT_MIN,
      max: LIMITS.WEIGHT_MAX,
    });
  }

  if (hasOwn(payload, "length")) {
    shipping.length = normalizeDecimal(payload.length, "length", {
      min: LIMITS.LENGTH_MIN,
      max: LIMITS.LENGTH_MAX,
    });
  }

  if (hasOwn(payload, "width")) {
    shipping.width = normalizeDecimal(payload.width, "width", {
      min: LIMITS.WIDTH_MIN,
      max: LIMITS.WIDTH_MAX,
    });
  }

  if (hasOwn(payload, "height")) {
    shipping.height = normalizeDecimal(payload.height, "height", {
      min: LIMITS.HEIGHT_MIN,
      max: LIMITS.HEIGHT_MAX,
    });
  }

  /* =======================================================
     STRING FIELDS
  ======================================================= */

  if (hasOwn(payload, "packageType")) {
    shipping.packageType = normalizeString(payload.packageType, {
      field: "packageType",
      min: LIMITS.PACKAGE_TYPE_MIN,
      max: LIMITS.PACKAGE_TYPE_MAX,
    });
  }

  if (hasOwn(payload, "shippingMethod")) {
    shipping.shippingMethod = normalizeString(payload.shippingMethod, {
      field: "shippingMethod",
      min: LIMITS.SHIPPING_METHOD_MIN,
      max: LIMITS.SHIPPING_METHOD_MAX,
    });
  }

  if (hasOwn(payload, "shippingFrom")) {
    shipping.shippingFrom = normalizeString(payload.shippingFrom, {
      field: "shippingFrom",
      min: LIMITS.SHIPPING_FROM_MIN,
      max: LIMITS.SHIPPING_FROM_MAX,
    });
  }

  /* ✅ deliveryTime removed — no model column, no validator */

  if (hasOwn(payload, "deliveryInformation")) {
    shipping.deliveryInformation = normalizeString(
      payload.deliveryInformation,
      {
        field: "deliveryInformation",
        min: LIMITS.DELIVERY_INFORMATION_MIN,
        max: LIMITS.DELIVERY_INFORMATION_MAX,
      }
    );
  }

  /* =======================================================
     SHIPPING REGIONS
  ======================================================= */

  if (hasOwn(payload, "shippingRegions")) {
    shipping.shippingRegions = normalizeShippingRegions(
      payload.shippingRegions,
      "shippingRegions"
    );
  }

  /* =======================================================
     SHIPPING RESTRICTIONS
  ======================================================= */

  if (hasOwn(payload, "shippingRestrictions")) {
    shipping.shippingRestrictions = normalizeString(
      payload.shippingRestrictions,
      {
        field: "shippingRestrictions",
        min: LIMITS.SHIPPING_RESTRICTIONS_MIN,
        max: LIMITS.SHIPPING_RESTRICTIONS_MAX,
      }
    );
  }

  /* =======================================================
     DATES
  ======================================================= */

  if (hasOwn(payload, "earliestDelivery")) {
    shipping.earliestDelivery = normalizeDate(
      payload.earliestDelivery,
      "earliestDelivery"
    );
  }

  if (hasOwn(payload, "maximumDelivery")) {
    shipping.maximumDelivery = normalizeDate(
      payload.maximumDelivery,
      "maximumDelivery"
    );
  }

  return shipping;
};

/* =========================================================
   BUSINESS RULES
   ---------------------------------------------------------
   ✅ When autoIncreaseShipDate = true, both delivery dates
      are required (matches model + validator).
========================================================= */

const validateShippingRules = (shipping) => {
  const errors = [];

  if (shipping.shippingAvailable === true) {
    if (!hasMeaningfulValue(shipping, "earliestDelivery")) {
      errors.push({
        field: "earliestDelivery",
        message:
          "earliestDelivery is required when shippingAvailable is true.",
        code: "EARLIEST_DELIVERY_REQUIRED",
      });
    }

    if (!hasMeaningfulValue(shipping, "maximumDelivery")) {
      errors.push({
        field: "maximumDelivery",
        message:
          "maximumDelivery is required when shippingAvailable is true.",
        code: "MAXIMUM_DELIVERY_REQUIRED",
      });
    }

    if (!hasMeaningfulValue(shipping, "deliveryInformation")) {
      errors.push({
        field: "deliveryInformation",
        message:
          "deliveryInformation is required when shippingAvailable is true.",
        code: "DELIVERY_INFORMATION_REQUIRED",
      });
    }
  }

  /* ✅ New: autoIncreaseShipDate rule */
  if (shipping.autoIncreaseShipDate === true) {
    if (!hasMeaningfulValue(shipping, "earliestDelivery")) {
      errors.push({
        field: "earliestDelivery",
        message:
          "earliestDelivery is required when autoIncreaseShipDate is true.",
        code: "EARLIEST_DELIVERY_REQUIRED_AUTO",
      });
    }

    if (!hasMeaningfulValue(shipping, "maximumDelivery")) {
      errors.push({
        field: "maximumDelivery",
        message:
          "maximumDelivery is required when autoIncreaseShipDate is true.",
        code: "MAXIMUM_DELIVERY_REQUIRED_AUTO",
      });
    }
  }

  if (shipping.shippingAvailable === false) {
    if (hasMeaningfulValue(shipping, "earliestDelivery")) {
      errors.push({
        field: "earliestDelivery",
        message:
          "earliestDelivery must not be provided when shippingAvailable is false.",
        code: "EARLIEST_DELIVERY_NOT_ALLOWED",
      });
    }

    if (hasMeaningfulValue(shipping, "maximumDelivery")) {
      errors.push({
        field: "maximumDelivery",
        message:
          "maximumDelivery must not be provided when shippingAvailable is false.",
        code: "MAXIMUM_DELIVERY_NOT_ALLOWED",
      });
    }
  }

  if (shipping.earliestDelivery && shipping.maximumDelivery) {
    const [ey, em, ed] = shipping.earliestDelivery.split("-").map(Number);
    const [xy, xm, xd] = shipping.maximumDelivery.split("-").map(Number);

    if (Date.UTC(xy, xm - 1, xd) < Date.UTC(ey, em - 1, ed)) {
      errors.push({
        field: "maximumDelivery",
        message: "maximumDelivery cannot be before earliestDelivery.",
        code: "INVALID_DELIVERY_DATE_ORDER",
      });
    }
  }

  if (
    shipping.freeShipping === true &&
    shipping.shippingCharge !== null &&
    shipping.shippingCharge !== undefined &&
    shipping.shippingCharge !== 0
  ) {
    errors.push({
      field: "shippingCharge",
      message: "shippingCharge must be 0 when freeShipping is true.",
      code: "FREE_SHIPPING_CHARGE_MUST_BE_ZERO",
    });
  }

  if (shipping.shippingAvailable === false && shipping.shippingCharge > 0) {
    errors.push({
      field: "shippingCharge",
      message:
        "shippingCharge must be 0 when shippingAvailable is false.",
      code: "SHIPPING_UNAVAILABLE_CHARGE_MUST_BE_ZERO",
    });
  }

  return {
    valid: errors.length === 0,
    errors,
  };
};

/* =========================================================
   CENTRAL VALIDATOR
========================================================= */

const validateWithCentralValidator = async (shipping) => {
  if (typeof validateShippingPayload !== "function") {
    throw createValidationError(
      "Product shipping central validator is not configured correctly.",
      "SHIPPING_VALIDATOR_NOT_CONFIGURED",
      undefined,
      500
    );
  }

  const result = await validateShippingPayload(shipping, {});

  if (result === false) {
    throw createValidationError(
      "Product shipping validation failed.",
      "PRODUCT_SHIPPING_VALIDATION_ERROR"
    );
  }

  if (result && typeof result === "object" && result.valid === false) {
    throw createValidationError(
      "Product shipping validation failed.",
      "PRODUCT_SHIPPING_VALIDATION_ERROR",
      result.errors || result.details
    );
  }

  return result;
};

const extractShippingPayload = (req) => {
  if (!isPlainObject(req.body)) {
    throw createValidationError(
      "Request body must be a valid object.",
      "INVALID_REQUEST_BODY"
    );
  }

  if (isEmptyObject(req.body)) {
    throw createValidationError(
      "Request body cannot be empty.",
      "EMPTY_REQUEST_BODY"
    );
  }

  if (hasOwn(req.body, "shipping") && isPlainObject(req.body.shipping)) {
    if (Object.keys(req.body).length !== 1) {
      throw createValidationError(
        "When using the shipping wrapper, no other top-level fields are allowed.",
        "MIXED_SHIPPING_PAYLOAD"
      );
    }

    return req.body.shipping;
  }

  return req.body;
};

/* =========================================================
   ERROR HANDLER
========================================================= */

const handleError = (res, error) => {
  console.error("Product Shipping Controller Error:", error);

  if (error?.statusCode) {
    return res.status(error.statusCode).json({
      success: false,
      message:
        error.message || "Unable to process shipping information.",
      code: error.code || "PRODUCT_SHIPPING_ERROR",
      ...(error.details ? { details: error.details } : {}),
    });
  }

  if (error?.name === "SequelizeValidationError") {
    return res.status(422).json({
      success: false,
      message: "Product shipping validation failed.",
      code: "PRODUCT_SHIPPING_VALIDATION_ERROR",
      details:
        error.errors?.map((i) => ({
          field: i.path,
          message: i.message,
          value: i.value,
        })) || [],
    });
  }

  if (error?.name === "SequelizeUniqueConstraintError") {
    return res.status(409).json({
      success: false,
      message: "Shipping information already exists for this product.",
      code: "PRODUCT_SHIPPING_ALREADY_EXISTS",
    });
  }

  if (error?.name === "SequelizeForeignKeyConstraintError") {
    return res.status(409).json({
      success: false,
      message: "The product or related seller record does not exist.",
      code: "PRODUCT_SHIPPING_FOREIGN_KEY_ERROR",
    });
  }

  if (error?.name === "SequelizeDatabaseError") {
    return res.status(500).json({
      success: false,
      message:
        "A database error occurred while processing shipping information.",
      code: "PRODUCT_SHIPPING_DATABASE_ERROR",
    });
  }

  return res.status(500).json({
    success: false,
    message:
      error?.message || "Unable to process shipping information.",
    code: error?.code || "PRODUCT_SHIPPING_ERROR",
  });
};

/* =========================================================
   ROUTE HANDLERS
========================================================= */

exports.saveShipping = async (req, res) => {
  try {
    const sellerId = requireSeller(req);
    const productId = validateProductId(req);
    const sourceShipping = extractShippingPayload(req);

    const shipping = normalizeShippingPayload(sourceShipping);

    const validation = validateShippingRules(shipping);

    if (!validation.valid) {
      return res.status(422).json({
        success: false,
        message: "Product shipping validation failed.",
        code: "PRODUCT_SHIPPING_VALIDATION_ERROR",
        details: validation.errors,
      });
    }

    await validateWithCentralValidator(shipping);

    await assertProductOwnership(productId, sellerId);

    /* ✅ Correct object-argument call to upsertOne */
    const savedShipping = await upsertOne({
      Model: ProductShipping,
      productId,
      sellerId,
      data: shipping,
    });

    return res.status(200).json({
      success: true,
      message: "Product shipping information saved successfully.",
      code: "PRODUCT_SHIPPING_SAVED",
      data: {
        shipping: savedShipping,
      },
    });
  } catch (error) {
    return handleError(res, error);
  }
};

exports.getShipping = async (req, res) => {
  try {
    const sellerId = requireSeller(req);
    const productId = validateProductId(req);

    await assertProductOwnership(productId, sellerId);

    const shipping = await ProductShipping.findOne({
      where: { productId },
    });

    return res.status(200).json({
      success: true,
      message: "Product shipping fetched successfully.",
      code: "PRODUCT_SHIPPING_FETCHED",
      data: {
        shipping: shipping || null,
      },
    });
  } catch (error) {
    return handleError(res, error);
  }
};

exports.deleteShipping = async (req, res) => {
  try {
    const sellerId = requireSeller(req);
    const productId = validateProductId(req);

    await assertProductOwnership(productId, sellerId);

    const deleted = await ProductShipping.destroy({
      where: { productId },
    });

    return res.status(200).json({
      success: true,
      message:
        deleted > 0
          ? "Product shipping information deleted successfully."
          : "No shipping information found.",
      code: "PRODUCT_SHIPPING_DELETED",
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
   EXPORTS
========================================================= */

exports.getSellerId = getSellerId;

exports.isPlainObject = isPlainObject;

exports.validateProductId = validateProductId;

exports.assertProductOwnership = assertProductOwnership;

exports.normalizeBoolean = normalizeBoolean;

exports.normalizeDecimal = normalizeDecimal;

exports.normalizeString = normalizeString;

exports.normalizeDate = normalizeDate;

exports.normalizeShippingRegions = normalizeShippingRegions;

exports.validateShippingFields = validateShippingFields;

exports.normalizeShippingPayload = normalizeShippingPayload;

exports.validateShippingRules = validateShippingRules;

exports.validateWithCentralValidator = validateWithCentralValidator;

exports.extractShippingPayload = extractShippingPayload;

exports.handleError = handleError;