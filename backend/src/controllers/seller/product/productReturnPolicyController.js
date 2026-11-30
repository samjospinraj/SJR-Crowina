"use strict";

/* =========================================================
   SJR CROWNIA
   PRODUCT RETURN POLICY CONTROLLER

   FILE:
   src/controllers/seller/product/productReturnPolicyController.js

   RESPONSIBILITY
   ---------------------------------------------------------
   • Create / update product return policy
   • Get product return policy
   • Delete product return policy
   • Validate seller authentication
   • Validate product UUID v4
   • Verify product ownership
   • Normalize payload
   • Required (*) validation
   • Min / max validation
   • Strict boolean validation
   • Strict string validation
   • Validate cancellation rules
   • Validate return rules
   • Validate replacement rules
   • Reject protected fields
   • Reject unknown fields
   • Run central validator
   • Never trust sellerId from request body
   • Never trust productId from request body
   • Upsert one return-policy record per product
   • Return consistent API responses

   ✅ DESIGN NOTES
   ---------------------------------------------------------
   • `returnUntil` is NO LONGER part of the product-policy
     contract.

     Rationale
     ---------
     `returnUntil` is an ABSOLUTE date derived from the
     delivery date of an order. That information is not
     known at product-policy time and is not product-scoped.

     Two equivalent-looking fields (`returnUntil` and
     `returnWindow`) drift over time and contradict each
     other. Instead:

         returnWindow  →  seller-configured product policy
         returnUntil   →  order-scoped derived value

     `returnUntil` is computed at delivery:

         returnUntil = deliveredAt + returnWindow days

     and stored on the OrderItem (or equivalent), not here.

   • `upsertOne` is called with its object-argument
     signature `{ Model, productId, sellerId, data }`.

   • The central validator receives an empty options
     object — it only recognizes `requiredFields`.
========================================================= */

/* =========================================================
   IMPORTS
========================================================= */

const { isUUID } = require("validator");

const Product = require(
  "../../../models/seller/product/Product"
);

const ProductReturnPolicy = require(
  "../../../models/seller/product/ProductReturnPolicy"
);

const {
  upsertOne,
} = require(
  "../../../services/seller/product/productChildService"
);

const {
  validateReturnPayload,
} = require(
  "../../../validators/seller/product/productReturnPolicyValidator"
);

/* =========================================================
   CONSTANTS
========================================================= */

const POLICY_TEXT_MIN_LENGTH = 2;
const POLICY_TEXT_MAX_LENGTH = 5000;

const REFUND_METHOD_MIN_LENGTH = 2;
const REFUND_METHOD_MAX_LENGTH = 100;

const REFUND_PROCESSING_TIME_MIN_LENGTH = 2;
const REFUND_PROCESSING_TIME_MAX_LENGTH = 100;

const RETURN_WINDOW_MIN = 1;
const RETURN_WINDOW_MAX = 365;

/* =========================================================
   ALLOWED FIELDS
   ---------------------------------------------------------
   `returnUntil` is intentionally NOT listed. Callers that
   try to send it will be rejected with
   RETURN_POLICY_UNKNOWN_FIELDS.
========================================================= */

