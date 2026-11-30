"use strict";

/**
 * =========================================================
 * SJR CROWNIA
 * PRODUCT CHILD SERVICE
 *
 * FILE:
 * src/services/product/productChildService.js
 *
 * FIXES (cumulative)
 * ---------------------------------------------------------
 * • prepareCreateData / prepareUpdateData strip fields that
 *   no longer exist on the target Sequelize model.
 *
 * • Range error codes from `normalizeInteger` are derived
 *   from `errorPrefix`.
 *
 * • upsertOne skips `requiredFields` on the UPDATE path.
 *
 * • validateChildServiceOptions returns normalized options.
 *
 * • validateWhere recursively rejects Sequelize Op symbols.
 *
 * • validateInclude recursively validates nested include.
 *
 * • normalizeOrder restricted to well-formed column names by
 *   default; `allowAssociations: true` permits dotted paths.
 *
 * • applyAutoIndexField coerces string-integer values to
 *   numbers and validates existing values.
 *
 * • deleteChild / deleteChildrenByProduct / replaceChildren
 *   support the `force` option for paranoid models.
 *
 * • deleteChildrenByProduct returns `deleted: true`.
 *
 * • findOwnedProduct / findOwnedChild accept `attributes`
 *   and `productAlias` options.
 *
 * • runDataValidator accepts `{ normalized }` or `{ data }`
 *   without requiring `valid: true`.
 *
 * • validateModel confirms the target looks like a Sequelize
 *   model (has rawAttributes).
 *
 * • replaceChildren warns when called without a transaction.
 *
 * • New helpers: upsertOneDetailed, getChildrenByIds,
 *   restoreChild.
 * =========================================================
 */

/* =========================================================
   MODELS
========================================================= */

const { Product } = require("../../../models");

/* =========================================================
   CONSTANTS
========================================================= */

const CHILD_SERVICE_LIMITS = Object.freeze({
  DEFAULT_LIMIT: 100,
  MAX_LIMIT: 500,
  DEFAULT_OFFSET: 0,
  MAX_OFFSET: Number.MAX_SAFE_INTEGER,

  MAX_CREATE_ITEMS: 500,
  MAX_REPLACE_ITEMS: 500,

  MAX_WHERE_FIELDS: 50,
  MAX_INCLUDE_ITEMS: 50,
  MAX_INCLUDE_DEPTH: 5,
  MAX_ORDER_ITEMS: 10,

  MAX_REQUIRED_FIELDS: 100,
  MAX_BULK_IDS: 500,

  SELLER_ID_MIN: 1,
  SELLER_ID_MAX: BigInt(Number.MAX_SAFE_INTEGER),
});

const DEFAULT_LIMIT = CHILD_SERVICE_LIMITS.DEFAULT_LIMIT;
const MAX_LIMIT = CHILD_SERVICE_LIMITS.MAX_LIMIT;
const DEFAULT_OFFSET = CHILD_SERVICE_LIMITS.DEFAULT_OFFSET;

const UUID_V4_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const ALLOWED_ORDER_DIRECTIONS = Object.freeze(["ASC", "DESC"]);

/* Column-style field name (no dots) */
const COLUMN_NAME_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;

/* Column-style field name with optional association path.
   Each segment must start with a letter/underscore and
   contain only alphanumerics/underscores. */
const ASSOCIATION_FIELD_PATTERN =
  /^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*)*$/;

/* =========================================================
   AUTO-INDEX FIELDS
========================================================= */

const AUTO_INDEX_FIELDS_BY_MODEL = Object.freeze({
  ProductUsageStep: { field: "stepNumber", offset: 1 },
  ProductMedia: { field: "sortOrder", offset: 0 },
  ProductSpecification: { field: "sortOrder", offset: 0 },
});

/* =========================================================
   PROTECTED FIELDS
========================================================= */

const PROTECTED_CREATE_FIELDS = Object.freeze([
  "id",
  "sellerId",
  "createdAt",
  "updatedAt",
]);

const PROTECTED_UPDATE_FIELDS = Object.freeze([
  "id",
  "productId",
  "sellerId",
  "createdAt",
  "updatedAt",
]);

const SERVER_CONTROLLED_FIELDS = Object.freeze([
  "id",
  "productId",
  "sellerId",
  "createdAt",
  "updatedAt",
]);

/* =========================================================
   ERROR HELPER
========================================================= */

const createError = (
  message,
  statusCode = 400,
  code = "PRODUCT_CHILD_ERROR",
  details = undefined
) => {
  const error = new Error(message);
  error.name = code;
  error.statusCode = statusCode;
  error.code = code;
  if (details !== undefined) error.details = details;
  return error;
};

/* =========================================================
   BASIC TYPE HELPERS
========================================================= */

