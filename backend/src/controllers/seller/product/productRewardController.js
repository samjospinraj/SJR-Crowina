"use strict";

/* =========================================================
   SJR CROWNIA
   PRODUCT REWARD CONTROLLER

   FILE:
   controllers/seller/product/productRewardController.js

   PURPOSE
   ---------------------------------------------------------
   • Create / update product reward settings
   • Get product reward settings
   • Delete product reward settings
   • Validate authenticated seller
   • Validate product UUID v4
   • Validate product ownership
   • Strict required (*) validation
   • Strict boolean validation
   • Strict integer validation
   • Minimum / maximum limits
   • Prevent client ownership override
   • Reject unknown/protected fields
   • Support nested and flat reward payload
   • Central validator integration
   • Business-rule validation
   • Use centralized child-service upsert
   • Handle Sequelize errors safely

   ✅ FIXES
   ---------------------------------------------------------
   • upsertOne is now called with its object-argument
     signature.
   • The cross-field rule now matches the model:
     maximumCoinsRedeemable >= coinsRequiredToRedeem.
   • REQUIRED_FIELDS no longer forces the coin fields.
     The model and validator supply defaults for
     enabled / coinsEarned / coinsRequiredToRedeem /
     maximumCoinsRedeemable.
   • validateWithCentralValidator no longer passes options
     the validator ignores.
   • Empty-string eligibilityRules is normalized to null
     instead of being rejected — matching the model.
   ========================================================= */

const { isUUID } = require("validator");

const Product = require("../../../models/seller/product/Product");
const ProductReward = require("../../../models/seller/product/ProductReward");

const {
  upsertOne,
} = require("../../../services/seller/product/productChildService");

const {
  validateRewardPayload,
} = require("../../../validators/seller/product/productRewardValidator");

/* =========================================================
   CONSTANTS
   ========================================================= */

const MIN_COINS = 0;
const MAX_COINS = 1000000000;

const ELIGIBILITY_RULES_MIN = 2;
const ELIGIBILITY_RULES_MAX = 5000;

/**
 * Required reward fields.
 *
 * ✅ No longer forces the coin fields — the model supplies
 *    defaults (`enabled: false`, `0` for every coin field).
 *    A caller who only wants to disable an existing reward
 *    can send `{ enabled: false }`.
 */
const REQUIRED_FIELDS = [];

/**
 * Fields accepted from the frontend.
 */
const ALLOWED_FIELDS = new Set([
  "enabled",
  "coinsEarned",
  "coinsRequiredToRedeem",
  "maximumCoinsRedeemable",
  "eligibilityRules",
]);

/**
 * Fields the frontend must NEVER control.
 */
const PROTECTED_FIELDS = new Set([
  "id",
  "rewardId",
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
    req.seller?.id ||
    req.seller?.sellerId ||
    req.user?.id ||
    req.user?.sellerId ||
    req.auth?.id ||
    req.auth?.sellerId ||
    null
  );
};

/* =========================================================
   PLAIN OBJECT CHECK
   ========================================================= */

const isPlainObject = (value) => {
  if (value === null || typeof value !== "object") {
    return false;
  }

  if (Array.isArray(value)) {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);

  return prototype === Object.prototype || prototype === null;
};

/* =========================================================
   EMPTY OBJECT CHECK
   ========================================================= */

const isEmptyObject = (value) => {
  return isPlainObject(value) && Object.keys(value).length === 0;
};

/* =========================================================
   FIELD PRESENCE
   ========================================================= */

const hasOwn = (object, field) => {
  return Object.prototype.hasOwnProperty.call(object, field);
};

/* =========================================================
   CREATE VALIDATION ERROR
   ========================================================= */

