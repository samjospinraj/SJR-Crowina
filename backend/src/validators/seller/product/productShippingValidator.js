"use strict";

/* =========================================================
   SJR CROWNIA
   PRODUCT SHIPPING VALIDATOR

   FILE:
   validators/product/productShippingValidator.js

   RESPONSIBILITY
   ---------------------------------------------------------
   • Validate shipping payload
   • Required (*) field validation
   • Automatic type validation
   • Numeric min / max validation
   • Decimal precision validation
   • Text min / max validation
   • UUID v4 validation
   • Strict date validation
   • Array validation
   • Conditional required validation
   • Cross-field shipping validation
   • Payload normalization

   ✅ FIX
   ---------------------------------------------------------
   productId is a ROUTE PARAMETER, not a shipping-payload
   field. It is no longer REQUIRED by this validator.

   It remains in ALLOWED_FIELDS so callers may still pass it
   (for convenience / logging), and remains validated as a
   UUID when present.
========================================================= */

/* =========================================================
   REQUIRED FIELDS (*)
   ---------------------------------------------------------
   UNIVERSAL REQUIRED:

   • shippingCharge *

   (productId is a route parameter — not required here)

   CONDITIONAL REQUIRED:

   When shippingAvailable = true:

   • earliestDelivery *
   • maximumDelivery *
   • weight *

   When autoIncreaseShipDate = true:

   • earliestDelivery *
   • maximumDelivery *
========================================================= */

const REQUIRED_FIELDS = [
    "shippingCharge",
];

const CONDITIONAL_REQUIRED_FIELDS = {
    SHIPPING_AVAILABLE: [
        "earliestDelivery",
        "maximumDelivery",
        "weight",
    ],

    AUTO_INCREASE_SHIP_DATE: [
        "earliestDelivery",
        "maximumDelivery",
    ],
};

/* =========================================================
   DEFAULTS
   ---------------------------------------------------------
   Defaults are applied only to the normalized result.

   Original payload is NEVER mutated.
========================================================= */

const DEFAULT_SHIPPING_METHOD = "STANDARD";

const DEFAULTS = {
    freeShipping: false,

    shippingAvailable: true,

    autoIncreaseShipDate: false,

    codAvailable: false,

    shippingCharge: 0,

    shippingMethod: DEFAULT_SHIPPING_METHOD,
};

/* =========================================================
   ALLOWED FIELDS
   ---------------------------------------------------------
   productId stays allowed (optional) — a route caller may
   forward it. It is never required.
========================================================= */

const ALLOWED_FIELDS = [
    "productId",

    "freeShipping",

    "shippingAvailable",

    "autoIncreaseShipDate",

    "codAvailable",

    "shippingCharge",

    "deliveryInformation",

    "shippingMethod",

    "shippingFrom",

    "earliestDelivery",

    "maximumDelivery",

    "weight",

    "length",

    "width",

    "height",

    "packageType",

    "shippingRegions",

    "shippingRestrictions",
];

/* =========================================================
   LIMITS
========================================================= */

const LIMITS = {
    SHIPPING_CHARGE_MIN: 0,

    SHIPPING_CHARGE_MAX: 9_999_999_999.99,

    SHIPPING_CHARGE_DECIMAL_PLACES: 2,

    WEIGHT_MIN: 0.001,

    WEIGHT_MAX: 100_000,

    WEIGHT_DECIMAL_PLACES: 3,

    DIMENSION_MIN: 0.1,

    DIMENSION_MAX: 100_000,

    DIMENSION_DECIMAL_PLACES: 3,

    DELIVERY_INFORMATION_MIN: 2,

    DELIVERY_INFORMATION_MAX: 5000,

    SHIPPING_METHOD_MIN: 2,

    SHIPPING_METHOD_MAX: 100,

    SHIPPING_FROM_MIN: 2,

    SHIPPING_FROM_MAX: 180,

    PACKAGE_TYPE_MIN: 2,

    PACKAGE_TYPE_MAX: 60,

    SHIPPING_REGIONS_MAX: 100,

    SHIPPING_REGION_MIN: 2,

    SHIPPING_REGION_MAX: 100,

    SHIPPING_RESTRICTIONS_MIN: 2,

    SHIPPING_RESTRICTIONS_MAX: 5000,

    DATE_STRING_MAX: 100,

    UUID_LENGTH: 36,
};

