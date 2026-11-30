"use strict";

/* =========================================================
   SJR CROWNIA
   PRODUCT NUTRITION CONTROLLER

   FILE:
   src/controllers/seller/product/productNutritionController.js

   RESPONSIBILITY
   ---------------------------------------------------------
   • Create / update product nutrition
   • Get product nutrition
   • Verify seller authentication
   • Verify seller owns product
   • ✅ Verify product is FOOD_DAIRY before saving
   • Validate product UUID v4
   • Validate nutrition payload
   • Enforce required / conditional rules
   • Enforce minimum / maximum limits
   • Validate nutritionData JSON object
   • Validate manufacturingDate / expiryDate
   • Reject forbidden client-controlled fields
   • Reject unknown fields
   • Prevent sellerId/productId overriding
   • Delegate DB operation to productChildService

   IMPORTANT
   ---------------------------------------------------------
   Nutrition is OPTIONAL at universal-product level.

   ✅ Nutrition is only meaningful for FOOD_DAIRY products.

   ROUTES
   ---------------------------------------------------------
   POST /api/seller/products/:productId/nutrition
   PUT  /api/seller/products/:productId/nutrition

   GET
   /api/seller/products/:productId/nutrition
========================================================= */


/* =========================================================
   DEPENDENCIES
========================================================= */

const { isUUID } = require("validator");

const ProductNutrition = require(
  "../../../models/seller/product/ProductNutrition"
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
  validateNutritionPayload,
} = require(
  "../../../validators/seller/product/productNutritionValidator"
);


/* =========================================================
   CONSTANTS
========================================================= */


/* ---------------------------------------------------------
   ✅ FOOD_DAIRY-ONLY POLICY
--------------------------------------------------------- */

const NUTRITION_ALLOWED_PRODUCT_TYPES = Object.freeze([
  "FOOD_DAIRY",
]);

const NUTRITION_ALLOWED_TYPE_SET = new Set(
  NUTRITION_ALLOWED_PRODUCT_TYPES
);


/* ---------------------------------------------------------
   VEG TYPES
--------------------------------------------------------- */

const VEG_TYPES = Object.freeze([
  "VEG",
  "NON_VEG",
  "EGG",
  "NOT_APPLICABLE",
]);


/* ---------------------------------------------------------
   NUTRITION DATA LIMITS
--------------------------------------------------------- */

const NUTRITION_DATA_MAX_FIELDS = 50;

const NUTRITION_DATA_KEY_MIN = 1;
const NUTRITION_DATA_KEY_MAX = 100;

const NUTRITION_DATA_STRING_MIN = 1;
const NUTRITION_DATA_STRING_MAX = 200;

const NUTRITION_DATA_NUMBER_MIN = 0;
const NUTRITION_DATA_NUMBER_MAX = 999999999999;


/* ---------------------------------------------------------
   ✅ RESERVED KEYS (prototype pollution guard)
--------------------------------------------------------- */

const RESERVED_NUTRITION_KEYS = new Set([
  "__proto__",
  "prototype",
  "constructor",
]);


/* ---------------------------------------------------------
   FIELD LIMITS
   ✅ foodCategory removed.
--------------------------------------------------------- */

const FIELD_LIMITS = Object.freeze({
  ingredients: {
    min: 2,
    max: 10000,
  },

  allergens: {
    min: 2,
    max: 5000,
  },

  servingSize: {
    min: 1,
    max: 100,
  },

  netQuantity: {
    min: 1,
    max: 100,
  },

  batchNumber: {
    min: 2,
    max: 100,
  },

  fssaiLicense: {
    min: 2,
    max: 100,
  },

  storageInstructions: {
    min: 2,
    max: 5000,
  },
});


/* ---------------------------------------------------------
   DATE LIMITS
--------------------------------------------------------- */

const DATE_LENGTH = 10;

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const MIN_YEAR = 1900;
const MAX_YEAR = 9999;


/* =========================================================
   ALLOWED FIELDS
   ✅ foodCategory removed.
========================================================= */

const ALLOWED_FIELDS = new Set([
  "vegType",
  "ingredients",
  "allergens",
  "servingSize",
  "netQuantity",
  "batchNumber",
  "fssaiLicense",
  "storageInstructions",
  "nutritionData",
  "manufacturingDate",
  "expiryDate",
]);


