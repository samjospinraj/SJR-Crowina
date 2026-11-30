"use strict";

/* =========================================================
   SJR CROWNIA
   PRODUCT RETURN POLICY VALIDATOR

   FILE:
   src/validators/seller/product/productReturnPolicyValidator.js

   MODEL:
   src/models/seller/product/ProductReturnPolicy.js

   RESPONSIBILITY
   ---------------------------------------------------------
   • Validate a ProductReturnPolicy payload
   • Automatic required (*) validation
   • Strict boolean validation
   • Conditional required validation
     (cancellationPolicy / returnPolicy / returnConditions /
      refundMethod / returnWindow / refundProcessingTime)
   • Conditional forbidden validation
     (fields supplied while their feature is disabled)
   • Text + integer min / max validation
   • UUID v4 validation for productId
   • Unknown / protected / derived field rejection
   • Payload normalization
     (trimming, "" → null, "7" → 7, defaults applied)
   • Rule-engine / category specific required fields
   • No database or business-rule checks

   RESULT CONTRACT
   ---------------------------------------------------------
   {
     valid:         boolean,
     success:       boolean,                 // alias of valid
     errors:        [{ field, message, rule, ...meta }],
     errorsByField: { [field]: message },
     normalized:    object | null            // null when invalid
   }

   `errors` is an ARRAY, not a map, because:
     • the controller puts it straight into `details`
       next to its own [{ field, message }] entries;
     • the seller `validatePayload` middleware flattens
       arrays of { field, message } natively;
     • the route forwards it unchanged as `error.details`.

   CONTRACT NOTES
   ---------------------------------------------------------
   • `returnUntil` is NOT part of this payload. It is
     rejected with an explanatory error instead of being
     silently ignored. It is an order-scoped value that is
     computed at delivery time:

         returnUntil = deliveredAt + returnWindow days

     and stored on the order item, not on the policy.

   • `productId` is OPTIONAL here: the HTTP layer takes it
     from the route params, so the controller never sends
     it. Pass `{ requiredFields: ["productId"] }` when
     validating a full model payload (services, seeders,
     admin tools).

   • Fields belonging to a DISABLED feature are rejected:
       cancellationAvailable=false + cancellationPolicy
       returnable=false            + the four return fields
       refundAvailable=false       + refundProcessingTime
     This mirrors the controller exactly, so both layers
     agree. Pass `{ allowInactiveFields: true }` to accept
     them anyway (bulk imports / legacy rows).

   • `refundAvailable=true` does NOT require
     `returnable=true`: a refund without a return
     (e.g. damaged-on-arrival) is a valid policy. While
     `returnable=false`, `refundMethod` is forbidden, so a
     refund-only policy carries `refundProcessingTime` only.

   • `replacementAvailable=true` requires
     `returnable=true`: a replacement implies the item
     comes back first.

   • `partial: true` validates a PATCH-style payload:
     conditional rules only run for conditions whose
     controlling boolean was actually supplied, and
     `normalized` only contains supplied fields.

   • Limits are duplicated from the model ON PURPOSE.
     A validator must not import a Sequelize model.
     Keep the two files in sync.

   GAPS FIXED IN THIS FILE
   ---------------------------------------------------------
   Compared with the previous `productReturnValidator.js`:
   1. errors are returned as an array (the controller was
      emitting an object where clients expect a list);
   2. ALLOWED_FIELDS now covers every boolean field and
      `nonReturnableConditions` (previously
      `requiredFields: ["returnable"]` was rejected as an
      invalid field name);
   3. unknown, protected and derived (`returnUntil`)
      fields are rejected instead of silently ignored;
   4. `productId` is validated (UUID v4, trimmed, lowercased);
   5. conditional FORBIDDEN rules were added, so a payload
      such as `returnable=false` + `returnPolicy` text fails
      here with a 422 instead of blowing up later in the
      controller with a different error code;
   6. `options` and `requiredFields` are validated, with
      duplicate / unknown entry detection;
   7. blank optional text is normalized to null (matching
      the controller and the model setter) instead of
      raising "cannot be empty";
   8. numeric strings ("7"), booleans and floats in
      `returnWindow` now produce distinct, accurate errors;
   9. `partial` mode for PATCH / service use;
  10. logging is dev-only unless explicitly requested
      (`{ debug: true }` / `{ debug: false }`).

   ROOT-CAUSE FIXES (from the model header, re-verified)
   ---------------------------------------------------------
   • `len` is not null-safe in Sequelize, hence the model
     uses `safeLengthValidator`. This validator therefore
     skips absent values instead of failing them.
   • `notEmpty` is not used anywhere here: an absent
     required value gets "is required", never "cannot be
     empty", so error precedence matches the model.
   ========================================================= */

