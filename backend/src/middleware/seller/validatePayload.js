"use strict";

/* =========================================================
   SJR CROWNIA
   VALIDATION MIDDLEWARE FACTORY

   FILE:
   src/middleware/validation/validatePayload.js

   Converts:
       validateXxxPayload(payload) -> { valid, errors, data }
   into:
       validatePayload(validateXxxPayload)

   ✅ FIXES:
   - Circular reference guard in flattenErrors
   - NaN / Infinity treated as missing in required check
   - `success: false` alias supported by normalizeValidatorResult
   - `allowedFields: null` accepted (no whitelist)
   - dedupe on (field + message) only — `code` no longer
     causes the same error to be reported twice
   - setNestedValue better handles pre-existing non-objects
   - validationSuccess/Failure expose `normalized` alias
   - Added `cookies`, `signedCookies` to supported roots
========================================================= */

/* =========================================================
   CONSTANTS
========================================================= */

const DEFAULT_STATUS_CODE = 400;
const MIN_STATUS_CODE = 100;
const MAX_STATUS_CODE = 599;

const DEFAULT_MESSAGE = "Validation failed.";
const MIN_MESSAGE_LENGTH = 1;
const MAX_MESSAGE_LENGTH = 500;

const DEFAULT_CODE = "VALIDATION_ERROR";
const MIN_CODE_LENGTH = 1;
const MAX_CODE_LENGTH = 100;

const DEFAULT_ATTACH_AS = "validatedPayload";
const MIN_ATTACH_AS_LENGTH = 1;
const MAX_ATTACH_AS_LENGTH = 100;

const DEFAULT_FIELD = "body";
const MIN_FIELD_LENGTH = 1;
const MAX_FIELD_LENGTH = 200;

const MIN_STRING_LENGTH = 0;
const MAX_STRING_LENGTH = 1000000;

const MIN_ARRAY_ITEMS = 0;
const MAX_ARRAY_ITEMS = 100000;

const MIN_NUMBER_VALUE = Number.MIN_SAFE_INTEGER;
const MAX_NUMBER_VALUE = Number.MAX_SAFE_INTEGER;

const DEFAULT_MAX_ERRORS = 100;
const MAX_FLATTEN_DEPTH = 32;

const IS_PRODUCTION = process.env.NODE_ENV === "production";

/* Supported request roots */
const SUPPORTED_FIELDS = new Set([
  "body",
  "params",
  "query",
  "file",
  "files",
  "cookies",
  "signedCookies",
]);

/* Supported payload types */
const SUPPORTED_PAYLOAD_TYPES = new Set([
  "object",
  "array",
  "string",
  "number",
  "integer",
  "boolean",
  "file",
]);

/* Unsafe property names */
const UNSAFE_PROPERTY_NAMES = new Set([
  "__proto__",
  "prototype",
  "constructor",
]);

/* =========================================================
   ERROR FACTORY
========================================================= */

const createError = (
  message,
  statusCode = DEFAULT_STATUS_CODE,
  code = DEFAULT_CODE
) => {
  const normalizedMessage =
    typeof message === "string" && message.trim().length > 0
      ? message.trim()
      : DEFAULT_MESSAGE;

  const normalizedStatusCode =
    Number.isInteger(statusCode) &&
    statusCode >= MIN_STATUS_CODE &&
    statusCode <= MAX_STATUS_CODE
      ? statusCode
      : DEFAULT_STATUS_CODE;

  const normalizedCode =
    typeof code === "string" && code.trim().length > 0
      ? code.trim()
      : DEFAULT_CODE;

  const error = new Error(normalizedMessage);

  error.status = normalizedStatusCode;
  error.statusCode = normalizedStatusCode;
  error.code = normalizedCode;

  return error;
};

/* =========================================================
   TYPE HELPERS
========================================================= */

const isPlainObject = (value) => {
  if (value === null || typeof value !== "object") return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
};

const isObjectLike = (value) =>
  value !== null && typeof value === "object";

/* Treat `{ a: undefined }` as empty */
const isEmptyObject = (value) => {
  if (!isPlainObject(value)) return false;

  const keys = Object.keys(value);
  if (keys.length === 0) return true;

  return keys.every((key) => value[key] === undefined);
};

const isEmptyArray = (value) =>
  Array.isArray(value) && value.length === 0;

/* ✅ NEW: Missing check for numbers (NaN / Infinity) */
const isMissingNumber = (value) =>
  typeof value === "number" &&
  (!Number.isFinite(value) || Number.isNaN(value));

/* =========================================================
   UNSAFE PROPERTY CHECK
========================================================= */

const isUnsafePropertyName = (value) =>
  UNSAFE_PROPERTY_NAMES.has(String(value));

/* =========================================================
   FIELD PATH
========================================================= */

const joinFieldPath = (prefix, key) => {
  const normalizedKey = String(key);

  if (!prefix) return normalizedKey;

  if (/^\d+$/.test(normalizedKey)) {
    return `${prefix}[${normalizedKey}]`;
  }

  return `${prefix}.${normalizedKey}`;
};

