"use strict";

/**
 * =========================================================
 * SJR CROWNIA
 * UPDATE PRODUCT SERVICE
 * =========================================================
 *
 * FILE:
 * src/services/product/productUpdateService.js
 *
 * CURRENCY POLICY
 * ---------------------------------------------------------
 * • Only Indian Rupee (INR) is accepted.
 * • Any other currency (USD, EUR, GBP, ...) is rejected.
 *
 * PURPOSE
 * ---------------------------------------------------------
 * Update an existing seller product and all product-child
 * entities inside ONE Sequelize transaction.
 *
 * RULES
 * ---------------------------------------------------------
 * • Normal update = partial update
 * • Submit = complete validation
 * • productType = REQUIRED on submit
 * • PENDING products are locked
 * • sellerId comes only from authenticated JWT
 * • productId comes only from server route/context
 * • id/productId/sellerId/status/isDraft are protected
 * • unit must exist in Unit Master
 * • lowStockAlert <= stockQuantity
 * • minimumOrderQty <= stockQuantity
 * • ✅ Nutrition is FOOD_DAIRY-only
 * • all child validation happens before destructive replace
 * • transaction rollback protects partial updates
 * =========================================================
 */

/* =========================================================
   MODELS
========================================================= */

const { sequelize } = require("../../../models");
const { lockProductUnitsForUse } = require("./productUnitService");

const Product = require("../../../models/seller/product/Product");
const ProductMedia = require("../../../models/seller/product/ProductMedia");
const ProductVariant = require("../../../models/seller/product/ProductVariant");
const ProductSpecification = require("../../../models/seller/product/ProductSpecification");
const ProductDetail = require("../../../models/seller/product/ProductDetail");
const ProductUsageStep = require("../../../models/seller/product/ProductUsageStep");
const ProductNutrition = require("../../../models/seller/product/ProductNutrition");
const ProductShipping = require("../../../models/seller/product/ProductShipping");
const ProductOffer = require("../../../models/seller/product/ProductOffer");
const ProductCoupon = require("../../../models/seller/product/ProductCoupon");
const ProductReward = require("../../../models/seller/product/ProductReward");
const ProductReturnPolicy = require("../../../models/seller/product/ProductReturnPolicy");
const ProductWarranty = require("../../../models/seller/product/ProductWarranty");
const ProductCompliance = require("../../../models/seller/product/ProductCompliance");

/* =========================================================
   PRODUCT VALIDATION SERVICE
========================================================= */

const {
    createError,
    isPlainObject,
    validateSellerId,
    validateUUID,
    getOwnedProduct,
    validateBasicProductPayload,
    validateProductCrossFields,
    validateCategoryHierarchy,
    validateProductSku,
    validateUnitExists,
    validateVariants,
    validateVariantSkus,
    validateMedia,
    validateNutrition,
} = require("./productValidationService");

/* =========================================================
   ✅ LOCAL ERROR BUILDER
   ---------------------------------------------------------
   The central createError(message, status) signature does not
   accept a code or details. We wrap it here so every call in
   this file can pass (message, status, code, details) and we
   still attach the extra metadata to the thrown error.
========================================================= */

function buildError(message, status = 422, code = null, details = null) {
    const error = createError(message, status);
    if (code) error.code = code;
    if (details !== null && details !== undefined) error.details = details;
    return error;
}

/* =========================================================
   CURRENCY — INDIA ONLY
========================================================= */

const DEFAULT_CURRENCY = "INR";
const ALLOWED_CURRENCIES = Object.freeze(["INR"]);

/* =========================================================
   ✅ DEFAULT SHIPPING METHOD
========================================================= */

const DEFAULT_SHIPPING_METHOD = "STANDARD";

/* =========================================================
   ENUMS
========================================================= */

const PRODUCT_TYPES = Object.freeze([
    "FOOD_DAIRY",
    "GROCERY",
    "ELECTRONICS",
    "MOBILES",
    "FASHION",
    "FURNITURE",
    "BEAUTY",
    "SPORTS",
    "AUTOMOTIVE",
    "BOOKS",
    "TOYS",
    "JEWELLERY",
    "PET",
    "GARDEN",
    "DIGITAL",
    "GENERAL",
]);

const PRODUCT_TYPE_SET = new Set(PRODUCT_TYPES);

const VARIANT_STATUSES = Object.freeze(["ACTIVE", "INACTIVE"]);
const OFFER_TYPES = Object.freeze(["FLAT", "PERCENTAGE"]);
const COUPON_TYPES = Object.freeze(["FLAT", "PERCENTAGE"]);
const VEG_TYPES = Object.freeze(["VEG", "NON_VEG", "EGG", "NOT_APPLICABLE"]);

/* ✅ nutrition is FOOD_DAIRY-only */
const NUTRITION_ALLOWED_PRODUCT_TYPES = Object.freeze(["FOOD_DAIRY"]);
const NUTRITION_ALLOWED_TYPE_SET = new Set(NUTRITION_ALLOWED_PRODUCT_TYPES);

/* =========================================================
   ✅ CHILD SECTIONS
   ---------------------------------------------------------
   These keys must be stripped out of the body before passing
   it to validateBasicProductPayload(), because that function
   only knows about top-level product columns.
========================================================= */

const PRODUCT_CHILD_SECTIONS = Object.freeze([
    "media",
    "variants",
    "specifications",
    "details",
    "usageSteps",
    "nutrition",
    "shipping",
    "offer",
    "coupon",
    "reward",
    "returnPolicy",
    "warranty",
    "compliance",
]);

/* =========================================================
   ✅ NUTRITION ALLOWED FIELDS
   ---------------------------------------------------------
   manufacturingDate / expiryDate are NOT included — those
   columns were removed from ProductNutrition.
========================================================= */

const NUTRITION_ALLOWED_FIELDS = Object.freeze([
    "vegType",
    "ingredients",
    "allergens",
    "nutritionData",
    "servingSize",
    "netQuantity",
    "batchNumber",
    "fssaiLicense",
    "storageInstructions",
]);

/* =========================================================
   ✅ SHIPPING ALLOWED FIELDS
========================================================= */

const SHIPPING_ALLOWED_FIELDS = Object.freeze([
    "freeShipping",
    "shippingAvailable",
    "autoIncreaseShipDate",
    "deliveryInformation",
    "shippingMethod",
    "shippingCharge",
    "earliestDelivery",
    "maximumDelivery",
    "shippingFrom",
    "codAvailable",
    "weight",
    "length",
    "width",
    "height",
    "packageType",
    "shippingRegions",
    "shippingRestrictions",
]);

/* =========================================================
   LIMITS
========================================================= */

const LIMITS = Object.freeze({
    /* PRODUCT */
    PRODUCT_NAME_MIN: 2,
    PRODUCT_NAME_MAX: 180,

    PRODUCT_TYPE_MIN: 2,
    PRODUCT_TYPE_MAX: 40,

    PRODUCT_PRICE_MIN: 0.01,
    PRODUCT_PRICE_MAX: 9999999999.99,

    PRODUCT_STOCK_MIN: 0,
    PRODUCT_STOCK_MAX: 1000000000,

    PRODUCT_LOW_STOCK_MIN: 0,
    PRODUCT_LOW_STOCK_MAX: 1000000000,

    PRODUCT_MIN_ORDER_MIN: 1,
    PRODUCT_MIN_ORDER_MAX: 10,

    PRODUCT_DECIMAL_PLACES: 2,

    /* CURRENCY — INDIA ONLY */
    CURRENCY_MIN: 3,
    CURRENCY_MAX: 10,

    /* VARIANT */
    VARIANT_NAME_MIN: 2,
    VARIANT_NAME_MAX: 120,

    VARIANT_SKU_MIN: 2,
    VARIANT_SKU_MAX: 100,

    VARIANT_PRICE_MIN: 0.01,
    VARIANT_PRICE_MAX: 9999999999.99,

    VARIANT_STOCK_MIN: 0,
    VARIANT_STOCK_MAX: 1000000000,

    VARIANT_OLD_PRICE_MIN: 0.01,
    VARIANT_OLD_PRICE_MAX: 9999999999.99,

    VARIANT_COLOR_MIN: 2,
    VARIANT_COLOR_MAX: 80,

    VARIANT_SIZE_MIN: 1,
    VARIANT_SIZE_MAX: 80,

    VARIANT_MATERIAL_MIN: 2,
    VARIANT_MATERIAL_MAX: 100,

    /* WEIGHT — accepts grams (0 .. 1,000,000 g = 1000 kg) */
    VARIANT_WEIGHT_MIN: 0,
    VARIANT_WEIGHT_MAX: 1000000,

    VARIANT_UNIT_MIN: 1,
    VARIANT_UNIT_MAX: 40,

    VARIANT_IMAGE_MIN: 1,
    VARIANT_IMAGE_MAX: 1000,

    VARIANT_ATTRIBUTES_MAX: 50,

    VARIANT_DECIMAL_PLACES: 2,

    /* MEDIA */
    MEDIA_MAX: 20,
    MEDIA_URL_MIN: 1,
    MEDIA_URL_MAX: 1000,
    MEDIA_TITLE_MIN: 2,
    MEDIA_TITLE_MAX: 180,
    MEDIA_SORT_MIN: 0,
    MEDIA_SORT_MAX: 1000,
    MEDIA_MAX_MAIN_IMAGES: 1,
    MEDIA_MAX_GALLERY_IMAGES: 5,
    MEDIA_MAX_VIDEOS: 5,
    MEDIA_MAX_VIDEO_THUMBNAILS: 5,

    /* SPECIFICATIONS */
    SPECIFICATIONS_MAX: 100,
    SPECIFICATION_GROUP_MIN: 2,
    SPECIFICATION_GROUP_MAX: 100,
    SPECIFICATION_KEY_MIN: 2,
    SPECIFICATION_KEY_MAX: 120,
    SPECIFICATION_VALUE_MIN: 1,
    SPECIFICATION_VALUE_MAX: 5000,
    SPECIFICATION_SORT_MIN: 0,
    SPECIFICATION_SORT_MAX: 1000,

    /* USAGE STEPS */
    USAGE_STEPS_MAX: 100,
    USAGE_STEP_NUMBER_MIN: 1,
    USAGE_STEP_NUMBER_MAX: 100,
    USAGE_STEP_TITLE_MIN: 2,
    USAGE_STEP_TITLE_MAX: 150,
    USAGE_STEP_DESCRIPTION_MIN: 5,
    USAGE_STEP_DESCRIPTION_MAX: 5000,

    /* DETAILS */
    DETAIL_TEXT_MIN: 2,
    DETAIL_TEXT_MAX: 10000,
    DETAIL_MATERIALS_MIN: 2,
    DETAIL_MATERIALS_MAX: 2000,
    DETAIL_IMPORTANT_INFO_MIN: 2,
    DETAIL_IMPORTANT_INFO_MAX: 10000,
    DETAIL_HIGHLIGHTS_MAX: 20,
    DETAIL_HIGHLIGHT_MIN: 2,
    DETAIL_HIGHLIGHT_MAX: 200,
    DETAIL_FEATURES_MAX: 30,
    DETAIL_FEATURE_MIN: 2,
    DETAIL_FEATURE_MAX: 200,

    /* SHIPPING */
    SHIPPING_INFORMATION_MIN: 2,
    SHIPPING_INFORMATION_MAX: 5000,
    SHIPPING_METHOD_MIN: 2,
    SHIPPING_METHOD_MAX: 100,
    SHIPPING_FROM_MIN: 2,
    SHIPPING_FROM_MAX: 180,
    SHIPPING_CHARGE_MIN: 0,
    SHIPPING_CHARGE_MAX: 9999999999.99,
    SHIPPING_WEIGHT_MIN: 0.001,
    SHIPPING_WEIGHT_MAX: 100000,
    SHIPPING_DIMENSION_MIN: 0.1,
    SHIPPING_DIMENSION_MAX: 100000,
    SHIPPING_PACKAGE_TYPE_MIN: 2,
    SHIPPING_PACKAGE_TYPE_MAX: 60,
    SHIPPING_REGIONS_MAX: 100,
    SHIPPING_REGION_MIN: 2,
    SHIPPING_REGION_MAX: 100,
    SHIPPING_RESTRICTIONS_MIN: 2,
    SHIPPING_RESTRICTIONS_MAX: 5000,
    SHIPPING_DECIMAL_PLACES: 3,

    /* OFFER */
    OFFER_TITLE_MIN: 2,
    OFFER_TITLE_MAX: 180,
    OFFER_VALUE_MIN: 0.01,
    OFFER_VALUE_MAX: 9999999999.99,
    OFFER_PERCENTAGE_MIN: 0.01,
    OFFER_PERCENTAGE_MAX: 100,
    OFFER_MIN_QTY_MIN: 1,
    OFFER_MIN_QTY_MAX: 1000000,
    OFFER_MAX_DISCOUNT_MIN: 0.01,
    OFFER_MAX_DISCOUNT_MAX: 9999999999.99,
    OFFER_USAGE_LIMIT_MIN: 1,
    OFFER_USAGE_LIMIT_MAX: 1000000000,
    OFFER_DECIMAL_PLACES: 2,

    /* COUPON */
    COUPON_CODE_MIN: 3,
    COUPON_CODE_MAX: 80,
    COUPON_MINIMUM_ORDER_MIN: 0,
    COUPON_MINIMUM_ORDER_MAX: 9999999999.99,
    COUPON_DISCOUNT_MIN: 0.01,
    COUPON_DISCOUNT_MAX: 9999999999.99,
    COUPON_MAXIMUM_DISCOUNT_MIN: 0.01,
    COUPON_MAXIMUM_DISCOUNT_MAX: 9999999999.99,
    COUPON_USAGE_LIMIT_MIN: 1,
    COUPON_USAGE_LIMIT_MAX: 1000000000,
    COUPON_PER_USER_LIMIT_MIN: 1,
    COUPON_PER_USER_LIMIT_MAX: 1000,
    COUPON_APPLICABLE_PRODUCTS_MAX: 500,
    COUPON_APPLICABLE_CATEGORIES_MAX: 200,
    COUPON_DECIMAL_PLACES: 2,

    /* REWARD */
    REWARD_COINS_MIN: 0,
    REWARD_COINS_MAX: 1000000000,
    REWARD_ELIGIBILITY_RULES_MIN: 2,
    REWARD_ELIGIBILITY_RULES_MAX: 5000,

    /* RETURN */
    RETURN_POLICY_TEXT_MIN: 2,
    RETURN_POLICY_TEXT_MAX: 5000,
    REFUND_METHOD_MIN: 2,
    REFUND_METHOD_MAX: 100,
    RETURN_WINDOW_MIN: 1,
    RETURN_WINDOW_MAX: 365,
    NON_RETURNABLE_CONDITIONS_MIN: 2,
    NON_RETURNABLE_CONDITIONS_MAX: 5000,
    REFUND_PROCESSING_TIME_MIN: 2,
    REFUND_PROCESSING_TIME_MAX: 100,

    /* WARRANTY */
    WARRANTY_DURATION_MIN: 2,
    WARRANTY_DURATION_MAX: 80,
    WARRANTY_TYPE_MIN: 2,
    WARRANTY_TYPE_MAX: 80,
    WARRANTY_PROVIDER_MIN: 2,
    WARRANTY_PROVIDER_MAX: 180,
    WARRANTY_DESCRIPTION_MIN: 5,
    WARRANTY_DESCRIPTION_MAX: 5000,
    WARRANTY_CONDITIONS_MIN: 2,
    WARRANTY_CONDITIONS_MAX: 5000,
    WARRANTY_EXCLUSIONS_MIN: 2,
    WARRANTY_EXCLUSIONS_MAX: 5000,
    WARRANTY_SERVICE_CENTER_MIN: 2,
    WARRANTY_SERVICE_CENTER_MAX: 500,

    /* COMPLIANCE */
    CERTIFICATIONS_MAX: 20,
    CERTIFICATION_NAME_MIN: 2,
    CERTIFICATION_NAME_MAX: 120,
    CERTIFICATION_NUMBER_MIN: 2,
    CERTIFICATION_NUMBER_MAX: 120,
    COMPLIANCE_CERT_MIN: 2,
    COMPLIANCE_CERT_MAX: 120,
    COMPLIANCE_COUNTRY_MIN: 2,
    COMPLIANCE_COUNTRY_MAX: 100,
    COMPLIANCE_MANUFACTURER_MIN: 2,
    COMPLIANCE_MANUFACTURER_MAX: 180,
    COMPLIANCE_IMPORTER_MIN: 2,
    COMPLIANCE_IMPORTER_MAX: 180,
    COMPLIANCE_LICENSE_MIN: 2,
    COMPLIANCE_LICENSE_MAX: 120,
    COMPLIANCE_REGULATORY_MIN: 2,
    COMPLIANCE_REGULATORY_MAX: 5000,
    COMPLIANCE_SAFETY_MIN: 2,
    COMPLIANCE_SAFETY_MAX: 5000,

    /* NUTRITION */
    NUTRITION_INGREDIENTS_MIN: 2,
    NUTRITION_INGREDIENTS_MAX: 10000,
    NUTRITION_ALLERGENS_MIN: 2,
    NUTRITION_ALLERGENS_MAX: 5000,
    NUTRITION_DATA_MAX_KEYS: 50,
    NUTRITION_KEY_MIN: 1,
    NUTRITION_KEY_MAX: 100,
    NUTRITION_VALUE_MAX: 200,
    NUTRITION_NUMBER_MIN: 0,
    NUTRITION_NUMBER_MAX: 999999999999,
    NUTRITION_SERVING_SIZE_MIN: 1,
    NUTRITION_SERVING_SIZE_MAX: 100,
    NUTRITION_NET_QUANTITY_MIN: 1,
    NUTRITION_NET_QUANTITY_MAX: 100,
    NUTRITION_BATCH_MIN: 2,
    NUTRITION_BATCH_MAX: 100,
    NUTRITION_FSSAI_MIN: 2,
    NUTRITION_FSSAI_MAX: 100,
    NUTRITION_STORAGE_MIN: 2,
    NUTRITION_STORAGE_MAX: 5000,
});

