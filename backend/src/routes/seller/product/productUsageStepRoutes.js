"use strict";

/* =========================================================
   SJR CROWNIA

   SELLER PRODUCT USAGE STEP ROUTES

   FILE:
   src/routes/seller/product/productUsageStepRoutes.js

   PARENT ROUTE:
   /api/seller/products

   FINAL ENDPOINTS:
   ---------------------------------------------------------
   POST
   /api/seller/products/:productId/usage-steps

   GET
   /api/seller/products/:productId/usage-steps

   DELETE
   /api/seller/products/:productId/usage-steps/:stepId

   AUTHENTICATION:
   ---------------------------------------------------------
   Seller JWT authentication is handled by the parent router.

   DO NOT add seller authentication middleware here.

   RESPONSIBILITY:
   ---------------------------------------------------------
   • Product UUID v4 validation
   • Usage-step UUID v4 validation
   • Required (*) validation
   • Min / max validation
   • Strict data types
   • Maximum 100 usage steps
   • Unknown-field protection
   • Client sellerId protection
   • Client productId protection
   • ✅ Optional stepNumber with auto-assignment
   • Duplicate stepNumber protection (when provided)
   • Control-character protection
   • Central validator integration

   SERVICE / DATABASE RESPONSIBILITY:
   ---------------------------------------------------------
   • Seller ownership
   • Product existence
   • Replace transaction
   • ✅ Auto-assign stepNumber from array index
   • Duplicate database handling
   • Database persistence
   • Database-level constraints
========================================================= */

const express = require("express");

const router = express.Router({
  mergeParams: true,
});

/* =========================================================
   CONTROLLER
========================================================= */

const productUsageStepController = require(
  "../../../controllers/seller/product/productUsageStepController"
);

/* =========================================================
   CENTRAL USAGE STEP VALIDATOR
========================================================= */

const usageStepValidatorModule = require(
  "../../../validators/seller/product/productUsageStepValidator"
);

if (
  !usageStepValidatorModule ||
  typeof usageStepValidatorModule.validateUsageStepArray !==
    "function"
) {
  throw new Error(
    "[SJR CROWNIA] productUsageStepValidator.validateUsageStepArray must be a function."
  );
}

const {
  validateUsageStepArray,
} = usageStepValidatorModule;

/* =========================================================
   CONTROLLER VALIDATION
========================================================= */

if (
  !productUsageStepController ||
  typeof productUsageStepController.saveUsageSteps !==
    "function"
) {
  throw new TypeError(
    "[SJR CROWNIA] productUsageStepController.saveUsageSteps must be a function."
  );
}

if (
  typeof productUsageStepController.listUsageSteps !==
    "function"
) {
  throw new TypeError(
    "[SJR CROWNIA] productUsageStepController.listUsageSteps must be a function."
  );
}

if (
  typeof productUsageStepController.deleteUsageStep !==
    "function"
) {
  throw new TypeError(
    "[SJR CROWNIA] productUsageStepController.deleteUsageStep must be a function."
  );
}

/* =========================================================
   CONSTANTS
========================================================= */

const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const UUID_LENGTH = 36;

/* =========================================================
   USAGE STEP LIMITS
========================================================= */

const USAGE_STEP_LIMITS = {
  maxSteps: 100,

  stepNumber: {
    min: 1,
    max: 100,
  },

  title: {
    min: 2,
    max: 150,
  },

  description: {
    min: 5,
    max: 5000,
  },
};

/* =========================================================
   ALLOWED TOP-LEVEL BODY FIELDS
========================================================= */

const ALLOWED_BODY_FIELDS = new Set([
  "usageSteps",
]);

/* =========================================================
   ALLOWED USAGE STEP FIELDS
========================================================= */

const ALLOWED_STEP_FIELDS = new Set([
  "stepNumber",
  "title",
  "description",
]);

/* =========================================================
   FORBIDDEN CLIENT-CONTROLLED FIELDS
========================================================= */

const FORBIDDEN_FIELDS = new Set([
  "sellerId",
  "productId",
  "createdBy",
  "updatedBy",
  "createdAt",
  "updatedAt",
  "id",
  "usageStepId",
  "stepId",
]);

/* =========================================================
   ERROR HELPER
========================================================= */

function createValidationError(
  message,
  code = "PRODUCT_USAGE_STEP_VALIDATION_ERROR",
  field = "body",
  statusCode = 400
) {
  const error = new Error(message);

  error.code = code;
  error.statusCode = statusCode;
  error.status = statusCode;
  error.field = field;

  return error;
}