/* =========================================================
   PATH NORMALIZATION
========================================================= */

const normalizePath = (path) => {
  if (typeof path !== "string") return [];

  return path
    .trim()
    .replace(/\[(\d+)\]/g, ".$1")
    .split(".")
    .map((part) => part.trim())
    .filter(Boolean);
};

/* =========================================================
   VALIDATE PATH
========================================================= */

const validatePath = (path, optionName = "path") => {
  if (typeof path !== "string") {
    throw new TypeError(
      `[validatePayload] ${optionName} must be a string.`
    );
  }

  const normalized = path.trim();

  if (!normalized) {
    throw new TypeError(
      `[validatePayload] ${optionName} must be a non-empty string.`
    );
  }

  if (normalized.length > MAX_FIELD_LENGTH) {
    throw new TypeError(
      `[validatePayload] ${optionName} cannot exceed ${MAX_FIELD_LENGTH} characters.`
    );
  }

  const parts = normalizePath(normalized);

  if (parts.length === 0) {
    throw new TypeError(
      `[validatePayload] ${optionName} is invalid.`
    );
  }

  for (const part of parts) {
    if (isUnsafePropertyName(part)) {
      throw new TypeError(
        `[validatePayload] ${optionName} contains an unsafe property name.`
      );
    }
  }

  return normalized;
};

/* =========================================================
   GET NESTED REQUEST VALUE
========================================================= */

const getNestedValue = (object, path) => {
  if (object === null || object === undefined) {
    return { exists: false, value: undefined };
  }

  const parts = normalizePath(path);

  if (parts.length === 0) {
    return { exists: false, value: undefined };
  }

  let current = object;

  for (const part of parts) {
    if (isUnsafePropertyName(part)) {
      return { exists: false, value: undefined };
    }

    if (
      current === null ||
      current === undefined ||
      (typeof current !== "object" && typeof current !== "function") ||
      !Object.prototype.hasOwnProperty.call(Object(current), part)
    ) {
      return { exists: false, value: undefined };
    }

    current = current[part];
  }

  return { exists: true, value: current };
};

/* =========================================================
   SET NESTED REQUEST VALUE
   ---------------------------------------------------------
   ✅ FIX: when an intermediate value exists but is not the
   right shape (array vs object) for the next segment, we
   overwrite it instead of silently walking into it.
========================================================= */

const setNestedValue = (object, path, value) => {
  if (object === null || typeof object !== "object") {
    throw new TypeError(
      "[validatePayload] Cannot set nested value on a non-object."
    );
  }

  const parts = normalizePath(path);

  if (parts.length === 0) {
    throw new TypeError(
      "[validatePayload] Cannot set an empty path."
    );
  }

  let current = object;

  for (let index = 0; index < parts.length - 1; index += 1) {
    const part = parts[index];

    if (isUnsafePropertyName(part)) {
      throw new TypeError(
        "[validatePayload] Unsafe property path."
      );
    }

    const nextPart = parts[index + 1];
    const nextIsIndex = /^\d+$/.test(nextPart);

    const existing = current[part];

    /* Determine required shape for this intermediate */
    const needsArray = nextIsIndex;
    const existingShapeMatches =
      (needsArray && Array.isArray(existing)) ||
      (!needsArray && isObjectLike(existing) && !Array.isArray(existing));

    if (!existingShapeMatches) {
      current[part] = needsArray ? [] : {};
    }

    current = current[part];
  }

  const finalPart = parts[parts.length - 1];

  if (isUnsafePropertyName(finalPart)) {
    throw new TypeError(
      "[validatePayload] Unsafe property path."
    );
  }

  current[finalPart] = value;
};

/* =========================================================
   NORMALIZE ERROR MESSAGE
========================================================= */

const normalizeErrorMessage = (value) => {
  if (typeof value === "string") {
    return value.trim() || DEFAULT_MESSAGE;
  }

  if (value instanceof Error) {
    return value.message?.trim() || DEFAULT_MESSAGE;
  }

  if (value && typeof value === "object") {
    if (typeof value.message === "string") {
      return value.message.trim() || DEFAULT_MESSAGE;
    }
    if (typeof value.error === "string") {
      return value.error.trim() || DEFAULT_MESSAGE;
    }
    if (typeof value.reason === "string") {
      return value.reason.trim() || DEFAULT_MESSAGE;
    }
  }

  return DEFAULT_MESSAGE;
};

/* =========================================================
   CREATE FLAT ERROR
========================================================= */

const createFlatError = (field, message, metadata = {}) => {
  const error = {
    field:
      typeof field === "string" && field.trim()
        ? field.trim()
        : "payload",
    message: normalizeErrorMessage(message),
  };

  if (metadata && typeof metadata === "object") {
    const allowedMetadata = [
      "rule",
      "type",
      "expected",
      "actual",
      "min",
      "max",
      "minItems",
      "maxItems",
      "value",
      "allowed",
      "required",
      "code",
      "statusCode",
      "path",
      "reason",
    ];

    for (const key of allowedMetadata) {
      if (Object.prototype.hasOwnProperty.call(metadata, key)) {
        error[key] = metadata[key];
      }
    }
  }

  return error;
};

