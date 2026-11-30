"use strict";

/* =========================================================
   SJR CROWNIA

   SELLER PRODUCT SPECIFICATION ROUTES

   FILE:
   src/routes/seller/product/productSpecificationRoutes.js

   MOUNTED AT:
   /api/seller/products

   ENDPOINTS:
   ---------------------------------------------------------
   POST /api/seller/products/:productId/specifications
   GET  /api/seller/products/:productId/specifications

   RESPONSIBILITY:
   ---------------------------------------------------------
   • Validate Product UUID v4
   • Validate Specification payload
   • Required (*) validation
   • Min / max validation
   • Strict data types
   • Maximum 100 specifications
   • Reject unknown fields
   • Reject client sellerId
   • Reject client productId
   • Prevent duplicate specification keys
   • Prevent duplicate sortOrder values
   • Normalize string values
   • Central specification validation

   AUTHENTICATION:
   ---------------------------------------------------------
   Seller JWT authentication is handled by the parent router.

   DO NOT add seller authentication middleware here.
========================================================= */

const express = require("express");

const router = express.Router({
  mergeParams: true,
});

/* =========================================================
   CONTROLLER
========================================================= */

const productSpecificationController = require(
  "../../../controllers/seller/product/productSpecificationController"
);

if (
  !productSpecificationController ||
  typeof productSpecificationController.saveSpecifications !==
    "function"
) {
  throw new TypeError(
    "[SJR CROWNIA] productSpecificationController.saveSpecifications must be a function."
  );
}

if (
  typeof productSpecificationController.listSpecifications !==
    "function"
) {
  throw new TypeError(
    "[SJR CROWNIA] productSpecificationController.listSpecifications must be a function."
  );
}

/* =========================================================
   CENTRAL SPECIFICATION VALIDATOR
========================================================= */

const specificationValidatorModule = require(
  "../../../validators/seller/product/productSpecificationValidator"
);

if (
  !specificationValidatorModule ||
  typeof specificationValidatorModule.validateSpecificationArray !==
    "function"
) {
  throw new Error(
    "[SJR CROWNIA] productSpecificationValidator.validateSpecificationArray is required."
  );
}

const validateSpecificationArray =
  specificationValidatorModule.validateSpecificationArray;

/* =========================================================
   CONSTANTS
========================================================= */

const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const UUID_LENGTH = 36;

/* =========================================================
   SPECIFICATION LIMITS
========================================================= */

const SPECIFICATION_LIMITS = {
  maxItems: 100,

  group: {
    min: 2,
    max: 100,
  },

  key: {
    min: 2,
    max: 120,
  },

  value: {
    min: 1,
    max: 5000,
  },

  sortOrder: {
    min: 0,
    max: 1000,
  },
};

/* =========================================================
   REQUIRED FIELDS
========================================================= */

/*
 * TOP LEVEL
 *
 * specifications*
 *
 * EACH ROW
 *
 * key*
 * value*
 * sortOrder*
 *
 * OPTIONAL
 *
 * group
 */

/* =========================================================
   ALLOWED ROW FIELDS
========================================================= */

const ALLOWED_SPECIFICATION_FIELDS = new Set([
  "group",
  "key",
  "value",
  "sortOrder",
]);

/* =========================================================
   ALLOWED TOP-LEVEL BODY FIELDS
========================================================= */

const ALLOWED_BODY_FIELDS = new Set([
  "specifications",
]);

/* =========================================================
   ERROR HELPER
========================================================= */