/* =========================================================
   LIMITS — kept in sync with ProductReturnPolicy.js
========================================================= */

const LIMITS = Object.freeze({
  CANCELLATION_POLICY: Object.freeze({ MIN: 2, MAX: 5000 }),
  RETURN_POLICY: Object.freeze({ MIN: 2, MAX: 5000 }),
  RETURN_CONDITIONS: Object.freeze({ MIN: 2, MAX: 5000 }),
  NON_RETURNABLE_CONDITIONS: Object.freeze({ MIN: 2, MAX: 5000 }),

  REFUND_METHOD: Object.freeze({ MIN: 2, MAX: 100 }),
  REFUND_PROCESSING_TIME: Object.freeze({ MIN: 2, MAX: 100 }),

  RETURN_WINDOW: Object.freeze({ MIN: 1, MAX: 365 }),

  PRODUCT_ID_LENGTH: 36,
});

/* =========================================================
   DEFAULTS — kept in sync with the model
========================================================= */

const DEFAULTS = Object.freeze({
  CANCELLATION_AVAILABLE: true,
  RETURNABLE: false,
  REPLACEMENT_AVAILABLE: false,
  REFUND_AVAILABLE: false,
});

/* =========================================================
   FIELD SETS
========================================================= */

/**
 * Required for every payload.
 *
 * Empty on purpose: every scalar field has a model default,
 * and `productId` comes from the route params in the HTTP
 * path. Use `options.requiredFields` to tighten this.
 */
const REQUIRED_FIELDS = Object.freeze([]);

/** Booleans, in model declaration order. */
const BOOLEAN_FIELDS = Object.freeze([
  "cancellationAvailable",
  "returnable",
  "replacementAvailable",
  "refundAvailable",
]);

/** Boolean fallbacks used when a field is absent (full mode). */
const BOOLEAN_DEFAULTS = Object.freeze({
  cancellationAvailable: DEFAULTS.CANCELLATION_AVAILABLE,
  returnable: DEFAULTS.RETURNABLE,
  replacementAvailable: DEFAULTS.REPLACEMENT_AVAILABLE,
  refundAvailable: DEFAULTS.REFUND_AVAILABLE,
});

/** Free-text fields and their limits. */
const TEXT_FIELD_LIMITS = Object.freeze({
  cancellationPolicy: LIMITS.CANCELLATION_POLICY,
  returnPolicy: LIMITS.RETURN_POLICY,
  returnConditions: LIMITS.RETURN_CONDITIONS,
  nonReturnableConditions: LIMITS.NON_RETURNABLE_CONDITIONS,
  refundMethod: LIMITS.REFUND_METHOD,
  refundProcessingTime: LIMITS.REFUND_PROCESSING_TIME,
});

const TEXT_FIELDS = Object.freeze(Object.keys(TEXT_FIELD_LIMITS));

/**
 * Complete payload whitelist (model field order).
 *
 * `productId` is included for service-side use; the HTTP
 * route rejects a client-supplied productId before this
 * validator runs.
 */
const ALLOWED_FIELDS = Object.freeze([
  "cancellationAvailable",
  "cancellationPolicy",
  "returnable",
  "returnWindow",
  "returnPolicy",
  "returnConditions",
  "refundMethod",
  "replacementAvailable",
  "refundAvailable",
  "nonReturnableConditions",
  "refundProcessingTime",
  "productId",
]);

/** Fast membership test for the whitelist. */
const ALLOWED_KEYS = Object.freeze(new Set(ALLOWED_FIELDS));

/** Server-owned fields — never accepted from a client. */
const PROTECTED_FIELDS = Object.freeze([
  "id",
  "returnPolicyId",
  "sellerId",
  "seller",
  "sellerInfo",
  "createdBy",
  "updatedBy",
  "createdAt",
  "updatedAt",
  "deletedAt",
]);

/**
 * Order-scoped values that look like policy fields but are
 * not. Rejected with an explanation instead of a generic
 * "unknown field" error.
 */
const DERIVED_FIELDS = Object.freeze(["returnUntil"]);

/** Canonical error / normalization order. */
const FIELD_ORDER = Object.freeze([
  "payload",
  "options",
  "requiredFields",
  "productId",
  "cancellationAvailable",
  "cancellationPolicy",
  "returnable",
  "returnWindow",
  "returnPolicy",
  "returnConditions",
  "refundMethod",
  "replacementAvailable",
  "refundAvailable",
  "nonReturnableConditions",
  "refundProcessingTime",
]);

/* =========================================================
   CONDITIONAL RULES
   ---------------------------------------------------------
   Single source of truth for every cross-field rule.
========================================================= */

