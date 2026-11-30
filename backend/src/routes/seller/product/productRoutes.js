"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER MAIN PRODUCT ROUTES

   FILE:
   src/routes/seller/product/productRoutes.js

   MOUNTED AT:
   /api/seller/products

   ✅ FIXES IN THIS VERSION
   ---------------------------------------------------------
   • validateProductListQuery now actually calls next().
     Previously it always returned early because
     validateAllowedQueryFields returned undefined.
   • Every query sub-validator now guards `typeof value`.
   • Duplicate query parameter (array) values are rejected
     consistently instead of crashing with `.trim()`.
   • validateAllowedQueryFields returns a boolean.
   • res.headersSent is checked defensively everywhere.
========================================================= */

const express = require("express");
const router = express.Router();

/* =========================================================
   CONTROLLERS
========================================================= */

const productController = require(
  "../../../controllers/seller/product/productController"
);

/* =========================================================
   GENERIC VALIDATION MIDDLEWARE
========================================================= */

const validatePayload = require(
  "../../../middleware/seller/validatePayload"
);

/* =========================================================
   PRODUCT VALIDATORS
========================================================= */

const {
  validateProductForSubmission,
  validateProductForUpdate,
} = require(
  "../../../validators/seller/product/productValidator"
);

/* =========================================================
   CHILD VALIDATORS
========================================================= */

const { validateVariantArray } = require(
  "../../../validators/seller/product/productVariantValidator"
);

const { validateMediaArray } = require(
  "../../../validators/seller/product/productMediaValidator"
);

const { validateNutritionPayload } = require(
  "../../../validators/seller/product/productNutritionValidator"
);

const { validateSpecificationArray } = require(
  "../../../validators/seller/product/productSpecificationValidator"
);

/* =========================================================
   STARTUP SANITY CHECKS
========================================================= */

const requiredControllerMethods = Object.freeze([
  "createProduct",
  "createProductsBulk",
  "listProducts",
  "getProduct",
  "updateProduct",
  "patchProduct",
  "deleteProduct",
]);

for (const methodName of requiredControllerMethods) {
  if (typeof productController?.[methodName] !== "function") {
    throw new TypeError(
      `[SJR CROWNIA] productController.${methodName} must be a function.`
    );
  }
}

const requiredValidators = Object.freeze([
  ["validateProductForSubmission", validateProductForSubmission],
  ["validateProductForUpdate", validateProductForUpdate],
  ["validateVariantArray", validateVariantArray],
  ["validateMediaArray", validateMediaArray],
  ["validateNutritionPayload", validateNutritionPayload],
  ["validateSpecificationArray", validateSpecificationArray],
]);

for (const [name, validator] of requiredValidators) {
  if (typeof validator !== "function") {
    throw new TypeError(
      `[SJR CROWNIA] ${name} must be a function.`
    );
  }
}

/* =========================================================
   CONSTANTS
========================================================= */

const LIMITS = Object.freeze({
  /* UUID */
  UUID_MIN_LENGTH: 36,
  UUID_MAX_LENGTH: 36,

  /* SEARCH */
  SEARCH_MIN_LENGTH: 1,
  SEARCH_MAX_LENGTH: 180,

  /* PAGINATION */
  PAGE_MIN: 1,
  PAGE_MAX: 1_000_000,

  LIMIT_MIN: 1,
  LIMIT_MAX: 100,

  /* SORT */
  SORT_BY_MIN_LENGTH: 1,
  SORT_BY_MAX_LENGTH: 50,

  SORT_ORDER_MIN_LENGTH: 3,
  SORT_ORDER_MAX_LENGTH: 4,

  /* STATUS */
  STATUS_MIN_LENGTH: 4,
  STATUS_MAX_LENGTH: 10,

  /* QUERY */
  MAX_QUERY_KEYS: 20,

  /* BOOLEAN */
  BOOLEAN_VALUES: Object.freeze([
    "true",
    "false",
  ]),
});

/* =========================================================
   UUID V4
========================================================= */

const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/* =========================================================
   PRODUCT STATUS
========================================================= */

const PRODUCT_STATUS_VALUES = Object.freeze([
  "DRAFT",
  "PENDING",
  "ACTIVE",
  "INACTIVE",
  "REJECTED",
]);

