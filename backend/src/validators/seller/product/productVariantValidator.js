"use strict";

/* =========================================================
   SJR CROWNIA
   PRODUCT VARIANT VALIDATOR

   FILE:
   src/validators/seller/product/productVariantValidator.js

   RESPONSIBILITY
   ---------------------------------------------------------
   • Required (*) field validation
   • Automatic min / max validation
   • Strict type validation
   • UUID v4 validation
   • SKU validation
   • Attribute validation
   • Duplicate SKU validation
   • Maximum variant validation
   • Unknown-field protection
   • Array validation
   • Decimal precision validation
   • Cross-field validation
   • Payload normalization
========================================================= */


/* =========================================================
   REQUIRED FIELDS
========================================================= */

const REQUIRED_FIELDS = Object.freeze([
    "name",
    "price",
    "stock",
]);


/* =========================================================
   REQUIRED FIELD RULES
========================================================= */

const REQUIRED_FIELD_RULES = Object.freeze({

    name: Object.freeze({
        type: "string",
        min: 2,
        max: 120,
        required: true,
    }),

    price: Object.freeze({
        type: "number",
        min: 0.01,
        max: 9_999_999_999.99,
        decimalPlaces: 2,
        required: true,
    }),

    stock: Object.freeze({
        type: "integer",
        min: 0,
        max: 1_000_000_000,
        required: true,
    }),

});


/* =========================================================
   OPTIONAL FIELDS
========================================================= */

const OPTIONAL_FIELDS = Object.freeze([
    "productId",
    "sku",
    "color",
    "size",
    "material",
    "weight",
    "attributes",
    "unit",
    "oldPrice",
    "image",
    "status",
]);


/* =========================================================
   ALLOWED FIELDS
========================================================= */

const ALLOWED_FIELDS = Object.freeze([
    ...REQUIRED_FIELDS,
    ...OPTIONAL_FIELDS,
]);


/* =========================================================
   STATUS VALUES
========================================================= */

const VARIANT_STATUSES = Object.freeze([
    "ACTIVE",
    "INACTIVE",
]);


/* =========================================================
   LIMITS
========================================================= */

const LIMITS = Object.freeze({

    NAME_MIN: 2,
    NAME_MAX: 120,

    SKU_MIN: 2,
    SKU_MAX: 100,

    PRICE_MIN: 0.01,
    PRICE_MAX: 9_999_999_999.99,
    PRICE_DECIMAL_PLACES: 2,

    STOCK_MIN: 0,
    STOCK_MAX: 1_000_000_000,

    COLOR_MIN: 2,
    COLOR_MAX: 80,

    SIZE_MIN: 1,
    SIZE_MAX: 80,

    MATERIAL_MIN: 2,
    MATERIAL_MAX: 100,

    WEIGHT_MIN: 1,
    WEIGHT_MAX: 80,

    UNIT_MIN: 1,
    UNIT_MAX: 40,

    OLD_PRICE_MIN: 0.01,
    OLD_PRICE_MAX: 9_999_999_999.99,
    OLD_PRICE_DECIMAL_PLACES: 2,

    IMAGE_MIN: 1,
    IMAGE_MAX: 1000,

    MAX_ATTRIBUTES: 50,

    ATTRIBUTE_KEY_MIN: 1,
    ATTRIBUTE_KEY_MAX: 100,

    ATTRIBUTE_STRING_MIN: 0,          // ✅ aligned with model (empty allowed)
    ATTRIBUTE_STRING_MAX: 500,

    ATTRIBUTE_NUMBER_MIN: -9_999_999_999.99,
    ATTRIBUTE_NUMBER_MAX: 9_999_999_999.99,
    ATTRIBUTE_NUMBER_DECIMAL_PLACES: 4,

    MAX_VARIANTS: 100,

});


/* =========================================================
   HELPERS
========================================================= */

const isPlainObject = (value) => {
    return (
        value !== null &&
        typeof value === "object" &&
        !Array.isArray(value) &&
        (
            Object.getPrototypeOf(value) === Object.prototype ||
            Object.getPrototypeOf(value) === null
        )
    );
};