/* =========================================================
   UUID V4 REGEX
========================================================= */

const UUID_V4_REGEX =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/* =========================================================
   BOOLEAN FIELDS
========================================================= */

const BOOLEAN_FIELDS = [
    "freeShipping",

    "shippingAvailable",

    "autoIncreaseShipDate",

    "codAvailable",
];

/* =========================================================
   DIMENSION FIELDS
========================================================= */

const DIMENSION_FIELDS = [
    "length",

    "width",

    "height",
];

/* =========================================================
   OBJECT HELPER
========================================================= */

const isPlainObject = (value) => {
    return (
        value !== null &&
        typeof value === "object" &&
        !Array.isArray(value)
    );
};

/* =========================================================
   PROVIDED VALUE
========================================================= */

const isProvided = (value) => {
    return (
        value !== undefined &&
        value !== null &&
        !(typeof value === "string" && value.trim() === "")
    );
};

/* =========================================================
   HAS VALUE
========================================================= */

const hasValue = (payload, field) => {
    return (
        Object.prototype.hasOwnProperty.call(payload, field) &&
        isProvided(payload[field])
    );
};

/* =========================================================
   NON-EMPTY STRING
========================================================= */

const isNonEmptyString = (value) => {
    return typeof value === "string" && value.trim().length > 0;
};

/* =========================================================
   UUID V4
========================================================= */

const isValidUUID = (value) => {
    if (typeof value !== "string") {
        return false;
    }

    const normalized = value.trim();

    return (
        normalized.length === LIMITS.UUID_LENGTH &&
        UUID_V4_REGEX.test(normalized)
    );
};

/* =========================================================
   FINITE NUMBER
========================================================= */

const isFiniteNumber = (value) => {
    return typeof value === "number" && Number.isFinite(value);
};

/* =========================================================
   DECIMAL PLACES
========================================================= */

const hasValidDecimalPlaces = (value, maxDecimalPlaces) => {
    if (!isFiniteNumber(value)) {
        return false;
    }

    const stringValue = String(value);

    const decimalPart = stringValue.split(".")[1];

    if (!decimalPart) {
        return true;
    }

    return decimalPart.length <= maxDecimalPlaces;
};

/* =========================================================
   NUMBER MIN / MAX
========================================================= */

const isValidNumber = (value, min, max, maxDecimalPlaces = null) => {
    if (!isFiniteNumber(value)) {
        return false;
    }

    if (value < min || value > max) {
        return false;
    }

    if (
        maxDecimalPlaces !== null &&
        !hasValidDecimalPlaces(value, maxDecimalPlaces)
    ) {
        return false;
    }

    return true;
};

/* =========================================================
   STRICT DATE PARSER
========================================================= */

const parseValidDate = (value) => {
    if (typeof value !== "string") {
        return null;
    }

    const normalized = value.trim();

    if (
        normalized.length === 0 ||
        normalized.length > LIMITS.DATE_STRING_MAX
    ) {
        return null;
    }

    const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(
        normalized
    );

    if (dateOnlyMatch) {
        const year = Number(dateOnlyMatch[1]);

        const month = Number(dateOnlyMatch[2]);

        const day = Number(dateOnlyMatch[3]);

        const date = new Date(Date.UTC(year, month - 1, day));

        if (
            date.getUTCFullYear() !== year ||
            date.getUTCMonth() !== month - 1 ||
            date.getUTCDate() !== day
        ) {
            return null;
        }

        return date;
    }

    const date = new Date(normalized);

    if (Number.isNaN(date.getTime())) {
        return null;
    }

    return date;
};

