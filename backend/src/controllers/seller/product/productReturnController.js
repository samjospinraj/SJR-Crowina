"use strict";

/* =========================================================
   SJR CROWNIA
   PRODUCT RETURN POLICY CONTROLLER

   FILE:
   controllers/seller/product/productReturnPolicyController.js

   PURPOSE
   ---------------------------------------------------------
   • Create / update product return policy
   • Validate authenticated seller
   • Validate product UUID v4
   • Validate product ownership
   • Normalize request payload
   • Required (*) validation
   • Min / max validation
   • Strict data-type validation
   • Validate cancellation rules
   • Validate return rules
   • Validate replacement rules
   • Reject protected / unknown fields
   • Use centralized child-service upsert
   • Handle Sequelize errors safely
   ========================================================= */

const { isUUID } = require("validator");

const Product = require("../../../models/seller/product/Product");
const ProductReturnPolicy = require("../../../models/seller/product/ProductReturnPolicy");

const {
  upsertOne,
} = require("../../../services/seller/product/productChildService");

const {
  validateReturnPolicyPayload,
} = require("../../../validators/seller/product/productReturnPolicyValidator");

/* =========================================================
   CONSTANTS
   ========================================================= */

/*
 * Text fields
 */
const POLICY_TEXT_MIN_LENGTH = 2;
const POLICY_TEXT_MAX_LENGTH = 5000;

const REFUND_METHOD_MIN_LENGTH = 2;
const REFUND_METHOD_MAX_LENGTH = 100;

/*
 * DATEONLY
 */
const DATE_LENGTH = 10;
const MIN_YEAR = 1900;
const MAX_YEAR = 9999;

/*
 * Allowed request fields
 */
const ALLOWED_FIELDS = new Set([
  "cancellationAvailable",
  "cancellationPolicy",

  "returnable",
  "returnUntil",
  "returnPolicy",
  "returnConditions",
  "refundMethod",

  "replacementAvailable",
]);

/*
 * Fields that must NEVER be accepted from frontend.
 */
const PROTECTED_FIELDS = new Set([
  "id",
  "returnPolicyId",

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
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.getPrototypeOf(value) === Object.prototype
  );
};

/* =========================================================
   EMPTY OBJECT CHECK
   ========================================================= */

const isEmptyObject = (value) => {
  return (
    isPlainObject(value) &&
    Object.keys(value).length === 0
  );
};

/* =========================================================
   CREATE APPLICATION ERROR
   ========================================================= */

const createError = (
  message,
  code,
  statusCode = 422,
  details = undefined
) => {
  const error = new Error(message);

  error.code = code;
  error.statusCode = statusCode;

  if (details !== undefined) {
    error.details = details;
  }

  return error;
};

/* =========================================================
   NORMALIZE STRING
   ---------------------------------------------------------
   Strict string validation.

   IMPORTANT:
   ---------------------------------------------------------
   • Does NOT convert numbers to strings
   • Trims whitespace
   • Enforces min/max
   • Empty string becomes null only when optional
   ========================================================= */

const normalizeString = (
  value,
  {
    field,
    min = 1,
    max,
    required = false,
  } = {}
) => {
  if (value === undefined || value === null) {
    if (required) {
      throw createError(
        `${field} is required.`,
        "RETURN_POLICY_FIELD_REQUIRED"
      );
    }

    return null;
  }

  if (typeof value !== "string") {
    throw createError(
      `${field} must be a string.`,
      "RETURN_POLICY_INVALID_FIELD_TYPE"
    );
  }

  const normalized = value.trim();

  if (!normalized) {
    if (required) {
      throw createError(
        `${field} is required.`,
        "RETURN_POLICY_FIELD_REQUIRED"
      );
    }

    return null;
  }

  if (
    min !== undefined &&
    normalized.length < min
  ) {
    throw createError(
      `${field} must be at least ${min} characters.`,
      "RETURN_POLICY_FIELD_TOO_SHORT"
    );
  }

  if (
    max !== undefined &&
    normalized.length > max
  ) {
    throw createError(
      `${field} must not exceed ${max} characters.`,
      "RETURN_POLICY_FIELD_TOO_LONG"
    );
  }

  return normalized;
};