/** flag === true  =>  the listed fields are required. */
const CONDITIONAL_REQUIRED_BY_FLAG = Object.freeze({
  cancellationAvailable: Object.freeze(["cancellationPolicy"]),
  returnable: Object.freeze([
    "returnWindow",
    "returnPolicy",
    "returnConditions",
    "refundMethod",
  ]),
  refundAvailable: Object.freeze(["refundProcessingTime"]),
});

/** flag === false  =>  the listed fields must be absent/blank. */
const CONDITIONAL_FORBIDDEN_BY_FLAG = Object.freeze({
  cancellationAvailable: Object.freeze(["cancellationPolicy"]),
  returnable: Object.freeze([
    "returnWindow",
    "returnPolicy",
    "returnConditions",
    "refundMethod",
  ]),
  refundAvailable: Object.freeze(["refundProcessingTime"]),
});

/** Flat list of every conditionally required field. */
const CONDITIONAL_REQUIRED_FIELDS = Object.freeze([
  ...new Set(
    Object.values(CONDITIONAL_REQUIRED_BY_FLAG).flat()
  ),
]);

/** Flat list of every conditionally forbidden field. */
const CONDITIONAL_FORBIDDEN_FIELDS = Object.freeze([
  ...new Set(
    Object.values(CONDITIONAL_FORBIDDEN_BY_FLAG).flat()
  ),
]);

/* =========================================================
   REGEX
========================================================= */

const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Digits only, optional sign (range check happens later). */
const INTEGER_STRING_REGEX = /^-?\d+$/;

/* =========================================================
   LOGGING
========================================================= */

const IS_PRODUCTION = process.env.NODE_ENV === "production";

/**
 * Logging is opt-in in production and opt-out in
 * development, so per-request log noise can be disabled
 * without touching the callers.
 */
const isLoggingEnabled = (options) => {
  if (!isPlainObject(options)) {
    return !IS_PRODUCTION;
  }

  if (options.debug === true) {
    return true;
  }

  if (options.debug === false) {
    return false;
  }

  return !IS_PRODUCTION;
};

const logStart = (payload, options = {}) => {
  if (!isLoggingEnabled(options)) {
    return;
  }

  console.log(
    "\n╔══════════════════════════════════════════════════════╗"
  );
  console.log(
    "║  SJR CROWNIA — PRODUCT RETURN POLICY VALIDATOR       ║"
  );
  console.log(
    "╚══════════════════════════════════════════════════════╝"
  );

  console.log(
    "► REQUIRED (*) FIELDS :",
    REQUIRED_FIELDS.length > 0 ? REQUIRED_FIELDS.join(", ") : "none"
  );
  console.log(
    "► CONDITIONAL FIELDS  :",
    CONDITIONAL_REQUIRED_FIELDS.join(", ")
  );
  console.log(
    "► MODE                :",
    options.partial === true ? "partial" : "full"
  );
  console.log(
    "► INCOMING KEYS       :",
    isPlainObject(payload) ? Object.keys(payload).join(", ") : "INVALID"
  );
  console.log(
    "──────────────────────────────────────────────────────"
  );
};

const logResult = (result, options = {}) => {
  if (!isLoggingEnabled(options)) {
    return;
  }

  if (result.valid) {
    console.log("► RESULT              : ✅ PASS");
  } else {
    console.log("► RESULT              : ❌ FAIL");

    result.errors.forEach((error, index) => {
      console.log(
        `   ${index + 1}. [${error.field}] → ${error.message}`
      );
    });
  }

  console.log(
    "══════════════════════════════════════════════════════\n"
  );
};

/* =========================================================
   HELPERS — types
========================================================= */

/**
 * Plain object check.
 *
 * Rejects arrays, Dates, Sequelize model instances and any
 * other class instance. A `null` prototype is accepted.
 */
const isPlainObject = (value) => {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);

  return prototype === Object.prototype || prototype === null;
};

const hasOwn = (object, key) =>
  Object.prototype.hasOwnProperty.call(object, key);

/**
 * Provided check.
 *
 * undefined / null  → not provided
 * ""                →  provided (then treated as blank)
 * false / 0         →  provided
 */
const isProvided = (value) => value !== undefined && value !== null;

/**
 * "Has a usable value" check used by required and forbidden
 * rules.
 *
 * undefined / null / "" / "   " → false
 * false / 0 / NaN               → true (type errors are
 *                                 reported by the type
 *                                 validators, not here)
 */
const hasValue = (value) => {
  if (!isProvided(value)) {
    return false;
  }

  if (typeof value === "string") {
    return value.trim().length > 0;
  }

  return true;
};

/**
 * Optional text normalizer.
 *
 * Blank string → null. Non-strings pass through unchanged so
 * the caller can report a proper type error.
 */