function createValidationError(
  message,
  code = "PRODUCT_SPECIFICATION_VALIDATION_ERROR",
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
   PLAIN OBJECT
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

/* =========================================================
   OWN PROPERTY
========================================================= */

function hasOwn(object, key) {
  return Object.prototype.hasOwnProperty.call(
    object,
    key
  );
}

/* =========================================================
   PRODUCT ID VALIDATION
   productId*
   Exactly UUID v4
========================================================= */

function validateProductId(req, res, next) {
  const productId = req.params?.productId;

  if (
    typeof productId !== "string" ||
    productId.trim().length === 0
  ) {
    return next(
      createValidationError(
        "Product ID is required.",
        "PRODUCT_ID_REQUIRED",
        "productId"
      )
    );
  }

  const normalizedProductId = productId.trim();

  /* Exact UUID length */
  if (normalizedProductId.length < UUID_LENGTH) {
    return next(
      createValidationError(
        `Product ID must contain exactly ${UUID_LENGTH} characters.`,
        "PRODUCT_ID_MIN_LENGTH",
        "productId"
      )
    );
  }

  if (normalizedProductId.length > UUID_LENGTH) {
    return next(
      createValidationError(
        `Product ID must not exceed ${UUID_LENGTH} characters.`,
        "PRODUCT_ID_MAX_LENGTH",
        "productId"
      )
    );
  }

  /* UUID v4 */
  if (!UUID_V4_REGEX.test(normalizedProductId)) {
    return next(
      createValidationError(
        "Product ID must be a valid UUID v4.",
        "PRODUCT_ID_INVALID",
        "productId"
      )
    );
  }

  /* Normalize UUID */
  req.params.productId =
    normalizedProductId.toLowerCase();

  return next();
}

/* =========================================================
   BODY VALIDATION
========================================================= */

function validateSpecificationBody(
  req,
  res,
  next
) {
  if (
    req.body === undefined ||
    req.body === null
  ) {
    return next(
      createValidationError(
        "Specification request body is required.",
        "SPECIFICATION_BODY_REQUIRED"
      )
    );
  }

  if (!isPlainObject(req.body)) {
    return next(
      createValidationError(
        "Specification request body must be a plain object.",
        "SPECIFICATION_BODY_TYPE"
      )
    );
  }

  if (Object.keys(req.body).length === 0) {
    return next(
      createValidationError(
        "Specification request body cannot be empty.",
        "SPECIFICATION_BODY_EMPTY"
      )
    );
  }

  return next();
}

/* =========================================================
   CLIENT sellerId PROTECTION
========================================================= */

function rejectClientSellerId(
  req,
  res,
  next
) {
  if (
    hasOwn(req.body || {}, "sellerId")
  ) {
    return next(
      createValidationError(
        "sellerId must not be supplied by the client. Seller ID is taken from the authenticated JWT.",
        "CLIENT_SELLER_ID_FORBIDDEN",
        "sellerId"
      )
    );
  }

  if (
    hasOwn(req.params || {}, "sellerId")
  ) {
    return next(
      createValidationError(
        "sellerId must not be supplied by the client.",
        "CLIENT_SELLER_ID_FORBIDDEN",
        "sellerId"
      )
    );
  }

  if (
    hasOwn(req.query || {}, "sellerId")
  ) {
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
   CLIENT productId PROTECTION
========================================================= */

function rejectClientProductId(
  req,
  res,
  next
) {
  if (
    hasOwn(req.body || {}, "productId")
  ) {
    return next(
      createValidationError(
        "productId must not be supplied in the request body. Use the URL parameter.",
        "CLIENT_PRODUCT_ID_FORBIDDEN",
        "productId"
      )
    );
  }

  return next();
}

/* =========================================================
   TOP-LEVEL FIELD VALIDATION

   Allowed:
   specifications
========================================================= */

function validateTopLevelFields(
  req,
  res,
  next
) {
  const unknownFields = Object.keys(
    req.body || {}
  ).filter(
    (field) =>
      !ALLOWED_BODY_FIELDS.has(field)
  );

  if (unknownFields.length > 0) {
    const error = createValidationError(
      "Specification request contains unsupported fields.",
      "SPECIFICATION_UNKNOWN_BODY_FIELD"
    );

    error.details = unknownFields.map(
      (field) => ({
        field,
        message:
          `${field} is not allowed in specification request.`,
        code: "UNSUPPORTED_FIELD",
      })
    );

    return next(error);
  }

  return next();
}

/* =========================================================
   REQUIRED specifications*
========================================================= */

function validateSpecificationsArray(
  req,
  res,
  next
) {
  if (
    !hasOwn(
      req.body,
      "specifications"
    )
  ) {
    return next(
      createValidationError(
        "specifications is required.",
        "SPECIFICATIONS_REQUIRED",
        "specifications"
      )
    );
  }

  const specifications =
    req.body.specifications;

  if (!Array.isArray(specifications)) {
    return next(
      createValidationError(
        "specifications must be an array.",
        "SPECIFICATIONS_TYPE",
        "specifications"
      )
    );
  }

  if (
    specifications.length >
    SPECIFICATION_LIMITS.maxItems
  ) {
    return next(
      createValidationError(
        `specifications must not contain more than ${SPECIFICATION_LIMITS.maxItems} items.`,
        "SPECIFICATIONS_MAX_ITEMS",
        "specifications"
      )
    );
  }

  /*
   * Empty array is intentionally allowed.
   *
   * This permits replacing/removing all
   * specifications.
   */

  return next();
}

/* =========================================================
   ROW OBJECT VALIDATION
========================================================= */

function validateSpecificationRows(
  req,
  res,
  next
) {
  const specifications =
    req.body.specifications;

  for (
    let index = 0;
    index < specifications.length;
    index += 1
  ) {
    const specification =
      specifications[index];

    const fieldPrefix =
      `specifications[${index}]`;

    if (!isPlainObject(specification)) {
      return next(
        createValidationError(
          `${fieldPrefix} must be a plain object.`,
          "SPECIFICATION_ROW_TYPE",
          fieldPrefix
        )
      );
    }

    const unknownFields =
      Object.keys(specification).filter(
        (field) =>
          !ALLOWED_SPECIFICATION_FIELDS.has(
            field
          )
      );

    if (unknownFields.length > 0) {
      const error = createValidationError(
        `${fieldPrefix} contains unsupported fields.`,
        "SPECIFICATION_UNKNOWN_FIELD",
        fieldPrefix
      );

      error.details =
        unknownFields.map(
          (field) => ({
            field:
              `${fieldPrefix}.${field}`,
            message:
              `${field} is not allowed in a specification row.`,
            code: "UNSUPPORTED_FIELD",
          })
        );

      return next(error);
    }
  }

  return next();
}

/* =========================================================
   KEY*
   Min: 2
   Max: 120
========================================================= */

function validateSpecificationKeys(
  req,
  res,
  next
) {
  const specifications =
    req.body.specifications;

  for (
    let index = 0;
    index < specifications.length;
    index += 1
  ) {
    const specification =
      specifications[index];

    const field =
      `specifications[${index}].key`;

    if (
      specification.key === undefined ||
      specification.key === null
    ) {
      return next(
        createValidationError(
          `${field} is required.`,
          "SPECIFICATION_KEY_REQUIRED",
          field
        )
      );
    }

    if (
      typeof specification.key !==
      "string"
    ) {
      return next(
        createValidationError(
          `${field} must be a string.`,
          "SPECIFICATION_KEY_TYPE",
          field
        )
      );
    }

    const value =
      specification.key.trim();

    if (value.length === 0) {
      return next(
        createValidationError(
          `${field} cannot be empty.`,
          "SPECIFICATION_KEY_EMPTY",
          field
        )
      );
    }

    if (
      value.length <
      SPECIFICATION_LIMITS.key.min
    ) {
      return next(
        createValidationError(
          `${field} must contain at least ${SPECIFICATION_LIMITS.key.min} characters.`,
          "SPECIFICATION_KEY_MIN_LENGTH",
          field
        )
      );
    }

    if (
      value.length >
      SPECIFICATION_LIMITS.key.max
    ) {
      return next(
        createValidationError(
          `${field} must not exceed ${SPECIFICATION_LIMITS.key.max} characters.`,
          "SPECIFICATION_KEY_MAX_LENGTH",
          field
        )
      );
    }

    specification.key = value;
  }

  return next();
}

/* =========================================================
   VALUE*
   Min: 1
   Max: 5000
========================================================= */

function validateSpecificationValues(
  req,
  res,
  next
) {
  const specifications =
    req.body.specifications;

  for (
    let index = 0;
    index < specifications.length;
    index += 1
  ) {
    const specification =
      specifications[index];

    const field =
      `specifications[${index}].value`;

    if (
      specification.value === undefined ||
      specification.value === null
    ) {
      return next(
        createValidationError(
          `${field} is required.`,
          "SPECIFICATION_VALUE_REQUIRED",
          field
        )
      );
    }

    if (
      typeof specification.value !==
      "string"
    ) {
      return next(
        createValidationError(
          `${field} must be a string.`,
          "SPECIFICATION_VALUE_TYPE",
          field
        )
      );
    }

    const value =
      specification.value.trim();

    if (value.length === 0) {
      return next(
        createValidationError(
          `${field} cannot be empty.`,
          "SPECIFICATION_VALUE_EMPTY",
          field
        )
      );
    }

    if (
      value.length <
      SPECIFICATION_LIMITS.value.min
    ) {
      return next(
        createValidationError(
          `${field} must contain at least ${SPECIFICATION_LIMITS.value.min} character.`,
          "SPECIFICATION_VALUE_MIN_LENGTH",
          field
        )
      );
    }

    if (
      value.length >
      SPECIFICATION_LIMITS.value.max
    ) {
      return next(
        createValidationError(
          `${field} must not exceed ${SPECIFICATION_LIMITS.value.max} characters.`,
          "SPECIFICATION_VALUE_MAX_LENGTH",
          field
        )
      );
    }

    specification.value = value;
  }

  return next();
}

/* =========================================================
   GROUP
   Optional
   Min: 2
   Max: 100
========================================================= */

function validateSpecificationGroups(
  req,
  res,
  next
) {
  const specifications =
    req.body.specifications;

  for (
    let index = 0;
    index < specifications.length;
    index += 1
  ) {
    const specification =
      specifications[index];

    /*
     * Optional
     */
    if (
      specification.group === undefined ||
      specification.group === null
    ) {
      continue;
    }

    const field =
      `specifications[${index}].group`;

    if (
      typeof specification.group !==
      "string"
    ) {
      return next(
        createValidationError(
          `${field} must be a string.`,
          "SPECIFICATION_GROUP_TYPE",
          field
        )
      );
    }

    const value =
      specification.group.trim();

    if (value.length === 0) {
      return next(
        createValidationError(
          `${field} cannot be empty when supplied.`,
          "SPECIFICATION_GROUP_EMPTY",
          field
        )
      );
    }

    if (
      value.length <
      SPECIFICATION_LIMITS.group.min
    ) {
      return next(
        createValidationError(
          `${field} must contain at least ${SPECIFICATION_LIMITS.group.min} characters.`,
          "SPECIFICATION_GROUP_MIN_LENGTH",
          field
        )
      );
    }

    if (
      value.length >
      SPECIFICATION_LIMITS.group.max
    ) {
      return next(
        createValidationError(
          `${field} must not exceed ${SPECIFICATION_LIMITS.group.max} characters.`,
          "SPECIFICATION_GROUP_MAX_LENGTH",
          field
        )
      );
    }

    specification.group = value;
  }

  return next();
}

/* =========================================================
   SORT ORDER*
   Integer
   Min: 0
   Max: 1000

   Numeric strings are rejected.
========================================================= */

function validateSpecificationSortOrders(
  req,
  res,
  next
) {
  const specifications =
    req.body.specifications;

  for (
    let index = 0;
    index < specifications.length;
    index += 1
  ) {
    const specification =
      specifications[index];

    const field =
      `specifications[${index}].sortOrder`;

    if (
      specification.sortOrder === undefined ||
      specification.sortOrder === null
    ) {
      return next(
        createValidationError(
          `${field} is required.`,
          "SPECIFICATION_SORT_ORDER_REQUIRED",
          field
        )
      );
    }

    if (
      typeof specification.sortOrder !==
      "number"
    ) {
      return next(
        createValidationError(
          `${field} must be an integer. Numeric strings are not allowed.`,
          "SPECIFICATION_SORT_ORDER_TYPE",
          field
        )
      );
    }

    if (
      !Number.isFinite(
        specification.sortOrder
      )
    ) {
      return next(
        createValidationError(
          `${field} must be a finite number.`,
          "SPECIFICATION_SORT_ORDER_INVALID",
          field
        )
      );
    }

    if (
      !Number.isSafeInteger(
        specification.sortOrder
      )
    ) {
      return next(
        createValidationError(
          `${field} must be a safe integer.`,
          "SPECIFICATION_SORT_ORDER_SAFE_INTEGER",
          field
        )
      );
    }

    if (
      !Number.isInteger(
        specification.sortOrder
      )
    ) {
      return next(
        createValidationError(
          `${field} must be an integer.`,
          "SPECIFICATION_SORT_ORDER_INTEGER",
          field
        )
      );
    }

    if (
      specification.sortOrder <
      SPECIFICATION_LIMITS.sortOrder.min
    ) {
      return next(
        createValidationError(
          `${field} must be at least ${SPECIFICATION_LIMITS.sortOrder.min}.`,
          "SPECIFICATION_SORT_ORDER_MIN",
          field
        )
      );
    }

    if (
      specification.sortOrder >
      SPECIFICATION_LIMITS.sortOrder.max
    ) {
      return next(
        createValidationError(
          `${field} must not exceed ${SPECIFICATION_LIMITS.sortOrder.max}.`,
          "SPECIFICATION_SORT_ORDER_MAX",
          field
        )
      );
    }
  }

  return next();
}

/* =========================================================
   DUPLICATE KEY VALIDATION
========================================================= */

function validateDuplicateKeys(
  req,
  res,
  next
) {
  const specifications =
    req.body.specifications;

  const seenKeys = new Map();

  for (
    let index = 0;
    index < specifications.length;
    index += 1
  ) {
    const key =
      specifications[index].key;

    if (typeof key !== "string") {
      continue;
    }

    const normalizedKey =
      key.trim().toLowerCase();

    if (seenKeys.has(normalizedKey)) {
      const firstIndex =
        seenKeys.get(normalizedKey);

      const field =
        `specifications[${index}].key`;

      return next(
        createValidationError(
          `${field} duplicates specifications[${firstIndex}].key. Specification keys must be unique.`,
          "SPECIFICATION_KEY_DUPLICATE",
          field
        )
      );
    }

    seenKeys.set(
      normalizedKey,
      index
    );
  }

  return next();
}

/* =========================================================
   DUPLICATE SORT ORDER VALIDATION
========================================================= */

function validateDuplicateSortOrders(
  req,
  res,
  next
) {
  const specifications =
    req.body.specifications;

  const seenSortOrders = new Map();

  for (
    let index = 0;
    index < specifications.length;
    index += 1
  ) {
    const sortOrder =
      specifications[index].sortOrder;

    if (
      typeof sortOrder !== "number"
    ) {
      continue;
    }

    if (
      seenSortOrders.has(sortOrder)
    ) {
      const firstIndex =
        seenSortOrders.get(sortOrder);

      const field =
        `specifications[${index}].sortOrder`;

      return next(
        createValidationError(
          `${field} duplicates specifications[${firstIndex}].sortOrder. sortOrder values must be unique.`,
          "SPECIFICATION_SORT_ORDER_DUPLICATE",
          field
        )
      );
    }

    seenSortOrders.set(
      sortOrder,
      index
    );
  }

  return next();
}

/* =========================================================
   NORMALIZE SPECIFICATIONS
========================================================= */

function normalizeSpecificationPayload(
  req,
  res,
  next
) {
  const specifications =
    req.body.specifications;

  for (
    const specification of specifications
  ) {
    if (
      typeof specification.group ===
      "string"
    ) {
      specification.group =
        specification.group.trim();

      /*
       * Optional blank group becomes null.
       */
      if (
        specification.group.length === 0
      ) {
        specification.group = null;
      }
    }

    if (
      typeof specification.key ===
      "string"
    ) {
      specification.key =
        specification.key.trim();
    }

    if (
      typeof specification.value ===
      "string"
    ) {
      specification.value =
        specification.value.trim();
    }
  }

  return next();
}

/* =========================================================
   CENTRAL SPECIFICATION VALIDATION

   Runs ONCE.

   Supports:
   {
     valid,
     errors,
     normalized
   }

   or:
   {
     valid,
     errors,
     data
   }
========================================================= */

function validateWithCentralValidator(
  req,
  res,
  next
) {
  try {
    const result =
      validateSpecificationArray(
        req.body.specifications
      );

    /* -----------------------------------------
       Explicit false
    ----------------------------------------- */

    if (result === false) {
      const error =
        createValidationError(
          "Specification validation failed.",
          "PRODUCT_SPECIFICATION_VALIDATION_ERROR"
        );

      error.details = {
        specifications:
          "Specification array is invalid.",
      };

      return next(error);
    }

    /* -----------------------------------------
       valid: false
    ----------------------------------------- */

    if (
      result &&
      result.valid === false
    ) {
      const error =
        createValidationError(
          "Specification validation failed.",
          "PRODUCT_SPECIFICATION_VALIDATION_ERROR"
        );

      error.details =
        result.errors || {};

      return next(error);
    }

    /* -----------------------------------------
       success: false
    ----------------------------------------- */

    if (
      result &&
      result.success === false
    ) {
      const error =
        createValidationError(
          "Specification validation failed.",
          "PRODUCT_SPECIFICATION_VALIDATION_ERROR"
        );

      error.details =
        result.errors || {};

      return next(error);
    }

    /* -----------------------------------------
       errors object
    ----------------------------------------- */

    if (
      result &&
      result.errors &&
      typeof result.errors === "object" &&
      Object.keys(result.errors).length > 0
    ) {
      const error =
        createValidationError(
          "Specification validation failed.",
          "PRODUCT_SPECIFICATION_VALIDATION_ERROR"
        );

      error.details =
        result.errors;

      return next(error);
    }

    /* -----------------------------------------
       NORMALIZED OUTPUT
    ----------------------------------------- */

    if (
      result &&
      result.normalized &&
      Array.isArray(result.normalized)
    ) {
      req.validatedSpecifications =
        result.normalized;

      /*
       * Keep downstream controller consistent.
       */
      req.body.specifications =
        result.normalized;

      return next();
    }

    /* -----------------------------------------
       data OUTPUT
    ----------------------------------------- */

    if (
      result &&
      result.data &&
      Array.isArray(result.data)
    ) {
      req.validatedSpecifications =
        result.data;

      req.body.specifications =
        result.data;

      return next();
    }

    /* -----------------------------------------
       Fallback
    ----------------------------------------- */

    req.validatedSpecifications =
      req.body.specifications;

    return next();
  } catch (error) {
    return next(error);
  }
}

/* =========================================================
   FINAL ATTACHMENT
========================================================= */

function attachValidatedSpecifications(
  req,
  res,
  next
) {
  if (
    !Array.isArray(
      req.validatedSpecifications
    )
  ) {
    req.validatedSpecifications =
      req.body.specifications;
  }

  return next();
}

/* =========================================================
   POST
   ---------------------------------------------------------
   POST /api/seller/products/:productId/specifications

   REQUIRED:
   ---------------------------------------------------------
   specifications*

   EACH ROW:
   ---------------------------------------------------------
   key*
   value*
   sortOrder*

   OPTIONAL:
   ---------------------------------------------------------
   group

   IMPORTANT:
   ---------------------------------------------------------
   specifications: [] is allowed.
========================================================= */

router.post(
  "/:productId/specifications",

  /* 1. Product ID * */
  validateProductId,

  /* 2. Body */
  validateSpecificationBody,

  /* 3. Security */
  rejectClientSellerId,

  /* 4. Security */
  rejectClientProductId,

  /* 5. Top-level allowed fields */
  validateTopLevelFields,

  /* 6. specifications* + max 100 */
  validateSpecificationsArray,

  /* 7. Row objects + unknown fields */
  validateSpecificationRows,

  /* 8. Normalize strings */
  normalizeSpecificationPayload,

  /* 9. key* + 2–120 */
  validateSpecificationKeys,

  /* 10. value* + 1–5000 */
  validateSpecificationValues,

  /* 11. group + 2–100 */
  validateSpecificationGroups,

  /* 12. sortOrder* + 0–1000 */
  validateSpecificationSortOrders,

  /* 13. Unique keys */
  validateDuplicateKeys,

  /* 14. Unique sort orders */
  validateDuplicateSortOrders,

  /* 15. Central validator — ONCE */
  validateWithCentralValidator,

  /* 16. Final attachment */
  attachValidatedSpecifications,

  /* 17. Controller */
  productSpecificationController.saveSpecifications
);

/* =========================================================
   GET
   ---------------------------------------------------------
   GET /api/seller/products/:productId/specifications
========================================================= */

router.get(
  "/:productId/specifications",

  validateProductId,

  productSpecificationController.listSpecifications
);

/* =========================================================
   EXPORT
========================================================= */

module.exports = router;