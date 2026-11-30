"use strict";

const express = require("express");
const router = express.Router({ mergeParams: true });

/* =========================================================
   CONTROLLER
========================================================= */
const productDetailController = require(
  "../../../controllers/seller/product/productDetailController"
);

if (
  !productDetailController ||
  typeof productDetailController !== "object"
) {
  throw new TypeError(
    "productDetailController could not be loaded."
  );
}

const { saveDetails, getDetails, deleteDetails } = productDetailController;

if (typeof saveDetails !== "function") {
  throw new TypeError(
    "productDetailController.saveDetails must be a function."
  );
}

if (typeof getDetails !== "function") {
  throw new TypeError(
    "productDetailController.getDetails must be a function."
  );
}

/* =========================================================
   VALIDATION MIDDLEWARE
========================================================= */
const validatePayload = require(
  "../../../middleware/seller/validatePayload"
);

if (typeof validatePayload !== "function") {
  throw new TypeError(
    "middleware/seller/validatePayload must export a function."
  );
}

/* =========================================================
   LIMITS
========================================================= */
const LIMITS = Object.freeze({
  UUID_LENGTH: 36,

  DETAIL_MIN_LENGTH: 2,
  DETAIL_MAX_LENGTH: 10000,

  MATERIALS_MIN_LENGTH: 2,
  MATERIALS_MAX_LENGTH: 2000,

  IMPORTANT_INFORMATION_MIN_LENGTH: 2,
  IMPORTANT_INFORMATION_MAX_LENGTH: 10000,

  HIGHLIGHTS_MAX_COUNT: 20,
  HIGHLIGHT_MIN_LENGTH: 2,
  HIGHLIGHT_MAX_LENGTH: 200,

  FEATURES_MAX_COUNT: 30,
  FEATURE_MIN_LENGTH: 2,
  FEATURE_MAX_LENGTH: 200,
});

/* =========================================================
   UUID v4
========================================================= */
const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/* =========================================================
   ALLOWED BODY FIELDS
========================================================= */
const DETAIL_TEXT_FIELDS = Object.freeze([
  "ingredients",
  "benefits",
  "usage",
  "careInstructions",
  "safetyWarning",
  "whatsInTheBox",
  "materials",
  "importantInformation",
]);

const DETAIL_ARRAY_FIELDS = Object.freeze([
  "highlights",
  "features",
]);

const ALLOWED_DETAIL_FIELDS = new Set([
  ...DETAIL_TEXT_FIELDS,
  ...DETAIL_ARRAY_FIELDS,
]);

/* =========================================================
   CONDITIONAL REQUIRED FIELDS
========================================================= */
const CONDITIONAL_REQUIRED_FIELDS = new Set([
  "ingredients",
  "benefits",
  "usage",
  "careInstructions",
  "safetyWarning",
  "whatsInTheBox",
  "materials",
  "importantInformation",
  "highlights",
  "features",
]);

/* =========================================================
   HELPERS
========================================================= */
function isPlainObject(value) {
  if (value === null || typeof value !== "object") {
    return false;
  }

  if (Array.isArray(value)) {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);

  return (
    prototype === Object.prototype ||
    prototype === null
  );
}