const isProvided = (value) => {
    return (
        value !== undefined &&
        value !== null &&
        !(
            typeof value === "string" &&
            value.trim() === ""
        )
    );
};

const isNonEmptyString = (value) => {
    return (
        typeof value === "string" &&
        value.trim().length > 0
    );
};

const normalizeOptionalString = (value) => {
    if (value === undefined || value === null) return null;
    if (typeof value !== "string") return value;
    const normalized = value.trim();
    return normalized === "" ? null : normalized;
};

const normalizeString = (value) => {
    if (typeof value !== "string") return value;
    return value.trim();
};

const isValidNumber = (value) => {
    return (
        typeof value === "number" &&
        Number.isFinite(value)
    );
};

const isValidInteger = (value) => {
    return (
        typeof value === "number" &&
        Number.isFinite(value) &&
        Number.isInteger(value)
    );
};

const isWithinRange = (value, min, max) => {
    return isValidNumber(value) && value >= min && value <= max;
};

const isIntegerWithinRange = (value, min, max) => {
    return isValidInteger(value) && value >= min && value <= max;
};

/**
 * Maximum decimal places.
 *
 * Uses toFixed() to avoid float-drift artifacts from
 * JavaScript's binary representation (e.g. 0.1 + 0.2).
 */
const hasMaxDecimalPlaces = (value, maxDecimalPlaces) => {
    if (!isValidNumber(value)) return false;

    const valueString = value.toString();

    if (valueString.toLowerCase().includes("e")) {
        // Scientific notation is deliberately rejected for money fields.
        return false;
    }

    const decimalPart = valueString.split(".")[1];

    if (!decimalPart) return true;

    return decimalPart.length <= maxDecimalPlaces;
};

const isValidUUIDv4 = (value) => {
    if (typeof value !== "string") return false;

    return /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
        .test(value.trim());
};

/**
 * ✅ SECURITY FIX:
 * Reject protocol-relative URLs (//host/path) which can
 * silently load external content.
 */
const isValidImageUrl = (value) => {
    if (typeof value !== "string") return false;

    const url = value.trim();

    if (url === "") return false;

    /* Absolute HTTP(S) URL */
    const isAbsoluteUrl = /^https?:\/\/[^\s]+$/i.test(url);

    /* Relative path: starts with a single "/" but NOT "//" */
    const isRelativePath =
        url.startsWith("/") && !url.startsWith("//")
            ? /^\/[^\s\\]+$/.test(url)
            : false;

    return isAbsoluteUrl || isRelativePath;
};

const shouldValidateField = (payload, field, partial = false) => {
    if (!partial) return true;
    return Object.prototype.hasOwnProperty.call(payload, field);
};

const hasOwn = (object, field) => {
    return (
        isPlainObject(object) &&
        Object.prototype.hasOwnProperty.call(object, field)
    );
};


/* =========================================================
   REQUIRED FIELD VALIDATION
========================================================= */

const validateRequiredStringField = (
    payload,
    field,
    min,
    max,
    errors,
    label = field
) => {
    const value = payload[field];

    if (!isProvided(value)) {
        errors[field] = `${label} is required.`;
        return;
    }

    if (typeof value !== "string") {
        errors[field] = `${label} must be text.`;
        return;
    }

    const normalized = value.trim();

    if (normalized.length < min || normalized.length > max) {
        errors[field] =
            `${label} must be between ${min} and ${max} characters.`;
    }
};

const validateRequiredNumberField = (
    payload,
    field,
    min,
    max,
    errors,
    label = field,
    decimalPlaces = null
) => {
    const value = payload[field];

    if (!isProvided(value)) {
        errors[field] = `${label} is required.`;
        return;
    }

    if (!isValidNumber(value)) {
        errors[field] = `${label} must be a valid number.`;
        return;
    }

    if (value < min || value > max) {
        errors[field] = `${label} must be between ${min} and ${max}.`;
        return;
    }

    if (
        decimalPlaces !== null &&
        !hasMaxDecimalPlaces(value, decimalPlaces)
    ) {
        errors[field] =
            `${label} cannot have more than ${decimalPlaces} decimal places.`;
    }
};

