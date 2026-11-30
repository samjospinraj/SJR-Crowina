"use strict";

/* =========================================================
   SJR CROWNIA
   PRODUCT SPECIFICATION VALIDATOR

   FILE:
   validators/product/productSpecificationValidator.js

   RESPONSIBILITY
   ---------------------------------------------------------
   • Validate specification payload
   • Required (*) field validation
   • Automatic type validation
   • Min / max validation
   • UUID v4 validation
   • Integer validation
   • Array validation
   • Maximum specification count validation
   • Duplicate (group + key) validation
   • Optional category-specific required fields
   • Payload normalization

   ALIGNED WITH:
   ---------------------------------------------------------
   src/models/seller/product/ProductSpecification.js

   CONTRACT
   ---------------------------------------------------------
   Required per specification:
     key *
     value *

   Optional per specification:
     group      (default: null)
     sortOrder  (default: 0)

   Server-controlled (NEVER client-supplied):
     id
     productId
     sellerId
     createdAt
     updatedAt
========================================================= */


/* =========================================================
   REQUIRED FIELDS (*)
========================================================= */

const REQUIRED_FIELDS = [
    "key",
    "value",
];


/* =========================================================
   DEFAULTS
========================================================= */

const DEFAULTS = {
    sortOrder: 0,
    group: null,
};


/* =========================================================
   ALLOWED FIELDS
========================================================= */

const ALLOWED_FIELDS = [
    "group",
    "key",
    "value",
    "sortOrder",
];


/* =========================================================
   FORBIDDEN CLIENT-CONTROLLED FIELDS
========================================================= */

const FORBIDDEN_FIELDS = [
    "id",
    "specificationId",
    "productId",
    "sellerId",
    "createdAt",
    "updatedAt",
    "deletedAt",
    "createdBy",
    "updatedBy",
];


/* =========================================================
   LIMITS
========================================================= */

const LIMITS = {
    GROUP_MIN: 2,
    GROUP_MAX: 100,

    KEY_MIN: 2,
    KEY_MAX: 120,

    VALUE_MIN: 1,
    VALUE_MAX: 5000,

    SORT_ORDER_MIN: 0,
    SORT_ORDER_MAX: 1000,

    MAX_SPECIFICATIONS: 100,

    UUID_LENGTH: 36,
};


/* =========================================================
   UUID V4 REGEX
========================================================= */

const UUID_V4_REGEX =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;


/* =========================================================
   ERROR MESSAGES
========================================================= */

const ERROR_MESSAGES = {
    INVALID_OBJECT: "Specification must be an object.",

    PRODUCT_ID_REQUIRED: "productId is required.",
    PRODUCT_ID_INVALID: "productId must be a valid UUID v4.",

    KEY_REQUIRED: "key is required.",
    VALUE_REQUIRED: "value is required.",

    INVALID_REQUIRED_FIELDS: "requiredFields must be an array.",
    INVALID_REQUIRED_FIELD_NAME:
        "requiredFields must contain only non-empty strings.",
    DUPLICATE_REQUIRED_FIELD:
        "requiredFields cannot contain duplicate fields.",

    SPECIFICATIONS_ARRAY: "Specifications must be an array.",
    MAX_SPECIFICATIONS: "Maximum 100 specifications are allowed.",
};


/* =========================================================
   HELPERS
========================================================= */

/**
 * ✅ Strict plain-object check (rejects class instances).
 */
const isPlainObject = (value) => {
    if (value === null || typeof value !== "object") return false;
    if (Array.isArray(value)) return false;

    const proto = Object.getPrototypeOf(value);
    return proto === Object.prototype || proto === null;
};


/**
 * undefined / null / blank string = missing.
 *
 * 0     → valid
 * false → valid
 */
const isProvided = (value) => {
    return (
        value !== undefined &&
        value !== null &&
        !(typeof value === "string" && value.trim() === "")
    );
};


/**
 * Does payload have a non-blank value for `field`?
 */
const hasValue = (payload, field) => {
    return (
        isPlainObject(payload) &&
        Object.prototype.hasOwnProperty.call(payload, field) &&
        isProvided(payload[field])
    );
};


const isNonEmptyString = (value) =>
    typeof value === "string" && value.trim().length > 0;


const isValidUUID = (value) => {
    if (typeof value !== "string") return false;

    const normalized = value.trim();

    return (
        normalized.length === LIMITS.UUID_LENGTH &&
        UUID_V4_REGEX.test(normalized)
    );
};