const isPlainObject = (value) => {
  if (value === null || typeof value !== "object") return false;
  if (Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
};

const isNonEmptyString = (value) =>
  typeof value === "string" && value.trim().length > 0;

const isProvided = (value) => {
  if (value === undefined || value === null) return false;
  if (typeof value === "string") return value.trim().length > 0;
  return true;
};

const hasOwn = (obj, key) =>
  Object.prototype.hasOwnProperty.call(obj, key);

/* =========================================================
   MODEL KNOWN ATTRIBUTES
========================================================= */

const getModelAttributeNames = (Model) => {
  if (!Model || typeof Model !== "function") return null;

  const rawAttributes = Model.rawAttributes;

  if (!rawAttributes || typeof rawAttributes !== "object") {
    return null;
  }

  const names = Object.keys(rawAttributes);

  return names.length > 0 ? new Set(names) : null;
};

/* =========================================================
   STRIP UNKNOWN MODEL FIELDS
========================================================= */

const ALWAYS_ALLOWED_ATTRIBUTES = Object.freeze([
  "productId",
  "id",
  "createdAt",
  "updatedAt",
]);

const stripUnknownModelFields = (Model, data) => {
  if (!isPlainObject(data)) return data;

  const allowed = getModelAttributeNames(Model);

  /* No attribute map available → pass through */
  if (!allowed) return { ...data };

  const extra = new Set(ALWAYS_ALLOWED_ATTRIBUTES);

  const result = {};

  for (const [key, value] of Object.entries(data)) {
    if (allowed.has(key) || extra.has(key)) {
      result[key] = value;
    }
  }

  return result;
};

/* =========================================================
   MODEL VALIDATION
========================================================= */

const validateModel = (Model, requiredMethods = []) => {
  if (!Model) {
    throw createError(
      "Product child model is not configured.",
      500,
      "PRODUCT_CHILD_MODEL_MISSING"
    );
  }

  if (typeof Model !== "object" && typeof Model !== "function") {
    throw createError(
      "Invalid Sequelize product child model.",
      500,
      "INVALID_PRODUCT_CHILD_MODEL"
    );
  }

  /* Confirm it looks Sequelize-shaped */
  if (!Model.rawAttributes || typeof Model.rawAttributes !== "object") {
    throw createError(
      "Invalid Sequelize product child model. Missing rawAttributes.",
      500,
      "INVALID_PRODUCT_CHILD_MODEL"
    );
  }

  if (!Array.isArray(requiredMethods)) {
    throw createError(
      "Model method configuration is invalid.",
      500,
      "INVALID_MODEL_METHOD_CONFIGURATION"
    );
  }

  for (const method of requiredMethods) {
    if (typeof method !== "string" || !method.trim()) {
      throw createError(
        "Model method name must be a non-empty string.",
        500,
        "INVALID_MODEL_METHOD_CONFIGURATION"
      );
    }

    if (typeof Model[method] !== "function") {
      throw createError(
        `Invalid Sequelize product child model. Missing method: ${method}.`,
        500,
        "INVALID_PRODUCT_CHILD_MODEL"
      );
    }
  }

  return Model;
};

/* =========================================================
   ID NORMALIZATION
========================================================= */

const normalizeId = (value) => {
  if (value === undefined || value === null) return null;
  if (
    typeof value !== "string" &&
    typeof value !== "number" &&
    typeof value !== "bigint"
  ) {
    return null;
  }
  const normalized = String(value).trim();
  return normalized || null;
};

const isUUID = (value) => {
  if (typeof value !== "string") return false;
  return UUID_V4_PATTERN.test(value.trim());
};

const normalizeProductId = (productId) => {
  const normalized = normalizeId(productId);
  if (!normalized) {
    throw createError("Product ID is required.", 400, "PRODUCT_ID_REQUIRED");
  }
  if (!isUUID(normalized)) {
    throw createError(
      "Invalid product ID. Product ID must be a valid UUID v4.",
      400,
      "INVALID_PRODUCT_ID"
    );
  }
  return normalized.toLowerCase();
};

const normalizeChildId = (childId) => {
  const normalized = normalizeId(childId);
  if (!normalized) {
    throw createError("Child record ID is required.", 400, "CHILD_ID_REQUIRED");
  }
  if (!isUUID(normalized)) {
    throw createError(
      "Invalid child record ID. Child ID must be a valid UUID v4.",
      400,
      "INVALID_CHILD_ID"
    );
  }
  return normalized.toLowerCase();
};

const normalizeSellerId = (sellerId) => {
  const normalized = normalizeId(sellerId);
  if (!normalized) {
    throw createError(
      "Authenticated seller ID is required.",
      401,
      "SELLER_ID_REQUIRED"
    );
  }
  if (!/^[0-9]+$/.test(normalized)) {
    throw createError(
      "Invalid authenticated seller ID.",
      401,
      "INVALID_SELLER_ID"
    );
  }

  let numericSellerId;
  try {
    numericSellerId = BigInt(normalized);
  } catch {
    throw createError(
      "Invalid authenticated seller ID.",
      401,
      "INVALID_SELLER_ID"
    );
  }

  if (numericSellerId < BigInt(CHILD_SERVICE_LIMITS.SELLER_ID_MIN)) {
    throw createError(
      "Authenticated seller ID must be greater than or equal to 1.",
      401,
      "INVALID_SELLER_ID"
    );
  }

  if (numericSellerId > CHILD_SERVICE_LIMITS.SELLER_ID_MAX) {
    throw createError(
      "Authenticated seller ID is too large.",
      401,
      "INVALID_SELLER_ID"
    );
  }

  return normalized;
};

/* =========================================================
   STRICT INTEGER NORMALIZATION
========================================================= */

const normalizeInteger = ({
  value,
  fieldName,
  defaultValue,
  min,
  max,
  errorPrefix = "INVALID_INTEGER",
}) => {
  if (value === undefined || value === null || value === "") {
    return defaultValue;
  }

  let normalized;

  if (typeof value === "number") {
    if (!Number.isSafeInteger(value)) {
      throw createError(
        `${fieldName} must be a valid integer.`,
        400,
        errorPrefix
      );
    }
    normalized = value;
  } else if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return defaultValue;

    if (!/^[0-9]+$/.test(trimmed)) {
      throw createError(
        `${fieldName} must be a valid integer.`,
        400,
        errorPrefix
      );
    }

    try {
      const bigValue = BigInt(trimmed);
      if (bigValue > BigInt(Number.MAX_SAFE_INTEGER)) {
        throw createError(
          `${fieldName} is too large.`,
          400,
          `${errorPrefix}_TOO_LARGE`
        );
      }
      normalized = Number(bigValue);
    } catch (error) {
      if (error && error.code && String(error.code).startsWith(errorPrefix)) {
        throw error;
      }
      throw createError(
        `${fieldName} must be a valid integer.`,
        400,
        errorPrefix
      );
    }
  } else {
    throw createError(
      `${fieldName} must be a valid integer.`,
      400,
      errorPrefix
    );
  }

  if (normalized < min) {
    throw createError(
      `${fieldName} must be at least ${min}.`,
      400,
      `${errorPrefix}_TOO_SMALL`
    );
  }

  if (normalized > max) {
    throw createError(
      `${fieldName} cannot exceed ${max}.`,
      400,
      `${errorPrefix}_TOO_LARGE`
    );
  }

  return normalized;
};

const normalizeLimit = (limit) =>
  normalizeInteger({
    value: limit,
    fieldName: "Limit",
    defaultValue: DEFAULT_LIMIT,
    min: 1,
    max: MAX_LIMIT,
    errorPrefix: "INVALID_LIMIT",
  });

const normalizeOffset = (offset) =>
  normalizeInteger({
    value: offset,
    fieldName: "Offset",
    defaultValue: DEFAULT_OFFSET,
    min: 0,
    max: CHILD_SERVICE_LIMITS.MAX_OFFSET,
    errorPrefix: "INVALID_OFFSET",
  });

/* =========================================================
   REQUIRED FIELD NAME VALIDATION
========================================================= */

