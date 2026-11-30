"use strict";

/* =========================================================
   SJR CROWNIA
   PRODUCT UNIT CONTROLLER

   FILE:
   src/controllers/seller/product/productUnitController.js

   PURPOSE
   ---------------------------------------------------------
   • List all active/shared units
   • Search units
   • Get single unit by ID
   • Create a new shared unit
   • Update (PUT/PATCH) a unit
   • Delete a unit
   • Reactivate an inactive unit
   • Validate required (*) fields
   • Validate min/max limits
   • Validate strict data types
   • Validate unit name pattern
   • Reject unknown/protected fields
   • Normalize safe input
   • Broadcast newly created unit to all sellers
   • Return consistent API responses
   ========================================================= */

const {
  createProductUnit,
  updateProductUnit,
  deleteProductUnit,
  listProductUnits,
  getProductUnitById,
  restoreProductUnit,
} = require(
  "../../../services/seller/product/productUnitService"
);

const {
  validateUnitPayload,
  validateUpdateUnitPayload,
} = require(
  "../../../validators/seller/product/productUnitValidator"
);

/* =========================================================
   CONSTANTS
   ========================================================= */

const IS_PRODUCTION = process.env.NODE_ENV === "production";

/*
 * Unit name — REQUIRED (*)
 */
const NAME_MIN_LENGTH = 1;
const NAME_MAX_LENGTH = 40;

/*
 * Unit label — OPTIONAL
 */
const LABEL_MIN_LENGTH = 1;
const LABEL_MAX_LENGTH = 100;

/*
 * Search query
 */
const SEARCH_MAX_LENGTH = 100;

/*
 * Unit name allowed characters (checked AFTER uppercase
 * normalization, so pattern is uppercase-only).
 */
const UNIT_NAME_PATTERN = /^[A-Z0-9][A-Z0-9 ._/-]*$/;

/*
 * Only these fields may be supplied by the client.
 */
const ALLOWED_FIELDS = new Set(["name", "label"]);

/*
 * Server/database controlled fields.
 * NEVER allow the frontend to provide these.
 */
const PROTECTED_FIELDS = new Set([
  "id",
  "unitId",
  "sellerId",
  "seller",
  "sellerInfo",
  "createdBy",
  "createdBySellerId",
  "updatedBy",
  "isDefault",
  "isActive",
  "isLocked",
  "active",
  "status",
  "createdAt",
  "updatedAt",
  "deletedAt",
]);

/* =========================================================
   GET SELLER ID
   ---------------------------------------------------------
   SECURITY: Only trust req.seller. Do NOT fall back to
   req.user or req.auth, which may represent a different
   principal (e.g. an admin).
   ========================================================= */

const getProductUnitActor = (req) => {
  if (req?.seller?.id !== undefined && req.seller.id !== null) {
    return { role: "seller", id: req.seller.id };
  }

  const identity = req?.superAdmin || req?.admin;
  const role = String(
    req?.authRole || identity?.normalizedRole || identity?.role || ""
  ).toLowerCase();
  const actorRole = role.includes("super") ? "super_admin" : "admin";
  const id = identity?.userId ?? identity?.id ?? identity?.uuid;

  if (
    (actorRole === "admin" || actorRole === "super_admin") &&
    id !== undefined &&
    id !== null &&
    String(id).trim()
  ) {
    return { role: actorRole, id };
  }

  return null;
};

const requireProductUnitActor = (req, res) => {
  const actor = getProductUnitActor(req);

  if (!actor) {
    res.status(401).json({
      success: false,
      message: "Product unit authentication required.",
      code: "PRODUCT_UNIT_AUTH_REQUIRED",
    });
    return null;
  }

  return actor;
};

const broadcastUnitEvent = (req, event, payload) => {
  const io = req.app?.get("io");
  if (!io || typeof io.to !== "function") return;

  try {
    io.to([
      "role:seller",
      "role:admin",
      "role:super_admin",
      "sellers",
      "admins",
      "super_admins",
    ]).emit(event, payload);
  } catch (error) {
    console.warn(
      `[ProductUnitController] Socket broadcast failed for ${event}:`,
      error?.message || error
    );
  }
};

/* =========================================================
   PLAIN OBJECT CHECK
========================================================= */

