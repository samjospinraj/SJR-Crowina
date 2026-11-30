"use strict";

/* =========================================================
   SJR CROWNIA
   PRODUCT USAGE STEP CONTROLLER

   FILE:
   src/controllers/seller/product/productUsageStepController.js

   RESPONSIBILITY
   ---------------------------------------------------------
   • Create / replace product usage steps
   • List product usage steps
   • Delete individual usage step
   • Validate authenticated seller
   • Validate product UUID
   • Validate usage-step UUID
   • Required (*) validation
   • Automatic stepNumber generation
   • Strict type validation
   • Min / max validation
   • Duplicate stepNumber validation
   • Reject protected fields
   • Reject unknown fields
   • Normalize strings
   • Central validator integration
   • Product ownership verification
   • Delegate write/delete to productChildService
   • Handle Sequelize / service errors safely

   ENDPOINTS
   ---------------------------------------------------------
   POST
   /api/seller/products/:productId/usage-steps

   GET
   /api/seller/products/:productId/usage-steps

   DELETE
   /api/seller/products/:productId/usage-steps/:stepId
   ========================================================= */

const { isUUID } = require("validator");

/* =========================================================
   MODELS
   ========================================================= */

const Product = require(
  "../../../models/seller/product/Product"
);

const ProductUsageStep = require(
  "../../../models/seller/product/ProductUsageStep"
);

/* =========================================================
   PRODUCT CHILD SERVICE
   ========================================================= */

const {
  replaceMany,
  deleteChildById,   // ✅ FIX: use positional wrapper
} = require(
  "../../../services/seller/product/productChildService"
);

/* =========================================================
   CENTRAL VALIDATOR
   ========================================================= */

const usageStepValidatorModule = require(
  "../../../validators/seller/product/productUsageStepValidator"
);

const validateUsageStepPayload =
  typeof usageStepValidatorModule === "function"
    ? usageStepValidatorModule
    : usageStepValidatorModule?.validateUsageStepPayload;

/* =========================================================
   CONSTANTS
   ---------------------------------------------------------
   ✅ Aligned with route + central validator.
========================================================= */

const MAX_USAGE_STEPS = 100;

const MIN_STEP_NUMBER = 1;
const MAX_STEP_NUMBER = MAX_USAGE_STEPS;

const MIN_STEP_TITLE_LENGTH = 2;
const MAX_STEP_TITLE_LENGTH = 150;   // ✅ aligned with validator

const MIN_STEP_DESCRIPTION_LENGTH = 5;   // ✅ aligned with validator
const MAX_STEP_DESCRIPTION_LENGTH = 5000;

const MIN_STEP_INSTRUCTION_LENGTH = 2;
const MAX_STEP_INSTRUCTION_LENGTH = 5000;

const MIN_STEP_IMAGE_LENGTH = 1;
const MAX_STEP_IMAGE_LENGTH = 1000;

const MIN_STEP_ICON_LENGTH = 1;
const MAX_STEP_ICON_LENGTH = 180;

/* =========================================================
   ALLOWED FIELDS
========================================================= */

const ALLOWED_FIELDS = new Set([
  "stepNumber",
  "title",
  "description",
  "instruction",
  "image",
  "icon",
]);

/* =========================================================
   PROTECTED FIELDS
========================================================= */