/* =========================================================
   FLATTEN ERRORS
   ---------------------------------------------------------
   ✅ FIX: circular reference + depth guard.
========================================================= */

const flattenErrors = (
  errors,
  prefix = "",
  depth = 0,
  seen = null
) => {
  if (errors === null || errors === undefined) return [];

  if (depth > MAX_FLATTEN_DEPTH) {
    return [
      createFlatError(
        prefix || "payload",
        `Errors are nested too deeply (max ${MAX_FLATTEN_DEPTH} levels).`
      ),
    ];
  }

  if (typeof errors === "string") {
    return [createFlatError(prefix || "payload", errors)];
  }

  if (errors instanceof Error) {
    return [
      createFlatError(prefix || "payload", errors.message, {
        code: errors.code,
        statusCode: errors.statusCode || errors.status,
      }),
    ];
  }

  const visited = seen || new WeakSet();

  if (Array.isArray(errors)) {
    if (visited.has(errors)) {
      return [
        createFlatError(
          prefix || "payload",
          "Circular reference detected in validation errors."
        ),
      ];
    }
    visited.add(errors);

    const output = [];

    errors.forEach((item, index) => {
      if (typeof item === "string") {
        output.push(createFlatError(prefix || "payload", item));
        return;
      }

      if (item && typeof item === "object") {
        if (typeof item.message === "string" && item.field) {
          output.push(createFlatError(item.field, item.message, item));
          return;
        }

        if (item.errors !== undefined) {
          let itemPrefix = prefix;

          if (Number.isInteger(item.index)) {
            itemPrefix = prefix
              ? `${prefix}[${item.index}]`
              : `[${item.index}]`;
          } else {
            itemPrefix = prefix || `[${index}]`;
          }

          output.push(
            ...flattenErrors(item.errors, itemPrefix, depth + 1, visited)
          );
          return;
        }

        output.push(...flattenErrors(item, prefix, depth + 1, visited));
        return;
      }

      if (item !== null && item !== undefined) {
        output.push(
          createFlatError(prefix || "payload", String(item))
        );
      }
    });

    return output;
  }

  if (typeof errors === "object") {
    if (visited.has(errors)) {
      return [
        createFlatError(
          prefix || "payload",
          "Circular reference detected in validation errors."
        ),
      ];
    }
    visited.add(errors);

    const output = [];

    Object.entries(errors).forEach(([key, value]) => {
      const nextPrefix = joinFieldPath(prefix, key);

      if (
        value &&
        typeof value === "object" &&
        !Array.isArray(value) &&
        typeof value.message === "string"
      ) {
        output.push(createFlatError(nextPrefix, value.message, value));
        return;
      }

      if (typeof value === "string") {
        output.push(createFlatError(nextPrefix, value));
        return;
      }

      output.push(...flattenErrors(value, nextPrefix, depth + 1, visited));
    });

    return output;
  }

  return [createFlatError(prefix || "payload", String(errors))];
};

/* =========================================================
   NORMALIZE VALIDATOR RESULT
   ---------------------------------------------------------
   ✅ FIX: support `{ success: false, errors }` alias.
========================================================= */

const normalizeValidatorResult = (result) => {
  if (result === true) {
    return { valid: true, data: undefined, errors: {} };
  }

  if (result === false) {
    return {
      valid: false,
      data: undefined,
      errors: {
        payload: "Payload did not pass validation.",
      },
    };
  }

  if (!result || typeof result !== "object" || Array.isArray(result)) {
    return {
      valid: false,
      data: undefined,
      errors: {
        payload: "Validator returned an invalid result.",
      },
    };
  }

  /* Success alias */
  if (result.success === false) {
    return {
      valid: false,
      data: undefined,
      errors:
        result.errors || {
          payload: "Payload did not pass validation.",
        },
    };
  }

  if (result.valid === true || result.success === true) {
    let data;

    if (Object.prototype.hasOwnProperty.call(result, "normalized")) {
      data = result.normalized;
    } else if (Object.prototype.hasOwnProperty.call(result, "data")) {
      data = result.data;
    }

    return {
      valid: true,
      data,
      errors: result.errors || {},
    };
  }

  return {
    valid: false,
    data: Object.prototype.hasOwnProperty.call(result, "normalized")
      ? result.normalized
      : Object.prototype.hasOwnProperty.call(result, "data")
      ? result.data
      : undefined,
    errors:
      result.errors || {
        payload: "Payload did not pass validation.",
      },
  };
};

/* =========================================================
   GET REQUEST PAYLOAD
========================================================= */

const getPayload = (req, field) => getNestedValue(req, field);

/* =========================================================
   VALIDATE SOURCE FIELD
========================================================= */

const validateSourceField = (field) => validatePath(field, "field");