/* =========================================================
   FORBIDDEN CLIENT-CONTROLLED FIELDS
========================================================= */

const FORBIDDEN_FIELDS = new Set([
  "id",
  "nutritionId",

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
   GET AUTHENTICATED SELLER ID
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
   REQUIRE AUTHENTICATED SELLER
========================================================= */

const requireSeller = (req, res) => {

  const sellerId = getSellerId(req);

  if (
    sellerId === null ||
    sellerId === undefined ||
    sellerId === ""
  ) {
    res.status(401).json({
      success: false,
      message: "Seller authentication required.",
      code: "SELLER_AUTH_REQUIRED",
    });

    return null;
  }

  return sellerId;
};


/* =========================================================
   ✅ PLAIN OBJECT CHECK (proper)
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

const hasOwn = (object, key) => {
  return Object.prototype.hasOwnProperty.call(object, key);
};


/* =========================================================
   CREATE VALIDATION ERROR
========================================================= */

const createValidationError = (
  message,
  code = "PRODUCT_NUTRITION_VALIDATION_ERROR",
  details
) => {

  const error = new Error(message);

  error.statusCode = 422;
  error.code = code;

  if (details !== undefined) {
    error.details = details;
  }

  return error;
};


/* =========================================================
   PRODUCT UUID VALIDATION
========================================================= */

const validateProductId = (productId) => {

  if (
    productId === undefined ||
    productId === null ||
    productId === ""
  ) {
    throw createValidationError(
      "Product ID is required.",
      "PRODUCT_ID_REQUIRED"
    );
  }

  if (typeof productId !== "string") {
    throw createValidationError(
      "Product ID must be a string.",
      "INVALID_PRODUCT_ID"
    );
  }

  const normalized = productId.trim().toLowerCase();

  if (!isUUID(normalized, 4)) {
    throw createValidationError(
      "Invalid product ID. A valid UUID v4 is required.",
      "INVALID_PRODUCT_ID"
    );
  }

  return normalized;
};


/* =========================================================
   REQUEST BODY VALIDATION
========================================================= */

const validateRequestBody = (body) => {

  if (
    body === undefined ||
    body === null
  ) {
    throw createValidationError(
      "Request body is required.",
      "REQUEST_BODY_REQUIRED"
    );
  }

  if (!isPlainObject(body)) {
    throw createValidationError(
      "Request body must be a valid JSON object.",
      "INVALID_REQUEST_BODY"
    );
  }

  if (Object.keys(body).length === 0) {
    throw createValidationError(
      "At least one nutrition field is required.",
      "EMPTY_NUTRITION_BODY"
    );
  }

  return body;
};


/* =========================================================
   EXTRACT NUTRITION PAYLOAD
========================================================= */

const extractNutritionPayload = (body) => {

  let nutrition;

  if (hasOwn(body, "nutrition")) {
    nutrition = body.nutrition;
  } else {
    nutrition = body;
  }

  if (
    nutrition === undefined ||
    nutrition === null
  ) {
    throw createValidationError(
      "Nutrition information is required.",
      "NUTRITION_REQUIRED"
    );
  }

  if (!isPlainObject(nutrition)) {
    throw createValidationError(
      "Nutrition must be a valid JSON object.",
      "INVALID_NUTRITION_PAYLOAD"
    );
  }

  if (Object.keys(nutrition).length === 0) {
    throw createValidationError(
      "At least one nutrition field is required.",
      "EMPTY_NUTRITION_PAYLOAD"
    );
  }

  return nutrition;
};


/* =========================================================
   VALIDATE WRAPPER FIELDS
========================================================= */

const validateWrapperFields = (body) => {

  if (!hasOwn(body, "nutrition")) {
    return;
  }

  const invalidFields = Object.keys(body).filter(
    (key) => key !== "nutrition"
  );

  if (invalidFields.length > 0) {

    throw createValidationError(
      "When using the nutrition wrapper, no additional top-level fields are allowed.",
      "INVALID_NUTRITION_WRAPPER_FIELDS",
      {
        fields: invalidFields,
      }
    );
  }
};


/* =========================================================
   REJECT FORBIDDEN FIELDS
========================================================= */

const rejectForbiddenFields = (nutrition) => {

  const forbidden = [];

  for (const key of Object.keys(nutrition)) {

    if (FORBIDDEN_FIELDS.has(key)) {
      forbidden.push(key);
    }
  }

  if (forbidden.length > 0) {

    throw createValidationError(
      "Client-controlled identity and system fields are not allowed.",
      "FORBIDDEN_NUTRITION_FIELDS",
      {
        fields: forbidden,
      }
    );
  }
};


/* =========================================================
   VALIDATE ALLOWED FIELDS
========================================================= */

const validateAllowedFields = (nutrition) => {

  const unknownFields = [];

  for (const key of Object.keys(nutrition)) {

    if (!ALLOWED_FIELDS.has(key)) {
      unknownFields.push(key);
    }
  }

  if (unknownFields.length > 0) {

    throw createValidationError(
      "One or more unsupported nutrition fields were provided.",
      "UNKNOWN_NUTRITION_FIELDS",
      {
        fields: unknownFields,
        allowedFields: Array.from(ALLOWED_FIELDS),
      }
    );
  }
};


/* =========================================================
   VALIDATE STRING FIELD
========================================================= */

const validateStringField = (
  value,
  fieldName,
  min,
  max
) => {

  if (typeof value !== "string") {

    throw createValidationError(
      `${fieldName} must be a string.`,
      "INVALID_NUTRITION_FIELD_TYPE",
      {
        field: fieldName,
        expected: "string",
        actual: typeof value,
      }
    );
  }

  /* Control characters (newlines/CR/tab allowed) */
  if (
    /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(value)
  ) {

    throw createValidationError(
      `${fieldName} contains invalid control characters.`,
      "INVALID_NUTRITION_FIELD",
      {
        field: fieldName,
      }
    );
  }

  const trimmed = value.trim();

  if (trimmed.length === 0) {

    throw createValidationError(
      `${fieldName} cannot be empty.`,
      "NUTRITION_FIELD_REQUIRED",
      {
        field: fieldName,
      }
    );
  }

  if (trimmed.length < min) {

    throw createValidationError(
      `${fieldName} must contain at least ${min} character(s).`,
      "NUTRITION_FIELD_TOO_SHORT",
      {
        field: fieldName,
        minimumAllowed: min,
        received: trimmed.length,
      }
    );
  }

  if (trimmed.length > max) {

    throw createValidationError(
      `${fieldName} must not exceed ${max} characters.`,
      "NUTRITION_FIELD_TOO_LONG",
      {
        field: fieldName,
        maximumAllowed: max,
        received: trimmed.length,
      }
    );
  }

  return trimmed;
};


/* =========================================================
   NORMALIZE OPTIONAL STRING
========================================================= */

const normalizeOptionalString = (
  value,
  fieldName,
  limits
) => {

  if (value === undefined) return undefined;
  if (value === null) return null;

  return validateStringField(
    value,
    fieldName,
    limits.min,
    limits.max
  );
};


/* =========================================================
   VEG TYPE
========================================================= */

const normalizeVegType = (value) => {

  if (value === undefined) return undefined;
  if (value === null) return null;

  if (typeof value !== "string") {

    throw createValidationError(
      "vegType must be a string.",
      "INVALID_VEG_TYPE"
    );
  }

  const normalized = value.trim().toUpperCase();

  if (!normalized) {

    throw createValidationError(
      "vegType cannot be empty.",
      "VEG_TYPE_REQUIRED"
    );
  }

  if (!VEG_TYPES.includes(normalized)) {

    throw createValidationError(
      `Invalid vegType. Allowed values: ${VEG_TYPES.join(", ")}.`,
      "INVALID_VEG_TYPE",
      {
        allowed: VEG_TYPES,
        received: normalized,
      }
    );
  }

  return normalized;
};


/* =========================================================
   NUTRITION DATE
========================================================= */

const normalizeNutritionDate = (
  value,
  fieldName
) => {

  if (value === undefined) return undefined;

  if (value === null) return null;

  if (typeof value !== "string") {

    throw createValidationError(
      `${fieldName} must be a string in YYYY-MM-DD format.`,
      "INVALID_NUTRITION_DATE",
      {
        field: fieldName,
        expected: "YYYY-MM-DD",
      }
    );
  }

  const trimmed = value.trim();

  if (trimmed.length === 0) return null;

  if (
    trimmed.length !== DATE_LENGTH ||
    !DATE_REGEX.test(trimmed)
  ) {

    throw createValidationError(
      `${fieldName} must use YYYY-MM-DD format.`,
      "INVALID_NUTRITION_DATE_FORMAT",
      {
        field: fieldName,
        expected: "YYYY-MM-DD",
      }
    );
  }

  const [year, month, day] = trimmed.split("-").map(Number);

  if (year < MIN_YEAR || year > MAX_YEAR) {

    throw createValidationError(
      `${fieldName} year must be between ${MIN_YEAR} and ${MAX_YEAR}.`,
      "NUTRITION_DATE_YEAR_RANGE",
      {
        field: fieldName,
        minimumYear: MIN_YEAR,
        maximumYear: MAX_YEAR,
        receivedYear: year,
      }
    );
  }

  if (month < 1 || month > 12) {

    throw createValidationError(
      `${fieldName} contains an invalid month.`,
      "INVALID_NUTRITION_MONTH",
      {
        field: fieldName,
        receivedMonth: month,
      }
    );
  }

  if (day < 1 || day > 31) {

    throw createValidationError(
      `${fieldName} contains an invalid day.`,
      "INVALID_NUTRITION_DAY",
      {
        field: fieldName,
        receivedDay: day,
      }
    );
  }

  const date = new Date(Date.UTC(year, month - 1, day));

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {

    throw createValidationError(
      `${fieldName} is not a valid calendar date.`,
      "INVALID_NUTRITION_CALENDAR_DATE",
      {
        field: fieldName,
        received: trimmed,
      }
    );
  }

  return trimmed;
};


/* =========================================================
   DATE RANGE VALIDATION
========================================================= */

const validateNutritionDateRange = (
  manufacturingDate,
  expiryDate
) => {

  if (!manufacturingDate || !expiryDate) return;

  if (manufacturingDate === expiryDate) {
    throw createValidationError(
      "expiryDate must be later than manufacturingDate.",
      "INVALID_NUTRITION_DATE_RANGE"
    );
  }

  if (expiryDate < manufacturingDate) {
    throw createValidationError(
      "expiryDate cannot be before manufacturingDate.",
      "INVALID_NUTRITION_DATE_RANGE",
      {
        manufacturingDate,
        expiryDate,
      }
    );
  }
};


/* =========================================================
   NUTRITION DATA VALIDATION
   ✅ Adds RESERVED_NUTRITION_KEYS check.
========================================================= */

const validateNutritionData = (nutritionData) => {

  if (nutritionData === undefined) return undefined;
  if (nutritionData === null) return null;

  if (!isPlainObject(nutritionData)) {

    throw createValidationError(
      "nutritionData must be a valid JSON object.",
      "INVALID_NUTRITION_DATA"
    );
  }

  const entries = Object.entries(nutritionData);

  if (entries.length > NUTRITION_DATA_MAX_FIELDS) {

    throw createValidationError(
      `nutritionData cannot contain more than ${NUTRITION_DATA_MAX_FIELDS} fields.`,
      "NUTRITION_DATA_TOO_MANY_FIELDS",
      {
        maximumAllowed: NUTRITION_DATA_MAX_FIELDS,
        received: entries.length,
      }
    );
  }

  for (const [key, value] of entries) {

    const trimmedKey = key.trim();

    if (trimmedKey.length < NUTRITION_DATA_KEY_MIN) {

      throw createValidationError(
        "nutritionData field names cannot be empty.",
        "INVALID_NUTRITION_DATA_KEY"
      );
    }

    /* ✅ Use trimmed key for max check too */
    if (trimmedKey.length > NUTRITION_DATA_KEY_MAX) {

      throw createValidationError(
        `nutritionData field names must not exceed ${NUTRITION_DATA_KEY_MAX} characters.`,
        "NUTRITION_DATA_KEY_TOO_LONG",
        {
          field: trimmedKey,
          maximumAllowed: NUTRITION_DATA_KEY_MAX,
        }
      );
    }

    /* ✅ Prototype-pollution guard */
    if (RESERVED_NUTRITION_KEYS.has(trimmedKey.toLowerCase())) {

      throw createValidationError(
        `nutritionData key "${trimmedKey}" is not allowed.`,
        "INVALID_NUTRITION_DATA_KEY",
        {
          field: trimmedKey,
        }
      );
    }

    if (
      /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(key)
    ) {

      throw createValidationError(
        `nutritionData.${key} contains invalid characters.`,
        "INVALID_NUTRITION_DATA_KEY",
        {
          field: key,
        }
      );
    }

    if (
      typeof value !== "string" &&
      typeof value !== "number"
    ) {

      throw createValidationError(
        `nutritionData.${key} must be a string or number.`,
        "INVALID_NUTRITION_DATA_VALUE",
        {
          field: key,
          expected: ["string", "number"],
          actual: typeof value,
        }
      );
    }

    if (typeof value === "number") {

      if (!Number.isFinite(value)) {

        throw createValidationError(
          `nutritionData.${key} must be a finite number.`,
          "INVALID_NUTRITION_DATA_NUMBER",
          {
            field: key,
          }
        );
      }

      if (value < NUTRITION_DATA_NUMBER_MIN) {

        throw createValidationError(
          `nutritionData.${key} must be at least ${NUTRITION_DATA_NUMBER_MIN}.`,
          "NUTRITION_DATA_NUMBER_TOO_SMALL",
          {
            field: key,
            minimumAllowed: NUTRITION_DATA_NUMBER_MIN,
            received: value,
          }
        );
      }

      if (value > NUTRITION_DATA_NUMBER_MAX) {

        throw createValidationError(
          `nutritionData.${key} must not exceed ${NUTRITION_DATA_NUMBER_MAX}.`,
          "NUTRITION_DATA_NUMBER_TOO_LARGE",
          {
            field: key,
            maximumAllowed: NUTRITION_DATA_NUMBER_MAX,
            received: value,
          }
        );
      }

      continue;
    }

    if (typeof value === "string") {

      if (value.length < NUTRITION_DATA_STRING_MIN) {

        throw createValidationError(
          `nutritionData.${key} cannot be empty.`,
          "NUTRITION_DATA_STRING_REQUIRED",
          {
            field: key,
          }
        );
      }

      if (value.length > NUTRITION_DATA_STRING_MAX) {

        throw createValidationError(
          `nutritionData.${key} must not exceed ${NUTRITION_DATA_STRING_MAX} characters.`,
          "NUTRITION_DATA_VALUE_TOO_LONG",
          {
            field: key,
            maximumAllowed: NUTRITION_DATA_STRING_MAX,
            received: value.length,
          }
        );
      }

      if (
        /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(value)
      ) {

        throw createValidationError(
          `nutritionData.${key} contains invalid control characters.`,
          "INVALID_NUTRITION_DATA_VALUE",
          {
            field: key,
          }
        );
      }
    }
  }

  return nutritionData;
};


/* =========================================================
   FSSAI LICENSE
========================================================= */

const normalizeFssaiLicense = (value) => {

  if (value === undefined) return undefined;
  if (value === null) return null;

  const normalized = validateStringField(
    value,
    "fssaiLicense",
    FIELD_LIMITS.fssaiLicense.min,
    FIELD_LIMITS.fssaiLicense.max
  ).toUpperCase();

  if (!/^[A-Z0-9./_-]+$/.test(normalized)) {

    throw createValidationError(
      "fssaiLicense contains invalid characters.",
      "INVALID_FSSAI_LICENSE",
      {
        allowedPattern: "^[A-Z0-9./_-]+$",
      }
    );
  }

  return normalized;
};


/* =========================================================
   NORMALIZE NUTRITION
   ✅ foodCategory removed.
========================================================= */

const normalizeNutrition = (input) => {

  if (!isPlainObject(input)) {

    throw createValidationError(
      "Nutrition information must be a valid JSON object.",
      "INVALID_NUTRITION_PAYLOAD"
    );
  }

  const nutrition = { ...input };

  /* SECURITY */
  rejectForbiddenFields(nutrition);
  validateAllowedFields(nutrition);

  /* ✅ foodCategory block REMOVED */

  /* VEG TYPE */
  if (hasOwn(nutrition, "vegType")) {
    nutrition.vegType = normalizeVegType(nutrition.vegType);
  }

  /* INGREDIENTS */
  if (hasOwn(nutrition, "ingredients")) {
    nutrition.ingredients = normalizeOptionalString(
      nutrition.ingredients,
      "ingredients",
      FIELD_LIMITS.ingredients
    );
  }

  /* ALLERGENS */
  if (hasOwn(nutrition, "allergens")) {
    nutrition.allergens = normalizeOptionalString(
      nutrition.allergens,
      "allergens",
      FIELD_LIMITS.allergens
    );
  }

  /* SERVING SIZE */
  if (hasOwn(nutrition, "servingSize")) {
    nutrition.servingSize = normalizeOptionalString(
      nutrition.servingSize,
      "servingSize",
      FIELD_LIMITS.servingSize
    );
  }

  /* NET QUANTITY */
  if (hasOwn(nutrition, "netQuantity")) {
    nutrition.netQuantity = normalizeOptionalString(
      nutrition.netQuantity,
      "netQuantity",
      FIELD_LIMITS.netQuantity
    );
  }

  /* BATCH NUMBER */
  if (hasOwn(nutrition, "batchNumber")) {
    nutrition.batchNumber = normalizeOptionalString(
      nutrition.batchNumber,
      "batchNumber",
      FIELD_LIMITS.batchNumber
    );
  }

  /* FSSAI LICENSE */
  if (hasOwn(nutrition, "fssaiLicense")) {
    nutrition.fssaiLicense = normalizeFssaiLicense(nutrition.fssaiLicense);
  }

  /* STORAGE INSTRUCTIONS */
  if (hasOwn(nutrition, "storageInstructions")) {
    nutrition.storageInstructions = normalizeOptionalString(
      nutrition.storageInstructions,
      "storageInstructions",
      FIELD_LIMITS.storageInstructions
    );
  }

  /* MANUFACTURING DATE */
  if (hasOwn(nutrition, "manufacturingDate")) {
    nutrition.manufacturingDate = normalizeNutritionDate(
      nutrition.manufacturingDate,
      "manufacturingDate"
    );
  }

  /* EXPIRY DATE */
  if (hasOwn(nutrition, "expiryDate")) {
    nutrition.expiryDate = normalizeNutritionDate(
      nutrition.expiryDate,
      "expiryDate"
    );
  }

  /* DATE RANGE */
  validateNutritionDateRange(
    nutrition.manufacturingDate,
    nutrition.expiryDate
  );

  /* NUTRITION DATA */
  if (hasOwn(nutrition, "nutritionData")) {
    nutrition.nutritionData = validateNutritionData(nutrition.nutritionData);
  }

  /* AT LEAST ONE MEANINGFUL FIELD */
  const meaningfulFields = Object.keys(nutrition).filter((key) => {

    const value = nutrition[key];

    if (value === undefined || value === null) return false;

    if (typeof value === "string" && value.trim() === "") return false;

    if (isPlainObject(value) && Object.keys(value).length === 0) return false;

    return true;
  });

  if (meaningfulFields.length === 0) {

    throw createValidationError(
      "At least one nutrition field with a valid value is required.",
      "NUTRITION_DATA_REQUIRED",
      {
        allowedFields: Array.from(ALLOWED_FIELDS),
      }
    );
  }

  return nutrition;
};


/* =========================================================
   CENTRAL VALIDATOR
========================================================= */

const runCentralValidator = (nutrition) => {

  const result = validateNutritionPayload(nutrition, {
    required: true,
    allowEmpty: false,
  });

  if (result === false) {

    throw createValidationError(
      "Nutrition validation failed.",
      "PRODUCT_NUTRITION_VALIDATION_ERROR"
    );
  }

  if (result && typeof result === "object") {

    if (result.valid === false) {

      throw createValidationError(
        result.message || "Nutrition validation failed.",
        result.code || "PRODUCT_NUTRITION_VALIDATION_ERROR",
        result.errors || result.details
      );
    }

    if (result.valid !== true && result.success !== true) {

      throw createValidationError(
        "Nutrition validator did not return a valid success result.",
        "NUTRITION_VALIDATOR_INVALID_RESULT"
      );
    }
  }

  if (result === undefined || result === null) {

    throw createValidationError(
      "Nutrition validator did not return a valid result.",
      "NUTRITION_VALIDATOR_INVALID_RESULT"
    );
  }

  return nutrition;
};


/* =========================================================
   PREPARE NUTRITION
========================================================= */

const prepareNutrition = (body) => {

  validateRequestBody(body);
  validateWrapperFields(body);

  const payload = extractNutritionPayload(body);
  const normalized = normalizeNutrition(payload);

  return runCentralValidator(normalized);
};


/* =========================================================
   VERIFY PRODUCT OWNERSHIP
   ✅ Now also returns productType.
========================================================= */

const verifyProductOwnership = async (productId, sellerId) => {

  const product = await Product.findOne({
    where: {
      id: productId,
      sellerId,
    },
    attributes: ["id", "sellerId", "productType"],
  });

  if (!product) {

    const error = new Error(
      "Product not found or does not belong to the authenticated seller."
    );

    error.statusCode = 404;
    error.code = "PRODUCT_NOT_FOUND";

    throw error;
  }

  return product;
};


/* =========================================================
   ✅ VERIFY FOOD_DAIRY APPLICABILITY
========================================================= */

const verifyNutritionApplicability = (product) => {

  const productType =
    typeof product?.productType === "string"
      ? product.productType.trim().toUpperCase()
      : null;

  if (!NUTRITION_ALLOWED_TYPE_SET.has(productType)) {

    const error = new Error(
      `Nutrition information is only allowed for ${NUTRITION_ALLOWED_PRODUCT_TYPES.join(", ")} products.`
    );

    error.statusCode = 422;
    error.code = "NUTRITION_NOT_APPLICABLE";
    error.details = {
      field: "nutrition",
      allowedFor: [...NUTRITION_ALLOWED_PRODUCT_TYPES],
      received: productType,
    };

    throw error;
  }
};


/* =========================================================
   VERIFY EXISTING NUTRITION DATE RANGE
========================================================= */

const validateExistingDateRange = async (productId, nutrition) => {

  const hasManufacturing = hasOwn(nutrition, "manufacturingDate");
  const hasExpiry = hasOwn(nutrition, "expiryDate");

  if (hasManufacturing && hasExpiry) return;
  if (!hasManufacturing && !hasExpiry) return;

  const existing = await ProductNutrition.findOne({
    where: { productId },
    attributes: ["manufacturingDate", "expiryDate"],
  });

  if (!existing) return;

  const manufacturingDate = hasManufacturing
    ? nutrition.manufacturingDate
    : existing.manufacturingDate;

  const expiryDate = hasExpiry
    ? nutrition.expiryDate
    : existing.expiryDate;

  validateNutritionDateRange(manufacturingDate, expiryDate);
};


/* =========================================================
   ERROR HANDLER
========================================================= */

const handleError = (res, error) => {

  console.error(
    "[SJR CROWNIA] Product Nutrition Controller Error:",
    error
  );

  const customStatus = Number.isInteger(error?.statusCode)
    ? error.statusCode
    : Number.isInteger(error?.status)
    ? error.status
    : null;

  if (customStatus) {

    return res.status(customStatus).json({
      success: false,
      message: error.message || "Unable to process product nutrition.",
      code: error.code || "PRODUCT_NUTRITION_ERROR",
      ...(error.details !== undefined ? { details: error.details } : {}),
    });
  }

  if (error?.name === "SequelizeValidationError") {

    return res.status(422).json({
      success: false,
      message: "Product nutrition validation failed.",
      code: "PRODUCT_NUTRITION_VALIDATION_ERROR",
      errors:
        error.errors?.map((item) => ({
          field: item.path,
          message: item.message,
          value: item.value,
        })) || [],
    });
  }

  if (error?.name === "SequelizeUniqueConstraintError") {

    return res.status(409).json({
      success: false,
      message: "Nutrition information already exists for this product.",
      code: "PRODUCT_NUTRITION_ALREADY_EXISTS",
      errors:
        error.errors?.map((item) => ({
          field: item.path,
          message: item.message,
        })) || [],
    });
  }

  if (error?.name === "SequelizeForeignKeyConstraintError") {

    return res.status(409).json({
      success: false,
      message: "The referenced product does not exist.",
      code: "PRODUCT_NUTRITION_FOREIGN_KEY_ERROR",
    });
  }

  if (error?.name === "SequelizeDatabaseError") {

    return res.status(500).json({
      success: false,
      message: "Database error while processing product nutrition.",
      code: "PRODUCT_NUTRITION_DATABASE_ERROR",
    });
  }

  return res.status(500).json({
    success: false,
    message: error?.message || "Unable to process product nutrition.",
    code: error?.code || "PRODUCT_NUTRITION_ERROR",
  });
};


/* =========================================================
   SAVE / UPDATE PRODUCT NUTRITION

   POST/PUT
   /api/seller/products/:productId/nutrition
========================================================= */

const saveNutrition = async (req, res) => {

  try {

    /* 1. SELLER AUTHENTICATION */
    const sellerId = requireSeller(req, res);
    if (!sellerId) return;

    /* 2. PRODUCT UUID */
    const productId = validateProductId(req.params?.productId);

    /* 3. VERIFY PRODUCT OWNERSHIP */
    const product = await verifyProductOwnership(productId, sellerId);

    /* ✅ 4. VERIFY FOOD_DAIRY APPLICABILITY */
    verifyNutritionApplicability(product);

    /* 5. PREPARE + VALIDATE NUTRITION */
    const nutrition = prepareNutrition(req.body);

    /* 6. VALIDATE EXISTING DATE RANGE */
    await validateExistingDateRange(productId, nutrition);

    /* 7. SAVE / UPDATE — object args */
    const savedNutrition = await upsertOne({
      Model: ProductNutrition,
      productId,
      sellerId,
      data: nutrition,
    });

    /* 8. SUCCESS */
    return res.status(200).json({
      success: true,
      message: "Product nutrition information saved successfully.",
      code: "PRODUCT_NUTRITION_SAVED",
      data: {
        nutrition: savedNutrition ? savedNutrition.toJSON() : null,
      },
    });

  } catch (error) {
    return handleError(res, error);
  }
};


/* =========================================================
   GET PRODUCT NUTRITION

   GET
   /api/seller/products/:productId/nutrition
========================================================= */

const getNutrition = async (req, res) => {

  try {

    /* 1. SELLER AUTHENTICATION */
    const sellerId = requireSeller(req, res);
    if (!sellerId) return;

    /* 2. PRODUCT UUID */
    const productId = validateProductId(req.params?.productId);

    /* 3. VERIFY OWNERSHIP (returns product) */
    const product = await verifyProductOwnership(productId, sellerId);

    /* ✅ 4. VERIFY FOOD_DAIRY APPLICABILITY */
    verifyNutritionApplicability(product);

    /* 5. FETCH NUTRITION */
    const nutrition = await ProductNutrition.findOne({
      where: { productId },
    });

    /* 6. SUCCESS */
    return res.status(200).json({
      success: true,
      message: "Product nutrition fetched successfully.",
      code: "PRODUCT_NUTRITION_FETCHED",
      data: {
        nutrition: nutrition ? nutrition.toJSON() : null,
      },
    });

  } catch (error) {
    return handleError(res, error);
  }
};


/* =========================================================
   EXPORTS
========================================================= */

module.exports = {

  /* Controllers */
  saveNutrition,
  getNutrition,

  /* Authentication */
  getSellerId,

  /* Product */
  validateProductId,
  verifyProductOwnership,

  /* ✅ New */
  verifyNutritionApplicability,
  NUTRITION_ALLOWED_PRODUCT_TYPES,

  /* Nutrition */
  validateNutritionData,
  normalizeNutrition,
  normalizeNutritionDate,
  validateNutritionDateRange,

  /* Validation */
  validateRequestBody,
  extractNutritionPayload,
  validateAllowedFields,
  rejectForbiddenFields,
  runCentralValidator,
};