const normalizeOptionalText = (value) => {
  if (!isProvided(value)) {
    return null;
  }

  if (typeof value !== "string") {
    return value;
  }

  const text = value.trim();

  return text.length > 0 ? text : null;
};

/**
 * UUID normalizer: trim + lowercase.
 */
const normalizeUuid = (value) => {
  if (typeof value !== "string") {
    return value;
  }

  return value.trim().toLowerCase();
};

const isValidUuidV4 = (value) =>
  typeof value === "string" && UUID_V4_REGEX.test(value.trim());

/* =========================================================
   HELPERS — error collection
========================================================= */

/**
 * Register the first error for a field.
 *
 * First-wins keeps the most specific message: a missing
 * required field never gets a noisy "must be a string"
 * follow-up, and the array has at most one entry per field.
 */
const addError = (errors, field, message, meta = {}) => {
  if (errors.has(field)) {
    return;
  }

  errors.set(field, {
    field,
    message,
    rule: meta.rule || "invalid",
    ...meta,
  });
};

/** Convert the error Map into a stable, ordered array. */
const toErrorArray = (errors) => {
  const output = [];
  const emitted = new Set();

  for (const field of FIELD_ORDER) {
    if (errors.has(field)) {
      output.push(errors.get(field));
      emitted.add(field);
    }
  }

  for (const [field, error] of errors) {
    if (!emitted.has(field)) {
      output.push(error);
    }
  }

  return output;
};

/** Backwards-friendly `{ field: message }` view. */
const toErrorObject = (errors) => {
  const output = {};

  for (const [field, error] of errors) {
    output[field] = error.message;
  }

  return output;
};

/* =========================================================
   HELPERS — value validators
========================================================= */

/**
 * Validate an optional/required text field.
 *
 * Returns the trimmed string, or null when the field is
 * absent / blank. Errors are pushed into `errors`.
 *
 * A blank OPTIONAL value is accepted and normalized to null,
 * matching both the controller and the model setter
 * (`""` → `null`).
 */
const validateStringValue = (
  value,
  field,
  limits,
  errors,
  options = {}
) => {
  const { required = false, requiredMessage = null } = options;

  if (!isProvided(value)) {
    if (required) {
      addError(errors, field, requiredMessage || `${field} is required.`, {
        rule: "required",
        required: true,
      });
    }

    return null;
  }

  if (typeof value !== "string") {
    addError(errors, field, `${field} must be a string.`, {
      rule: "type",
    });

    return null;
  }

  const text = value.trim();

  if (text.length === 0) {
    if (required) {
      addError(errors, field, requiredMessage || `${field} is required.`, {
        rule: "required",
        required: true,
      });
    }

    return null;
  }

  if (text.length < limits.MIN) {
    addError(
      errors,
      field,
      `${field} must be at least ${limits.MIN} characters.`,
      { rule: "minLength", min: limits.MIN }
    );

    return null;
  }

  if (text.length > limits.MAX) {
    addError(
      errors,
      field,
      `${field} must not exceed ${limits.MAX} characters.`,
      { rule: "maxLength", max: limits.MAX }
    );

    return null;
  }

  return text;
};

/**
 * Validate an optional/required whole number.
 *
 * Accepts:
 *   • integers
 *   • numeric strings such as "7"
 *   • "" / "   " as "not provided" (the model setter does
 *     the same, which is why the previous validator's
 *     `Number("") === 0` bug is impossible here)
 *
 * Rejects: booleans, floats, "7.5", "0x7", "1e3", NaN,
 * unsafe integers, and values outside [MIN, MAX].
 */
const validateIntegerValue = (
  value,
  field,
  limits,
  errors,
  options = {}
) => {
  const { required = false, requiredMessage = null } = options;

  const blank =
    value === undefined ||
    value === null ||
    (typeof value === "string" && value.trim() === "");

  if (blank) {
    if (required) {
      addError(errors, field, requiredMessage || `${field} is required.`, {
        rule: "required",
        required: true,
      });
    }

    return null;
  }

  if (typeof value === "boolean") {
    addError(errors, field, `${field} must be a whole number.`, {
      rule: "type",
    });

    return null;
  }

  let number;

  if (typeof value === "number") {
    number = value;
  } else if (typeof value === "string") {
    const text = value.trim();

    if (!INTEGER_STRING_REGEX.test(text)) {
      addError(errors, field, `${field} must be a whole number.`, {
        rule: "type",
      });

      return null;
    }

    number = Number(text);
  } else {
    addError(errors, field, `${field} must be a whole number.`, {
      rule: "type",
    });

    return null;
  }

  if (
    !Number.isFinite(number) ||
    !Number.isInteger(number) ||
    !Number.isSafeInteger(number)
  ) {
    addError(errors, field, `${field} must be a whole number.`, {
      rule: "type",
    });

    return null;
  }

  if (number < limits.MIN) {
    addError(errors, field, `${field} must be at least ${limits.MIN}.`, {
      rule: "min",
      min: limits.MIN,
    });

    return null;
  }

  if (number > limits.MAX) {
    addError(
      errors,
      field,
      `${field} must not exceed ${limits.MAX}.`,
      { rule: "max", max: limits.MAX }
    );

    return null;
  }

  return number;
};

