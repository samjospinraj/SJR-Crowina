"use strict";

/* =========================================================
   SJR CROWNIA
   PRODUCT UNIT ROUTES

   FILE:
   src/routes/seller/product/productUnitRoutes.js

   MOUNTED AT:
   /api/seller/product-units

   ENDPOINTS
   ---------------------------------------------------------
   GET    /api/seller/product-units
   POST   /api/seller/product-units
   GET    /api/seller/product-units/:unitId
   PUT    /api/seller/product-units/:unitId
   PATCH  /api/seller/product-units/:unitId
   DELETE /api/seller/product-units/:unitId
   POST   /api/seller/product-units/:unitId/reactivate

   AUTHENTICATION
   ---------------------------------------------------------
   Parent router already applies:
     authenticateSellerJWT

   DO NOT add seller authentication middleware here.

   REQUEST CONTRACT (POST / PUT)
   ---------------------------------------------------------
   {
     "name": "kg",
     "label": "Kilogram"
   }

   NORMALIZED
   ---------------------------------------------------------
   {
     "name": "KG",
     "label": "Kilogram"
   }

   REQUEST CONTRACT (PATCH)
   ---------------------------------------------------------
   {
     "name": "box",             // optional
     "label": "Custom carton"   // optional
   }

   REQUIRED
   ---------------------------------------------------------
   POST / PUT : name*
   PATCH      : at least one of { name, label }

   OPTIONAL
   ---------------------------------------------------------
   label

   LIMITS
   ---------------------------------------------------------
   name:  MIN = 1, MAX = 40
   label: MIN = 1, MAX = 100

   RESPONSIBILITY
   ---------------------------------------------------------
   • Validate request body
   • Required (*) validation
   • Min / max validation
   • Strict data types
   • Normalize name
   • Normalize label
   • Validate name characters
   • Reject client-controlled fields
   • Reject unknown fields
   • Central validator integration

   DATABASE / SERVICE RESPONSIBILITY
   ---------------------------------------------------------
   • Duplicate unit detection
   • Case-insensitive duplicate detection
   • Database insertion
   • Seller ownership
   • Shared unit permissions
   • Locking
   • Transaction handling
========================================================= */

const express = require("express");

const router = express.Router();

/* =========================================================
   CONTROLLER
========================================================= */

const controller = require(
  "../../../controllers/seller/product/productUnitController"
);

/* =========================================================
   CENTRAL UNIT VALIDATOR
========================================================= */

const unitValidatorModule = require(
  "../../../validators/seller/product/productUnitValidator"
);

if (
  !unitValidatorModule ||
  typeof unitValidatorModule.validateUnitPayload !== "function"
) {
  throw new Error(
    "[SJR CROWNIA] productUnitValidator.validateUnitPayload must be a function."
  );
}

const {
  validateUnitPayload,
  validateUpdateUnitPayload,
} = unitValidatorModule;

/* =========================================================
   CONTROLLER VALIDATION
========================================================= */

const REQUIRED_CONTROLLER_METHODS = [
  "getUnits",
  "getUnitById",
  "createUnit",
  "updateUnit",
  "deleteUnit",
  "reactivateUnit",
];

if (!controller || typeof controller !== "object") {
  throw new TypeError(
    "[SJR CROWNIA] productUnitController must export an object."
  );
}

for (const methodName of REQUIRED_CONTROLLER_METHODS) {
  if (typeof controller[methodName] !== "function") {
    throw new TypeError(
      `[SJR CROWNIA] productUnitController.${methodName} must be a function.`
    );
  }
}

/* =========================================================
   CONSTANTS
========================================================= */

const UUID_LENGTH = 36;
const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const UNIT_LIMITS = Object.freeze({
  NAME_MIN: 1,
  NAME_MAX: 40,

  LABEL_MIN: 1,
  LABEL_MAX: 100,

  MAX_BODY_FIELDS: 5,
});

/* Only these fields are accepted from the client. */
const ALLOWED_BODY_FIELDS = new Set(["name", "label"]);