/* =========================================================
   OPTION VALIDATORS
========================================================= */

const validateMessageOption = (message) => {
  if (typeof message !== "string") {
    throw new TypeError(
      "[validatePayload] message must be a string."
    );
  }

  const normalized = message.trim();

  if (!normalized) {
    throw new TypeError(
      "[validatePayload] message must be a non-empty string."
    );
  }

  if (normalized.length < MIN_MESSAGE_LENGTH) {
    throw new TypeError(
      `[validatePayload] message must contain at least ${MIN_MESSAGE_LENGTH} character.`
    );
  }

  if (normalized.length > MAX_MESSAGE_LENGTH) {
    throw new TypeError(
      `[validatePayload] message cannot exceed ${MAX_MESSAGE_LENGTH} characters.`
    );
  }

  return normalized;
};

const validateCodeOption = (code) => {
  if (typeof code !== "string") {
    throw new TypeError(
      "[validatePayload] code must be a string."
    );
  }

  const normalized = code.trim();

  if (!normalized) {
    throw new TypeError(
      "[validatePayload] code must be a non-empty string."
    );
  }

  if (normalized.length < MIN_CODE_LENGTH) {
    throw new TypeError(
      `[validatePayload] code must contain at least ${MIN_CODE_LENGTH} character.`
    );
  }

  if (normalized.length > MAX_CODE_LENGTH) {
    throw new TypeError(
      `[validatePayload] code cannot exceed ${MAX_CODE_LENGTH} characters.`
    );
  }

  return normalized;
};

const validateStatusCodeOption = (statusCode) => {
  if (!Number.isInteger(statusCode)) {
    throw new TypeError(
      "[validatePayload] statusCode must be an integer."
    );
  }

  if (statusCode < MIN_STATUS_CODE || statusCode > MAX_STATUS_CODE) {
    throw new TypeError(
      `[validatePayload] statusCode must be between ${MIN_STATUS_CODE} and ${MAX_STATUS_CODE}.`
    );
  }

  return statusCode;
};

const validateAttachAsOption = (attachAs) => {
  if (typeof attachAs !== "string") {
    throw new TypeError(
      "[validatePayload] attachAs must be a string."
    );
  }

  const normalized = attachAs.trim();

  if (!normalized) {
    throw new TypeError(
      "[validatePayload] attachAs must be a non-empty string."
    );
  }

  if (normalized.length < MIN_ATTACH_AS_LENGTH) {
    throw new TypeError(
      `[validatePayload] attachAs must contain at least ${MIN_ATTACH_AS_LENGTH} character.`
    );
  }

  if (normalized.length > MAX_ATTACH_AS_LENGTH) {
    throw new TypeError(
      `[validatePayload] attachAs cannot exceed ${MAX_ATTACH_AS_LENGTH} characters.`
    );
  }

  if (isUnsafePropertyName(normalized)) {
    throw new TypeError(
      "[validatePayload] attachAs contains an unsafe property name."
    );
  }

  return normalized;
};

const validatePayloadTypeOption = (payloadType) => {
  if (payloadType === undefined || payloadType === null) {
    return undefined;
  }

  if (typeof payloadType !== "string") {
    throw new TypeError(
      "[validatePayload] payloadType must be a string."
    );
  }

  const normalized = payloadType.trim().toLowerCase();

  if (!SUPPORTED_PAYLOAD_TYPES.has(normalized)) {
    throw new TypeError(
      `[validatePayload] Unsupported payloadType "${payloadType}". Supported types: ${[
        ...SUPPORTED_PAYLOAD_TYPES,
      ].join(", ")}.`
    );
  }

  return normalized;
};

const validateOptionalIntegerLimit = (value, name, min, max) => {
  if (value === undefined || value === null) return undefined;

  if (!Number.isInteger(value)) {
    throw new TypeError(
      `[validatePayload] ${name} must be an integer.`
    );
  }

  if (value < min || value > max) {
    throw new TypeError(
      `[validatePayload] ${name} must be between ${min} and ${max}.`
    );
  }

  return value;
};

const validateOptionalNumberLimit = (value, name, min, max) => {
  if (value === undefined || value === null) return undefined;

  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new TypeError(
      `[validatePayload] ${name} must be a finite number.`
    );
  }

  if (value < min || value > max) {
    throw new TypeError(
      `[validatePayload] ${name} must be between ${min} and ${max}.`
    );
  }

  return value;
};

/* =========================================================
   PAYLOAD REQUIRED CHECK
   ---------------------------------------------------------
   ✅ FIX: reject NaN and Infinity as missing.
========================================================= */