/* =========================================================
   RESERVED NUTRITION KEYS
========================================================= */

const RESERVED_NUTRITION_KEYS = new Set([
    "__proto__",
    "prototype",
    "constructor",
]);

/* =========================================================
   GENERIC HELPERS
========================================================= */

function hasOwn(object, field) {
    return Object.prototype.hasOwnProperty.call(object, field);
}

function pickFields(source, allowedFields) {
    const result = {};

    if (!isPlainObject(source)) {
        return result;
    }

    for (const field of allowedFields) {
        if (hasOwn(source, field)) {
            result[field] = source[field];
        }
    }

    return result;
}

function cleanUndefined(object) {
    const result = {};

    if (!object || typeof object !== "object") {
        return result;
    }

    for (const [key, value] of Object.entries(object)) {
        if (value !== undefined) {
            result[key] = value;
        }
    }

    return result;
}

function fieldCode(fieldName) {
    return String(fieldName)
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "");
}

/* =========================================================
   ✅ STRIP CHILD SECTIONS FROM BODY
   ---------------------------------------------------------
   validateBasicProductPayload only knows about top-level
   product columns. Child sections (media, variants, shipping,
   offer, ...) must be removed before calling it.
========================================================= */

function extractChildSections(payload = {}) {
    const root = {};
    const children = {};

    for (const [key, value] of Object.entries(payload)) {
        if (PRODUCT_CHILD_SECTIONS.includes(key)) {
            children[key] = value;
        } else {
            root[key] = value;
        }
    }

    return { root, children };
}

/* =========================================================
   WEIGHT NORMALIZATION
========================================================= */

function normalizeWeight(value) {
    if (value === undefined || value === null) return null;

    if (typeof value === "number") {
        if (!Number.isFinite(value) || value < 0) return null;
        return value;
    }

    if (typeof value === "string") {
        const trimmed = value.trim();
        if (trimmed === "") return null;

        const match = trimmed.match(/^(\d+(?:\.\d+)?)\s*([a-zA-Z]*)$/);
        if (!match) return null;

        const num = Number(match[1]);
        if (!Number.isFinite(num) || num < 0) return null;

        const unit = (match[2] || "").toLowerCase();

        if (unit === "kg" || unit === "kgs" || unit === "kilogram" || unit === "kilograms") {
            return num * 1000;
        }

        if (["g", "gm", "gms", "gram", "grams"].includes(unit)) {
            return num;
        }

        return num;
    }

    return null;
}

/* =========================================================
   ENUM
========================================================= */

function validateEnumValue(
    value,
    fieldName,
    allowedValues,
    { required = false } = {}
) {
    if (value === undefined || value === null) {
        if (required) {
            throw buildError(
                `${fieldName} is required.`,
                422,
                `${fieldCode(fieldName)}_REQUIRED`
            );
        }
        return undefined;
    }

    if (typeof value !== "string") {
        throw buildError(
            `${fieldName} must be text.`,
            422,
            `INVALID_${fieldCode(fieldName)}_TYPE`
        );
    }

    const normalized = value.trim().toUpperCase();

    if (!normalized) {
        if (required) {
            throw buildError(
                `${fieldName} is required.`,
                422,
                `${fieldCode(fieldName)}_REQUIRED`
            );
        }
        return null;
    }

    if (!allowedValues.includes(normalized)) {
        throw buildError(
            `Invalid ${fieldName}. Allowed: ${allowedValues.join(", ")}.`,
            422,
            `INVALID_${fieldCode(fieldName)}`
        );
    }

    return normalized;
}

/* =========================================================
   CURRENCY — INDIA ONLY (INR)
========================================================= */

function validateCurrencyValue(
    value,
    fieldName = "currency",
    { required = false } = {}
) {
    if (value === undefined || value === null || value === "") {
        if (required) {
            throw buildError(
                `${fieldName} is required.`,
                422,
                `${fieldCode(fieldName)}_REQUIRED`
            );
        }
        return undefined;
    }

    if (typeof value !== "string") {
        throw buildError(
            `${fieldName} must be text.`,
            422,
            `INVALID_${fieldCode(fieldName)}_TYPE`
        );
    }

    const normalized = value.trim().toUpperCase();

    if (
        normalized.length < LIMITS.CURRENCY_MIN ||
        normalized.length > LIMITS.CURRENCY_MAX
    ) {
        throw buildError(
            `${fieldName} must be between ${LIMITS.CURRENCY_MIN} and ${LIMITS.CURRENCY_MAX} characters.`,
            422,
            `${fieldCode(fieldName)}_LENGTH`
        );
    }

    if (!/^[A-Z0-9]+$/.test(normalized)) {
        throw buildError(
            `${fieldName} may contain only letters and numbers.`,
            422,
            `${fieldCode(fieldName)}_FORMAT`
        );
    }

    if (!ALLOWED_CURRENCIES.includes(normalized)) {
        throw buildError(
            `Only Indian Rupee (INR) is allowed. Received '${normalized}'.`,
            422,
            `INVALID_${fieldCode(fieldName)}`
        );
    }

    return normalized;
}

/* =========================================================
   TEXT
========================================================= */

function validateTextField(
    value,
    fieldName,
    min,
    max,
    { required = false } = {}
) {
    if (value === undefined || value === null) {
        if (required) {
            throw buildError(
                `${fieldName} is required.`,
                422,
                `${fieldCode(fieldName)}_REQUIRED`
            );
        }
        return value;
    }

    if (typeof value !== "string") {
        throw buildError(
            `${fieldName} must be text.`,
            422,
            `INVALID_${fieldCode(fieldName)}_TYPE`
        );
    }

    const normalized = value.trim();

    if (!normalized) {
        if (required) {
            throw buildError(
                `${fieldName} is required.`,
                422,
                `${fieldCode(fieldName)}_REQUIRED`
            );
        }
        return null;
    }

    if (normalized.length < min) {
        throw buildError(
            `${fieldName} must contain at least ${min} characters.`,
            422,
            `${fieldCode(fieldName)}_TOO_SHORT`
        );
    }

    if (normalized.length > max) {
        throw buildError(
            `${fieldName} cannot exceed ${max} characters.`,
            422,
            `${fieldCode(fieldName)}_TOO_LONG`
        );
    }

    return normalized;
}

/* =========================================================
   STRING ARRAY
========================================================= */

function validateStringArray(
    value,
    fieldName,
    { maxItems, minItemLength, maxItemLength, rejectDuplicates = false }
) {
    if (value === undefined || value === null) {
        return value;
    }

    if (!Array.isArray(value)) {
        throw buildError(
            `${fieldName} must be an array.`,
            422,
            `INVALID_${fieldCode(fieldName)}`
        );
    }

    if (maxItems !== undefined && value.length > maxItems) {
        throw buildError(
            `${fieldName} cannot contain more than ${maxItems} items.`,
            422,
            `${fieldCode(fieldName)}_TOO_MANY`
        );
    }

    const seen = new Set();

    return value.map((item, index) => {
        if (typeof item !== "string") {
            throw buildError(
                `${fieldName} item at index ${index} must be text.`,
                422,
                `INVALID_${fieldCode(fieldName)}_ITEM`
            );
        }

        const trimmed = item.trim();

        if (trimmed.length < minItemLength) {
            throw buildError(
                `${fieldName} item at index ${index} must contain at least ${minItemLength} character(s).`,
                422,
                `${fieldCode(fieldName)}_ITEM_TOO_SHORT`
            );
        }

        if (trimmed.length > maxItemLength) {
            throw buildError(
                `${fieldName} item at index ${index} cannot exceed ${maxItemLength} characters.`,
                422,
                `${fieldCode(fieldName)}_ITEM_TOO_LONG`
            );
        }

        if (rejectDuplicates) {
            const key = trimmed.toLowerCase();

            if (seen.has(key)) {
                throw buildError(
                    `Duplicate ${fieldName.toLowerCase()} value "${trimmed}".`,
                    409,
                    `DUPLICATE_${fieldCode(fieldName)}`
                );
            }

            seen.add(key);
        }

        return trimmed;
    });
}

/* =========================================================
   NUMBER
========================================================= */

function toStrictNumber(value, fieldName) {
    if (typeof value !== "number" || !Number.isFinite(value)) {
        throw buildError(
            `${fieldName} must be a valid number.`,
            422,
            `INVALID_${fieldCode(fieldName)}`
        );
    }
    return value;
}

function validateDecimalPlaces(value, fieldName, places = 2) {
    const number = toStrictNumber(value, fieldName);

    const text = String(number);
    if (text.includes("e") || text.includes("E")) {
        const fixed = Number(number).toFixed(places);
        if (Number(fixed) !== number) {
            throw buildError(
                `${fieldName} cannot contain more than ${places} decimal places.`,
                422,
                `INVALID_${fieldCode(fieldName)}_DECIMAL`
            );
        }
        return number;
    }

    const decimalPart = text.split(".")[1];

    if (decimalPart && decimalPart.length > places) {
        throw buildError(
            `${fieldName} cannot contain more than ${places} decimal places.`,
            422,
            `INVALID_${fieldCode(fieldName)}_DECIMAL`
        );
    }

    return number;
}

function validateNumberRange(
    value,
    fieldName,
    min,
    max,
    { decimalPlaces } = {}
) {
    let number = toStrictNumber(value, fieldName);

    if (decimalPlaces !== undefined) {
        number = validateDecimalPlaces(number, fieldName, decimalPlaces);
    }

    if (number < min) {
        throw buildError(
            `${fieldName} cannot be less than ${min}.`,
            422,
            `${fieldCode(fieldName)}_TOO_SMALL`
        );
    }

    if (number > max) {
        throw buildError(
            `${fieldName} cannot exceed ${max}.`,
            422,
            `${fieldCode(fieldName)}_TOO_LARGE`
        );
    }

    return number;
}

function validateIntegerRange(value, fieldName, min, max) {
    const number = toStrictNumber(value, fieldName);

    if (!Number.isInteger(number)) {
        throw buildError(
            `${fieldName} must be an integer.`,
            422,
            `INVALID_${fieldCode(fieldName)}`
        );
    }

    if (number < min) {
        throw buildError(
            `${fieldName} cannot be less than ${min}.`,
            422,
            `${fieldCode(fieldName)}_TOO_SMALL`
        );
    }

    if (number > max) {
        throw buildError(
            `${fieldName} cannot exceed ${max}.`,
            422,
            `${fieldCode(fieldName)}_TOO_LARGE`
        );
    }

    return number;
}

/* =========================================================
   BOOLEAN
========================================================= */

function normalizeBoolean(value, fieldName) {
    if (value === undefined || value === null) return value;

    if (typeof value !== "boolean") {
        throw buildError(
            `${fieldName} must be true or false.`,
            422,
            `INVALID_${fieldCode(fieldName)}`
        );
    }

    return value;
}

/* =========================================================
   DATE ONLY
========================================================= */

function normalizeDateOnly(value, fieldName) {
    if (value === undefined || value === null) return value;

    if (typeof value !== "string") {
        throw buildError(
            `${fieldName} must use YYYY-MM-DD format.`,
            422,
            "INVALID_DATE_FORMAT"
        );
    }

    const normalized = value.trim();

    if (!normalized) return null;

    if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized)) {
        throw buildError(
            `${fieldName} must use YYYY-MM-DD format.`,
            422,
            "INVALID_DATE_FORMAT"
        );
    }

    const [year, month, day] = normalized.split("-").map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));

    if (
        date.getUTCFullYear() !== year ||
        date.getUTCMonth() !== month - 1 ||
        date.getUTCDate() !== day
    ) {
        throw buildError(
            `Invalid ${fieldName}.`,
            422,
            "INVALID_DATE"
        );
    }

    return normalized;
}

/* =========================================================
   UUID
========================================================= */

const UUID_V4_REGEX =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isUUIDv4(value) {
    return typeof value === "string" && UUID_V4_REGEX.test(value.trim());
}