const isPlainObject = (value) => {
  if (value === null || typeof value !== "object") return false;
  if (Array.isArray(value)) return false;

  const prototype = Object.getPrototypeOf(value);

  return prototype === Object.prototype || prototype === null;
};

/* =========================================================
   NORMALIZE STRING
========================================================= */

const normalizeString = (value) => {
  if (value === undefined || value === null) return value;
  if (typeof value !== "string") return value;

  return value.trim().replace(/\s+/g, " ");
};

/* =========================================================
   ESCAPE LIKE WILDCARDS (for search safety)
========================================================= */

const escapeLikeWildcards = (value) => {
  if (typeof value !== "string") return value;
  return value.replace(/[%_\\]/g, "\\$&");
};

/* =========================================================
   VALIDATE REQUEST BODY
========================================================= */

const validateRequestBody = (body) => {
  const errors = [];

  if (!isPlainObject(body)) {
    return {
      valid: false,
      errors: [
        {
          field: null,
          rule: "type",
          expected: "object",
          actual: Array.isArray(body) ? "array" : typeof body,
          message: "Request body must be an object.",
          code: "INVALID_REQUEST_BODY",
        },
      ],
    };
  }

  if (Object.keys(body).length === 0) {
    errors.push({
      field: null,
      rule: "required",
      message: "Request body cannot be empty.",
      code: "EMPTY_REQUEST_BODY",
    });

    return { valid: false, errors };
  }

  for (const field of Object.keys(body)) {
    if (PROTECTED_FIELDS.has(field)) {
      errors.push({
        field,
        rule: "protected",
        message: `Field "${field}" is controlled by the server and cannot be supplied.`,
        code: "PROTECTED_FIELD",
      });
      continue;
    }

    if (!ALLOWED_FIELDS.has(field)) {
      errors.push({
        field,
        rule: "unknown",
        message: `Unknown field "${field}". Only name and label are allowed.`,
        code: "UNKNOWN_UNIT_FIELD",
      });
    }
  }

  if (errors.length > 0) return { valid: false, errors };

  return { valid: true, errors: [] };
};

/* =========================================================
   VALIDATE REQUIRED STRING
========================================================= */

const validateRequiredString = (value, field, min, max) => {
  const errors = [];

  if (value === undefined || value === null || value === "") {
    errors.push({
      field,
      rule: "required",
      message: `${field} is required.`,
      code: `${field.toUpperCase().replace(/[^A-Z0-9]/g, "_")}_REQUIRED`,
    });
    return errors;
  }

  if (typeof value !== "string") {
    errors.push({
      field,
      rule: "type",
      expected: "string",
      actual: typeof value,
      message: `${field} must be a string.`,
      code: `${field.toUpperCase().replace(/[^A-Z0-9]/g, "_")}_INVALID_TYPE`,
    });
    return errors;
  }

  const normalized = value.trim();

  if (normalized.length === 0) {
    errors.push({
      field,
      rule: "required",
      message: `${field} cannot be empty.`,
      code: `${field.toUpperCase().replace(/[^A-Z0-9]/g, "_")}_REQUIRED`,
    });
    return errors;
  }

  if (normalized.length < min) {
    errors.push({
      field,
      rule: "minLength",
      min,
      actual: normalized.length,
      message: `${field} must contain at least ${min} character(s).`,
      code: `${field.toUpperCase().replace(/[^A-Z0-9]/g, "_")}_MIN_LENGTH`,
    });
  }

  if (normalized.length > max) {
    errors.push({
      field,
      rule: "maxLength",
      max,
      actual: normalized.length,
      message: `${field} must not exceed ${max} characters.`,
      code: `${field.toUpperCase().replace(/[^A-Z0-9]/g, "_")}_MAX_LENGTH`,
    });
  }

  return errors;
};

/* =========================================================
   VALIDATE OPTIONAL STRING (for label)
========================================================= */