/* =========================================================
   HELPERS — boolean state
========================================================= */

/**
 * Resolve the four booleans once.
 *
 * `supplied` distinguishes "absent" from "explicitly false",
 * `invalid` marks type errors so cross-field rules do not
 * cascade off a bad value.
 */
const buildBooleanState = (payload, errors, partial) => {
  const state = {};

  for (const field of BOOLEAN_FIELDS) {
    const supplied = hasOwn(payload, field) && isProvided(payload[field]);

    if (!supplied) {
      state[field] = {
        supplied: false,
        invalid: false,
        value: partial ? undefined : BOOLEAN_DEFAULTS[field],
      };

      continue;
    }

    if (typeof payload[field] !== "boolean") {
      addError(errors, field, `${field} must be true or false.`, {
        rule: "type",
      });

      state[field] = { supplied: true, invalid: true, value: undefined };

      continue;
    }

    state[field] = {
      supplied: true,
      invalid: false,
      value: payload[field],
    };
  }

  return state;
};

/**
 * Effective boolean for rule evaluation.
 *
 * undefined => "cannot judge" (invalid type, or absent in
 * partial mode) and every rule that depends on it skips.
 */
const effectiveBoolean = (state, field, partial) => {
  const entry = state[field];

  if (!entry || entry.invalid) {
    return undefined;
  }

  if (entry.supplied) {
    return entry.value;
  }

  return partial ? undefined : BOOLEAN_DEFAULTS[field];
};

/* =========================================================
   HELPERS — field name validation
========================================================= */

/**
 * Reject protected / derived / unknown keys.
 */
const validateFieldNames = (payload, errors) => {
  for (const key of Object.keys(payload)) {
    if (DERIVED_FIELDS.includes(key)) {
      addError(
        errors,
        key,
        `"${key}" is not accepted: it is computed at order ` +
          "delivery (returnUntil = deliveredAt + returnWindow " +
          "days) and stored on the order item, not on the " +
          "product return policy.",
        { rule: "unsupported" }
      );

      continue;
    }

    if (PROTECTED_FIELDS.includes(key)) {
      addError(
        errors,
        key,
        `Protected field "${key}" cannot be supplied by the client.`,
        { rule: "protected" }
      );

      continue;
    }

    if (!ALLOWED_KEYS.has(key)) {
      addError(
        errors,
        key,
        `Unknown return policy field "${key}". Allowed fields: ` +
          `${ALLOWED_FIELDS.join(", ")}.`,
        { rule: "unsupported" }
      );
    }
  }
};

/* =========================================================
   HELPERS — productId
========================================================= */

/**
 * Validate an optional productId.
 *
 * Returns the normalized UUID, or undefined when absent.
 */
const validateProductIdField = (payload, errors) => {
  const raw = payload.productId;

  const blank =
    !hasOwn(payload, "productId") ||
    raw === undefined ||
    raw === null ||
    (typeof raw === "string" && raw.trim() === "");

  if (blank) {
    return undefined;
  }

  if (typeof raw !== "string") {
    addError(errors, "productId", "productId must be a string.", {
      rule: "type",
    });

    return undefined;
  }

  const productId = normalizeUuid(raw);

  if (productId.length !== LIMITS.PRODUCT_ID_LENGTH) {
    addError(
      errors,
      "productId",
      `productId must contain exactly ${LIMITS.PRODUCT_ID_LENGTH} characters.`,
      { rule: "length", min: LIMITS.PRODUCT_ID_LENGTH, max: LIMITS.PRODUCT_ID_LENGTH }
    );

    return undefined;
  }

  if (!isValidUuidV4(productId)) {
    addError(errors, "productId", "productId must be a valid UUID v4.", {
      rule: "format",
    });

    return undefined;
  }

  return productId;
};

/* =========================================================
   HELPERS — configured required fields
========================================================= */

/**
 * Validate `options.requiredFields`.
 *
 * Returns the accepted field names. Bad entries are reported
 * on `requiredFields` instead of throwing, so callers always
 * receive the same result shape.
 */
