"use strict";

const express = require("express");
const router = express.Router({ mergeParams: true });

/* =========================================================
   CONTROLLER
========================================================= */
const productOfferController = require(
  "../../../controllers/seller/product/productOfferController"
);

if (
  !productOfferController ||
  typeof productOfferController.saveOffer !== "function"
) {
  throw new TypeError(
    "[SJR CROWNIA] productOfferController.saveOffer must be a function."
  );
}

/* =========================================================
   CENTRAL OFFER VALIDATOR
========================================================= */
const offerValidatorModule = require(
  "../../../validators/seller/product/productOfferValidator"
);

if (
  !offerValidatorModule ||
  typeof offerValidatorModule.validateOfferPayload !== "function"
) {
  throw new Error(
    "[SJR CROWNIA] productOfferValidator.validateOfferPayload is required."
  );
}

const validateOfferPayload =
  offerValidatorModule.validateOfferPayload;

/* =========================================================
   UUID v4
========================================================= */
const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const UUID_LENGTH = 36;

/* =========================================================
   ENUMS
========================================================= */
const ALLOWED_OFFER_TYPES = new Set([
  "FLAT",
  "PERCENTAGE",
]);

/* =========================================================
   ALLOWED FIELDS
========================================================= */
const ALLOWED_OFFER_FIELDS = new Set([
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
   LIMITS
   Must stay aligned with productOfferValidator.js
========================================================= */
const LIMITS = Object.freeze({
  title: Object.freeze({
    min: 2,
    max: 180,
  }),

  value: Object.freeze({
    min: 0.01,
    max: 9999999999.99,
    decimalPlaces: 2,
  }),

  percentageValue: Object.freeze({
    min: 0.01,
    max: 100,
    decimalPlaces: 2,
  }),

  minimumQuantity: Object.freeze({
    min: 1,
    max: 1000000,
  }),

  maximumDiscount: Object.freeze({
    min: 0.01,
    max: 9999999999.99,
    decimalPlaces: 2,
  }),

  usageLimit: Object.freeze({
    min: 1,
    max: 1000000000,
  }),

  date: Object.freeze({
    min: 1,
    max: 100,
  }),
});

/* =========================================================
   DEFAULTS
========================================================= */
const DEFAULTS = Object.freeze({
  enabled: false,
  minimumQuantity: 1,
});

/* =========================================================
   ERROR FACTORY
========================================================= */
function createValidationError(
  message,
  code = "PRODUCT_OFFER_VALIDATION_ERROR",
  field = "body"
) {
  const error = new Error(message);

  error.code = code;
  error.statusCode = 400;
  error.status = 400;
  error.field = field;

  return error;
}

/* =========================================================
   BASIC HELPERS
========================================================= */
function isPlainObject(value) {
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
}

function hasOwn(object, key) {
  return Object.prototype.hasOwnProperty.call(object, key);
}

function isProvided(value) {
  return value !== undefined && value !== null;
}

function hasValue(value) {
  if (!isProvided(value)) {
    return false;
  }

  if (typeof value === "string") {
    return value.trim().length > 0;
  }

  return true;
}

function isStrictNumber(value) {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    !Number.isNaN(value)
  );
}

function countDecimalPlaces(value) {
  if (!isStrictNumber(value)) {
    return 0;
  }

  const stringValue = String(value);

  if (
    stringValue.includes("e") ||
    stringValue.includes("E")
  ) {
    const [coefficient, exponentText] =
      stringValue.toLowerCase().split("e");

    const exponent = Number(exponentText);

    if (!Number.isInteger(exponent)) {
      return 0;
    }

    const coefficientDecimals =
      (coefficient.split(".")[1] || "").length;

    return Math.max(
      0,
      coefficientDecimals - exponent
    );
  }

  return (stringValue.split(".")[1] || "").length;
}

/* =========================================================
   PRODUCT ID
========================================================= */
function validateProductId(req, res, next) {
  const productId = req?.params?.productId;

  if (typeof productId !== "string") {
    return next(
      createValidationError(
        "Product ID is required.",
        "PRODUCT_ID_REQUIRED",
        "productId"
      )
    );
  }

  const normalized = productId.trim();

  if (normalized.length === 0) {
    return next(
      createValidationError(
        "Product ID is required.",
        "PRODUCT_ID_REQUIRED",
        "productId"
      )
    );
  }

  if (normalized.length !== UUID_LENGTH) {
    return next(
      createValidationError(
        `Product ID must contain exactly ${UUID_LENGTH} characters.`,
        "PRODUCT_ID_LENGTH_INVALID",
        "productId"
      )
    );
  }

  if (!UUID_V4_REGEX.test(normalized)) {
    return next(
      createValidationError(
        "Product ID must be a valid UUID v4.",
        "PRODUCT_ID_INVALID",
        "productId"
      )
    );
  }

  req.params.productId = normalized.toLowerCase();

  return next();
}

/* =========================================================
   BODY STRUCTURE
========================================================= */
function validateOfferBody(req, res, next) {
  if (req.body === undefined) {
    return next(
      createValidationError(
        "Offer body is required.",
        "PRODUCT_OFFER_BODY_REQUIRED"
      )
    );
  }

  if (!isPlainObject(req.body)) {
    return next(
      createValidationError(
        "Offer body must be a plain object.",
        "PRODUCT_OFFER_BODY_TYPE"
      )
    );
  }

  if (Object.keys(req.body).length === 0) {
    return next(
      createValidationError(
        "Offer body cannot be empty.",
        "PRODUCT_OFFER_BODY_EMPTY"
      )
    );
  }

  return next();
}

/* =========================================================
   CLIENT MUST NOT SEND sellerId
========================================================= */
function rejectClientSellerId(req, res, next) {
  if (hasOwn(req.body || {}, "sellerId")) {
    return next(
      createValidationError(
        "sellerId must not be supplied by the client.",
        "CLIENT_SELLER_ID_FORBIDDEN",
        "sellerId"
      )
    );
  }

  return next();
}

/* =========================================================
   CLIENT MUST NOT SEND productId
========================================================= */
function rejectClientProductId(req, res, next) {
  if (hasOwn(req.body || {}, "productId")) {
    return next(
      createValidationError(
        "productId must not be supplied in the offer body.",
        "CLIENT_PRODUCT_ID_FORBIDDEN",
        "productId"
      )
    );
  }

  return next();
}

/* =========================================================
   UNKNOWN FIELD PROTECTION
========================================================= */
function validateAllowedFields(req, res, next) {
  const body = req.body || {};

  const unknownFields = Object.keys(body).filter(
    (field) => !ALLOWED_OFFER_FIELDS.has(field)
  );

  if (unknownFields.length > 0) {
    const error = createValidationError(
      "Offer contains unsupported fields.",
      "PRODUCT_OFFER_UNKNOWN_FIELD"
    );

    error.details = unknownFields.map((field) => ({
      field,
      message: `${field} is not allowed in offer payload.`,
    }));

    return next(error);
  }

  return next();
}

/* =========================================================
   ENABLED
========================================================= */
function validateEnabled(req, res, next) {
  if (!hasOwn(req.body, "enabled")) {
    req.body.enabled = DEFAULTS.enabled;
    return next();
  }

  if (typeof req.body.enabled !== "boolean") {
    return next(
      createValidationError(
        "enabled must be a boolean.",
        "OFFER_ENABLED_INVALID",
        "enabled"
      )
    );
  }

  return next();
}

/* =========================================================
   CONDITIONAL REQUIRED FIELDS
   enabled=true
========================================================= */
function validateConditionalRequiredFields(req, res, next) {
  if (req.body.enabled !== true) {
    return next();
  }

  const requiredFields = [
    "title",
    "type",
    "value",
    "startDate",
    "endDate",
  ];

  const missing = requiredFields.filter(
    (field) => !hasValue(req.body[field])
  );

  if (missing.length > 0) {
    const error = createValidationError(
      "Required offer fields are missing.",
      "OFFER_REQUIRED_FIELDS_MISSING"
    );

    error.details = missing.map((field) => ({
      field,
      required: true,
      message:
        `${field} is required when enabled is true.`,
    }));

    return next(error);
  }

  return next();
}

/* =========================================================
   TITLE
========================================================= */
function validateTitle(req, res, next) {
  const value = req.body.title;

  if (!isProvided(value)) {
    return next();
  }

  if (typeof value !== "string") {
    return next(
      createValidationError(
        "title must be a string.",
        "OFFER_TITLE_TYPE",
        "title"
      )
    );
  }

  const normalized = value.trim();

  if (normalized.length === 0) {
    return next(
      createValidationError(
        "title cannot be empty.",
        "OFFER_TITLE_EMPTY",
        "title"
      )
    );
  }

  if (normalized.length < LIMITS.title.min) {
    return next(
      createValidationError(
        `title must contain at least ${LIMITS.title.min} characters.`,
        "OFFER_TITLE_MIN_LENGTH",
        "title"
      )
    );
  }

  if (normalized.length > LIMITS.title.max) {
    return next(
      createValidationError(
        `title must not exceed ${LIMITS.title.max} characters.`,
        "OFFER_TITLE_MAX_LENGTH",
        "title"
      )
    );
  }

  req.body.title = normalized;

  return next();
}

/* =========================================================
   OFFER TYPE
========================================================= */
function validateOfferType(req, res, next) {
  const value = req.body.type;

  if (!isProvided(value)) {
    return next();
  }

  if (typeof value !== "string") {
    return next(
      createValidationError(
        "type must be a string.",
        "OFFER_TYPE_INVALID",
        "type"
      )
    );
  }

  const normalized = value.trim().toUpperCase();

  if (!ALLOWED_OFFER_TYPES.has(normalized)) {
    return next(
      createValidationError(
        "type must be either FLAT or PERCENTAGE.",
        "OFFER_TYPE_INVALID",
        "type"
      )
    );
  }

  req.body.type = normalized;

  return next();
}

/* =========================================================
   OFFER VALUE
========================================================= */
function validateOfferValue(req, res, next) {
  const value = req.body.value;

  if (!isProvided(value)) {
    return next();
  }

  if (!isStrictNumber(value)) {
    return next(
      createValidationError(
        "value must be a finite number.",
        "OFFER_VALUE_INVALID",
        "value"
      )
    );
  }

  const decimalPlaces = countDecimalPlaces(value);

  if (decimalPlaces > LIMITS.value.decimalPlaces) {
    return next(
      createValidationError(
        `value must not contain more than ${LIMITS.value.decimalPlaces} decimal places.`,
        "OFFER_VALUE_DECIMAL_PLACES",
        "value"
      )
    );
  }

  if (req.body.type === "PERCENTAGE") {
    if (
      value < LIMITS.percentageValue.min ||
      value > LIMITS.percentageValue.max
    ) {
      return next(
        createValidationError(
          `Percentage offer value must be between ${LIMITS.percentageValue.min} and ${LIMITS.percentageValue.max}.`,
          "OFFER_PERCENTAGE_VALUE_OUT_OF_RANGE",
          "value"
        )
      );
    }
  } else {
    if (
      value < LIMITS.value.min ||
      value > LIMITS.value.max
    ) {
      return next(
        createValidationError(
          `Offer value must be between ${LIMITS.value.min} and ${LIMITS.value.max}.`,
          "OFFER_VALUE_OUT_OF_RANGE",
          "value"
        )
      );
    }
  }

  return next();
}

/* =========================================================
   STRICT DATE VALIDATION
========================================================= */
function isValidStrictDateString(value) {
  if (typeof value !== "string") {
    return false;
  }

  const normalized = value.trim();

  if (normalized.length === 0) {
    return false;
  }

  /*
   * Supported:
   * YYYY-MM-DD
   * YYYY-MM-DDTHH:mm
   * YYYY-MM-DDTHH:mm:ss
   * YYYY-MM-DDTHH:mm:ss.sss
   * Optional timezone: Z, +05:30, -05:30
   */
  const DATE_REGEX =
    /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})?)?$/;

  if (!DATE_REGEX.test(normalized)) {
    return false;
  }

  const parsed = new Date(normalized);

  return Number.isFinite(parsed.getTime());
}

