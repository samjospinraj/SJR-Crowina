"use strict";

/* =========================================================
   SJR CROWNIA
   PRODUCT OFFER VALIDATOR

   FILE:
   src/validators/seller/product/productOfferValidator.js

   RESPONSIBILITY
   ---------------------------------------------------------
   • Validate offer payload
   • Automatic required (*) validation
   • Validate offer type
   • Validate offer value
   • Validate percentage limits
   • Validate flat offer limits
   • Validate title min / max
   • Validate date format
   • Validate date relationship
   • Validate enabled boolean
   • Validate minimum quantity
   • Validate maximum discount
   • Validate usage limit
   • Support category-specific required fields
   • Normalize values
   • Strict numeric validation
   • No database/business-rule checks

   ✅ FIX
   ---------------------------------------------------------
   `startDate` and `endDate` are returned as canonical
   YYYY-MM-DD STRINGS from `normalized`, not Date instances.

   This eliminates the type mismatch with the controller,
   which expects strings, while still performing full
   calendar validation and range comparison.
========================================================= */

/* =========================================================
   OFFER TYPES
========================================================= */

const OFFER_TYPES = Object.freeze([
    "FLAT",
    "PERCENTAGE",
]);

/* =========================================================
   REQUIRED FIELDS WHEN ENABLED
========================================================= */

const REQUIRED_FIELDS_WHEN_ENABLED = Object.freeze([
    "title",
    "type",
    "value",
    "startDate",
    "endDate",
]);

/* =========================================================
   ALLOWED FIELDS
========================================================= */

const ALLOWED_FIELDS = Object.freeze([
    "enabled",
    "title",
    "type",
    "value",
    "startDate",
    "endDate",
    "minimumQuantity",
    "maximumDiscount",
    "usageLimit",
]);

/* =========================================================
   LIMITS
========================================================= */

const LIMITS = Object.freeze({
    TITLE_MIN: 2,
    TITLE_MAX: 180,

    OFFER_VALUE_MIN: 0.01,
    OFFER_VALUE_MAX: 9999999999.99,
    OFFER_VALUE_MAX_DECIMALS: 2,

    PERCENTAGE_MIN: 0.01,
    PERCENTAGE_MAX: 100,
    PERCENTAGE_MAX_DECIMALS: 2,

    DATE_STRING_MAX: 100,

    MINIMUM_QUANTITY_MIN: 1,
    MINIMUM_QUANTITY_MAX: 1000000,

    MAXIMUM_DISCOUNT_MIN: 0.01,
    MAXIMUM_DISCOUNT_MAX: 9999999999.99,
    MAXIMUM_DISCOUNT_MAX_DECIMALS: 2,

    USAGE_LIMIT_MIN: 1,
    USAGE_LIMIT_MAX: 1000000000,

    UUID_LENGTH: 36,
});

/* =========================================================
   DEFAULTS
========================================================= */

const DEFAULTS = Object.freeze({
    ENABLED: false,
});

/* =========================================================
   REGEX
========================================================= */

const DATEONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/* =========================================================
   HELPERS
========================================================= */

const isPlainObject = (value) => {
    return (
        value !== null &&
        typeof value === "object" &&
        !Array.isArray(value)
    );
};

const isProvided = (value) => {
    return value !== undefined && value !== null;
};

const hasValue = (value) => {
    if (!isProvided(value)) {
        return false;
    }

    if (typeof value === "string") {
        return value.trim().length > 0;
    }

    return true;
};

const getDecimalPlaces = (value) => {
    if (typeof value !== "number" || !Number.isFinite(value)) {
        return 0;
    }

    const stringValue = String(value);

    if (!stringValue.includes(".")) {
        return 0;
    }

    return stringValue.split(".")[1].length;
};