const validateRequiredFieldsConfiguration = (requiredFields, errors) => {
  if (requiredFields === undefined || requiredFields === null) {
    return [];
  }

  if (!Array.isArray(requiredFields)) {
    addError(errors, "requiredFields", "requiredFields must be an array.", {
      rule: "type",
    });

    return [];
  }

  const accepted = [];
  const seen = new Set();

  for (const field of requiredFields) {
    if (typeof field !== "string") {
      addError(
        errors,
        "requiredFields",
        "Every requiredFields entry must be text.",
        { rule: "type" }
      );

      continue;
    }

    const name = field.trim();

    if (name.length === 0) {
      addError(
        errors,
        "requiredFields",
        "requiredFields cannot contain an empty field name.",
        { rule: "type" }
      );

      continue;
    }

    if (!ALLOWED_KEYS.has(name)) {
      addError(
        errors,
        "requiredFields",
        `Invalid required return-policy field "${name}".`,
        { rule: "unsupported" }
      );

      continue;
    }

    if (seen.has(name)) {
      addError(
        errors,
        "requiredFields",
        `Duplicate required return-policy field "${name}".`,
        { rule: "duplicate" }
      );

      continue;
    }

    seen.add(name);
    accepted.push(name);
  }

  return accepted;
};

/* =========================================================
   OPTIONS
========================================================= */

const BOOLEAN_OPTIONS = Object.freeze([
  "partial",
  "allowInactiveFields",
  "debug",
]);

/**
 * Validate the options object and return safe values.
 */
const resolveOptions = (options, errors) => {
  const resolved = {
    partial: false,
    allowInactiveFields: false,
    debug: undefined,
    requiredFields: [],
  };

  if (options === undefined || options === null) {
    return resolved;
  }

  if (!isPlainObject(options)) {
    addError(errors, "options", "Validator options must be an object.", {
      rule: "type",
    });

    return resolved;
  }

  for (const name of BOOLEAN_OPTIONS) {
    const value = options[name];

    if (value === undefined) {
      continue;
    }

    if (typeof value !== "boolean") {
      addError(errors, "options", `options.${name} must be true or false.`, {
        rule: "type",
      });

      continue;
    }

    resolved[name] = value;
  }

  return resolved;
};

/* =========================================================
   RESULT BUILDER
========================================================= */

const buildResult = (errors, normalized, options) => {
  const valid = errors.size === 0;

  const result = {
    valid,
    success: valid,
    errors: toErrorArray(errors),
    errorsByField: toErrorObject(errors),
    normalized: valid ? normalized : null,
  };

  logResult(result, options);

  return result;
};

/* =========================================================
   MAIN VALIDATOR
========================================================= */

