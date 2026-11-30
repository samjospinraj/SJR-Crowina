"use strict";

const express = require("express");
const router = express.Router({ mergeParams: true });

/* =========================================================
   CONTROLLER
========================================================= */
const productRewardController = require(
  "../../../controllers/seller/product/productRewardController"
);

if (
  !productRewardController ||
  typeof productRewardController.saveReward !== "function"
) {
  throw new TypeError(
    "[SJR CROWNIA] productRewardController.saveReward must be a function."
  );
}

/* =========================================================
   CENTRAL VALIDATION MIDDLEWARE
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
   CENTRAL REWARD VALIDATOR
========================================================= */
const rewardValidatorModule = require(
  "../../../validators/seller/product/productRewardValidator"
);

if (
  !rewardValidatorModule ||
  typeof rewardValidatorModule.validateRewardPayload !== "function"
) {
  throw new Error(
    "[SJR CROWNIA] productRewardValidator.validateRewardPayload is required."
  );
}

const validateRewardPayload = rewardValidatorModule.validateRewardPayload;

/* =========================================================
   UUID v4
========================================================= */
const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const UUID_LENGTH = 36;

/* =========================================================
   LIMITS
========================================================= */
const LIMITS = Object.freeze({
  coinsEarned: Object.freeze({
    min: 0,
    max: 1000000000,
  }),

  coinsRequiredToRedeem: Object.freeze({
    min: 0,
    max: 1000000000,
  }),

  maximumCoinsRedeemable: Object.freeze({
    min: 0,
    max: 1000000000,
  }),

  eligibilityRules: Object.freeze({
    min: 2,
    max: 5000,
  }),
});

/* =========================================================
   DEFAULTS
   Mirrors the ProductReward model and the reward validator.
========================================================= */
const DEFAULTS = Object.freeze({
  enabled: false,
  coinsEarned: 0,
  coinsRequiredToRedeem: 0,
  maximumCoinsRedeemable: 0,
});

/* =========================================================
   ALLOWED FIELDS
========================================================= */
const ALLOWED_REWARD_FIELDS = new Set([
  "enabled",
  "coinsEarned",
  "coinsRequiredToRedeem",
  "maximumCoinsRedeemable",
  "eligibilityRules",
]);