/* =========================================================
   DATES
========================================================= */
function validateOfferDates(req, res, next) {
  const startDate = req.body.startDate;
  const endDate = req.body.endDate;

  function checkDate(value, fieldName) {
    if (!isProvided(value)) {
      return null;
    }

    if (typeof value !== "string") {
      return {
        code: `OFFER_${fieldName.toUpperCase()}_TYPE`,
        message: `${fieldName} must be a string.`,
      };
    }

    const normalized = value.trim();

    if (normalized.length === 0) {
      return {
        code: `OFFER_${fieldName.toUpperCase()}_EMPTY`,
        message: `${fieldName} cannot be empty.`,
      };
    }

    if (
      normalized.length < LIMITS.date.min ||
      normalized.length > LIMITS.date.max
    ) {
      return {
        code: `OFFER_${fieldName.toUpperCase()}_LENGTH`,
        message:
          `${fieldName} must contain between ` +
          `${LIMITS.date.min} and ${LIMITS.date.max} characters.`,
      };
    }

    if (!isValidStrictDateString(normalized)) {
      return {
        code: `OFFER_${fieldName.toUpperCase()}_INVALID`,
        message: `${fieldName} must be a valid ISO date/time.`,
      };
    }

    return null;
  }

  const startError = checkDate(startDate, "startDate");

  if (startError) {
    return next(
      createValidationError(
        startError.message,
        startError.code,
        "startDate"
      )
    );
  }

  const endError = checkDate(endDate, "endDate");

  if (endError) {
    return next(
      createValidationError(
        endError.message,
        endError.code,
        "endDate"
      )
    );
  }

  if (typeof startDate === "string") {
    req.body.startDate = startDate.trim();
  }

  if (typeof endDate === "string") {
    req.body.endDate = endDate.trim();
  }

  if (
    typeof req.body.startDate === "string" &&
    typeof req.body.endDate === "string"
  ) {
    const start = new Date(req.body.startDate).getTime();
    const end = new Date(req.body.endDate).getTime();

    if (
      Number.isFinite(start) &&
      Number.isFinite(end) &&
      end <= start
    ) {
      return next(
        createValidationError(
          "endDate must be later than startDate.",
          "OFFER_DATE_RANGE_INVALID",
          "endDate"
        )
      );
    }
  }

  return next();
}