/* =========================================================
   SORT ORDER
========================================================= */

const SORT_ORDER_VALUES = Object.freeze([
  "ASC",
  "DESC",
]);

/* =========================================================
   ALLOWED SORT FIELDS
========================================================= */

const SORT_BY_VALUES = Object.freeze([
  "createdAt",
  "updatedAt",
  "name",
  "price",
  "stockQuantity",
  "status",
]);

/* =========================================================
   ALLOWED PRODUCT LIST QUERY FIELDS
========================================================= */

const ALLOWED_QUERY_FIELDS = new Set([
  "search",
  "status",
  "categoryId",
  "subcategoryId",
  "subSubcategoryId",
  "isDraft",
  "page",
  "limit",
  "sortBy",
  "sortOrder",
]);

/* =========================================================
   CLIENT CONTROLLED FIELDS
========================================================= */

const PROTECTED_CLIENT_FIELDS = Object.freeze([
  "sellerId",
  "id",
  "productId",
  "status",
]);

/* =========================================================
   HELPERS
========================================================= */

function isPlainObject(value) {
  if (value === null || typeof value !== "object") return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function isEmptyObject(value) {
  return isPlainObject(value) && Object.keys(value).length === 0;
}

function hasOwn(object, property) {
  return (
    object !== null &&
    object !== undefined &&
    Object.prototype.hasOwnProperty.call(object, property)
  );
}

function isNonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function isUUIDv4(value) {
  return (
    typeof value === "string" &&
    value.length === LIMITS.UUID_MAX_LENGTH &&
    value.length >= LIMITS.UUID_MIN_LENGTH &&
    UUID_V4_REGEX.test(value)
  );
}

function isBooleanQuery(value) {
  return (
    typeof value === "string" &&
    LIMITS.BOOLEAN_VALUES.includes(value.trim().toLowerCase())
  );
}

function isSafeIntegerString(value) {
  if (typeof value !== "string") return false;
  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) return false;
  const number = Number(normalized);
  return Number.isSafeInteger(number);
}

function sendValidationError(res, { code, message, field = null, details = null }) {
  /* Defensive: if a response was already sent, do not attempt to
     send another — that would throw ERR_HTTP_HEADERS_SENT. */
  if (res.headersSent) return res;

  return res.status(400).json({
    success: false,
    code,
    message,
    ...(field !== null ? { field } : {}),
    ...(details !== null ? { details } : {}),
  });
}

/* =========================================================
   ✅ TYPE GUARD FOR QUERY VALUES
   ---------------------------------------------------------
   Express parses `?a=1&a=2` as `req.query.a = ["1","2"]`.
   All sub-validators must reject arrays BEFORE calling
   string methods like `.trim()`.
========================================================= */

function ensureSingleStringQueryValue(value, field, res) {
  if (Array.isArray(value)) {
    sendValidationError(res, {
      code: "DUPLICATE_QUERY_PARAMETER",
      field,
      message: `${field} must be provided only once.`,
    });
    return false;
  }

  if (typeof value !== "string") {
    sendValidationError(res, {
      code: "INVALID_QUERY_VALUE_TYPE",
      field,
      message: `${field} must be a string.`,
    });
    return false;
  }

  return true;
}

/* Backward-compatible alias (kept for callers that expect
   the older name). */
const validateSingleQueryValue = ensureSingleStringQueryValue;

/* =========================================================
   PRODUCT ID VALIDATION
========================================================= */

function validateProductId(req, res, next) {
  const productId = req.params?.productId;

  if (productId === undefined || productId === null || productId === "") {
    return sendValidationError(res, {
      code: "PRODUCT_ID_REQUIRED",
      field: "productId",
      message: "Product ID is required.",
    });
  }

  if (typeof productId !== "string") {
    return sendValidationError(res, {
      code: "INVALID_PRODUCT_ID_TYPE",
      field: "productId",
      message: "Product ID must be a string.",
    });
  }

  const normalizedProductId = productId.trim();

  if (normalizedProductId.length < LIMITS.UUID_MIN_LENGTH) {
    return sendValidationError(res, {
      code: "PRODUCT_ID_TOO_SHORT",
      field: "productId",
      message: `Product ID must contain at least ${LIMITS.UUID_MIN_LENGTH} characters.`,
    });
  }

  if (normalizedProductId.length > LIMITS.UUID_MAX_LENGTH) {
    return sendValidationError(res, {
      code: "PRODUCT_ID_TOO_LONG",
      field: "productId",
      message: `Product ID must not exceed ${LIMITS.UUID_MAX_LENGTH} characters.`,
    });
  }

  if (!isUUIDv4(normalizedProductId)) {
    return sendValidationError(res, {
      code: "INVALID_PRODUCT_ID",
      field: "productId",
      message: "Product ID must be a valid UUID v4.",
    });
  }

  req.params.productId = normalizedProductId.toLowerCase();

  return next();
}