const normalizeRequiredFieldNames = (requiredFields = []) => {
  if (!Array.isArray(requiredFields)) {
    throw createError(
      "requiredFields must be an array.",
      500,
      "INVALID_REQUIRED_FIELDS"
    );
  }

  if (requiredFields.length > CHILD_SERVICE_LIMITS.MAX_REQUIRED_FIELDS) {
    throw createError(
      `requiredFields cannot contain more than ${CHILD_SERVICE_LIMITS.MAX_REQUIRED_FIELDS} fields.`,
      500,
      "REQUIRED_FIELDS_LIMIT_EXCEEDED"
    );
  }

  const normalized = [];
  const seen = new Set();

  for (const field of requiredFields) {
    if (typeof field !== "string") {
      throw createError(
        "Every required field name must be a string.",
        500,
        "INVALID_REQUIRED_FIELD"
      );
    }

    const fieldName = field.trim();

    if (!fieldName) {
      throw createError(
        "Every required field must be a non-empty string.",
        500,
        "INVALID_REQUIRED_FIELD"
      );
    }

    if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(fieldName)) {
      throw createError(
        `Invalid required field name: ${fieldName}.`,
        500,
        "INVALID_REQUIRED_FIELD"
      );
    }

    if (seen.has(fieldName)) {
      throw createError(
        `Duplicate required field: ${fieldName}.`,
        500,
        "DUPLICATE_REQUIRED_FIELD"
      );
    }

    seen.add(fieldName);
    normalized.push(fieldName);
  }

  return normalized;
};

/* =========================================================
   REQUIRED FIELD VALIDATION
========================================================= */

const validateRequiredFields = (data, requiredFields = []) => {
  const errors = {};

  if (!isPlainObject(data)) {
    errors.data = "Data must be an object.";
    return errors;
  }

  /*
   * `normalizeRequiredFieldNames` throws for developer errors
   * (500-class). Let those propagate — they are NOT user
   * errors. Only return user-facing errors here.
   */
  const normalizedRequiredFields = normalizeRequiredFieldNames(
    requiredFields
  );

  for (const fieldName of normalizedRequiredFields) {
    if (!isProvided(data[fieldName])) {
      errors[fieldName] = `${fieldName} is required.`;
    }
  }

  return errors;
};

const throwRequiredFieldErrors = (errors) => {
  if (!isPlainObject(errors)) return;
  if (Object.keys(errors).length === 0) return;

  throw createError(
    "Required field validation failed.",
    422,
    "REQUIRED_FIELDS_MISSING",
    errors
  );
};

/* =========================================================
   CUSTOM DATA VALIDATOR
========================================================= */

const runDataValidator = (data, validateData) => {
  if (validateData === undefined || validateData === null) return data;

  if (typeof validateData !== "function") {
    throw createError(
      "validateData must be a function.",
      500,
      "INVALID_DATA_VALIDATOR"
    );
  }

  const result = validateData(data);

  if (result === undefined || result === null) return data;

  if (!isPlainObject(result)) {
    throw createError(
      "Child validator must return an object.",
      500,
      "INVALID_VALIDATOR_RESULT"
    );
  }

  /* -------------------------------------------------------
     Explicit failure
  ------------------------------------------------------- */

  if (result.valid === false) {
    throw createError(
      "Product child validation failed.",
      422,
      "PRODUCT_CHILD_VALIDATION_FAILED",
      result.errors || {}
    );
  }

  if (
    result.errors &&
    isPlainObject(result.errors) &&
    Object.keys(result.errors).length > 0
  ) {
    throw createError(
      "Product child validation failed.",
      422,
      "PRODUCT_CHILD_VALIDATION_FAILED",
      result.errors
    );
  }

  /* -------------------------------------------------------
     Normalized result (preferred)
     Accepts: { normalized } OR { valid: true, normalized }
  ------------------------------------------------------- */

  if (hasOwn(result, "normalized") && result.normalized !== null) {
    if (!isPlainObject(result.normalized)) {
      throw createError(
        "Child validator normalized data must be an object.",
        500,
        "INVALID_NORMALIZED_CHILD_DATA"
      );
    }
    return result.normalized;
  }

  /* -------------------------------------------------------
     Data result
  ------------------------------------------------------- */

  if (hasOwn(result, "data") && result.data !== null) {
    if (!isPlainObject(result.data)) {
      throw createError(
        "Child validator data must be an object.",
        500,
        "INVALID_VALIDATED_CHILD_DATA"
      );
    }
    return result.data;
  }

  /*
   * Non-empty object without any recognized shape — treat as
   * failure to avoid silently ignoring validation output.
   */
  if (
    result.valid !== true &&
    Object.keys(result).length > 0 &&
    !hasOwn(result, "normalized") &&
    !hasOwn(result, "data")
  ) {
    throw createError(
      "Product child validation failed.",
      422,
      "PRODUCT_CHILD_VALIDATION_FAILED",
      result
    );
  }

  return data;
};

const validateChildData = ({
  data,
  requiredFields = [],
  validateData = null,
}) => {
  if (!isPlainObject(data)) {
    throw createError(
      "Product child data must be an object.",
      422,
      "INVALID_CHILD_DATA"
    );
  }

  const requiredErrors = validateRequiredFields(data, requiredFields);
  throwRequiredFieldErrors(requiredErrors);

  const validatedData = runDataValidator(data, validateData);

  if (!isPlainObject(validatedData)) {
    throw createError(
      "Child validator must return an object.",
      500,
      "INVALID_VALIDATED_CHILD_DATA"
    );
  }

  return validatedData;
};

/* =========================================================
   REMOVE PROTECTED FIELDS
========================================================= */

const removeProtectedFields = (data, protectedFields) => {
  if (!isPlainObject(data)) {
    throw createError(
      "Data must be an object.",
      500,
      "INVALID_DATA_OBJECT"
    );
  }

  if (!Array.isArray(protectedFields)) {
    throw createError(
      "Protected fields configuration must be an array.",
      500,
      "INVALID_PROTECTED_FIELDS"
    );
  }

  const result = { ...data };
  for (const field of protectedFields) delete result[field];
  return result;
};

/* =========================================================
   AUTO-INDEX PREPARATION
========================================================= */