/* =========================================================
   GENERIC NUMBER FIELD VALIDATOR
========================================================= */
function makeNumberFieldValidator(
  fieldName,
  limits,
  options = {}
) {
  const {
    integer = false,
    decimalPlaces = null,
  } = options;

  return function numberFieldValidator(req, res, next) {
    const value = req.body[fieldName];

    if (!isProvided(value)) {
      return next();
    }

    if (value === "") {
      return next(
        createValidationError(
          `${fieldName} cannot be empty.`,
          `OFFER_${fieldName.toUpperCase()}_EMPTY`,
          fieldName
        )
      );
    }

    if (!isStrictNumber(value)) {
      return next(
        createValidationError(
          `${fieldName} must be a finite number.`,
          `OFFER_${fieldName.toUpperCase()}_INVALID`,
          fieldName
        )
      );
    }

    if (integer && !Number.isInteger(value)) {
      return next(
        createValidationError(
          `${fieldName} must be an integer.`,
          `OFFER_${fieldName.toUpperCase()}_INTEGER`,
          fieldName
        )
      );
    }

    if (
      decimalPlaces !== null &&
      countDecimalPlaces(value) > decimalPlaces
    ) {
      return next(
        createValidationError(
          `${fieldName} must not contain more than ${decimalPlaces} decimal places.`,
          `OFFER_${fieldName.toUpperCase()}_DECIMAL_PLACES`,
          fieldName
        )
      );
    }

    if (value < limits.min) {
      return next(
        createValidationError(
          `${fieldName} must be at least ${limits.min}.`,
          `OFFER_${fieldName.toUpperCase()}_MIN`,
          fieldName
        )
      );
    }

    if (value > limits.max) {
      return next(
        createValidationError(
          `${fieldName} must not exceed ${limits.max}.`,
          `OFFER_${fieldName.toUpperCase()}_MAX`,
          fieldName
        )
      );
    }

    return next();
  };
}