/* =========================================================
   SELLER ID PROTECTION
========================================================= */

function rejectClientSellerId(req, res, next) {
  if (isPlainObject(req.body) && hasOwn(req.body, "sellerId")) {
    return sendValidationError(res, {
      code: "SELLER_ID_NOT_ALLOWED",
      field: "sellerId",
      message:
        "sellerId must not be provided by the client. Seller identity comes from the authenticated JWT.",
    });
  }

  if (req.params && hasOwn(req.params, "sellerId")) {
    return sendValidationError(res, {
      code: "SELLER_ID_NOT_ALLOWED",
      field: "sellerId",
      message:
        "sellerId must not be provided in route parameters. Seller identity comes from the authenticated JWT.",
    });
  }

  if (req.query && hasOwn(req.query, "sellerId")) {
    return sendValidationError(res, {
      code: "SELLER_ID_NOT_ALLOWED",
      field: "sellerId",
      message:
        "sellerId must not be provided in query parameters. Seller identity comes from the authenticated JWT.",
    });
  }

  return next();
}

/* =========================================================
   CREATE CLIENT CONTROLLED FIELD PROTECTION
========================================================= */

function rejectClientControlledCreateFields(req, res, next) {
  const body = req.body;

  if (!isPlainObject(body)) return next();

  for (const field of PROTECTED_CLIENT_FIELDS) {
    if (hasOwn(body, field)) {
      return sendValidationError(res, {
        code: "CLIENT_CONTROLLED_FIELD_NOT_ALLOWED",
        field,
        message:
          `"${field}" must not be provided when creating a product. This field is controlled by the backend.`,
      });
    }
  }

  return next();
}

/* =========================================================
   UPDATE CLIENT CONTROLLED FIELD PROTECTION
========================================================= */

function rejectClientControlledUpdateFields(req, res, next) {
  const body = req.body;

  if (!isPlainObject(body)) return next();

  const updateProtectedFields = [
    "sellerId",
    "id",
    "productId",
    "status",
  ];

  for (const field of updateProtectedFields) {
    if (hasOwn(body, field)) {
      return sendValidationError(res, {
        code: "CLIENT_CONTROLLED_FIELD_NOT_ALLOWED",
        field,
        message:
          `"${field}" must not be provided in the product update body. This field is controlled by the backend.`,
      });
    }
  }

  return next();
}

/* =========================================================
   BODY STRUCTURE
========================================================= */

function validateCreateBodyStructure(req, res, next) {
  const body = req.body;

  if (body === undefined || body === null) {
    return sendValidationError(res, {
      code: "PRODUCT_BODY_REQUIRED",
      field: "body",
      message: "Product request body is required.",
    });
  }

  if (!isPlainObject(body)) {
    return sendValidationError(res, {
      code: "INVALID_PRODUCT_BODY",
      field: "body",
      message: "Product request body must be a JSON object.",
    });
  }

  if (isEmptyObject(body)) {
    return sendValidationError(res, {
      code: "EMPTY_PRODUCT_BODY",
      field: "body",
      message: "Product request body cannot be empty.",
    });
  }

  return next();
}

function validateUpdateBodyStructure(req, res, next) {
  const body = req.body;

  if (body === undefined || body === null) {
    return sendValidationError(res, {
      code: "PRODUCT_UPDATE_BODY_REQUIRED",
      field: "body",
      message: "Product update request body is required.",
    });
  }

  if (!isPlainObject(body)) {
    return sendValidationError(res, {
      code: "INVALID_PRODUCT_UPDATE_BODY",
      field: "body",
      message: "Product update body must be a JSON object.",
    });
  }

  if (isEmptyObject(body)) {
    return sendValidationError(res, {
      code: "EMPTY_PRODUCT_UPDATE_BODY",
      field: "body",
      message: "Product update body cannot be empty.",
    });
  }

  return next();
}