const toNumber = (value) => {
    if (
        typeof value === "boolean" ||
        value === null ||
        value === undefined
    ) {
        return null;
    }

    if (typeof value === "number") {
        if (!Number.isFinite(value)) {
            return null;
        }
        return value;
    }

    if (typeof value !== "string") {
        return null;
    }

    const trimmed = value.trim();

    if (trimmed === "") {
        return null;
    }

    if (!/^-?(?:\d+|\d+\.\d+|\.\d+)$/.test(trimmed)) {
        return null;
    }

    const number = Number(trimmed);

    if (!Number.isFinite(number)) {
        return null;
    }

    return number;
};

const normalizeNumber = (value) => {
    const number = toNumber(value);
    return number === null ? null : number;
};

const validateDecimal = (
    value,
    field,
    min,
    max,
    maxDecimals,
    errors
) => {
    if (!hasValue(value)) {
        return null;
    }

    const number = toNumber(value);

    if (number === null) {
        errors[field] = `${field} must be a valid number.`;
        return null;
    }

    if (number < min) {
        errors[field] = `${field} must be at least ${min}.`;
        return null;
    }

    if (number > max) {
        errors[field] = `${field} cannot exceed ${max}.`;
        return null;
    }

    if (getDecimalPlaces(number) > maxDecimals) {
        errors[field] =
            `${field} cannot contain more than ` +
            `${maxDecimals} decimal places.`;
        return null;
    }

    return number;
};

const validateInteger = (value, field, min, max, errors) => {
    if (!hasValue(value)) {
        return null;
    }

    const number = toNumber(value);

    if (number === null) {
        errors[field] = `${field} must be a whole number.`;
        return null;
    }

    if (!Number.isInteger(number)) {
        errors[field] = `${field} must be a whole number.`;
        return null;
    }

    if (number < min) {
        errors[field] = `${field} must be at least ${min}.`;
        return null;
    }

    if (number > max) {
        errors[field] = `${field} cannot exceed ${max}.`;
        return null;
    }

    return number;
};

const validateRequiredField = (
    payload,
    field,
    errors,
    message = null
) => {
    if (!hasValue(payload[field])) {
        errors[field] = message || `${field} is required.`;
        return false;
    }

    return true;
};

const validateRequiredFieldsConfiguration = (requiredFields, errors) => {
    if (!Array.isArray(requiredFields)) {
        errors.requiredFields = "requiredFields must be an array.";
        return [];
    }

    const normalizedFields = [];
    const seen = new Set();

    for (const field of requiredFields) {
        if (typeof field !== "string") {
            errors.requiredFields =
                errors.requiredFields ||
                "Every requiredFields entry must be text.";
            continue;
        }

        const normalized = field.trim();

        if (!ALLOWED_FIELDS.includes(normalized)) {
            errors.requiredFields =
                errors.requiredFields ||
                `Invalid required offer field "${field}".`;
            continue;
        }

        if (seen.has(normalized)) {
            errors.requiredFields =
                errors.requiredFields ||
                `Duplicate required offer field "${normalized}".`;
            continue;
        }

        seen.add(normalized);
        normalizedFields.push(normalized);
    }

    return normalizedFields;
};

const validateTitle = (value, errors, required = false) => {
    if (!hasValue(value)) {
        if (required) {
            errors.title =
                "Offer title is required when the offer is enabled.";
        }
        return null;
    }

    if (typeof value !== "string") {
        errors.title = "Offer title must be text.";
        return null;
    }

    const title = value.trim();

    if (title.length === 0) {
        errors.title = required
            ? "Offer title is required when the offer is enabled."
            : "Offer title cannot be empty.";
        return null;
    }

    if (title.length < LIMITS.TITLE_MIN) {
        errors.title =
            `Offer title must contain at least ` +
            `${LIMITS.TITLE_MIN} characters.`;
        return null;
    }

    if (title.length > LIMITS.TITLE_MAX) {
        errors.title =
            `Offer title cannot exceed ` +
            `${LIMITS.TITLE_MAX} characters.`;
        return null;
    }

    return title;
};