const validateOptionalString = (value, field, min, max) => {
  const errors = [];

  /* Absent / null / empty → valid */
  if (value === undefined || value === null) return errors;

  if (typeof value !== "string") {
    errors.push({
      field,
      rule: "type",
      expected: "string",
      actual: typeof value,
      message: `${field} must be a string.`,
      code: `${field.toUpperCase().replace(/[^A-Z0-9]/g, "_")}_INVALID_TYPE`,
    });
    return errors;
  }

  const normalized = value.trim();

  /* Empty string → valid (treated as null by service) */
  if (normalized.length === 0) return errors;

  if (normalized.length < min) {
    errors.push({
      field,
      rule: "minLength",
      min,
      actual: normalized.length,
      message: `${field} must contain at least ${min} character(s).`,
      code: `${field.toUpperCase().replace(/[^A-Z0-9]/g, "_")}_MIN_LENGTH`,
    });
  }

  if (normalized.length > max) {
    errors.push({
      field,
      rule: "maxLength",
      max,
      actual: normalized.length,
      message: `${field} must not exceed ${max} characters.`,
      code: `${field.toUpperCase().replace(/[^A-Z0-9]/g, "_")}_MAX_LENGTH`,
    });
  }

  return errors;
};

/* =========================================================
   VALIDATE UNIT NAME
========================================================= */

const validateUnitName = (name) => {
  const errors = validateRequiredString(name, "name", NAME_MIN_LENGTH, NAME_MAX_LENGTH);

  /* Only pattern check when it's a valid non-blank string */
  if (typeof name === "string" && name.trim().length > 0) {
    const normalized = name.trim().toUpperCase();

    if (!UNIT_NAME_PATTERN.test(normalized)) {
      errors.push({
        field: "name",
        rule: "pattern",
        expected: "^[A-Z0-9][A-Z0-9 ._/-]*$",
        message:
          "Unit name may contain only letters, numbers, spaces, dot, underscore, slash, and hyphen.",
        code: "UNIT_NAME_INVALID_CHARACTERS",
      });
    }
  }

  return errors;
};

/* =========================================================
   VALIDATE UNIT LABEL (OPTIONAL)
========================================================= */

const validateUnitLabel = (label) =>
  validateOptionalString(label, "label", LABEL_MIN_LENGTH, LABEL_MAX_LENGTH);

/* =========================================================
   NORMALIZE UNIT PAYLOAD
========================================================= */

const normalizeUnitPayload = (body) => {
  const rawName = normalizeString(body.name);
  const rawLabel = normalizeString(body.label);

  return {
    name: typeof rawName === "string" ? rawName.toUpperCase() : rawName,
    label: rawLabel,
  };
};

/* =========================================================
   NORMALIZE CENTRAL VALIDATOR ERRORS
   ---------------------------------------------------------
   Central validator returns errors as an OBJECT
   ({ name: "...", label: "..." }).
   We normalize to an ARRAY for the API response.
========================================================= */

const normalizeValidatorErrors = (errors) => {
  if (!errors) return [];

  if (Array.isArray(errors)) return errors;

  if (typeof errors === "object") {
    return Object.entries(errors).map(([field, message]) => ({
      field,
      rule: "validation",
      message: typeof message === "string" ? message : String(message),
      code: "PRODUCT_UNIT_VALIDATION_ERROR",
    }));
  }

  return [
    {
      field: null,
      rule: "validation",
      message: String(errors),
      code: "PRODUCT_UNIT_VALIDATION_ERROR",
    },
  ];
};

/* =========================================================
   VALIDATE WITH CENTRAL VALIDATOR
========================================================= */

const validateWithCentralValidator = (payload) => {
  const validation = validateUnitPayload(payload);

  if (!validation || validation.valid !== true) {
    return {
      valid: false,
      errors: normalizeValidatorErrors(validation?.errors),
    };
  }

  return { valid: true, errors: [] };
};

/* =========================================================
   COMPLETE UNIT VALIDATION + NORMALIZATION
========================================================= */

const validateAndNormalizeUnit = (body) => {
  /* 1. Body */
  const bodyValidation = validateRequestBody(body);
  if (!bodyValidation.valid) return { valid: false, errors: bodyValidation.errors };

  /* 2. Field-level validation */
  const fieldErrors = [
    ...validateUnitName(body.name),
    ...validateUnitLabel(body.label),
  ];

  if (fieldErrors.length > 0) return { valid: false, errors: fieldErrors };

  /* 3. Normalize */
  const payload = normalizeUnitPayload(body);

  /* 4. Central validator */
  const centralValidation = validateWithCentralValidator({
    name: payload.name,
    label: payload.label,
  });

  if (!centralValidation.valid) {
    return { valid: false, errors: centralValidation.errors };
  }

  return { valid: true, payload, errors: [] };
};