/* =========================================================
   BULK BODY STRUCTURE
========================================================= */

function validateBulkBodyStructure(req, res, next) {
  const body = req.body;

  if (body === undefined || body === null) {
    return sendValidationError(res, {
      code: "PRODUCT_BULK_BODY_REQUIRED",
      field: "body",
      message: "Product bulk request body is required.",
    });
  }

  if (!Array.isArray(body)) {
    return sendValidationError(res, {
      code: "INVALID_PRODUCT_BULK_BODY",
      field: "body",
      message: "Product bulk request body must be a JSON array.",
    });
  }

  if (body.length === 0) {
    return sendValidationError(res, {
      code: "EMPTY_PRODUCT_BULK_BODY",
      field: "body",
      message: "Product bulk request body cannot be empty.",
    });
  }

  return next();
}

/* =========================================================
   ✅ QUERY UNKNOWN FIELD VALIDATION
   ---------------------------------------------------------
   Returns TRUE on success, FALSE on failure.
   Never calls a fake next() and never hangs.
========================================================= */

function validateAllowedQueryFields(req, res) {
  const query = req.query || {};
  const queryKeys = Object.keys(query);

  if (queryKeys.length > LIMITS.MAX_QUERY_KEYS) {
    sendValidationError(res, {
      code: "TOO_MANY_QUERY_PARAMETERS",
      field: "query",
      message: `A maximum of ${LIMITS.MAX_QUERY_KEYS} query parameters is allowed.`,
    });
    return false;
  }

  for (const field of queryKeys) {
    if (!ALLOWED_QUERY_FIELDS.has(field)) {
      sendValidationError(res, {
        code: "UNSUPPORTED_QUERY_FIELD",
        field,
        message: `Unsupported product list query field "${field}".`,
        details: {
          allowed: [...ALLOWED_QUERY_FIELDS],
        },
      });
      return false;
    }

    if (!ensureSingleStringQueryValue(query[field], field, res)) {
      return false;
    }
  }

  return true;
}

/* =========================================================
   SEARCH VALIDATION
========================================================= */

function validateSearchQuery(req, res) {
  if (req.query.search === undefined) return true;

  if (!ensureSingleStringQueryValue(req.query.search, "search", res)) {
    return false;
  }

  const search = req.query.search.trim();

  if (search.length < LIMITS.SEARCH_MIN_LENGTH) {
    sendValidationError(res, {
      code: "SEARCH_TOO_SHORT",
      field: "search",
      message: `search must contain at least ${LIMITS.SEARCH_MIN_LENGTH} character.`,
    });
    return false;
  }

  if (search.length > LIMITS.SEARCH_MAX_LENGTH) {
    sendValidationError(res, {
      code: "SEARCH_TOO_LONG",
      field: "search",
      message: `search must not exceed ${LIMITS.SEARCH_MAX_LENGTH} characters.`,
    });
    return false;
  }

  req.query.search = search;
  return true;
}

/* =========================================================
   STATUS VALIDATION
========================================================= */

function validateStatusQuery(req, res) {
  if (req.query.status === undefined) return true;

  if (!ensureSingleStringQueryValue(req.query.status, "status", res)) {
    return false;
  }

  const status = req.query.status.trim().toUpperCase();

  if (status.length < LIMITS.STATUS_MIN_LENGTH) {
    sendValidationError(res, {
      code: "STATUS_TOO_SHORT",
      field: "status",
      message: `status must contain at least ${LIMITS.STATUS_MIN_LENGTH} characters.`,
    });
    return false;
  }

  if (status.length > LIMITS.STATUS_MAX_LENGTH) {
    sendValidationError(res, {
      code: "STATUS_TOO_LONG",
      field: "status",
      message: `status must not exceed ${LIMITS.STATUS_MAX_LENGTH} characters.`,
    });
    return false;
  }

  if (!PRODUCT_STATUS_VALUES.includes(status)) {
    sendValidationError(res, {
      code: "INVALID_PRODUCT_STATUS",
      field: "status",
      message: "Invalid product status.",
      details: { allowed: PRODUCT_STATUS_VALUES },
    });
    return false;
  }

  req.query.status = status;
  return true;
}