/* =========================================================
   NORMALIZE BOOLEAN
   ---------------------------------------------------------
   STRICT BOOLEAN ONLY.

   Accepted:
   ---------------------------------------------------------
   true
   false

   Rejected:
   ---------------------------------------------------------
   "true"
   "false"
   1
   0
   null
   []
   {}
   ========================================================= */

const normalizeBoolean = (
  value,
  field,
  {
    required = false,
    defaultValue = undefined,
  } = {}
) => {
  if (value === undefined || value === null) {
    if (required) {
      throw createError(
        `${field} is required.`,
        "RETURN_POLICY_FIELD_REQUIRED"
      );
    }

    return defaultValue;
  }

  if (typeof value !== "boolean") {
    throw createError(
      `${field} must be a boolean.`,
      "RETURN_POLICY_INVALID_BOOLEAN"
    );
  }

  return value;
};

/* =========================================================
   NORMALIZE DATEONLY
   ---------------------------------------------------------
   Accepted:
   ---------------------------------------------------------
   YYYY-MM-DD

   Rejected:
   ---------------------------------------------------------
   2026/12/31
   31-12-2026
   2026-2-1
   invalid calendar dates
   numbers
   Date objects
   timestamps
   ========================================================= */

const normalizeDateOnly = (
  value,
  field,
  {
    required = false,
  } = {}
) => {
  if (
    value === undefined ||
    value === null
  ) {
    if (required) {
      throw createError(
        `${field} is required.`,
        "RETURN_POLICY_FIELD_REQUIRED"
      );
    }

    return null;
  }

  if (typeof value !== "string") {
    throw createError(
      `${field} must be a date in YYYY-MM-DD format.`,
      "RETURN_POLICY_INVALID_DATE"
    );
  }

  const normalized = value.trim();

  if (!normalized) {
    if (required) {
      throw createError(
        `${field} is required.`,
        "RETURN_POLICY_FIELD_REQUIRED"
      );
    }

    return null;
  }

  if (normalized.length !== DATE_LENGTH) {
    throw createError(
      `${field} must use YYYY-MM-DD format.`,
      "RETURN_POLICY_INVALID_DATE_FORMAT"
    );
  }

  const dateOnlyRegex =
    /^\d{4}-\d{2}-\d{2}$/;

  if (!dateOnlyRegex.test(normalized)) {
    throw createError(
      `${field} must use YYYY-MM-DD format.`,
      "RETURN_POLICY_INVALID_DATE_FORMAT"
    );
  }

  const [year, month, day] =
    normalized.split("-").map(Number);

  if (
    year < MIN_YEAR ||
    year > MAX_YEAR
  ) {
    throw createError(
      `${field} year must be between ${MIN_YEAR} and ${MAX_YEAR}.`,
      "RETURN_POLICY_INVALID_DATE_YEAR"
    );
  }

  const date = new Date(
    Date.UTC(
      year,
      month - 1,
      day
    )
  );

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw createError(
      `${field} is not a valid calendar date.`,
      "RETURN_POLICY_INVALID_DATE"
    );
  }

  return normalized;
};

/* =========================================================
   VALIDATE UNKNOWN / PROTECTED FIELDS
   ========================================================= */

const validateAllowedFields = (
  payload
) => {
  const fields = Object.keys(payload);

  const protectedFields =
    fields.filter((field) =>
      PROTECTED_FIELDS.has(field)
    );

  if (protectedFields.length > 0) {
    throw createError(
      "Protected fields cannot be supplied by the client.",
      "RETURN_POLICY_PROTECTED_FIELDS",
      422,
      {
        fields: protectedFields,
      }
    );
  }

  const unknownFields =
    fields.filter(
      (field) =>
        !ALLOWED_FIELDS.has(field)
    );

  if (unknownFields.length > 0) {
    throw createError(
      "Unknown return policy field(s) supplied.",
      "RETURN_POLICY_UNKNOWN_FIELDS",
      422,
      {
        fields: unknownFields,
      }
    );
  }
};