const applyAutoIndexField = ({ Model, data, index }) => {
  if (!isPlainObject(data)) return data;

  const modelName = Model && Model.name;
  if (!modelName) return data;

  const config = AUTO_INDEX_FIELDS_BY_MODEL[modelName];
  if (!config) return data;

  const { field: autoField, offset = 0 } = config;
  if (!autoField) return data;

  const existing = data[autoField];

  /* Auto-fill when absent */
  if (existing === undefined || existing === null || existing === "") {
    return {
      ...data,
      [autoField]: index + offset,
    };
  }

  /* Numeric case */
  if (typeof existing === "number") {
    if (!Number.isSafeInteger(existing)) {
      throw createError(
        `${autoField} must be an integer.`,
        422,
        "INVALID_AUTO_INDEX_FIELD"
      );
    }
    return data;
  }

  /* String case — coerce to number */
  if (typeof existing === "string") {
    const trimmed = existing.trim();

    if (!/^[0-9]+$/.test(trimmed)) {
      throw createError(
        `${autoField} must be an integer.`,
        422,
        "INVALID_AUTO_INDEX_FIELD"
      );
    }

    const parsed = Number(trimmed);

    if (!Number.isSafeInteger(parsed)) {
      throw createError(
        `${autoField} is too large.`,
        422,
        "INVALID_AUTO_INDEX_FIELD"
      );
    }

    return {
      ...data,
      [autoField]: parsed,
    };
  }

  throw createError(
    `${autoField} must be an integer.`,
    422,
    "INVALID_AUTO_INDEX_FIELD"
  );
};

/* =========================================================
   PREPARE CREATE DATA
========================================================= */

const prepareCreateData = ({ data, productId }) => {
  const normalizedProductId = normalizeProductId(productId);

  const safeData = removeProtectedFields(data, PROTECTED_CREATE_FIELDS);

  safeData.productId = normalizedProductId;

  return safeData;
};

const prepareCreateDataForModel = ({ Model, data, productId }) => {
  const normalizedProductId = normalizeProductId(productId);

  let safeData = removeProtectedFields(data, PROTECTED_CREATE_FIELDS);

  safeData = stripUnknownModelFields(Model, safeData);

  /*
   * Only set productId if the model actually has that column.
   * If not, silently skip — the FK may be elsewhere.
   */
  const allowed = getModelAttributeNames(Model);

  if (!allowed || allowed.has("productId")) {
    safeData.productId = normalizedProductId;
  }

  return safeData;
};

/* =========================================================
   PREPARE UPDATE DATA
========================================================= */

const prepareUpdateData = ({ data, allowedFields = null, Model = null }) => {
  if (!isPlainObject(data)) {
    throw createError(
      "Update data must be an object.",
      422,
      "INVALID_UPDATE_DATA"
    );
  }

  let updateData = { ...data };

  if (allowedFields !== null) {
    if (!Array.isArray(allowedFields)) {
      throw createError(
        "allowedFields must be an array or null.",
        500,
        "INVALID_ALLOWED_FIELDS"
      );
    }

    const allowedSet = new Set();
    for (const field of allowedFields) {
      if (typeof field !== "string" || !field.trim()) {
        throw createError(
          "Every allowed field must be a non-empty string.",
          500,
          "INVALID_ALLOWED_FIELD"
        );
      }
      allowedSet.add(field.trim());
    }

    updateData = Object.fromEntries(
      Object.entries(updateData).filter(([key]) => allowedSet.has(key))
    );
  }

  updateData = removeProtectedFields(updateData, PROTECTED_UPDATE_FIELDS);

  if (Model) {
    updateData = stripUnknownModelFields(Model, updateData);
  }

  return updateData;
};

/* =========================================================
   ARRAY VALIDATION
========================================================= */

const validateChildItems = ({
  items,
  fieldName = "items",
  maxItems = CHILD_SERVICE_LIMITS.MAX_CREATE_ITEMS,
}) => {
  if (!Array.isArray(items)) {
    throw createError(
      `${fieldName} must be an array.`,
      422,
      "INVALID_CHILD_ITEMS"
    );
  }

  if (!Number.isSafeInteger(maxItems) || maxItems < 0) {
    throw createError(
      "Invalid child item limit configuration.",
      500,
      "INVALID_CHILD_ITEM_LIMIT"
    );
  }

  if (items.length > maxItems) {
    throw createError(
      `${fieldName} cannot contain more than ${maxItems} items.`,
      422,
      "CHILD_ITEMS_LIMIT_EXCEEDED"
    );
  }

  return items;
};

/* =========================================================
   INCLUDE VALIDATION
========================================================= */

const validateInclude = (include, depth = 0) => {
  if (include === undefined || include === null) return [];

  if (!Array.isArray(include)) {
    throw createError(
      "Child include configuration must be an array.",
      500,
      "INVALID_CHILD_INCLUDE"
    );
  }

  if (include.length > CHILD_SERVICE_LIMITS.MAX_INCLUDE_ITEMS) {
    throw createError(
      `Child include cannot contain more than ${CHILD_SERVICE_LIMITS.MAX_INCLUDE_ITEMS} items.`,
      500,
      "CHILD_INCLUDE_LIMIT_EXCEEDED"
    );
  }

  if (depth > CHILD_SERVICE_LIMITS.MAX_INCLUDE_DEPTH) {
    throw createError(
      `Child include depth cannot exceed ${CHILD_SERVICE_LIMITS.MAX_INCLUDE_DEPTH}.`,
      500,
      "CHILD_INCLUDE_DEPTH_EXCEEDED"
    );
  }

  for (const [index, item] of include.entries()) {
    if (!isPlainObject(item)) {
      throw createError(
        `Invalid child include at index ${index}. Each include must be an object.`,
        500,
        "INVALID_CHILD_INCLUDE_ITEM"
      );
    }

    /*
     * Nested include — recurse.
     */
    if (hasOwn(item, "include")) {
      validateInclude(item.include, depth + 1);
    }

    /*
     * Reject Sequelize Op symbols in nested where.
     */
    if (hasOwn(item, "where") && item.where !== null) {
      validateWhere(item.where);
    }
  }

  return include;
};

/* =========================================================
   WHERE VALIDATION
========================================================= */

const FORBIDDEN_WHERE_KEYS = new Set([
  "__proto__",
  "prototype",
  "constructor",
]);