/* =========================================================
   CATEGORY UUID QUERY VALIDATION
========================================================= */

function validateCategoryQueryIds(req, res) {
  const fields = ["categoryId", "subcategoryId", "subSubcategoryId"];

  for (const field of fields) {
    if (req.query[field] === undefined) continue;

    if (!ensureSingleStringQueryValue(req.query[field], field, res)) {
      return false;
    }

    const value = req.query[field].trim();

    if (value.length < LIMITS.UUID_MIN_LENGTH) {
      sendValidationError(res, {
        code: "CATEGORY_UUID_TOO_SHORT",
        field,
        message: `${field} must contain at least ${LIMITS.UUID_MIN_LENGTH} characters.`,
      });
      return false;
    }

    if (value.length > LIMITS.UUID_MAX_LENGTH) {
      sendValidationError(res, {
        code: "CATEGORY_UUID_TOO_LONG",
        field,
        message: `${field} must not exceed ${LIMITS.UUID_MAX_LENGTH} characters.`,
      });
      return false;
    }

    if (!isUUIDv4(value)) {
      sendValidationError(res, {
        code: "INVALID_CATEGORY_UUID",
        field,
        message: `${field} must be a valid UUID v4.`,
      });
      return false;
    }

    req.query[field] = value.toLowerCase();
  }

  return true;
}

/* =========================================================
   isDraft VALIDATION
========================================================= */

function validateIsDraftQuery(req, res) {
  if (req.query.isDraft === undefined) return true;

  if (!ensureSingleStringQueryValue(req.query.isDraft, "isDraft", res)) {
    return false;
  }

  if (!isBooleanQuery(req.query.isDraft)) {
    sendValidationError(res, {
      code: "INVALID_IS_DRAFT",
      field: "isDraft",
      message: "isDraft must be true or false.",
      details: { allowed: LIMITS.BOOLEAN_VALUES },
    });
    return false;
  }

  req.query.isDraft = req.query.isDraft.trim().toLowerCase();
  return true;
}

/* =========================================================
   PAGE VALIDATION
========================================================= */

function validatePageQuery(req, res) {
  if (req.query.page === undefined) return true;

  if (!ensureSingleStringQueryValue(req.query.page, "page", res)) {
    return false;
  }

  const value = req.query.page.trim();

  if (!isSafeIntegerString(value)) {
    sendValidationError(res, {
      code: "INVALID_PAGE",
      field: "page",
      message: `page must be an integer between ${LIMITS.PAGE_MIN} and ${LIMITS.PAGE_MAX}.`,
    });
    return false;
  }

  const page = Number(value);

  if (page < LIMITS.PAGE_MIN || page > LIMITS.PAGE_MAX) {
    sendValidationError(res, {
      code: "INVALID_PAGE",
      field: "page",
      message: `page must be an integer between ${LIMITS.PAGE_MIN} and ${LIMITS.PAGE_MAX}.`,
    });
    return false;
  }

  req.query.page = String(page);
  return true;
}

/* =========================================================
   LIMIT VALIDATION
========================================================= */

function validateLimitQuery(req, res) {
  if (req.query.limit === undefined) return true;

  if (!ensureSingleStringQueryValue(req.query.limit, "limit", res)) {
    return false;
  }

  const value = req.query.limit.trim();

  if (!isSafeIntegerString(value)) {
    sendValidationError(res, {
      code: "INVALID_LIMIT",
      field: "limit",
      message: `limit must be an integer between ${LIMITS.LIMIT_MIN} and ${LIMITS.LIMIT_MAX}.`,
    });
    return false;
  }

  const limit = Number(value);

  if (limit < LIMITS.LIMIT_MIN || limit > LIMITS.LIMIT_MAX) {
    sendValidationError(res, {
      code: "INVALID_LIMIT",
      field: "limit",
      message: `limit must be an integer between ${LIMITS.LIMIT_MIN} and ${LIMITS.LIMIT_MAX}.`,
    });
    return false;
  }

  req.query.limit = String(limit);
  return true;
}

/* =========================================================
   SORT BY VALIDATION
========================================================= */