const ALLOWED_FIELDS = new Set([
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
   PROTECTED FIELDS
========================================================= */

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
   GET AUTHENTICATED SELLER ID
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
   REQUIRE SELLER AUTHENTICATION
========================================================= */

const requireSeller = (req, res) => {
  const sellerId = getSellerId(req);

  if (!sellerId) {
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
   VALIDATE PRODUCT ID
========================================================= */

const validateProductId = (req, res) => {
  const { productId } = req.params;

  if (
    productId === undefined ||
    productId === null ||
    productId === ""
  ) {
    res.status(400).json({
      success: false,
      message: "Product ID is required.",
      code: "PRODUCT_ID_REQUIRED",
    });

    return null;
  }

  if (typeof productId !== "string") {
    res.status(400).json({
      success: false,
      message: "Product ID must be a string.",
      code: "INVALID_PRODUCT_ID_TYPE",
    });

    return null;
  }

  if (!isUUID(productId, 4)) {
    res.status(400).json({
      success: false,
      message: "Product ID must be a valid UUID v4.",
      code: "INVALID_PRODUCT_ID",
    });

    return null;
  }

  return productId;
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
   VALIDATE REQUEST FIELDS
========================================================= */

const validateAllowedFields = (policy) => {
  const fields = Object.keys(policy);

  const protectedFields = fields.filter(
    (field) => PROTECTED_FIELDS.has(field)
  );

  if (protectedFields.length > 0) {
    throw createError(
      "Protected fields cannot be supplied by the client.",
      "RETURN_POLICY_PROTECTED_FIELDS",
      422,
      { fields: protectedFields }
    );
  }

  const unknownFields = fields.filter(
    (field) => !ALLOWED_FIELDS.has(field)
  );

  if (unknownFields.length > 0) {
    throw createError(
      "Unknown return policy field(s) supplied.",
      "RETURN_POLICY_UNKNOWN_FIELDS",
      422,
      { fields: unknownFields }
    );
  }
};

/* =========================================================
   NORMALIZE STRING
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

  if (min !== undefined && normalized.length < min) {
    throw createError(
      `${field} must be at least ${min} characters.`,
      "RETURN_POLICY_FIELD_TOO_SHORT"
    );
  }

  if (max !== undefined && normalized.length > max) {
    throw createError(
      `${field} must not exceed ${max} characters.`,
      "RETURN_POLICY_FIELD_TOO_LONG"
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
   NORMALIZE INTEGER
========================================================= */

const normalizeInteger = (
  value,
  field,
  { min, max, required = false } = {}
) => {
  if (value === undefined || value === null || value === "") {
    if (required) {
      throw createError(
        `${field} is required.`,
        "RETURN_POLICY_FIELD_REQUIRED"
      );
    }
    return null;
  }

  if (typeof value === "boolean") {
    throw createError(
      `${field} must be a whole number.`,
      "RETURN_POLICY_INVALID_INTEGER"
    );
  }

  let number;

  if (typeof value === "number") {
    number = value;
  } else if (typeof value === "string") {
    const trimmed = value.trim();

    if (!/^\d+$/.test(trimmed)) {
      throw createError(
        `${field} must be a whole number.`,
        "RETURN_POLICY_INVALID_INTEGER"
      );
    }

    number = Number(trimmed);
  } else {
    throw createError(
      `${field} must be a whole number.`,
      "RETURN_POLICY_INVALID_INTEGER"
    );
  }

  if (
    !Number.isFinite(number) ||
    !Number.isInteger(number) ||
    !Number.isSafeInteger(number)
  ) {
    throw createError(
      `${field} must be a valid whole number.`,
      "RETURN_POLICY_INVALID_INTEGER"
    );
  }

  if (min !== undefined && number < min) {
    throw createError(
      `${field} must be at least ${min}.`,
      "RETURN_POLICY_INTEGER_TOO_SMALL"
    );
  }

  if (max !== undefined && number > max) {
    throw createError(
      `${field} must not exceed ${max}.`,
      "RETURN_POLICY_INTEGER_TOO_LARGE"
    );
  }

  return number;
};

/* =========================================================
   normalizeDateOnly — REMOVED
   ---------------------------------------------------------
   The only date field in the payload was `returnUntil`,
   which has been removed from the contract.
========================================================= */

/* =========================================================
   EXTRACT RETURN POLICY DATA
========================================================= */

const getReturnPolicyData = (req, res) => {
  if (!isPlainObject(req.body)) {
    res.status(400).json({
      success: false,
      message: "Request body must be a valid object.",
      code: "INVALID_REQUEST_BODY",
    });

    return null;
  }

  if (isEmptyObject(req.body)) {
    res.status(400).json({
      success: false,
      message: "Request body cannot be empty.",
      code: "EMPTY_REQUEST_BODY",
    });

    return null;
  }

  if (
    Object.prototype.hasOwnProperty.call(req.body, "returnPolicy") &&
    isPlainObject(req.body.returnPolicy)
  ) {
    const topLevelKeys = Object.keys(req.body);

    if (topLevelKeys.length !== 1) {
      res.status(422).json({
        success: false,
        message:
          "When using the returnPolicy wrapper, it must be the only top-level field.",
        code: "INVALID_RETURN_POLICY_WRAPPER",
      });

      return null;
    }

    if (isEmptyObject(req.body.returnPolicy)) {
      res.status(422).json({
        success: false,
        message: "Return policy data cannot be empty.",
        code: "EMPTY_RETURN_POLICY",
      });

      return null;
    }

    return { ...req.body.returnPolicy };
  }

  return { ...req.body };
};

/* =========================================================
   NORMALIZE RETURN POLICY
========================================================= */

const normalizeReturnPolicy = (policy) => {
  if (!isPlainObject(policy)) {
    throw createError(
      "Return policy data must be a valid object.",
      "INVALID_RETURN_POLICY_DATA"
    );
  }

  if (isEmptyObject(policy)) {
    throw createError(
      "Return policy data cannot be empty.",
      "EMPTY_RETURN_POLICY"
    );
  }

  validateAllowedFields(policy);

  const normalized = {};

  /* =======================================================
     CANCELLATION AVAILABLE
  ======================================================= */

  normalized.cancellationAvailable = normalizeBoolean(
    policy.cancellationAvailable,
    "cancellationAvailable",
    { defaultValue: true }
  );

  /* =======================================================
     CANCELLATION POLICY
  ======================================================= */

  if (normalized.cancellationAvailable === true) {
    normalized.cancellationPolicy = normalizeString(
      policy.cancellationPolicy,
      {
        field: "cancellationPolicy",
        min: POLICY_TEXT_MIN_LENGTH,
        max: POLICY_TEXT_MAX_LENGTH,
        required: true,
      }
    );
  } else {
    if (
      policy.cancellationPolicy !== undefined &&
      policy.cancellationPolicy !== null
    ) {
      if (typeof policy.cancellationPolicy !== "string") {
        throw createError(
          "cancellationPolicy must be a string.",
          "RETURN_POLICY_INVALID_FIELD_TYPE"
        );
      }

      if (policy.cancellationPolicy.trim() !== "") {
        throw createError(
          "cancellationPolicy must not be provided when cancellationAvailable is false.",
          "CANCELLATION_POLICY_NOT_ALLOWED"
        );
      }
    }

    normalized.cancellationPolicy = null;
  }

  /* =======================================================
     RETURNABLE
  ======================================================= */

  normalized.returnable = normalizeBoolean(
    policy.returnable,
    "returnable",
    { defaultValue: false }
  );

  /* =======================================================
     RETURN POLICY
  ======================================================= */

  if (normalized.returnable === true) {
    normalized.returnPolicy = normalizeString(
      policy.returnPolicy,
      {
        field: "returnPolicy",
        min: POLICY_TEXT_MIN_LENGTH,
        max: POLICY_TEXT_MAX_LENGTH,
        required: true,
      }
    );
  } else {
    if (
      policy.returnPolicy !== undefined &&
      policy.returnPolicy !== null
    ) {
      if (typeof policy.returnPolicy !== "string") {
        throw createError(
          "returnPolicy must be a string.",
          "RETURN_POLICY_INVALID_FIELD_TYPE"
        );
      }

      if (policy.returnPolicy.trim() !== "") {
        throw createError(
          "returnPolicy must not be provided when returnable is false.",
          "RETURN_POLICY_TEXT_NOT_ALLOWED"
        );
      }
    }

    normalized.returnPolicy = null;
  }

  /* =======================================================
     RETURN CONDITIONS
  ======================================================= */

  if (normalized.returnable === true) {
    normalized.returnConditions = normalizeString(
      policy.returnConditions,
      {
        field: "returnConditions",
        min: POLICY_TEXT_MIN_LENGTH,
        max: POLICY_TEXT_MAX_LENGTH,
        required: true,
      }
    );
  } else {
    if (
      policy.returnConditions !== undefined &&
      policy.returnConditions !== null
    ) {
      if (typeof policy.returnConditions !== "string") {
        throw createError(
          "returnConditions must be a string.",
          "RETURN_POLICY_INVALID_FIELD_TYPE"
        );
      }

      if (policy.returnConditions.trim() !== "") {
        throw createError(
          "returnConditions must not be provided when returnable is false.",
          "RETURN_CONDITIONS_NOT_ALLOWED"
        );
      }
    }

    normalized.returnConditions = null;
  }

  /* =======================================================
     REFUND METHOD
  ======================================================= */

  if (normalized.returnable === true) {
    normalized.refundMethod = normalizeString(
      policy.refundMethod,
      {
        field: "refundMethod",
        min: REFUND_METHOD_MIN_LENGTH,
        max: REFUND_METHOD_MAX_LENGTH,
        required: true,
      }
    );

    normalized.refundMethod = normalized.refundMethod.toUpperCase();
  } else {
    if (
      policy.refundMethod !== undefined &&
      policy.refundMethod !== null
    ) {
      if (typeof policy.refundMethod !== "string") {
        throw createError(
          "refundMethod must be a string.",
          "RETURN_POLICY_INVALID_FIELD_TYPE"
        );
      }

      if (policy.refundMethod.trim() !== "") {
        throw createError(
          "refundMethod must not be provided when returnable is false.",
          "REFUND_METHOD_NOT_ALLOWED"
        );
      }
    }

    normalized.refundMethod = null;
  }

  /* =======================================================
     RETURN WINDOW
     -------------------------------------------------------
     SINGLE source of truth for the return period.
     Required when returnable === true.
     Integer 1–365.
  ======================================================= */

  if (normalized.returnable === true) {
    normalized.returnWindow = normalizeInteger(
      policy.returnWindow,
      "returnWindow",
      {
        min: RETURN_WINDOW_MIN,
        max: RETURN_WINDOW_MAX,
        required: true,
      }
    );
  } else {
    if (
      policy.returnWindow !== undefined &&
      policy.returnWindow !== null &&
      policy.returnWindow !== ""
    ) {
      throw createError(
        "returnWindow must not be provided when returnable is false.",
        "RETURN_WINDOW_NOT_ALLOWED"
      );
    }

    normalized.returnWindow = null;
  }

  /* =======================================================
     REPLACEMENT AVAILABLE
  ======================================================= */

  normalized.replacementAvailable = normalizeBoolean(
    policy.replacementAvailable,
    "replacementAvailable",
    { defaultValue: false }
  );

  /* =======================================================
     REFUND AVAILABLE
  ======================================================= */

  normalized.refundAvailable = normalizeBoolean(
    policy.refundAvailable,
    "refundAvailable",
    { defaultValue: false }
  );

  /* =======================================================
     NON-RETURNABLE CONDITIONS
     -------------------------------------------------------
     Optional explanation. Allowed on both returnable and
     non-returnable products.
  ======================================================= */

  normalized.nonReturnableConditions = normalizeString(
    policy.nonReturnableConditions,
    {
      field: "nonReturnableConditions",
      min: POLICY_TEXT_MIN_LENGTH,
      max: POLICY_TEXT_MAX_LENGTH,
      required: false,
    }
  );

  /* =======================================================
     REFUND PROCESSING TIME
     -------------------------------------------------------
     Required when refundAvailable === true.
  ======================================================= */

  if (normalized.refundAvailable === true) {
    normalized.refundProcessingTime = normalizeString(
      policy.refundProcessingTime,
      {
        field: "refundProcessingTime",
        min: REFUND_PROCESSING_TIME_MIN_LENGTH,
        max: REFUND_PROCESSING_TIME_MAX_LENGTH,
        required: true,
      }
    );
  } else {
    if (
      policy.refundProcessingTime !== undefined &&
      policy.refundProcessingTime !== null
    ) {
      if (typeof policy.refundProcessingTime !== "string") {
        throw createError(
          "refundProcessingTime must be a string.",
          "RETURN_POLICY_INVALID_FIELD_TYPE"
        );
      }

      if (policy.refundProcessingTime.trim() !== "") {
        throw createError(
          "refundProcessingTime must not be provided when refundAvailable is false.",
          "REFUND_PROCESSING_TIME_NOT_ALLOWED"
        );
      }
    }

    normalized.refundProcessingTime = null;
  }

  return normalized;
};

/* =========================================================
   BUSINESS VALIDATION
   ---------------------------------------------------------
   ✅ No references to `returnUntil`.
========================================================= */

const validateBusinessRules = (policy) => {
  const errors = [];

  /* BOOLEAN TYPES */
  [
    "cancellationAvailable",
    "returnable",
    "replacementAvailable",
    "refundAvailable",
  ].forEach((field) => {
    if (
      policy[field] !== undefined &&
      typeof policy[field] !== "boolean"
    ) {
      errors.push({
        field,
        message: `${field} must be a boolean.`,
      });
    }
  });

  /* CANCELLATION */
  if (policy.cancellationAvailable === true) {
    if (!policy.cancellationPolicy) {
      errors.push({
        field: "cancellationPolicy",
        message:
          "cancellationPolicy is required when cancellationAvailable is true.",
        required: true,
      });
    }
  }

  if (
    policy.cancellationAvailable === false &&
    policy.cancellationPolicy
  ) {
    errors.push({
      field: "cancellationPolicy",
      message:
        "cancellationPolicy must not be provided when cancellationAvailable is false.",
    });
  }

  /* RETURNABLE */
  if (policy.returnable === true) {
    const requiredFields = [
      "returnPolicy",
      "returnConditions",
      "refundMethod",
      "returnWindow",
    ];

    requiredFields.forEach((field) => {
      if (
        policy[field] === undefined ||
        policy[field] === null ||
        policy[field] === ""
      ) {
        errors.push({
          field,
          message: `${field} is required when returnable is true.`,
          required: true,
        });
      }
    });
  }

  /* RETURN NOT AVAILABLE */
  if (policy.returnable === false) {
    const forbiddenFields = [
      "returnPolicy",
      "returnConditions",
      "refundMethod",
      "returnWindow",
    ];

    forbiddenFields.forEach((field) => {
      if (
        policy[field] !== undefined &&
        policy[field] !== null &&
        policy[field] !== ""
      ) {
        errors.push({
          field,
          message: `${field} must not be provided when returnable is false.`,
        });
      }
    });
  }

  /* REFUND PROCESSING TIME */
  if (policy.refundAvailable === true) {
    if (
      policy.refundProcessingTime === undefined ||
      policy.refundProcessingTime === null ||
      policy.refundProcessingTime === ""
    ) {
      errors.push({
        field: "refundProcessingTime",
        message:
          "refundProcessingTime is required when refundAvailable is true.",
        required: true,
      });
    }
  }

  if (
    policy.refundAvailable === false &&
    policy.refundProcessingTime
  ) {
    errors.push({
      field: "refundProcessingTime",
      message:
        "refundProcessingTime must not be provided when refundAvailable is false.",
    });
  }

  /* REPLACEMENT */
  if (
    policy.replacementAvailable === true &&
    policy.returnable !== true
  ) {
    errors.push({
      field: "replacementAvailable",
      message:
        "replacementAvailable can be true only when returnable is true.",
    });
  }

  /* STRING LENGTHS */
  [
    "cancellationPolicy",
    "returnPolicy",
    "returnConditions",
    "nonReturnableConditions",
  ].forEach((field) => {
    if (
      policy[field] !== undefined &&
      policy[field] !== null
    ) {
      if (typeof policy[field] !== "string") {
        errors.push({
          field,
          message: `${field} must be a string.`,
        });
        return;
      }

      if (policy[field].length < POLICY_TEXT_MIN_LENGTH) {
        errors.push({
          field,
          message: `${field} must be at least ${POLICY_TEXT_MIN_LENGTH} characters.`,
        });
      }

      if (policy[field].length > POLICY_TEXT_MAX_LENGTH) {
        errors.push({
          field,
          message: `${field} must not exceed ${POLICY_TEXT_MAX_LENGTH} characters.`,
        });
      }
    }
  });

  /* REFUND METHOD / PROCESSING TIME LENGTHS */
  [
    { field: "refundMethod", min: REFUND_METHOD_MIN_LENGTH, max: REFUND_METHOD_MAX_LENGTH },
    {
      field: "refundProcessingTime",
      min: REFUND_PROCESSING_TIME_MIN_LENGTH,
      max: REFUND_PROCESSING_TIME_MAX_LENGTH,
    },
  ].forEach(({ field, min, max }) => {
    if (
      policy[field] !== undefined &&
      policy[field] !== null
    ) {
      if (typeof policy[field] !== "string") {
        errors.push({
          field,
          message: `${field} must be a string.`,
        });
      } else {
        if (policy[field].length < min) {
          errors.push({
            field,
            message: `${field} must be at least ${min} characters.`,
          });
        }

        if (policy[field].length > max) {
          errors.push({
            field,
            message: `${field} must not exceed ${max} characters.`,
          });
        }
      }
    }
  });

  /* RETURN WINDOW RANGE */
  if (
    policy.returnWindow !== undefined &&
    policy.returnWindow !== null
  ) {
    if (
      typeof policy.returnWindow !== "number" ||
      !Number.isInteger(policy.returnWindow)
    ) {
      errors.push({
        field: "returnWindow",
        message: "returnWindow must be a whole number.",
      });
    } else if (
      policy.returnWindow < RETURN_WINDOW_MIN ||
      policy.returnWindow > RETURN_WINDOW_MAX
    ) {
      errors.push({
        field: "returnWindow",
        message: `returnWindow must be between ${RETURN_WINDOW_MIN} and ${RETURN_WINDOW_MAX}.`,
      });
    }
  }

  return errors;
};

/* =========================================================
   RUN CENTRAL RETURN POLICY VALIDATOR
========================================================= */

const runReturnPolicyValidator = async (policy) => {
  if (typeof validateReturnPayload !== "function") {
    throw createError(
      "Return policy central validator is not configured.",
      "RETURN_POLICY_VALIDATOR_NOT_CONFIGURED",
      500
    );
  }

  const result = await validateReturnPayload(policy, {});

  if (result === true) {
    return { valid: true, errors: [] };
  }

  if (result && typeof result === "object" && "valid" in result) {
    return {
      valid: result.valid === true,
      errors: result.errors || [],
    };
  }

  if (result && typeof result === "object" && "success" in result) {
    return {
      valid: result.success === true,
      errors: result.errors || result.details || [],
    };
  }

  if (result === undefined) {
    return { valid: true, errors: [] };
  }

  return { valid: false, errors: [] };
};

/* =========================================================
   VALIDATE PRODUCT OWNERSHIP
========================================================= */

const validateProductOwnership = async (productId, sellerId) => {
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
      "PRODUCT_NOT_FOUND_OR_NOT_OWNED",
      404
    );
  }

  return product;
};

/* =========================================================
   ERROR HANDLER
========================================================= */

const handleError = (res, error) => {
  console.error("[SJR CROWNIA] Product Return Policy Error:", error);

  if (error?.statusCode) {
    return res.status(error.statusCode).json({
      success: false,
      message:
        error.message || "Unable to process return policy.",
      code: error.code || "PRODUCT_RETURN_POLICY_ERROR",
      ...(error.details !== undefined ? { details: error.details } : {}),
    });
  }

  if (error?.name === "SequelizeValidationError") {
    return res.status(422).json({
      success: false,
      message: "Return policy validation failed.",
      code: "PRODUCT_RETURN_POLICY_VALIDATION_ERROR",
      details:
        error.errors?.map((item) => ({
          field: item.path,
          message: item.message,
          value: item.value,
          validatorKey: item.validatorKey,
        })) || [],
    });
  }

  if (error?.name === "SequelizeUniqueConstraintError") {
    return res.status(409).json({
      success: false,
      message: "Return policy already exists for this product.",
      code: "PRODUCT_RETURN_POLICY_ALREADY_EXISTS",
      details:
        error.errors?.map((item) => ({
          field: item.path,
          message: item.message,
        })) || [],
    });
  }

  if (error?.name === "SequelizeForeignKeyConstraintError") {
    return res.status(422).json({
      success: false,
      message: "Invalid product reference.",
      code: "INVALID_PRODUCT_REFERENCE",
    });
  }

  if (error?.name === "SequelizeDatabaseError") {
    return res.status(500).json({
      success: false,
      message:
        "Database error while processing return policy.",
      code: "PRODUCT_RETURN_POLICY_DATABASE_ERROR",
    });
  }

  return res.status(500).json({
    success: false,
    message: "Unable to process return policy.",
    code: "PRODUCT_RETURN_POLICY_ERROR",
  });
};

/* =========================================================
   SAVE / UPDATE RETURN POLICY
========================================================= */

const saveReturnPolicy = async (req, res) => {
  try {
    const sellerId = requireSeller(req, res);
    if (!sellerId) return;

    const productId = validateProductId(req, res);
    if (!productId) return;

    const policy = getReturnPolicyData(req, res);
    if (!policy) return;

    const normalizedPolicy = normalizeReturnPolicy(policy);

    const businessErrors = validateBusinessRules(normalizedPolicy);

    if (businessErrors.length > 0) {
      return res.status(422).json({
        success: false,
        message: "Return policy validation failed.",
        code: "RETURN_POLICY_VALIDATION_ERROR",
        details: businessErrors,
      });
    }

    const validation = await runReturnPolicyValidator(normalizedPolicy);

    if (!validation.valid) {
      return res.status(422).json({
        success: false,
        message: "Return policy validation failed.",
        code: "RETURN_POLICY_CENTRAL_VALIDATION_ERROR",
        details: validation.errors || [],
      });
    }

    await validateProductOwnership(productId, sellerId);

    const saved = await upsertOne({
      Model: ProductReturnPolicy,
      productId,
      sellerId,
      data: normalizedPolicy,
    });

    return res.status(200).json({
      success: true,
      message: "Product return policy saved successfully.",
      code: "PRODUCT_RETURN_POLICY_SAVED",
      data: {
        productId,
        returnPolicy: saved,
      },
    });
  } catch (error) {
    return handleError(res, error);
  }
};

/* =========================================================
   GET RETURN POLICY
========================================================= */

const getReturnPolicy = async (req, res) => {
  try {
    const sellerId = requireSeller(req, res);
    if (!sellerId) return;

    const productId = validateProductId(req, res);
    if (!productId) return;

    await validateProductOwnership(productId, sellerId);

    const returnPolicy = await ProductReturnPolicy.findOne({
      where: { productId },
    });

    return res.status(200).json({
      success: true,
      message: "Product return policy fetched successfully.",
      code: "PRODUCT_RETURN_POLICY_FETCHED",
      data: {
        productId,
        returnPolicy: returnPolicy || null,
      },
    });
  } catch (error) {
    return handleError(res, error);
  }
};

/* =========================================================
   DELETE RETURN POLICY
========================================================= */

const deleteReturnPolicy = async (req, res) => {
  try {
    const sellerId = requireSeller(req, res);
    if (!sellerId) return;

    const productId = validateProductId(req, res);
    if (!productId) return;

    await validateProductOwnership(productId, sellerId);

    const existing = await ProductReturnPolicy.findOne({
      where: { productId },
    });

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: "Product return policy not found.",
        code: "PRODUCT_RETURN_POLICY_NOT_FOUND",
      });
    }

    await ProductReturnPolicy.destroy({
      where: { productId },
    });

    return res.status(200).json({
      success: true,
      message: "Product return policy deleted successfully.",
      code: "PRODUCT_RETURN_POLICY_DELETED",
      data: {
        productId,
        deleted: true,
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
  /* Main controllers */
  saveReturnPolicy,
  getReturnPolicy,
  deleteReturnPolicy,

  /* Backward-compatible aliases */
  upsertReturnPolicy: saveReturnPolicy,
  savePolicy: saveReturnPolicy,

  /* Helpers */
  getSellerId,
  requireSeller,
  validateProductId,
  isPlainObject,
  getReturnPolicyData,
  normalizeString,
  normalizeBoolean,
  normalizeInteger,
  normalizeReturnPolicy,
  validateAllowedFields,
  validateBusinessRules,
  runReturnPolicyValidator,
  validateProductOwnership,
  handleError,
};