const validateWhere = (where, depth = 0) => {
  if (where === undefined || where === null) return {};

  if (depth > CHILD_SERVICE_LIMITS.MAX_INCLUDE_DEPTH) {
    throw createError(
      "Child filter nesting is too deep.",
      400,
      "CHILD_FILTER_DEPTH_EXCEEDED"
    );
  }

  if (!isPlainObject(where)) {
    throw createError(
      "Child filter must be an object.",
      400,
      "INVALID_CHILD_FILTER"
    );
  }

  const keys = Object.keys(where);

  if (keys.length > CHILD_SERVICE_LIMITS.MAX_WHERE_FIELDS) {
    throw createError(
      `Child filter cannot contain more than ${CHILD_SERVICE_LIMITS.MAX_WHERE_FIELDS} fields.`,
      400,
      "CHILD_FILTER_LIMIT_EXCEEDED"
    );
  }

  for (const key of keys) {
    if (FORBIDDEN_WHERE_KEYS.has(key)) {
      throw createError(
        `Invalid child filter field: ${key}.`,
        400,
        "INVALID_CHILD_FILTER_FIELD"
      );
    }
  }

  /* Reject symbols (Sequelize Op) at this level */
  const symbols = Object.getOwnPropertySymbols(where);
  if (symbols.length > 0) {
    throw createError(
      "Child filter cannot contain Sequelize operators.",
      400,
      "INVALID_CHILD_FILTER_OPERATOR"
    );
  }

  /* Reject functions; recurse into nested plain objects */
  for (const key of keys) {
    const value = where[key];

    if (typeof value === "function") {
      throw createError(
        `Invalid child filter value for field: ${key}.`,
        400,
        "INVALID_CHILD_FILTER_VALUE"
      );
    }

    if (isPlainObject(value)) {
      validateWhere(value, depth + 1);
    }
  }

  return { ...where };
};

/* =========================================================
   ORDER VALIDATION
========================================================= */

const normalizeOrder = (order, options = {}) => {
  const { allowAssociations = false } = options;

  if (order === undefined || order === null) {
    return [["createdAt", "ASC"]];
  }

  if (!Array.isArray(order)) {
    throw createError("Order must be an array.", 400, "INVALID_ORDER");
  }

  if (order.length === 0) return [["createdAt", "ASC"]];

  if (order.length > CHILD_SERVICE_LIMITS.MAX_ORDER_ITEMS) {
    throw createError(
      `Order cannot contain more than ${CHILD_SERVICE_LIMITS.MAX_ORDER_ITEMS} fields.`,
      400,
      "ORDER_LIMIT_EXCEEDED"
    );
  }

  const pattern = allowAssociations
    ? ASSOCIATION_FIELD_PATTERN
    : COLUMN_NAME_PATTERN;

  const normalizedOrder = order.map((item, index) => {
    if (!Array.isArray(item)) {
      throw createError(
        `Order item at index ${index} must be an array.`,
        400,
        "INVALID_ORDER_ITEM"
      );
    }

    if (item.length < 1 || item.length > 2) {
      throw createError(
        `Order item at index ${index} must contain a field and optional direction.`,
        400,
        "INVALID_ORDER_ITEM"
      );
    }

    const [field, direction] = item;

    if (typeof field !== "string" || !field.trim()) {
      throw createError(
        "Order field must be a non-empty string.",
        400,
        "INVALID_ORDER_FIELD"
      );
    }

    const normalizedField = field.trim();

    if (!pattern.test(normalizedField)) {
      throw createError(
        `Invalid order field: ${normalizedField}.`,
        400,
        "INVALID_ORDER_FIELD"
      );
    }

    if (direction === undefined) {
      return [normalizedField, "ASC"];
    }

    if (typeof direction !== "string") {
      throw createError(
        "Order direction must be ASC or DESC.",
        400,
        "INVALID_ORDER_DIRECTION"
      );
    }

    const normalizedDirection = direction.trim().toUpperCase();

    if (!ALLOWED_ORDER_DIRECTIONS.includes(normalizedDirection)) {
      throw createError(
        "Order direction must be ASC or DESC.",
        400,
        "INVALID_ORDER_DIRECTION"
      );
    }

    return [normalizedField, normalizedDirection];
  });

  return normalizedOrder;
};

/* =========================================================
   PRODUCT OWNERSHIP
========================================================= */

const findOwnedProduct = async ({
  productId,
  sellerId,
  transaction = null,
  attributes = null,
}) => {
  validateModel(Product, ["findOne"]);

  const normalizedProductId = normalizeProductId(productId);
  const normalizedSellerId = normalizeSellerId(sellerId);

  const options = {
    where: {
      id: normalizedProductId,
      sellerId: normalizedSellerId,
    },
    transaction,
  };

  if (Array.isArray(attributes) && attributes.length > 0) {
    options.attributes = attributes;
  }

  const product = await Product.findOne(options);

  if (!product) {
    throw createError(
      "Product not found or you do not have permission to access this product.",
      404,
      "PRODUCT_NOT_FOUND"
    );
  }

  return product;
};

/* =========================================================
   CHILD OWNERSHIP
========================================================= */

const CHILD_PRODUCT_ASSOCIATION_ALIAS = "product";

const findOwnedChild = async ({
  Model,
  childId,
  sellerId,
  transaction = null,
  include = [],
  attributes = null,
  productAlias = CHILD_PRODUCT_ASSOCIATION_ALIAS,
}) => {
  validateModel(Model, ["findOne"]);

  const normalizedChildId = normalizeChildId(childId);
  const normalizedSellerId = normalizeSellerId(sellerId);
  const safeInclude = validateInclude(include);

  if (typeof productAlias !== "string" || !productAlias.trim()) {
    throw createError(
      "productAlias must be a non-empty string.",
      500,
      "INVALID_PRODUCT_ALIAS"
    );
  }

  const options = {
    where: { id: normalizedChildId },
    include: [
      {
        model: Product,
        as: productAlias.trim(),
        where: { sellerId: normalizedSellerId },
        required: true,
      },
      ...safeInclude,
    ],
    transaction,
  };

  if (Array.isArray(attributes) && attributes.length > 0) {
    options.attributes = attributes;
  }

  const child = await Model.findOne(options);

  if (!child) {
    throw createError(
      "Product child record not found or access denied.",
      404,
      "PRODUCT_CHILD_NOT_FOUND"
    );
  }

  return child;
};

/* =========================================================
   CREATE CHILD
========================================================= */