function validateSortByQuery(req, res) {
  if (req.query.sortBy === undefined) return true;

  if (!ensureSingleStringQueryValue(req.query.sortBy, "sortBy", res)) {
    return false;
  }

  const sortBy = req.query.sortBy.trim();

  if (sortBy.length < LIMITS.SORT_BY_MIN_LENGTH) {
    sendValidationError(res, {
      code: "SORT_BY_TOO_SHORT",
      field: "sortBy",
      message: `sortBy must contain at least ${LIMITS.SORT_BY_MIN_LENGTH} character.`,
    });
    return false;
  }

  if (sortBy.length > LIMITS.SORT_BY_MAX_LENGTH) {
    sendValidationError(res, {
      code: "SORT_BY_TOO_LONG",
      field: "sortBy",
      message: `sortBy must not exceed ${LIMITS.SORT_BY_MAX_LENGTH} characters.`,
    });
    return false;
  }

  if (!SORT_BY_VALUES.includes(sortBy)) {
    sendValidationError(res, {
      code: "INVALID_SORT_BY",
      field: "sortBy",
      message: "Invalid sortBy field.",
      details: { allowed: SORT_BY_VALUES },
    });
    return false;
  }

  req.query.sortBy = sortBy;
  return true;
}

/* =========================================================
   SORT ORDER VALIDATION
========================================================= */

function validateSortOrderQuery(req, res) {
  if (req.query.sortOrder === undefined) return true;

  if (!ensureSingleStringQueryValue(req.query.sortOrder, "sortOrder", res)) {
    return false;
  }

  const sortOrder = req.query.sortOrder.trim().toUpperCase();

  if (sortOrder.length < LIMITS.SORT_ORDER_MIN_LENGTH) {
    sendValidationError(res, {
      code: "SORT_ORDER_TOO_SHORT",
      field: "sortOrder",
      message: `sortOrder must contain at least ${LIMITS.SORT_ORDER_MIN_LENGTH} characters.`,
    });
    return false;
  }

  if (sortOrder.length > LIMITS.SORT_ORDER_MAX_LENGTH) {
    sendValidationError(res, {
      code: "SORT_ORDER_TOO_LONG",
      field: "sortOrder",
      message: `sortOrder must not exceed ${LIMITS.SORT_ORDER_MAX_LENGTH} characters.`,
    });
    return false;
  }

  if (!SORT_ORDER_VALUES.includes(sortOrder)) {
    sendValidationError(res, {
      code: "INVALID_SORT_ORDER",
      field: "sortOrder",
      message: "sortOrder must be ASC or DESC.",
      details: { allowed: SORT_ORDER_VALUES },
    });
    return false;
  }

  req.query.sortOrder = sortOrder;
  return true;
}

/* =========================================================
   COMPLETE PRODUCT LIST QUERY VALIDATION
   ---------------------------------------------------------
   ✅ FIX: previously always returned early because
   validateAllowedQueryFields did not return a boolean.
   Now every sub-validator returns true/false and we call
   next() only when everything passes.
========================================================= */

function validateProductListQuery(req, res, next) {
  if (!validateAllowedQueryFields(req, res)) return;

  if (!validateSearchQuery(req, res)) return;
  if (!validateStatusQuery(req, res)) return;
  if (!validateCategoryQueryIds(req, res)) return;
  if (!validateIsDraftQuery(req, res)) return;
  if (!validatePageQuery(req, res)) return;
  if (!validateLimitQuery(req, res)) return;
  if (!validateSortByQuery(req, res)) return;
  if (!validateSortOrderQuery(req, res)) return;

  return next();
}

/* =========================================================
   VALIDATION CHAINS
========================================================= */

/* =========================================================
   CREATE PRODUCT
========================================================= */