const validateRequiredPayload = (
  payload,
  exists,
  field,
  required,
  allowEmpty
) => {
  if (!exists) {
    if (required) {
      return createFlatError(
        field,
        `${field} is required.`,
        { rule: "required", required: true }
      );
    }
    return null;
  }

  if (payload === null || payload === undefined) {
    if (required) {
      return createFlatError(
        field,
        `${field} is required.`,
        { rule: "required", required: true }
      );
    }

    if (!allowEmpty) {
      return createFlatError(
        field,
        `${field} cannot be empty.`,
        { rule: "required" }
      );
    }

    return null;
  }

  if (isMissingNumber(payload)) {
    return createFlatError(
      field,
      `${field} must be a finite number.`,
      { rule: "type", expected: "finite number", actual: String(payload) }
    );
  }

  if (typeof payload === "string" && payload.trim() === "") {
    if (required) {
      return createFlatError(
        field,
        `${field} is required.`,
        { rule: "required", required: true }
      );
    }

    if (!allowEmpty) {
      return createFlatError(
        field,
        `${field} cannot be empty.`,
        { rule: "required" }
      );
    }

    return null;
  }

  if (isEmptyObject(payload) && !allowEmpty) {
    return createFlatError(
      field,
      `${field} cannot be empty.`,
      { rule: "minProperties", min: 1 }
    );
  }

  if (isEmptyArray(payload) && !allowEmpty) {
    return createFlatError(
      field,
      `${field} must contain at least one item.`,
      { rule: "minItems", minItems: 1, actual: 0 }
    );
  }

  return null;
};

/* =========================================================
   PAYLOAD TYPE VALIDATION
========================================================= */

const isMulterFile = (value) => {
  if (!isObjectLike(value)) return false;

  const hasMulterShape =
    typeof value.fieldname === "string" &&
    typeof value.originalname === "string";

  if (!hasMulterShape) return false;

  return (
    Buffer.isBuffer(value.buffer) ||
    typeof value.path === "string" ||
    typeof value.destination === "string"
  );
};

const validatePayloadType = (payload, expectedType, field) => {
  if (!expectedType) return null;

  const type = String(expectedType).toLowerCase();
  let valid = true;

  switch (type) {
    case "object":
      valid = isPlainObject(payload);
      break;
    case "array":
      valid = Array.isArray(payload);
      break;
    case "string":
      valid = typeof payload === "string";
      break;
    case "number":
      valid = typeof payload === "number" && Number.isFinite(payload);
      break;
    case "integer":
      valid = Number.isInteger(payload);
      break;
    case "boolean":
      valid = typeof payload === "boolean";
      break;
    case "file":
      valid = isMulterFile(payload);
      break;
    default:
      return createFlatError(
        field,
        `Unsupported payload type "${expectedType}".`,
        { rule: "type" }
      );
  }

  if (valid) return null;

  let actual;

  if (Array.isArray(payload)) {
    actual = "array";
  } else if (payload === null) {
    actual = "null";
  } else if (isMissingNumber(payload)) {
    actual = String(payload);
  } else {
    actual = typeof payload;
  }

  return createFlatError(
    field,
    `Payload must be of type ${type}.`,
    { rule: "type", expected: type, actual }
  );
};

/* =========================================================
   PAYLOAD LIMIT VALIDATION
========================================================= */

const validatePayloadLimits = (
  payload,
  field,
  { minLength, maxLength, minItems, maxItems, min, max }
) => {
  const errors = [];

  if (typeof payload === "string") {
    const length = payload.trim().length;

    if (minLength !== undefined && length < minLength) {
      errors.push(
        createFlatError(
          field,
          `${field} must contain at least ${minLength} characters.`,
          { rule: "minLength", min: minLength, actual: length }
        )
      );
    }

    if (maxLength !== undefined && length > maxLength) {
      errors.push(
        createFlatError(
          field,
          `${field} must not exceed ${maxLength} characters.`,
          { rule: "maxLength", max: maxLength, actual: length }
        )
      );
    }
  }

  if (Array.isArray(payload)) {
    const length = payload.length;

    if (minItems !== undefined && length < minItems) {
      errors.push(
        createFlatError(
          field,
          `${field} must contain at least ${minItems} item(s).`,
          { rule: "minItems", minItems, actual: length }
        )
      );
    }

    if (maxItems !== undefined && length > maxItems) {
      errors.push(
        createFlatError(
          field,
          `${field} must not contain more than ${maxItems} item(s).`,
          { rule: "maxItems", maxItems, actual: length }
        )
      );
    }
  }

  if (typeof payload === "number" && Number.isFinite(payload)) {
    if (min !== undefined && payload < min) {
      errors.push(
        createFlatError(
          field,
          `${field} must be greater than or equal to ${min}.`,
          { rule: "min", min, actual: payload }
        )
      );
    }

    if (max !== undefined && payload > max) {
      errors.push(
        createFlatError(
          field,
          `${field} must be less than or equal to ${max}.`,
          { rule: "max", max, actual: payload }
        )
      );
    }
  }

  return errors;
};

/* =========================================================
   DUPLICATE ERRORS
   ---------------------------------------------------------
   ✅ FIX: dedupe on (field + message) only — `code` is not
   part of the key, so slightly different codes for the same
   error collapse to one entry.
========================================================= */

