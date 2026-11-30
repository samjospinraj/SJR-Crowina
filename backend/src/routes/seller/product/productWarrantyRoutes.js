"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER PRODUCT WARRANTY ROUTES

   FILE:
   src/routes/seller/product/productWarrantyRoutes.js

   PARENT ROUTE:
   /api/seller/products

   ENDPOINTS:
   ---------------------------------------------------------
   POST   /api/seller/products/:productId/warranty
   PUT    /api/seller/products/:productId/warranty
   PATCH  /api/seller/products/:productId/warranty
   GET    /api/seller/products/:productId/warranty
   DELETE /api/seller/products/:productId/warranty

   AUTHENTICATION:
   ---------------------------------------------------------
   Seller JWT authentication is handled by the parent router.

   DO NOT add seller authentication middleware here.

   ROUTE RESPONSIBILITY:
   ---------------------------------------------------------
   • Product UUID v4 validation
   • Required (*) validation
   • Conditional required validation
   • Min / max validation
   • Strict data types
   • Unknown-field protection
   • Server-controlled field protection
   • Control-character protection
   • Normalization
   • Central warranty validator integration

   SERVICE / DATABASE RESPONSIBILITY:
   ---------------------------------------------------------
   • Seller ownership
   • Product existence
   • One warranty per product
   • Create / update
   • Delete
   • Database transaction
========================================================= */

const express = require("express");

const router = express.Router({
  mergeParams: true,
});


/* =========================================================
   CONTROLLER
========================================================= */

const productWarrantyController = require(
  "../../../controllers/seller/product/productWarrantyController"
);


/* =========================================================
   CENTRAL WARRANTY VALIDATOR
========================================================= */

const warrantyValidatorModule = require(
  "../../../validators/seller/product/productWarrantyValidator"
);

if (
  !warrantyValidatorModule ||
  typeof warrantyValidatorModule.validateWarrantyPayload !==
    "function"
) {
  throw new Error(
    "[SJR CROWNIA] productWarrantyValidator.validateWarrantyPayload must be a function."
  );
}

const {
  validateWarrantyPayload,
} = warrantyValidatorModule;


/* =========================================================
   CONTROLLER EXPORT VALIDATION
========================================================= */

if (
  !productWarrantyController ||
  typeof productWarrantyController.saveWarranty !==
    "function"
) {
  throw new TypeError(
    "[SJR CROWNIA] productWarrantyController.saveWarranty must be a function."
  );
}

if (
  typeof productWarrantyController.getWarranty !==
    "function"
) {
  throw new TypeError(
    "[SJR CROWNIA] productWarrantyController.getWarranty must be a function."
  );
}

if (
  typeof productWarrantyController.deleteWarranty !==
    "function"
) {
  throw new TypeError(
    "[SJR CROWNIA] productWarrantyController.deleteWarranty must be a function."
  );
}


/* =========================================================
   UUID V4
========================================================= */

const UUID_LENGTH = 36;

const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;


/* =========================================================
   WARRANTY LIMITS
========================================================= */

const WARRANTY_LIMITS = Object.freeze({
  duration: Object.freeze({ min: 2, max: 80 }),
  type: Object.freeze({ min: 2, max: 80 }),
  provider: Object.freeze({ min: 2, max: 180 }),
  description: Object.freeze({ min: 5, max: 5000 }),
  conditions: Object.freeze({ min: 2, max: 5000 }),
  exclusions: Object.freeze({ min: 2, max: 5000 }),
  serviceCenter: Object.freeze({ min: 2, max: 500 }),
});


/* =========================================================
   ALLOWED BODY FIELDS
   ---------------------------------------------------------
   Includes `warranty` to support the wrapper form:

     { "warranty": { ... } }
========================================================= */

const ALLOWED_FIELDS = new Set([
  "available",
  "duration",
  "type",
  "provider",
  "description",
  "conditions",
  "exclusions",
  "serviceCenter",
]);

const WRAPPER_KEY = "warranty";


/* =========================================================
   SERVER-CONTROLLED / FORBIDDEN FIELDS
========================================================= */

const FORBIDDEN_FIELDS = new Set([
  "id",
  "warrantyId",
  "sellerId",
  "productId",
  "createdBy",
  "updatedBy",
  "createdAt",
  "updatedAt",
  "deletedAt",
]);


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

  return prototype === Object.prototype || prototype === null;
}


/* =========================================================
   CONTROL CHARACTER CHECK
========================================================= */

function containsControlCharacters(value) {
  return (
    typeof value === "string" &&
    /[\u0000-\u001F\u007F]/.test(value)
  );
}


/* =========================================================
   ERROR HELPER
========================================================= */