const validateCreateProduct = [
  validateCreateBodyStructure,
  rejectClientSellerId,
  rejectClientControlledCreateFields,

  validatePayload(
    validateProductForSubmission,
    {
      field: "body",
      message: "Product validation failed.",
      code: "PRODUCT_VALIDATION_ERROR",
      attachAs: "validatedProduct",
      required: true,
      allowEmpty: false,
    }
  ),

  validatePayload(
    validateVariantArray,
    {
      field: "body.variants",
      message: "Product variant validation failed.",
      code: "PRODUCT_VARIANT_VALIDATION_ERROR",
      attachAs: "validatedVariants",
      required: false,
      allowEmpty: true,
    }
  ),

  validatePayload(
    validateMediaArray,
    {
      field: "body.media",
      message: "Product media validation failed.",
      code: "PRODUCT_MEDIA_VALIDATION_ERROR",
      attachAs: "validatedMedia",
      required: false,
      allowEmpty: true,
    }
  ),

  validatePayload(
    validateSpecificationArray,
    {
      field: "body.specifications",
      message: "Product specification validation failed.",
      code: "PRODUCT_SPECIFICATION_VALIDATION_ERROR",
      attachAs: "validatedSpecifications",
      required: false,
      allowEmpty: true,
    }
  ),

  validatePayload(
    validateNutritionPayload,
    {
      field: "body.nutrition",
      message: "Product nutrition validation failed.",
      code: "PRODUCT_NUTRITION_VALIDATION_ERROR",
      attachAs: "validatedNutrition",
      required: false,
      allowEmpty: true,
    }
  ),
];

/* =========================================================
   UPDATE PRODUCT
========================================================= */

const validateUpdateProduct = [
  validateUpdateBodyStructure,
  rejectClientSellerId,
  rejectClientControlledUpdateFields,

  validatePayload(
    validateProductForUpdate,
    {
      field: "body",
      message: "Product update validation failed.",
      code: "PRODUCT_UPDATE_VALIDATION_ERROR",
      attachAs: "validatedProduct",
      required: true,
      allowEmpty: false,
    }
  ),

  validatePayload(
    validateVariantArray,
    {
      field: "body.variants",
      message: "Product variant validation failed.",
      code: "PRODUCT_VARIANT_VALIDATION_ERROR",
      attachAs: "validatedVariants",
      required: false,
      allowEmpty: true,
    }
  ),

  validatePayload(
    validateMediaArray,
    {
      field: "body.media",
      message: "Product media validation failed.",
      code: "PRODUCT_MEDIA_VALIDATION_ERROR",
      attachAs: "validatedMedia",
      required: false,
      allowEmpty: true,
    }
  ),

  validatePayload(
    validateSpecificationArray,
    {
      field: "body.specifications",
      message: "Product specification validation failed.",
      code: "PRODUCT_SPECIFICATION_VALIDATION_ERROR",
      attachAs: "validatedSpecifications",
      required: false,
      allowEmpty: true,
    }
  ),

  validatePayload(
    validateNutritionPayload,
    {
      field: "body.nutrition",
      message: "Product nutrition validation failed.",
      code: "PRODUCT_NUTRITION_VALIDATION_ERROR",
      attachAs: "validatedNutrition",
      required: false,
      allowEmpty: true,
    }
  ),
];

/* =========================================================
   BULK CREATE
========================================================= */

const validateCreateProductsBulk = [
  validateBulkBodyStructure,
];

/* =========================================================
   ROUTES
========================================================= */

/* =========================================================
   BULK CREATE
   POST /api/seller/products/bulk
========================================================= */

router.post(
  "/bulk",
  validateCreateProductsBulk,
  productController.createProductsBulk
);

/* =========================================================
   CREATE
   POST /api/seller/products
========================================================= */

router.post(
  "/",
  validateCreateProduct,
  productController.createProduct
);

/* =========================================================
   LIST
   GET /api/seller/products
========================================================= */

router.get(
  "/",
  validateProductListQuery,
  productController.listProducts
);

/* =========================================================
   GET ONE
   GET /api/seller/products/:productId
========================================================= */

router.get(
  "/:productId",
  validateProductId,
  productController.getProduct
);

/* =========================================================
   FULL UPDATE
   PUT /api/seller/products/:productId
========================================================= */

router.put(
  "/:productId",
  validateProductId,
  validateUpdateProduct,
  productController.updateProduct
);

/* =========================================================
   PARTIAL UPDATE
   PATCH /api/seller/products/:productId
========================================================= */

router.patch(
  "/:productId",
  validateProductId,
  validateUpdateProduct,
  productController.patchProduct
);

/* =========================================================
   DELETE
   DELETE /api/seller/products/:productId
========================================================= */

router.delete(
  "/:productId",
  validateProductId,
  productController.deleteProduct
);

/* =========================================================
   EXPORTS
========================================================= */

module.exports = router;