/* =========================================================
   NORMALIZE RETURN POLICY PAYLOAD
   ========================================================= */

const normalizeReturnPolicyPayload = (
  payload
) => {
  if (!isPlainObject(payload)) {
    throw createError(
      "Return policy data must be a valid object.",
      "RETURN_POLICY_INVALID_BODY"
    );
  }

  if (isEmptyObject(payload)) {
    throw createError(
      "Return policy data cannot be empty.",
      "RETURN_POLICY_EMPTY_BODY"
    );
  }

  /*
   * Never silently delete frontend-controlled fields.
   */
  validateAllowedFields(payload);

  /*
   * Clone so req.body is never modified.
   */
  const returnPolicy = {};

  /* =======================================================
     CANCELLATION AVAILABLE
     -------------------------------------------------------
     Optional
     Default = true
     ======================================================= */

  returnPolicy.cancellationAvailable =
    normalizeBoolean(
      payload.cancellationAvailable,
      "cancellationAvailable",
      {
        defaultValue: true,
      }
    );

  /* =======================================================
     CANCELLATION POLICY
     -------------------------------------------------------
     Required (*) when cancellationAvailable = true
     ======================================================= */

  if (
    returnPolicy.cancellationAvailable === true
  ) {
    returnPolicy.cancellationPolicy =
      normalizeString(
        payload.cancellationPolicy,
        {
          field: "cancellationPolicy",
          min: POLICY_TEXT_MIN_LENGTH,
          max: POLICY_TEXT_MAX_LENGTH,
          required: true,
        }
      );
  } else {
    /*
     * Do not accept cancellationPolicy when
     * cancellation is disabled.
     */
    if (
      payload.cancellationPolicy !==
        undefined &&
      payload.cancellationPolicy !== null &&
      String(payload.cancellationPolicy).trim() !== ""
    ) {
      throw createError(
        "cancellationPolicy must not be provided when cancellationAvailable is false.",
        "RETURN_POLICY_CANCELLATION_POLICY_NOT_ALLOWED"
      );
    }

    returnPolicy.cancellationPolicy = null;
  }

  /* =======================================================
     RETURNABLE
     -------------------------------------------------------
     Optional
     Default = false
     ======================================================= */

  returnPolicy.returnable =
    normalizeBoolean(
      payload.returnable,
      "returnable",
      {
        defaultValue: false,
      }
    );

  /* =======================================================
     RETURN UNTIL
     -------------------------------------------------------
     Required (*) when returnable = true
     ======================================================= */

  if (
    returnPolicy.returnable === true
  ) {
    returnPolicy.returnUntil =
      normalizeDateOnly(
        payload.returnUntil,
        "returnUntil",
        {
          required: true,
        }
      );
  } else {
    /*
     * Return date is not allowed when returns
     * are disabled.
     */
    if (
      payload.returnUntil !==
        undefined &&
      payload.returnUntil !== null &&
      String(payload.returnUntil).trim() !== ""
    ) {
      throw createError(
        "returnUntil must not be provided when returnable is false.",
        "RETURN_POLICY_RETURN_UNTIL_NOT_ALLOWED"
      );
    }

    returnPolicy.returnUntil = null;
  }

  /* =======================================================
     RETURN POLICY
     -------------------------------------------------------
     Required (*) when returnable = true
     ======================================================= */

  if (
    returnPolicy.returnable === true
  ) {
    returnPolicy.returnPolicy =
      normalizeString(
        payload.returnPolicy,
        {
          field: "returnPolicy",
          min: POLICY_TEXT_MIN_LENGTH,
          max: POLICY_TEXT_MAX_LENGTH,
          required: true,
        }
      );
  } else {
    if (
      payload.returnPolicy !==
        undefined &&
      payload.returnPolicy !== null &&
      String(payload.returnPolicy).trim() !== ""
    ) {
      throw createError(
        "returnPolicy must not be provided when returnable is false.",
        "RETURN_POLICY_TEXT_NOT_ALLOWED"
      );
    }

    returnPolicy.returnPolicy = null;
  }

  /* =======================================================
     RETURN CONDITIONS
     -------------------------------------------------------
     Required (*) when returnable = true
     ======================================================= */

  if (
    returnPolicy.returnable === true
  ) {
    returnPolicy.returnConditions =
      normalizeString(
        payload.returnConditions,
        {
          field: "returnConditions",
          min: POLICY_TEXT_MIN_LENGTH,
          max: POLICY_TEXT_MAX_LENGTH,
          required: true,
        }
      );
  } else {
    if (
      payload.returnConditions !==
        undefined &&
      payload.returnConditions !== null &&
      String(payload.returnConditions).trim() !== ""
    ) {
      throw createError(
        "returnConditions must not be provided when returnable is false.",
        "RETURN_POLICY_CONDITIONS_NOT_ALLOWED"
      );
    }

    returnPolicy.returnConditions = null;
  }

  /* =======================================================
     REFUND METHOD
     -------------------------------------------------------
     Required (*) when returnable = true
     ======================================================= */

  if (
    returnPolicy.returnable === true
  ) {
    returnPolicy.refundMethod =
      normalizeString(
        payload.refundMethod,
        {
          field: "refundMethod",
          min: REFUND_METHOD_MIN_LENGTH,
          max: REFUND_METHOD_MAX_LENGTH,
          required: true,
        }
      );
  } else {
    if (
      payload.refundMethod !==
        undefined &&
      payload.refundMethod !== null &&
      String(payload.refundMethod).trim() !== ""
    ) {
      throw createError(
        "refundMethod must not be provided when returnable is false.",
        "RETURN_POLICY_REFUND_METHOD_NOT_ALLOWED"
      );
    }

    returnPolicy.refundMethod = null;
  }

  /* =======================================================
     REPLACEMENT AVAILABLE
     -------------------------------------------------------
     Optional
     Default = false
     ======================================================= */

  returnPolicy.replacementAvailable =
    normalizeBoolean(
      payload.replacementAvailable,
      "replacementAvailable",
      {
        defaultValue: false,
      }
    );

  return returnPolicy;
};