const createChild = async ({
  Model,
  productId,
  sellerId,
  data = {},
  transaction = null,
  requiredFields = [],
  validateData = null,
  validateProduct = true,
}) => {
  validateModel(Model, ["create", "findOne"]);

  const normalizedProductId = normalizeProductId(productId);
  const normalizedSellerId = normalizeSellerId(sellerId);

  if (typeof validateProduct !== "boolean") {
    throw createError(
      "validateProduct must be a boolean.",
      500,
      "INVALID_VALIDATE_PRODUCT_OPTION"
    );
  }

  if (!isPlainObject(data)) {
    throw createError(
      "Product child data must be an object.",
      422,
      "INVALID_CHILD_DATA"
    );
  }

  if (validateProduct) {
    await findOwnedProduct({
      productId: normalizedProductId,
      sellerId: normalizedSellerId,
      transaction,
    });
  }

  const validatedData = validateChildData({
    data,
    requiredFields,
    validateData,
  });

  const indexedData = applyAutoIndexField({
    Model,
    data: validatedData,
    index: 0,
  });

  const childData = prepareCreateDataForModel({
    Model,
    data: indexedData,
    productId: normalizedProductId,
  });

  return Model.create(childData, {
    transaction,
    validate: true,
  });
};

/* =========================================================
   CREATE MANY CHILDREN
========================================================= */

const createManyChildren = async ({
  Model,
  productId,
  sellerId,
  items = [],
  transaction = null,
  requiredFields = [],
  validateData = null,
}) => {
  validateModel(Model, ["bulkCreate", "findOne"]);

  const normalizedProductId = normalizeProductId(productId);
  const normalizedSellerId = normalizeSellerId(sellerId);

  const safeItems = validateChildItems({
    items,
    fieldName: "Child items",
    maxItems: CHILD_SERVICE_LIMITS.MAX_CREATE_ITEMS,
  });

  if (safeItems.length === 0) return [];

  await findOwnedProduct({
    productId: normalizedProductId,
    sellerId: normalizedSellerId,
    transaction,
  });

  const childRows = safeItems.map((item, index) => {
    if (!isPlainObject(item)) {
      throw createError(
        `Child item at index ${index} must be an object.`,
        422,
        "INVALID_CHILD_ITEM"
      );
    }

    const validatedData = validateChildData({
      data: item,
      requiredFields,
      validateData,
    });

    const indexedData = applyAutoIndexField({
      Model,
      data: validatedData,
      index,
    });

    return prepareCreateDataForModel({
      Model,
      data: indexedData,
      productId: normalizedProductId,
    });
  });

  return Model.bulkCreate(childRows, {
    transaction,
    validate: true,
    individualHooks: true,
  });
};

/* =========================================================
   UPSERT ONE CHILD
========================================================= */

const upsertOneDetailed = async ({
  Model,
  productId,
  sellerId,
  data = {},
  transaction = null,
  allowedFields = null,
  requiredFields = [],
  validateData = null,
  validateProduct = true,
}) => {
  validateModel(Model, ["findOne", "create"]);

  const normalizedProductId = normalizeProductId(productId);
  const normalizedSellerId = normalizeSellerId(sellerId);

  if (typeof validateProduct !== "boolean") {
    throw createError(
      "validateProduct must be a boolean.",
      500,
      "INVALID_VALIDATE_PRODUCT_OPTION"
    );
  }

  if (!isPlainObject(data)) {
    throw createError(
      "Child data must be an object.",
      422,
      "INVALID_CHILD_DATA"
    );
  }

  if (validateProduct) {
    await findOwnedProduct({
      productId: normalizedProductId,
      sellerId: normalizedSellerId,
      transaction,
    });
  }

  const existing = await Model.findOne({
    where: { productId: normalizedProductId },
    transaction,
  });

  if (existing) {
    /* UPDATE PATH */
    const updateData = prepareUpdateData({
      data,
      allowedFields,
      Model,
    });

    if (Object.keys(updateData).length === 0) {
      return { record: existing, created: false };
    }

    const validatedData = validateChildData({
      data: updateData,
      requiredFields: [],
      validateData,
    });

    const safeUpdateData = prepareUpdateData({
      data: validatedData,
      allowedFields,
      Model,
    });

    if (Object.keys(safeUpdateData).length === 0) {
      return { record: existing, created: false };
    }

    await existing.update(safeUpdateData, {
      transaction,
      validate: true,
    });

    return { record: existing, created: false };
  }

  /* CREATE PATH */
  const validatedData = validateChildData({
    data,
    requiredFields,
    validateData,
  });

  const indexedData = applyAutoIndexField({
    Model,
    data: validatedData,
    index: 0,
  });

  const createData = prepareCreateDataForModel({
    Model,
    data: indexedData,
    productId: normalizedProductId,
  });

  const record = await Model.create(createData, {
    transaction,
    validate: true,
  });

  return { record, created: true };
};

/**
 * Legacy signature — returns the record directly.
 */
const upsertOne = async (options) => {
  const { record } = await upsertOneDetailed(options);
  return record;
};

/* =========================================================
   GET ALL CHILDREN
========================================================= */

const getChildren = async ({
  Model,
  productId,
  sellerId,
  where = {},
  include = [],
  order = [["createdAt", "ASC"]],
  transaction = null,
  limit = DEFAULT_LIMIT,
  offset = DEFAULT_OFFSET,
  allowOrderAssociations = false,
}) => {
  validateModel(Model, ["findAndCountAll", "findOne"]);

  const normalizedProductId = normalizeProductId(productId);
  const normalizedSellerId = normalizeSellerId(sellerId);

  const safeWhere = validateWhere(where);
  const safeInclude = validateInclude(include);

  await findOwnedProduct({
    productId: normalizedProductId,
    sellerId: normalizedSellerId,
    transaction,
  });

  const safeLimit = normalizeLimit(limit);
  const safeOffset = normalizeOffset(offset);
  const safeOrder = normalizeOrder(order, {
    allowAssociations: allowOrderAssociations,
  });

  const finalWhere = {
    ...safeWhere,
    productId: normalizedProductId,
  };

  const result = await Model.findAndCountAll({
    where: finalWhere,
    include: safeInclude,
    distinct: true,
    order: safeOrder,
    limit: safeLimit,
    offset: safeOffset,
    transaction,
  });

  const count = Array.isArray(result.count)
    ? result.count.length
    : Number(result.count);

  if (!Number.isFinite(count) || count < 0) {
    throw createError(
      "Invalid child record count returned by database.",
      500,
      "INVALID_CHILD_COUNT"
    );
  }

  const totalPages = safeLimit > 0 ? Math.ceil(count / safeLimit) : 0;

  return {
    rows: result.rows,
    count,
    limit: safeLimit,
    offset: safeOffset,
    totalPages,
    hasNextPage: safeOffset + safeLimit < count,
    hasPreviousPage: safeOffset > 0,
  };
};

/* =========================================================
   GET CHILDREN BY IDS
========================================================= */

