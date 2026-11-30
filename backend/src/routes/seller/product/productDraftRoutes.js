"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER PRODUCT DRAFT ROUTES

   FILE:
   src/routes/seller/product/productDraftRoutes.js

   ENDPOINTS
   ---------------------------------------------------------
   POST   /api/seller/products/drafts
   GET    /api/seller/products/drafts
   GET    /api/seller/products/drafts/:productId
   PUT    /api/seller/products/drafts/:productId
   PATCH  /api/seller/products/drafts/:productId    (alias)
   DELETE /api/seller/products/drafts/:productId
   POST   /api/seller/products/drafts/:productId/submit

   DRAFT STATE
   ---------------------------------------------------------
   Create / Update:
     isDraft = true
     status  = DRAFT

   SUBMIT STATE
   ---------------------------------------------------------
   Submit:
     isDraft = false
     status  = PENDING

   SECURITY
   ---------------------------------------------------------
   • Seller identity comes from authenticated JWT.
   • sellerId is NEVER trusted from req.body/query/params.
   • isDraft/status are server-controlled.
   • productId is backend generated on create.
   • productId must be UUID v4 when supplied in URL.
   • Product ownership is checked by controller/service.
   • Complete product validation occurs before submission.
========================================================= */

const express = require("express");

/*
 * mergeParams is NOT needed here: this router is mounted
 * directly at /api/seller/products/drafts and defines its
 * own :productId. Removing it avoids accidental param
 * merging if the parent router ever changes.
 */
const router = express.Router();

/* =========================================================
   CONTROLLER
========================================================= */

const productDraftController = require(
  "../../../controllers/seller/product/productDraftController"
);

if (
  !productDraftController ||
  typeof productDraftController !== "object"
) {
  throw new TypeError(
    "productDraftController could not be loaded."
  );
}

const {
  createDraft,
  listDrafts,
  getDraft,
  updateDraft,
  deleteDraft,
  submitDraft,
} = productDraftController;

/* =========================================================
   CONTROLLER SAFETY CHECKS
========================================================= */

const REQUIRED_CONTROLLER_METHODS = [
  "createDraft",
  "listDrafts",
  "getDraft",
  "updateDraft",
  "deleteDraft",
  "submitDraft",
];