const PROTECTED_FIELDS = new Set([
  "id",
  "usageStepId",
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

const getSellerId = (req) =>
  req.seller?.id ??
  req.seller?.sellerId ??
  req.user?.id ??
  req.user?.sellerId ??
  req.auth?.id ??
  req.auth?.sellerId ??
  null;

/* =========================================================
   PLAIN OBJECT CHECK
========================================================= */

const isPlainObject = (value) =>
  value !== null &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  (
    Object.getPrototypeOf(value) === Object.prototype ||
    Object.getPrototypeOf(value) === null
  );

/* =========================================================
   CREATE VALIDATION ERROR
========================================================= */

const validationError = (
  message,
  code = "INVALID_USAGE_STEP",
  fields
) =>
  Object.assign(
    new Error(message),
    {
      statusCode: 422,
      code,
      ...(fields ? { fields } : {}),
    }
  );

/* =========================================================
   ✅ NORMALIZERS
   ---------------------------------------------------------
   Separate normalizers for title vs description.

   Title      → collapse internal whitespace
   Description → preserve newlines (only outer trim)
========================================================= */

const normalizeTitle = (value) =>
  value.trim().replace(/\s+/g, " ");

const normalizeDescription = (value) =>
  value.trim();

/* =========================================================
   ✅ VALIDATE REQUIRED STRING
   ---------------------------------------------------------
   Accepts an optional `normalizer` so descriptions keep
   their newlines while titles are collapsed.
========================================================= */

const validateRequiredString = (
  value,
  fieldName,
  { min, max, normalizer = normalizeTitle }
) => {
  if (value === undefined || value === null) {
    throw validationError(
      `${fieldName} is required.`,
      "USAGE_STEP_FIELD_REQUIRED",
      { [fieldName]: `${fieldName} is required.` }
    );
  }

  if (typeof value !== "string") {
    throw validationError(
      `${fieldName} must be a string.`,
      "INVALID_USAGE_STEP_FIELD",
      { [fieldName]: `${fieldName} must be a string.` }
    );
  }

  const normalized = normalizer(value);

  if (normalized.length === 0) {
    throw validationError(
      `${fieldName} is required.`,
      "USAGE_STEP_FIELD_REQUIRED",
      { [fieldName]: `${fieldName} is required.` }
    );
  }

  if (normalized.length < min) {
    throw validationError(
      `${fieldName} must contain at least ${min} characters.`,
      "USAGE_STEP_FIELD_TOO_SHORT",
      { [fieldName]: `${fieldName} must contain at least ${min} characters.` }
    );
  }

  if (normalized.length > max) {
    throw validationError(
      `${fieldName} must not exceed ${max} characters.`,
      "USAGE_STEP_FIELD_TOO_LONG",
      { [fieldName]: `${fieldName} must not exceed ${max} characters.` }
    );
  }

  return normalized;
};

/* =========================================================
   VALIDATE OPTIONAL STRING
========================================================= */

const validateOptionalString = (
  value,
  fieldName,
  { min, max, normalizer = normalizeTitle }
) => {
  if (value === undefined) return undefined;

  if (value === null || typeof value !== "string") {
    throw validationError(
      `${fieldName} must be a string.`,
      "INVALID_USAGE_STEP_FIELD",
      { [fieldName]: `${fieldName} must be a string.` }
    );
  }

  const normalized = normalizer(value);

  if (normalized.length === 0) {
    throw validationError(
      `${fieldName} cannot be empty.`,
      "USAGE_STEP_FIELD_EMPTY",
      { [fieldName]: `${fieldName} cannot be empty.` }
    );
  }

  if (normalized.length < min) {
    throw validationError(
      `${fieldName} must contain at least ${min} characters.`,
      "USAGE_STEP_FIELD_TOO_SHORT",
      { [fieldName]: `${fieldName} must contain at least ${min} characters.` }
    );
  }

  if (normalized.length > max) {
    throw validationError(
      `${fieldName} must not exceed ${max} characters.`,
      "USAGE_STEP_FIELD_TOO_LONG",
      { [fieldName]: `${fieldName} must not exceed ${max} characters.` }
    );
  }

  return normalized;
};

/* =========================================================
   VALIDATE INTEGER
========================================================= */

const validateInteger = (
  value,
  fieldName,
  { min, max, required = false }
) => {
  if (value === undefined) {
    if (required) {
      throw validationError(
        `${fieldName} is required.`,
        "USAGE_STEP_FIELD_REQUIRED",
        { [fieldName]: `${fieldName} is required.` }
      );
    }
    return undefined;
  }

  if (
    value === null ||
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    !Number.isInteger(value)
  ) {
    throw validationError(
      `${fieldName} must be an integer.`,
      "INVALID_USAGE_STEP_NUMBER",
      { [fieldName]: `${fieldName} must be an integer.` }
    );
  }

  if (value < min || value > max) {
    throw validationError(
      `${fieldName} must be between ${min} and ${max}.`,
      "USAGE_STEP_NUMBER_OUT_OF_RANGE",
      { [fieldName]: `${fieldName} must be between ${min} and ${max}.` }
    );
  }

  return value;
};

/* =========================================================
   CHECK UNKNOWN / PROTECTED FIELDS
========================================================= */

const validateFields = (input, index) => {
  const fields = Object.keys(input);

  const protectedFields = fields.filter((field) =>
    PROTECTED_FIELDS.has(field)
  );

  if (protectedFields.length > 0) {
    throw validationError(
      `Protected field(s) are not allowed in usage step ${index + 1}: ${protectedFields.join(", ")}.`,
      "USAGE_STEP_PROTECTED_FIELDS",
      {
        usageStep: `Protected field(s) are not allowed: ${protectedFields.join(", ")}.`,
      }
    );
  }

  const unknownFields = fields.filter(
    (field) => !ALLOWED_FIELDS.has(field)
  );

  if (unknownFields.length > 0) {
    throw validationError(
      `Unsupported field(s) in usage step ${index + 1}: ${unknownFields.join(", ")}.`,
      "INVALID_USAGE_STEP_FIELDS",
      {
        usageStep: `Unsupported field(s): ${unknownFields.join(", ")}.`,
      }
    );
  }
};

/* =========================================================
   NORMALIZE ONE USAGE STEP
========================================================= */

const normalizeUsageStep = (input, index) => {
  if (!isPlainObject(input)) {
    throw validationError(
      `Usage step at index ${index} must be a valid object.`,
      "INVALID_USAGE_STEP"
    );
  }

  const raw = { ...input };

  validateFields(raw, index);

  /* stepNumber — auto-assign when absent */
  const stepNumber =
    raw.stepNumber === undefined
      ? index + 1
      : validateInteger(raw.stepNumber, "stepNumber", {
          min: MIN_STEP_NUMBER,
          max: MAX_STEP_NUMBER,
          required: true,
        });

  /* title */
  const title = validateRequiredString(raw.title, "title", {
    min: MIN_STEP_TITLE_LENGTH,
    max: MAX_STEP_TITLE_LENGTH,
    normalizer: normalizeTitle,
  });

  /* description — ✅ preserves newlines */
  const description = validateRequiredString(raw.description, "description", {
    min: MIN_STEP_DESCRIPTION_LENGTH,
    max: MAX_STEP_DESCRIPTION_LENGTH,
    normalizer: normalizeDescription,
  });

  /* instruction */
  const instruction = validateOptionalString(raw.instruction, "instruction", {
    min: MIN_STEP_INSTRUCTION_LENGTH,
    max: MAX_STEP_INSTRUCTION_LENGTH,
    normalizer: normalizeTitle,
  });

  /* image */
  const image = validateOptionalString(raw.image, "image", {
    min: MIN_STEP_IMAGE_LENGTH,
    max: MAX_STEP_IMAGE_LENGTH,
    normalizer: normalizeTitle,
  });

  /* icon */
  const icon = validateOptionalString(raw.icon, "icon", {
    min: MIN_STEP_ICON_LENGTH,
    max: MAX_STEP_ICON_LENGTH,
    normalizer: normalizeTitle,
  });

  const normalized = { stepNumber, title, description };

  if (instruction !== undefined) normalized.instruction = instruction;
  if (image !== undefined) normalized.image = image;
  if (icon !== undefined) normalized.icon = icon;

  return normalized;
};

/* =========================================================
   ✅ RUN CENTRAL VALIDATOR
   ---------------------------------------------------------
   FIXES:
   - Handles result.errors (object) AND result.fields
   - Returns result.normalized when present
========================================================= */

const runCentralValidator = async (payload, index) => {
  if (typeof validateUsageStepPayload !== "function") {
    throw Object.assign(
      new Error("Product usage step central validator is not configured."),
      {
        statusCode: 500,
        code: "USAGE_STEP_VALIDATOR_NOT_CONFIGURED",
      }
    );
  }

  let result;

  try {
    result = await validateUsageStepPayload(payload, {
      index,
      required: true,
      allowEmpty: false,
    });
  } catch (error) {
    if (error?.statusCode) throw error;
    throw validationError(
      error?.message || `Usage step ${index + 1} failed central validation.`,
      error?.code || "USAGE_STEP_VALIDATION_FAILED"
    );
  }

  if (result === false) {
    throw validationError(
      `Usage step ${index + 1} failed central validation.`,
      "USAGE_STEP_VALIDATION_FAILED"
    );
  }

  if (result && typeof result === "object" && result.valid === false) {
    /* ✅ Handle both `errors` (object) and `fields` */
    const details =
      (result.errors && typeof result.errors === "object" && result.errors) ||
      (result.fields && typeof result.fields === "object" && result.fields) ||
      {};

    const firstField = Object.keys(details)[0];

    throw validationError(
      firstField
        ? details[firstField]
        : `Usage step ${index + 1} failed central validation.`,
      result.code || "USAGE_STEP_VALIDATION_FAILED",
      details
    );
  }

  /* ✅ Prefer validator's normalized output */
  if (result && typeof result === "object" && result.normalized) {
    return result.normalized;
  }

  return payload;
};

/* =========================================================
   NORMALIZE + CENTRAL VALIDATE ALL STEPS
========================================================= */

const normalizeUsageSteps = async (input) => {
  if (!Array.isArray(input)) {
    throw validationError(
      "Usage steps must be an array.",
      "INVALID_USAGE_STEPS"
    );
  }

  if (input.length > MAX_USAGE_STEPS) {
    throw validationError(
      `A maximum of ${MAX_USAGE_STEPS} usage steps is allowed.`,
      "TOO_MANY_USAGE_STEPS"
    );
  }

  if (input.length === 0) return [];

  const steps = [];

  for (let index = 0; index < input.length; index += 1) {
    const normalized = normalizeUsageStep(input[index], index);
    const validated = await runCentralValidator(normalized, index);
    steps.push(validated);
  }

  /* Duplicate step number check */
  const stepNumbers = new Set();

  for (let index = 0; index < steps.length; index += 1) {
    const step = steps[index];

    if (stepNumbers.has(step.stepNumber)) {
      throw validationError(
        `Duplicate step number ${step.stepNumber} is not allowed.`,
        "DUPLICATE_USAGE_STEP_NUMBER",
        { stepNumber: `Duplicate step number ${step.stepNumber}.` }
      );
    }

    stepNumbers.add(step.stepNumber);
  }

  /* Sort by step number */
  steps.sort((a, b) => a.stepNumber - b.stepNumber);

  return steps;
};

/* =========================================================
   GET USAGE STEPS PAYLOAD
========================================================= */

const getUsageStepsPayload = (req) => {
  if (Array.isArray(req.body)) {
    return req.body;
  }

  if (!isPlainObject(req.body)) {
    throw validationError(
      "Request body must be a valid object or array.",
      "INVALID_REQUEST_BODY"
    );
  }

  const bodyKeys = Object.keys(req.body);

  if (req.body.usageSteps !== undefined) {
    const unsupported = bodyKeys.filter((key) => key !== "usageSteps");

    if (unsupported.length > 0) {
      throw validationError(
        `Unsupported request field(s): ${unsupported.join(", ")}.`,
        "INVALID_USAGE_STEPS_REQUEST_FIELDS"
      );
    }

    return req.body.usageSteps;
  }

  if (req.body.steps !== undefined) {
    const unsupported = bodyKeys.filter((key) => key !== "steps");

    if (unsupported.length > 0) {
      throw validationError(
        `Unsupported request field(s): ${unsupported.join(", ")}.`,
        "INVALID_USAGE_STEPS_REQUEST_FIELDS"
      );
    }

    return req.body.steps;
  }

  throw validationError(
    "Usage steps are required.",
    "USAGE_STEPS_REQUIRED"
  );
};

/* =========================================================
   VALIDATE SELLER
========================================================= */

const requireSeller = (req, res) => {
  const sellerId = getSellerId(req);

  if (sellerId === null || sellerId === undefined || sellerId === "") {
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
   VALIDATE PRODUCT UUID
========================================================= */

const validateProductId = (req, res) => {
  const { productId } = req.params;

  if (productId === undefined || productId === null || productId === "") {
    res.status(400).json({
      success: false,
      message: "Product ID is required.",
      code: "PRODUCT_ID_REQUIRED",
    });
    return null;
  }

  if (typeof productId !== "string" || !isUUID(productId, 4)) {
    res.status(400).json({
      success: false,
      message: "Invalid product ID.",
      code: "INVALID_PRODUCT_ID",
    });
    return null;
  }

  return productId;
};

/* =========================================================
   VALIDATE USAGE STEP UUID
========================================================= */

const validateStepId = (req, res) => {
  const { stepId } = req.params;

  if (stepId === undefined || stepId === null || stepId === "") {
    res.status(400).json({
      success: false,
      message: "Usage step ID is required.",
      code: "USAGE_STEP_ID_REQUIRED",
    });
    return null;
  }

  if (typeof stepId !== "string" || !isUUID(stepId, 4)) {
    res.status(400).json({
      success: false,
      message: "Invalid usage step ID.",
      code: "INVALID_USAGE_STEP_ID",
    });
    return null;
  }

  return stepId;
};

/* =========================================================
   VERIFY PRODUCT OWNERSHIP
========================================================= */

const verifyProductOwnership = async (productId, sellerId) => {
  const product = await Product.findOne({
    where: { id: productId, sellerId },
    attributes: ["id"],
  });

  if (!product) {
    throw Object.assign(
      new Error(
        "Product not found or does not belong to the authenticated seller."
      ),
      { statusCode: 404, code: "PRODUCT_NOT_FOUND" }
    );
  }

  return product;
};

/* =========================================================
   ✅ ERROR HANDLER
   ---------------------------------------------------------
   Added SequelizeBulkRecordError for bulkCreate failures.
========================================================= */

const handleError = (res, error) => {
  console.error(
    "[SJR CROWNIA] Product Usage Step Controller Error:",
    error
  );

  /* Custom / service error */
  if (error?.statusCode) {
    return res.status(error.statusCode).json({
      success: false,
      message: error.message || "Unable to process product usage steps.",
      code: error.code || "PRODUCT_USAGE_STEP_ERROR",
      ...(error.fields ? { fields: error.fields } : {}),
      ...(error.details ? { details: error.details } : {}),
    });
  }

  /* ✅ Sequelize bulk record error */
  if (error?.name === "SequelizeBulkRecordError") {
    return res.status(422).json({
      success: false,
      message: "Some usage steps failed validation.",
      code: "PRODUCT_USAGE_STEP_BULK_VALIDATION_ERROR",
      errors:
        error.errors?.map((e) => ({
          field: e.path || e.record?.id,
          message: e.message,
        })) || [],
    });
  }

  /* Sequelize validation */
  if (error?.name === "SequelizeValidationError") {
    return res.status(422).json({
      success: false,
      message: "Product usage step validation failed.",
      code: "PRODUCT_USAGE_STEP_VALIDATION_ERROR",
      errors:
        error.errors?.map((item) => ({
          field: item.path,
          message: item.message,
          value: item.value,
        })) || [],
    });
  }

  /* Unique constraint */
  if (error?.name === "SequelizeUniqueConstraintError") {
    return res.status(409).json({
      success: false,
      message: "Duplicate product usage step.",
      code: "PRODUCT_USAGE_STEP_ALREADY_EXISTS",
      errors:
        error.errors?.map((item) => ({
          field: item.path,
          message: item.message,
        })) || [],
    });
  }

  /* Foreign key */
  if (error?.name === "SequelizeForeignKeyConstraintError") {
    return res.status(409).json({
      success: false,
      message: "The referenced product or seller does not exist.",
      code: "PRODUCT_USAGE_STEP_FOREIGN_KEY_ERROR",
    });
  }

  /* Database error */
  if (error?.name === "SequelizeDatabaseError") {
    return res.status(500).json({
      success: false,
      message: "Database error while processing product usage steps.",
      code: "PRODUCT_USAGE_STEP_DATABASE_ERROR",
    });
  }

  /* Default */
  return res.status(500).json({
    success: false,
    message: error?.message || "Unable to process product usage steps.",
    code: error?.code || "PRODUCT_USAGE_STEP_ERROR",
  });
};

/* =========================================================
   REPLACE PRODUCT USAGE STEPS
========================================================= */

const replaceUsageSteps = async (req, res) => {
  try {
    const sellerId = requireSeller(req, res);
    if (sellerId === null) return;

    const productId = validateProductId(req, res);
    if (productId === null) return;

    const payload = getUsageStepsPayload(req);
    const usageSteps = await normalizeUsageSteps(payload);

    const savedSteps = await replaceMany(
      ProductUsageStep,
      productId,
      sellerId,
      usageSteps
    );

    return res.status(200).json({
      success: true,
      message: "Product usage steps saved successfully.",
      code: "PRODUCT_USAGE_STEPS_SAVED",
      data: {
        usageSteps: savedSteps || [],
        count: Array.isArray(savedSteps) ? savedSteps.length : 0,
      },
    });
  } catch (error) {
    return handleError(res, error);
  }
};

/* =========================================================
   LIST PRODUCT USAGE STEPS
========================================================= */

const listUsageSteps = async (req, res) => {
  try {
    const sellerId = requireSeller(req, res);
    if (sellerId === null) return;

    const productId = validateProductId(req, res);
    if (productId === null) return;

    await verifyProductOwnership(productId, sellerId);

    const usageSteps = await ProductUsageStep.findAll({
      where: { productId },
      order: [
        ["stepNumber", "ASC"],
        ["createdAt", "ASC"],
      ],
    });

    return res.status(200).json({
      success: true,
      message: "Product usage steps fetched successfully.",
      code: "PRODUCT_USAGE_STEPS_FETCHED",
      data: {
        usageSteps,
        count: usageSteps.length,
      },
    });
  } catch (error) {
    return handleError(res, error);
  }
};

/* =========================================================
   ✅ DELETE ONE USAGE STEP
   ---------------------------------------------------------
   FIXED: uses `deleteChildById` positional wrapper that
   matches the service's canonical signature.
========================================================= */

const deleteUsageStep = async (req, res) => {
  try {
    const sellerId = requireSeller(req, res);
    if (sellerId === null) return;

    const productId = validateProductId(req, res);
    if (productId === null) return;

    const stepId = validateStepId(req, res);
    if (stepId === null) return;

    /* ✅ deleteChildById(Model, childId, productId, sellerId) */
    const deleted = await deleteChildById(
      ProductUsageStep,
      stepId,
      productId,
      sellerId
    );

    return res.status(200).json({
      success: true,
      message: "Product usage step deleted successfully.",
      code: "PRODUCT_USAGE_STEP_DELETED",
      data: {
        deleted: deleted ?? true,
      },
    });
  } catch (error) {
    return handleError(res, error);
  }
};

/* =========================================================
   EXPORTS
========================================================= */

exports.replaceUsageSteps = replaceUsageSteps;
exports.saveUsageSteps = replaceUsageSteps;
exports.listUsageSteps = listUsageSteps;
exports.deleteUsageStep = deleteUsageStep;

exports.getSellerId = getSellerId;
exports.normalizeUsageStep = normalizeUsageStep;
exports.normalizeUsageSteps = normalizeUsageSteps;