function validateUUIDv4(value, fieldName) {
    if (!isUUIDv4(value)) {
        throw buildError(
            `${fieldName} must be a valid UUID v4.`,
            422,
            `INVALID_${fieldCode(fieldName)}`
        );
    }
    return value.trim().toLowerCase();
}

/* =========================================================
   STOCK RELATIONSHIPS
========================================================= */

function validateStockRelationships(stockQuantity, lowStockAlert, minimumOrderQty) {
    if (stockQuantity === undefined || stockQuantity === null) {
        return true;
    }

    const stock = validateIntegerRange(
        stockQuantity,
        "stockQuantity",
        LIMITS.PRODUCT_STOCK_MIN,
        LIMITS.PRODUCT_STOCK_MAX
    );

    if (lowStockAlert !== undefined && lowStockAlert !== null) {
        const lowStock = validateIntegerRange(
            lowStockAlert,
            "lowStockAlert",
            LIMITS.PRODUCT_LOW_STOCK_MIN,
            LIMITS.PRODUCT_LOW_STOCK_MAX
        );

        if (lowStock > stock) {
            throw buildError(
                "Low stock alert cannot exceed available stock quantity.",
                422,
                "INVALID_LOW_STOCK_ALERT_RANGE"
            );
        }
    }

    if (minimumOrderQty !== undefined && minimumOrderQty !== null) {
        const minimumOrder = validateIntegerRange(
            minimumOrderQty,
            "minimumOrderQty",
            LIMITS.PRODUCT_MIN_ORDER_MIN,
            LIMITS.PRODUCT_MIN_ORDER_MAX
        );

        if (minimumOrder > stock) {
            throw buildError(
                "Minimum order quantity cannot exceed available stock quantity.",
                422,
                "INVALID_MINIMUM_ORDER_QTY_RANGE"
            );
        }
    }

    return true;
}

/* =========================================================
   MODEL VALIDATION
========================================================= */

async function validateModelPayload(Model, data, options = {}) {
    const { isNewRecord = true, transaction = null } = options;

    if (!isPlainObject(data)) {
        throw buildError(
            "Child payload must be an object.",
            422,
            "INVALID_CHILD_PAYLOAD"
        );
    }

    if (!Model || typeof Model.build !== "function") {
        throw buildError(
            "Invalid Sequelize child model.",
            500,
            "INVALID_CHILD_MODEL"
        );
    }

    try {
        const instance = Model.build(data, { isNewRecord });
        await instance.validate({ transaction });
        return true;
    } catch (error) {
        if (error && Array.isArray(error.errors)) {
            const messages = error.errors
                .map((item) => item && item.message)
                .filter(Boolean);

            throw buildError(
                messages.join("; ") || "Child data validation failed.",
                422,
                "CHILD_VALIDATION_ERROR"
            );
        }

        throw error;
    }
}

/* =========================================================
   MEDIA
========================================================= */

function normalizeMediaRows(media, productId) {
    if (!Array.isArray(media)) {
        throw buildError("Media must be an array.", 422, "INVALID_MEDIA");
    }

    if (media.length > LIMITS.MEDIA_MAX) {
        throw buildError(
            `Maximum ${LIMITS.MEDIA_MAX} media items are allowed.`,
            422,
            "TOO_MANY_MEDIA"
        );
    }

    const counts = {
        MAIN_IMAGE: 0,
        GALLERY_IMAGE: 0,
        VIDEO: 0,
        VIDEO_THUMBNAIL: 0,
    };

    const sortOrders = new Set();

    return media.map((item, index) => {
        if (!isPlainObject(item)) {
            throw buildError(
                `Media at index ${index} must be an object.`,
                422,
                "INVALID_MEDIA_ITEM"
            );
        }

        const type = validateEnumValue(
            item.type,
            `Media type at index ${index}`,
            ["MAIN_IMAGE", "GALLERY_IMAGE", "VIDEO", "VIDEO_THUMBNAIL"],
            { required: true }
        );

        counts[type] += 1;

        const maxByType = {
            MAIN_IMAGE: LIMITS.MEDIA_MAX_MAIN_IMAGES,
            GALLERY_IMAGE: LIMITS.MEDIA_MAX_GALLERY_IMAGES,
            VIDEO: LIMITS.MEDIA_MAX_VIDEOS,
            VIDEO_THUMBNAIL: LIMITS.MEDIA_MAX_VIDEO_THUMBNAILS,
        };

        if (counts[type] > maxByType[type]) {
            throw buildError(
                `Maximum ${maxByType[type]} ${type} media item(s) are allowed.`,
                422,
                `TOO_MANY_${type}`
            );
        }

        const url = validateTextField(
            item.url,
            `Media URL at index ${index}`,
            LIMITS.MEDIA_URL_MIN,
            LIMITS.MEDIA_URL_MAX,
            { required: true }
        );

        if (!/^https?:\/\/[^\s]+$/i.test(url) && !/^\/[^\s]+$/.test(url)) {
            throw buildError(
                `Media URL at index ${index} must be a valid HTTP/HTTPS URL or relative path.`,
                422,
                "INVALID_MEDIA_URL"
            );
        }

        let thumbnailUrl = null;

        if (
            item.thumbnailUrl !== undefined &&
            item.thumbnailUrl !== null &&
            item.thumbnailUrl !== ""
        ) {
            thumbnailUrl = validateTextField(
                item.thumbnailUrl,
                `Media thumbnail URL at index ${index}`,
                1,
                LIMITS.MEDIA_URL_MAX
            );

            if (
                !/^https?:\/\/[^\s]+$/i.test(thumbnailUrl) &&
                !/^\/[^\s]+$/.test(thumbnailUrl)
            ) {
                throw buildError(
                    `Media thumbnail URL at index ${index} must be a valid HTTP/HTTPS URL or relative path.`,
                    422,
                    "INVALID_MEDIA_THUMBNAIL_URL"
                );
            }
        }

        let title = null;

        if (
            item.title !== undefined &&
            item.title !== null &&
            item.title !== ""
        ) {
            title = validateTextField(
                item.title,
                `Media title at index ${index}`,
                LIMITS.MEDIA_TITLE_MIN,
                LIMITS.MEDIA_TITLE_MAX
            );
        }

        const sortOrder =
            item.sortOrder !== undefined
                ? validateIntegerRange(
                      item.sortOrder,
                      `Media sortOrder at index ${index}`,
                      LIMITS.MEDIA_SORT_MIN,
                      LIMITS.MEDIA_SORT_MAX
                  )
                : index;

        if (sortOrders.has(sortOrder)) {
            throw buildError(
                `Duplicate media sortOrder ${sortOrder}.`,
                409,
                "DUPLICATE_MEDIA_SORT_ORDER"
            );
        }
        sortOrders.add(sortOrder);

        if (type === "VIDEO_THUMBNAIL" && thumbnailUrl) {
            throw buildError(
                "VIDEO_THUMBNAIL cannot contain thumbnailUrl.",
                422,
                "INVALID_VIDEO_THUMBNAIL"
            );
        }

        return {
            productId,
            type,
            url,
            thumbnailUrl,
            title,
            sortOrder,
        };
    });
}

/* =========================================================
   VARIANTS
========================================================= */

function validateVariantAttributes(value, index) {
    if (value === undefined || value === null) return null;

    if (!isPlainObject(value)) {
        throw buildError(
            `Variant attributes at index ${index} must be an object.`,
            422,
            "INVALID_VARIANT_ATTRIBUTES"
        );
    }

    const entries = Object.entries(value);

    if (entries.length > LIMITS.VARIANT_ATTRIBUTES_MAX) {
        throw buildError(
            `Variant attributes at index ${index} cannot contain more than ${LIMITS.VARIANT_ATTRIBUTES_MAX} keys.`,
            422,
            "TOO_MANY_VARIANT_ATTRIBUTES"
        );
    }

    const result = {};

    for (const [key, rawValue] of entries) {
        const normalizedKey = key.trim();

        if (!normalizedKey) {
            throw buildError(
                `Variant attribute key at index ${index} cannot be empty.`,
                422,
                "INVALID_VARIANT_ATTRIBUTE_KEY"
            );
        }

        if (
            typeof rawValue !== "string" &&
            typeof rawValue !== "number" &&
            typeof rawValue !== "boolean"
        ) {
            throw buildError(
                `Variant attribute "${normalizedKey}" at index ${index} must be text, number, or boolean.`,
                422,
                "INVALID_VARIANT_ATTRIBUTE_VALUE"
            );
        }

        if (typeof rawValue === "string" && rawValue.trim().length > 500) {
            throw buildError(
                `Variant attribute "${normalizedKey}" at index ${index} cannot exceed 500 characters.`,
                422,
                "VARIANT_ATTRIBUTE_VALUE_TOO_LONG"
            );
        }

        result[normalizedKey] =
            typeof rawValue === "string" ? rawValue.trim() : rawValue;
    }

    return result;
}

function normalizeVariantRows(variants, productId) {
    if (!Array.isArray(variants)) {
        throw buildError("Variants must be an array.", 422, "INVALID_VARIANTS");
    }

    const validated = validateVariants(variants);

    if (!Array.isArray(validated)) {
        throw buildError(
            "Variant validation returned invalid data.",
            422,
            "INVALID_VARIANT_VALIDATION_RESULT"
        );
    }

    return validated.map((variant, index) => {
        if (!isPlainObject(variant)) {
            throw buildError(
                `Variant at index ${index} must be an object.`,
                422,
                "INVALID_VARIANT"
            );
        }

        let oldPrice = null;

        if (variant.oldPrice !== undefined && variant.oldPrice !== null) {
            oldPrice = validateNumberRange(
                variant.oldPrice,
                `Variant old price at index ${index}`,
                LIMITS.VARIANT_OLD_PRICE_MIN,
                LIMITS.VARIANT_OLD_PRICE_MAX,
                { decimalPlaces: LIMITS.VARIANT_DECIMAL_PLACES }
            );
        }

        const price = validateNumberRange(
            variant.price,
            `Variant price at index ${index}`,
            LIMITS.VARIANT_PRICE_MIN,
            LIMITS.VARIANT_PRICE_MAX,
            { decimalPlaces: LIMITS.VARIANT_DECIMAL_PLACES }
        );

        if (oldPrice !== null && oldPrice < price) {
            throw buildError(
                `Variant old price at index ${index} must be greater than or equal to current price.`,
                422,
                "INVALID_VARIANT_OLD_PRICE"
            );
        }

        let sku = null;

        if (variant.sku !== undefined && variant.sku !== null && variant.sku !== "") {
            sku = validateTextField(
                variant.sku,
                `Variant SKU at index ${index}`,
                LIMITS.VARIANT_SKU_MIN,
                LIMITS.VARIANT_SKU_MAX
            ).toUpperCase();

            if (!/^[A-Z0-9._-]+$/i.test(sku)) {
                throw buildError(
                    `Variant SKU at index ${index} contains invalid characters.`,
                    422,
                    "INVALID_VARIANT_SKU"
                );
            }
        }

        let image = null;

        if (variant.image !== undefined && variant.image !== null && variant.image !== "") {
            image = validateTextField(
                variant.image,
                `Variant image at index ${index}`,
                LIMITS.VARIANT_IMAGE_MIN,
                LIMITS.VARIANT_IMAGE_MAX
            );

            if (
                !/^https?:\/\/[^\s]+$/i.test(image) &&
                !/^\/[^\s]+$/.test(image)
            ) {
                throw buildError(
                    `Variant image at index ${index} must be a valid HTTP/HTTPS URL or relative path.`,
                    422,
                    "INVALID_VARIANT_IMAGE_URL"
                );
            }
        }

        const status =
            variant.status !== undefined &&
            variant.status !== null &&
            variant.status !== ""
                ? validateEnumValue(
                      variant.status,
                      `Variant status at index ${index}`,
                      VARIANT_STATUSES
                  )
                : "ACTIVE";

        const unit =
            variant.unit !== undefined && variant.unit !== null && variant.unit !== ""
                ? validateTextField(
                      variant.unit,
                      `Variant unit at index ${index}`,
                      LIMITS.VARIANT_UNIT_MIN,
                      LIMITS.VARIANT_UNIT_MAX
                  ).toUpperCase()
                : "PCS";

        const stock = validateIntegerRange(
            variant.stock,
            `Variant stock at index ${index}`,
            LIMITS.VARIANT_STOCK_MIN,
            LIMITS.VARIANT_STOCK_MAX
        );

        let weight = null;

        if (
            variant.weight !== undefined &&
            variant.weight !== null &&
            variant.weight !== ""
        ) {
            const normalizedWeight = normalizeWeight(variant.weight);

            if (normalizedWeight === null) {
                throw buildError(
                    `Variant weight at index ${index} must be a valid non-negative number (e.g. 500, "500 g", "1.5 kg").`,
                    422,
                    "INVALID_VARIANT_WEIGHT"
                );
            }

            if (normalizedWeight < LIMITS.VARIANT_WEIGHT_MIN) {
                throw buildError(
                    `Variant weight at index ${index} cannot be less than ${LIMITS.VARIANT_WEIGHT_MIN}.`,
                    422,
                    "INVALID_VARIANT_WEIGHT_TOO_SMALL"
                );
            }

            if (normalizedWeight > LIMITS.VARIANT_WEIGHT_MAX) {
                throw buildError(
                    `Variant weight at index ${index} cannot exceed ${LIMITS.VARIANT_WEIGHT_MAX} (grams).`,
                    422,
                    "INVALID_VARIANT_WEIGHT_TOO_LARGE"
                );
            }

            weight = normalizedWeight;
        }

        return {
            productId,

            name: validateTextField(
                variant.name,
                `Variant name at index ${index}`,
                LIMITS.VARIANT_NAME_MIN,
                LIMITS.VARIANT_NAME_MAX,
                { required: true }
            ),

            sku,
            price,
            stock,
            oldPrice,
            unit,
            image,
            status,

            color:
                variant.color !== undefined &&
                variant.color !== null &&
                variant.color !== ""
                    ? validateTextField(
                          variant.color,
                          `Variant color at index ${index}`,
                          LIMITS.VARIANT_COLOR_MIN,
                          LIMITS.VARIANT_COLOR_MAX
                      )
                    : null,

            size:
                variant.size !== undefined &&
                variant.size !== null &&
                variant.size !== ""
                    ? validateTextField(
                          variant.size,
                          `Variant size at index ${index}`,
                          LIMITS.VARIANT_SIZE_MIN,
                          LIMITS.VARIANT_SIZE_MAX
                      )
                    : null,

            material:
                variant.material !== undefined &&
                variant.material !== null &&
                variant.material !== ""
                    ? validateTextField(
                          variant.material,
                          `Variant material at index ${index}`,
                          LIMITS.VARIANT_MATERIAL_MIN,
                          LIMITS.VARIANT_MATERIAL_MAX
                      )
                    : null,

            weight,

            attributes: validateVariantAttributes(variant.attributes, index),
        };
    });
}

/* =========================================================
   SPECIFICATIONS
========================================================= */