for (const method of REQUIRED_CONTROLLER_METHODS) {
  if (typeof productDraftController[method] !== "function") {
    throw new TypeError(
      `productDraftController.${method} must be a function.`
    );
  }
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
   PRODUCT VALIDATOR
========================================================= */

const productValidator = require(
  "../../../validators/seller/product/productValidator"
);

if (
  !productValidator ||
  typeof productValidator.validateProductForDraft !== "function" ||
  typeof productValidator.validateProductForDraftUpdate !== "function"
) {
  throw new TypeError(
    "Product draft validators must be functions."
  );
}

const {
  validateProductForDraft,
  validateProductForDraftUpdate,
} = productValidator;

/* =========================================================
   LIMITS
========================================================= */

const LIMITS = Object.freeze({
  /* UUID */
  UUID_LENGTH: 36,

  /* Query */
  MAX_QUERY_KEYS: 20,

  /* Search */
  SEARCH_MIN_LENGTH: 1,
  SEARCH_MAX_LENGTH: 180,

  /* Pagination */
  PAGE_MIN: 1,
  PAGE_MAX: 1000000,

  LIMIT_MIN: 1,
  LIMIT_MAX: 100,

  /* Integer safety */
  INTEGER_MIN_SAFE: 1,
  INTEGER_MAX_SAFE: Number.MAX_SAFE_INTEGER,

  /* String limits */
  STATUS_MAX_LENGTH: 30,
  SORT_BY_MAX_LENGTH: 50,
  SORT_ORDER_MAX_LENGTH: 10,
});

/* =========================================================
   UUID v4
========================================================= */

const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/* =========================================================
   DRAFT STATUSES
========================================================= */

const DRAFT_STATUSES = Object.freeze([
  "DRAFT",
  "PENDING",
  "ACTIVE",
  "INACTIVE",
  "REJECTED",
]);

/* =========================================================
   ALLOWED QUERY PARAMETERS
========================================================= */

const ALLOWED_LIST_QUERY_FIELDS = new Set([
  "search",
  "categoryId",
  "status",
  "page",
  "limit",
  "sortBy",
  "sortOrder",
]);

/* =========================================================
   ALLOWED SORT FIELDS
========================================================= */

const ALLOWED_SORT_FIELDS = new Set([
  "createdAt",
  "updatedAt",
  "name",
  "price",
  "stockQuantity",
  "status",
]);

/* =========================================================
   SERVER-CONTROLLED FIELDS
   ---------------------------------------------------------
   Rejected at the route layer for clear, immediate errors.
========================================================= */

const SERVER_CONTROLLED_FIELDS = new Set([
  "id",
  "productId",       // forbidden in body for create/update
  "sellerId",
  "seller_id",
  "createdBy",
  "updatedBy",
  "isDraft",
  "status",
  "createdAt",
  "updatedAt",
  "deletedAt",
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

function hasOwn(object, property) {
  return Object.prototype.hasOwnProperty.call(object, property);
}

function isSafeInteger(value) {
  return Number.isSafeInteger(value) && Number.isFinite(value);
}

function isValidUUIDv4(value) {
  return (
    typeof value === "string" &&
    value.length === LIMITS.UUID_LENGTH &&
    UUID_V4_REGEX.test(value)
  );
}

/* =========================================================
   STANDARD ERROR RESPONSE
========================================================= */

function validationError(
  res,
  {
    field,
    message,
    code = "PRODUCT_DRAFT_VALIDATION_ERROR",
    statusCode = 400,
    extra = {},
  }
) {
  return res.status(statusCode).json({
    success: false,
    code,
    ...(field ? { field } : {}),
    message,
    ...extra,
  });
}

/* =========================================================
   STRICT INTEGER QUERY PARSER
========================================================= */

function parseStrictPositiveInteger(value) {
  if (typeof value !== "string") return null;

  const normalized = value.trim();

  if (!/^[0-9]+$/.test(normalized)) return null;
  if (normalized.length === 0) return null;

  const number = Number(normalized);

  if (!isSafeInteger(number)) return null;
  if (number < LIMITS.INTEGER_MIN_SAFE) return null;

  return number;
}

/* =========================================================
   PRODUCT ID PARAM VALIDATION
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

  /* REQUIRED */
  if (rawProductId === undefined || rawProductId === null) {
    return validationError(res, {
      field: "params.productId",
      message: "Product ID is required.",
      code: "PRODUCT_ID_REQUIRED",
    });
  }

  /* TYPE */
  if (typeof rawProductId !== "string") {
    return validationError(res, {
      field: "params.productId",
      message: "Product ID must be a string.",
      code: "INVALID_PRODUCT_ID_TYPE",
    });
  }

  const productId = rawProductId.trim();

  /* EMPTY */
  if (productId.length === 0) {
    return validationError(res, {
      field: "params.productId",
      message: "Product ID cannot be empty.",
      code: "EMPTY_PRODUCT_ID",
    });
  }

  /* LENGTH */
  if (productId.length !== LIMITS.UUID_LENGTH) {
    return validationError(res, {
      field: "params.productId",
      message: "Product ID must contain exactly 36 characters.",
      code: "INVALID_PRODUCT_ID_LENGTH",
      extra: {
        required: true,
        expectedLength: LIMITS.UUID_LENGTH,
        actualLength: productId.length,
      },
    });
  }

  /* UUID v4 */
  if (!UUID_V4_REGEX.test(productId)) {
    return validationError(res, {
      field: "params.productId",
      message: "Product ID must be a valid UUID v4.",
      code: "INVALID_PRODUCT_ID",
    });
  }

  req.params.productId = productId.toLowerCase();

  return next();
}

/* =========================================================
   DRAFT BODY STRUCTURE
   ---------------------------------------------------------
   ✅ FIX: empty body is ALLOWED.
   The controller/service handles empty-as-no-op or full
   validation as needed.
========================================================= */

function validateDraftBody(req, res, next) {
  /* Body may be missing (treated as {}) */
  if (req.body === undefined || req.body === null) {
    req.body = {};
    return next();
  }

  if (!isPlainObject(req.body)) {
    return validationError(res, {
      field: "body",
      message: "Draft request body must be a JSON object.",
      code: "INVALID_DRAFT_BODY",
    });
  }

  /* Empty object is allowed — no further check */

  return next();
}

/* =========================================================
   SELLER ID PROTECTION
========================================================= */

function rejectClientSellerId(req, res, next) {
  const aliases = ["sellerId", "seller_id"];

  /* BODY */
  if (isPlainObject(req.body)) {
    for (const field of aliases) {
      if (hasOwn(req.body, field)) {
        return validationError(res, {
          field: `body.${field}`,
          message: `${field} must not be provided by the client. Seller identity comes from the authenticated JWT.`,
          code: "CLIENT_SELLER_ID_NOT_ALLOWED",
        });
      }
    }
  }

  /* PARAMS */
  if (req.params) {
    for (const field of aliases) {
      if (hasOwn(req.params, field)) {
        return validationError(res, {
          field: `params.${field}`,
          message: `${field} must not be provided in route parameters.`,
          code: "CLIENT_SELLER_ID_NOT_ALLOWED",
        });
      }
    }
  }

  /* QUERY */
  if (req.query) {
    for (const field of aliases) {
      if (hasOwn(req.query, field)) {
        return validationError(res, {
          field: `query.${field}`,
          message: `${field} must not be provided in query parameters.`,
          code: "CLIENT_SELLER_ID_NOT_ALLOWED",
        });
      }
    }
  }

  return next();
}

/* =========================================================
   SERVER-CONTROLLED FIELD PROTECTION
========================================================= */

function rejectServerControlledFields(req, res, next) {
  if (!isPlainObject(req.body)) return next();

  for (const field of Object.keys(req.body)) {
    if (SERVER_CONTROLLED_FIELDS.has(field)) {
      return validationError(res, {
        field: `body.${field}`,
        message: `${field} is server-controlled and must not be provided by the client.`,
        code: "SERVER_CONTROLLED_FIELD_NOT_ALLOWED",
        extra: { serverControlled: true },
      });
    }
  }

  return next();
}

/* =========================================================
   SUBMIT BODY VALIDATION
   ---------------------------------------------------------
   Submit accepts:
     • no body
     • empty object {}
     • a partial delta of product fields

   BUT:
     • sellerId
     • isDraft
     • status
     • productId
     • id
     • timestamps

   are rejected.
========================================================= */

function validateSubmitBody(req, res, next) {
  if (req.body === undefined || req.body === null) {
    req.body = {};
    return next();
  }

  if (!isPlainObject(req.body)) {
    return validationError(res, {
      field: "body",
      message:
        "Submit request body, when provided, must be a JSON object.",
      code: "INVALID_SUBMIT_BODY",
    });
  }

  /* Empty object is fine */
  if (Object.keys(req.body).length === 0) return next();

  /* Non-empty: reject server-controlled fields */
  for (const field of Object.keys(req.body)) {
    if (SERVER_CONTROLLED_FIELDS.has(field)) {
      return validationError(res, {
        field: `body.${field}`,
        message: `${field} is server-controlled and cannot be provided on submit.`,
        code: "SERVER_CONTROLLED_FIELD_NOT_ALLOWED",
        extra: { serverControlled: true },
      });
    }
  }

  return next();
}

/* =========================================================
   LIST QUERY VALIDATION
========================================================= */

function validateListQuery(req, res, next) {
  if (
    !req.query ||
    typeof req.query !== "object" ||
    Array.isArray(req.query)
  ) {
    return validationError(res, {
      field: "query",
      message: "Query parameters must be an object.",
      code: "INVALID_DRAFT_QUERY",
    });
  }

  const query = req.query;
  const keys = Object.keys(query);

  /* Cap total keys */
  if (keys.length > LIMITS.MAX_QUERY_KEYS) {
    return validationError(res, {
      field: "query",
      message: `Query cannot contain more than ${LIMITS.MAX_QUERY_KEYS} parameters.`,
      code: "TOO_MANY_QUERY_KEYS",
      extra: { max: LIMITS.MAX_QUERY_KEYS, actual: keys.length },
    });
  }

  /* Unknown keys */
  const unknownFields = keys.filter(
    (field) => !ALLOWED_LIST_QUERY_FIELDS.has(field)
  );

  if (unknownFields.length > 0) {
    return validationError(res, {
      field: "query",
      message:
        "Request contains unsupported query parameter(s).",
      code: "UNKNOWN_DRAFT_QUERY_FIELDS",
      extra: {
        fields: unknownFields,
        allowedFields: [...ALLOWED_LIST_QUERY_FIELDS],
      },
    });
  }

  /* SEARCH */
  if (hasOwn(query, "search")) {
    if (typeof query.search !== "string") {
      return validationError(res, {
        field: "query.search",
        message: "search must be a string.",
        code: "INVALID_SEARCH_TYPE",
      });
    }

    const search = query.search.trim();

    if (search.length < LIMITS.SEARCH_MIN_LENGTH) {
      return validationError(res, {
        field: "query.search",
        message: "search cannot be empty.",
        code: "EMPTY_SEARCH",
        extra: { min: LIMITS.SEARCH_MIN_LENGTH },
      });
    }

    if (search.length > LIMITS.SEARCH_MAX_LENGTH) {
      return validationError(res, {
        field: "query.search",
        message: `search must not exceed ${LIMITS.SEARCH_MAX_LENGTH} characters.`,
        code: "SEARCH_TOO_LONG",
        extra: {
          min: LIMITS.SEARCH_MIN_LENGTH,
          max: LIMITS.SEARCH_MAX_LENGTH,
          actualLength: search.length,
        },
      });
    }

    query.search = search;
  }

  /* CATEGORY ID */
  if (hasOwn(query, "categoryId")) {
    if (typeof query.categoryId !== "string") {
      return validationError(res, {
        field: "query.categoryId",
        message: "categoryId must be a string.",
        code: "INVALID_CATEGORY_ID_TYPE",
      });
    }

    const categoryId = query.categoryId.trim();

    if (categoryId.length !== LIMITS.UUID_LENGTH) {
      return validationError(res, {
        field: "query.categoryId",
        message: "categoryId must contain exactly 36 characters.",
        code: "INVALID_CATEGORY_ID_LENGTH",
        extra: {
          expectedLength: LIMITS.UUID_LENGTH,
          actualLength: categoryId.length,
        },
      });
    }

    if (!isValidUUIDv4(categoryId)) {
      return validationError(res, {
        field: "query.categoryId",
        message: "categoryId must be a valid UUID v4.",
        code: "INVALID_CATEGORY_ID",
      });
    }

    query.categoryId = categoryId.toLowerCase();
  }

  /* STATUS */
  if (hasOwn(query, "status")) {
    if (typeof query.status !== "string") {
      return validationError(res, {
        field: "query.status",
        message: "status must be a string.",
        code: "INVALID_STATUS_TYPE",
      });
    }

    const status = query.status.trim().toUpperCase();

    if (status.length === 0) {
      return validationError(res, {
        field: "query.status",
        message: "status cannot be empty.",
        code: "EMPTY_STATUS",
      });
    }

    if (status.length > LIMITS.STATUS_MAX_LENGTH) {
      return validationError(res, {
        field: "query.status",
        message: `status must not exceed ${LIMITS.STATUS_MAX_LENGTH} characters.`,
        code: "STATUS_TOO_LONG",
        extra: { max: LIMITS.STATUS_MAX_LENGTH },
      });
    }

    if (!DRAFT_STATUSES.includes(status)) {
      return validationError(res, {
        field: "query.status",
        message: "Invalid product status.",
        code: "INVALID_DRAFT_STATUS",
        extra: { allowed: DRAFT_STATUSES },
      });
    }

    query.status = status;
  }

  /* PAGE */
  if (hasOwn(query, "page")) {
    const page = parseStrictPositiveInteger(query.page);

    if (page === null) {
      return validationError(res, {
        field: "query.page",
        message: "page must be a positive integer.",
        code: "INVALID_PAGE",
        extra: { min: LIMITS.PAGE_MIN, max: LIMITS.PAGE_MAX },
      });
    }

    if (page < LIMITS.PAGE_MIN) {
      return validationError(res, {
        field: "query.page",
        message: `page must be at least ${LIMITS.PAGE_MIN}.`,
        code: "PAGE_TOO_SMALL",
        extra: { min: LIMITS.PAGE_MIN },
      });
    }

    if (page > LIMITS.PAGE_MAX) {
      return validationError(res, {
        field: "query.page",
        message: `page must not exceed ${LIMITS.PAGE_MAX}.`,
        code: "PAGE_TOO_LARGE",
        extra: { max: LIMITS.PAGE_MAX },
      });
    }

    query.page = page;
  }

  /* LIMIT */
  if (hasOwn(query, "limit")) {
    const limit = parseStrictPositiveInteger(query.limit);

    if (limit === null) {
      return validationError(res, {
        field: "query.limit",
        message: "limit must be a positive integer.",
        code: "INVALID_LIMIT",
        extra: { min: LIMITS.LIMIT_MIN, max: LIMITS.LIMIT_MAX },
      });
    }

    if (limit < LIMITS.LIMIT_MIN) {
      return validationError(res, {
        field: "query.limit",
        message: `limit must be at least ${LIMITS.LIMIT_MIN}.`,
        code: "LIMIT_TOO_SMALL",
        extra: { min: LIMITS.LIMIT_MIN },
      });
    }

    if (limit > LIMITS.LIMIT_MAX) {
      return validationError(res, {
        field: "query.limit",
        message: `limit must not exceed ${LIMITS.LIMIT_MAX}.`,
        code: "LIMIT_TOO_LARGE",
        extra: { max: LIMITS.LIMIT_MAX },
      });
    }

    query.limit = limit;
  }

  /* SORT BY */
  if (hasOwn(query, "sortBy")) {
    if (typeof query.sortBy !== "string") {
      return validationError(res, {
        field: "query.sortBy",
        message: "sortBy must be a string.",
        code: "INVALID_SORT_BY_TYPE",
      });
    }

    const sortBy = query.sortBy.trim();

    if (sortBy.length === 0) {
      return validationError(res, {
        field: "query.sortBy",
        message: "sortBy cannot be empty.",
        code: "EMPTY_SORT_BY",
      });
    }

    if (sortBy.length > LIMITS.SORT_BY_MAX_LENGTH) {
      return validationError(res, {
        field: "query.sortBy",
        message: `sortBy must not exceed ${LIMITS.SORT_BY_MAX_LENGTH} characters.`,
        code: "SORT_BY_TOO_LONG",
        extra: { max: LIMITS.SORT_BY_MAX_LENGTH },
      });
    }

    if (!ALLOWED_SORT_FIELDS.has(sortBy)) {
      return validationError(res, {
        field: "query.sortBy",
        message: "Invalid sortBy field.",
        code: "INVALID_SORT_BY",
        extra: { allowed: [...ALLOWED_SORT_FIELDS] },
      });
    }

    query.sortBy = sortBy;
  }

  /* SORT ORDER */
  if (hasOwn(query, "sortOrder")) {
    if (typeof query.sortOrder !== "string") {
      return validationError(res, {
        field: "query.sortOrder",
        message: "sortOrder must be a string.",
        code: "INVALID_SORT_ORDER_TYPE",
      });
    }

    const sortOrder = query.sortOrder.trim().toUpperCase();

    if (sortOrder.length === 0) {
      return validationError(res, {
        field: "query.sortOrder",
        message: "sortOrder cannot be empty.",
        code: "EMPTY_SORT_ORDER",
      });
    }

    if (sortOrder.length > LIMITS.SORT_ORDER_MAX_LENGTH) {
      return validationError(res, {
        field: "query.sortOrder",
        message: `sortOrder must not exceed ${LIMITS.SORT_ORDER_MAX_LENGTH} characters.`,
        code: "SORT_ORDER_TOO_LONG",
        extra: { max: LIMITS.SORT_ORDER_MAX_LENGTH },
      });
    }

    if (sortOrder !== "ASC" && sortOrder !== "DESC") {
      return validationError(res, {
        field: "query.sortOrder",
        message: "sortOrder must be ASC or DESC.",
        code: "INVALID_SORT_ORDER",
        extra: { allowed: ["ASC", "DESC"] },
      });
    }

    query.sortOrder = sortOrder;
  }

  return next();
}

/* =========================================================
   SHARED DRAFT BODY PIPELINE
   ---------------------------------------------------------
   Reused by POST / and PUT /:productId.
========================================================= */

const draftBodyPipeline = [
  validateDraftBody,
  rejectClientSellerId,
  rejectServerControlledFields,
];

/* =========================================================
   POST — CREATE DRAFT
========================================================= */

router.post(
  "/",
  ...draftBodyPipeline,
  validatePayload(validateProductForDraft, {
    field: "body",
    message: "Draft validation failed.",
    code: "PRODUCT_DRAFT_VALIDATION_ERROR",
    attachAs: "validatedDraft",
    required: true,
    allowEmpty: false,
  }),
  createDraft
);

/* =========================================================
   GET — LIST DRAFTS
========================================================= */

router.get(
  "/",
  validateListQuery,
  listDrafts
);

/* =========================================================
   GET — SINGLE DRAFT
========================================================= */

router.get(
  "/:productId",
  validateProductId,
  getDraft
);

/* =========================================================
   PUT — UPDATE DRAFT
========================================================= */

router.put(
  "/:productId",
  validateProductId,
  ...draftBodyPipeline,
  validatePayload(validateProductForDraftUpdate, {
    field: "body",
    message: "Draft update validation failed.",
    code: "PRODUCT_DRAFT_UPDATE_VALIDATION_ERROR",
    attachAs: "validatedDraft",
    required: true,
    allowEmpty: false,
  }),
  updateDraft
);

/* =========================================================
   PATCH — ALIAS FOR PUT
========================================================= */

router.patch(
  "/:productId",
  validateProductId,
  ...draftBodyPipeline,
  validatePayload(validateProductForDraftUpdate, {
    field: "body",
    message: "Draft update validation failed.",
    code: "PRODUCT_DRAFT_UPDATE_VALIDATION_ERROR",
    attachAs: "validatedDraft",
    required: true,
    allowEmpty: false,
  }),
  updateDraft
);

/* =========================================================
   DELETE — DELETE DRAFT
========================================================= */

router.delete(
  "/:productId",
  validateProductId,
  deleteDraft
);

/* =========================================================
   POST — SUBMIT DRAFT
========================================================= */

router.post(
  "/:productId/submit",
  validateProductId,
  validateSubmitBody,
  rejectClientSellerId,
  rejectServerControlledFields,
  submitDraft
);

/* =========================================================
   EXPORT
========================================================= */

module.exports = router;

/* =========================================================
   TEST EXPORTS
========================================================= */

module.exports.__internal = {
  LIMITS,
  UUID_V4_REGEX,
  DRAFT_STATUSES,
  ALLOWED_LIST_QUERY_FIELDS,
  ALLOWED_SORT_FIELDS,
  SERVER_CONTROLLED_FIELDS,

  isPlainObject,
  hasOwn,
  isSafeInteger,
  isValidUUIDv4,
  validationError,
  parseStrictPositiveInteger,

  validateProductId,
  validateDraftBody,
  rejectClientSellerId,
  rejectServerControlledFields,
  validateSubmitBody,
  validateListQuery,

  draftBodyPipeline,
};