/* =========================================================
   VALIDATE UPDATE PAYLOAD (PATCH)
========================================================= */

const validateAndNormalizeUpdate = (body) => {
  if (!isPlainObject(body)) {
    return {
      valid: false,
      errors: [
        {
          field: null,
          rule: "type",
          message: "Update body must be an object.",
          code: "INVALID_UPDATE_BODY",
        },
      ],
    };
  }

  if (Object.keys(body).length === 0) {
    return {
      valid: false,
      errors: [
        {
          field: null,
          rule: "required",
          message: "Update body cannot be empty.",
          code: "UNIT_UPDATE_BODY_EMPTY",
        },
      ],
    };
  }

  /* Reject forbidden / unknown */
  const fieldErrors = [];

  for (const field of Object.keys(body)) {
    if (PROTECTED_FIELDS.has(field)) {
      fieldErrors.push({
        field,
        rule: "protected",
        message: `Field "${field}" is controlled by the server.`,
        code: "PROTECTED_FIELD",
      });
      continue;
    }
    if (!ALLOWED_FIELDS.has(field)) {
      fieldErrors.push({
        field,
        rule: "unknown",
        message: `Unknown field "${field}".`,
        code: "UNKNOWN_UNIT_FIELD",
      });
    }
  }

  if (fieldErrors.length > 0) return { valid: false, errors: fieldErrors };

  /* Per-field validation */
  if (Object.prototype.hasOwnProperty.call(body, "name")) {
    fieldErrors.push(...validateUnitName(body.name));
  }

  if (Object.prototype.hasOwnProperty.call(body, "label")) {
    fieldErrors.push(...validateOptionalString(body.label, "label", LABEL_MIN_LENGTH, LABEL_MAX_LENGTH));
  }

  if (fieldErrors.length > 0) return { valid: false, errors: fieldErrors };

  /* Normalize + call update validator */
  const normalized = {};

  if (Object.prototype.hasOwnProperty.call(body, "name")) {
    const n = normalizeString(body.name);
    normalized.name = typeof n === "string" ? n.toUpperCase() : n;
  }

  if (Object.prototype.hasOwnProperty.call(body, "label")) {
    normalized.label = normalizeString(body.label);
  }

  const updateValidation = validateUpdateUnitPayload(normalized);

  if (!updateValidation || updateValidation.valid !== true) {
    return {
      valid: false,
      errors: normalizeValidatorErrors(updateValidation?.errors),
    };
  }

  return { valid: true, payload: updateValidation.normalized, errors: [] };
};

/* =========================================================
   VALIDATE SEARCH
========================================================= */

const validateSearch = (value) => {
  if (value === undefined || value === null || value === "") {
    return { valid: true, value: "" };
  }

  if (typeof value !== "string") {
    return {
      valid: false,
      errors: [
        {
          field: "search",
          rule: "type",
          expected: "string",
          actual: typeof value,
          message: "Search must be a string.",
          code: "INVALID_UNIT_SEARCH_TYPE",
        },
      ],
    };
  }

  const search = value.trim();

  if (search.length > SEARCH_MAX_LENGTH) {
    return {
      valid: false,
      errors: [
        {
          field: "search",
          rule: "maxLength",
          max: SEARCH_MAX_LENGTH,
          actual: search.length,
          message: `Search must not exceed ${SEARCH_MAX_LENGTH} characters.`,
          code: "UNIT_SEARCH_TOO_LONG",
        },
      ],
    };
  }

  return { valid: true, value: search };
};

/* =========================================================
   HANDLE SEQUELIZE / APPLICATION ERRORS
========================================================= */