const deduplicateErrors = (errors) => {
  const seen = new Set();

  return errors.filter((error) => {
    const field = error?.field ?? "";
    const message = error?.message ?? "";
    const key = `${field}::${message}`;

    if (seen.has(key)) return false;

    seen.add(key);
    return true;
  });
};

/* =========================================================
   LIMIT ERROR COUNT
========================================================= */

const limitErrors = (errors, maxErrors) => {
  if (errors.length <= maxErrors) return errors;

  const kept = errors.slice(0, Math.max(0, maxErrors - 1));

  return [
    ...kept,
    createFlatError(
      "payload",
      `Validation failed with more than ${maxErrors} errors.`,
      { rule: "maxErrors", max: maxErrors }
    ),
  ];
};

/* =========================================================
   REMOVE UNKNOWN OBJECT FIELDS
========================================================= */

const stripUnknownFields = (payload, allowedFields) => {
  if (!isPlainObject(payload)) return payload;
  if (!Array.isArray(allowedFields)) return payload;

  const allowed = new Set(
    allowedFields
      .filter((field) => typeof field === "string")
      .map((field) => field.trim())
      .filter(Boolean)
  );

  const output = {};

  for (const [key, value] of Object.entries(payload)) {
    if (allowed.has(key)) {
      output[key] = value;
    }
  }

  return output;
};

/* =========================================================
   VALIDATE ALLOWED FIELDS OPTION
   ---------------------------------------------------------
   ✅ FIX: `null` is accepted as "no whitelist".
========================================================= */

const validateAllowedFieldsOption = (validator) => {
  const value = validator.allowedFields;

  if (value === undefined || value === null) return null;

  if (!Array.isArray(value)) {
    throw new TypeError(
      "[validatePayload] validator.allowedFields must be an array or null."
    );
  }

  const seen = new Set();

  for (const field of value) {
    if (typeof field !== "string") {
      throw new TypeError(
        "[validatePayload] validator.allowedFields must contain only strings."
      );
    }

    const normalized = field.trim();

    if (!normalized) {
      throw new TypeError(
        "[validatePayload] validator.allowedFields cannot contain empty fields."
      );
    }

    if (seen.has(normalized)) {
      throw new TypeError(
        `[validatePayload] Duplicate allowed field "${normalized}".`
      );
    }

    seen.add(normalized);
  }

  return [...seen];
};

/* =========================================================
   VALIDATE PAYLOAD FACTORY
========================================================= */