const validateRequiredIntegerField = (
    payload,
    field,
    min,
    max,
    errors,
    label = field
) => {
    const value = payload[field];

    if (!isProvided(value)) {
        errors[field] = `${label} is required.`;
        return;
    }

    if (!isValidInteger(value)) {
        errors[field] = `${label} must be a whole number.`;
        return;
    }

    if (value < min || value > max) {
        errors[field] = `${label} must be between ${min} and ${max}.`;
    }
};

const validateRequiredFields = (
    payload,
    errors,
    {
        partial = false,
        requiredFields = REQUIRED_FIELDS,
    } = {}
) => {
    if (!Array.isArray(requiredFields)) {
        errors.requiredFields = "requiredFields must be an array.";
        return;
    }

    const uniqueFields = [...new Set(requiredFields)];

    uniqueFields.forEach((field) => {
        if (!ALLOWED_FIELDS.includes(field)) {
            errors.requiredFields =
                `Unsupported required field '${field}'.`;
            return;
        }

        if (partial && !hasOwn(payload, field)) return;

        const rule = REQUIRED_FIELD_RULES[field];

        if (!rule) {
            if (!isProvided(payload[field])) {
                errors[field] = `${field} is required.`;
            }
            return;
        }

        if (rule.type === "string") {
            validateRequiredStringField(
                payload,
                field,
                rule.min,
                rule.max,
                errors,
                field === "name" ? "Variant name" : field
            );
            return;
        }

        if (rule.type === "number") {
            validateRequiredNumberField(
                payload,
                field,
                rule.min,
                rule.max,
                errors,
                field === "price" ? "Variant price" : field,
                rule.decimalPlaces ?? null
            );
            return;
        }

        if (rule.type === "integer") {
            validateRequiredIntegerField(
                payload,
                field,
                rule.min,
                rule.max,
                errors,
                field === "stock" ? "Variant stock" : field
            );
        }
    });
};


/* =========================================================
   OPTIONAL TEXT FIELD
========================================================= */

const validateOptionalTextField = (
    payload,
    field,
    min,
    max,
    errors,
    {
        label = field,
        partial = false,
    } = {}
) => {
    if (!shouldValidateField(payload, field, partial)) return null;

    const value = payload[field];

    if (!isProvided(value)) return null;

    if (typeof value !== "string") {
        errors[field] = `${label} must be text.`;
        return null;
    }

    const normalized = value.trim();

    if (normalized.length < min || normalized.length > max) {
        errors[field] =
            `${label} must be between ${min} and ${max} characters.`;
        return null;
    }

    return normalized;
};


/* =========================================================
   SKU VALIDATION
========================================================= */

const validateSKU = (payload, errors, partial = false) => {
    if (!shouldValidateField(payload, "sku", partial)) return null;

    const value = payload.sku;

    if (!isProvided(value)) return null;

    if (typeof value !== "string") {
        errors.sku = "SKU must be text.";
        return null;
    }

    const sku = value.trim().toUpperCase();

    if (sku.length < LIMITS.SKU_MIN || sku.length > LIMITS.SKU_MAX) {
        errors.sku =
            `SKU must be between ${LIMITS.SKU_MIN} and ${LIMITS.SKU_MAX} characters.`;
        return null;
    }

    if (!/^[A-Z0-9_-]+$/.test(sku)) {
        errors.sku =
            "SKU may contain only letters, numbers, underscores and hyphens.";
        return null;
    }

    return sku;
};


/* =========================================================
   PRODUCT ID VALIDATION
========================================================= */

const validateProductId = (payload, errors, partial = false) => {
    if (!shouldValidateField(payload, "productId", partial)) return null;

    const value = payload.productId;

    if (!isProvided(value)) return null;

    if (!isValidUUIDv4(value)) {
        errors.productId = "productId must be a valid UUID v4.";
        return null;
    }

    return value.trim().toLowerCase();
};


/* =========================================================
   UNIT VALIDATION
========================================================= */