const isValidInteger = (value, min, max) => {
    return (
        typeof value === "number" &&
        Number.isFinite(value) &&
        Number.isInteger(value) &&
        value >= min &&
        value <= max
    );
};


const normalizeString = (value) => {
    if (typeof value !== "string") return value;
    return value.trim();
};


/* =========================================================
   REQUIRED FIELD VALIDATION
========================================================= */

const validateRequiredField = (payload, field, errors, message) => {
    if (!hasValue(payload, field)) {
        errors[field] = message || `${field} is required.`;
        return false;
    }
    return true;
};


/* =========================================================
   OPTIONAL STRING FIELD VALIDATION
========================================================= */

const validateStringField = (
    payload,
    field,
    errors,
    normalized,
    min,
    max
) => {
    if (!hasValue(payload, field)) {
        normalized[field] = null;
        return true;
    }

    if (typeof payload[field] !== "string") {
        errors[field] = `${field} must be text.`;
        return false;
    }

    const value = normalizeString(payload[field]);

    if (value.length < min || value.length > max) {
        errors[field] =
            `${field} must be between ${min} and ${max} characters.`;
        return false;
    }

    normalized[field] = value;
    return true;
};


/* =========================================================
   REQUIRED STRING FIELD VALIDATION
========================================================= */

const validateRequiredStringField = (
    payload,
    field,
    errors,
    normalized,
    min,
    max
) => {
    if (!hasValue(payload, field)) {
        errors[field] = `${field} is required.`;
        return false;
    }

    if (typeof payload[field] !== "string") {
        errors[field] = `${field} must be text.`;
        return false;
    }

    const value = normalizeString(payload[field]);

    if (value.length < min || value.length > max) {
        errors[field] =
            `${field} must be between ${min} and ${max} characters.`;
        return false;
    }

    normalized[field] = value;
    return true;
};


/* =========================================================
   INTEGER FIELD VALIDATION
   ---------------------------------------------------------
   ✅ `required: false` → defaults to `defaultValue` in output
   ✅ `required: true`  → error if missing
========================================================= */

const validateIntegerField = (
    payload,
    field,
    errors,
    normalized,
    min,
    max,
    options = {}
) => {
    const { required = true, defaultValue = null } = options;

    if (!hasValue(payload, field)) {
        if (required) {
            errors[field] = `${field} is required.`;
            return false;
        }

        normalized[field] = defaultValue;
        return true;
    }

    if (!isValidInteger(payload[field], min, max)) {
        errors[field] =
            `${field} must be an integer between ${min} and ${max}.`;
        return false;
    }

    normalized[field] = payload[field];
    return true;
};


/* =========================================================
   UNKNOWN / FORBIDDEN FIELD CHECK
========================================================= */

const validateRowFields = (payload, errors) => {
    const keys = Object.keys(payload);

    for (const key of keys) {
        if (FORBIDDEN_FIELDS.includes(key)) {
            errors[key] = `${key} is controlled by the server.`;
            continue;
        }

        if (!ALLOWED_FIELDS.includes(key)) {
            errors[key] = `${key} is not allowed in a specification.`;
        }
    }
};


/* =========================================================
   ADDITIONAL REQUIRED FIELDS
   ---------------------------------------------------------
   For rule-engine / category-specific requirements.
========================================================= */

const validateRequiredFields = (payload, requiredFields, errors) => {
    if (requiredFields === undefined) return true;

    if (!Array.isArray(requiredFields)) {
        errors.requiredFields = ERROR_MESSAGES.INVALID_REQUIRED_FIELDS;
        return false;
    }

    const seen = new Set();

    for (const rawField of requiredFields) {
        if (typeof rawField !== "string" || rawField.trim() === "") {
            errors.requiredFields =
                ERROR_MESSAGES.INVALID_REQUIRED_FIELD_NAME;
            continue;
        }

        const field = rawField.trim();

        if (seen.has(field)) {
            errors.requiredFields =
                ERROR_MESSAGES.DUPLICATE_REQUIRED_FIELD;
            continue;
        }

        seen.add(field);

        if (!hasValue(payload, field)) {
            errors[field] = `${field} is required.`;
        }
    }

    return true;
};


/* =========================================================
   MAIN PAYLOAD VALIDATOR
========================================================= */

