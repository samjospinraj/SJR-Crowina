"use strict";

const express = require("express");
const router = express.Router({ mergeParams: true });

const productShippingController = require(
  "../../../controllers/seller/product/productShippingController"
);

const shippingValidatorModule = require(
  "../../../validators/seller/product/productShippingValidator"
);

/* =========================================================
   DEPENDENCY VALIDATION
========================================================= */

if (
  !shippingValidatorModule ||
  typeof shippingValidatorModule.validateShippingPayload !== "function"
) {
  throw new Error(
    "[SJR CROWNIA] productShippingValidator.validateShippingPayload is required."
  );
}

const validateShippingPayload =
  shippingValidatorModule.validateShippingPayload;

if (
  !productShippingController ||
  typeof productShippingController.saveShipping !== "function"
) {
  throw new TypeError(
    "[SJR CROWNIA] productShippingController.saveShipping must be a function."
  );
}

if (typeof productShippingController.getShipping !== "function") {
  throw new TypeError(
    "[SJR CROWNIA] productShippingController.getShipping must be a function."
  );
}

/* =========================================================
   UUID
========================================================= */

const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const UUID_LENGTH = 36;

/* =========================================================
   LIMITS
========================================================= */

const SHIPPING_CHARGE_LIMITS = {
  min: 0,
  max: 9999999999.99,
  decimalPlaces: 2,
};

const STRING_LIMITS = {
  deliveryInformation: { min: 2, max: 5000 },
  shippingMethod: { min: 2, max: 100 },
  shippingFrom: { min: 2, max: 180 },
  earliestDelivery: { min: 10, max: 10 },
  maximumDelivery: { min: 10, max: 10 },
  packageType: { min: 2, max: 60 },
  shippingRestrictions: { min: 2, max: 5000 },
};

const NUMERIC_LIMITS = {
  weight: { min: 0.001, max: 100000 },
  length: { min: 0.1, max: 100000 },
  width: { min: 0.1, max: 100000 },
  height: { min: 0.1, max: 100000 },
};

const SHIPPING_REGIONS_LIMITS = {
  maxItems: 100,
  itemMin: 2,
  itemMax: 100,
};

/* =========================================================
   ALLOWED FIELDS
========================================================= */

const ALLOWED_SHIPPING_FIELDS = new Set([
  "shippingCharge",
  "freeShipping",
  "shippingAvailable",
  "codAvailable",
  "autoIncreaseShipDate",
  "deliveryInformation",
  "shippingMethod",
  "shippingFrom",
  "earliestDelivery",
  "maximumDelivery",
  "weight",
  "length",
  "width",
  "height",
  "packageType",
  "shippingRegions",
  "shippingRestrictions",
]);

/* =========================================================
   DEFAULTS
========================================================= */

const DEFAULTS = {
  freeShipping: false,
  shippingAvailable: true,
  codAvailable: false,
  autoIncreaseShipDate: false,
};

/* =========================================================
   HELPERS
========================================================= */