const validateUnit = (payload, errors, partial = false) => {
    if (!shouldValidateField(payload, "unit", partial)) return null;

    const value = payload.unit;

    if (!isProvided(value)) return null;

    if (typeof value !== "string") {
        errors.unit = "Variant unit must be text.";
        return null;
    }

    const unit = value.trim();

    if (unit.length < LIMITS.UNIT_MIN || unit.length > LIMITS.UNIT_MAX) {
        errors.unit =
            `Variant unit must be between ${LIMITS.UNIT_MIN} and ${LIMITS.UNIT_MAX} characters.`;
        return null;
    }

    /* ✅ Normalize to uppercase (matches model's setter) */
    return unit.toUpperCase();
};


/* =========================================================
   OLD PRICE VALIDATION
========================================================= */

const validateOldPrice = (payload, errors, partial = false) => {
    if (!shouldValidateField(payload, "oldPrice", partial)) return null;

    const value = payload.oldPrice;

    if (!isProvided(value)) return null;

    if (!isValidNumber(value)) {
        errors.oldPrice = "Variant old price must be a valid number.";
        return null;
    }

    if (value < LIMITS.OLD_PRICE_MIN || value > LIMITS.OLD_PRICE_MAX) {
        errors.oldPrice =
            `Variant old price must be between ${LIMITS.OLD_PRICE_MIN} and ${LIMITS.OLD_PRICE_MAX}.`;
        return null;
    }

    if (!hasMaxDecimalPlaces(value, LIMITS.OLD_PRICE_DECIMAL_PLACES)) {
        errors.oldPrice =
            `Variant old price cannot have more than ${LIMITS.OLD_PRICE_DECIMAL_PLACES} decimal places.`;
        return null;
    }

    /*
     * Cross-field: oldPrice >= price.
     * NOTE: Full cross-check lives in validatePriceRelationship()
     * so partial updates can be handled consistently.
     */
    if (isValidNumber(payload.price) && value < payload.price) {
        errors.oldPrice =
            "Variant old price must be greater than or equal to the current price.";
        return null;
    }

    return value;
};


/* =========================================================
   IMAGE VALIDATION
========================================================= */

const validateImage = (payload, errors, partial = false) => {
    if (!shouldValidateField(payload, "image", partial)) return null;

    const value = payload.image;

    if (!isProvided(value)) return null;

    if (typeof value !== "string") {
        errors.image = "Variant image must be text.";
        return null;
    }

    const image = value.trim();

    if (image.length < LIMITS.IMAGE_MIN || image.length > LIMITS.IMAGE_MAX) {
        errors.image =
            `Variant image must be between ${LIMITS.IMAGE_MIN} and ${LIMITS.IMAGE_MAX} characters.`;
        return null;
    }

    if (!isValidImageUrl(image)) {
        errors.image =
            "Variant image must be a valid HTTP/HTTPS URL or relative path.";
        return null;
    }

    return image;
};


/* =========================================================
   STATUS VALIDATION
========================================================= */

const validateStatus = (payload, errors, partial = false) => {
    if (!shouldValidateField(payload, "status", partial)) return null;

    const value = payload.status;

    if (!isProvided(value)) return null;

    if (typeof value !== "string") {
        errors.status = "Variant status must be text.";
        return null;
    }

    const status = value.trim().toUpperCase();

    if (!VARIANT_STATUSES.includes(status)) {
        errors.status =
            `Variant status must be one of: ${VARIANT_STATUSES.join(", ")}.`;
        return null;
    }

    return status;
};


/* =========================================================
   ATTRIBUTE VALIDATION
========================================================= */