const getChildrenByIds = async ({
  Model,
  productId,
  sellerId,
  childIds = [],
  include = [],
  transaction = null,
}) => {
  validateModel(Model, ["findAll", "findOne"]);

  const normalizedProductId = normalizeProductId(productId);
  const normalizedSellerId = normalizeSellerId(sellerId);

  if (!Array.isArray(childIds)) {
    throw createError(
      "childIds must be an array.",
      400,
      "INVALID_CHILD_IDS"
    );
  }

  if (childIds.length === 0) return [];

  if (childIds.length > CHILD_SERVICE_LIMITS.MAX_BULK_IDS) {
    throw createError(
      `childIds cannot contain more than ${CHILD_SERVICE_LIMITS.MAX_BULK_IDS} items.`,
      400,
      "CHILD_IDS_LIMIT_EXCEEDED"
    );
  }

  const normalizedIds = childIds.map((id) => normalizeChildId(id));

  const safeInclude = validateInclude(include);

  await findOwnedProduct({
    productId: normalizedProductId,
    sellerId: normalizedSellerId,
    transaction,
  });

  const rows = await Model.findAll({
    where: {
      id: normalizedIds,
      productId: normalizedProductId,
    },
    include: safeInclude,
    transaction,
  });

  return rows;
};

/* =========================================================
   GET SINGLE CHILD
========================================================= */

const getChild = async ({
  Model,
  childId,
  sellerId,
  include = [],
  transaction = null,
  attributes = null,
  productAlias = CHILD_PRODUCT_ASSOCIATION_ALIAS,
}) => {
  return findOwnedChild({
    Model,
    childId,
    sellerId,
    transaction,
    include,
    attributes,
    productAlias,
  });
};

/* =========================================================
   UPDATE CHILD
========================================================= */

const updateChild = async ({
  Model,
  childId,
  sellerId,
  data = {},
  transaction = null,
  allowedFields = null,
  requiredFields = [],
  validateData = null,
}) => {
  validateModel(Model, ["findOne"]);

  const normalizedSellerId = normalizeSellerId(sellerId);

  if (!isPlainObject(data)) {
    throw createError(
      "Update data must be an object.",
      422,
      "INVALID_UPDATE_DATA"
    );
  }

  const child = await findOwnedChild({
    Model,
    childId,
    sellerId: normalizedSellerId,
    transaction,
  });

  const updateData = prepareUpdateData({ data, allowedFields, Model });

  if (Object.keys(updateData).length === 0) return child;

  const validatedData = validateChildData({
    data: updateData,
    requiredFields,
    validateData,
  });

  const safeUpdateData = prepareUpdateData({
    data: validatedData,
    allowedFields,
    Model,
  });

  if (Object.keys(safeUpdateData).length === 0) return child;

  await child.update(safeUpdateData, {
    transaction,
    validate: true,
  });

  return child;
};

/* =========================================================
   DELETE CHILD
========================================================= */

const deleteChild = async ({
  Model,
  childId,
  sellerId,
  transaction = null,
  force = false,
}) => {
  validateModel(Model, ["findOne"]);

  const normalizedSellerId = normalizeSellerId(sellerId);

  if (typeof force !== "boolean") {
    throw createError(
      "force must be a boolean.",
      500,
      "INVALID_FORCE_OPTION"
    );
  }

  const child = await findOwnedChild({
    Model,
    childId,
    sellerId: normalizedSellerId,
    transaction,
  });

  if (typeof child.destroy !== "function") {
    throw createError(
      "Product child model does not support delete operation.",
      500,
      "CHILD_DELETE_NOT_SUPPORTED"
    );
  }

  await child.destroy({ transaction, force });

  return {
    id: child.id,
    productId: child.productId,
    deleted: true,
  };
};

/* =========================================================
   POSITIONAL DELETE WRAPPER
========================================================= */

const deleteChildById = async (
  Model,
  childId,
  productIdOrSellerId,
  maybeSellerId,
  options = {}
) => {
  const hasProductId = maybeSellerId !== undefined;

  const productId = hasProductId ? productIdOrSellerId : undefined;
  const sellerId = hasProductId ? maybeSellerId : productIdOrSellerId;

  const { transaction = null, force = false } = options;

  if (productId !== undefined) {
    await findOwnedProduct({ productId, sellerId, transaction });
  }

  return deleteChild({
    Model,
    childId,
    sellerId,
    transaction,
    force,
  });
};

/* =========================================================
   DELETE ALL CHILDREN FOR PRODUCT
========================================================= */

const deleteChildrenByProduct = async ({
  Model,
  productId,
  sellerId,
  transaction = null,
  force = false,
}) => {
  validateModel(Model, ["destroy", "findOne"]);

  const normalizedProductId = normalizeProductId(productId);
  const normalizedSellerId = normalizeSellerId(sellerId);

  if (typeof force !== "boolean") {
    throw createError(
      "force must be a boolean.",
      500,
      "INVALID_FORCE_OPTION"
    );
  }

  await findOwnedProduct({
    productId: normalizedProductId,
    sellerId: normalizedSellerId,
    transaction,
  });

  const deletedCount = await Model.destroy({
    where: { productId: normalizedProductId },
    transaction,
    force,
  });

  return {
    productId: normalizedProductId,
    deletedCount: Number(deletedCount),
    deleted: true,
  };
};

/* =========================================================
   COUNT CHILDREN
========================================================= */

const countChildren = async ({
  Model,
  productId,
  sellerId,
  where = {},
  transaction = null,
}) => {
  validateModel(Model, ["count", "findOne"]);

  const normalizedProductId = normalizeProductId(productId);
  const normalizedSellerId = normalizeSellerId(sellerId);

  const safeWhere = validateWhere(where);

  await findOwnedProduct({
    productId: normalizedProductId,
    sellerId: normalizedSellerId,
    transaction,
  });

  const count = await Model.count({
    where: {
      ...safeWhere,
      productId: normalizedProductId,
    },
    transaction,
  });

  const numericCount = Number(count);

  if (!Number.isFinite(numericCount) || numericCount < 0) {
    throw createError(
      "Invalid child count returned by database.",
      500,
      "INVALID_CHILD_COUNT"
    );
  }

  return numericCount;
};

/* =========================================================
   CHECK CHILD EXISTS
========================================================= */