function validatePayload(validator, options = {}) {
  if (typeof validator !== "function") {
    throw new TypeError(
      "[validatePayload] validator must be a function."
    );
  }

  if (
    options === null ||
    typeof options !== "object" ||
    Array.isArray(options)
  ) {
    throw new TypeError(
      "[validatePayload] options must be an object."
    );
  }

  const {
    field = DEFAULT_FIELD,
    message = DEFAULT_MESSAGE,
    code = DEFAULT_CODE,
    statusCode = DEFAULT_STATUS_CODE,
    stripUnknown = false,
    attachAs = DEFAULT_ATTACH_AS,
    required = false,
    payloadType,
    allowEmpty = true,
    minLength,
    maxLength,
    minItems,
    maxItems,
    min,
    max,
    maxErrors = DEFAULT_MAX_ERRORS,
  } = options;

  const sourceField = validateSourceField(field);
  const safeMessage = validateMessageOption(message);
  const safeCode = validateCodeOption(code);
  const safeStatusCode = validateStatusCodeOption(statusCode);
  const safeAttachAs = validateAttachAsOption(attachAs);
  const safePayloadType = validatePayloadTypeOption(payloadType);

  if (typeof stripUnknown !== "boolean") {
    throw new TypeError(
      "[validatePayload] stripUnknown must be boolean."
    );
  }

  if (typeof required !== "boolean") {
    throw new TypeError(
      "[validatePayload] required must be boolean."
    );
  }

  if (typeof allowEmpty !== "boolean") {
    throw new TypeError(
      "[validatePayload] allowEmpty must be boolean."
    );
  }

  const safeMinLength = validateOptionalIntegerLimit(
    minLength,
    "minLength",
    MIN_STRING_LENGTH,
    MAX_STRING_LENGTH
  );

  const safeMaxLength = validateOptionalIntegerLimit(
    maxLength,
    "maxLength",
    MIN_STRING_LENGTH,
    MAX_STRING_LENGTH
  );

  if (
    safeMinLength !== undefined &&
    safeMaxLength !== undefined &&
    safeMinLength > safeMaxLength
  ) {
    throw new TypeError(
      "[validatePayload] minLength cannot be greater than maxLength."
    );
  }

  const safeMinItems = validateOptionalIntegerLimit(
    minItems,
    "minItems",
    MIN_ARRAY_ITEMS,
    MAX_ARRAY_ITEMS
  );

  const safeMaxItems = validateOptionalIntegerLimit(
    maxItems,
    "maxItems",
    MIN_ARRAY_ITEMS,
    MAX_ARRAY_ITEMS
  );

  if (
    safeMinItems !== undefined &&
    safeMaxItems !== undefined &&
    safeMinItems > safeMaxItems
  ) {
    throw new TypeError(
      "[validatePayload] minItems cannot be greater than maxItems."
    );
  }

  const safeMin = validateOptionalNumberLimit(
    min,
    "min",
    MIN_NUMBER_VALUE,
    MAX_NUMBER_VALUE
  );

  const safeMax = validateOptionalNumberLimit(
    max,
    "max",
    MIN_NUMBER_VALUE,
    MAX_NUMBER_VALUE
  );

  if (
    safeMin !== undefined &&
    safeMax !== undefined &&
    safeMin > safeMax
  ) {
    throw new TypeError(
      "[validatePayload] min cannot be greater than max."
    );
  }

  if (
    !Number.isInteger(maxErrors) ||
    maxErrors < 1 ||
    maxErrors > 1000
  ) {
    throw new TypeError(
      "[validatePayload] maxErrors must be an integer between 1 and 1000."
    );
  }

  const allowedFields = validateAllowedFieldsOption(validator);

  return async function validationMiddleware(req, res, next) {
    try {
      if (!req || typeof req !== "object") {
        return next(
          createError(
            "Invalid request object.",
            500,
            "INVALID_REQUEST_OBJECT"
          )
        );
      }

      const source = getPayload(req, sourceField);
      const exists = source.exists;
      const payload = source.value;

      /* REQUIRED (*) */
      const requiredError = validateRequiredPayload(
        payload,
        exists,
        sourceField,
        required,
        allowEmpty
      );

      if (requiredError) {
        const errors = [requiredError];

        if (!IS_PRODUCTION) {
          console.warn(
            "[validatePayload] Required check failed:",
            { field: sourceField, errors }
          );
        }

        req.validation = {
          valid: false,
          field: sourceField,
          validator: validator.name || "anonymous",
          errors,
        };

        return res.status(safeStatusCode).json({
          success: false,
          message: safeMessage,
          code: safeCode,
          errors,
        });
      }

      /* Optional missing field → skip */
      if (!exists && !required) {
        req.validation = {
          valid: true,
          field: sourceField,
          validator: validator.name || "anonymous",
          errors: [],
          skipped: true,
          reason: "optional field not supplied",
        };

        return next();
      }

      /* Optional null/undefined + allowEmpty → skip */
      if (
        (payload === null || payload === undefined) &&
        !required &&
        allowEmpty
      ) {
        req.validation = {
          valid: true,
          field: sourceField,
          validator: validator.name || "anonymous",
          errors: [],
          skipped: true,
          reason: "optional field is null/undefined",
        };

        return next();
      }

      /* Empty payload check (allowEmpty=false) */
      if (!allowEmpty) {
        const isEmpty =
          payload === null ||
          payload === undefined ||
          (typeof payload === "string" && payload.trim() === "") ||
          isEmptyObject(payload) ||
          isEmptyArray(payload);

        if (isEmpty) {
          const errors = [
            createFlatError(
              sourceField,
              `${sourceField} cannot be empty.`,
              { rule: "required" }
            ),
          ];

          if (!IS_PRODUCTION) {
            console.warn(
              "[validatePayload] Empty payload:",
              { field: sourceField, errors }
            );
          }

          req.validation = {
            valid: false,
            field: sourceField,
            validator: validator.name || "anonymous",
            errors,
          };

          return res.status(safeStatusCode).json({
            success: false,
            message: safeMessage,
            code: safeCode,
            errors,
          });
        }
      }

      /* PAYLOAD TYPE */
      const typeError = validatePayloadType(
        payload,
        safePayloadType,
        sourceField
      );

      if (typeError) {
        const errors = [typeError];

        if (!IS_PRODUCTION) {
          console.warn(
            "[validatePayload] Type check failed:",
            { field: sourceField, errors }
          );
        }

        req.validation = {
          valid: false,
          field: sourceField,
          validator: validator.name || "anonymous",
          errors,
        };

        return res.status(safeStatusCode).json({
          success: false,
          message: safeMessage,
          code: safeCode,
          errors,
        });
      }

      /* PAYLOAD MIN/MAX */
      const payloadLimitErrors = validatePayloadLimits(
        payload,
        sourceField,
        {
          minLength: safeMinLength,
          maxLength: safeMaxLength,
          minItems: safeMinItems,
          maxItems: safeMaxItems,
          min: safeMin,
          max: safeMax,
        }
      );

      if (payloadLimitErrors.length > 0) {
        const errors = payloadLimitErrors;

        if (!IS_PRODUCTION) {
          console.warn(
            "[validatePayload] Limit check failed:",
            { field: sourceField, errors }
          );
        }

        req.validation = {
          valid: false,
          field: sourceField,
          validator: validator.name || "anonymous",
          errors,
        };

        return res.status(safeStatusCode).json({
          success: false,
          message: safeMessage,
          code: safeCode,
          errors,
        });
      }

      /* RUN DOMAIN VALIDATOR */
      const rawResult = await validator(payload, { req, res });
      const result = normalizeValidatorResult(rawResult);

      /* VALID */
      if (result.valid === true) {
        let validatedPayload;

        if (result.data !== undefined) {
          validatedPayload = result.data;
        } else {
          validatedPayload = payload;
        }

        if (
          stripUnknown &&
          isPlainObject(validatedPayload) &&
          allowedFields
        ) {
          validatedPayload = stripUnknownFields(
            validatedPayload,
            allowedFields
          );
        }

        req[safeAttachAs] = validatedPayload;

        try {
          setNestedValue(req, sourceField, validatedPayload);
        } catch (setError) {
          if (!IS_PRODUCTION) {
            console.warn(
              "[validatePayload] Could not sync validated payload back to req:",
              { field: sourceField, error: setError.message }
            );
          }
        }

        req.validation = {
          valid: true,
          field: sourceField,
          validator: validator.name || "anonymous",
          errors: [],
        };

        return next();
      }

      /* INVALID */
      let flatErrors = deduplicateErrors(
        flattenErrors(result.errors, sourceField)
      );

      flatErrors = limitErrors(flatErrors, maxErrors);

      if (flatErrors.length === 0) {
        flatErrors = [
          createFlatError(
            sourceField,
            "Payload did not pass validation."
          ),
        ];
      }

      if (!IS_PRODUCTION) {
        console.warn(
          "[validatePayload] Domain validator failed:",
          {
            field: sourceField,
            validator: validator.name || "anonymous",
            code: safeCode,
            errors: flatErrors,
          }
        );
      }

      req.validation = {
        valid: false,
        field: sourceField,
        validator: validator.name || "anonymous",
        errors: flatErrors,
      };

      return res.status(safeStatusCode).json({
        success: false,
        message: safeMessage,
        code: safeCode,
        errors: flatErrors,
      });
    } catch (error) {
      return next(error);
    }
  };
}