const validateAttributes = (attributes, errors) => {
    if (attributes === undefined || attributes === null) return null;

    if (!isPlainObject(attributes)) {
        errors.attributes = "Variant attributes must be an object.";
        return null;
    }

    const keys = Object.keys(attributes);

    if (keys.length > LIMITS.MAX_ATTRIBUTES) {
        errors.attributes =
            `Maximum ${LIMITS.MAX_ATTRIBUTES} attributes are allowed.`;
        return null;
    }

    const normalizedAttributes = {};
    const normalizedKeySet = new Set();

    for (const originalKey of keys) {
        const trimmedKey = originalKey.trim();

        if (!trimmedKey) {
            errors.attributes = "Attribute keys cannot be empty.";
            return null;
        }

        if (
            trimmedKey.length < LIMITS.ATTRIBUTE_KEY_MIN ||
            trimmedKey.length > LIMITS.ATTRIBUTE_KEY_MAX
        ) {
            errors.attributes =
                `Attribute keys must be between ${LIMITS.ATTRIBUTE_KEY_MIN} and ${LIMITS.ATTRIBUTE_KEY_MAX} characters.`;
            return null;
        }

        const normalizedKey = trimmedKey.toLowerCase();

        if (normalizedKeySet.has(normalizedKey)) {
            errors.attributes =
                `Duplicate attribute key '${trimmedKey}'.`;
            return null;
        }

        normalizedKeySet.add(normalizedKey);

        const value = attributes[originalKey];

        /* Allowed types: string / number / boolean */
        if (
            typeof value !== "string" &&
            typeof value !== "number" &&
            typeof value !== "boolean"
        ) {
            errors.attributes =
                `Attribute '${trimmedKey}' must be a string, number, or boolean.`;
            return null;
        }

        /* NUMBER */
        if (typeof value === "number") {
            if (!Number.isFinite(value)) {
                errors.attributes =
                    `Attribute '${trimmedKey}' must contain a finite number.`;
                return null;
            }

            if (
                value < LIMITS.ATTRIBUTE_NUMBER_MIN ||
                value > LIMITS.ATTRIBUTE_NUMBER_MAX
            ) {
                errors.attributes =
                    `Attribute '${trimmedKey}' must be between ${LIMITS.ATTRIBUTE_NUMBER_MIN} and ${LIMITS.ATTRIBUTE_NUMBER_MAX}.`;
                return null;
            }

            if (
                !hasMaxDecimalPlaces(
                    value,
                    LIMITS.ATTRIBUTE_NUMBER_DECIMAL_PLACES
                )
            ) {
                errors.attributes =
                    `Attribute '${trimmedKey}' cannot have more than ${LIMITS.ATTRIBUTE_NUMBER_DECIMAL_PLACES} decimal places.`;
                return null;
            }

            normalizedAttributes[trimmedKey] = value;
            continue;
        }

        /* BOOLEAN */
        if (typeof value === "boolean") {
            normalizedAttributes[trimmedKey] = value;
            continue;
        }

        /* STRING */
        const normalizedValue = value.trim();

        /* ✅ MODEL ALIGNMENT: empty strings are allowed */
        if (normalizedValue.length < LIMITS.ATTRIBUTE_STRING_MIN) {
            errors.attributes =
                `Attribute '${trimmedKey}' must contain at least ${LIMITS.ATTRIBUTE_STRING_MIN} character(s).`;
            return null;
        }

        if (normalizedValue.length > LIMITS.ATTRIBUTE_STRING_MAX) {
            errors.attributes =
                `Attribute '${trimmedKey}' cannot exceed ${LIMITS.ATTRIBUTE_STRING_MAX} characters.`;
            return null;
        }

        normalizedAttributes[trimmedKey] = normalizedValue;
    }

    return normalizedAttributes;
};


/* =========================================================
   UNKNOWN FIELD VALIDATION
========================================================= */

const validateUnknownFields = (payload, errors) => {
    Object.keys(payload).forEach((field) => {
        if (!ALLOWED_FIELDS.includes(field)) {
            errors[field] =
                `Unknown variant field '${field}' is not allowed.`;
        }
    });
};


/* =========================================================
   VALIDATE CROSS-FIELD PRICE RELATION
========================================================= */

const validatePriceRelationship = (payload, errors) => {
    if (!isValidNumber(payload.price)) return;
    if (!isProvided(payload.oldPrice)) return;
    if (!isValidNumber(payload.oldPrice)) return;

    if (payload.oldPrice < payload.price) {
        errors.oldPrice =
            "Variant old price must be greater than or equal to the current price.";
    }
};


/* =========================================================
   NORMALIZE VARIANT
========================================================= */