const childExists = async ({
  Model,
  productId,
  sellerId,
  where = {},
  transaction = null,
}) => {
  validateModel(Model, ["findOne"]);

  const normalizedProductId = normalizeProductId(productId);
  const normalizedSellerId = normalizeSellerId(sellerId);

  const safeWhere = validateWhere(where);

  await findOwnedProduct({
    productId: normalizedProductId,
    sellerId: normalizedSellerId,
    transaction,
  });

  const child = await Model.findOne({
    where: {
      ...safeWhere,
      productId: normalizedProductId,
    },
    attributes: ["id"],
    transaction,
  });

  return Boolean(child);
};

/* =========================================================
   REPLACE CHILDREN
========================================================= */

const replaceChildren = async ({
  Model,
  productId,
  sellerId,
  items = [],
  transaction = null,
  requiredFields = [],
  validateData = null,
  force = false,
}) => {
  validateModel(Model, ["destroy", "bulkCreate", "findOne"]);

  const normalizedProductId = normalizeProductId(productId);
  const normalizedSellerId = normalizeSellerId(sellerId);

  if (typeof force !== "boolean") {
    throw createError(
      "force must be a boolean.",
      500,
      "INVALID_FORCE_OPTION"
    );
  }

  /*
   * Warn (not throw) when no transaction is supplied.
   * Without a transaction, a failure during bulkCreate
   * leaves the product with zero children.
   */
  if (!transaction) {
    console.warn(
      "[SJR CROWNIA] replaceChildren called without a transaction. " +
        "A mid-operation failure may leave the product with no children."
    );
  }

  const safeItems = validateChildItems({
    items,
    fieldName: "Replacement items",
    maxItems: CHILD_SERVICE_LIMITS.MAX_REPLACE_ITEMS,
  });

  await findOwnedProduct({
    productId: normalizedProductId,
    sellerId: normalizedSellerId,
    transaction,
  });

  const rows = safeItems.map((item, index) => {
    if (!isPlainObject(item)) {
      throw createError(
        `Replacement item at index ${index} must be an object.`,
        422,
        "INVALID_REPLACEMENT_ITEM"
      );
    }

    const validatedData = validateChildData({
      data: item,
      requiredFields,
      validateData,
    });

    const indexedData = applyAutoIndexField({
      Model,
      data: validatedData,
      index,
    });

    return prepareCreateDataForModel({
      Model,
      data: indexedData,
      productId: normalizedProductId,
    });
  });

  const deletedCount = await Model.destroy({
    where: { productId: normalizedProductId },
    transaction,
    force,
  });

  if (rows.length === 0) {
    return {
      rows: [],
      deletedCount: Number(deletedCount),
      createdCount: 0,
    };
  }

  const created = await Model.bulkCreate(rows, {
    transaction,
    validate: true,
    individualHooks: true,
  });

  return {
    rows: created,
    deletedCount: Number(deletedCount),
    createdCount: created.length,
  };
};

/* =========================================================
   REPLACE MANY — POSITIONAL WRAPPER
========================================================= */

const replaceMany = async (
  Model,
  productId,
  sellerId,
  items = [],
  options = {}
) => {
  const result = await replaceChildren({
    Model,
    productId,
    sellerId,
    items,
    ...options,
  });

  return result.rows;
};

/* =========================================================
   RESTORE CHILD (paranoid models only)
========================================================= */

const restoreChild = async ({
  Model,
  childId,
  sellerId,
  transaction = null,
}) => {
  if (typeof Model?.restore !== "function") {
    throw createError(
      "Product child model does not support restore operation.",
      500,
      "CHILD_RESTORE_NOT_SUPPORTED"
    );
  }

  const normalizedChildId = normalizeChildId(childId);
  const normalizedSellerId = normalizeSellerId(sellerId);

  /*
   * Ownership check must be done with paranoid disabled
   * to find soft-deleted rows.
   */
  const child = await Model.findOne({
    where: { id: normalizedChildId },
    include: [
      {
        model: Product,
        as: CHILD_PRODUCT_ASSOCIATION_ALIAS,
        where: { sellerId: normalizedSellerId },
        required: true,
        paranoid: false,
      },
    ],
    paranoid: false,
    transaction,
  });

  if (!child) {
    throw createError(
      "Product child record not found or access denied.",
      404,
      "PRODUCT_CHILD_NOT_FOUND"
    );
  }

  await child.restore({ transaction });

  return child;
};

/* =========================================================
   VALIDATE SERVICE OPTIONS
========================================================= */

const validateChildServiceOptions = ({
  requiredFields = [],
  validateData = null,
} = {}) => {
  const normalizedRequiredFields =
    normalizeRequiredFieldNames(requiredFields);

  if (validateData !== null && typeof validateData !== "function") {
    throw createError(
      "validateData must be a function or null.",
      500,
      "INVALID_DATA_VALIDATOR"
    );
  }

  return {
    requiredFields: normalizedRequiredFields,
    validateData,
  };
};

/* =========================================================
   EXPORTS
========================================================= */

module.exports = {
  CHILD_SERVICE_LIMITS,
  DEFAULT_LIMIT,
  MAX_LIMIT,
  DEFAULT_OFFSET,
  PROTECTED_CREATE_FIELDS,
  PROTECTED_UPDATE_FIELDS,
  SERVER_CONTROLLED_FIELDS,
  ALLOWED_ORDER_DIRECTIONS,
  AUTO_INDEX_FIELDS_BY_MODEL,
  CHILD_PRODUCT_ASSOCIATION_ALIAS,

  createError,

  isPlainObject,
  isNonEmptyString,
  isProvided,

  validateModel,

  getModelAttributeNames,
  stripUnknownModelFields,

  normalizeId,
  isUUID,
  normalizeProductId,
  normalizeChildId,
  normalizeSellerId,

  normalizeRequiredFieldNames,
  validateRequiredFields,
  throwRequiredFieldErrors,
  validateChildData,
  runDataValidator,

  removeProtectedFields,
  prepareCreateData,
  prepareCreateDataForModel,
  prepareUpdateData,
  applyAutoIndexField,

  normalizeInteger,
  normalizeLimit,
  normalizeOffset,
  normalizeOrder,
  validateWhere,
  validateInclude,

  validateChildItems,

  findOwnedProduct,
  findOwnedChild,

  createChild,
  createManyChildren,
  upsertOne,
  upsertOneDetailed,
  getChildren,
  getChildrenByIds,
  getChild,
  updateChild,
  deleteChild,
  deleteChildById,
  deleteChildrenByProduct,
  countChildren,
  childExists,
  replaceChildren,
  replaceMany,
  restoreChild,

  validateChildServiceOptions,
};