/* These fields are always server-controlled. */
const FORBIDDEN_FIELDS = new Set([
  "id",
  "unitId",
  "sellerId",
  "createdBy",
  "createdBySellerId",
  "updatedBy",
  "isDefault",
  "isActive",
  "isLocked",
  "createdAt",
  "updatedAt",
  "deletedAt",
]);

/*
 * Unit name normalized to uppercase before this pattern is checked.
 *
 * Allowed:
 *   A-Z, 0-9, space, ., _, /, -
 *
 * Examples:
 *   KG, G, ML, L, PCS, BOX, 500 ML, KG/BOX
 */
const UNIT_NAME_PATTERN = /^[A-Z0-9][A-Z0-9 ._/-]*$/;

/*
 * Control characters.
 *
 * Excludes \t (0x09), \n (0x0A), \r (0x0D) — matches
 * the model/validator behaviour so tabs/newlines in names
 * and labels can be collapsed rather than rejected.
 */
const CONTROL_CHARACTER_PATTERN =
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

/* =========================================================
   ERROR HELPER
========================================================= */

function createValidationError(
  message,
  code = "PRODUCT_UNIT_VALIDATION_ERROR",
  field = "body",
  statusCode = 400
) {
  const error = new Error(message);

  error.name = code;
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
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);

  return prototype === Object.prototype || prototype === null;
}

/* =========================================================
   OWN PROPERTY CHECK
========================================================= */

function hasOwn(object, property) {
  return Object.prototype.hasOwnProperty.call(object, property);
}

/* =========================================================
   UNIT ID PARAM VALIDATION
   ---------------------------------------------------------
   Validates :unitId as a UUID v4 and normalizes to lowercase.
========================================================= */

function validateUnitIdParam(req, res, next) {
  const unitId = req.params?.unitId;

  if (unitId === undefined || unitId === null || unitId === "") {
    return next(
      createValidationError(
        "Unit ID is required.",
        "UNIT_ID_REQUIRED",
        "unitId"
      )
    );
  }

  if (typeof unitId !== "string") {
    return next(
      createValidationError(
        "Unit ID must be a string.",
        "INVALID_UNIT_ID_TYPE",
        "unitId"
      )
    );
  }

  const normalized = unitId.trim().toLowerCase();

  if (normalized.length !== UUID_LENGTH) {
    return next(
      createValidationError(
        `Unit ID must contain exactly ${UUID_LENGTH} characters.`,
        "INVALID_UNIT_ID_LENGTH",
        "unitId"
      )
    );
  }

  if (!UUID_V4_REGEX.test(normalized)) {
    return next(
      createValidationError(
        "Unit ID must be a valid UUID v4.",
        "INVALID_UNIT_ID",
        "unitId"
      )
    );
  }

  req.params.unitId = normalized;

  return next();
}

/* =========================================================
   BODY VALIDATION
========================================================= */

function validateUnitBody(req, res, next) {
  if (req.body === undefined || req.body === null) {
    return next(
      createValidationError(
        "Unit request body is required.",
        "UNIT_BODY_REQUIRED"
      )
    );
  }

  if (!isPlainObject(req.body)) {
    return next(
      createValidationError(
        "Unit request body must be a plain object.",
        "UNIT_BODY_TYPE"
      )
    );
  }

  if (Object.keys(req.body).length === 0) {
    return next(
      createValidationError(
        "Unit request body cannot be empty.",
        "UNIT_BODY_EMPTY"
      )
    );
  }

  if (Object.keys(req.body).length > UNIT_LIMITS.MAX_BODY_FIELDS) {
    return next(
      createValidationError(
        `Unit request body must not contain more than ${UNIT_LIMITS.MAX_BODY_FIELDS} fields.`,
        "UNIT_BODY_TOO_MANY_FIELDS"
      )
    );
  }

  return next();
}

/* =========================================================
   FORBIDDEN FIELD VALIDATION
========================================================= */