/* =========================================================
   HELPERS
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

  return prototype === Object.prototype || prototype === null;
}

function hasOwn(object, key) {
  return Object.prototype.hasOwnProperty.call(object, key);
}

function isProvided(value) {
  return value !== undefined && value !== null;
}

function createValidationError(
  message,
  code = "PRODUCT_REWARD_VALIDATION_ERROR",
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
   BODY STRUCTURE
========================================================= */
function validateRewardBody(req, res, next) {
  if (req.body === undefined) {
    return next(
      createValidationError(
        "Reward body is required.",
        "REWARD_BODY_REQUIRED"
      )
    );
  }

  if (!isPlainObject(req.body)) {
    return next(
      createValidationError(
        "Reward body must be a plain object.",
        "REWARD_BODY_TYPE"
      )
    );
  }

  if (Object.keys(req.body).length === 0) {
    return next(
      createValidationError(
        "Reward body cannot be empty.",
        "REWARD_BODY_EMPTY"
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
        "productId must not be supplied in the reward body.",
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
    (field) => !ALLOWED_REWARD_FIELDS.has(field)
  );

  if (unknownFields.length > 0) {
    const error = createValidationError(
      "Reward contains unsupported fields.",
      "REWARD_UNKNOWN_FIELD"
    );

    error.details = unknownFields.map((field) => ({
      field,
      message: `${field} is not allowed in reward payload.`,
    }));

    return next(error);
  }

  return next();
}

/* =========================================================
   ENABLED
   ---------------------------------------------------------
   ✅ OPTIONAL. Missing values are defaulted to `false` by
      the applier below. If provided, must be a boolean.
========================================================= */
function validateEnabled(req, res, next) {
  if (!hasOwn(req.body, "enabled")) {
    return next();
  }

  if (typeof req.body.enabled !== "boolean") {
    return next(
      createValidationError(
        "enabled must be a boolean.",
        "REWARD_ENABLED_INVALID",
        "enabled"
      )
    );
  }

  return next();
}

/* =========================================================
   COIN FIELD VALIDATOR
   ---------------------------------------------------------
   ✅ OPTIONAL. Missing values are defaulted to 0 by the
      applier below. If provided, must be a strict integer.
========================================================= */
function validateCoinField(req, res, next, field, limits) {
  const value = req.body[field];

  if (!hasOwn(req.body, field)) {
    return next();
  }

  if (value === null) {
    return next(
      createValidationError(
        `${field} cannot be null.`,
        "REWARD_COIN_NULL",
        field
      )
    );
  }

  if (value === "") {
    return next(
      createValidationError(
        `${field} cannot be empty.`,
        "REWARD_COIN_EMPTY",
        field
      )
    );
  }

  if (typeof value !== "number" || !Number.isFinite(value)) {
    return next(
      createValidationError(
        `${field} must be a finite number.`,
        "REWARD_COIN_INVALID",
        field
      )
    );
  }

  if (!Number.isInteger(value)) {
    return next(
      createValidationError(
        `${field} must be an integer.`,
        "REWARD_COIN_INTEGER",
        field
      )
    );
  }

  if (!Number.isSafeInteger(value)) {
    return next(
      createValidationError(
        `${field} must be a safe integer.`,
        "REWARD_COIN_SAFE_INTEGER",
        field
      )
    );
  }

  if (value < limits.min) {
    return next(
      createValidationError(
        `${field} must be at least ${limits.min}.`,
        "REWARD_COIN_MIN",
        field
      )
    );
  }

  if (value > limits.max) {
    return next(
      createValidationError(
        `${field} must not exceed ${limits.max}.`,
        "REWARD_COIN_MAX",
        field
      )
    );
  }

  return next();
}

function validateCoinsEarned(req, res, next) {
  return validateCoinField(
    req,
    res,
    next,
    "coinsEarned",
    LIMITS.coinsEarned
  );
}

function validateCoinsRequiredToRedeem(req, res, next) {
  return validateCoinField(
    req,
    res,
    next,
    "coinsRequiredToRedeem",
    LIMITS.coinsRequiredToRedeem
  );
}

function validateMaximumCoinsRedeemable(req, res, next) {
  return validateCoinField(
    req,
    res,
    next,
    "maximumCoinsRedeemable",
    LIMITS.maximumCoinsRedeemable
  );
}

/* =========================================================
   DEFAULTS APPLIER
   ---------------------------------------------------------
   ✅ Applies the model defaults for any missing fields.
      Runs AFTER field validators so invalid types are still
      rejected, but missing fields are silently defaulted.
========================================================= */
function applyRewardDefaults(req, res, next) {
  if (!hasOwn(req.body, "enabled")) {
    req.body.enabled = DEFAULTS.enabled;
  }

  if (!hasOwn(req.body, "coinsEarned")) {
    req.body.coinsEarned = DEFAULTS.coinsEarned;
  }

  if (!hasOwn(req.body, "coinsRequiredToRedeem")) {
    req.body.coinsRequiredToRedeem = DEFAULTS.coinsRequiredToRedeem;
  }

  if (!hasOwn(req.body, "maximumCoinsRedeemable")) {
    req.body.maximumCoinsRedeemable = DEFAULTS.maximumCoinsRedeemable;
  }

  return next();
}

/* =========================================================
   CROSS-FIELD RELATIONSHIP
   ---------------------------------------------------------
   ✅ Now matches the ProductReward model and validator:

        maximumCoinsRedeemable >= coinsRequiredToRedeem
        (only enforced when both are > 0)
========================================================= */
function validateRewardRelationships(req, res, next) {
  const { coinsRequiredToRedeem, maximumCoinsRedeemable } = req.body;

  if (
    typeof coinsRequiredToRedeem === "number" &&
    typeof maximumCoinsRedeemable === "number" &&
    coinsRequiredToRedeem > 0 &&
    maximumCoinsRedeemable > 0 &&
    maximumCoinsRedeemable < coinsRequiredToRedeem
  ) {
    return next(
      createValidationError(
        "maximumCoinsRedeemable cannot be less than coinsRequiredToRedeem.",
        "REWARD_MAX_REDEEM_LESS_THAN_REQUIRED",
        "maximumCoinsRedeemable"
      )
    );
  }

  return next();
}

/* =========================================================
   ELIGIBILITY RULES
   ---------------------------------------------------------
   ✅ OPTIONAL. Empty strings are converted to null (matching
      the ProductReward model's `normalizeOptionalString`).
========================================================= */
function validateEligibilityRules(req, res, next) {
  const value = req.body.eligibilityRules;

  if (!isProvided(value)) {
    return next();
  }

  if (typeof value !== "string") {
    return next(
      createValidationError(
        "eligibilityRules must be a string.",
        "REWARD_ELIGIBILITY_RULES_TYPE",
        "eligibilityRules"
      )
    );
  }

  const normalized = value.trim();

  /* ✅ Empty string → null (matches model) */
  if (normalized.length === 0) {
    req.body.eligibilityRules = null;
    return next();
  }

  if (normalized.length < LIMITS.eligibilityRules.min) {
    return next(
      createValidationError(
        `eligibilityRules must contain at least ${LIMITS.eligibilityRules.min} characters.`,
        "REWARD_ELIGIBILITY_RULES_MIN",
        "eligibilityRules"
      )
    );
  }

  if (normalized.length > LIMITS.eligibilityRules.max) {
    return next(
      createValidationError(
        `eligibilityRules must not exceed ${LIMITS.eligibilityRules.max} characters.`,
        "REWARD_ELIGIBILITY_RULES_MAX",
        "eligibilityRules"
      )
    );
  }

  req.body.eligibilityRules = normalized;

  return next();
}

/* =========================================================
   CENTRAL VALIDATOR
   ---------------------------------------------------------
   ✅ The validator's options object only recognizes
      `requiredFields`. Passing `required` / `allowEmpty` /
      `productId` is a no-op.
========================================================= */
function validateRewardWithCentralValidator(req, res, next) {
  try {
    const result = validateRewardPayload(req.body, {});

    if (result === false) {
      const error = createValidationError(
        "Reward validation failed.",
        "PRODUCT_REWARD_VALIDATION_ERROR"
      );

      error.details = { body: "Reward validation failed." };

      return next(error);
    }

    if (
      result &&
      typeof result === "object" &&
      (result.valid === false || result.success === false)
    ) {
      const error = createValidationError(
        "Reward validation failed.",
        "PRODUCT_REWARD_VALIDATION_ERROR"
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
        "Reward validation failed.",
        "PRODUCT_REWARD_VALIDATION_ERROR"
      );

      error.details = result.errors;

      return next(error);
    }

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

    req.validatedReward = req.body;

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
   POST /:productId/reward
========================================================= */
router.post(
  "/:productId/reward",

  validateProductId,
  validateRewardBody,

  rejectClientSellerId,
  rejectClientProductId,
  validateAllowedFields,

  /* Field-level validation — each is optional now */
  validateEnabled,
  validateCoinsEarned,
  validateCoinsRequiredToRedeem,
  validateMaximumCoinsRedeemable,
  validateEligibilityRules,

  /* ✅ Apply model defaults for missing fields */
  applyRewardDefaults,

  /* Cross-field rules (now correct) */
  validateRewardRelationships,

  /* Central validator */
  validateRewardWithCentralValidator,

  productRewardController.saveReward
);

/* =========================================================
   GET /:productId/reward
========================================================= */
router.get(
  "/:productId/reward",
  validateProductId,
  productRewardController.getReward
);

/* =========================================================
   DELETE /:productId/reward
========================================================= */
router.delete(
  "/:productId/reward",
  validateProductId,
  productRewardController.deleteReward
);

module.exports = router;