const validateSpecificationPayload = (payload = {}, options = {}) => {
    const errors = {};
    const normalized = {};

    if (!isPlainObject(payload)) {
        return {
            valid: false,
            errors: { specification: ERROR_MESSAGES.INVALID_OBJECT },
            normalized: {},
        };
    }

    /* -----------------------------------------------------
       Reject forbidden / unknown fields
    ----------------------------------------------------- */
    validateRowFields(payload, errors);

    /* -----------------------------------------------------
       Apply defaults for optional fields
    ----------------------------------------------------- */
    normalized.sortOrder = DEFAULTS.sortOrder;
    normalized.group = DEFAULTS.group;

    /* -----------------------------------------------------
       Additional required fields (rule-engine hooks)
    ----------------------------------------------------- */
    validateRequiredFields(payload, options.requiredFields, errors);

    /* -----------------------------------------------------
       GROUP (optional)
    ----------------------------------------------------- */
    validateStringField(
        payload,
        "group",
        errors,
        normalized,
        LIMITS.GROUP_MIN,
        LIMITS.GROUP_MAX
    );

    /* -----------------------------------------------------
       KEY (required)
    ----------------------------------------------------- */
    validateRequiredStringField(
        payload,
        "key",
        errors,
        normalized,
        LIMITS.KEY_MIN,
        LIMITS.KEY_MAX
    );

    /* -----------------------------------------------------
       VALUE (required)
    ----------------------------------------------------- */
    validateRequiredStringField(
        payload,
        "value",
        errors,
        normalized,
        LIMITS.VALUE_MIN,
        LIMITS.VALUE_MAX
    );

    /* -----------------------------------------------------
       SORT ORDER (optional; defaults to 0)
    ----------------------------------------------------- */
    validateIntegerField(
        payload,
        "sortOrder",
        errors,
        normalized,
        LIMITS.SORT_ORDER_MIN,
        LIMITS.SORT_ORDER_MAX,
        {
            required: false,
            defaultValue: DEFAULTS.sortOrder,
        }
    );

    return {
        valid: Object.keys(errors).length === 0,
        errors,
        normalized,
    };
};


/* =========================================================
   SPECIFICATION ARRAY VALIDATOR
========================================================= */

const validateSpecificationArray = (specifications = [], options = {}) => {
    if (!Array.isArray(specifications)) {
        return {
            valid: false,
            errors: [ERROR_MESSAGES.SPECIFICATIONS_ARRAY],
            normalized: [],
        };
    }

    if (specifications.length > LIMITS.MAX_SPECIFICATIONS) {
        return {
            valid: false,
            errors: [ERROR_MESSAGES.MAX_SPECIFICATIONS],
            normalized: [],
        };
    }

    const errors = [];
    const normalized = [];

    /* ✅ Duplicate detection per (group + key) */
    const seenGroupKey = new Map();

    specifications.forEach((specification, index) => {
        const result = validateSpecificationPayload(specification, options);

        if (!result.valid) {
            errors.push({ index, errors: result.errors });
        }

        normalized.push(result.normalized);

        /* -------------------------------------------------
           Duplicate (group + key) check
           -------------------------------------------------
           Matches model unique index:
             (productId, group, key)
        ------------------------------------------------- */
        if (result.valid && result.normalized.key) {
            const groupKey = String(
                result.normalized.group ?? ""
            ).toLowerCase();
            const key = String(result.normalized.key).toLowerCase();
            const composite = `${groupKey}::${key}`;

            if (seenGroupKey.has(composite)) {
                errors.push({
                    index,
                    errors: {
                        key: `Duplicate specification key "${result.normalized.key}" in group "${
                            result.normalized.group ?? "(none)"
                        }". First used at index ${seenGroupKey.get(composite)}.`,
                    },
                });
            } else {
                seenGroupKey.set(composite, index);
            }
        }
    });

    return {
        valid: errors.length === 0,
        errors,
        normalized,
    };
};


/* =========================================================
   EXPORTS
========================================================= */

module.exports = {
    /* Main validators */
    validateSpecificationPayload,
    validateSpecificationArray,

    /* Aliases used by routes/controllers */
    validateSpecPayload: validateSpecificationPayload,
    validateSpecArray: validateSpecificationArray,

    /* Constants */
    REQUIRED_FIELDS,
    DEFAULTS,
    ALLOWED_FIELDS,
    FORBIDDEN_FIELDS,
    LIMITS,

    /* Regex */
    UUID_V4_REGEX,

    /* Helpers */
    isPlainObject,
    isProvided,
    hasValue,
    isNonEmptyString,
    isValidUUID,
    isValidInteger,
    normalizeString,

    /* Field validators */
    validateRequiredField,
    validateRequiredFields,
    validateStringField,
    validateRequiredStringField,
    validateIntegerField,
    validateRowFields,
};