function rejectForbiddenFields(req, res, next) {
  const forbiddenFields = Object.keys(req.body).filter((field) =>
    FORBIDDEN_FIELDS.has(field)
  );

  if (forbiddenFields.length > 0) {
    const error = createValidationError(
      "Client-controlled fields are not allowed.",
      "UNIT_FORBIDDEN_FIELDS"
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
   UNKNOWN FIELD VALIDATION
========================================================= */

function validateAllowedFields(req, res, next) {
  const unknownFields = Object.keys(req.body).filter(
    (field) => !ALLOWED_BODY_FIELDS.has(field)
  );

  if (unknownFields.length > 0) {
    const error = createValidationError(
      "Unit request contains unsupported fields.",
      "UNIT_UNKNOWN_FIELDS"
    );

    error.details = unknownFields.map((field) => ({
      field,
      message: `${field} is not allowed in a unit request.`,
    }));

    return next(error);
  }

  return next();
}

/* =========================================================
   REQUIRED name*
========================================================= */

function validateRequiredName(req, res, next) {
  if (!hasOwn(req.body, "name")) {
    return next(
      createValidationError(
        "name is required.",
        "UNIT_NAME_REQUIRED",
        "name"
      )
    );
  }

  if (req.body.name === null || req.body.name === undefined) {
    return next(
      createValidationError(
        "name is required.",
        "UNIT_NAME_REQUIRED",
        "name"
      )
    );
  }

  return next();
}

/* =========================================================
   name TYPE
========================================================= */

function validateNameType(req, res, next) {
  if (typeof req.body.name !== "string") {
    return next(
      createValidationError(
        "name must be a string.",
        "UNIT_NAME_TYPE",
        "name"
      )
    );
  }

  return next();
}

/* =========================================================
   name CONTROL CHARACTER CHECK
========================================================= */

function validateNameControlCharacters(req, res, next) {
  if (CONTROL_CHARACTER_PATTERN.test(req.body.name)) {
    return next(
      createValidationError(
        "name contains invalid control characters.",
        "UNIT_NAME_CONTROL_CHARACTER",
        "name"
      )
    );
  }

  return next();
}

/* =========================================================
   NORMALIZE name
========================================================= */

function normalizeName(req, res, next) {
  req.body.name = req.body.name
    .trim()
    .replace(/\s+/g, " ")
    .toUpperCase();

  return next();
}

/* =========================================================
   name EMPTY CHECK
========================================================= */

function validateNameNotEmpty(req, res, next) {
  if (req.body.name.length === 0) {
    return next(
      createValidationError(
        "name cannot be empty.",
        "UNIT_NAME_EMPTY",
        "name"
      )
    );
  }

  return next();
}

/* =========================================================
   name MIN / MAX
========================================================= */

function validateNameLength(req, res, next) {
  const value = req.body.name;

  if (value.length < UNIT_LIMITS.NAME_MIN) {
    return next(
      createValidationError(
        `name must contain at least ${UNIT_LIMITS.NAME_MIN} character.`,
        "UNIT_NAME_MIN_LENGTH",
        "name"
      )
    );
  }

  if (value.length > UNIT_LIMITS.NAME_MAX) {
    return next(
      createValidationError(
        `name must not exceed ${UNIT_LIMITS.NAME_MAX} characters.`,
        "UNIT_NAME_MAX_LENGTH",
        "name"
      )
    );
  }

  return next();
}

/* =========================================================
   name CHARACTER VALIDATION
========================================================= */

function validateNameCharacters(req, res, next) {
  if (!UNIT_NAME_PATTERN.test(req.body.name)) {
    return next(
      createValidationError(
        "name may contain only letters, numbers, spaces, and . / - _ characters.",
        "UNIT_NAME_INVALID_CHARACTERS",
        "name"
      )
    );
  }

  return next();
}

/* =========================================================
   LABEL TYPE / NORMALIZATION / LIMITS
========================================================= */

function validateLabel(req, res, next) {
  const value = req.body.label;

  /* Optional */
  if (value === undefined || value === null) {
    return next();
  }

  /* Strict string */
  if (typeof value !== "string") {
    return next(
      createValidationError(
        "label must be a string.",
        "UNIT_LABEL_TYPE",
        "label"
      )
    );
  }

  /* Reject control characters before normalization */
  if (CONTROL_CHARACTER_PATTERN.test(value)) {
    return next(
      createValidationError(
        "label contains invalid control characters.",
        "UNIT_LABEL_CONTROL_CHARACTER",
        "label"
      )
    );
  }

  /* Normalize */
  const normalized = value.trim().replace(/\s+/g, " ");

  /* Optional empty → null */
  if (normalized.length === 0) {
    req.body.label = null;
    return next();
  }

  /* Minimum */
  if (normalized.length < UNIT_LIMITS.LABEL_MIN) {
    return next(
      createValidationError(
        `label must contain at least ${UNIT_LIMITS.LABEL_MIN} character.`,
        "UNIT_LABEL_MIN_LENGTH",
        "label"
      )
    );
  }

  /* Maximum */
  if (normalized.length > UNIT_LIMITS.LABEL_MAX) {
    return next(
      createValidationError(
        `label must not exceed ${UNIT_LIMITS.LABEL_MAX} characters.`,
        "UNIT_LABEL_MAX_LENGTH",
        "label"
      )
    );
  }

  req.body.label = normalized;

  return next();
}

/* =========================================================
   BUILD CENTRAL UNIT PAYLOAD
========================================================= */

function buildUnitPayload(req) {
  const payload = {
    name: req.body.name,
  };

  if (hasOwn(req.body, "label")) {
    payload.label = req.body.label;
  }

  return payload;
}

/* =========================================================
   CENTRAL VALIDATOR (CREATE / PUT)
========================================================= */

function validateWithCentralValidator(req, res, next) {
  try {
    const payload = buildUnitPayload(req);

    const result = validateUnitPayload(payload);

    if (result === false) {
      return next(
        createValidationError(
          "Unit validation failed.",
          "PRODUCT_UNIT_VALIDATION_ERROR"
        )
      );
    }

    if (result && result.valid === false) {
      const error = createValidationError(
        "Unit validation failed.",
        "PRODUCT_UNIT_VALIDATION_ERROR"
      );
      error.details = result.errors || {};
      return next(error);
    }

    if (
      result &&
      result.errors &&
      isPlainObject(result.errors) &&
      Object.keys(result.errors).length > 0
    ) {
      const error = createValidationError(
        "Unit validation failed.",
        "PRODUCT_UNIT_VALIDATION_ERROR"
      );
      error.details = result.errors;
      return next(error);
    }

    let validatedPayload;

    if (result && isPlainObject(result.normalized)) {
      validatedPayload = { ...result.normalized };
    } else if (result && isPlainObject(result.data)) {
      validatedPayload = { ...result.data };
    } else {
      validatedPayload = { ...payload };
    }

    if (
      typeof validatedPayload.name !== "string" ||
      validatedPayload.name.trim().length === 0
    ) {
      return next(
        createValidationError(
          "Validated unit name is missing or invalid.",
          "UNIT_VALIDATED_NAME_INVALID",
          "name"
        )
      );
    }

    req.validatedUnit = {
      name: validatedPayload.name
        .trim()
        .replace(/\s+/g, " ")
        .toUpperCase(),

      label:
        validatedPayload.label === undefined ||
        validatedPayload.label === null
          ? null
          : String(validatedPayload.label).trim().replace(/\s+/g, " "),
    };

    return next();
  } catch (error) {
    if (!error.statusCode && !error.status) {
      error.statusCode = 422;
      error.status = 422;
      error.code = error.code || "PRODUCT_UNIT_VALIDATION_ERROR";
    }
    return next(error);
  }
}

/* =========================================================
   PATCH-SPECIFIC MIDDLEWARE
========================================================= */

/* Reject empty update body */
function validateUnitUpdateBody(req, res, next) {
  if (!isPlainObject(req.body)) {
    return next(
      createValidationError(
        "Update body must be a plain object.",
        "UNIT_UPDATE_BODY_TYPE"
      )
    );
  }

  if (Object.keys(req.body).length === 0) {
    return next(
      createValidationError(
        "Update body cannot be empty. Provide at least one of: name, label.",
        "UNIT_UPDATE_BODY_EMPTY"
      )
    );
  }

  return next();
}

/* Validate optional name (only if present) */
function validateOptionalName(req, res, next) {
  if (!hasOwn(req.body, "name")) return next();

  if (typeof req.body.name !== "string") {
    return next(
      createValidationError(
        "name must be a string.",
        "UNIT_NAME_TYPE",
        "name",
        422
      )
    );
  }

  if (CONTROL_CHARACTER_PATTERN.test(req.body.name)) {
    return next(
      createValidationError(
        "name contains invalid control characters.",
        "UNIT_NAME_CONTROL_CHARACTER",
        "name",
        422
      )
    );
  }

  req.body.name = req.body.name
    .trim()
    .replace(/\s+/g, " ")
    .toUpperCase();

  if (req.body.name.length === 0) {
    return next(
      createValidationError(
        "name cannot be empty when provided.",
        "UNIT_NAME_EMPTY",
        "name",
        422
      )
    );
  }

  if (req.body.name.length > UNIT_LIMITS.NAME_MAX) {
    return next(
      createValidationError(
        `name must not exceed ${UNIT_LIMITS.NAME_MAX} characters.`,
        "UNIT_NAME_MAX_LENGTH",
        "name",
        422
      )
    );
  }

  if (!UNIT_NAME_PATTERN.test(req.body.name)) {
    return next(
      createValidationError(
        "name may contain only letters, numbers, spaces, and . / - _ characters.",
        "UNIT_NAME_INVALID_CHARACTERS",
        "name",
        422
      )
    );
  }

  return next();
}

/* Validate optional label (only if present) */
function validateOptionalLabel(req, res, next) {
  if (!hasOwn(req.body, "label")) return next();

  const value = req.body.label;

  if (value !== null && typeof value !== "string") {
    return next(
      createValidationError(
        "label must be a string or null.",
        "UNIT_LABEL_TYPE",
        "label",
        422
      )
    );
  }

  if (typeof value === "string") {
    if (CONTROL_CHARACTER_PATTERN.test(value)) {
      return next(
        createValidationError(
          "label contains invalid control characters.",
          "UNIT_LABEL_CONTROL_CHARACTER",
          "label",
          422
        )
      );
    }

    const normalized = value.trim().replace(/\s+/g, " ");

    if (normalized.length === 0) {
      req.body.label = null;
    } else if (normalized.length > UNIT_LIMITS.LABEL_MAX) {
      return next(
        createValidationError(
          `label must not exceed ${UNIT_LIMITS.LABEL_MAX} characters.`,
          "UNIT_LABEL_MAX_LENGTH",
          "label",
          422
        )
      );
    } else {
      req.body.label = normalized;
    }
  }

  return next();
}

/* Central validator for PATCH */
function validateUpdateWithCentralValidator(req, res, next) {
  try {
    const payload = {};

    if (hasOwn(req.body, "name")) payload.name = req.body.name;
    if (hasOwn(req.body, "label")) payload.label = req.body.label;

    const result = validateUpdateUnitPayload(payload);

    if (!result || result.valid === false) {
      const error = createValidationError(
        "Unit update validation failed.",
        "PRODUCT_UNIT_UPDATE_VALIDATION_ERROR",
        "body",
        422
      );
      error.details = (result && result.errors) || {};
      return next(error);
    }

    req.validatedUnitUpdate = { ...result.normalized };

    return next();
  } catch (error) {
    if (!error.statusCode && !error.status) {
      error.statusCode = 422;
      error.status = 422;
      error.code = error.code || "PRODUCT_UNIT_UPDATE_VALIDATION_ERROR";
    }
    return next(error);
  }
}

/* =========================================================
   SHARED MIDDLEWARE PIPELINES
========================================================= */

/* POST / PUT — full contract: name* is required */
const createOrReplacePipeline = [
  validateUnitBody,
  rejectForbiddenFields,
  validateAllowedFields,
  validateRequiredName,
  validateNameType,
  validateNameControlCharacters,
  normalizeName,
  validateNameNotEmpty,
  validateNameLength,
  validateNameCharacters,
  validateLabel,
  validateWithCentralValidator,
];

/* PATCH — partial: name and label are optional */
const partialUpdatePipeline = [
  validateUnitIdParam,
  validateUnitUpdateBody,
  rejectForbiddenFields,
  validateAllowedFields,
  validateOptionalName,
  validateOptionalLabel,
  validateUpdateWithCentralValidator,
];

/* =========================================================
   POST — CREATE
   ---------------------------------------------------------
   POST /api/seller/product-units
========================================================= */

router.post(
  "/",
  ...createOrReplacePipeline,
  controller.createUnit
);

/* =========================================================
   GET ALL UNITS
   ---------------------------------------------------------
   GET /api/seller/product-units
========================================================= */

router.get(
  "/",
  controller.getUnits
);

/* =========================================================
   GET SINGLE UNIT
   ---------------------------------------------------------
   GET /api/seller/product-units/:unitId
========================================================= */

router.get(
  "/:unitId",
  validateUnitIdParam,
  controller.getUnitById
);

/* =========================================================
   PUT — FULL REPLACE
   ---------------------------------------------------------
   PUT /api/seller/product-units/:unitId
   name* required, label optional
========================================================= */

router.put(
  "/:unitId",
  validateUnitIdParam,
  ...createOrReplacePipeline,
  controller.updateUnit
);

/* =========================================================
   PATCH — PARTIAL UPDATE
   ---------------------------------------------------------
   PATCH /api/seller/product-units/:unitId
   At least one of { name, label } required
========================================================= */

router.patch(
  "/:unitId",
  ...partialUpdatePipeline,
  controller.updateUnit
);

/* =========================================================
   DELETE — DELETE UNIT
   ---------------------------------------------------------
   DELETE /api/seller/product-units/:unitId

   Rules (enforced by the service layer):
     • default units cannot be deleted
     • locked units cannot be deleted
     • inactive custom units can be deleted if owned
     • seller must own the custom unit
========================================================= */

router.delete(
  "/:unitId",
  validateUnitIdParam,
  controller.deleteUnit
);

/* =========================================================
   REACTIVATE — RESTORE SOFT-DISABLED UNIT
   ---------------------------------------------------------
   POST /api/seller/product-units/:unitId/reactivate
========================================================= */

router.post(
  "/:unitId/reactivate",
  validateUnitIdParam,
  controller.reactivateUnit
);

/* =========================================================
   EXPORT
========================================================= */

module.exports = router;

/* =========================================================
   TEST EXPORTS
========================================================= */

module.exports.__internal = {
  UNIT_LIMITS,
  ALLOWED_BODY_FIELDS,
  FORBIDDEN_FIELDS,
  UNIT_NAME_PATTERN,
  CONTROL_CHARACTER_PATTERN,
  UUID_V4_REGEX,
  UUID_LENGTH,

  isPlainObject,
  hasOwn,

  validateUnitIdParam,
  validateUnitBody,
  rejectForbiddenFields,
  validateAllowedFields,
  validateRequiredName,
  validateNameType,
  validateNameControlCharacters,
  normalizeName,
  validateNameNotEmpty,
  validateNameLength,
  validateNameCharacters,
  validateLabel,
  buildUnitPayload,
  validateWithCentralValidator,
  validateUnitUpdateBody,
  validateOptionalName,
  validateOptionalLabel,
  validateUpdateWithCentralValidator,

  createValidationError,
};