const handleError = (res, error, fallbackCode = "PRODUCT_UNIT_ERROR") => {
  if (!IS_PRODUCTION) {
    console.error("[PRODUCT UNIT ERROR]", {
      name: error?.name,
      code: error?.code,
      message: error?.message,
      statusCode: error?.statusCode,
    });
  }

  if (error?.name === "SequelizeValidationError") {
    return res.status(422).json({
      success: false,
      message: "Product unit validation failed.",
      code: "PRODUCT_UNIT_VALIDATION_ERROR",
      errors: Array.isArray(error.errors)
        ? error.errors.map((item) => ({
            field: item.path,
            message: item.message,
            value: item.value,
          }))
        : [],
    });
  }

  if (error?.name === "SequelizeUniqueConstraintError") {
    return res.status(409).json({
      success: false,
      message: "This product unit already exists.",
      code: "PRODUCT_UNIT_DUPLICATE",
      errors: Array.isArray(error.errors)
        ? error.errors.map((item) => ({
            field: item.path,
            message: item.message,
          }))
        : [],
    });
  }

  if (error?.name === "SequelizeDatabaseError") {
    return res.status(500).json({
      success: false,
      message: "A database error occurred while processing the product unit.",
      code: "PRODUCT_UNIT_DATABASE_ERROR",
    });
  }

  if (error?.name === "SequelizeForeignKeyConstraintError") {
    return res.status(409).json({
      success: false,
      message: "Invalid seller information.",
      code: "PRODUCT_UNIT_FOREIGN_KEY_ERROR",
    });
  }

  const status =
    Number.isInteger(error?.statusCode) && error.statusCode >= 400 && error.statusCode <= 599
      ? error.statusCode
      : Number.isInteger(error?.status) && error.status >= 400 && error.status <= 599
      ? error.status
      : 500;

  const safeMessage =
    status >= 500
      ? "Failed to process product unit."
      : error?.message || "Failed to process product unit.";

  return res.status(status).json({
    success: false,
    message: safeMessage,
    code: error?.code || fallbackCode,
    ...(error?.details ? { details: error.details } : {}),
  });
};

/* =========================================================
   GET UNITS
   ---------------------------------------------------------
   GET /api/seller/product-units
   Optional: ?search=...
========================================================= */

exports.getUnits = async (req, res) => {
  try {
    const actor = requireProductUnitActor(req, res);
    if (!actor) return;

    /* Validate search */
    const searchValidation = validateSearch(req.query?.search);
    if (!searchValidation.valid) {
      return res.status(422).json({
        success: false,
        message: "Unit search validation failed.",
        code: "PRODUCT_UNIT_SEARCH_VALIDATION_ERROR",
        errors: searchValidation.errors,
      });
    }

    const rawSearch = searchValidation.value;

    /* -----------------------------------------------------
       Fetch units
       -----------------------------------------------------
       Service may not support `search` natively. We fetch
       and filter in-memory for safety. For large datasets,
       add native search to the service.
    ----------------------------------------------------- */

    const serviceOptions = {
      actor,
      includeDefaults: true,
      includeOwn: true,
      includeOtherSellers: true,
      includeInactive: false,
    };

    let units;
    try {
      units = await listProductUnits(serviceOptions);
    } catch (error) {
      /* Fallback if service signature mismatch */
      units = await listProductUnits();
    }

    const safeUnits = Array.isArray(units) ? units : [];

    /* -----------------------------------------------------
       In-memory search filter (case-insensitive)
    ----------------------------------------------------- */

    const filtered =
      rawSearch === ""
        ? safeUnits
        : safeUnits.filter((unit) => {
            const name = String(unit?.name ?? "").toLowerCase();
            const label = String(unit?.label ?? "").toLowerCase();
            const q = rawSearch.toLowerCase();
            return name.includes(q) || label.includes(q);
          });

    return res.status(200).json({
      success: true,
      message: "Product units fetched successfully.",
      code: "PRODUCT_UNITS_FETCHED",
      data: {
        units: filtered,
        count: filtered.length,
        defaults: filtered.filter((u) => u?.isDefault === true).length,
        custom: filtered.filter((u) => u?.isDefault !== true).length,
        search: rawSearch,
      },
    });
  } catch (error) {
    return handleError(res, error, "PRODUCT_UNITS_FETCH_ERROR");
  }
};

/* =========================================================
   GET UNIT BY ID
   ---------------------------------------------------------
   GET /api/seller/product-units/:unitId
========================================================= */