const validateReturnPolicyPayload = (payload = {}, options = {}) => {
  const errors = new Map();

  /* =====================================================
     PAYLOAD
  ===================================================== */

  if (!isPlainObject(payload)) {
    addError(
      errors,
      "payload",
      "Return policy payload must be a plain object.",
      { rule: "type" }
    );

    return buildResult(errors, null, options);
  }

  /* =====================================================
     OPTIONS
  ===================================================== */

  const settings = resolveOptions(options, errors);

  const { partial, allowInactiveFields } = settings;

  logStart(payload, settings);

  /* =====================================================
     CONFIGURED REQUIRED FIELDS
  ===================================================== */

  const configuredRequiredFields =
    validateRequiredFieldsConfiguration(
      isPlainObject(options) ? options.requiredFields : undefined,
      errors
    );

  /* =====================================================
     FIELD NAMES
  ===================================================== */

  validateFieldNames(payload, errors);

  /* =====================================================
     BOOLEAN TYPES
  ===================================================== */

  const state = buildBooleanState(payload, errors, partial);

  /* =====================================================
     CONDITIONAL REQUIRED
     -----------------------------------------------------
     Only runs when the controlling flag is a valid
     boolean and true. Flags default from the model in
     full mode, so `{}` still requires
     `cancellationPolicy` (cancellationAvailable: true).
  ===================================================== */

  for (const [flag, fields] of Object.entries(
    CONDITIONAL_REQUIRED_BY_FLAG
  )) {
    if (effectiveBoolean(state, flag, partial) !== true) {
      continue;
    }

    for (const field of fields) {
      if (!hasValue(payload[field])) {
        addError(
          errors,
          field,
          `${field} is required when ${flag} is true.`,
          { rule: "required", required: true }
        );
      }
    }
  }

  /* =====================================================
     CONDITIONAL FORBIDDEN
     -----------------------------------------------------
     Mirrors the controller: a field that belongs to a
     disabled feature must be absent or blank.
  ===================================================== */

  if (!allowInactiveFields) {
    for (const [flag, fields] of Object.entries(
      CONDITIONAL_FORBIDDEN_BY_FLAG
    )) {
      if (effectiveBoolean(state, flag, partial) !== false) {
        continue;
      }

      for (const field of fields) {
        if (hasValue(payload[field])) {
          addError(
            errors,
            field,
            `${field} must not be provided when ${flag} is false.`,
            { rule: "forbidden" }
          );
        }
      }
    }
  }

  /* =====================================================
     TEXT FIELDS
  ===================================================== */

  const cancellationPolicy = validateStringValue(
    payload.cancellationPolicy,
    "cancellationPolicy",
    TEXT_FIELD_LIMITS.cancellationPolicy,
    errors,
    {
      required:
        effectiveBoolean(state, "cancellationAvailable", partial) === true,
      requiredMessage:
        "cancellationPolicy is required when cancellationAvailable is true.",
    }
  );

  const returnPolicy = validateStringValue(
    payload.returnPolicy,
    "returnPolicy",
    TEXT_FIELD_LIMITS.returnPolicy,
    errors,
    {
      required: effectiveBoolean(state, "returnable", partial) === true,
      requiredMessage: "returnPolicy is required when returnable is true.",
    }
  );

  const returnConditions = validateStringValue(
    payload.returnConditions,
    "returnConditions",
    TEXT_FIELD_LIMITS.returnConditions,
    errors,
    {
      required: effectiveBoolean(state, "returnable", partial) === true,
      requiredMessage: "returnConditions is required when returnable is true.",
    }
  );

  const refundMethod = validateStringValue(
    payload.refundMethod,
    "refundMethod",
    TEXT_FIELD_LIMITS.refundMethod,
    errors,
    {
      required: effectiveBoolean(state, "returnable", partial) === true,
      requiredMessage: "refundMethod is required when returnable is true.",
    }
  );

  const nonReturnableConditions = validateStringValue(
    payload.nonReturnableConditions,
    "nonReturnableConditions",
    TEXT_FIELD_LIMITS.nonReturnableConditions,
    errors
  );

  const refundProcessingTime = validateStringValue(
    payload.refundProcessingTime,
    "refundProcessingTime",
    TEXT_FIELD_LIMITS.refundProcessingTime,
    errors,
    {
      required: effectiveBoolean(state, "refundAvailable", partial) === true,
      requiredMessage:
        "refundProcessingTime is required when refundAvailable is true.",
    }
  );

  /* =====================================================
     RETURN WINDOW
     -----------------------------------------------------
     SINGLE source of truth for the return period, in days.
     `returnUntil` is derived from it at delivery time.
  ===================================================== */

  const returnWindow = validateIntegerValue(
    payload.returnWindow,
    "returnWindow",
    LIMITS.RETURN_WINDOW,
    errors,
    {
      required: effectiveBoolean(state, "returnable", partial) === true,
      requiredMessage: "returnWindow is required when returnable is true.",
    }
  );

  /* =====================================================
     CROSS-FIELD
     -----------------------------------------------------
     replacementAvailable => returnable. A replacement
     implies the item is returned first.
  ===================================================== */

  if (
    effectiveBoolean(state, "replacementAvailable", partial) === true &&
    effectiveBoolean(state, "returnable", partial) === false
  ) {
    addError(
      errors,
      "replacementAvailable",
      "replacementAvailable can be true only when returnable is true.",
      { rule: "conflict" }
    );
  }

  /* =====================================================
     CONFIGURED REQUIRED FIELDS
     -----------------------------------------------------
     Applies after the field validators so an already
     reported error is not duplicated.
  ===================================================== */

  for (const field of configuredRequiredFields) {
    if (!hasValue(payload[field])) {
      addError(errors, field, `${field} is required.`, {
        rule: "required",
        required: true,
      });
    }
  }

  /* =====================================================
     PRODUCT ID
  ===================================================== */

  const productId = validateProductIdField(payload, errors);

  /* =====================================================
     NORMALIZED RESULT
     -----------------------------------------------------
     Built only when the payload is valid. Full mode
     always returns every policy field (null when absent),
     matching the controller's shape. Partial mode returns
     only the fields that were supplied.
  ===================================================== */

  let normalized = null;

  if (errors.size === 0) {
    normalized = {};

    /*
     * In partial mode only the fields the caller actually
     * sent are echoed back. A supplied blank/null field is
     * kept as null (that is how a PATCH clears a value),
     * but an absent field is omitted entirely.
     */
    const assign = (field, value) => {
      if (partial && !hasOwn(payload, field)) {
        return;
      }

      normalized[field] = value === undefined ? null : value;
    };

    assign(
      "cancellationAvailable",
      effectiveBoolean(state, "cancellationAvailable", partial)
    );
    assign("cancellationPolicy", cancellationPolicy);
    assign("returnable", effectiveBoolean(state, "returnable", partial));
    assign("returnWindow", returnWindow);
    assign("returnPolicy", returnPolicy);
    assign("returnConditions", returnConditions);
    assign("refundMethod", refundMethod);
    assign(
      "replacementAvailable",
      effectiveBoolean(state, "replacementAvailable", partial)
    );
    assign("refundAvailable", effectiveBoolean(state, "refundAvailable", partial));
    assign("nonReturnableConditions", nonReturnableConditions);
    assign("refundProcessingTime", refundProcessingTime);

    if (productId !== undefined) {
      normalized.productId = productId;
    }
  }

  return buildResult(errors, normalized, settings);
};