const validateOfferType = (value, errors, required = false) => {
    if (!hasValue(value)) {
        if (required) {
            errors.type =
                "Offer type is required when the offer is enabled.";
        }
        return null;
    }

    if (typeof value !== "string") {
        errors.type = "Offer type must be text.";
        return null;
    }

    const type = value.trim().toUpperCase();

    if (!OFFER_TYPES.includes(type)) {
        errors.type =
            `Offer type must be one of: ` +
            `${OFFER_TYPES.join(", ")}.`;
        return null;
    }

    return type;
};

const validateOfferValue = (value, offerType, errors, required = false) => {
    if (!hasValue(value)) {
        if (required) {
            errors.value =
                "Offer value is required when the offer is enabled.";
        }
        return null;
    }

    const number = toNumber(value);

    if (number === null) {
        errors.value = "Offer value must be a valid number.";
        return null;
    }

    if (number < LIMITS.OFFER_VALUE_MIN) {
        errors.value =
            `Offer value must be at least ` +
            `${LIMITS.OFFER_VALUE_MIN}.`;
        return null;
    }

    if (offerType === "FLAT") {
        if (number > LIMITS.OFFER_VALUE_MAX) {
            errors.value =
                `Flat offer cannot exceed ` +
                `${LIMITS.OFFER_VALUE_MAX}.`;
            return null;
        }

        if (
            getDecimalPlaces(number) >
            LIMITS.OFFER_VALUE_MAX_DECIMALS
        ) {
            errors.value =
                `Flat offer cannot contain more than ` +
                `${LIMITS.OFFER_VALUE_MAX_DECIMALS} decimal places.`;
            return null;
        }
    }

    if (offerType === "PERCENTAGE") {
        if (number < LIMITS.PERCENTAGE_MIN) {
            errors.value =
                `Percentage offer must be at least ` +
                `${LIMITS.PERCENTAGE_MIN}.`;
            return null;
        }

        if (number > LIMITS.PERCENTAGE_MAX) {
            errors.value =
                `Percentage offer cannot exceed ` +
                `${LIMITS.PERCENTAGE_MAX}.`;
            return null;
        }

        if (
            getDecimalPlaces(number) >
            LIMITS.PERCENTAGE_MAX_DECIMALS
        ) {
            errors.value =
                `Percentage offer cannot contain more than ` +
                `${LIMITS.PERCENTAGE_MAX_DECIMALS} decimal places.`;
            return null;
        }
    }

    return number;
};

/* =========================================================
   ✅ DATE VALIDATION (returns canonical YYYY-MM-DD string)
   ---------------------------------------------------------
   Accepts:
     1. Date instance  → normalized to YYYY-MM-DD
     2. YYYY-MM-DD     → returned as-is
     3. Full ISO string → normalized to YYYY-MM-DD (UTC)

   Returns a string on success, or null.

   The return value is always a string, so downstream
   consumers (controller, service) receive a consistent
   type.
========================================================= */