const normalizeVariantPayload = (payload) => {
    const normalized = { ...payload };

    /* Required strings */
    if (typeof normalized.name === "string") {
        normalized.name = normalized.name.trim();
    }

    /* Product ID */
    if (typeof normalized.productId === "string") {
        normalized.productId = normalized.productId.trim().toLowerCase();
    }

    /* SKU */
    if (typeof normalized.sku === "string") {
        normalized.sku = normalized.sku.trim().toUpperCase();
    }

    /* ✅ Optional text fields → blank becomes null */
    ["color", "size", "material", "weight", "image"].forEach((field) => {
        if (typeof normalized[field] === "string") {
            normalized[field] = normalizeOptionalString(normalized[field]);
        }
    });

    /* Unit → uppercase default PCS */
    if (typeof normalized.unit === "string") {
        const trimmed = normalized.unit.trim();
        normalized.unit =
            trimmed === "" ? "PCS" : trimmed.toUpperCase();
    }

    /* Status */
    if (typeof normalized.status === "string") {
        normalized.status = normalized.status.trim().toUpperCase();
    }

    /* Attributes */
    if (isPlainObject(normalized.attributes)) {
        const attributes = {};
        Object.entries(normalized.attributes).forEach(([key, value]) => {
            const normalizedKey = key.trim();
            attributes[normalizedKey] =
                typeof value === "string" ? value.trim() : value;
        });
        normalized.attributes = attributes;
    }

    return normalized;
};


/* =========================================================
   MAIN VARIANT PAYLOAD VALIDATOR
========================================================= */

const validateVariantPayload = (payload = {}, options = {}) => {
    const {
        partial = false,
        requiredFields = REQUIRED_FIELDS,
    } = options;

    const errors = {};

    /* PAYLOAD */
    if (!isPlainObject(payload)) {
        return {
            valid: false,
            errors: { variant: "Variant must be an object." },
            normalized: null,
        };
    }

    /* UNKNOWN FIELDS */
    validateUnknownFields(payload, errors);

    /* REQUIRED (*) FIELDS */
    validateRequiredFields(payload, errors, { partial, requiredFields });

    /* FIELD VALIDATORS */
    const normalizedProductId = validateProductId(payload, errors, partial);
    const normalizedSKU = validateSKU(payload, errors, partial);
    const normalizedUnit = validateUnit(payload, errors, partial);
    const normalizedOldPrice = validateOldPrice(payload, errors, partial);
    const normalizedImage = validateImage(payload, errors, partial);
    const normalizedStatus = validateStatus(payload, errors, partial);

    const normalizedColor = validateOptionalTextField(
        payload, "color", LIMITS.COLOR_MIN, LIMITS.COLOR_MAX, errors,
        { label: "Color", partial }
    );

    const normalizedSize = validateOptionalTextField(
        payload, "size", LIMITS.SIZE_MIN, LIMITS.SIZE_MAX, errors,
        { label: "Size", partial }
    );

    const normalizedMaterial = validateOptionalTextField(
        payload, "material", LIMITS.MATERIAL_MIN, LIMITS.MATERIAL_MAX, errors,
        { label: "Material", partial }
    );

    const normalizedWeight = validateOptionalTextField(
        payload, "weight", LIMITS.WEIGHT_MIN, LIMITS.WEIGHT_MAX, errors,
        { label: "Weight", partial }
    );

    /* ATTRIBUTES */
    let normalizedAttributes = null;
    if (shouldValidateField(payload, "attributes", partial)) {
        normalizedAttributes = validateAttributes(payload.attributes, errors);
    }

    /* CROSS-FIELD */
    validatePriceRelationship(payload, errors);

    /* NORMALIZED RESULT */
    let normalized = null;

    if (Object.keys(errors).length === 0) {
        normalized = normalizeVariantPayload(payload);

        /* ✅ Always apply normalized value when field was present */
        if (hasOwn(payload, "productId")) {
            normalized.productId = normalizedProductId;
        }

        if (hasOwn(payload, "sku")) {
            normalized.sku = normalizedSKU;
        }

        if (hasOwn(payload, "unit")) {
            normalized.unit = normalizedUnit ?? "PCS";
        }

        if (hasOwn(payload, "oldPrice")) {
            normalized.oldPrice = normalizedOldPrice;
        }

        if (hasOwn(payload, "image")) {
            normalized.image = normalizedImage;
        }

        if (hasOwn(payload, "status")) {
            normalized.status = normalizedStatus;
        }

        if (hasOwn(payload, "color")) {
            normalized.color = normalizedColor;
        }

        if (hasOwn(payload, "size")) {
            normalized.size = normalizedSize;
        }

        if (hasOwn(payload, "material")) {
            normalized.material = normalizedMaterial;
        }

        if (hasOwn(payload, "weight")) {
            normalized.weight = normalizedWeight;
        }

        if (hasOwn(payload, "attributes")) {
            normalized.attributes = normalizedAttributes;
        }
    }

    return {
        valid: Object.keys(errors).length === 0,
        errors,
        normalized,
    };
};