function hasOwn(obj, key) {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

function hasValue(value) {
  if (value === undefined || value === null) {
    return false;
  }

  if (typeof value === "string") {
    return value.trim().length > 0;
  }

  if (Array.isArray(value)) {
    return value.length > 0;
  }

  return true;
}

function normalizeString(value) {
  if (typeof value !== "string") {
    return value;
  }

  return value.trim();
}

function validationError(
  res,
  {
    field,
    message,
    code = "PRODUCT_DETAIL_VALIDATION_ERROR",
    statusCode = 400,
    extra = {},
  }
) {
  return res.status(statusCode).json({
    success: false,
    code,
    field,
    message,
    ...extra,
  });
}

/* =========================================================
   PRODUCT ID VALIDATION
========================================================= */
function validateProductId(req, res, next) {
  if (!req.params || typeof req.params !== "object") {
    return validationError(res, {
      field: "params",
      message: "Route parameters are required.",
      code: "PARAMS_REQUIRED",
    });
  }

  const rawProductId = req.params.productId;

  if (
    rawProductId === undefined ||
    rawProductId === null
  ) {
    return validationError(res, {
      field: "params.productId",
      message: "Product ID is required.",
      code: "PRODUCT_ID_REQUIRED",
    });
  }

  if (typeof rawProductId !== "string") {
    return validationError(res, {
      field: "params.productId",
      message: "Product ID must be a string.",
      code: "INVALID_PRODUCT_ID_TYPE",
    });
  }

  const productId = rawProductId.trim();

  if (productId.length === 0) {
    return validationError(res, {
      field: "params.productId",
      message: "Product ID cannot be empty.",
      code: "PRODUCT_ID_EMPTY",
    });
  }

  if (productId.length < LIMITS.UUID_LENGTH) {
    return validationError(res, {
      field: "params.productId",
      message:
        `Product ID must contain exactly ${LIMITS.UUID_LENGTH} characters.`,
      code: "PRODUCT_ID_TOO_SHORT",
      extra: {
        min: LIMITS.UUID_LENGTH,
        actualLength: productId.length,
      },
    });
  }

  if (productId.length > LIMITS.UUID_LENGTH) {
    return validationError(res, {
      field: "params.productId",
      message:
        `Product ID must contain exactly ${LIMITS.UUID_LENGTH} characters.`,
      code: "PRODUCT_ID_TOO_LONG",
      extra: {
        max: LIMITS.UUID_LENGTH,
        actualLength: productId.length,
      },
    });
  }

  if (!UUID_V4_REGEX.test(productId)) {
    return validationError(res, {
      field: "params.productId",
      message: "Product ID must be a valid UUID v4.",
      code: "INVALID_PRODUCT_ID",
    });
  }

  /* Normalize UUID */
  req.params.productId = productId.toLowerCase();

  return next();
}

/* =========================================================
   BODY STRUCTURE
========================================================= */
function validateDetailBodyStructure(req, res, next) {
  if (
    req.body === undefined ||
    req.body === null
  ) {
    return validationError(res, {
      field: "body",
      message: "Product detail request body is required.",
      code: "PRODUCT_DETAIL_BODY_REQUIRED",
    });
  }

  if (!isPlainObject(req.body)) {
    return validationError(res, {
      field: "body",
      message:
        "Product detail request body must be a JSON object.",
      code: "INVALID_PRODUCT_DETAIL_BODY",
    });
  }

  if (Object.keys(req.body).length === 0) {
    return validationError(res, {
      field: "body",
      message:
        "Product detail request body cannot be empty.",
      code: "EMPTY_PRODUCT_DETAIL_BODY",
    });
  }

  return next();
}

/* =========================================================
   SELLER ID PROTECTION
========================================================= */
function rejectClientSellerId(req, res, next) {
  if (
    isPlainObject(req.body) &&
    hasOwn(req.body, "sellerId")
  ) {
    return validationError(res, {
      field: "body.sellerId",
      message:
        "sellerId must not be provided by the client. Seller identity comes from the authenticated JWT.",
      code: "CLIENT_SELLER_ID_NOT_ALLOWED",
    });
  }

  if (
    req.params &&
    hasOwn(req.params, "sellerId")
  ) {
    return validationError(res, {
      field: "params.sellerId",
      message:
        "sellerId must not be provided in route parameters.",
      code: "CLIENT_SELLER_ID_NOT_ALLOWED",
    });
  }

  if (
    req.query &&
    hasOwn(req.query, "sellerId")
  ) {
    return validationError(res, {
      field: "query.sellerId",
      message:
        "sellerId must not be provided in query parameters.",
      code: "CLIENT_SELLER_ID_NOT_ALLOWED",
    });
  }

  return next();
}

/* =========================================================
   UNKNOWN FIELD PROTECTION
   ---------------------------------------------------------
   ✅ productId is NOT allowed in the body (it lives in params).
========================================================= */
function rejectUnknownDetailFields(req, res, next) {
  const unknownFields = Object.keys(req.body).filter(
    (field) => !ALLOWED_DETAIL_FIELDS.has(field)
  );

  if (unknownFields.length > 0) {
    return validationError(res, {
      field: "body",
      message:
        "Request contains unsupported product detail field(s).",
      code: "UNKNOWN_PRODUCT_DETAIL_FIELDS",
      extra: {
        fields: unknownFields,
        allowedFields: [...ALLOWED_DETAIL_FIELDS],
      },
    });
  }

  return next();
}

/* =========================================================
   REQUIRED FIELD VALIDATION
   ---------------------------------------------------------
   ✅ Only validates against CONDITIONAL_REQUIRED_FIELDS.
   ✅ Never includes productId (it's not a detail field).
========================================================= */
function validateRequiredDetailFields(req, res, next) {
  const requiredFields = req.detailRequiredFields;

  if (requiredFields === undefined) {
    return next();
  }

  if (!Array.isArray(requiredFields)) {
    return validationError(res, {
      field: "requiredFields",
      message: "requiredFields must be an array.",
      code: "INVALID_REQUIRED_FIELDS",
    });
  }

  const invalidFields = requiredFields.filter(
    (field) =>
      typeof field !== "string" ||
      !CONDITIONAL_REQUIRED_FIELDS.has(field)
  );

  if (invalidFields.length > 0) {
    return validationError(res, {
      field: "requiredFields",
      message:
        "requiredFields contains unsupported product detail field(s).",
      code: "INVALID_REQUIRED_DETAIL_FIELDS",
      extra: {
        invalidFields,
        allowedFields: [
          ...CONDITIONAL_REQUIRED_FIELDS,
        ],
      },
    });
  }

  for (const field of requiredFields) {
    if (!hasOwn(req.body, field)) {
      return validationError(res, {
        field: `body.${field}`,
        message: `${field} is required.`,
        code: "PRODUCT_DETAIL_FIELD_REQUIRED",
        extra: {
          required: true,
        },
      });
    }

    const value = req.body[field];

    if (!hasValue(value)) {
      return validationError(res, {
        field: `body.${field}`,
        message: `${field} is required and cannot be empty.`,
        code: "PRODUCT_DETAIL_FIELD_REQUIRED",
        extra: {
          required: true,
        },
      });
    }
  }

  return next();
}

/* =========================================================
   TEXT FIELD VALIDATION
========================================================= */
function validateDetailTextFields(req, res, next) {
  for (const field of DETAIL_TEXT_FIELDS) {
    if (!hasOwn(req.body, field)) {
      continue;
    }

    const value = req.body[field];

    if (typeof value !== "string") {
      return validationError(res, {
        field: `body.${field}`,
        message: `${field} must be a string.`,
        code: "INVALID_PRODUCT_DETAIL_FIELD_TYPE",
      });
    }

    const trimmed = value.trim();

    if (trimmed.length === 0) {
      return validationError(res, {
        field: `body.${field}`,
        message: `${field} cannot be empty.`,
        code: "EMPTY_PRODUCT_DETAIL_FIELD",
      });
    }

    let min = LIMITS.DETAIL_MIN_LENGTH;
    let max = LIMITS.DETAIL_MAX_LENGTH;

    if (field === "materials") {
      min = LIMITS.MATERIALS_MIN_LENGTH;
      max = LIMITS.MATERIALS_MAX_LENGTH;
    }

    if (field === "importantInformation") {
      min = LIMITS.IMPORTANT_INFORMATION_MIN_LENGTH;
      max = LIMITS.IMPORTANT_INFORMATION_MAX_LENGTH;
    }

    if (trimmed.length < min) {
      return validationError(res, {
        field: `body.${field}`,
        message:
          `${field} must contain at least ${min} characters.`,
        code: "PRODUCT_DETAIL_MIN_LENGTH",
        extra: {
          required: true,
          min,
          actualLength: trimmed.length,
        },
      });
    }

    if (trimmed.length > max) {
      return validationError(res, {
        field: `body.${field}`,
        message:
          `${field} must not exceed ${max} characters.`,
        code: "PRODUCT_DETAIL_MAX_LENGTH",
        extra: {
          max,
          actualLength: trimmed.length,
        },
      });
    }

    req.body[field] = normalizeString(trimmed);
  }

  return next();
}

/* =========================================================
   ARRAY FIELD VALIDATION
========================================================= */
function validateDetailArrayFields(req, res, next) {
  for (const field of DETAIL_ARRAY_FIELDS) {
    if (!hasOwn(req.body, field)) {
      continue;
    }

    const value = req.body[field];

    if (!Array.isArray(value)) {
      return validationError(res, {
        field: `body.${field}`,
        message: `${field} must be an array.`,
        code: "INVALID_PRODUCT_DETAIL_ARRAY",
      });
    }

    const maxCount =
      field === "highlights"
        ? LIMITS.HIGHLIGHTS_MAX_COUNT
        : LIMITS.FEATURES_MAX_COUNT;

    const itemMin =
      field === "highlights"
        ? LIMITS.HIGHLIGHT_MIN_LENGTH
        : LIMITS.FEATURE_MIN_LENGTH;

    const itemMax =
      field === "highlights"
        ? LIMITS.HIGHLIGHT_MAX_LENGTH
        : LIMITS.FEATURE_MAX_LENGTH;

    if (value.length > maxCount) {
      return validationError(res, {
        field: `body.${field}`,
        message:
          `${field} must not contain more than ${maxCount} items.`,
        code: "PRODUCT_DETAIL_ARRAY_MAX",
        extra: {
          max: maxCount,
          actual: value.length,
        },
      });
    }

    const normalizedItems = [];
    const duplicateMap = new Set();

    for (let i = 0; i < value.length; i += 1) {
      const item = value[i];

      if (typeof item !== "string") {
        return validationError(res, {
          field: `body.${field}[${i}]`,
          message:
            `${field}[${i}] must be a string.`,
          code: "INVALID_PRODUCT_DETAIL_ITEM_TYPE",
        });
      }

      const trimmed = item.trim();

      if (trimmed.length === 0) {
        return validationError(res, {
          field: `body.${field}[${i}]`,
          message:
            `${field}[${i}] cannot be empty.`,
          code: "EMPTY_PRODUCT_DETAIL_ITEM",
        });
      }

      if (trimmed.length < itemMin) {
        return validationError(res, {
          field: `body.${field}[${i}]`,
          message:
            `${field}[${i}] must contain at least ${itemMin} characters.`,
          code: "PRODUCT_DETAIL_ITEM_MIN_LENGTH",
          extra: {
            min: itemMin,
            actualLength: trimmed.length,
          },
        });
      }

      if (trimmed.length > itemMax) {
        return validationError(res, {
          field: `body.${field}[${i}]`,
          message:
            `${field}[${i}] must not exceed ${itemMax} characters.`,
          code: "PRODUCT_DETAIL_ITEM_MAX_LENGTH",
          extra: {
            max: itemMax,
            actualLength: trimmed.length,
          },
        });
      }

      const duplicateKey = trimmed.toLocaleLowerCase();

      if (duplicateMap.has(duplicateKey)) {
        return validationError(res, {
          field: `body.${field}[${i}]`,
          message:
            `${field} cannot contain duplicate items.`,
          code: "DUPLICATE_PRODUCT_DETAIL_ITEM",
          extra: {
            value: trimmed,
          },
        });
      }

      duplicateMap.add(duplicateKey);
      normalizedItems.push(trimmed);
    }

    req.body[field] = normalizedItems;
  }

  return next();
}

/* =========================================================
   ✅ FINAL VALIDATOR (FIXED)
   ---------------------------------------------------------
   - No longer calls validateDetailPayload (which required
     productId in the body — wrong for this endpoint).
   - Controller already validates via its own pipeline.
========================================================= */
function validateProductDetailPayload(req, res, next) {
  // Middleware chain already validated text/array/unknown/required.
  // The controller will run its own central validator with productId
  // from req.params. Nothing more to do here.
  return next();
}

/* =========================================================
   CREATE / UPDATE PRODUCT DETAILS
========================================================= */
router.post(
  "/:productId/details",

  validateProductId,
  validateDetailBodyStructure,
  rejectClientSellerId,
  rejectUnknownDetailFields,
  validateRequiredDetailFields,
  validateDetailTextFields,
  validateDetailArrayFields,
  validateProductDetailPayload,

  saveDetails
);

/* =========================================================
   GET PRODUCT DETAILS
========================================================= */
router.get(
  "/:productId/details",
  validateProductId,
  getDetails
);

/* =========================================================
   DELETE PRODUCT DETAILS
========================================================= */
if (typeof deleteDetails === "function") {
  router.delete(
    "/:productId/details",
    validateProductId,
    deleteDetails
  );
}

/* =========================================================
   EXPORT
========================================================= */
module.exports = router;