function createValidationError(
  message,
  code = "PRODUCT_WARRANTY_VALIDATION_ERROR",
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
   PRODUCT ID VALIDATION
========================================================= */

function validateProductId(req, res, next) {
  const productId = req.params.productId;

  if (typeof productId !== "string") {
    return next(
      createValidationError(
        "Product ID is required.",
        "PRODUCT_ID_REQUIRED",
        "productId"
      )
    );
  }

  const normalizedProductId = productId.trim();

  if (normalizedProductId.length === 0) {
    return next(
      createValidationError(
        "Product ID is required.",
        "PRODUCT_ID_REQUIRED",
        "productId"
      )
    );
  }

  if (normalizedProductId.length !== UUID_LENGTH) {
    return next(
      createValidationError(
        "Product ID must contain exactly 36 characters.",
        "PRODUCT_ID_LENGTH",
        "productId"
      )
    );
  }

  if (!UUID_V4_REGEX.test(normalizedProductId)) {
    return next(
      createValidationError(
        "Product ID must be a valid UUID v4.",
        "PRODUCT_ID_INVALID",
        "productId"
      )
    );
  }

  req.params.productId = normalizedProductId.toLowerCase();

  return next();
}


/* =========================================================
   BODY REQUIRED
========================================================= */

function validateBody(req, res, next) {
  if (req.body === undefined || req.body === null) {
    return next(
      createValidationError(
        "Warranty request body is required.",
        "WARRANTY_BODY_REQUIRED"
      )
    );
  }

  if (!isPlainObject(req.body)) {
    return next(
      createValidationError(
        "Warranty request body must be a plain object.",
        "WARRANTY_BODY_TYPE"
      )
    );
  }

  if (Object.keys(req.body).length === 0) {
    return next(
      createValidationError(
        "Warranty request body cannot be empty.",
        "WARRANTY_BODY_EMPTY"
      )
    );
  }

  return next();
}


/* =========================================================
   WRAPPER UNWRAPPING
   ---------------------------------------------------------
   Accepts EITHER:

     { ...warranty fields... }

   OR:

     { "warranty": { ...warranty fields... } }

   When wrapped, the wrapper MUST be the only key.
========================================================= */

function unwrapWarrantyBody(req, res, next) {
  if (!Object.prototype.hasOwnProperty.call(req.body, WRAPPER_KEY)) {
    return next();
  }

  const bodyKeys = Object.keys(req.body);

  if (
    bodyKeys.length !== 1 ||
    !isPlainObject(req.body[WRAPPER_KEY])
  ) {
    return next(
      createValidationError(
        "When using the warranty wrapper, it must be the only request field and must contain an object.",
        "INVALID_WARRANTY_WRAPPER",
        WRAPPER_KEY
      )
    );
  }

  req.body = req.body[WRAPPER_KEY];

  if (Object.keys(req.body).length === 0) {
    return next(
      createValidationError(
        "Warranty request body cannot be empty.",
        "WARRANTY_BODY_EMPTY"
      )
    );
  }

  return next();
}


/* =========================================================
   FORBIDDEN FIELD CHECK
========================================================= */

function rejectForbiddenFields(req, res, next) {
  const forbiddenFields = Object.keys(req.body).filter((field) =>
    FORBIDDEN_FIELDS.has(field)
  );

  if (forbiddenFields.length > 0) {
    const error = createValidationError(
      "Client-controlled fields are not allowed.",
      "WARRANTY_FORBIDDEN_FIELDS"
    );

    error.details = forbiddenFields.map((field) => ({
      field,
      message: `${field} is controlled by the server.`,
    }));

    return next(error);
  }

  return next();
}


/* =========================================================
   UNKNOWN FIELD CHECK
========================================================= */

function validateAllowedFields(req, res, next) {
  const unknownFields = Object.keys(req.body).filter(
    (field) => !ALLOWED_FIELDS.has(field)
  );

  if (unknownFields.length > 0) {
    const error = createValidationError(
      "Warranty request contains unsupported fields.",
      "WARRANTY_UNKNOWN_FIELDS"
    );

    error.details = unknownFields.map((field) => ({
      field,
      message: `${field} is not allowed in a warranty request.`,
    }));

    return next(error);
  }

  return next();
}


/* =========================================================
   AVAILABLE VALIDATION
========================================================= */

function validateAvailable(req, res, next) {
  if (
    req.body.available === undefined ||
    req.body.available === null
  ) {
    req.body.available = false;
    return next();
  }

  if (typeof req.body.available !== "boolean") {
    return next(
      createValidationError(
        "available must be a boolean.",
        "WARRANTY_AVAILABLE_TYPE",
        "available"
      )
    );
  }

  return next();
}


/* =========================================================
   STRING VALIDATION CORE
   ---------------------------------------------------------
   Returns null on success, or a validation error.
   Mutates body[fieldName] with the trimmed value.
========================================================= */

function validateStringField(
  body,
  fieldName,
  limits,
  codePrefix,
  { required = false } = {}
) {
  const value = body[fieldName];

  if (value === undefined || value === null) {
    if (required) {
      return createValidationError(
        `${fieldName} is required when available is true.`,
        `${codePrefix}_REQUIRED`,
        fieldName
      );
    }
    return null;
  }

  if (typeof value !== "string") {
    return createValidationError(
      `${fieldName} must be a string.`,
      `${codePrefix}_TYPE`,
      fieldName
    );
  }

  const normalized = value.trim();

  if (normalized.length === 0) {
    if (required) {
      return createValidationError(
        `${fieldName} is required when available is true.`,
        `${codePrefix}_REQUIRED`,
        fieldName
      );
    }

    return createValidationError(
      `${fieldName} cannot be empty when supplied.`,
      `${codePrefix}_EMPTY`,
      fieldName
    );
  }

  if (containsControlCharacters(normalized)) {
    return createValidationError(
      `${fieldName} contains invalid control characters.`,
      `${codePrefix}_CONTROL_CHARACTER`,
      fieldName
    );
  }

  if (normalized.length < limits.min) {
    return createValidationError(
      `${fieldName} must contain at least ${limits.min} characters.`,
      `${codePrefix}_MIN_LENGTH`,
      fieldName
    );
  }

  if (normalized.length > limits.max) {
    return createValidationError(
      `${fieldName} must not exceed ${limits.max} characters.`,
      `${codePrefix}_MAX_LENGTH`,
      fieldName
    );
  }

  body[fieldName] = normalized;

  return null;
}


/* =========================================================
   CONDITIONAL REQUIRED FIELDS
   ---------------------------------------------------------
   available=true:
     duration*
     type*
     provider*

   available=false:
     duration, type, provider are OPTIONAL but if supplied,
     they must still be valid strings.
========================================================= */

function validateConditionalFields(req, res, next) {
  const available = req.body.available === true;

  const fields = [
    {
      name: "duration",
      limits: WARRANTY_LIMITS.duration,
      code: "WARRANTY_DURATION",
    },
    {
      name: "type",
      limits: WARRANTY_LIMITS.type,
      code: "WARRANTY_TYPE",
    },
    {
      name: "provider",
      limits: WARRANTY_LIMITS.provider,
      code: "WARRANTY_PROVIDER",
    },
  ];

  for (const field of fields) {
    const error = validateStringField(
      req.body,
      field.name,
      field.limits,
      field.code,
      { required: available }
    );

    if (error) {
      return next(error);
    }
  }

  return next();
}


/* =========================================================
   OPTIONAL STRING FIELDS
   ---------------------------------------------------------
   description
   conditions
   exclusions
========================================================= */

function validateOptionalFields(req, res, next) {
  const optionalFields = [
    {
      name: "description",
      limits: WARRANTY_LIMITS.description,
      code: "WARRANTY_DESCRIPTION",
    },
    {
      name: "conditions",
      limits: WARRANTY_LIMITS.conditions,
      code: "WARRANTY_CONDITIONS",
    },
    {
      name: "exclusions",
      limits: WARRANTY_LIMITS.exclusions,
      code: "WARRANTY_EXCLUSIONS",
    },
  ];

  for (const field of optionalFields) {
    const error = validateStringField(
      req.body,
      field.name,
      field.limits,
      field.code,
      { required: false }
    );

    if (error) {
      return next(error);
    }
  }

  return next();
}


/* =========================================================
   SERVICE CENTER
   ---------------------------------------------------------
   REQUIRED when available=true
   STRING, MIN 2, MAX 500
========================================================= */

function validateServiceCenter(req, res, next) {
  const available = req.body.available === true;

  const error = validateStringField(
    req.body,
    "serviceCenter",
    WARRANTY_LIMITS.serviceCenter,
    "WARRANTY_SERVICE_CENTER",
    { required: available }
  );

  if (error) {
    return next(error);
  }

  return next();
}


/* =========================================================
   CONTROL CHARACTER VALIDATION (final defensive pass)
========================================================= */

function validateControlCharacters(req, res, next) {
  const stringFields = [
    "duration",
    "type",
    "provider",
    "description",
    "conditions",
    "exclusions",
    "serviceCenter",
  ];

  for (const fieldName of stringFields) {
    const value = req.body[fieldName];

    if (containsControlCharacters(value)) {
      return next(
        createValidationError(
          `${fieldName} contains invalid control characters.`,
          "WARRANTY_CONTROL_CHARACTER",
          fieldName
        )
      );
    }
  }

  return next();
}


/* =========================================================
   CENTRAL WARRANTY VALIDATOR
   ---------------------------------------------------------
   Called ONLY ONCE.
   Supports:
     false
     { valid: false }
     { success: false }
     { errors: {...} }
     { normalized: {...} }
     { data: {...} }
========================================================= */

function validateWithCentralValidator(req, res, next) {
  try {
    const result = validateWarrantyPayload(req.body, {
      requiredFields: [],
    });

    /* ----------------------------------------------------
       false
    ---------------------------------------------------- */

    if (result === false) {
      return next(
        createValidationError(
          "Warranty validation failed.",
          "PRODUCT_WARRANTY_VALIDATION_ERROR"
        )
      );
    }

    /* ----------------------------------------------------
       { valid: false }
    ---------------------------------------------------- */

    if (result && result.valid === false) {
      const error = createValidationError(
        result.message || "Warranty validation failed.",
        result.code || "PRODUCT_WARRANTY_VALIDATION_ERROR"
      );

      error.details = result.errors || {};

      return next(error);
    }

    /* ----------------------------------------------------
       { success: false }
    ---------------------------------------------------- */

    if (result && result.success === false) {
      const error = createValidationError(
        result.message || "Warranty validation failed.",
        result.code || "PRODUCT_WARRANTY_VALIDATION_ERROR"
      );

      error.details = result.errors || {};

      return next(error);
    }

    /* ----------------------------------------------------
       { errors: {...} } non-empty
    ---------------------------------------------------- */

    if (
      result &&
      result.errors &&
      typeof result.errors === "object" &&
      Object.keys(result.errors).length > 0
    ) {
      const error = createValidationError(
        "Warranty validation failed.",
        "PRODUCT_WARRANTY_VALIDATION_ERROR"
      );

      error.details = result.errors;

      return next(error);
    }

    /* ----------------------------------------------------
       Prefer normalized result
    ---------------------------------------------------- */

    let normalizedWarranty = req.body;

    if (result && result.normalized !== undefined) {
      normalizedWarranty = result.normalized;
    } else if (result && result.data !== undefined) {
      normalizedWarranty = result.data;
    }

    if (!isPlainObject(normalizedWarranty)) {
      return next(
        createValidationError(
          "Central warranty validator returned an invalid normalized result.",
          "WARRANTY_VALIDATOR_RESULT_INVALID"
        )
      );
    }

    /* ----------------------------------------------------
       Re-verify allowed + forbidden fields on the
       normalized result.
    ---------------------------------------------------- */

    const normalizedKeys = Object.keys(normalizedWarranty);

    for (const key of normalizedKeys) {
      if (FORBIDDEN_FIELDS.has(key)) {
        return next(
          createValidationError(
            `Normalized warranty contains forbidden field: ${key}.`,
            "WARRANTY_FORBIDDEN_FIELDS"
          )
        );
      }

      if (!ALLOWED_FIELDS.has(key)) {
        return next(
          createValidationError(
            `Normalized warranty contains unsupported field: ${key}.`,
            "WARRANTY_UNKNOWN_FIELDS"
          )
        );
      }
    }

    req.body = normalizedWarranty;
    req.validatedWarranty = normalizedWarranty;

    return next();
  } catch (error) {
    return next(error);
  }
}


/* =========================================================
   SHARED WRITE PIPELINE
   ---------------------------------------------------------
   Middleware chain used by POST, PUT, PATCH.
========================================================= */

const writeWarrantyPipeline = [
  validateProductId,
  validateBody,
  unwrapWarrantyBody,
  rejectForbiddenFields,
  validateAllowedFields,
  validateAvailable,
  validateConditionalFields,
  validateOptionalFields,
  validateServiceCenter,
  validateControlCharacters,
  validateWithCentralValidator,
  productWarrantyController.saveWarranty,
];


/* =========================================================
   POST / PUT / PATCH
========================================================= */

router.post(
  "/:productId/warranty",
  ...writeWarrantyPipeline
);

router.put(
  "/:productId/warranty",
  ...writeWarrantyPipeline
);

router.patch(
  "/:productId/warranty",
  ...writeWarrantyPipeline
);


/* =========================================================
   GET WARRANTY
========================================================= */

router.get(
  "/:productId/warranty",
  validateProductId,
  productWarrantyController.getWarranty
);


/* =========================================================
   DELETE WARRANTY
========================================================= */

router.delete(
  "/:productId/warranty",
  validateProductId,
  productWarrantyController.deleteWarranty
);


/* =========================================================
   EXPORT
========================================================= */

module.exports = router;