const createValidationError = (
  message,
  code = "PRODUCT_REWARD_VALIDATION_ERROR",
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

/* =========================================================
   SELLER AUTHENTICATION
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

/* =========================================================
   PRODUCT ID VALIDATION
   ========================================================= */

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

/* =========================================================
   PRODUCT OWNERSHIP
   ========================================================= */

const assertProductOwnership = async (productId, sellerId) => {
  const product = await Product.findOne({
    where: {
      id: productId,
      sellerId,
    },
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
   VALIDATE PAYLOAD OBJECT
   ========================================================= */

const validateRewardObject = (reward) => {
  if (!isPlainObject(reward)) {
    throw createValidationError(
      "Reward data must be a valid object.",
      "INVALID_REWARD_BODY"
    );
  }

  if (isEmptyObject(reward)) {
    throw createValidationError(
      "Reward data cannot be empty.",
      "EMPTY_REWARD_BODY"
    );
  }
};

/* =========================================================
   ALLOWED / PROTECTED FIELD VALIDATION
   ========================================================= */

const validateRewardFields = (reward) => {
  const keys = Object.keys(reward);

  for (const field of keys) {
    if (PROTECTED_FIELDS.has(field)) {
      throw createValidationError(
        `${field} cannot be provided by the client.`,
        "PROTECTED_REWARD_FIELD",
        { field }
      );
    }

    if (!ALLOWED_FIELDS.has(field)) {
      throw createValidationError(
        `Unknown reward field: ${field}.`,
        "UNKNOWN_REWARD_FIELD",
        {
          field,
          allowedFields: Array.from(ALLOWED_FIELDS),
        }
      );
    }
  }
};

/* =========================================================
   REQUIRED FIELD VALIDATION
   ---------------------------------------------------------
   ✅ Respects the caller-supplied `requiredFields` option.
      The default list is empty because the model supplies
      defaults for every field.
   ========================================================= */

const validateRequiredRewardFields = (reward, requiredFields = REQUIRED_FIELDS) => {
  const missingFields = [];

  for (const field of requiredFields) {
    if (!hasOwn(reward, field)) {
      missingFields.push(field);
      continue;
    }

    const value = reward[field];

    if (value === undefined || value === null) {
      missingFields.push(field);
      continue;
    }

    /* Empty string is only meaningful for string fields */
    if (typeof value === "string" && value.trim() === "") {
      /* eligibilityRules accepts empty string (converted to null) */
      if (field !== "eligibilityRules") {
        missingFields.push(field);
      }
    }
  }

  if (missingFields.length > 0) {
    throw createValidationError(
      "Required reward fields are missing.",
      "REWARD_REQUIRED_FIELDS_MISSING",
      {
        requiredFields,
        missingFields,
      }
    );
  }
};

/* =========================================================
   STRICT BOOLEAN
   ========================================================= */

const normalizeBoolean = (value, field) => {
  if (typeof value !== "boolean") {
    throw createValidationError(
      `${field} must be a boolean value: true or false.`,
      "INVALID_REWARD_BOOLEAN",
      {
        field,
        expected: "boolean",
        actual: typeof value,
      }
    );
  }

  return value;
};

/* =========================================================
   STRICT INTEGER
   ========================================================= */

const normalizeInteger = (
  value,
  field,
  { min = MIN_COINS, max = MAX_COINS } = {}
) => {
  if (typeof value !== "number") {
    throw createValidationError(
      `${field} must be a number.`,
      "INVALID_REWARD_INTEGER_TYPE",
      {
        field,
        expected: "number",
        actual: typeof value,
      }
    );
  }

  if (!Number.isFinite(value)) {
    throw createValidationError(
      `${field} must be a finite number.`,
      "INVALID_REWARD_INTEGER",
      { field }
    );
  }

  if (!Number.isInteger(value)) {
    throw createValidationError(
      `${field} must be an integer.`,
      "INVALID_REWARD_INTEGER",
      { field }
    );
  }

  if (value < min) {
    throw createValidationError(
      `${field} cannot be less than ${min}.`,
      "REWARD_VALUE_TOO_SMALL",
      { field, min, actual: value }
    );
  }

  if (value > max) {
    throw createValidationError(
      `${field} cannot exceed ${max}.`,
      "REWARD_VALUE_TOO_LARGE",
      { field, max, actual: value }
    );
  }

  return value;
};

/* =========================================================
   ELIGIBILITY RULES VALIDATOR
   ---------------------------------------------------------
   ✅ Empty string is normalized to null instead of being
      rejected, matching the model's `normalizeOptionalString`.
   ========================================================= */

const normalizeEligibilityRules = (value) => {
  if (value === undefined) {
    return undefined;
  }

  if (value === null) {
    return null;
  }

  if (typeof value !== "string") {
    throw createValidationError(
      "eligibilityRules must be a string.",
      "REWARD_ELIGIBILITY_RULES_TYPE"
    );
  }

  const trimmed = value.trim();

  /* ✅ Empty → null (matches model) */
  if (trimmed.length === 0) {
    return null;
  }

  if (trimmed.length < ELIGIBILITY_RULES_MIN) {
    throw createValidationError(
      `eligibilityRules must contain at least ${ELIGIBILITY_RULES_MIN} characters.`,
      "REWARD_ELIGIBILITY_RULES_MIN"
    );
  }

  if (trimmed.length > ELIGIBILITY_RULES_MAX) {
    throw createValidationError(
      `eligibilityRules must not exceed ${ELIGIBILITY_RULES_MAX} characters.`,
      "REWARD_ELIGIBILITY_RULES_MAX"
    );
  }

  return trimmed;
};

/* =========================================================
   NORMALIZE REWARD PAYLOAD
   ---------------------------------------------------------
   Only fields the caller sent are added to `reward`.
   Missing fields are left out so the model's defaults apply.
   ========================================================= */

const normalizeRewardPayload = (payload) => {
  validateRewardObject(payload);
  validateRewardFields(payload);
  validateRequiredRewardFields(payload);

  const reward = {};

  if (hasOwn(payload, "enabled")) {
    reward.enabled = normalizeBoolean(payload.enabled, "enabled");
  }

  if (hasOwn(payload, "coinsEarned")) {
    reward.coinsEarned = normalizeInteger(
      payload.coinsEarned,
      "coinsEarned",
      { min: MIN_COINS, max: MAX_COINS }
    );
  }

  if (hasOwn(payload, "coinsRequiredToRedeem")) {
    reward.coinsRequiredToRedeem = normalizeInteger(
      payload.coinsRequiredToRedeem,
      "coinsRequiredToRedeem",
      { min: MIN_COINS, max: MAX_COINS }
    );
  }

  if (hasOwn(payload, "maximumCoinsRedeemable")) {
    reward.maximumCoinsRedeemable = normalizeInteger(
      payload.maximumCoinsRedeemable,
      "maximumCoinsRedeemable",
      { min: MIN_COINS, max: MAX_COINS }
    );
  }

  if (hasOwn(payload, "eligibilityRules")) {
    reward.eligibilityRules = normalizeEligibilityRules(
      payload.eligibilityRules
    );
  }

  return reward;
};

/* =========================================================
   BUSINESS VALIDATION
   ---------------------------------------------------------
   ✅ Cross-field rule now mirrors the ProductReward model:

        maximumCoinsRedeemable >= coinsRequiredToRedeem
        (only enforced when both are > 0)

        enabled === true → coinsEarned > 0
   ========================================================= */

const validateRewardRules = (reward) => {
  const errors = [];

  const coinsEarned = reward.coinsEarned;
  const coinsRequiredToRedeem = reward.coinsRequiredToRedeem;
  const maximumCoinsRedeemable = reward.maximumCoinsRedeemable;
  const enabled = reward.enabled;

  /* -------------------------------------------------------
     MAXIMUM REDEEMABLE CANNOT BE LESS THAN REQUIRED COINS
     ------------------------------------------------------- */

  if (
    typeof coinsRequiredToRedeem === "number" &&
    typeof maximumCoinsRedeemable === "number" &&
    coinsRequiredToRedeem > 0 &&
    maximumCoinsRedeemable > 0 &&
    maximumCoinsRedeemable < coinsRequiredToRedeem
  ) {
    errors.push({
      field: "maximumCoinsRedeemable",
      message:
        "maximumCoinsRedeemable cannot be less than coinsRequiredToRedeem.",
      code: "MAXIMUM_REDEEMABLE_LESS_THAN_REQUIRED",
      min: coinsRequiredToRedeem,
      actual: maximumCoinsRedeemable,
    });
  }

  /* -------------------------------------------------------
     ENABLED REWARD
     ------------------------------------------------------- */

  if (
    enabled === true &&
    typeof coinsEarned === "number" &&
    coinsEarned <= 0
  ) {
    errors.push({
      field: "coinsEarned",
      message:
        "coinsEarned must be greater than 0 when rewards are enabled.",
      code: "ENABLED_REWARD_REQUIRES_COINS",
      min: 1,
      actual: coinsEarned,
    });
  }

  /* -------------------------------------------------------
     REDEMPTION LOGIC
     ------------------------------------------------------- */

  if (
    typeof maximumCoinsRedeemable === "number" &&
    typeof coinsRequiredToRedeem === "number" &&
    maximumCoinsRedeemable > 0 &&
    coinsRequiredToRedeem <= 0
  ) {
    errors.push({
      field: "coinsRequiredToRedeem",
      message:
        "coinsRequiredToRedeem must be greater than 0 when maximumCoinsRedeemable is greater than 0.",
      code: "REDEMPTION_REQUIRED_COINS_MISSING",
      min: 1,
      actual: coinsRequiredToRedeem,
    });
  }

  return {
    valid: errors.length === 0,
    errors,
  };
};

/* =========================================================
   CENTRAL VALIDATOR
   ---------------------------------------------------------
   ✅ Options argument simplified — the validator only
      recognizes `requiredFields`.
   ========================================================= */

const validateWithCentralValidator = async (reward) => {
  if (typeof validateRewardPayload !== "function") {
    throw createValidationError(
      "Product reward central validator is not configured correctly.",
      "REWARD_VALIDATOR_NOT_CONFIGURED",
      undefined,
      500
    );
  }

  let result;

  try {
    result = await validateRewardPayload(reward, {});
  } catch (error) {
    throw error;
  }

  if (result === false) {
    throw createValidationError(
      "Product reward validation failed.",
      "PRODUCT_REWARD_VALIDATION_ERROR"
    );
  }

  if (
    result &&
    typeof result === "object" &&
    (result.valid === false || result.success === false)
  ) {
    throw createValidationError(
      "Product reward validation failed.",
      "PRODUCT_REWARD_VALIDATION_ERROR",
      result.errors || result.details
    );
  }

  if (
    result &&
    typeof result === "object" &&
    result.errors &&
    typeof result.errors === "object" &&
    Object.keys(result.errors).length > 0
  ) {
    throw createValidationError(
      "Product reward validation failed.",
      "PRODUCT_REWARD_VALIDATION_ERROR",
      result.errors
    );
  }

  return result;
};

/* =========================================================
   EXTRACT REWARD PAYLOAD
   ========================================================= */

const extractRewardPayload = (req) => {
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

  if (
    hasOwn(req.body, "reward") &&
    isPlainObject(req.body.reward)
  ) {
    const topLevelKeys = Object.keys(req.body);

    if (topLevelKeys.length !== 1) {
      throw createValidationError(
        "When using the reward wrapper, no other top-level fields are allowed.",
        "MIXED_REWARD_PAYLOAD"
      );
    }

    return req.body.reward;
  }

  return req.body;
};

/* =========================================================
   ERROR HANDLER
   ========================================================= */

const handleError = (res, error) => {
  console.error("Product Reward Controller Error:", error);

  if (error?.statusCode) {
    return res.status(error.statusCode).json({
      success: false,
      message:
        error.message || "Unable to process product reward.",
      code: error.code || "PRODUCT_REWARD_ERROR",
      ...(error.details ? { details: error.details } : {}),
    });
  }

  if (error?.name === "SequelizeValidationError") {
    return res.status(422).json({
      success: false,
      message: "Product reward validation failed.",
      code: "PRODUCT_REWARD_VALIDATION_ERROR",
      details:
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
      message: "Reward settings already exist for this product.",
      code: "PRODUCT_REWARD_ALREADY_EXISTS",
      details:
        error.errors?.map((item) => ({
          field: item.path,
          message: item.message,
        })) || [],
    });
  }

  if (error?.name === "SequelizeForeignKeyConstraintError") {
    return res.status(409).json({
      success: false,
      message:
        "The product or related seller record does not exist.",
      code: "PRODUCT_REWARD_FOREIGN_KEY_ERROR",
    });
  }

  if (error?.name === "SequelizeDatabaseError") {
    return res.status(500).json({
      success: false,
      message:
        "A database error occurred while processing product rewards.",
      code: "PRODUCT_REWARD_DATABASE_ERROR",
    });
  }

  return res.status(500).json({
    success: false,
    message:
      error?.message || "Unable to process product reward.",
    code: error?.code || "PRODUCT_REWARD_ERROR",
  });
};

/* =========================================================
   SAVE PRODUCT REWARD
   ========================================================= */

exports.saveReward = async (req, res) => {
  try {
    const sellerId = requireSeller(req);
    const productId = validateProductId(req);
    const sourceReward = extractRewardPayload(req);
    const reward = normalizeRewardPayload(sourceReward);

    const validation = validateRewardRules(reward);

    if (!validation.valid) {
      return res.status(422).json({
        success: false,
        message: "Product reward validation failed.",
        code: "PRODUCT_REWARD_VALIDATION_ERROR",
        details: validation.errors,
      });
    }

    await validateWithCentralValidator(reward);
    await assertProductOwnership(productId, sellerId);

    /* ✅ Object-argument call to upsertOne */
    const savedReward = await upsertOne({
      Model: ProductReward,
      productId,
      sellerId,
      data: reward,
    });

    return res.status(200).json({
      success: true,
      message: "Product reward settings saved successfully.",
      code: "PRODUCT_REWARD_SAVED",
      data: {
        reward: savedReward,
      },
    });
  } catch (error) {
    return handleError(res, error);
  }
};

/* =========================================================
   GET PRODUCT REWARD
   ========================================================= */

exports.getReward = async (req, res) => {
  try {
    const sellerId = requireSeller(req);
    const productId = validateProductId(req);

    await assertProductOwnership(productId, sellerId);

    const reward = await ProductReward.findOne({
      where: { productId },
    });

    return res.status(200).json({
      success: true,
      message: "Product reward fetched successfully.",
      code: "PRODUCT_REWARD_FETCHED",
      data: {
        reward: reward || null,
      },
    });
  } catch (error) {
    return handleError(res, error);
  }
};

/* =========================================================
   DELETE PRODUCT REWARD
   ========================================================= */

exports.deleteReward = async (req, res) => {
  try {
    const sellerId = requireSeller(req);
    const productId = validateProductId(req);

    await assertProductOwnership(productId, sellerId);

    const deleted = await ProductReward.destroy({
      where: { productId },
    });

    return res.status(200).json({
      success: true,
      message:
        deleted > 0
          ? "Product reward deleted successfully."
          : "No product reward settings found.",
      code: "PRODUCT_REWARD_DELETED",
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
   EXPORT HELPERS
   ========================================================= */

exports.getSellerId = getSellerId;
exports.isPlainObject = isPlainObject;
exports.validateProductId = validateProductId;
exports.normalizeBoolean = normalizeBoolean;
exports.normalizeInteger = normalizeInteger;
exports.validateRewardFields = validateRewardFields;
exports.validateRequiredRewardFields = validateRequiredRewardFields;
exports.normalizeRewardPayload = normalizeRewardPayload;
exports.validateRewardRules = validateRewardRules;
exports.extractRewardPayload = extractRewardPayload;
exports.validateWithCentralValidator = validateWithCentralValidator;
exports.assertProductOwnership = assertProductOwnership;
exports.handleError = handleError;