function normalizeSpecifications(specifications) {
    if (!Array.isArray(specifications)) {
        throw buildError(
            "Specifications must be an array.",
            422,
            "INVALID_SPECIFICATIONS"
        );
    }

    if (specifications.length > LIMITS.SPECIFICATIONS_MAX) {
        throw buildError(
            `Maximum ${LIMITS.SPECIFICATIONS_MAX} specifications are allowed.`,
            422,
            "TOO_MANY_SPECIFICATIONS"
        );
    }

    const keys = new Set();
    const sortOrders = new Set();

    return specifications.map((item, index) => {
        if (!isPlainObject(item)) {
            throw buildError(
                `Specification at index ${index} must be an object.`,
                422,
                "INVALID_SPECIFICATION"
            );
        }

        const key = validateTextField(
            item.key,
            `Specification key at index ${index}`,
            LIMITS.SPECIFICATION_KEY_MIN,
            LIMITS.SPECIFICATION_KEY_MAX,
            { required: true }
        );

        const normalizedKey = key.toLowerCase();

        if (keys.has(normalizedKey)) {
            throw buildError(
                `Duplicate specification key "${key}".`,
                409,
                "DUPLICATE_SPECIFICATION_KEY"
            );
        }
        keys.add(normalizedKey);

        const value = validateTextField(
            item.value,
            `Specification value at index ${index}`,
            LIMITS.SPECIFICATION_VALUE_MIN,
            LIMITS.SPECIFICATION_VALUE_MAX,
            { required: true }
        );

        const group =
            item.group !== undefined && item.group !== null && item.group !== ""
                ? validateTextField(
                      item.group,
                      `Specification group at index ${index}`,
                      LIMITS.SPECIFICATION_GROUP_MIN,
                      LIMITS.SPECIFICATION_GROUP_MAX
                  )
                : null;

        const sortOrder =
            item.sortOrder !== undefined && item.sortOrder !== null
                ? validateIntegerRange(
                      item.sortOrder,
                      `Specification sortOrder at index ${index}`,
                      LIMITS.SPECIFICATION_SORT_MIN,
                      LIMITS.SPECIFICATION_SORT_MAX
                  )
                : index;

        if (sortOrders.has(sortOrder)) {
            throw buildError(
                `Duplicate specification sortOrder ${sortOrder}.`,
                409,
                "DUPLICATE_SPECIFICATION_SORT_ORDER"
            );
        }
        sortOrders.add(sortOrder);

        return { group, key, value, sortOrder };
    });
}

/* =========================================================
   USAGE STEPS
========================================================= */

function normalizeUsageSteps(usageSteps) {
    if (!Array.isArray(usageSteps)) {
        throw buildError(
            "Usage steps must be an array.",
            422,
            "INVALID_USAGE_STEPS"
        );
    }

    if (usageSteps.length > LIMITS.USAGE_STEPS_MAX) {
        throw buildError(
            `Maximum ${LIMITS.USAGE_STEPS_MAX} usage steps are allowed.`,
            422,
            "TOO_MANY_USAGE_STEPS"
        );
    }

    const stepNumbers = new Set();

    return usageSteps.map((step, index) => {
        if (!isPlainObject(step)) {
            throw buildError(
                `Usage step at index ${index} must be an object.`,
                422,
                "INVALID_USAGE_STEP"
            );
        }

        const stepNumber =
            step.stepNumber !== undefined
                ? validateIntegerRange(
                      step.stepNumber,
                      `Usage step number at index ${index}`,
                      LIMITS.USAGE_STEP_NUMBER_MIN,
                      LIMITS.USAGE_STEP_NUMBER_MAX
                  )
                : index + 1;

        if (stepNumbers.has(stepNumber)) {
            throw buildError(
                `Duplicate usage step number ${stepNumber}.`,
                409,
                "DUPLICATE_USAGE_STEP"
            );
        }
        stepNumbers.add(stepNumber);

        const title = validateTextField(
            step.title,
            `Usage step title at index ${index}`,
            LIMITS.USAGE_STEP_TITLE_MIN,
            LIMITS.USAGE_STEP_TITLE_MAX,
            { required: true }
        );

        const description = validateTextField(
            step.description,
            `Usage step description at index ${index}`,
            LIMITS.USAGE_STEP_DESCRIPTION_MIN,
            LIMITS.USAGE_STEP_DESCRIPTION_MAX,
            { required: true }
        );

        return { stepNumber, title, description };
    });
}

/* =========================================================
   DETAILS
========================================================= */

function normalizeDetails(details) {
    if (!isPlainObject(details)) {
        throw buildError(
            "Product details must be an object.",
            422,
            "INVALID_PRODUCT_DETAILS"
        );
    }

    const result = pickFields(details, [
        "ingredients",
        "benefits",
        "usage",
        "careInstructions",
        "safetyWarning",
        "whatsInTheBox",
        "highlights",
        "features",
        "materials",
        "importantInformation",
    ]);

    const textFields = [
        ["ingredients", LIMITS.DETAIL_TEXT_MIN, LIMITS.DETAIL_TEXT_MAX],
        ["benefits", LIMITS.DETAIL_TEXT_MIN, LIMITS.DETAIL_TEXT_MAX],
        ["usage", LIMITS.DETAIL_TEXT_MIN, LIMITS.DETAIL_TEXT_MAX],
        [
            "careInstructions",
            LIMITS.DETAIL_TEXT_MIN,
            LIMITS.DETAIL_TEXT_MAX,
        ],
        [
            "safetyWarning",
            LIMITS.DETAIL_TEXT_MIN,
            LIMITS.DETAIL_TEXT_MAX,
        ],
        [
            "whatsInTheBox",
            LIMITS.DETAIL_TEXT_MIN,
            LIMITS.DETAIL_TEXT_MAX,
        ],
        [
            "materials",
            LIMITS.DETAIL_MATERIALS_MIN,
            LIMITS.DETAIL_MATERIALS_MAX,
        ],
        [
            "importantInformation",
            LIMITS.DETAIL_IMPORTANT_INFO_MIN,
            LIMITS.DETAIL_IMPORTANT_INFO_MAX,
        ],
    ];

    for (const [field, min, max] of textFields) {
        if (result[field] !== undefined && result[field] !== null) {
            result[field] = validateTextField(result[field], field, min, max);
        }
    }

    if (result.highlights !== undefined && result.highlights !== null) {
        result.highlights = validateStringArray(result.highlights, "Highlights", {
            maxItems: LIMITS.DETAIL_HIGHLIGHTS_MAX,
            minItemLength: LIMITS.DETAIL_HIGHLIGHT_MIN,
            maxItemLength: LIMITS.DETAIL_HIGHLIGHT_MAX,
            rejectDuplicates: true,
        });
    }

    if (result.features !== undefined && result.features !== null) {
        result.features = validateStringArray(result.features, "Features", {
            maxItems: LIMITS.DETAIL_FEATURES_MAX,
            minItemLength: LIMITS.DETAIL_FEATURE_MIN,
            maxItemLength: LIMITS.DETAIL_FEATURE_MAX,
            rejectDuplicates: true,
        });
    }

    return result;
}

/* =========================================================
   SHIPPING
   ---------------------------------------------------------
   ✅ FIXES vs previous version:
     • Detect partial updates: only require dates/weight when
       the caller is creating a shipping record for the first
       time, OR is explicitly setting autoIncreaseShipDate
       to true.
     • shippingCharge defaults to 0 (model default) instead
       of being required.
     • All defaults aligned with the model.
========================================================= */

function normalizeShipping(shipping, existingShipping = null) {
    if (!isPlainObject(shipping)) {
        throw buildError("Shipping must be an object.", 422, "INVALID_SHIPPING");
    }

    const isFirstWrite = !existingShipping;

    const source = { ...(existingShipping || {}), ...shipping };

    const result = pickFields(source, SHIPPING_ALLOWED_FIELDS);

    /* BOOLEANS */
    if (result.freeShipping !== undefined) {
        result.freeShipping = normalizeBoolean(result.freeShipping, "freeShipping");
    }
    if (result.shippingAvailable !== undefined) {
        result.shippingAvailable = normalizeBoolean(
            result.shippingAvailable,
            "shippingAvailable"
        );
    }
    if (result.autoIncreaseShipDate !== undefined) {
        result.autoIncreaseShipDate = normalizeBoolean(
            result.autoIncreaseShipDate,
            "autoIncreaseShipDate"
        );
    }
    if (result.codAvailable !== undefined) {
        result.codAvailable = normalizeBoolean(
            result.codAvailable,
            "codAvailable"
        );
    }

    /* TEXT */
    if (result.deliveryInformation !== undefined && result.deliveryInformation !== null) {
        result.deliveryInformation = validateTextField(
            result.deliveryInformation,
            "Delivery information",
            LIMITS.SHIPPING_INFORMATION_MIN,
            LIMITS.SHIPPING_INFORMATION_MAX
        );
    }

    if (result.shippingMethod !== undefined && result.shippingMethod !== null) {
        result.shippingMethod = validateTextField(
            result.shippingMethod,
            "Shipping method",
            LIMITS.SHIPPING_METHOD_MIN,
            LIMITS.SHIPPING_METHOD_MAX
        );
    }

    if (result.shippingFrom !== undefined && result.shippingFrom !== null) {
        result.shippingFrom = validateTextField(
            result.shippingFrom,
            "Shipping from",
            LIMITS.SHIPPING_FROM_MIN,
            LIMITS.SHIPPING_FROM_MAX
        );
    }

    /* NUMBERS */
    if (result.shippingCharge !== undefined && result.shippingCharge !== null) {
        result.shippingCharge = validateNumberRange(
            result.shippingCharge,
            "Shipping charge",
            LIMITS.SHIPPING_CHARGE_MIN,
            LIMITS.SHIPPING_CHARGE_MAX,
            { decimalPlaces: 2 }
        );
    }

    if (result.weight !== undefined && result.weight !== null) {
        result.weight = validateNumberRange(
            result.weight,
            "Weight",
            LIMITS.SHIPPING_WEIGHT_MIN,
            LIMITS.SHIPPING_WEIGHT_MAX,
            { decimalPlaces: 3 }
        );
    }

    for (const dim of ["length", "width", "height"]) {
        if (result[dim] !== undefined && result[dim] !== null) {
            result[dim] = validateNumberRange(
                result[dim],
                dim,
                LIMITS.SHIPPING_DIMENSION_MIN,
                LIMITS.SHIPPING_DIMENSION_MAX,
                { decimalPlaces: 3 }
            );
        }
    }

    if (result.packageType !== undefined && result.packageType !== null) {
        result.packageType = validateTextField(
            result.packageType,
            "Package type",
            LIMITS.SHIPPING_PACKAGE_TYPE_MIN,
            LIMITS.SHIPPING_PACKAGE_TYPE_MAX
        );
    }

    if (result.shippingRegions !== undefined && result.shippingRegions !== null) {
        result.shippingRegions = validateStringArray(
            result.shippingRegions,
            "Shipping regions",
            {
                maxItems: LIMITS.SHIPPING_REGIONS_MAX,
                minItemLength: LIMITS.SHIPPING_REGION_MIN,
                maxItemLength: LIMITS.SHIPPING_REGION_MAX,
                rejectDuplicates: true,
            }
        );
    }

    if (
        result.shippingRestrictions !== undefined &&
        result.shippingRestrictions !== null
    ) {
        result.shippingRestrictions = validateTextField(
            result.shippingRestrictions,
            "Shipping restrictions",
            LIMITS.SHIPPING_RESTRICTIONS_MIN,
            LIMITS.SHIPPING_RESTRICTIONS_MAX
        );
    }

    /* DATES */
    if (result.earliestDelivery !== undefined) {
        result.earliestDelivery = normalizeDateOnly(
            result.earliestDelivery,
            "Earliest delivery"
        );
    }

    if (result.maximumDelivery !== undefined) {
        result.maximumDelivery = normalizeDateOnly(
            result.maximumDelivery,
            "Maximum delivery"
        );
    }

    /* RESOLVE FINAL FLAGS */
    const shippingAvailable =
        result.shippingAvailable !== undefined ? result.shippingAvailable : true;

    const autoIncreaseShipDate =
        result.autoIncreaseShipDate !== undefined
            ? result.autoIncreaseShipDate
            : false;

    const freeShipping =
        result.freeShipping !== undefined ? result.freeShipping : false;

    /* ✅ Require delivery dates ONLY when:
         • first write with shippingAvailable === true, OR
         • autoIncreaseShipDate === true
       This avoids breaking partial updates. */
    const requireDates =
        (isFirstWrite && shippingAvailable === true) ||
        autoIncreaseShipDate === true;

    if (requireDates) {
        if (!result.earliestDelivery) {
            throw buildError(
                "Earliest delivery is required when shipping is available.",
                422,
                "EARLIEST_DELIVERY_REQUIRED"
            );
        }
        if (!result.maximumDelivery) {
            throw buildError(
                "Maximum delivery is required when shipping is available.",
                422,
                "MAXIMUM_DELIVERY_REQUIRED"
            );
        }
    }

    /* ✅ Weight required ONLY on first write with shippingAvailable === true */
    if (isFirstWrite && shippingAvailable === true) {
        if (result.weight === undefined || result.weight === null) {
            throw buildError(
                "Weight is required when shipping is available.",
                422,
                "WEIGHT_REQUIRED"
            );
        }
    }

    /* DATE ORDER */
    if (
        result.earliestDelivery &&
        result.maximumDelivery &&
        result.maximumDelivery < result.earliestDelivery
    ) {
        throw buildError(
            "Maximum delivery cannot be before earliest delivery.",
            422,
            "INVALID_DELIVERY_DATE_RANGE"
        );
    }

    /* FREE SHIPPING RULE */
    if (freeShipping === true) {
        if (
            result.shippingCharge !== undefined &&
            result.shippingCharge !== 0
        ) {
            throw buildError(
                "Shipping charge must be 0 when free shipping is enabled.",
                422,
                "FREE_SHIPPING_CHARGE_ERROR"
            );
        }
        result.shippingCharge = 0;
    } else if (isFirstWrite && result.shippingCharge === undefined) {
        /* ✅ Default shippingCharge to 0 on first write */
        result.shippingCharge = 0;
    }

    /* ✅ Defaults aligned with the model */
    result.freeShipping = freeShipping;
    result.shippingAvailable = shippingAvailable;
    result.autoIncreaseShipDate = autoIncreaseShipDate;
    result.codAvailable =
        result.codAvailable !== undefined ? result.codAvailable : true;

    /* ✅ Shipping method default on first write */
    if (
        (result.shippingMethod === undefined || result.shippingMethod === null) &&
        isFirstWrite
    ) {
        result.shippingMethod = DEFAULT_SHIPPING_METHOD;
    }

    return result;
}

/* =========================================================
   OFFER
========================================================= */