/* =========================================================
   OPTIONAL HELPERS
   ---------------------------------------------------------
   ✅ FIX: `normalized` alias provided.
========================================================= */

const validationSuccess = (data) => ({
  valid: true,
  data,
  normalized: data,
  errors: {},
});

const validationFailure = (errors) => ({
  valid: false,
  data: undefined,
  normalized: undefined,
  errors: errors || {},
});

/* =========================================================
   PUBLIC API
========================================================= */

module.exports = validatePayload;

module.exports.flattenErrors = flattenErrors;
module.exports.createError = createError;
module.exports.validationSuccess = validationSuccess;
module.exports.validationFailure = validationFailure;
module.exports.isPlainObject = isPlainObject;
module.exports.isObjectLike = isObjectLike;
module.exports.isEmptyObject = isEmptyObject;
module.exports.isEmptyArray = isEmptyArray;
module.exports.isMissingNumber = isMissingNumber;
module.exports.getNestedValue = getNestedValue;
module.exports.setNestedValue = setNestedValue;
module.exports.normalizePath = normalizePath;
module.exports.isMulterFile = isMulterFile;
module.exports.deduplicateErrors = deduplicateErrors;
module.exports.limitErrors = limitErrors;
module.exports.stripUnknownFields = stripUnknownFields;
module.exports.normalizeValidatorResult = normalizeValidatorResult;

module.exports.validateSourceField = validateSourceField;
module.exports.validateMessageOption = validateMessageOption;
module.exports.validateCodeOption = validateCodeOption;
module.exports.validateStatusCodeOption = validateStatusCodeOption;
module.exports.validateAttachAsOption = validateAttachAsOption;
module.exports.validatePayloadTypeOption = validatePayloadTypeOption;

module.exports.validatePayloadType = validatePayloadType;
module.exports.validatePayloadLimits = validatePayloadLimits;
module.exports.validateRequiredPayload = validateRequiredPayload;

module.exports.LIMITS = Object.freeze({
  MIN_FIELD_LENGTH,
  MAX_FIELD_LENGTH,

  MIN_MESSAGE_LENGTH,
  MAX_MESSAGE_LENGTH,

  MIN_CODE_LENGTH,
  MAX_CODE_LENGTH,

  MIN_STATUS_CODE,
  MAX_STATUS_CODE,

  MIN_ATTACH_AS_LENGTH,
  MAX_ATTACH_AS_LENGTH,

  MIN_STRING_LENGTH,
  MAX_STRING_LENGTH,

  MIN_ARRAY_ITEMS,
  MAX_ARRAY_ITEMS,

  MIN_NUMBER_VALUE,
  MAX_NUMBER_VALUE,

  DEFAULT_MAX_ERRORS,
  MAX_FLATTEN_DEPTH,
});

module.exports.SUPPORTED_FIELDS = Object.freeze([...SUPPORTED_FIELDS]);
module.exports.SUPPORTED_PAYLOAD_TYPES = Object.freeze([
  ...SUPPORTED_PAYLOAD_TYPES,
]);