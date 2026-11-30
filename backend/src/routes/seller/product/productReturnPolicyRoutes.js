"use strict";

const express = require("express");
const router = express.Router({ mergeParams: true });

/* =========================================================
   CONTROLLER
========================================================= */
const productReturnPolicyController = require(
  "../../../controllers/seller/product/productReturnPolicyController"
);

if (
  !productReturnPolicyController ||
  typeof productReturnPolicyController.saveReturnPolicy !== "function"
) {
  throw new TypeError(
    "[SJR CROWNIA] productReturnPolicyController.saveReturnPolicy must be a function."
  );
}

/* =========================================================
   GENERIC VALIDATION MIDDLEWARE
========================================================= */
const validatePayload = require(
  "../../../middleware/seller/validatePayload"
);

if (typeof validatePayload !== "function") {
  throw new TypeError(
    "[SJR CROWNIA] seller validatePayload middleware must be a function."
  );
}

/* =========================================================
   CENTRAL VALIDATOR
========================================================= */
const returnValidatorModule = require(
  "../../../validators/seller/product/productReturnPolicyValidator"
);

if (
  !returnValidatorModule ||
  typeof returnValidatorModule.validateReturnPayload !== "function"
) {
  throw new Error(
    "[SJR CROWNIA] productReturnPolicyValidator.validateReturnPayload is required."
  );
}

const validateReturnPayload = returnValidatorModule.validateReturnPayload;

/* =========================================================
   UUID v4
========================================================= */
const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const UUID_LENGTH = 36;

/* =========================================================
   LIMITS
   ---------------------------------------------------------
   ✅ `returnUntil` was removed along with the field itself.
========================================================= */
const LIMITS = Object.freeze({
  cancellationPolicy: Object.freeze({ min: 2, max: 5000 }),
  returnPolicy: Object.freeze({ min: 2, max: 5000 }),
  returnConditions: Object.freeze({ min: 2, max: 5000 }),
  refundMethod: Object.freeze({ min: 2, max: 100 }),
  returnWindow: Object.freeze({ min: 1, max: 365 }),
  nonReturnableConditions: Object.freeze({ min: 2, max: 5000 }),
  refundProcessingTime: Object.freeze({ min: 2, max: 100 }),
});

/* =========================================================
   DEFAULTS
========================================================= */
const DEFAULTS = Object.freeze({
  cancellationAvailable: true,
  returnable: false,
  replacementAvailable: false,
  refundAvailable: false,
});

/* =========================================================
   ALLOWED FIELDS
   ---------------------------------------------------------
   ✅ `returnUntil` is intentionally NOT listed.

      `returnUntil` is an order-scoped derived date, not a
      product-scoped policy field. It is computed at order
      delivery as:

          returnUntil = deliveredAt + returnWindow days

      and stored on the OrderItem, not on the product
      return policy.
========================================================= */
const ALLOWED_RETURN_FIELDS = new Set([
  "cancellationAvailable",
  "cancellationPolicy",
  "returnable",
  "returnPolicy",
  "returnConditions",
  "refundMethod",
  "replacementAvailable",
  "refundAvailable",
  "returnWindow",
  "nonReturnableConditions",
  "refundProcessingTime",
]);

/* =========================================================
   HELPERS
========================================================= */
function isPlainObject(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }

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
  if (!isProvided(value)) {
    return false;
  }

  if (typeof value === "string") {
    return value.trim().length > 0;
  }

  return true;
}