function isPlainObject(value) {
  if (value === null || typeof value !== "object") return false;
  if (Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function hasOwn(object, key) {
  return Object.prototype.hasOwnProperty.call(object, key);
}

function isProvided(value) {
  return value !== undefined && value !== null;
}

function hasValue(value) {
  if (!isProvided(value)) return false;
  if (typeof value === "string") return value.trim().length > 0;
  return true;
}

function isStrictNumber(value) {
  return typeof value === "number" && Number.isFinite(value);
}

function countDecimalPlaces(value) {
  if (!Number.isFinite(value)) return 0;
  const text = String(value);
  if (!text.includes(".")) return 0;
  return text.split(".")[1].length;
}

/* =========================================================
   ERROR HELPER
========================================================= */

function createValidationError(
  message,
  code = "PRODUCT_SHIPPING_VALIDATION_ERROR",
  field = "body",
  statusCode = 422
) {
  const error = new Error(message);
  error.code = code;
  error.statusCode = statusCode;
  error.status = statusCode;
  error.field = field;
  return error;
}

/* =========================================================
   PRODUCT ID VALIDATION
========================================================= */

function validateProductId(req, res, next) {
  const productId = req.params?.productId;

  if (typeof productId !== "string" || productId.trim().length === 0) {
    return next(
      createValidationError(
        "Product ID is required.",
        "PRODUCT_ID_REQUIRED",
        "productId",
        400
      )
    );
  }

  const normalized = productId.trim();

  if (normalized.length !== UUID_LENGTH) {
    return next(
      createValidationError(
        `Product ID must contain exactly ${UUID_LENGTH} characters.`,
        "PRODUCT_ID_LENGTH",
        "productId",
        400
      )
    );
  }

  if (!UUID_V4_REGEX.test(normalized)) {
    return next(
      createValidationError(
        "Product ID must be a valid UUID v4.",
        "PRODUCT_ID_INVALID",
        "productId",
        400
      )
    );
  }

  req.params.productId = normalized.toLowerCase();
  return next();
}

/* =========================================================
   BODY VALIDATION
========================================================= */

function validateShippingBody(req, res, next) {
  if (req.body === undefined || req.body === null) {
    return next(
      createValidationError(
        "Shipping body is required.",
        "SHIPPING_BODY_REQUIRED"
      )
    );
  }

  if (!isPlainObject(req.body)) {
    return next(
      createValidationError(
        "Shipping body must be a plain object.",
        "SHIPPING_BODY_TYPE"
      )
    );
  }

  if (Object.keys(req.body).length === 0) {
    return next(
      createValidationError(
        "Shipping body cannot be empty.",
        "SHIPPING_BODY_EMPTY"
      )
    );
  }

  return next();
}

/* =========================================================
   CLIENT SELLER ID PROTECTION
========================================================= */

function rejectClientSellerId(req, res, next) {
  for (const src of [req.body, req.params, req.query]) {
    if (hasOwn(src || {}, "sellerId")) {
      return next(
        createValidationError(
          "sellerId must not be supplied by the client.",
          "CLIENT_SELLER_ID_FORBIDDEN",
          "sellerId"
        )
      );
    }
  }
  return next();
}

/* =========================================================
   CLIENT PRODUCT ID PROTECTION
========================================================= */

function rejectClientProductId(req, res, next) {
  if (hasOwn(req.body || {}, "productId")) {
    return next(
      createValidationError(
        "productId must not be supplied in the shipping body. Use the route parameter.",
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
  const unknownFields = Object.keys(req.body || {}).filter(
    (field) => !ALLOWED_SHIPPING_FIELDS.has(field)
  );

  if (unknownFields.length > 0) {
    const error = createValidationError(
      "Shipping contains unsupported fields.",
      "SHIPPING_UNKNOWN_FIELD"
    );

    error.details = unknownFields.map((field) => ({
      field,
      message: `${field} is not allowed in shipping payload.`,
      code: "UNSUPPORTED_FIELD",
    }));

    return next(error);
  }

  return next();
}

/* =========================================================
   BOOLEAN VALIDATION + DEFAULTS
========================================================= */

function validateBooleanFields(req, res, next) {
  const booleanFields = [
    "freeShipping",
    "shippingAvailable",
    "codAvailable",
    "autoIncreaseShipDate",
  ];

  for (const field of booleanFields) {
    if (!hasOwn(req.body, field)) continue;
    if (typeof req.body[field] !== "boolean") {
      return next(
        createValidationError(
          `${field} must be a boolean.`,
          "SHIPPING_BOOLEAN_INVALID",
          field
        )
      );
    }
  }

  if (!hasOwn(req.body, "freeShipping")) {
    req.body.freeShipping = DEFAULTS.freeShipping;
  }
  if (!hasOwn(req.body, "shippingAvailable")) {
    req.body.shippingAvailable = DEFAULTS.shippingAvailable;
  }
  if (!hasOwn(req.body, "codAvailable")) {
    req.body.codAvailable = DEFAULTS.codAvailable;
  }
  if (!hasOwn(req.body, "autoIncreaseShipDate")) {
    req.body.autoIncreaseShipDate = DEFAULTS.autoIncreaseShipDate;
  }

  return next();
}

/* =========================================================
   SHIPPING CHARGE
========================================================= */

function validateShippingCharge(req, res, next) {
  const value = req.body.shippingCharge;

  if (!hasValue(value)) {
    return next(
      createValidationError(
        "shippingCharge is required.",
        "SHIPPING_CHARGE_REQUIRED",
        "shippingCharge"
      )
    );
  }

  if (!isStrictNumber(value)) {
    return next(
      createValidationError(
        "shippingCharge must be a finite number. Numeric strings are not allowed.",
        "SHIPPING_CHARGE_INVALID",
        "shippingCharge"
      )
    );
  }

  if (value < SHIPPING_CHARGE_LIMITS.min) {
    return next(
      createValidationError(
        `shippingCharge must be at least ${SHIPPING_CHARGE_LIMITS.min}.`,
        "SHIPPING_CHARGE_MIN",
        "shippingCharge"
      )
    );
  }

  if (value > SHIPPING_CHARGE_LIMITS.max) {
    return next(
      createValidationError(
        `shippingCharge must not exceed ${SHIPPING_CHARGE_LIMITS.max}.`,
        "SHIPPING_CHARGE_MAX",
        "shippingCharge"
      )
    );
  }

  if (countDecimalPlaces(value) > SHIPPING_CHARGE_LIMITS.decimalPlaces) {
    return next(
      createValidationError(
        `shippingCharge must have at most ${SHIPPING_CHARGE_LIMITS.decimalPlaces} decimal places.`,
        "SHIPPING_CHARGE_DECIMAL_PLACES",
        "shippingCharge"
      )
    );
  }

  return next();
}

/* =========================================================
   STRING FIELD VALIDATOR
========================================================= */

function validateStringField(req, res, next, field, limits) {
  const value = req.body[field];

  if (!isProvided(value)) return next();

  if (typeof value !== "string") {
    return next(
      createValidationError(
        `${field} must be a string.`,
        "SHIPPING_FIELD_TYPE",
        field
      )
    );
  }

  const trimmed = value.trim();

  if (trimmed.length === 0) {
    return next(
      createValidationError(
        `${field} cannot be empty.`,
        "SHIPPING_FIELD_EMPTY",
        field
      )
    );
  }

  if (trimmed.length < limits.min) {
    return next(
      createValidationError(
        `${field} must contain at least ${limits.min} characters.`,
        "SHIPPING_FIELD_MIN_LENGTH",
        field
      )
    );
  }

  if (trimmed.length > limits.max) {
    return next(
      createValidationError(
        `${field} must not exceed ${limits.max} characters.`,
        "SHIPPING_FIELD_MAX_LENGTH",
        field
      )
    );
  }

  req.body[field] = trimmed;
  return next();
}

/* =========================================================
   STRING FIELD MIDDLEWARE
========================================================= */

const validateDeliveryInformation = (req, res, next) =>
  validateStringField(req, res, next, "deliveryInformation", STRING_LIMITS.deliveryInformation);

const validateShippingMethod = (req, res, next) =>
  validateStringField(req, res, next, "shippingMethod", STRING_LIMITS.shippingMethod);

const validateShippingFrom = (req, res, next) =>
  validateStringField(req, res, next, "shippingFrom", STRING_LIMITS.shippingFrom);

const validatePackageType = (req, res, next) =>
  validateStringField(req, res, next, "packageType", STRING_LIMITS.packageType);

const validateShippingRestrictions = (req, res, next) =>
  validateStringField(req, res, next, "shippingRestrictions", STRING_LIMITS.shippingRestrictions);

/* =========================================================
   DATE-ONLY VALIDATION
========================================================= */

const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const MIN_YEAR = 1900;
const MAX_YEAR = 9999;

function isStrictDateOnly(value) {
  if (typeof value !== "string") return false;

  const trimmed = value.trim();

  if (trimmed.length !== 10 || !DATE_ONLY_REGEX.test(trimmed)) {
    return false;
  }

  const [year, month, day] = trimmed.split("-").map(Number);

  if (year < MIN_YEAR || year > MAX_YEAR) return false;

  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function validateEarliestDelivery(req, res, next) {
  const value = req.body.earliestDelivery;

  const required =
    req.body.shippingAvailable === true ||
    req.body.autoIncreaseShipDate === true;

  if (required && !hasValue(value)) {
    return next(
      createValidationError(
        "earliestDelivery is required when shippingAvailable or autoIncreaseShipDate is true.",
        "EARLIEST_DELIVERY_REQUIRED",
        "earliestDelivery"
      )
    );
  }

  if (!isProvided(value)) return next();

  if (typeof value !== "string" || !isStrictDateOnly(value.trim())) {
    return next(
      createValidationError(
        "earliestDelivery must be a valid date in YYYY-MM-DD format.",
        "EARLIEST_DELIVERY_FORMAT",
        "earliestDelivery"
      )
    );
  }

  req.body.earliestDelivery = value.trim();
  return next();
}

function validateMaximumDelivery(req, res, next) {
  const value = req.body.maximumDelivery;

  const required =
    req.body.shippingAvailable === true ||
    req.body.autoIncreaseShipDate === true;

  if (required && !hasValue(value)) {
    return next(
      createValidationError(
        "maximumDelivery is required when shippingAvailable or autoIncreaseShipDate is true.",
        "MAXIMUM_DELIVERY_REQUIRED",
        "maximumDelivery"
      )
    );
  }

  if (!isProvided(value)) return next();

  if (typeof value !== "string" || !isStrictDateOnly(value.trim())) {
    return next(
      createValidationError(
        "maximumDelivery must be a valid date in YYYY-MM-DD format.",
        "MAXIMUM_DELIVERY_FORMAT",
        "maximumDelivery"
      )
    );
  }

  req.body.maximumDelivery = value.trim();
  return next();
}

/* =========================================================
   NUMERIC FIELD VALIDATOR
========================================================= */

function makeNumericFieldValidator(
  field,
  limits,
  requiredWhenShippingAvailable = false
) {
  return function numericFieldValidator(req, res, next) {
    const value = req.body[field];

    if (
      !hasValue(value) &&
      requiredWhenShippingAvailable &&
      req.body.shippingAvailable === true
    ) {
      return next(
        createValidationError(
          `${field} is required when shippingAvailable is true.`,
          `${field.toUpperCase()}_REQUIRED`,
          field
        )
      );
    }

    if (!hasValue(value)) return next();

    if (!isStrictNumber(value)) {
      return next(
        createValidationError(
          `${field} must be a finite number. Numeric strings are not allowed.`,
          `SHIPPING_${field.toUpperCase()}_INVALID`,
          field
        )
      );
    }

    if (value < limits.min) {
      return next(
        createValidationError(
          `${field} must be at least ${limits.min}.`,
          `SHIPPING_${field.toUpperCase()}_MIN`,
          field
        )
      );
    }

    if (value > limits.max) {
      return next(
        createValidationError(
          `${field} must not exceed ${limits.max}.`,
          `SHIPPING_${field.toUpperCase()}_MAX`,
          field
        )
      );
    }

    return next();
  };
}

const validateWeight = makeNumericFieldValidator("weight", NUMERIC_LIMITS.weight, true);
const validateLength = makeNumericFieldValidator("length", NUMERIC_LIMITS.length);
const validateWidth = makeNumericFieldValidator("width", NUMERIC_LIMITS.width);
const validateHeight = makeNumericFieldValidator("height", NUMERIC_LIMITS.height);

/* =========================================================
   SHIPPING REGIONS
========================================================= */

function validateShippingRegions(req, res, next) {
  const value = req.body.shippingRegions;

  if (!isProvided(value)) return next();

  if (!Array.isArray(value)) {
    return next(
      createValidationError(
        "shippingRegions must be an array.",
        "SHIPPING_REGIONS_TYPE",
        "shippingRegions"
      )
    );
  }

  if (value.length > SHIPPING_REGIONS_LIMITS.maxItems) {
    return next(
      createValidationError(
        `shippingRegions must not contain more than ${SHIPPING_REGIONS_LIMITS.maxItems} items.`,
        "SHIPPING_REGIONS_MAX_ITEMS",
        "shippingRegions"
      )
    );
  }

  const normalizedRegions = [];
  const seenRegions = new Set();

  for (let index = 0; index < value.length; index += 1) {
    const region = value[index];

    if (typeof region !== "string") {
      return next(
        createValidationError(
          `shippingRegions[${index}] must be a string.`,
          "SHIPPING_REGION_TYPE",
          `shippingRegions[${index}]`
        )
      );
    }

    const trimmed = region.trim();

    if (trimmed.length < SHIPPING_REGIONS_LIMITS.itemMin) {
      return next(
        createValidationError(
          `shippingRegions[${index}] must contain at least ${SHIPPING_REGIONS_LIMITS.itemMin} characters.`,
          "SHIPPING_REGION_MIN",
          `shippingRegions[${index}]`
        )
      );
    }

    if (trimmed.length > SHIPPING_REGIONS_LIMITS.itemMax) {
      return next(
        createValidationError(
          `shippingRegions[${index}] must not exceed ${SHIPPING_REGIONS_LIMITS.itemMax} characters.`,
          "SHIPPING_REGION_MAX",
          `shippingRegions[${index}]`
        )
      );
    }

    const key = trimmed.toLowerCase();

    if (seenRegions.has(key)) {
      return next(
        createValidationError(
          `shippingRegions contains a duplicate region: "${trimmed}".`,
          "SHIPPING_REGION_DUPLICATE",
          `shippingRegions[${index}]`
        )
      );
    }

    seenRegions.add(key);
    normalizedRegions.push(trimmed);
  }

  req.body.shippingRegions = normalizedRegions;
  return next();
}

/* =========================================================
   DELIVERY RANGE
========================================================= */

function toDateTimestamp(value) {
  if (typeof value !== "string" || !isStrictDateOnly(value.trim())) {
    return null;
  }
  const [year, month, day] = value.trim().split("-").map(Number);
  return Date.UTC(year, month - 1, day);
}

function validateDeliveryRange(req, res, next) {
  const earliest = req.body.earliestDelivery;
  const maximum = req.body.maximumDelivery;

  if (typeof earliest !== "string" || typeof maximum !== "string") {
    return next();
  }

  const earliestTs = toDateTimestamp(earliest);
  const maximumTs = toDateTimestamp(maximum);

  if (earliestTs === null || maximumTs === null) return next();

  if (maximumTs < earliestTs) {
    return next(
      createValidationError(
        "maximumDelivery must be greater than or equal to earliestDelivery.",
        "SHIPPING_DELIVERY_RANGE_INVALID",
        "maximumDelivery"
      )
    );
  }

  return next();
}

/* =========================================================
   FREE SHIPPING
========================================================= */

function validateFreeShipping(req, res, next) {
  if (
    req.body.freeShipping === true &&
    req.body.shippingCharge !== undefined &&
    req.body.shippingCharge !== 0
  ) {
    return next(
      createValidationError(
        "shippingCharge must be 0 when freeShipping is true.",
        "FREE_SHIPPING_CHARGE_INVALID",
        "shippingCharge"
      )
    );
  }
  return next();
}

/* =========================================================
   ✅ INJECT SERVER-CONTROLLED FIELDS
   ---------------------------------------------------------
   The central validator expects `productId` in the payload.
   We build a SEPARATE copy that includes it and stash it on
   `req.shippingValidationPayload`.

   `req.body` is left untouched (no productId) so the
   downstream controller does NOT reject it.

   sellerId is NOT injected — it is not part of the shipping
   payload contract.
========================================================= */

function injectServerControlledShippingFields(req, res, next) {
  const payload = isPlainObject(req.body) ? { ...req.body } : {};

  /* Build the validator-facing payload with productId */
  req.shippingValidationPayload = {
    ...payload,
    productId: req.params.productId,
  };

  /* Keep the client-facing body clean (no productId) */
  req.body = payload;

  return next();
}

/* =========================================================
   ✅ CENTRAL SHIPPING VALIDATOR
   ---------------------------------------------------------
   Runs the validator against `req.shippingValidationPayload`
   (which includes productId).

   On success:
     • Stores the validator's normalized output (minus
       productId) on `req.validatedShipping`.
     • Does NOT touch `req.body` — the controller's own
       normalizeShippingPayload will handle it.
========================================================= */

function validateShippingWithCentralValidator(req, res, next) {
  try {
    const payloadForValidation =
      req.shippingValidationPayload || req.body;

    const result = validateShippingPayload(payloadForValidation, {});

    if (result === false) {
      return next(
        createValidationError(
          "Shipping validation failed.",
          "PRODUCT_SHIPPING_VALIDATION_ERROR"
        )
      );
    }

    if (result && result.valid === false) {
      const error = createValidationError(
        "Shipping validation failed.",
        "PRODUCT_SHIPPING_VALIDATION_ERROR"
      );
      error.details = result.errors || {};
      return next(error);
    }

    if (result && result.success === false) {
      const error = createValidationError(
        "Shipping validation failed.",
        "PRODUCT_SHIPPING_VALIDATION_ERROR"
      );
      error.details = result.errors || {};
      return next(error);
    }

    if (
      result &&
      result.errors &&
      typeof result.errors === "object" &&
      Object.keys(result.errors).length > 0
    ) {
      const error = createValidationError(
        "Shipping validation failed.",
        "PRODUCT_SHIPPING_VALIDATION_ERROR"
      );
      error.details = result.errors;
      return next(error);
    }

    /* Extract the validator's cleaned payload (if any) */
    let validated = null;

    if (result && result.normalized && isPlainObject(result.normalized)) {
      validated = { ...result.normalized };
    } else if (result && result.data && isPlainObject(result.data)) {
      validated = { ...result.data };
    }

    if (validated) {
      /* Strip server-only fields the controller forbids */
      delete validated.productId;
      delete validated.sellerId;

      req.validatedShipping = validated;
    } else {
      /* Fall back to the client body (already free of productId) */
      req.validatedShipping = req.body;
    }

    /*
     * ✅ Do NOT overwrite req.body with result.normalized —
     *    it contains productId, which the controller rejects.
     */

    return next();
  } catch (error) {
    if (!error.statusCode && !error.status) {
      error.statusCode = 500;
      error.status = 500;
    }
    return next(error);
  }
}

/* =========================================================
   POST — Create / Update Shipping
========================================================= */

router.post(
  "/:productId/shipping",

  validateProductId,
  validateShippingBody,

  rejectClientSellerId,
  rejectClientProductId,

  validateAllowedFields,

  validateBooleanFields,

  validateShippingCharge,

  validateDeliveryInformation,
  validateShippingMethod,
  validateShippingFrom,

  validateEarliestDelivery,
  validateMaximumDelivery,

  validateWeight,
  validateLength,
  validateWidth,
  validateHeight,

  validatePackageType,
  validateShippingRegions,
  validateShippingRestrictions,

  validateDeliveryRange,
  validateFreeShipping,

  /* ✅ Inject productId only on a separate payload */
  injectServerControlledShippingFields,

  /* Central validator — runs against the injected payload */
  validateShippingWithCentralValidator,

  productShippingController.saveShipping
);

/* =========================================================
   GET
========================================================= */

router.get(
  "/:productId/shipping",
  validateProductId,
  productShippingController.getShipping
);

module.exports = router;