exports.getUnitById = async (req, res) => {
  try {
    const actor = requireProductUnitActor(req, res);
    if (!actor) return;

    const { unitId } = req.params;

    const unit = await getProductUnitById(unitId);

    if (!unit) {
      return res.status(404).json({
        success: false,
        message: "Product unit not found.",
        code: "UNIT_NOT_FOUND",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Product unit fetched successfully.",
      code: "PRODUCT_UNIT_FETCHED",
      data: { unit },
    });
  } catch (error) {
    return handleError(res, error, "PRODUCT_UNIT_FETCH_ERROR");
  }
};

/* =========================================================
   CREATE UNIT
   ---------------------------------------------------------
   POST /api/seller/product-units

   Body: { "name": "TRAY", "label": "Tray (Pack of 6)" }
   Required: name*
   Optional: label
========================================================= */

exports.createUnit = async (req, res) => {
  try {
    /* -----------------------------------------------------
       1. Auth
    ----------------------------------------------------- */

    const actor = requireProductUnitActor(req, res);
    if (!actor) return;

    /* -----------------------------------------------------
       2. Prefer route-validated payload if present
    ----------------------------------------------------- */

    let payload;

    if (req.validatedUnit && typeof req.validatedUnit === "object") {
      payload = req.validatedUnit;
    } else {
      const validation = validateAndNormalizeUnit(req.body);

      if (!validation.valid) {
        return res.status(422).json({
          success: false,
          message: "Unit validation failed.",
          code: "PRODUCT_UNIT_VALIDATION_ERROR",
          errors: validation.errors,
        });
      }

      payload = validation.payload;
    }

    const { name, label } = payload;

    /* -----------------------------------------------------
       3. Create via service
    ----------------------------------------------------- */

    const result = await createProductUnit({ name, label, actor });

    if (!result || !result.unit) {
      const error = new Error("Product unit could not be created.");
      error.statusCode = 500;
      error.code = "PRODUCT_UNIT_CREATE_FAILED";
      throw error;
    }

    /* -----------------------------------------------------
       4. Duplicate / reactivated handling
    ----------------------------------------------------- */

    if (result.created !== true) {
      const reactivated = Boolean(result.reactivated);

      return res.status(200).json({
        success: true,
        message: reactivated
          ? "Unit was reactivated and can be used."
          : "Unit already exists and can be used.",
        code: reactivated ? "PRODUCT_UNIT_REACTIVATED" : "PRODUCT_UNIT_EXISTS",
        data: { unit: result.unit },
      });
    }

    /* -----------------------------------------------------
       5. Socket broadcast
    ----------------------------------------------------- */

    broadcastUnitEvent(req, "unit:created", {
      success: true,
      code: "PRODUCT_UNIT_CREATED",
      unit: result.unit,
    });

    if (!IS_PRODUCTION) {
      console.log("[SJR CROWNIA SOCKET] UNIT CREATED EVENT:", {
        unitId: result.unit?.id ?? null,
        name: result.unit?.name ?? name,
        role: actor.role,
      });
    }

    /* -----------------------------------------------------
       6. Response
    ----------------------------------------------------- */

    return res.status(201).json({
      success: true,
      message: "Product unit created successfully.",
      code: "PRODUCT_UNIT_CREATED",
      data: { unit: result.unit },
    });
  } catch (error) {
    return handleError(res, error, "PRODUCT_UNIT_CREATE_ERROR");
  }
};

/* =========================================================
   UPDATE UNIT (PUT / PATCH)
   ---------------------------------------------------------
   PUT   /api/seller/product-units/:unitId   (name*)
   PATCH /api/seller/product-units/:unitId   (name|label optional)
========================================================= */

exports.updateUnit = async (req, res) => {
  try {
    const actor = requireProductUnitActor(req, res);
    if (!actor) return;

    const { unitId } = req.params;

    /* -----------------------------------------------------
       Prefer route-validated payload
    ----------------------------------------------------- */

    let payload;

    if (req.validatedUnitUpdate && typeof req.validatedUnitUpdate === "object") {
      payload = req.validatedUnitUpdate;
    } else if (req.validatedUnit && typeof req.validatedUnit === "object") {
      payload = req.validatedUnit;
    } else {
      const validation = validateAndNormalizeUpdate(req.body);

      if (!validation.valid) {
        return res.status(422).json({
          success: false,
          message: "Unit update validation failed.",
          code: "PRODUCT_UNIT_UPDATE_VALIDATION_ERROR",
          errors: validation.errors,
        });
      }

      payload = validation.payload;
    }

    const result = await updateProductUnit({
      unitId,
      actor,
      name: payload.name,
      label: payload.label,
    });

    if (!result || !result.unit) {
      const error = new Error("Product unit could not be updated.");
      error.statusCode = 500;
      error.code = "PRODUCT_UNIT_UPDATE_FAILED";
      throw error;
    }

    /* Socket broadcast */
    broadcastUnitEvent(req, "unit:updated", {
      success: true,
      code: "PRODUCT_UNIT_UPDATED",
      unit: result.unit,
    });

    return res.status(200).json({
      success: true,
      message: "Product unit updated successfully.",
      code: "PRODUCT_UNIT_UPDATED",
      data: { unit: result.unit },
    });
  } catch (error) {
    return handleError(res, error, "PRODUCT_UNIT_UPDATE_ERROR");
  }
};

/* =========================================================
   DELETE UNIT
   ---------------------------------------------------------
   DELETE /api/seller/product-units/:unitId
========================================================= */

exports.deleteUnit = async (req, res) => {
  try {
    const actor = requireProductUnitActor(req, res);
    if (!actor) return;

    const { unitId } = req.params;

    const result = await deleteProductUnit({ unitId, actor });

    broadcastUnitEvent(req, "unit:deleted", {
      success: true,
      code: "PRODUCT_UNIT_DELETED",
      unitId: result?.unitId || unitId,
    });

    return res.status(200).json({
      success: true,
      message: "Product unit deleted successfully.",
      code: "PRODUCT_UNIT_DELETED",
      data: result,
    });
  } catch (error) {
    return handleError(res, error, "PRODUCT_UNIT_DELETE_ERROR");
  }
};

/* =========================================================
   REACTIVATE UNIT
   ---------------------------------------------------------
   POST /api/seller/product-units/:unitId/reactivate
========================================================= */

exports.reactivateUnit = async (req, res) => {
  try {
    const actor = requireProductUnitActor(req, res);
    if (!actor) return;

    const { unitId } = req.params;

    const result = await restoreProductUnit({ unitId, actor });

    if (result?.restored === true) {
      broadcastUnitEvent(req, "unit:reactivated", {
        success: true,
        code: "PRODUCT_UNIT_REACTIVATED",
        unit: result.unit,
      });
    }

    return res.status(200).json({
      success: true,
      message: result?.restored
        ? "Product unit reactivated successfully."
        : "Product unit is already active.",
      code: result?.restored
        ? "PRODUCT_UNIT_REACTIVATED"
        : "PRODUCT_UNIT_ALREADY_ACTIVE",
      data: { unit: result?.unit ?? null },
    });
  } catch (error) {
    return handleError(res, error, "PRODUCT_UNIT_REACTIVATE_ERROR");
  }
};

/* =========================================================
   EXPORT HELPERS
========================================================= */

exports.isPlainObject = isPlainObject;
exports.normalizeString = normalizeString;
exports.escapeLikeWildcards = escapeLikeWildcards;
exports.validateRequestBody = validateRequestBody;
exports.validateRequiredString = validateRequiredString;
exports.validateOptionalString = validateOptionalString;
exports.validateUnitName = validateUnitName;
exports.validateUnitLabel = validateUnitLabel;
exports.normalizeUnitPayload = normalizeUnitPayload;
exports.normalizeValidatorErrors = normalizeValidatorErrors;
exports.validateWithCentralValidator = validateWithCentralValidator;
exports.validateAndNormalizeUnit = validateAndNormalizeUnit;
exports.validateAndNormalizeUpdate = validateAndNormalizeUpdate;
exports.validateSearch = validateSearch;
exports.handleError = handleError;

/* Constants for tests */
exports.NAME_MIN_LENGTH = NAME_MIN_LENGTH;
exports.NAME_MAX_LENGTH = NAME_MAX_LENGTH;
exports.LABEL_MIN_LENGTH = LABEL_MIN_LENGTH;
exports.LABEL_MAX_LENGTH = LABEL_MAX_LENGTH;
exports.SEARCH_MAX_LENGTH = SEARCH_MAX_LENGTH;
exports.UNIT_NAME_PATTERN = UNIT_NAME_PATTERN;
exports.ALLOWED_FIELDS = ALLOWED_FIELDS;
exports.PROTECTED_FIELDS = PROTECTED_FIELDS;