/* =========================================================
   PLAIN OBJECT CHECK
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
   HAS OWN PROPERTY
========================================================= */

function hasOwn(object, property) {
  return Object.prototype.hasOwnProperty.call(
    object,
    property
  );
}

/* =========================================================
   ✅ isStepNumberProvided
   ---------------------------------------------------------
   Central predicate for "does this step have an explicit
   stepNumber?" Used by all stepNumber-related middleware.
========================================================= */

function isStepNumberProvided(value) {
  return (
    value !== undefined &&
    value !== null &&
    value !== ""
  );
}

/* =========================================================
   PRODUCT UUID VALIDATION
========================================================= */

function validateProductId(req, res, next) {
  if (!req.params || typeof req.params !== "object") {
    return next(
      createValidationError(
        "Route parameters are required.",
        "ROUTE_PARAMS_REQUIRED",
        "params"
      )
    );
  }

  const productId = req.params.productId;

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

  if (normalizedProductId.length !== UUID_LENGTH) {
    return next(
      createValidationError(
        `Product ID must contain exactly ${UUID_LENGTH} characters.`,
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
   USAGE STEP UUID VALIDATION
========================================================= */

function validateStepId(req, res, next) {
  if (!req.params || typeof req.params !== "object") {
    return next(
      createValidationError(
        "Route parameters are required.",
        "ROUTE_PARAMS_REQUIRED",
        "params"
      )
    );
  }

  const stepId = req.params.stepId;

  if (
    typeof stepId !== "string" ||
    stepId.trim().length === 0
  ) {
    return next(
      createValidationError(
        "Usage step ID is required.",
        "USAGE_STEP_ID_REQUIRED",
        "stepId"
      )
    );
  }

  const normalizedStepId = stepId.trim();

  if (normalizedStepId.length !== UUID_LENGTH) {
    return next(
      createValidationError(
        `Usage step ID must contain exactly ${UUID_LENGTH} characters.`,
        "USAGE_STEP_ID_LENGTH",
        "stepId"
      )
    );
  }

  if (!UUID_V4_REGEX.test(normalizedStepId)) {
    return next(
      createValidationError(
        "Usage step ID must be a valid UUID v4.",
        "USAGE_STEP_ID_INVALID",
        "stepId"
      )
    );
  }

  req.params.stepId = normalizedStepId.toLowerCase();

  return next();
}

/* =========================================================
   BODY VALIDATION
========================================================= */

function validateBody(req, res, next) {
  if (req.body === undefined) {
    return next(
      createValidationError(
        "Usage step request body is required.",
        "USAGE_STEP_BODY_REQUIRED"
      )
    );
  }

  if (!isPlainObject(req.body)) {
    return next(
      createValidationError(
        "Usage step request body must be a plain object.",
        "USAGE_STEP_BODY_TYPE"
      )
    );
  }

  if (Object.keys(req.body).length === 0) {
    return next(
      createValidationError(
        "Usage step request body cannot be empty.",
        "USAGE_STEP_BODY_EMPTY"
      )
    );
  }

  return next();
}

/* =========================================================
   FORBIDDEN FIELD VALIDATION
========================================================= */

function rejectForbiddenFields(req, res, next) {
  const forbiddenFields = Object.keys(req.body).filter(
    (field) => FORBIDDEN_FIELDS.has(field)
  );

  if (forbiddenFields.length > 0) {
    const error = createValidationError(
      "Client-controlled fields are not allowed.",
      "USAGE_STEP_FORBIDDEN_FIELDS",
      "body",
      403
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
   TOP-LEVEL UNKNOWN FIELD VALIDATION
========================================================= */

function validateTopLevelFields(req, res, next) {
  const unknownFields = Object.keys(req.body).filter(
    (field) => !ALLOWED_BODY_FIELDS.has(field)
  );

  if (unknownFields.length > 0) {
    const error = createValidationError(
      "Usage step request contains unsupported fields.",
      "USAGE_STEP_UNKNOWN_BODY_FIELDS"
    );

    error.details = unknownFields.map((field) => ({
      field,
      message: `${field} is not allowed in the usage step request.`,
    }));

    return next(error);
  }

  return next();
}

/* =========================================================
   REQUIRED usageSteps*
========================================================= */

function validateRequiredUsageSteps(req, res, next) {
  if (!hasOwn(req.body, "usageSteps")) {
    return next(
      createValidationError(
        "usageSteps is required.",
        "USAGE_STEPS_REQUIRED",
        "usageSteps"
      )
    );
  }

  return next();
}

/* =========================================================
   usageSteps ARRAY TYPE + MAX
========================================================= */

function validateUsageStepsArray(req, res, next) {
  const usageSteps = req.body.usageSteps;

  if (!Array.isArray(usageSteps)) {
    return next(
      createValidationError(
        "usageSteps must be an array.",
        "USAGE_STEPS_TYPE",
        "usageSteps"
      )
    );
  }

  if (usageSteps.length > USAGE_STEP_LIMITS.maxSteps) {
    return next(
      createValidationError(
        `usageSteps must not contain more than ${USAGE_STEP_LIMITS.maxSteps} steps.`,
        "USAGE_STEPS_MAX_ITEMS",
        "usageSteps"
      )
    );
  }

  return next();
}

/* =========================================================
   USAGE STEP ROW OBJECT VALIDATION
========================================================= */

function validateUsageStepRows(req, res, next) {
  const usageSteps = req.body.usageSteps;

  for (let index = 0; index < usageSteps.length; index += 1) {
    const step = usageSteps[index];
    const fieldPrefix = `usageSteps[${index}]`;

    if (!isPlainObject(step)) {
      return next(
        createValidationError(
          `${fieldPrefix} must be a plain object.`,
          "USAGE_STEP_ROW_TYPE",
          fieldPrefix
        )
      );
    }

    const unknownFields = Object.keys(step).filter(
      (field) => !ALLOWED_STEP_FIELDS.has(field)
    );

    if (unknownFields.length > 0) {
      const error = createValidationError(
        `${fieldPrefix} contains unsupported fields.`,
        "USAGE_STEP_UNKNOWN_FIELDS",
        fieldPrefix
      );

      error.details = unknownFields.map((field) => ({
        field: `${fieldPrefix}.${field}`,
        message: `${field} is not allowed in a usage step.`,
      }));

      return next(error);
    }
  }

  return next();
}

/* =========================================================
   ✅ stepNumber (OPTIONAL)
   ---------------------------------------------------------
   When provided:
     Type:  integer
     Min:   1
     Max:   100

   When missing: allowed — the service auto-assigns it from
                 the array index.

   Numeric strings are rejected.
========================================================= */

function validateStepNumbers(req, res, next) {
  const usageSteps = req.body.usageSteps;

  for (let index = 0; index < usageSteps.length; index += 1) {
    const step = usageSteps[index];
    const field = `usageSteps[${index}].stepNumber`;

    /* ✅ OPTIONAL — skip when missing */
    if (!isStepNumberProvided(step.stepNumber)) {
      continue;
    }

    /* Strict number type */
    if (typeof step.stepNumber !== "number") {
      return next(
        createValidationError(
          `${field} must be an integer.`,
          "USAGE_STEP_NUMBER_TYPE",
          field
        )
      );
    }

    if (!Number.isFinite(step.stepNumber)) {
      return next(
        createValidationError(
          `${field} must be a finite number.`,
          "USAGE_STEP_NUMBER_INVALID",
          field
        )
      );
    }

    if (!Number.isSafeInteger(step.stepNumber)) {
      return next(
        createValidationError(
          `${field} must be a safe integer.`,
          "USAGE_STEP_NUMBER_SAFE_INTEGER",
          field
        )
      );
    }

    if (
      step.stepNumber <
      USAGE_STEP_LIMITS.stepNumber.min
    ) {
      return next(
        createValidationError(
          `${field} must be at least ${USAGE_STEP_LIMITS.stepNumber.min}.`,
          "USAGE_STEP_NUMBER_MIN",
          field
        )
      );
    }

    if (
      step.stepNumber >
      USAGE_STEP_LIMITS.stepNumber.max
    ) {
      return next(
        createValidationError(
          `${field} must not exceed ${USAGE_STEP_LIMITS.stepNumber.max}.`,
          "USAGE_STEP_NUMBER_MAX",
          field
        )
      );
    }
  }

  return next();
}

/* =========================================================
   title* — string, 2–150
========================================================= */

function validateStepTitles(req, res, next) {
  const usageSteps = req.body.usageSteps;

  for (let index = 0; index < usageSteps.length; index += 1) {
    const step = usageSteps[index];
    const field = `usageSteps[${index}].title`;

    if (step.title === undefined || step.title === null) {
      return next(
        createValidationError(
          `${field} is required.`,
          "USAGE_STEP_TITLE_REQUIRED",
          field
        )
      );
    }

    if (typeof step.title !== "string") {
      return next(
        createValidationError(
          `${field} must be a string.`,
          "USAGE_STEP_TITLE_TYPE",
          field
        )
      );
    }

    const title = step.title.trim().replace(/\s+/g, " ");

    if (title.length === 0) {
      return next(
        createValidationError(
          `${field} cannot be empty.`,
          "USAGE_STEP_TITLE_EMPTY",
          field
        )
      );
    }

    if (title.length < USAGE_STEP_LIMITS.title.min) {
      return next(
        createValidationError(
          `${field} must contain at least ${USAGE_STEP_LIMITS.title.min} characters.`,
          "USAGE_STEP_TITLE_MIN_LENGTH",
          field
        )
      );
    }

    if (title.length > USAGE_STEP_LIMITS.title.max) {
      return next(
        createValidationError(
          `${field} must not exceed ${USAGE_STEP_LIMITS.title.max} characters.`,
          "USAGE_STEP_TITLE_MAX_LENGTH",
          field
        )
      );
    }

    step.title = title;
  }

  return next();
}

/* =========================================================
   description* — string, 5–5000
========================================================= */

function validateStepDescriptions(req, res, next) {
  const usageSteps = req.body.usageSteps;

  for (let index = 0; index < usageSteps.length; index += 1) {
    const step = usageSteps[index];
    const field = `usageSteps[${index}].description`;

    if (step.description === undefined || step.description === null) {
      return next(
        createValidationError(
          `${field} is required.`,
          "USAGE_STEP_DESCRIPTION_REQUIRED",
          field
        )
      );
    }

    if (typeof step.description !== "string") {
      return next(
        createValidationError(
          `${field} must be a string.`,
          "USAGE_STEP_DESCRIPTION_TYPE",
          field
        )
      );
    }

    const description = step.description.trim();

    if (description.length === 0) {
      return next(
        createValidationError(
          `${field} cannot be empty.`,
          "USAGE_STEP_DESCRIPTION_EMPTY",
          field
        )
      );
    }

    if (description.length < USAGE_STEP_LIMITS.description.min) {
      return next(
        createValidationError(
          `${field} must contain at least ${USAGE_STEP_LIMITS.description.min} characters.`,
          "USAGE_STEP_DESCRIPTION_MIN_LENGTH",
          field
        )
      );
    }

    if (description.length > USAGE_STEP_LIMITS.description.max) {
      return next(
        createValidationError(
          `${field} must not exceed ${USAGE_STEP_LIMITS.description.max} characters.`,
          "USAGE_STEP_DESCRIPTION_MAX_LENGTH",
          field
        )
      );
    }

    step.description = description;
  }

  return next();
}

/* =========================================================
   ✅ DUPLICATE stepNumber CHECK
   ---------------------------------------------------------
   Only checks steps that HAVE a stepNumber.
   Auto-assigned (missing) step numbers are ignored here —
   the service handles them consistently.
========================================================= */

function validateDuplicateStepNumbers(req, res, next) {
  const usageSteps = req.body.usageSteps;
  const seen = new Set();

  for (let index = 0; index < usageSteps.length; index += 1) {
    const step = usageSteps[index];
    const stepNumber = step.stepNumber;

    /* ✅ Skip auto-assigned step numbers */
    if (!isStepNumberProvided(stepNumber)) {
      continue;
    }

    if (seen.has(stepNumber)) {
      return next(
        createValidationError(
          `Duplicate stepNumber ${stepNumber} found in usageSteps.`,
          "USAGE_STEP_DUPLICATE_NUMBER",
          `usageSteps[${index}].stepNumber`
        )
      );
    }

    seen.add(stepNumber);
  }

  return next();
}

/* =========================================================
   ✅ CONTROL CHARACTER VALIDATION
   ---------------------------------------------------------
   Rejects NUL–BS, VT, FF, SO–US, DEL — but PRESERVES
   tab (\t), line-feed (\n), carriage-return (\r).

   Multi-paragraph descriptions are allowed.
========================================================= */

const INVALID_CONTROL_CHAR_REGEX =
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

function validateNoControlCharacters(req, res, next) {
  const usageSteps = req.body.usageSteps;

  for (let index = 0; index < usageSteps.length; index += 1) {
    const step = usageSteps[index];

    const fields = ["title", "description"];

    for (const fieldName of fields) {
      const value = step[fieldName];

      if (
        typeof value === "string" &&
        INVALID_CONTROL_CHAR_REGEX.test(value)
      ) {
        return next(
          createValidationError(
            `usageSteps[${index}].${fieldName} contains invalid control characters.`,
            "USAGE_STEP_CONTROL_CHARACTER",
            `usageSteps[${index}].${fieldName}`
          )
        );
      }
    }
  }

  return next();
}

/* =========================================================
   CENTRAL VALIDATOR
========================================================= */

function validateWithCentralValidator(req, res, next) {
  try {
    const result = validateUsageStepArray(req.body.usageSteps, {
      stepNumberFallback: true,
    });

    if (result === false) {
      return next(
        createValidationError(
          "Usage step validation failed.",
          "PRODUCT_USAGE_STEP_VALIDATION_ERROR"
        )
      );
    }

    if (result && result.valid === false) {
      const error = createValidationError(
        "Usage step validation failed.",
        "PRODUCT_USAGE_STEP_VALIDATION_ERROR"
      );
      error.details = result.errors || {};
      return next(error);
    }

    if (result && result.success === false) {
      const error = createValidationError(
        "Usage step validation failed.",
        "PRODUCT_USAGE_STEP_VALIDATION_ERROR"
      );
      error.details = result.errors || {};
      return next(error);
    }

    if (
      result &&
      result.errors &&
      typeof result.errors === "object" &&
      Object.keys(result.errors).length > 0
    ) {
      const error = createValidationError(
        "Usage step validation failed.",
        "PRODUCT_USAGE_STEP_VALIDATION_ERROR"
      );
      error.details = result.errors;
      return next(error);
    }

    /* ✅ Prefer normalized output */
    if (result && Array.isArray(result.normalized)) {
      req.validatedUsageSteps = result.normalized;
    } else if (result && Array.isArray(result.data)) {
      req.validatedUsageSteps = result.data;
    } else {
      req.validatedUsageSteps = req.body.usageSteps;
    }

    req.body.usageSteps = req.validatedUsageSteps;

    return next();
  } catch (error) {
    return next(error);
  }
}

/* =========================================================
   POST
   ---------------------------------------------------------
   POST /api/seller/products/:productId/usage-steps

   REQUIRED:
   ---------------------------------------------------------
   usageSteps*

   Each usage step:
   ---------------------------------------------------------
   title*        (string, 2–150)
   description*  (string, 5–5000)

   OPTIONAL:
   ---------------------------------------------------------
   stepNumber    (integer, 1–100) — auto-assigned if omitted
========================================================= */

router.post(
  "/:productId/usage-steps",

  /* 1. Product UUID v4 */
  validateProductId,

  /* 2. Body structure */
  validateBody,

  /* 3. Reject server-controlled fields */
  rejectForbiddenFields,

  /* 4. Reject unknown top-level fields */
  validateTopLevelFields,

  /* 5. usageSteps* */
  validateRequiredUsageSteps,

  /* 6. Array + max 100 */
  validateUsageStepsArray,

  /* 7. Every row must be a plain object */
  validateUsageStepRows,

  /* 8. stepNumber — OPTIONAL; validate only if provided */
  validateStepNumbers,

  /* 9. title* + string + 2–150 */
  validateStepTitles,

  /* 10. description* + string + 5–5000 */
  validateStepDescriptions,

  /* 11. Duplicate stepNumber (only when provided) */
  validateDuplicateStepNumbers,

  /* 12. Control character protection */
  validateNoControlCharacters,

  /* 13. Central validator — ONCE */
  validateWithCentralValidator,

  /* 14. Controller */
  productUsageStepController.saveUsageSteps
);

/* =========================================================
   GET
========================================================= */

router.get(
  "/:productId/usage-steps",
  validateProductId,
  productUsageStepController.listUsageSteps
);

/* =========================================================
   DELETE
========================================================= */

router.delete(
  "/:productId/usage-steps/:stepId",
  validateProductId,
  validateStepId,
  productUsageStepController.deleteUsageStep
);

/* =========================================================
   EXPORT
========================================================= */

module.exports = router;