/* =========================================================
   MINIMUM QUANTITY
   Default = 1
   Integer 1–1,000,000
========================================================= */
function validateMinimumQuantity(req, res, next) {
  if (!hasOwn(req.body, "minimumQuantity")) {
    req.body.minimumQuantity = DEFAULTS.minimumQuantity;
    return next();
  }

  return makeNumberFieldValidator(
    "minimumQuantity",
    LIMITS.minimumQuantity,
    { integer: true }
  )(req, res, next);
}

/* =========================================================
   MAXIMUM DISCOUNT
   Monetary amount. NOT restricted to <= 100.
========================================================= */
const validateMaximumDiscount = makeNumberFieldValidator(
  "maximumDiscount",
  LIMITS.maximumDiscount,
  {
    decimalPlaces: LIMITS.maximumDiscount.decimalPlaces,
  }
);

/* =========================================================
   USAGE LIMIT
   Integer 1–1,000,000,000
========================================================= */
const validateUsageLimit = makeNumberFieldValidator(
  "usageLimit",
  LIMITS.usageLimit,
  { integer: true }
);

/* =========================================================
   CROSS-FIELD: maximumDiscount vs value
   ---------------------------------------------------------
   ✅ Only meaningful for FLAT offers. For PERCENTAGE,
      `value` is a percentage (e.g. 20) and `maximumDiscount`
      is a monetary cap (e.g. 500) — comparing them
      numerically is nonsense.
========================================================= */
function validateMaximumDiscountRelationship(req, res, next) {
  const { value, maximumDiscount, type } = req.body;

  if (
    !isProvided(value) ||
    !isProvided(maximumDiscount)
  ) {
    return next();
  }

  if (
    !isStrictNumber(value) ||
    !isStrictNumber(maximumDiscount)
  ) {
    return next();
  }

  /* ✅ Skip comparison for PERCENTAGE offers */
  if (type !== "FLAT") {
    return next();
  }

  if (maximumDiscount < value) {
    return next(
      createValidationError(
        "maximumDiscount must be greater than or equal to value.",
        "OFFER_MAXIMUM_DISCOUNT_INVALID",
        "maximumDiscount"
      )
    );
  }

  return next();
}