function createValidationError(
  message,
  code = "PRODUCT_RETURN_POLICY_VALIDATION_ERROR",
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
   BODY VALIDATION
========================================================= */
function validateReturnPolicyBody(req, res, next) {
  if (req.body === undefined) {
    return next(
      createValidationError(
        "Return policy body is required.",
        "RETURN_POLICY_BODY_REQUIRED"
      )
    );
  }

  if (!isPlainObject(req.body)) {
    return next(
      createValidationError(
        "Return policy body must be a plain object.",
        "RETURN_POLICY_BODY_TYPE"
      )
    );
  }

  if (Object.keys(req.body).length === 0) {
    return next(
      createValidationError(
        "Return policy body cannot be empty.",
        "RETURN_POLICY_BODY_EMPTY"
      )
    );
  }

  return next();
}

/* =========================================================
   sellerId MUST NEVER COME FROM CLIENT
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
   productId MUST COME FROM ROUTE
========================================================= */
function rejectClientProductId(req, res, next) {
  if (hasOwn(req.body || {}, "productId")) {
    return next(
      createValidationError(
        "productId must not be supplied in the return policy body.",
        "CLIENT_PRODUCT_ID_FORBIDDEN",
        "productId"
      )
    );
  }

  return next();
}

/* =========================================================
   ✅ UNWRAP returnPolicy WRAPPER
========================================================= */
function unwrapReturnPolicyBody(req, res, next) {
  if (
    isPlainObject(req.body) &&
    hasOwn(req.body, "returnPolicy") &&
    isPlainObject(req.body.returnPolicy)
  ) {
    const topLevelKeys = Object.keys(req.body);

    if (topLevelKeys.length !== 1) {
      return next(
        createValidationError(
          "When using the returnPolicy wrapper, it must be the only top-level field.",
          "INVALID_RETURN_POLICY_WRAPPER",
          "returnPolicy"
        )
      );
    }

    if (Object.keys(req.body.returnPolicy).length === 0) {
      return next(
        createValidationError(
          "Return policy data cannot be empty.",
          "EMPTY_RETURN_POLICY",
          "returnPolicy"
        )
      );
    }

    req.body = { ...req.body.returnPolicy };
  }

  return next();
}

/* =========================================================
   UNKNOWN FIELD PROTECTION
========================================================= */
function validateAllowedFields(req, res, next) {
  const body = req.body || {};

  const unknownFields = Object.keys(body).filter(
    (field) => !ALLOWED_RETURN_FIELDS.has(field)
  );

  if (unknownFields.length > 0) {
    const error = createValidationError(
      "Return policy contains unsupported fields.",
      "RETURN_POLICY_UNKNOWN_FIELD"
    );

    error.details = unknownFields.map((field) => ({
      field,
      message: `${field} is not allowed in return policy payload.`,
    }));

    return next(error);
  }

  return next();
}

/* =========================================================
   BOOLEAN FIELDS + DEFAULTS
========================================================= */
function validateBooleanFields(req, res, next) {
  const booleanFields = [
    "cancellationAvailable",
    "returnable",
    "replacementAvailable",
    "refundAvailable",
  ];

  for (const field of booleanFields) {
    if (!hasOwn(req.body, field)) {
      continue;
    }

    if (typeof req.body[field] !== "boolean") {
      return next(
        createValidationError(
          `${field} must be a boolean.`,
          "RETURN_POLICY_BOOLEAN_INVALID",
          field
        )
      );
    }
  }

  if (!hasOwn(req.body, "cancellationAvailable")) {
    req.body.cancellationAvailable = DEFAULTS.cancellationAvailable;
  }

  if (!hasOwn(req.body, "returnable")) {
    req.body.returnable = DEFAULTS.returnable;
  }

  if (!hasOwn(req.body, "replacementAvailable")) {
    req.body.replacementAvailable = DEFAULTS.replacementAvailable;
  }

  if (!hasOwn(req.body, "refundAvailable")) {
    req.body.refundAvailable = DEFAULTS.refundAvailable;
  }

  return next();
}

/* =========================================================
   CONDITIONAL REQUIRED FIELDS
   ---------------------------------------------------------
   ✅ `returnUntil` removed from the required list.
========================================================= */
function validateConditionalRequiredFields(req, res, next) {
  const body = req.body;
  const missing = [];

  if (body.cancellationAvailable === true) {
    if (!hasValue(body.cancellationPolicy)) {
      missing.push({
        field: "cancellationPolicy",
        required: true,
        message:
          "cancellationPolicy is required when cancellationAvailable is true.",
      });
    }
  }

  if (body.returnable === true) {
    const requiredReturnFields = [
      "returnPolicy",
      "returnConditions",
      "refundMethod",
      "returnWindow",
    ];

    for (const field of requiredReturnFields) {
      if (!hasValue(body[field])) {
        missing.push({
          field,
          required: true,
          message: `${field} is required when returnable is true.`,
        });
      }
    }
  }

  if (body.refundAvailable === true) {
    if (!hasValue(body.refundProcessingTime)) {
      missing.push({
        field: "refundProcessingTime",
        required: true,
        message:
          "refundProcessingTime is required when refundAvailable is true.",
      });
    }
  }

  if (
    body.replacementAvailable === true &&
    body.returnable !== true
  ) {
    return next(
      createValidationError(
        "replacementAvailable can be true only when returnable is true.",
        "RETURN_POLICY_REPLACEMENT_REQUIRES_RETURNABLE",
        "replacementAvailable"
      )
    );
  }

  if (missing.length > 0) {
    const error = createValidationError(
      "Required return policy fields are missing.",
      "RETURN_POLICY_REQUIRED_FIELDS_MISSING"
    );

    error.details = missing;

    return next(error);
  }

  return next();
}

/* =========================================================
   GENERIC STRING VALIDATOR
========================================================= */
function validateStringField(req, res, next, field, limits) {
  const value = req.body[field];

  if (!isProvided(value)) {
    return next();
  }

  if (typeof value !== "string") {
    return next(
      createValidationError(
        `${field} must be a string.`,
        "RETURN_POLICY_FIELD_TYPE",
        field
      )
    );
  }

  const trimmed = value.trim();

  if (trimmed.length === 0) {
    return next(
      createValidationError(
        `${field} cannot be empty.`,
        "RETURN_POLICY_FIELD_EMPTY",
        field
      )
    );
  }

  if (trimmed.length < limits.min) {
    return next(
      createValidationError(
        `${field} must contain at least ${limits.min} characters.`,
        "RETURN_POLICY_FIELD_MIN_LENGTH",
        field
      )
    );
  }

  if (trimmed.length > limits.max) {
    return next(
      createValidationError(
        `${field} must not exceed ${limits.max} characters.`,
        "RETURN_POLICY_FIELD_MAX_LENGTH",
        field
      )
    );
  }

  req.body[field] = trimmed;

  return next();
}

/* =========================================================
   TEXT FIELD VALIDATORS
========================================================= */
const validateCancellationPolicy = (req, res, next) =>
  validateStringField(
    req,
    res,
    next,
    "cancellationPolicy",
    LIMITS.cancellationPolicy
  );

const validateReturnPolicyText = (req, res, next) =>
  validateStringField(
    req,
    res,
    next,
    "returnPolicy",
    LIMITS.returnPolicy
  );

const validateReturnConditions = (req, res, next) =>
  validateStringField(
    req,
    res,
    next,
    "returnConditions",
    LIMITS.returnConditions
  );

const validateRefundMethod = (req, res, next) =>
  validateStringField(req, res, next, "refundMethod", LIMITS.refundMethod);

const validateNonReturnableConditions = (req, res, next) =>
  validateStringField(
    req,
    res,
    next,
    "nonReturnableConditions",
    LIMITS.nonReturnableConditions
  );

const validateRefundProcessingTime = (req, res, next) =>
  validateStringField(
    req,
    res,
    next,
    "refundProcessingTime",
    LIMITS.refundProcessingTime
  );

/* =========================================================
   validateReturnUntil / isValidDateOnly — REMOVED
   ---------------------------------------------------------
   `returnUntil` is no longer part of the product-policy
   contract. The absolute return date is computed at order
   delivery time from `returnWindow`.
========================================================= */

/* =========================================================
   returnWindow
========================================================= */
function validateReturnWindow(req, res, next) {
  const value = req.body.returnWindow;

  if (!isProvided(value)) {
    return next();
  }

  if (value === "") {
    return next(
      createValidationError(
        "returnWindow cannot be empty.",
        "RETURN_WINDOW_EMPTY",
        "returnWindow"
      )
    );
  }

  if (typeof value !== "number" || !Number.isFinite(value)) {
    return next(
      createValidationError(
        "returnWindow must be a finite number.",
        "RETURN_WINDOW_INVALID",
        "returnWindow"
      )
    );
  }

  if (!Number.isInteger(value)) {
    return next(
      createValidationError(
        "returnWindow must be an integer.",
        "RETURN_WINDOW_INTEGER",
        "returnWindow"
      )
    );
  }

  if (value < LIMITS.returnWindow.min) {
    return next(
      createValidationError(
        `returnWindow must be at least ${LIMITS.returnWindow.min} day.`,
        "RETURN_WINDOW_MIN",
        "returnWindow"
      )
    );
  }

  if (value > LIMITS.returnWindow.max) {
    return next(
      createValidationError(
        `returnWindow must not exceed ${LIMITS.returnWindow.max} days.`,
        "RETURN_WINDOW_MAX",
        "returnWindow"
      )
    );
  }

  return next();
}

/* =========================================================
   CENTRAL VALIDATOR
   ---------------------------------------------------------
   ✅ We do NOT overwrite req.body with the validator's
      normalized output. The controller owns normalization.
========================================================= */
function validateReturnWithCentralValidator(req, res, next) {
  try {
    const result = validateReturnPayload(req.body, {});

    if (result === false) {
      const error = createValidationError(
        "Return policy validation failed.",
        "PRODUCT_RETURN_POLICY_VALIDATION_ERROR"
      );

      error.details = { body: "Return policy validation failed." };

      return next(error);
    }

    if (
      result &&
      typeof result === "object" &&
      (result.valid === false || result.success === false)
    ) {
      const error = createValidationError(
        "Return policy validation failed.",
        "PRODUCT_RETURN_POLICY_VALIDATION_ERROR"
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
        "Return policy validation failed.",
        "PRODUCT_RETURN_POLICY_VALIDATION_ERROR"
      );

      error.details = result.errors;

      return next(error);
    }

    /*
     * ✅ Do NOT overwrite req.body — the controller re-normalizes
     *    the original string-based payload itself. Stash the
     *    validator's cleaned output for reference only.
     */
    if (
      result &&
      typeof result === "object" &&
      isPlainObject(result.normalized)
    ) {
      req.validatedReturnPolicy = result.normalized;
    } else if (
      result &&
      typeof result === "object" &&
      isPlainObject(result.data)
    ) {
      req.validatedReturnPolicy = result.data;
    } else {
      req.validatedReturnPolicy = req.body;
    }

    return next();
  } catch (error) {
    if (!error.statusCode && !error.status) {
      error.statusCode = 400;
      error.status = 400;
    }
    return next(error);
  }
}

/* =========================================================
   CREATE RETURN POLICY
   ---------------------------------------------------------
   ✅ `validateReturnUntil` removed from the chain.
========================================================= */
router.post(
  "/:productId/return-policy",

  validateProductId,
  validateReturnPolicyBody,

  unwrapReturnPolicyBody,

  rejectClientSellerId,
  rejectClientProductId,
  validateAllowedFields,

  validateBooleanFields,
  validateConditionalRequiredFields,

  validateCancellationPolicy,
  validateReturnPolicyText,
  validateReturnConditions,
  validateRefundMethod,
  validateNonReturnableConditions,
  validateRefundProcessingTime,

  validateReturnWindow,

  validateReturnWithCentralValidator,

  productReturnPolicyController.saveReturnPolicy
);

/* =========================================================
   GET RETURN POLICY
========================================================= */
router.get(
  "/:productId/return-policy",
  validateProductId,
  productReturnPolicyController.getReturnPolicy
);

/* =========================================================
   DELETE RETURN POLICY
========================================================= */
router.delete(
  "/:productId/return-policy",
  validateProductId,
  productReturnPolicyController.deleteReturnPolicy
);

/* =========================================================
   EXPORT
========================================================= */
module.exports = router;