/* =========================================================
   DATE VALIDATION
========================================================= */

const isValidDate = (value) => {
    return parseValidDate(value) !== null;
};

/* =========================================================
   DATE NORMALIZATION
========================================================= */

const normalizeDate = (value) => {
    if (typeof value !== "string") {
        return null;
    }

    const normalized = value.trim();

    const dateOnlyMatch = /^\d{4}-\d{2}-\d{2}$/.test(normalized);

    const date = parseValidDate(normalized);

    if (!date) {
        return null;
    }

    if (dateOnlyMatch) {
        return normalized;
    }

    return date.toISOString();
};

/* =========================================================
   ALLOWED FIELD VALIDATION
========================================================= */

const validateAllowedFields = (payload, errors) => {
    if (!isPlainObject(payload)) return true;

    for (const field of Object.keys(payload)) {
        if (!ALLOWED_FIELDS.includes(field)) {
            errors[field] = `Unknown field '${field}' is not allowed.`;
        }
    }

    return true;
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
   BOOLEAN FIELD VALIDATION
========================================================= */

const validateBooleanField = (payload, field, errors, normalized) => {
    if (!hasValue(payload, field)) {
        return true;
    }

    if (typeof payload[field] !== "boolean") {
        errors[field] = `${field} must be true or false.`;

        return false;
    }

    normalized[field] = payload[field];

    return true;
};

/* =========================================================
   TEXT FIELD VALIDATION
========================================================= */

const validateTextField = (
    payload,
    field,
    errors,
    normalized,
    min,
    max
) => {
    if (!hasValue(payload, field)) {
        return true;
    }

    if (typeof payload[field] !== "string") {
        errors[field] = `${field} must be text.`;

        return false;
    }

    const value = payload[field].trim();

    if (value.length < min || value.length > max) {
        errors[field] = `${field} must be between ${min} and ${max} characters.`;

        return false;
    }

    normalized[field] = value;

    return true;
};

/* =========================================================
   SHIPPING METHOD VALIDATION
========================================================= */

const validateShippingMethod = (payload, errors, normalized) => {
    if (!hasValue(payload, "shippingMethod")) {
        normalized.shippingMethod = DEFAULT_SHIPPING_METHOD;

        return true;
    }

    if (typeof payload.shippingMethod !== "string") {
        errors.shippingMethod = "shippingMethod must be text.";

        return false;
    }

    const value = payload.shippingMethod.trim();

    if (
        value.length < LIMITS.SHIPPING_METHOD_MIN ||
        value.length > LIMITS.SHIPPING_METHOD_MAX
    ) {
        errors.shippingMethod = `shippingMethod must be between ${LIMITS.SHIPPING_METHOD_MIN} and ${LIMITS.SHIPPING_METHOD_MAX} characters.`;

        return false;
    }

    normalized.shippingMethod = value;

    return true;
};

/* =========================================================
   DATE FIELD VALIDATION
========================================================= */

const validateDateField = (payload, field, errors, normalized) => {
    if (!hasValue(payload, field)) {
        return true;
    }

    if (typeof payload[field] !== "string") {
        errors[field] = `${field} must be a valid date string.`;

        return false;
    }

    const value = payload[field].trim();

    if (value.length > LIMITS.DATE_STRING_MAX) {
        errors[
            field
        ] = `${field} must not exceed ${LIMITS.DATE_STRING_MAX} characters.`;

        return false;
    }

    if (!isValidDate(value)) {
        errors[field] = `${field} must be a valid date.`;

        return false;
    }

    normalized[field] = normalizeDate(value);

    return true;
};

/* =========================================================
   NUMBER FIELD VALIDATION
========================================================= */

const validateNumberField = (
    payload,
    field,
    errors,
    normalized,
    min,
    max,
    maxDecimalPlaces = null
) => {
    if (!hasValue(payload, field)) {
        return false;
    }

    if (!isFiniteNumber(payload[field])) {
        errors[field] = `${field} must be a number.`;

        return false;
    }

    if (payload[field] < min || payload[field] > max) {
        errors[field] = `${field} must be between ${min} and ${max}.`;

        return false;
    }

    if (
        maxDecimalPlaces !== null &&
        !hasValidDecimalPlaces(payload[field], maxDecimalPlaces)
    ) {
        errors[
            field
        ] = `${field} cannot have more than ${maxDecimalPlaces} decimal places.`;

        return false;
    }

    normalized[field] = payload[field];

    return true;
};

/* =========================================================
   REQUIRED FIELDS VALIDATION
========================================================= */

const validateRequiredFields = (payload, requiredFields, errors) => {
    if (requiredFields === undefined) {
        return true;
    }

    if (!Array.isArray(requiredFields)) {
        errors.requiredFields = "requiredFields must be an array.";

        return false;
    }

    const seen = new Set();

    for (const rawField of requiredFields) {
        if (typeof rawField !== "string" || rawField.trim() === "") {
            errors.requiredFields =
                "requiredFields must contain only non-empty strings.";

            continue;
        }

        const field = rawField.trim();

        if (seen.has(field)) {
            errors.requiredFields =
                "requiredFields cannot contain duplicate fields.";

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
   SHIPPING REGIONS VALIDATION
========================================================= */

const validateShippingRegions = (payload, errors, normalized) => {
    if (!hasValue(payload, "shippingRegions")) {
        return true;
    }

    if (!Array.isArray(payload.shippingRegions)) {
        errors.shippingRegions = "shippingRegions must be an array.";

        return false;
    }

    if (payload.shippingRegions.length > LIMITS.SHIPPING_REGIONS_MAX) {
        errors.shippingRegions = `shippingRegions cannot contain more than ${LIMITS.SHIPPING_REGIONS_MAX} regions.`;

        return false;
    }

    const regions = [];

    const seen = new Set();

    for (
        let index = 0;
        index < payload.shippingRegions.length;
        index++
    ) {
        const region = payload.shippingRegions[index];

        if (typeof region !== "string") {
            errors[
                `shippingRegions.${index}`
            ] = `Shipping region ${index + 1} must be text.`;

            continue;
        }

        const normalizedRegion = region.trim();

        if (
            normalizedRegion.length < LIMITS.SHIPPING_REGION_MIN ||
            normalizedRegion.length > LIMITS.SHIPPING_REGION_MAX
        ) {
            errors[
                `shippingRegions.${index}`
            ] = `Shipping region ${index + 1} must be between ${LIMITS.SHIPPING_REGION_MIN} and ${LIMITS.SHIPPING_REGION_MAX} characters.`;

            continue;
        }

        const duplicateKey = normalizedRegion.toLowerCase();

        if (seen.has(duplicateKey)) {
            errors[
                `shippingRegions.${index}`
            ] = `Shipping region ${index + 1} is duplicated.`;

            continue;
        }

        seen.add(duplicateKey);

        regions.push(normalizedRegion);
    }

    if (
        !errors.shippingRegions &&
        !Object.keys(errors).some((key) =>
            key.startsWith("shippingRegions.")
        )
    ) {
        normalized.shippingRegions = regions;
    }

    return true;
};

/* =========================================================
   MAIN VALIDATOR
========================================================= */

const validateShippingPayload = (payload = {}, options = {}) => {
    const errors = {};

    const normalized = {};

    /* =====================================================
       PAYLOAD OBJECT
    ===================================================== */

    if (!isPlainObject(payload)) {
        return {
            valid: false,

            errors: {
                shipping: "Shipping must be an object.",
            },

            normalized: {},
        };
    }

    /* =====================================================
       DEFAULTS
    ===================================================== */

    Object.assign(normalized, DEFAULTS);

    /* =====================================================
       ALLOWED FIELDS
    ===================================================== */

    validateAllowedFields(payload, errors);

    /* =====================================================
       REQUIRED FIELDS (*)
       -----------------------------------------------------
       ✅ productId is a route parameter and is NO LONGER
          required here. Only shippingCharge is required
          universally.
    ===================================================== */

    validateRequiredField(
        payload,
        "shippingCharge",
        errors,
        "shippingCharge is required."
    );

    /* =====================================================
       ADDITIONAL REQUIRED FIELDS
    ===================================================== */

    validateRequiredFields(payload, options.requiredFields, errors);

    /* =====================================================
       PRODUCT ID
       OPTIONAL
       -----------------------------------------------------
       When provided, it must be a valid UUID v4.
    ===================================================== */

    if (hasValue(payload, "productId")) {
        if (!isValidUUID(payload.productId)) {
            errors.productId = "productId must be a valid UUID v4.";
        } else {
            normalized.productId = payload.productId
                .trim()
                .toLowerCase();
        }
    }

    /* =====================================================
       BOOLEAN FIELDS
    ===================================================== */

    for (const field of BOOLEAN_FIELDS) {
        validateBooleanField(payload, field, errors, normalized);
    }

    /* =====================================================
       SHIPPING CHARGE
    ===================================================== */

    if (hasValue(payload, "shippingCharge")) {
        validateNumberField(
            payload,
            "shippingCharge",
            errors,
            normalized,
            LIMITS.SHIPPING_CHARGE_MIN,
            LIMITS.SHIPPING_CHARGE_MAX,
            LIMITS.SHIPPING_CHARGE_DECIMAL_PLACES
        );
    }

    /* =====================================================
       TEXT FIELDS
    ===================================================== */

    validateTextField(
        payload,
        "deliveryInformation",
        errors,
        normalized,
        LIMITS.DELIVERY_INFORMATION_MIN,
        LIMITS.DELIVERY_INFORMATION_MAX
    );

    validateShippingMethod(payload, errors, normalized);

    validateTextField(
        payload,
        "shippingFrom",
        errors,
        normalized,
        LIMITS.SHIPPING_FROM_MIN,
        LIMITS.SHIPPING_FROM_MAX
    );

    validateTextField(
        payload,
        "packageType",
        errors,
        normalized,
        LIMITS.PACKAGE_TYPE_MIN,
        LIMITS.PACKAGE_TYPE_MAX
    );

    validateTextField(
        payload,
        "shippingRestrictions",
        errors,
        normalized,
        LIMITS.SHIPPING_RESTRICTIONS_MIN,
        LIMITS.SHIPPING_RESTRICTIONS_MAX
    );

    /* =====================================================
       SHIPPING AVAILABLE
    ===================================================== */

    const shippingAvailable = hasValue(payload, "shippingAvailable")
        ? payload.shippingAvailable
        : DEFAULTS.shippingAvailable;

    /* =====================================================
       AUTO INCREASE SHIP DATE
    ===================================================== */

    const autoIncreaseShipDate = hasValue(
        payload,
        "autoIncreaseShipDate"
    )
        ? payload.autoIncreaseShipDate
        : DEFAULTS.autoIncreaseShipDate;

    /* =====================================================
       EARLIEST DELIVERY
    ===================================================== */

    validateDateField(payload, "earliestDelivery", errors, normalized);

    if (
        (shippingAvailable === true ||
            autoIncreaseShipDate === true) &&
        !hasValue(payload, "earliestDelivery")
    ) {
        errors.earliestDelivery =
            "earliestDelivery is required when shippingAvailable or autoIncreaseShipDate is true.";
    }

    /* =====================================================
       MAXIMUM DELIVERY
    ===================================================== */

    validateDateField(payload, "maximumDelivery", errors, normalized);

    if (
        (shippingAvailable === true ||
            autoIncreaseShipDate === true) &&
        !hasValue(payload, "maximumDelivery")
    ) {
        errors.maximumDelivery =
            "maximumDelivery is required when shippingAvailable or autoIncreaseShipDate is true.";
    }

    /* =====================================================
       DELIVERY DATE RELATIONSHIP
    ===================================================== */

    const earliestDate = parseValidDate(payload.earliestDelivery);

    const maximumDate = parseValidDate(payload.maximumDelivery);

    if (
        earliestDate &&
        maximumDate &&
        maximumDate.getTime() < earliestDate.getTime()
    ) {
        errors.maximumDelivery =
            "maximumDelivery cannot be before earliestDelivery.";
    }

    /* =====================================================
       FREE SHIPPING
    ===================================================== */

    if (
        payload.freeShipping === true &&
        isFiniteNumber(payload.shippingCharge)
    ) {
        if (payload.shippingCharge !== 0) {
            errors.shippingCharge =
                "shippingCharge must be 0 when freeShipping is true.";
        }
    }

    /* =====================================================
       WEIGHT
    ===================================================== */

    if (hasValue(payload, "weight")) {
        validateNumberField(
            payload,
            "weight",
            errors,
            normalized,
            LIMITS.WEIGHT_MIN,
            LIMITS.WEIGHT_MAX,
            LIMITS.WEIGHT_DECIMAL_PLACES
        );
    } else if (shippingAvailable === true) {
        errors.weight =
            "weight is required when shippingAvailable is true.";
    }

    /* =====================================================
       DIMENSIONS
    ===================================================== */

    for (const field of DIMENSION_FIELDS) {
        if (hasValue(payload, field)) {
            validateNumberField(
                payload,
                field,
                errors,
                normalized,
                LIMITS.DIMENSION_MIN,
                LIMITS.DIMENSION_MAX,
                LIMITS.DIMENSION_DECIMAL_PLACES
            );
        }
    }

    /* =====================================================
       SHIPPING REGIONS
    ===================================================== */

    validateShippingRegions(payload, errors, normalized);

    /* =====================================================
       OPTIONAL EMPTY SHIPPING REGIONS
    ===================================================== */

    if (!hasValue(payload, "shippingRegions")) {
        normalized.shippingRegions = null;
    }

    /* =====================================================
       OPTIONAL DATE NORMALIZATION
    ===================================================== */

    if (!hasValue(payload, "earliestDelivery")) {
        normalized.earliestDelivery = null;
    }

    if (!hasValue(payload, "maximumDelivery")) {
        normalized.maximumDelivery = null;
    }

    /* =====================================================
       OPTIONAL NUMERIC NORMALIZATION
    ===================================================== */

    for (const field of ["weight", "length", "width", "height"]) {
        if (!hasValue(payload, field)) {
            normalized[field] = null;
        }
    }

    /* =====================================================
       OPTIONAL TEXT NORMALIZATION
    ===================================================== */

    for (const field of [
        "deliveryInformation",
        "shippingFrom",
        "packageType",
        "shippingRestrictions",
    ]) {
        if (!hasValue(payload, field)) {
            normalized[field] = null;
        }
    }

    /* =====================================================
       RESULT
    ===================================================== */

    return {
        valid: Object.keys(errors).length === 0,

        errors,

        normalized,
    };
};

/* =========================================================
   EXPORTS
========================================================= */

module.exports = {
    validateShippingPayload,

    REQUIRED_FIELDS,

    CONDITIONAL_REQUIRED_FIELDS,

    DEFAULTS,

    ALLOWED_FIELDS,

    LIMITS,

    DEFAULT_SHIPPING_METHOD,

    BOOLEAN_FIELDS,

    DIMENSION_FIELDS,

    UUID_V4_REGEX,

    isPlainObject,

    isProvided,

    hasValue,

    isNonEmptyString,

    isValidUUID,

    isFiniteNumber,

    hasValidDecimalPlaces,

    isValidNumber,

    parseValidDate,

    isValidDate,

    normalizeDate,

    validateAllowedFields,

    validateRequiredField,

    validateRequiredFields,

    validateBooleanField,

    validateTextField,

    validateShippingMethod,

    validateDateField,

    validateNumberField,

    validateShippingRegions,
};