/* =========================================================
   CENTRAL VALIDATOR
   ---------------------------------------------------------
   ✅ The validator's `options` only recognizes
      `requiredFields`. Passing `required` / `allowEmpty` is
      a no-op — simplified here to an empty options object.
========================================================= */
function validateOfferWithCentralValidator(req, res, next) {
  try {
    const result = validateOfferPayload(req.body, {});

    if (result === false) {
      const error = createValidationError(
        "Offer validation failed.",
        "PRODUCT_OFFER_VALIDATION_ERROR"
      );

      error.details = { body: "Offer validation failed." };

      return next(error);
    }

    if (
      result &&
      typeof result === "object" &&
      (result.valid === false || result.success === false)
    ) {
      const error = createValidationError(
        "Offer validation failed.",
        "PRODUCT_OFFER_VALIDATION_ERROR"
      );

      error.details = result.errors || {};

      return next(error);
    }

    if (
      result &&
      typeof result === "object" &&
      result.errors &&
      typeof result.errors === "object" &&
      Object.keys(result.errors).length > 0
    ) {
      const error = createValidationError(
        "Offer validation failed.",
        "PRODUCT_OFFER_VALIDATION_ERROR"
      );

      error.details = result.errors;

      return next(error);
    }

    /*
     * Prefer normalized payload if the central validator
     * returns one. Otherwise keep the router-cleaned body.
     */
    if (
      result &&
      typeof result === "object" &&
      isPlainObject(result.normalized)
    ) {
      req.body = result.normalized;
    } else if (
      result &&
      typeof result === "object" &&
      isPlainObject(result.data)
    ) {
      req.body = result.data;
    }

    req.validatedOffer = req.body;

    return next();
  } catch (error) {
    /* Ensure the error carries an HTTP status */
    if (!error.statusCode && !error.status) {
      error.statusCode = 400;
      error.status = 400;
    }
    return next(error);
  }
}

/* =========================================================
   PUT /:productId/offer
========================================================= */
router.put(
  "/:productId/offer",

  validateProductId,
  validateOfferBody,

  rejectClientSellerId,
  rejectClientProductId,

  validateAllowedFields,

  validateEnabled,

  validateConditionalRequiredFields,

  validateTitle,
  validateOfferType,
  validateOfferValue,
  validateOfferDates,

  validateMinimumQuantity,
  validateMaximumDiscount,
  validateUsageLimit,

  validateMaximumDiscountRelationship,

  validateOfferWithCentralValidator,

  productOfferController.saveOffer
);

/* =========================================================
   GET /:productId/offer
========================================================= */
router.get(
  "/:productId/offer",
  validateProductId,
  productOfferController.getOffer
);

/* =========================================================
   DELETE /:productId/offer
========================================================= */
router.delete(
  "/:productId/offer",
  validateProductId,
  productOfferController.deleteOffer
);

/* =========================================================
   EXPORT
========================================================= */
module.exports = router;