/* =========================================================
   VALIDATE VARIANT ARRAY
========================================================= */

const validateVariantArray = (variants = [], options = {}) => {
    const errors = [];

    /* ARRAY TYPE */
    if (!Array.isArray(variants)) {
        return {
            valid: false,
            errors: ["Variants must be an array."],
            normalized: null,
        };
    }

    /* MAX VARIANTS */
    if (variants.length > LIMITS.MAX_VARIANTS) {
        return {
            valid: false,
            errors: [
                `Maximum ${LIMITS.MAX_VARIANTS} variants are allowed.`,
            ],
            normalized: null,
        };
    }

    const skuSet = new Set();
    const normalizedVariants = [];

    variants.forEach((variant, index) => {
        const result = validateVariantPayload(variant, options);

        if (!result.valid) {
            errors.push({
                index,
                errors: result.errors,
            });
        }

        /* Duplicate SKU (case-insensitive) */
        if (
            isPlainObject(variant) &&
            isProvided(variant.sku) &&
            typeof variant.sku === "string"
        ) {
            const sku = variant.sku.trim().toUpperCase();

            const validSKU =
                sku.length >= LIMITS.SKU_MIN &&
                sku.length <= LIMITS.SKU_MAX &&
                /^[A-Z0-9_-]+$/.test(sku);

            if (validSKU) {
                if (skuSet.has(sku)) {
                    errors.push({
                        index,
                        errors: { sku: "Duplicate variant SKU." },
                    });
                } else {
                    skuSet.add(sku);
                }
            }
        }

        normalizedVariants.push(
            result.normalized !== null ? result.normalized : null
        );
    });

    return {
        valid: errors.length === 0,
        errors,
        normalized:
            errors.length === 0 ? normalizedVariants : null,
    };
};


/* =========================================================
   EXPORTS
========================================================= */

module.exports = {

    /* FIELD CONTRACT */
    REQUIRED_FIELDS,
    REQUIRED_FIELD_RULES,
    OPTIONAL_FIELDS,
    ALLOWED_FIELDS,

    /* ENUMS */
    VARIANT_STATUSES,

    /* LIMITS */
    LIMITS,

    /* HELPERS */
    isPlainObject,
    isProvided,
    isNonEmptyString,
    normalizeOptionalString,
    normalizeString,
    isValidNumber,
    isValidInteger,
    isWithinRange,
    isIntegerWithinRange,
    hasMaxDecimalPlaces,
    isValidUUIDv4,
    isValidImageUrl,
    shouldValidateField,
    hasOwn,

    /* FIELD VALIDATORS */
    validateRequiredFields,
    validateRequiredStringField,
    validateRequiredNumberField,
    validateRequiredIntegerField,
    validateOptionalTextField,
    validateSKU,
    validateProductId,
    validateUnit,
    validateOldPrice,
    validateImage,
    validateStatus,
    validateAttributes,
    validateUnknownFields,
    validatePriceRelationship,

    /* NORMALIZATION */
    normalizeVariantPayload,

    /* MAIN VALIDATORS */
    validateVariantPayload,
    validateVariantArray,

};