function normalizeOffer(offer, existingOffer = null) {
    if (!isPlainObject(offer)) {
        throw buildError("Offer must be an object.", 422, "INVALID_OFFER");
    }

    const source = { ...(existingOffer || {}), ...offer };

    const result = pickFields(source, [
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

    result.enabled =
        result.enabled !== undefined
            ? normalizeBoolean(result.enabled, "enabled")
            : false;

    if (result.title !== undefined && result.title !== null) {
        result.title = validateTextField(
            result.title,
            "Offer title",
            LIMITS.OFFER_TITLE_MIN,
            LIMITS.OFFER_TITLE_MAX
        );
    }

    if (result.type !== undefined && result.type !== null) {
        result.type = validateEnumValue(result.type, "Offer type", OFFER_TYPES);
    }

    if (result.value !== undefined && result.value !== null) {
        result.value = validateNumberRange(
            result.value,
            "Offer value",
            LIMITS.OFFER_VALUE_MIN,
            LIMITS.OFFER_VALUE_MAX,
            { decimalPlaces: 2 }
        );
    }

    if (result.type === "PERCENTAGE" && result.value !== undefined && result.value > 100) {
        throw buildError(
            "Percentage offer value cannot exceed 100%.",
            422,
            "INVALID_OFFER_PERCENTAGE"
        );
    }

    if (result.startDate !== undefined) {
        result.startDate = normalizeDateOnly(result.startDate, "Offer start date");
    }

    if (result.endDate !== undefined) {
        result.endDate = normalizeDateOnly(result.endDate, "Offer end date");
    }

    if (result.minimumQuantity !== undefined && result.minimumQuantity !== null) {
        result.minimumQuantity = validateIntegerRange(
            result.minimumQuantity,
            "Offer minimum quantity",
            LIMITS.OFFER_MIN_QTY_MIN,
            LIMITS.OFFER_MIN_QTY_MAX
        );
    } else {
        result.minimumQuantity = 1;
    }

    if (result.maximumDiscount !== undefined && result.maximumDiscount !== null) {
        result.maximumDiscount = validateNumberRange(
            result.maximumDiscount,
            "Offer maximum discount",
            LIMITS.OFFER_MAX_DISCOUNT_MIN,
            LIMITS.OFFER_MAX_DISCOUNT_MAX,
            { decimalPlaces: 2 }
        );
    }

    if (result.usageLimit !== undefined && result.usageLimit !== null) {
        result.usageLimit = validateIntegerRange(
            result.usageLimit,
            "Offer usage limit",
            LIMITS.OFFER_USAGE_LIMIT_MIN,
            LIMITS.OFFER_USAGE_LIMIT_MAX
        );
    }

    if (result.startDate && result.endDate && result.endDate <= result.startDate) {
        throw buildError(
            "Offer end date must be after start date.",
            422,
            "INVALID_OFFER_DATE_RANGE"
        );
    }

    if (result.enabled === true) {
        if (!result.title) {
            throw buildError(
                "Offer title is required when offer is enabled.",
                422,
                "OFFER_TITLE_REQUIRED"
            );
        }
        if (!result.type) {
            throw buildError(
                "Offer type is required when offer is enabled.",
                422,
                "OFFER_TYPE_REQUIRED"
            );
        }
        if (result.value === undefined || result.value === null) {
            throw buildError(
                "Offer value is required when offer is enabled.",
                422,
                "OFFER_VALUE_REQUIRED"
            );
        }
        if (!result.startDate) {
            throw buildError(
                "Offer start date is required when offer is enabled.",
                422,
                "OFFER_START_DATE_REQUIRED"
            );
        }
        if (!result.endDate) {
            throw buildError(
                "Offer end date is required when offer is enabled.",
                422,
                "OFFER_END_DATE_REQUIRED"
            );
        }
    }

    return result;
}

/* =========================================================
   COUPON
========================================================= */

function normalizeCoupon(coupon, existingCoupon = null) {
    if (!isPlainObject(coupon)) {
        throw buildError("Coupon must be an object.", 422, "INVALID_COUPON");
    }

    const source = { ...(existingCoupon || {}), ...coupon };

    const result = pickFields(source, [
        "enabled",
        "code",
        "minimumOrderValue",
        "discount",
        "maximumDiscount",
        "discountType",
        "startDate",
        "endDate",
        "usageLimit",
        "perUserLimit",
        "applicableProducts",
        "applicableCategories",
    ]);

    result.enabled =
        result.enabled !== undefined
            ? normalizeBoolean(result.enabled, "enabled")
            : false;

    if (result.code !== undefined && result.code !== null) {
        result.code = validateTextField(
            result.code,
            "Coupon code",
            LIMITS.COUPON_CODE_MIN,
            LIMITS.COUPON_CODE_MAX
        ).toUpperCase();

        if (!/^[A-Z0-9_-]+$/.test(result.code)) {
            throw buildError(
                "Coupon code may contain only letters, numbers, underscore and hyphen.",
                422,
                "INVALID_COUPON_CODE_FORMAT"
            );
        }
    }

    if (result.minimumOrderValue !== undefined && result.minimumOrderValue !== null) {
        result.minimumOrderValue = validateNumberRange(
            result.minimumOrderValue,
            "Minimum order value",
            LIMITS.COUPON_MINIMUM_ORDER_MIN,
            LIMITS.COUPON_MINIMUM_ORDER_MAX,
            { decimalPlaces: 2 }
        );
    }

    if (result.discount !== undefined && result.discount !== null) {
        result.discount = validateNumberRange(
            result.discount,
            "Coupon discount",
            LIMITS.COUPON_DISCOUNT_MIN,
            LIMITS.COUPON_DISCOUNT_MAX,
            { decimalPlaces: 2 }
        );
    }

    if (result.discountType !== undefined && result.discountType !== null) {
        result.discountType = validateEnumValue(
            result.discountType,
            "Discount type",
            COUPON_TYPES
        );
    }

    if (result.discountType === "PERCENTAGE" && result.discount !== undefined && result.discount > 100) {
        throw buildError(
            "Percentage discount cannot exceed 100%.",
            422,
            "INVALID_COUPON_PERCENTAGE"
        );
    }

    if (result.maximumDiscount !== undefined && result.maximumDiscount !== null) {
        result.maximumDiscount = validateNumberRange(
            result.maximumDiscount,
            "Maximum coupon discount",
            LIMITS.COUPON_MAXIMUM_DISCOUNT_MIN,
            LIMITS.COUPON_MAXIMUM_DISCOUNT_MAX,
            { decimalPlaces: 2 }
        );
    }

    if (
        result.maximumDiscount !== undefined &&
        result.discount !== undefined &&
        result.maximumDiscount < result.discount
    ) {
        throw buildError(
            "Maximum discount cannot be lower than discount.",
            422,
            "INVALID_COUPON_DISCOUNT_RANGE"
        );
    }

    if (result.startDate !== undefined) {
        result.startDate = normalizeDateOnly(result.startDate, "Coupon start date");
    }

    if (result.endDate !== undefined) {
        result.endDate = normalizeDateOnly(result.endDate, "Coupon end date");
    }

    if (result.startDate && result.endDate && result.endDate <= result.startDate) {
        throw buildError(
            "Coupon end date must be after start date.",
            422,
            "INVALID_COUPON_DATE_RANGE"
        );
    }

    if (result.usageLimit !== undefined && result.usageLimit !== null) {
        result.usageLimit = validateIntegerRange(
            result.usageLimit,
            "Coupon usage limit",
            LIMITS.COUPON_USAGE_LIMIT_MIN,
            LIMITS.COUPON_USAGE_LIMIT_MAX
        );
    }

    if (result.perUserLimit !== undefined && result.perUserLimit !== null) {
        result.perUserLimit = validateIntegerRange(
            result.perUserLimit,
            "Coupon per-user limit",
            LIMITS.COUPON_PER_USER_LIMIT_MIN,
            LIMITS.COUPON_PER_USER_LIMIT_MAX
        );
    } else {
        result.perUserLimit = 1;
    }

    if (result.applicableProducts !== undefined && result.applicableProducts !== null) {
        if (!Array.isArray(result.applicableProducts)) {
            throw buildError(
                "Applicable products must be an array.",
                422,
                "INVALID_APPLICABLE_PRODUCTS"
            );
        }

        if (result.applicableProducts.length > LIMITS.COUPON_APPLICABLE_PRODUCTS_MAX) {
            throw buildError(
                `Maximum ${LIMITS.COUPON_APPLICABLE_PRODUCTS_MAX} applicable products are allowed.`,
                422,
                "TOO_MANY_APPLICABLE_PRODUCTS"
            );
        }

        const ids = new Set();

        result.applicableProducts = result.applicableProducts.map((id, index) => {
            const normalized = validateUUIDv4(
                id,
                `Applicable product ${index + 1}`
            );

            if (ids.has(normalized)) {
                throw buildError(
                    `Duplicate applicable product ${normalized}.`,
                    409,
                    "DUPLICATE_APPLICABLE_PRODUCT"
                );
            }

            ids.add(normalized);
            return normalized;
        });
    }

    if (
        result.applicableCategories !== undefined &&
        result.applicableCategories !== null
    ) {
        if (!Array.isArray(result.applicableCategories)) {
            throw buildError(
                "Applicable categories must be an array.",
                422,
                "INVALID_APPLICABLE_CATEGORIES"
            );
        }

        if (result.applicableCategories.length > LIMITS.COUPON_APPLICABLE_CATEGORIES_MAX) {
            throw buildError(
                `Maximum ${LIMITS.COUPON_APPLICABLE_CATEGORIES_MAX} applicable categories are allowed.`,
                422,
                "TOO_MANY_APPLICABLE_CATEGORIES"
            );
        }

        const ids = new Set();

        result.applicableCategories = result.applicableCategories.map((id, index) => {
            const normalized = validateUUIDv4(
                id,
                `Applicable category ${index + 1}`
            );

            if (ids.has(normalized)) {
                throw buildError(
                    `Duplicate applicable category ${normalized}.`,
                    409,
                    "DUPLICATE_APPLICABLE_CATEGORY"
                );
            }

            ids.add(normalized);
            return normalized;
        });
    }

    if (result.enabled === true) {
        if (!result.code) {
            throw buildError(
                "Coupon code is required when coupon is enabled.",
                422,
                "COUPON_CODE_REQUIRED"
            );
        }
        if (result.minimumOrderValue === undefined || result.minimumOrderValue === null) {
            throw buildError(
                "Minimum order value is required when coupon is enabled.",
                422,
                "COUPON_MINIMUM_ORDER_REQUIRED"
            );
        }
        if (result.discount === undefined || result.discount === null) {
            throw buildError(
                "Coupon discount is required when coupon is enabled.",
                422,
                "COUPON_DISCOUNT_REQUIRED"
            );
        }
        if (!result.discountType) {
            throw buildError(
                "Discount type is required when coupon is enabled.",
                422,
                "COUPON_DISCOUNT_TYPE_REQUIRED"
            );
        }
        if (!result.startDate) {
            throw buildError(
                "Coupon start date is required when coupon is enabled.",
                422,
                "COUPON_START_DATE_REQUIRED"
            );
        }
        if (!result.endDate) {
            throw buildError(
                "Coupon end date is required when coupon is enabled.",
                422,
                "COUPON_END_DATE_REQUIRED"
            );
        }
    }

    return result;
}

/* =========================================================
   REWARD
========================================================= */

function normalizeReward(reward, existingReward = null) {
    if (!isPlainObject(reward)) {
        throw buildError("Reward must be an object.", 422, "INVALID_REWARD");
    }

    const source = { ...(existingReward || {}), ...reward };

    const result = pickFields(source, [
        "enabled",
        "coinsEarned",
        "coinsRequiredToRedeem",
        "maximumCoinsRedeemable",
        "eligibilityRules",
    ]);

    result.enabled =
        result.enabled !== undefined
            ? normalizeBoolean(result.enabled, "enabled")
            : false;

    for (const field of [
        "coinsEarned",
        "coinsRequiredToRedeem",
        "maximumCoinsRedeemable",
    ]) {
        if (result[field] === undefined || result[field] === null) {
            result[field] = 0;
        }

        result[field] = validateIntegerRange(
            result[field],
            field,
            LIMITS.REWARD_COINS_MIN,
            LIMITS.REWARD_COINS_MAX
        );
    }

    if (result.maximumCoinsRedeemable > result.coinsRequiredToRedeem) {
        throw buildError(
            "Maximum redeemable coins cannot exceed required redeemable coins.",
            422,
            "INVALID_REWARD_COIN_RANGE"
        );
    }

    if (result.eligibilityRules !== undefined && result.eligibilityRules !== null) {
        result.eligibilityRules = validateTextField(
            result.eligibilityRules,
            "Eligibility rules",
            LIMITS.REWARD_ELIGIBILITY_RULES_MIN,
            LIMITS.REWARD_ELIGIBILITY_RULES_MAX
        );
    }

    return result;
}

/* =========================================================
   RETURN POLICY
========================================================= */

function normalizeReturnPolicy(policy, existingPolicy = null) {
    if (!isPlainObject(policy)) {
        throw buildError(
            "Return policy must be an object.",
            422,
            "INVALID_RETURN_POLICY"
        );
    }

    const source = { ...(existingPolicy || {}), ...policy };

    const result = pickFields(source, [
        "cancellationAvailable",
        "cancellationPolicy",
        "returnable",
        "returnUntil",
        "returnPolicy",
        "returnConditions",
        "refundMethod",
        "replacementAvailable",
        "refundAvailable",
        "returnWindow",
        "nonReturnableConditions",
        "refundProcessingTime",
    ]);

    result.cancellationAvailable =
        result.cancellationAvailable !== undefined
            ? normalizeBoolean(result.cancellationAvailable, "cancellationAvailable")
            : true;

    result.returnable =
        result.returnable !== undefined
            ? normalizeBoolean(result.returnable, "returnable")
            : false;

    result.replacementAvailable =
        result.replacementAvailable !== undefined
            ? normalizeBoolean(result.replacementAvailable, "replacementAvailable")
            : false;

    result.refundAvailable =
        result.refundAvailable !== undefined
            ? normalizeBoolean(result.refundAvailable, "refundAvailable")
            : false;

    for (const [field, label] of [
        ["cancellationPolicy", "Cancellation policy"],
        ["returnPolicy", "Return policy"],
        ["returnConditions", "Return conditions"],
        ["refundMethod", "Refund method"],
        ["nonReturnableConditions", "Non-returnable conditions"],
        ["refundProcessingTime", "Refund processing time"],
    ]) {
        if (result[field] !== undefined && result[field] !== null) {
            let min = LIMITS.RETURN_POLICY_TEXT_MIN;
            let max = LIMITS.RETURN_POLICY_TEXT_MAX;

            if (field === "refundMethod") {
                min = LIMITS.REFUND_METHOD_MIN;
                max = LIMITS.REFUND_METHOD_MAX;
            }
            if (field === "nonReturnableConditions") {
                min = LIMITS.NON_RETURNABLE_CONDITIONS_MIN;
                max = LIMITS.NON_RETURNABLE_CONDITIONS_MAX;
            }
            if (field === "refundProcessingTime") {
                min = LIMITS.REFUND_PROCESSING_TIME_MIN;
                max = LIMITS.REFUND_PROCESSING_TIME_MAX;
            }

            result[field] = validateTextField(result[field], label, min, max);
        }
    }

    if (result.returnUntil !== undefined) {
        result.returnUntil = normalizeDateOnly(result.returnUntil, "Return-until date");
    }

    if (result.returnWindow !== undefined && result.returnWindow !== null) {
        result.returnWindow = validateIntegerRange(
            result.returnWindow,
            "Return window",
            LIMITS.RETURN_WINDOW_MIN,
            LIMITS.RETURN_WINDOW_MAX
        );
    }

    if (result.cancellationAvailable && !result.cancellationPolicy) {
        throw buildError(
            "Cancellation policy is required when cancellation is available.",
            422,
            "CANCELLATION_POLICY_REQUIRED"
        );
    }

    if (result.returnable) {
        if (!result.returnUntil) {
            throw buildError(
                "Return-until date is required when the product is returnable.",
                422,
                "RETURN_UNTIL_REQUIRED"
            );
        }
        if (!result.returnPolicy) {
            throw buildError(
                "Return policy is required when the product is returnable.",
                422,
                "RETURN_POLICY_REQUIRED"
            );
        }
        if (!result.returnConditions) {
            throw buildError(
                "Return conditions are required when the product is returnable.",
                422,
                "RETURN_CONDITIONS_REQUIRED"
            );
        }
        if (!result.refundMethod) {
            throw buildError(
                "Refund method is required when the product is returnable.",
                422,
                "REFUND_METHOD_REQUIRED"
            );
        }
        if (result.returnWindow === undefined || result.returnWindow === null) {
            throw buildError(
                "Return window is required when the product is returnable.",
                422,
                "RETURN_WINDOW_REQUIRED"
            );
        }
    }

    if (result.refundAvailable && !result.refundProcessingTime) {
        throw buildError(
            "Refund processing time is required when refund is available.",
            422,
            "REFUND_PROCESSING_TIME_REQUIRED"
        );
    }

    if (result.replacementAvailable && !result.returnable) {
        throw buildError(
            "Replacement can be available only when the product is returnable.",
            422,
            "INVALID_REPLACEMENT_POLICY"
        );
    }

    return result;
}

/* =========================================================
   WARRANTY
========================================================= */

function normalizeWarranty(warranty, existingWarranty = null) {
    if (warranty === undefined || warranty === null) {
        return undefined;
    }

    /* BOOLEAN FORM */
    if (typeof warranty === "boolean") {
        if (warranty === false) return null;
        return {
            available: true,
            duration: null,
            type: null,
            provider: null,
            description: null,
            conditions: null,
            exclusions: null,
            serviceCenter: null,
        };
    }

    /* OBJECT FORM */
    if (!isPlainObject(warranty)) {
        throw buildError(
            "Warranty must be a boolean or an object.",
            422,
            "INVALID_WARRANTY"
        );
    }

    const source = { ...(existingWarranty || {}), ...warranty };

    const result = pickFields(source, [
        "available",
        "duration",
        "type",
        "provider",
        "description",
        "conditions",
        "exclusions",
        "serviceCenter",
    ]);

    result.available =
        result.available !== undefined
            ? normalizeBoolean(result.available, "available")
            : false;

    const fields = [
        ["duration", "Warranty duration", LIMITS.WARRANTY_DURATION_MIN, LIMITS.WARRANTY_DURATION_MAX],
        ["type", "Warranty type", LIMITS.WARRANTY_TYPE_MIN, LIMITS.WARRANTY_TYPE_MAX],
        ["provider", "Warranty provider", LIMITS.WARRANTY_PROVIDER_MIN, LIMITS.WARRANTY_PROVIDER_MAX],
        ["description", "Warranty description", LIMITS.WARRANTY_DESCRIPTION_MIN, LIMITS.WARRANTY_DESCRIPTION_MAX],
        ["conditions", "Warranty conditions", LIMITS.WARRANTY_CONDITIONS_MIN, LIMITS.WARRANTY_CONDITIONS_MAX],
        ["exclusions", "Warranty exclusions", LIMITS.WARRANTY_EXCLUSIONS_MIN, LIMITS.WARRANTY_EXCLUSIONS_MAX],
        ["serviceCenter", "Service center details", LIMITS.WARRANTY_SERVICE_CENTER_MIN, LIMITS.WARRANTY_SERVICE_CENTER_MAX],
    ];

    for (const [field, label, min, max] of fields) {
        if (result[field] !== undefined && result[field] !== null) {
            result[field] = validateTextField(result[field], label, min, max);
        }
    }

    if (result.available) {
        if (!result.duration) {
            throw buildError(
                "Warranty duration is required when warranty is available.",
                422,
                "WARRANTY_DURATION_REQUIRED"
            );
        }
        if (!result.type) {
            throw buildError(
                "Warranty type is required when warranty is available.",
                422,
                "WARRANTY_TYPE_REQUIRED"
            );
        }
        if (!result.provider) {
            throw buildError(
                "Warranty provider is required when warranty is available.",
                422,
                "WARRANTY_PROVIDER_REQUIRED"
            );
        }
        if (!result.serviceCenter) {
            throw buildError(
                "Service center details are required when warranty is available.",
                422,
                "WARRANTY_SERVICE_CENTER_REQUIRED"
            );
        }
    }

    return result;
}

/* =========================================================
   COMPLIANCE
   ---------------------------------------------------------
   ✅ FIXES:
     • Uppercase + format-validate the code fields (bis, isi,
       ce, rohs, fssai) for consistency with createProduct.
========================================================= */

function normalizeCompliance(compliance, existingCompliance = null) {
    if (!isPlainObject(compliance)) {
        throw buildError(
            "Compliance must be an object.",
            422,
            "INVALID_COMPLIANCE"
        );
    }

    const source = { ...(existingCompliance || {}), ...compliance };

    const result = pickFields(source, [
        "certifications",
        "bis",
        "isi",
        "ce",
        "rohs",
        "fssai",
        "countryOfOrigin",
        "manufacturer",
        "importer",
        "license",
        "regulatoryInformation",
        "safetyInformation",
    ]);

    if (result.certifications !== undefined && result.certifications !== null) {
        if (!Array.isArray(result.certifications)) {
            throw buildError(
                "Certifications must be an array.",
                422,
                "INVALID_CERTIFICATIONS"
            );
        }

        if (result.certifications.length > LIMITS.CERTIFICATIONS_MAX) {
            throw buildError(
                `Maximum ${LIMITS.CERTIFICATIONS_MAX} certifications are allowed.`,
                422,
                "TOO_MANY_CERTIFICATIONS"
            );
        }

        const certificationKeys = new Set();

        result.certifications = result.certifications.map((certification, index) => {
            if (!isPlainObject(certification)) {
                throw buildError(
                    `Certification at index ${index} must be an object.`,
                    422,
                    "INVALID_CERTIFICATION"
                );
            }

            const name = validateTextField(
                certification.name,
                `Certification name at index ${index}`,
                LIMITS.CERTIFICATION_NAME_MIN,
                LIMITS.CERTIFICATION_NAME_MAX,
                { required: true }
            );

            const number = validateTextField(
                certification.number,
                `Certification number at index ${index}`,
                LIMITS.CERTIFICATION_NUMBER_MIN,
                LIMITS.CERTIFICATION_NUMBER_MAX,
                { required: true }
            );

            const duplicateKey = `${name.toLowerCase()}|${number.toLowerCase()}`;

            if (certificationKeys.has(duplicateKey)) {
                throw buildError(
                    `Duplicate certification "${name}" / "${number}".`,
                    409,
                    "DUPLICATE_CERTIFICATION"
                );
            }

            certificationKeys.add(duplicateKey);

            return { name, number };
        });
    }

    /* ✅ Code fields — uppercase + format check */
    for (const field of ["bis", "isi", "ce", "rohs", "fssai"]) {
        if (result[field] !== undefined && result[field] !== null) {
            result[field] = validateTextField(
                result[field],
                field,
                LIMITS.COMPLIANCE_CERT_MIN,
                LIMITS.COMPLIANCE_CERT_MAX
            ).toUpperCase();

            if (!/^[A-Z0-9./_-]+$/.test(result[field])) {
                throw buildError(
                    `Compliance ${field} contains invalid characters.`,
                    422,
                    "INVALID_COMPLIANCE_CODE"
                );
            }
        }
    }

    if (result.countryOfOrigin !== undefined && result.countryOfOrigin !== null) {
        result.countryOfOrigin = validateTextField(
            result.countryOfOrigin,
            "Compliance country of origin",
            LIMITS.COMPLIANCE_COUNTRY_MIN,
            LIMITS.COMPLIANCE_COUNTRY_MAX
        );
    }

    if (result.manufacturer !== undefined && result.manufacturer !== null) {
        result.manufacturer = validateTextField(
            result.manufacturer,
            "Compliance manufacturer",
            LIMITS.COMPLIANCE_MANUFACTURER_MIN,
            LIMITS.COMPLIANCE_MANUFACTURER_MAX
        );
    }

    if (result.importer !== undefined && result.importer !== null) {
        result.importer = validateTextField(
            result.importer,
            "Compliance importer",
            LIMITS.COMPLIANCE_IMPORTER_MIN,
            LIMITS.COMPLIANCE_IMPORTER_MAX
        );
    }

    if (result.license !== undefined && result.license !== null) {
        result.license = validateTextField(
            result.license,
            "Compliance license",
            LIMITS.COMPLIANCE_LICENSE_MIN,
            LIMITS.COMPLIANCE_LICENSE_MAX
        );
    }

    if (result.regulatoryInformation !== undefined && result.regulatoryInformation !== null) {
        result.regulatoryInformation = validateTextField(
            result.regulatoryInformation,
            "Regulatory information",
            LIMITS.COMPLIANCE_REGULATORY_MIN,
            LIMITS.COMPLIANCE_REGULATORY_MAX
        );
    }

    if (result.safetyInformation !== undefined && result.safetyInformation !== null) {
        result.safetyInformation = validateTextField(
            result.safetyInformation,
            "Safety information",
            LIMITS.COMPLIANCE_SAFETY_MIN,
            LIMITS.COMPLIANCE_SAFETY_MAX
        );
    }

    return result;
}

/* =========================================================
   NUTRITION
   ---------------------------------------------------------
   ✅ FIXES:
     • Alias handling: batch → batchNumber
                        fssai → fssaiLicense
                        storage → storageInstructions
     • Uses NUTRITION_ALLOWED_FIELDS (no manufacturingDate,
       expiryDate — removed from model).
========================================================= */

function normalizeNutrition(nutrition, existingNutrition = null) {
    if (!isPlainObject(nutrition)) {
        throw buildError(
            "Nutrition must be an object.",
            422,
            "INVALID_NUTRITION"
        );
    }

    /* ✅ Alias mapping BEFORE merging with existing */
    const incoming = { ...nutrition };

    if (!isProvided(incoming.batchNumber) && isProvided(incoming.batch)) {
        incoming.batchNumber = incoming.batch;
    }
    if (!isProvided(incoming.fssaiLicense) && isProvided(incoming.fssai)) {
        incoming.fssaiLicense = incoming.fssai;
    }
    if (
        !isProvided(incoming.storageInstructions) &&
        isProvided(incoming.storage)
    ) {
        incoming.storageInstructions = incoming.storage;
    }

    const source = { ...(existingNutrition || {}), ...incoming };

    const result = pickFields(source, NUTRITION_ALLOWED_FIELDS);

    if (result.vegType !== undefined && result.vegType !== null) {
        result.vegType = validateEnumValue(result.vegType, "Veg type", VEG_TYPES);
    }

    if (result.ingredients !== undefined && result.ingredients !== null) {
        result.ingredients = validateTextField(
            result.ingredients,
            "Ingredients",
            LIMITS.NUTRITION_INGREDIENTS_MIN,
            LIMITS.NUTRITION_INGREDIENTS_MAX
        );
    }

    if (result.allergens !== undefined && result.allergens !== null) {
        result.allergens = validateTextField(
            result.allergens,
            "Allergens",
            LIMITS.NUTRITION_ALLERGENS_MIN,
            LIMITS.NUTRITION_ALLERGENS_MAX
        );
    }

    if (result.servingSize !== undefined && result.servingSize !== null) {
        result.servingSize = validateTextField(
            result.servingSize,
            "Serving size",
            LIMITS.NUTRITION_SERVING_SIZE_MIN,
            LIMITS.NUTRITION_SERVING_SIZE_MAX
        );
    }

    if (result.netQuantity !== undefined && result.netQuantity !== null) {
        result.netQuantity = validateTextField(
            result.netQuantity,
            "Net quantity",
            LIMITS.NUTRITION_NET_QUANTITY_MIN,
            LIMITS.NUTRITION_NET_QUANTITY_MAX
        );
    }

    if (result.batchNumber !== undefined && result.batchNumber !== null) {
        result.batchNumber = validateTextField(
            result.batchNumber,
            "Batch number",
            LIMITS.NUTRITION_BATCH_MIN,
            LIMITS.NUTRITION_BATCH_MAX
        );

        if (!/^[A-Za-z0-9_./-]+$/.test(result.batchNumber)) {
            throw buildError(
                "Batch number contains invalid characters.",
                422,
                "INVALID_NUTRITION_BATCH_NUMBER"
            );
        }
    }

    if (result.fssaiLicense !== undefined && result.fssaiLicense !== null) {
        result.fssaiLicense = validateTextField(
            result.fssaiLicense,
            "FSSAI license",
            LIMITS.NUTRITION_FSSAI_MIN,
            LIMITS.NUTRITION_FSSAI_MAX
        ).toUpperCase();

        if (!/^[A-Z0-9./_-]+$/.test(result.fssaiLicense)) {
            throw buildError(
                "FSSAI license contains invalid characters.",
                422,
                "INVALID_NUTRITION_FSSAI_LICENSE"
            );
        }
    }

    if (
        result.storageInstructions !== undefined &&
        result.storageInstructions !== null
    ) {
        result.storageInstructions = validateTextField(
            result.storageInstructions,
            "Storage instructions",
            LIMITS.NUTRITION_STORAGE_MIN,
            LIMITS.NUTRITION_STORAGE_MAX
        );
    }

    if (result.nutritionData !== undefined && result.nutritionData !== null) {
        if (!isPlainObject(result.nutritionData)) {
            throw buildError(
                "Nutrition data must be an object.",
                422,
                "INVALID_NUTRITION_DATA"
            );
        }

        const entries = Object.entries(result.nutritionData);

        if (entries.length > LIMITS.NUTRITION_DATA_MAX_KEYS) {
            throw buildError(
                `Nutrition data cannot contain more than ${LIMITS.NUTRITION_DATA_MAX_KEYS} keys.`,
                422,
                "TOO_MANY_NUTRITION_FIELDS"
            );
        }

        const normalizedData = {};
        const keys = new Set();

        for (const [key, value] of entries) {
            const normalizedKey = String(key).trim();

            if (normalizedKey.length < LIMITS.NUTRITION_KEY_MIN) {
                throw buildError(
                    "Nutrition data key cannot be empty.",
                    422,
                    "INVALID_NUTRITION_KEY"
                );
            }

            if (normalizedKey.length > LIMITS.NUTRITION_KEY_MAX) {
                throw buildError(
                    `Nutrition data key cannot exceed ${LIMITS.NUTRITION_KEY_MAX} characters.`,
                    422,
                    "NUTRITION_KEY_TOO_LONG"
                );
            }

            const duplicateKey = normalizedKey.toLowerCase();

            /* Reject prototype-pollution keys */
            if (RESERVED_NUTRITION_KEYS.has(duplicateKey)) {
                throw buildError(
                    `Nutrition data key "${normalizedKey}" is not allowed.`,
                    422,
                    "INVALID_NUTRITION_KEY"
                );
            }

            if (keys.has(duplicateKey)) {
                throw buildError(
                    `Duplicate nutrition data key "${normalizedKey}".`,
                    409,
                    "DUPLICATE_NUTRITION_KEY"
                );
            }

            keys.add(duplicateKey);

            if (typeof value !== "string" && typeof value !== "number") {
                throw buildError(
                    `Nutrition data "${normalizedKey}" must be text or number.`,
                    422,
                    "INVALID_NUTRITION_VALUE"
                );
            }

            if (typeof value === "number") {
                if (
                    !Number.isFinite(value) ||
                    value < LIMITS.NUTRITION_NUMBER_MIN ||
                    value > LIMITS.NUTRITION_NUMBER_MAX
                ) {
                    throw buildError(
                        `Nutrition data "${normalizedKey}" contains an invalid number.`,
                        422,
                        "INVALID_NUTRITION_NUMBER"
                    );
                }
            }

            if (
                typeof value === "string" &&
                value.trim().length > LIMITS.NUTRITION_VALUE_MAX
            ) {
                throw buildError(
                    `Nutrition data "${normalizedKey}" cannot exceed ${LIMITS.NUTRITION_VALUE_MAX} characters.`,
                    422,
                    "NUTRITION_VALUE_TOO_LONG"
                );
            }

            normalizedData[normalizedKey] =
                typeof value === "string" ? value.trim() : value;
        }

        result.nutritionData =
            Object.keys(normalizedData).length > 0 ? normalizedData : null;
    }

    return result;
}

/* =========================================================
   NUTRITION APPLICABILITY
========================================================= */

function isNutritionAllowedForProductType(productType) {
    if (typeof productType !== "string") return false;
    return NUTRITION_ALLOWED_TYPE_SET.has(productType.trim().toUpperCase());
}

/* =========================================================
   ONE-TO-ONE CHILD UPSERT
========================================================= */

async function upsertOne(Model, productId, data, transaction) {
    if (data === undefined || data === null) return null;

    if (!isPlainObject(data)) {
        throw buildError(
            "Child section must be an object.",
            422,
            "INVALID_CHILD_SECTION"
        );
    }

    const safeData = { ...data };

    delete safeData.productId;
    delete safeData.id;
    delete safeData.sellerId;
    delete safeData.createdAt;
    delete safeData.updatedAt;

    const existing = await Model.findOne({
        where: { productId },
        transaction,
    });

    if (existing) {
        await existing.update(safeData, { transaction, validate: true });
        return existing;
    }

    return Model.create({ productId, ...safeData }, { transaction, validate: true });
}

/* =========================================================
   FETCH EXISTING CHILD
========================================================= */

async function findChild(Model, productId, transaction) {
    return Model.findOne({ where: { productId }, transaction });
}

/* =========================================================
   LOCAL isProvided HELPER
========================================================= */

function isProvided(value) {
    return !(
        value === undefined ||
        value === null ||
        (typeof value === "string" && value.trim() === "")
    );
}

/* =========================================================
   VALIDATE COLLECTION
========================================================= */

async function validateModelCollection(Model, records, transaction) {
    for (const record of records) {
        const data =
            typeof record.toJSON === "function" ? record.toJSON() : record;

        await validateModelPayload(Model, data, {
            isNewRecord: false,
            transaction,
        });
    }
}

/* =========================================================
   FINAL PRODUCT VALIDATION
========================================================= */

async function validateFinalProduct(product, transaction) {
    if (!product) {
        throw buildError(
            "Product could not be loaded for final validation.",
            500,
            "PRODUCT_FINAL_VALIDATION_ERROR"
        );
    }

    const productData = {
        name: product.name,
        productType: product.productType,

        brand: product.brand,
        sku: product.sku,

        batchNumber: product.batchNumber,
        fssaiLicenseNumber: product.fssaiLicenseNumber,

        categoryId: product.categoryId,
        subcategoryId: product.subcategoryId,
        subSubcategoryId: product.subSubcategoryId,

        price: product.price,
        oldPrice: product.oldPrice,

        discountPercent: product.discountPercent,
        taxPercent: product.taxPercent,

        currency: product.currency,

        stockQuantity: product.stockQuantity,
        lowStockAlert: product.lowStockAlert,
        minimumOrderQty: product.minimumOrderQty,

        unit: product.unit,
        badge: product.badge,
        tags: product.tags,

        shortDescription: product.shortDescription,
        description: product.description,

        manufacturingDate: product.manufacturingDate,
        expiryDate: product.expiryDate,
        returnUntil: product.returnUntil,

        manufacturer: product.manufacturer,
        countryOfOrigin: product.countryOfOrigin,
    };

    const validated = validateBasicProductPayload(productData, {
        draft: false,
        partial: false,
    });

    if (!validated.productType) {
        throw buildError(
            "Product type is required before submission.",
            422,
            "PRODUCT_TYPE_REQUIRED"
        );
    }

    validateEnumValue(validated.productType, "productType", PRODUCT_TYPES, {
        required: true,
    });

    /* CURRENCY — INDIA ONLY */
    validateCurrencyValue(validated.currency, "currency");

    validateProductCrossFields(validated);

    validateStockRelationships(
        validated.stockQuantity,
        validated.lowStockAlert,
        validated.minimumOrderQty
    );

    await validateCategoryHierarchy(
        {
            categoryId: validated.categoryId,
            subcategoryId: validated.subcategoryId,
            subSubcategoryId: validated.subSubcategoryId,
        },
        { transaction }
    );

    await validateUnitExists(validated.unit, { transaction });

    await validateProductSku(validated.sku, product.sellerId, {
        transaction,
        excludeProductId: product.id,
    });

    const mainImage = await ProductMedia.findOne({
        where: { productId: product.id, type: "MAIN_IMAGE" },
        transaction,
    });

    if (!mainImage) {
        throw buildError(
            "Main product image is required before submission.",
            422,
            "MAIN_IMAGE_REQUIRED"
        );
    }

    if (!product.description || String(product.description).trim().length < 20) {
        throw buildError(
            "Product description must contain at least 20 characters before submission.",
            422,
            "DESCRIPTION_REQUIRED"
        );
    }

    const media = await ProductMedia.findAll({
        where: { productId: product.id },
        transaction,
    });

    if (!media.length) {
        throw buildError(
            "At least one product media item is required before submission.",
            422,
            "MEDIA_REQUIRED"
        );
    }

    await validateModelCollection(ProductMedia, media, transaction);

    const variants = await ProductVariant.findAll({
        where: { productId: product.id },
        transaction,
    });

    await validateModelCollection(ProductVariant, variants, transaction);

    const specifications = await ProductSpecification.findAll({
        where: { productId: product.id },
        transaction,
    });

    await validateModelCollection(ProductSpecification, specifications, transaction);

    const usageSteps = await ProductUsageStep.findAll({
        where: { productId: product.id },
        transaction,
    });

    await validateModelCollection(ProductUsageStep, usageSteps, transaction);

    const detail = await findChild(ProductDetail, product.id, transaction);
    if (detail) {
        await validateModelPayload(ProductDetail, detail.toJSON(), {
            isNewRecord: false,
            transaction,
        });
    }

    /* NUTRITION — only allowed for FOOD_DAIRY */
    const nutritionRecord = await findChild(ProductNutrition, product.id, transaction);
    if (nutritionRecord) {
        if (!isNutritionAllowedForProductType(product.productType)) {
            throw buildError(
                `Nutrition information is only allowed for ${NUTRITION_ALLOWED_PRODUCT_TYPES.join(", ")} products. Please remove nutrition data before submitting this product.`,
                422,
                "NUTRITION_NOT_APPLICABLE"
            );
        }

        await validateModelPayload(ProductNutrition, nutritionRecord.toJSON(), {
            isNewRecord: false,
            transaction,
        });
    }

    const shipping = await findChild(ProductShipping, product.id, transaction);
    if (shipping) {
        await validateModelPayload(ProductShipping, shipping.toJSON(), {
            isNewRecord: false,
            transaction,
        });
    }

    const offer = await findChild(ProductOffer, product.id, transaction);
    if (offer) {
        await validateModelPayload(ProductOffer, offer.toJSON(), {
            isNewRecord: false,
            transaction,
        });
    }

    const coupon = await findChild(ProductCoupon, product.id, transaction);
    if (coupon) {
        await validateModelPayload(ProductCoupon, coupon.toJSON(), {
            isNewRecord: false,
            transaction,
        });
    }

    const reward = await findChild(ProductReward, product.id, transaction);
    if (reward) {
        await validateModelPayload(ProductReward, reward.toJSON(), {
            isNewRecord: false,
            transaction,
        });
    }

    const returnPolicy = await findChild(ProductReturnPolicy, product.id, transaction);
    if (returnPolicy) {
        await validateModelPayload(ProductReturnPolicy, returnPolicy.toJSON(), {
            isNewRecord: false,
            transaction,
        });
    }

    const warranty = await findChild(ProductWarranty, product.id, transaction);
    if (warranty) {
        await validateModelPayload(ProductWarranty, warranty.toJSON(), {
            isNewRecord: false,
            transaction,
        });
    }

    const compliance = await findChild(ProductCompliance, product.id, transaction);
    if (compliance) {
        await validateModelPayload(ProductCompliance, compliance.toJSON(), {
            isNewRecord: false,
            transaction,
        });
    }

    return true;
}

/* =========================================================
   UPDATE PRODUCT
========================================================= */

async function updateProduct({
    productId,
    sellerId,
    body = {},
    submit = false,
}) {
    if (!isPlainObject(body)) {
        throw buildError(
            "Product update body must be an object.",
            400,
            "INVALID_PRODUCT_UPDATE_BODY"
        );
    }

    const normalizedSellerId = validateSellerId(sellerId);

    const normalizedProductId = validateUUID(
        productId,
        "Product",
        "INVALID_PRODUCT_ID"
    );

    if (typeof submit !== "boolean") {
        throw buildError(
            "Submit must be true or false.",
            400,
            "INVALID_SUBMIT_VALUE"
        );
    }

    console.log("\n╔══════════════════════════════════════════════════════╗");
    console.log("║  SJR CROWNIA — UPDATE PRODUCT SERVICE               ║");
    console.log("╚══════════════════════════════════════════════════════╝");

    console.log("► PRODUCT ID  :", normalizedProductId);
    console.log("► SELLER ID   :", normalizedSellerId);
    console.log("► SUBMIT MODE :", Boolean(submit));
    console.log("► BODY KEYS   :", Object.keys(body).join(", "));
    console.log("══════════════════════════════════════════════════════\n");

    const transaction = await sequelize.transaction();

    try {
        /* LOAD OWNED PRODUCT */
        const product = await getOwnedProduct(
            normalizedProductId,
            normalizedSellerId,
            { transaction }
        );

        /* STATUS GUARDS */
        if (product.status === "PENDING") {
            throw buildError(
                "Pending products cannot be edited until reviewed.",
                409,
                "PENDING_PRODUCT_LOCKED"
            );
        }

        if (product.status === "ACTIVE" && submit) {
            throw buildError(
                "An active product cannot be submitted again.",
                400,
                "ACTIVE_PRODUCT_CANNOT_RESUBMIT"
            );
        }

        /* PROTECTED CLIENT FIELDS */
        const protectedFields = [
            "id",
            "productId",
            "sellerId",
            "status",
            "isDraft",
            "createdAt",
            "updatedAt",
        ];

        for (const field of protectedFields) {
            if (hasOwn(body, field)) {
                throw buildError(
                    `${field} cannot be changed by the client.`,
                    403,
                    `PROTECTED_FIELD_${field.toUpperCase().replace(/[^A-Z0-9]+/g, "_")}`
                );
            }
        }

        /* ✅ SPLIT CHILD SECTIONS BEFORE CENTRAL VALIDATION */
        const { root: rootBody, children: childBody } = extractChildSections(body);

        /* BASIC PRODUCT VALIDATION — only top-level columns */
        const validated = validateBasicProductPayload(rootBody, {
            draft: !submit,
            partial: !submit,
        });

        /* CURRENCY — INDIA ONLY (if provided) */
        if (validated.currency !== undefined) {
            validated.currency = validateCurrencyValue(
                validated.currency,
                "currency"
            );
        }

        /* PRODUCT TYPE */
        let incomingProductType;

        if (
            validated.productType !== undefined &&
            validated.productType !== null &&
            validated.productType !== ""
        ) {
            incomingProductType = validateEnumValue(
                validated.productType,
                "productType",
                PRODUCT_TYPES
            );
        }

        const finalProductType =
            incomingProductType !== undefined
                ? incomingProductType
                : product.productType;

        if (submit && !finalProductType) {
            throw buildError(
                "Product type is required before submission.",
                422,
                "PRODUCT_TYPE_REQUIRED"
            );
        }

        if (finalProductType) {
            validateEnumValue(finalProductType, "productType", PRODUCT_TYPES, {
                required: submit,
            });
        }

        /* FOOD_DAIRY-only guard — nutrition */
        if (
            childBody.nutrition !== undefined &&
            childBody.nutrition !== null
        ) {
            if (!isNutritionAllowedForProductType(finalProductType)) {
                throw buildError(
                    `Nutrition information is only allowed for ${NUTRITION_ALLOWED_PRODUCT_TYPES.join(", ")} products.`,
                    422,
                    "NUTRITION_NOT_APPLICABLE",
                    {
                        allowedFor: [...NUTRITION_ALLOWED_PRODUCT_TYPES],
                        received: finalProductType,
                    }
                );
            }
        }

        /* If productType was changed away from FOOD_DAIRY,
           reject if a nutrition record already exists. */
        const existingNutritionRecord = await findChild(
            ProductNutrition,
            product.id,
            transaction
        );

        if (
            existingNutritionRecord &&
            !isNutritionAllowedForProductType(finalProductType)
        ) {
            throw buildError(
                `Nutrition information is only allowed for ${NUTRITION_ALLOWED_PRODUCT_TYPES.join(", ")} products. This product has existing nutrition data that must be removed before changing its product type.`,
                422,
                "NUTRITION_NOT_APPLICABLE",
                {
                    allowedFor: [...NUTRITION_ALLOWED_PRODUCT_TYPES],
                    received: finalProductType,
                }
            );
        }

        /* CATEGORY */
        const categoryId =
            validated.categoryId !== undefined
                ? validated.categoryId
                : product.categoryId;

        const subcategoryId =
            validated.subcategoryId !== undefined
                ? validated.subcategoryId
                : product.subcategoryId;

        const subSubcategoryId =
            validated.subSubcategoryId !== undefined
                ? validated.subSubcategoryId
                : product.subSubcategoryId;

        await validateCategoryHierarchy(
            { categoryId, subcategoryId, subSubcategoryId },
            { transaction }
        );

        /* UNIT MASTER */
        const resolvedUnit =
            validated.unit !== undefined ? validated.unit : product.unit;

        await validateUnitExists(resolvedUnit, { transaction });

        /* SKU */
        const sku = validated.sku !== undefined ? validated.sku : product.sku;

        await validateProductSku(sku, normalizedSellerId, {
            transaction,
            excludeProductId: product.id,
        });

        /* MERGED PRODUCT */
        const mergedProductData = {
            name: validated.name !== undefined ? validated.name : product.name,
            productType: finalProductType,

            brand:
                validated.brand !== undefined ? validated.brand : product.brand,

            sku: validated.sku !== undefined ? validated.sku : product.sku,

            batchNumber:
                validated.batchNumber !== undefined
                    ? validated.batchNumber
                    : product.batchNumber,

            fssaiLicenseNumber:
                validated.fssaiLicenseNumber !== undefined
                    ? validated.fssaiLicenseNumber
                    : product.fssaiLicenseNumber,

            categoryId,
            subcategoryId,
            subSubcategoryId,

            price:
                validated.price !== undefined ? validated.price : product.price,

            oldPrice:
                validated.oldPrice !== undefined
                    ? validated.oldPrice
                    : product.oldPrice,

            discountPercent:
                validated.discountPercent !== undefined
                    ? validated.discountPercent
                    : product.discountPercent,

            taxPercent:
                validated.taxPercent !== undefined
                    ? validated.taxPercent
                    : product.taxPercent,

            currency:
                validated.currency !== undefined
                    ? validated.currency
                    : product.currency || DEFAULT_CURRENCY,

            stockQuantity:
                validated.stockQuantity !== undefined
                    ? validated.stockQuantity
                    : product.stockQuantity,

            lowStockAlert:
                validated.lowStockAlert !== undefined
                    ? validated.lowStockAlert
                    : product.lowStockAlert,

            minimumOrderQty:
                validated.minimumOrderQty !== undefined
                    ? validated.minimumOrderQty
                    : product.minimumOrderQty,

            unit: validated.unit !== undefined ? validated.unit : product.unit,

            badge:
                validated.badge !== undefined ? validated.badge : product.badge,

            tags: validated.tags !== undefined ? validated.tags : product.tags,

            shortDescription:
                validated.shortDescription !== undefined
                    ? validated.shortDescription
                    : product.shortDescription,

            description:
                validated.description !== undefined
                    ? validated.description
                    : product.description,

            manufacturingDate:
                validated.manufacturingDate !== undefined
                    ? validated.manufacturingDate
                    : product.manufacturingDate,

            expiryDate:
                validated.expiryDate !== undefined
                    ? validated.expiryDate
                    : product.expiryDate,

            returnUntil:
                validated.returnUntil !== undefined
                    ? validated.returnUntil
                    : product.returnUntil,

            countryOfOrigin:
                validated.countryOfOrigin !== undefined
                    ? validated.countryOfOrigin
                    : product.countryOfOrigin,

            manufacturer:
                validated.manufacturer !== undefined
                    ? validated.manufacturer
                    : product.manufacturer,
        };

        /* CROSS FIELD VALIDATION */
        validateProductCrossFields(mergedProductData);

        validateStockRelationships(
            mergedProductData.stockQuantity,
            mergedProductData.lowStockAlert,
            mergedProductData.minimumOrderQty
        );

        /* CHILD PRE-VALIDATION */
        let media;
        let variants;
        let specifications;
        let details;
        let usageSteps;
        let nutrition;
        let shipping;
        let offer;
        let coupon;
        let reward;
        let returnPolicy;
        let warranty;
        let compliance;

        const existingDetail =
            childBody.details !== undefined
                ? await findChild(ProductDetail, product.id, transaction)
                : null;

        const existingNutrition =
            childBody.nutrition !== undefined
                ? await findChild(ProductNutrition, product.id, transaction)
                : null;

        const existingShipping =
            childBody.shipping !== undefined
                ? await findChild(ProductShipping, product.id, transaction)
                : null;

        const existingOffer =
            childBody.offer !== undefined
                ? await findChild(ProductOffer, product.id, transaction)
                : null;

        const existingCoupon =
            childBody.coupon !== undefined
                ? await findChild(ProductCoupon, product.id, transaction)
                : null;

        const existingReward =
            childBody.reward !== undefined
                ? await findChild(ProductReward, product.id, transaction)
                : null;

        const existingReturnPolicy =
            childBody.returnPolicy !== undefined
                ? await findChild(ProductReturnPolicy, product.id, transaction)
                : null;

        const existingWarranty =
            childBody.warranty !== undefined
                ? await findChild(ProductWarranty, product.id, transaction)
                : null;

        const existingCompliance =
            childBody.compliance !== undefined
                ? await findChild(ProductCompliance, product.id, transaction)
                : null;

        /* MEDIA */
        if (childBody.media !== undefined) {
            media = normalizeMediaRows(childBody.media, product.id);

            for (const row of media) {
                await validateModelPayload(ProductMedia, row, {
                    isNewRecord: true,
                    transaction,
                });
            }
        }

        /* VARIANTS */
        if (childBody.variants !== undefined) {
            variants = normalizeVariantRows(childBody.variants, product.id);

            await validateVariantSkus(variants, {
                transaction,
                productId: product.id,
            });

            for (const row of variants) {
                await validateModelPayload(ProductVariant, row, {
                    isNewRecord: true,
                    transaction,
                });
            }
        }

        /* SPECIFICATIONS */
        if (childBody.specifications !== undefined) {
            specifications = normalizeSpecifications(childBody.specifications);

            for (const row of specifications) {
                await validateModelPayload(
                    ProductSpecification,
                    { ...row, productId: product.id },
                    { isNewRecord: true, transaction }
                );
            }
        }

        /* DETAILS */
        if (childBody.details !== undefined) {
            details = normalizeDetails({
                ...(existingDetail ? existingDetail.toJSON() : {}),
                ...childBody.details,
            });
        }

        /* USAGE STEPS */
        if (childBody.usageSteps !== undefined) {
            usageSteps = normalizeUsageSteps(childBody.usageSteps);

            for (const row of usageSteps) {
                await validateModelPayload(
                    ProductUsageStep,
                    { ...row, productId: product.id },
                    { isNewRecord: true, transaction }
                );
            }
        }

        /* NUTRITION
           ✅ Removed duplicate external validateNutrition() call.
              normalizeNutrition already does full validation. */
        if (childBody.nutrition !== undefined) {
            nutrition = normalizeNutrition(
                childBody.nutrition,
                existingNutrition ? existingNutrition.toJSON() : null
            );
        }

        /* SHIPPING */
        if (childBody.shipping !== undefined) {
            shipping = normalizeShipping(
                childBody.shipping,
                existingShipping ? existingShipping.toJSON() : null
            );
        }

        /* OFFER */
        if (childBody.offer !== undefined) {
            offer = normalizeOffer(
                childBody.offer,
                existingOffer ? existingOffer.toJSON() : null
            );
        }

        /* COUPON */
        if (childBody.coupon !== undefined) {
            coupon = normalizeCoupon(
                childBody.coupon,
                existingCoupon ? existingCoupon.toJSON() : null
            );
        }

        /* REWARD */
        if (childBody.reward !== undefined) {
            reward = normalizeReward(
                childBody.reward,
                existingReward ? existingReward.toJSON() : null
            );
        }

        /* RETURN POLICY */
        if (childBody.returnPolicy !== undefined) {
            returnPolicy = normalizeReturnPolicy(
                childBody.returnPolicy,
                existingReturnPolicy ? existingReturnPolicy.toJSON() : null
            );
        }

        /* WARRANTY */
        if (childBody.warranty !== undefined) {
            warranty = normalizeWarranty(
                childBody.warranty,
                existingWarranty ? existingWarranty.toJSON() : null
            );
        }

        /* COMPLIANCE */
        if (childBody.compliance !== undefined) {
            compliance = normalizeCompliance(
                childBody.compliance,
                existingCompliance ? existingCompliance.toJSON() : null
            );
        }

        /* PRODUCT FIELDS */
        const productFields = pickFields(validated, [
            "name",
            "productType",
            "brand",
            "sku",
            "batchNumber",
            "fssaiLicenseNumber",

            "categoryId",
            "subcategoryId",
            "subSubcategoryId",

            "price",
            "oldPrice",
            "discountPercent",
            "taxPercent",
            "currency",

            "stockQuantity",
            "lowStockAlert",
            "unit",
            "minimumOrderQty",

            "badge",
            "tags",

            "manufacturingDate",
            "expiryDate",
            "returnUntil",

            "countryOfOrigin",
            "manufacturer",

            "shortDescription",
            "description",
        ]);

        if (productFields.productType !== undefined) {
            productFields.productType = validateEnumValue(
                productFields.productType,
                "productType",
                PRODUCT_TYPES,
                { required: submit }
            );
        }

        if (productFields.productType === undefined) {
            productFields.productType = finalProductType;
        }

        delete productFields.status;
        delete productFields.isDraft;

        /* STATUS */
        if (submit) {
            productFields.status = "PENDING";
            productFields.isDraft = false;
        } else if (product.status === "DRAFT") {
            productFields.status = "DRAFT";
            productFields.isDraft = true;
        } else if (product.status === "REJECTED") {
            productFields.status = "DRAFT";
            productFields.isDraft = true;
        }

        /* UPDATE MAIN PRODUCT */
        await product.update(cleanUndefined(productFields), {
            transaction,
            validate: true,
        });

        /* REPLACE MEDIA */
        if (media !== undefined) {
            await ProductMedia.destroy({
                where: { productId: product.id },
                transaction,
            });

            if (media.length > 0) {
                await ProductMedia.bulkCreate(media, {
                    transaction,
                    validate: true,
                });
            }
        }

        /* REPLACE VARIANTS */
        if (variants !== undefined) {
            await ProductVariant.destroy({
                where: { productId: product.id },
                transaction,
            });

            if (variants.length > 0) {
                await ProductVariant.bulkCreate(variants, {
                    transaction,
                    validate: true,
                });
            }
        }

        /* REPLACE SPECIFICATIONS */
        if (specifications !== undefined) {
            await ProductSpecification.destroy({
                where: { productId: product.id },
                transaction,
            });

            if (specifications.length > 0) {
                await ProductSpecification.bulkCreate(
                    specifications.map((row) => ({
                        ...row,
                        productId: product.id,
                    })),
                    { transaction, validate: true }
                );
            }
        }

        /* DETAILS */
        if (details !== undefined) {
            await upsertOne(ProductDetail, product.id, details, transaction);
        }

        /* USAGE STEPS */
        if (usageSteps !== undefined) {
            await ProductUsageStep.destroy({
                where: { productId: product.id },
                transaction,
            });

            if (usageSteps.length > 0) {
                await ProductUsageStep.bulkCreate(
                    usageSteps.map((row) => ({
                        ...row,
                        productId: product.id,
                    })),
                    { transaction, validate: true }
                );
            }
        }

        /* NUTRITION */
        if (nutrition !== undefined) {
            await upsertOne(ProductNutrition, product.id, nutrition, transaction);
        }

        /* SHIPPING */
        if (shipping !== undefined) {
            await upsertOne(ProductShipping, product.id, shipping, transaction);
        }

        /* OFFER */
        if (offer !== undefined) {
            await upsertOne(ProductOffer, product.id, offer, transaction);
        }

        /* COUPON */
        if (coupon !== undefined) {
            await upsertOne(ProductCoupon, product.id, coupon, transaction);
        }

        /* REWARD */
        if (reward !== undefined) {
            await upsertOne(ProductReward, product.id, reward, transaction);
        }

        /* RETURN POLICY */
        if (returnPolicy !== undefined) {
            await upsertOne(
                ProductReturnPolicy,
                product.id,
                returnPolicy,
                transaction
            );
        }

        /* WARRANTY */
        if (warranty !== undefined) {
            if (warranty === null) {
                await ProductWarranty.destroy({
                    where: { productId: product.id },
                    transaction,
                });
            } else {
                await upsertOne(ProductWarranty, product.id, warranty, transaction);
            }
        }

        /* COMPLIANCE */
        if (compliance !== undefined) {
            await upsertOne(ProductCompliance, product.id, compliance, transaction);
        }

        /* FINAL SUBMISSION */
        if (submit) {
            await product.reload({ transaction });

            await validateFinalProduct(product, transaction);

            await product.update(
                { status: "PENDING", isDraft: false },
                { transaction, validate: true }
            );
        }

        /* COMMIT */
        await product.reload({ transaction });

        const persistedVariants = await ProductVariant.findAll({
            attributes: ["unit"],
            where: { productId: product.id },
            transaction,
        });

        await lockProductUnitsForUse({
            unitNames: [
                product.unit,
                ...persistedVariants.map((variant) => variant.unit),
            ],
            transaction,
        });

        await transaction.commit();

        console.log(
            "[SJR CROWNIA] PRODUCT UPDATE COMMITTED:",
            product.id
        );

        return product;
    } catch (error) {
        try {
            await transaction.rollback();
        } catch (rollbackError) {
            console.error(
                "[SJR CROWNIA] PRODUCT UPDATE ROLLBACK FAILED:",
                rollbackError
            );
        }

        console.error("[SJR CROWNIA] PRODUCT UPDATE FAILED:", {
            productId: normalizedProductId,
            sellerId: normalizedSellerId,
            submit: Boolean(submit),
            code: error?.code,
            message: error?.message,
        });

        throw error;
    }
}

/* =========================================================
   EXPORT
========================================================= */

module.exports = {
    updateProduct,

    PRODUCT_TYPES,
    PRODUCT_TYPE_SET,
    DEFAULT_CURRENCY,
    ALLOWED_CURRENCIES,
    DEFAULT_SHIPPING_METHOD,
    LIMITS,

    NUTRITION_ALLOWED_PRODUCT_TYPES,
    NUTRITION_ALLOWED_FIELDS,
    SHIPPING_ALLOWED_FIELDS,
    PRODUCT_CHILD_SECTIONS,
    RESERVED_NUTRITION_KEYS,

    normalizeWeight,

    isNutritionAllowedForProductType,

    validateEnumValue,
    validateCurrencyValue,
    validateTextField,
    validateStringArray,

    validateIntegerRange,
    validateNumberRange,

    normalizeBoolean,
    normalizeDateOnly,
    isUUIDv4,
    validateUUIDv4,

    validateStockRelationships,

    normalizeSpecifications,
    normalizeUsageSteps,
    normalizeDetails,
    normalizeShipping,
    normalizeOffer,
    normalizeCoupon,
    normalizeReward,
    normalizeReturnPolicy,
    normalizeWarranty,
    normalizeCompliance,
    normalizeNutrition,

    validateFinalProduct,

    buildError,
    extractChildSections,
};