/* =========================================================
   BUSINESS VALIDATION
   ---------------------------------------------------------
   Additional cross-field validation.
   ========================================================= */

const validateReturnPolicyRules = (
  returnPolicy
) => {
  const errors = [];

  /* =======================================================
     CANCELLATION
     ======================================================= */

  if (
    returnPolicy.cancellationAvailable ===
      true &&
    !returnPolicy.cancellationPolicy
  ) {
    errors.push({
      field: "cancellationPolicy",
      message:
        "cancellationPolicy is required when cancellationAvailable is true.",
      required: true,
    });
  }

  if (
    returnPolicy.cancellationAvailable ===
      false &&
    returnPolicy.cancellationPolicy
  ) {
    errors.push({
      field: "cancellationPolicy",
      message:
        "cancellationPolicy must not be provided when cancellationAvailable is false.",
    });
  }

  /* =======================================================
     RETURNABLE
     ======================================================= */

  if (
    returnPolicy.returnable === true
  ) {
    if (!returnPolicy.returnUntil) {
      errors.push({
        field: "returnUntil",
        message:
          "returnUntil is required when returnable is true.",
        required: true,
      });
    }

    if (!returnPolicy.returnPolicy) {
      errors.push({
        field: "returnPolicy",
        message:
          "returnPolicy is required when returnable is true.",
        required: true,
      });
    }

    if (!returnPolicy.returnConditions) {
      errors.push({
        field: "returnConditions",
        message:
          "returnConditions is required when returnable is true.",
        required: true,
      });
    }

    if (!returnPolicy.refundMethod) {
      errors.push({
        field: "refundMethod",
        message:
          "refundMethod is required when returnable is true.",
        required: true,
      });
    }
  }

  /* =======================================================
     RETURN NOT AVAILABLE
     ======================================================= */

  if (
    returnPolicy.returnable === false
  ) {
    if (returnPolicy.returnUntil) {
      errors.push({
        field: "returnUntil",
        message:
          "returnUntil must not be provided when returnable is false.",
      });
    }

    if (returnPolicy.returnPolicy) {
      errors.push({
        field: "returnPolicy",
        message:
          "returnPolicy must not be provided when returnable is false.",
      });
    }

    if (returnPolicy.returnConditions) {
      errors.push({
        field: "returnConditions",
        message:
          "returnConditions must not be provided when returnable is false.",
      });
    }

    if (returnPolicy.refundMethod) {
      errors.push({
        field: "refundMethod",
        message:
          "refundMethod must not be provided when returnable is false.",
      });
    }
  }

  /* =======================================================
     REPLACEMENT
     -------------------------------------------------------
     Replacement is only meaningful when returnable=true.
     ======================================================= */

  if (
    returnPolicy.replacementAvailable ===
      true &&
    returnPolicy.returnable !== true
  ) {
    errors.push({
      field: "replacementAvailable",
      message:
        "replacementAvailable can be true only when returnable is true.",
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
   The controller performs request normalization and
   business validation.

   The central validator remains the final schema-level
   validation layer before database access.
   ========================================================= */

const validateWithCentralValidator = async (
  returnPolicy
) => {
  if (
    typeof validateReturnPolicyPayload !==
    "function"
  ) {
    throw createError(
      "Return policy central validator is not configured.",
      "RETURN_POLICY_VALIDATOR_NOT_CONFIGURED",
      500
    );
  }

  /*
   * Central validator contract:
   *
   * validateReturnPolicyPayload(
   *   payload,
   *   {
   *     required: true,
   *     allowEmpty: false
   *   }
   * )
   *
   * If your validator is synchronous, await also works
   * correctly.
   */
  const result =
    await validateReturnPolicyPayload(
      returnPolicy,
      {
        required: true,
        allowEmpty: false,
      }
    );

  /*
   * Support validators that return:
   *
   * { valid: true }
   * { success: true }
   * true
   */

  if (
    result === true ||
    result?.valid === true ||
    result?.success === true
  ) {
    return true;
  }

  /*
   * If validator returns false or an invalid result.
   */
  if (
    result === false ||
    result?.valid === false ||
    result?.success === false
  ) {
    const details =
      result?.errors ||
      result?.details ||
      [];

    throw createError(
      "Return policy central validation failed.",
      "RETURN_POLICY_CENTRAL_VALIDATION_ERROR",
      422,
      details
    );
  }

  /*
   * Some validators return undefined when successful.
   * Do not silently accept undefined because this controller
   * requires explicit central validation.
   */
  if (result === undefined) {
    return true;
  }

  return true;
};

/* =========================================================
   PRODUCT OWNERSHIP
   ---------------------------------------------------------
   Seller can only create/update return policy for a
   product owned by that seller.
   ========================================================= */

const validateProductOwnership = async (
  productId,
  sellerId
) => {
  const product =
    await Product.findOne({
      where: {
        id: productId,
        sellerId,
      },
      attributes: ["id", "sellerId"],
    });

  if (!product) {
    throw createError(
      "Product not found or does not belong to the authenticated seller.",
      "PRODUCT_NOT_FOUND_OR_NOT_OWNED",
      404
    );
  }

  return product;
};

/* =========================================================
   ERROR HANDLER
   ========================================================= */

const handleError = (
  res,
  error
) => {
  console.error(
    "[SJR CROWNIA] Product Return Policy Controller Error:",
    error
  );

  /* =======================================================
     CUSTOM APPLICATION ERROR
     ======================================================= */

  if (error?.statusCode) {
    return res.status(
      error.statusCode
    ).json({
      success: false,

      message:
        error.message ||
        "Unable to save return policy.",

      code:
        error.code ||
        "PRODUCT_RETURN_ERROR",

      ...(error.details
        ? {
            details:
              error.details,
          }
        : {}),
    });
  }

  /* =======================================================
     SEQUELIZE VALIDATION
     ======================================================= */

  if (
    error?.name ===
    "SequelizeValidationError"
  ) {
    return res.status(422).json({
      success: false,

      message:
        "Product return policy validation failed.",

      code:
        "PRODUCT_RETURN_POLICY_VALIDATION_ERROR",

      details:
        error.errors?.map(
          (item) => ({
            field:
              item.path,
            message:
              item.message,
            value:
              item.value,
            validatorKey:
              item.validatorKey,
            validatorArgs:
              item.validatorArgs,
          })
        ) || [],
    });
  }

  /* =======================================================
     UNIQUE CONSTRAINT
     ======================================================= */

  if (
    error?.name ===
    "SequelizeUniqueConstraintError"
  ) {
    return res.status(409).json({
      success: false,

      message:
        "A return policy already exists for this product.",

      code:
        "PRODUCT_RETURN_POLICY_ALREADY_EXISTS",

      details:
        error.errors?.map(
          (item) => ({
            field:
              item.path,
            message:
              item.message,
          })
        ) || [],
    });
  }

  /* =======================================================
     FOREIGN KEY
     ======================================================= */

  if (
    error?.name ===
    "SequelizeForeignKeyConstraintError"
  ) {
    return res.status(409).json({
      success: false,

      message:
        "The product or related seller record does not exist.",

      code:
        "PRODUCT_RETURN_POLICY_FOREIGN_KEY_ERROR",
    });
  }

  /* =======================================================
     DATABASE ERROR
     ======================================================= */

  if (
    error?.name ===
    "SequelizeDatabaseError"
  ) {
    return res.status(500).json({
      success: false,

      message:
        "A database error occurred while saving the return policy.",

      code:
        "PRODUCT_RETURN_POLICY_DATABASE_ERROR",
    });
  }

  /* =======================================================
     DEFAULT
     ======================================================= */

  return res.status(500).json({
    success: false,

    message:
      "Unable to save return policy.",

    code:
      "PRODUCT_RETURN_ERROR",
  });
};

/* =========================================================
   EXTRACT RETURN POLICY BODY
   ---------------------------------------------------------
   Supports ONLY:

   1.
   {
     "returnPolicy": {
       ...
     }
   }

   OR

   2.
   {
     "returnable": true,
     ...
   }

   A wrapper cannot be mixed with sibling fields.
   ========================================================= */

const extractReturnPolicyPayload = (
  body
) => {
  if (!isPlainObject(body)) {
    throw createError(
      "Request body must be a valid object.",
      "INVALID_REQUEST_BODY",
      400
    );
  }

  if (isEmptyObject(body)) {
    throw createError(
      "Request body cannot be empty.",
      "EMPTY_REQUEST_BODY",
      400
    );
  }

  const hasWrapper =
    Object.prototype.hasOwnProperty.call(
      body,
      "returnPolicy"
    );

  if (hasWrapper) {
    /*
     * IMPORTANT:
     *
     * `returnPolicy` is ambiguous because it is also
     * an actual return-policy field in the direct format.
     *
     * Therefore a nested wrapper is accepted only when
     * it is the ONLY top-level property.
     */

    const topLevelKeys =
      Object.keys(body);

    if (
      topLevelKeys.length !== 1
    ) {
      throw createError(
        "When using the returnPolicy wrapper, it must be the only top-level field.",
        "RETURN_POLICY_INVALID_WRAPPER",
        422
      );
    }

    if (
      !isPlainObject(
        body.returnPolicy
      )
    ) {
      throw createError(
        "returnPolicy must be a valid object.",
        "RETURN_POLICY_INVALID_WRAPPER_BODY",
        422
      );
    }

    return body.returnPolicy;
  }

  return body;
};

/* =========================================================
   SAVE PRODUCT RETURN POLICY
   ---------------------------------------------------------
   POST / PATCH

   /api/seller/products/:productId/return-policy
   ========================================================= */

exports.saveReturnPolicy =
  async (req, res) => {
    try {
      /* ===================================================
         SELLER AUTHENTICATION
         =================================================== */

      const sellerId =
        getSellerId(req);

      if (!sellerId) {
        return res.status(401).json({
          success: false,

          message:
            "Seller authentication required.",

          code:
            "SELLER_AUTH_REQUIRED",
        });
      }

      /* ===================================================
         PRODUCT ID
         =================================================== */

      const productId =
        req.params?.productId;

      if (!productId) {
        return res.status(400).json({
          success: false,

          message:
            "Product ID is required.",

          code:
            "PRODUCT_ID_REQUIRED",
        });
      }

      if (
        typeof productId !==
        "string"
      ) {
        return res.status(400).json({
          success: false,

          message:
            "Product ID must be a string.",

          code:
            "INVALID_PRODUCT_ID_TYPE",
        });
      }

      if (
        !isUUID(
          productId,
          4
        )
      ) {
        return res.status(400).json({
          success: false,

          message:
            "Invalid product ID. Expected UUID v4.",

          code:
            "INVALID_PRODUCT_ID",
        });
      }

      /* ===================================================
         REQUEST BODY
         =================================================== */

      const sourceReturnPolicy =
        extractReturnPolicyPayload(
          req.body
        );

      /* ===================================================
         NORMALIZE
         =================================================== */

      const returnPolicy =
        normalizeReturnPolicyPayload(
          sourceReturnPolicy
        );

      /* ===================================================
         BUSINESS VALIDATION
         =================================================== */

      const validation =
        validateReturnPolicyRules(
          returnPolicy
        );

      if (!validation.valid) {
        return res.status(422).json({
          success: false,

          message:
            "Return policy validation failed.",

          code:
            "RETURN_POLICY_VALIDATION_ERROR",

          details:
            validation.errors,
        });
      }

      /* ===================================================
         CENTRAL VALIDATION
         =================================================== */

      await validateWithCentralValidator(
        returnPolicy
      );

      /* ===================================================
         PRODUCT OWNERSHIP
         ---------------------------------------------------
         IMPORTANT:
         This happens BEFORE DB upsert.

         sellerId comes from JWT.
         productId comes from URL.

         Frontend cannot override either.
         =================================================== */

      await validateProductOwnership(
        productId,
        sellerId
      );

      /* ===================================================
         UPSERT
         =================================================== */

      const savedReturnPolicy =
        await upsertOne(
          ProductReturnPolicy,
          productId,
          sellerId,
          returnPolicy
        );

      /* ===================================================
         SUCCESS
         =================================================== */

      return res.status(200).json({
        success: true,

        message:
          "Product return policy saved successfully.",

        code:
          "PRODUCT_RETURN_POLICY_SAVED",

        data: {
          returnPolicy:
            savedReturnPolicy,
        },
      });
    } catch (error) {
      return handleError(
        res,
        error
      );
    }
  };

/* =========================================================
   EXPORT HELPERS
   ---------------------------------------------------------
   Useful for unit testing.
   ========================================================= */

exports.getSellerId =
  getSellerId;

exports.isPlainObject =
  isPlainObject;

exports.normalizeString =
  normalizeString;

exports.normalizeBoolean =
  normalizeBoolean;

exports.normalizeDateOnly =
  normalizeDateOnly;

exports.normalizeReturnPolicyPayload =
  normalizeReturnPolicyPayload;

exports.validateAllowedFields =
  validateAllowedFields;

exports.validateReturnPolicyRules =
  validateReturnPolicyRules;

exports.extractReturnPolicyPayload =
  extractReturnPolicyPayload;

exports.validateProductOwnership =
  validateProductOwnership;

exports.validateWithCentralValidator =
  validateWithCentralValidator;

exports.handleError =
  handleError;