const validateDate = (value, field, errors, required = false) => {
    if (!hasValue(value)) {
        if (required) {
            errors[field] =
                `${field} is required when the offer is enabled.`;
        }
        return null;
    }

    /* Date instance */
    if (value instanceof Date) {
        if (Number.isNaN(value.getTime())) {
            errors[field] = `${field} must be a valid date.`;
            return null;
        }

        const year = value.getUTCFullYear();
        const month = String(value.getUTCMonth() + 1).padStart(2, "0");
        const day = String(value.getUTCDate()).padStart(2, "0");

        return `${year}-${month}-${day}`;
    }

    /* Non-string, non-Date */
    if (typeof value !== "string") {
        errors[field] = `${field} must be a valid date.`;
        return null;
    }

    const dateString = value.trim();

    if (dateString.length === 0) {
        errors[field] = required
            ? `${field} is required when the offer is enabled.`
            : `${field} cannot be empty.`;
        return null;
    }

    if (dateString.length > LIMITS.DATE_STRING_MAX) {
        errors[field] =
            `${field} cannot exceed ` +
            `${LIMITS.DATE_STRING_MAX} characters.`;
        return null;
    }

    /* YYYY-MM-DD */
    if (DATEONLY_REGEX.test(dateString)) {
        const [year, month, day] = dateString.split("-").map(Number);

        const date = new Date(Date.UTC(year, month - 1, day));

        if (
            date.getUTCFullYear() !== year ||
            date.getUTCMonth() !== month - 1 ||
            date.getUTCDate() !== day
        ) {
            errors[field] = `${field} must be a valid calendar date.`;
            return null;
        }

        return dateString;
    }

    /* Full ISO date-time → canonicalize to YYYY-MM-DD (UTC) */
    const date = new Date(dateString);

    if (Number.isNaN(date.getTime())) {
        errors[field] = `${field} must be a valid date.`;
        return null;
    }

    const year = date.getUTCFullYear();
    const month = String(date.getUTCMonth() + 1).padStart(2, "0");
    const day = String(date.getUTCDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
};

/* =========================================================
   MAIN VALIDATOR
========================================================= */

const validateOfferPayload = (payload = {}, options = {}) => {
    const errors = {};
    const normalized = {};

    console.log(
        "[SJR CROWNIA OFFER VALIDATOR] Validation started"
    );

    /* =====================================================
       PAYLOAD
    ===================================================== */

    if (!isPlainObject(payload)) {
        console.log(
            "[SJR CROWNIA OFFER VALIDATOR] Invalid payload"
        );

        return {
            valid: false,
            errors: {
                offer: "Offer must be an object.",
            },
            normalized: null,
        };
    }

    /* =====================================================
       OPTIONS
    ===================================================== */

    if (
        options !== undefined &&
        options !== null &&
        !isPlainObject(options)
    ) {
        errors.options = "Validator options must be an object.";
    }

    const safeOptions = isPlainObject(options) ? options : {};

    /* =====================================================
       ADDITIONAL REQUIRED FIELDS (from options)
    ===================================================== */

    let additionalRequiredFields = [];

    if (safeOptions.requiredFields !== undefined) {
        additionalRequiredFields = validateRequiredFieldsConfiguration(
            safeOptions.requiredFields,
            errors
        );
    }

    /* =====================================================
       ENABLED
    ===================================================== */

    let enabled = DEFAULTS.ENABLED;

    const rawEnabled = payload.enabled;

    if (rawEnabled === undefined || rawEnabled === null) {
        enabled = DEFAULTS.ENABLED;
    } else if (typeof rawEnabled === "boolean") {
        enabled = rawEnabled;
    } else {
        errors.enabled = "enabled must be true or false.";
        enabled = DEFAULTS.ENABLED;
    }

    normalized.enabled = enabled;

    /* =====================================================
       REQUIRED (*) WHEN ENABLED
    ===================================================== */

    if (enabled) {
        for (const field of REQUIRED_FIELDS_WHEN_ENABLED) {
            if (!hasValue(payload[field])) {
                errors[field] =
                    `${field} is required when the offer is enabled.`;
            }
        }
    }

    /* =====================================================
       CATEGORY / RULE-ENGINE REQUIRED FIELDS
    ===================================================== */

    for (const field of additionalRequiredFields) {
        if (!hasValue(payload[field])) {
            errors[field] = `${field} is required.`;
        }
    }

    /* =====================================================
       TITLE
    ===================================================== */

    const title = validateTitle(
        payload.title,
        errors,
        enabled || additionalRequiredFields.includes("title")
    );

    if (title !== null) {
        normalized.title = title;
    } else if (
        payload.title === null ||
        payload.title === undefined ||
        (typeof payload.title === "string" &&
            payload.title.trim() === "")
    ) {
        normalized.title = null;
    }

    /* =====================================================
       OFFER TYPE
    ===================================================== */

    const offerType = validateOfferType(
        payload.type,
        errors,
        enabled || additionalRequiredFields.includes("type")
    );

    normalized.type = offerType !== null ? offerType : null;

    /* =====================================================
       OFFER VALUE
    ===================================================== */

    const offerValue = validateOfferValue(
        payload.value,
        offerType,
        errors,
        enabled || additionalRequiredFields.includes("value")
    );

    normalized.value = offerValue !== null ? offerValue : null;

    /* =====================================================
       START DATE
    ===================================================== */

    const startDate = validateDate(
        payload.startDate,
        "startDate",
        errors,
        enabled || additionalRequiredFields.includes("startDate")
    );

    normalized.startDate = startDate !== null ? startDate : null;

    /* =====================================================
       END DATE
    ===================================================== */

    const endDate = validateDate(
        payload.endDate,
        "endDate",
        errors,
        enabled || additionalRequiredFields.includes("endDate")
    );

    normalized.endDate = endDate !== null ? endDate : null;

    /* =====================================================
       DATE RELATIONSHIP
       -----------------------------------------------------
       ✅ Both are YYYY-MM-DD strings now, so lexicographic
          comparison is equivalent to chronological order.
    ===================================================== */

    if (startDate && endDate) {
        if (endDate <= startDate) {
            errors.endDate =
                "Offer end date must be later than the start date.";
        }
    }

    /* =====================================================
       MINIMUM QUANTITY
    ===================================================== */

    let minimumQuantity = null;

    if (hasValue(payload.minimumQuantity)) {
        minimumQuantity = validateInteger(
            payload.minimumQuantity,
            "minimumQuantity",
            LIMITS.MINIMUM_QUANTITY_MIN,
            LIMITS.MINIMUM_QUANTITY_MAX,
            errors
        );
    }

    if (minimumQuantity !== null) {
        normalized.minimumQuantity = minimumQuantity;
    } else if (
        payload.minimumQuantity === undefined ||
        payload.minimumQuantity === null ||
        (typeof payload.minimumQuantity === "string" &&
            payload.minimumQuantity.trim() === "")
    ) {
        normalized.minimumQuantity = 1;
    }

    /* =====================================================
       MAXIMUM DISCOUNT
    ===================================================== */

    let maximumDiscount = null;

    if (hasValue(payload.maximumDiscount)) {
        maximumDiscount = validateDecimal(
            payload.maximumDiscount,
            "maximumDiscount",
            LIMITS.MAXIMUM_DISCOUNT_MIN,
            LIMITS.MAXIMUM_DISCOUNT_MAX,
            LIMITS.MAXIMUM_DISCOUNT_MAX_DECIMALS,
            errors
        );
    }

    normalized.maximumDiscount =
        maximumDiscount !== null ? maximumDiscount : null;

    /* =====================================================
       USAGE LIMIT
    ===================================================== */

    let usageLimit = null;

    if (hasValue(payload.usageLimit)) {
        usageLimit = validateInteger(
            payload.usageLimit,
            "usageLimit",
            LIMITS.USAGE_LIMIT_MIN,
            LIMITS.USAGE_LIMIT_MAX,
            errors
        );
    }

    normalized.usageLimit = usageLimit !== null ? usageLimit : null;

    /* =====================================================
       FINAL RESULT
    ===================================================== */

    const valid = Object.keys(errors).length === 0;

    console.log(
        "[SJR CROWNIA OFFER VALIDATOR]",
        valid ? "Validation passed" : "Validation failed",
        valid ? "" : errors
    );

    return {
        valid,
        errors,
        normalized: valid ? normalized : null,
    };
};

/* =========================================================
   EXPORTS
========================================================= */

module.exports = {
    validateOfferPayload,

    OFFER_TYPES,
    REQUIRED_FIELDS_WHEN_ENABLED,
    ALLOWED_FIELDS,
    LIMITS,
    DEFAULTS,
    DATEONLY_REGEX,

    isPlainObject,
    isProvided,
    hasValue,
    getDecimalPlaces,
    toNumber,
    normalizeNumber,
    validateDecimal,
    validateInteger,
    validateRequiredField,
    validateRequiredFieldsConfiguration,
    validateTitle,
    validateOfferType,
    validateOfferValue,
    validateDate,
};