/* =========================================================
   COMPATIBILITY HELPERS
   ---------------------------------------------------------
   Kept from the previous validator so existing (non-HTTP)
   callers that imported them keep working. They operate on
   a plain `{ field: message }` object.
========================================================= */

/**
 * @deprecated use `validateStringValue`.
 */
const validateTextField = (
  value,
  field,
  min,
  max,
  errors,
  required = false,
  requiredMessage = null
) => {
  const collected = new Map();

  const text = validateStringValue(
    value,
    field,
    { MIN: min, MAX: max },
    collected,
    { required, requiredMessage }
  );

  for (const error of collected.values()) {
    if (!hasOwn(errors, field)) {
      errors[field] = error.message;
    }
  }

  return text;
};

/**
 * @deprecated use `validateIntegerValue`.
 */
const validateInteger = (value, field, min, max, errors) => {
  const collected = new Map();

  const number = validateIntegerValue(
    value,
    field,
    { MIN: min, MAX: max },
    collected
  );

  for (const error of collected.values()) {
    if (!hasOwn(errors, field)) {
      errors[field] = error.message;
    }
  }

  return number;
};

/**
 * @deprecated use `effectiveBoolean` / `buildBooleanState`.
 */
const validateBooleanField = (value, field, errors) => {
  if (!isProvided(value)) {
    return;
  }

  if (typeof value !== "boolean") {
    errors[field] = `${field} must be true or false.`;
  }
};

/**
 * @deprecated use `hasValue` directly.
 */
const validateRequiredField = (payload, field, errors, message = null) => {
  if (!hasValue(payload[field])) {
    errors[field] = message || `${field} is required.`;
    return false;
  }

  return true;
};

/* =========================================================
   EXPORTS
========================================================= */

const validateReturnPayload = validateReturnPolicyPayload;

/*
 * Allow the shared `validatePayload` middleware factory to
 * read the whitelist from the validator function itself.
 */
validateReturnPolicyPayload.allowedFields = ALLOWED_FIELDS;

module.exports = {
  /* -----------------------------------------------------
     MAIN VALIDATORS
     `validateReturnPolicyPayload` is canonical;
     `validateReturnPayload` is the legacy name used by
     productReturnPolicyRoutes / productReturnPolicyController.
  ----------------------------------------------------- */

  validateReturnPolicyPayload,
  validateReturnPayload,

  /* -----------------------------------------------------
     CONTRACT — fields, defaults, limits
  ----------------------------------------------------- */

  REQUIRED_FIELDS,
  CONDITIONAL_REQUIRED_BY_FLAG,
  CONDITIONAL_FORBIDDEN_BY_FLAG,
  CONDITIONAL_REQUIRED_FIELDS,
  CONDITIONAL_FORBIDDEN_FIELDS,

  ALLOWED_FIELDS,
  ALLOWED_KEYS,
  PROTECTED_FIELDS,
  DERIVED_FIELDS,
  FIELD_ORDER,

  BOOLEAN_FIELDS,
  BOOLEAN_DEFAULTS,
  TEXT_FIELDS,
  TEXT_FIELD_LIMITS,

  LIMITS,
  DEFAULTS,

  UUID_V4_REGEX,
  INTEGER_STRING_REGEX,

  /* -----------------------------------------------------
     HELPERS — types
  ----------------------------------------------------- */

  isPlainObject,
  hasOwn,
  isProvided,
  hasValue,
  normalizeOptionalText,
  normalizeUuid,
  isValidUuidV4,

  /* -----------------------------------------------------
     HELPERS — error collection
  ----------------------------------------------------- */

  addError,
  toErrorArray,
  toErrorObject,

  /* -----------------------------------------------------
     FIELD VALIDATORS
  ----------------------------------------------------- */

  validateStringValue,
  validateIntegerValue,
  validateProductIdField,
  validateFieldNames,
  validateRequiredFieldsConfiguration,
  resolveOptions,

  /* -----------------------------------------------------
     COMPATIBILITY (see notes above)
  ----------------------------------------------------- */

  validateTextField,
  validateInteger,
  validateBooleanField,
  validateRequiredField,

  /* -----------------------------------------------------
     LOGGING
  ----------------------------------------------------- */

  logStart,
  logResult,
  isLoggingEnabled,
};
