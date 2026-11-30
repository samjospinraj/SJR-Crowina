"use strict";

/**
 * =========================================================
 * SJR CROWNIA
 * CREATE PRODUCT SERVICE
 *
 * FILE:
 * services/seller/product/createProductService.js
 *
 * CURRENCY POLICY
 * ---------------------------------------------------------
 * • Only Indian Rupee (INR) is accepted.
 * • Any other currency (USD, EUR, GBP, ...) is rejected.
 *
 * RESPONSIBILITY
 * ---------------------------------------------------------
 * • Create seller product
 * • Normalize frontend payload
 * • Validate required (*) fields
 * • Validate min / max limits
 * • Validate primitive types
 * • Validate UUID v4
 * • Validate DATEONLY fields
 * • Validate decimal precision
 * • Validate nested product collections
 * • Validate conditional child sections
 * • Require MAIN_IMAGE for non-draft products
 * • Validate unit against ProductUnit master
 * • Validate lowStockAlert <= stockQuantity
 * • Validate minimumOrderQty <= stockQuantity
 * • ✅ Nutrition is FOOD_DAIRY-only
 * • Apply safe defaults
 * • Keep sellerId server/JWT controlled
 * • Create all child records inside one transaction
 * ========================================================
 */

const { sequelize } = require("../../../models");
const { isUUID } = require("validator");
const { lockProductUnitsForUse } = require("./productUnitService");

/* =========================================================
   MODELS
========================================================= */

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
   CENTRAL VALIDATION SERVICE
========================================================= */

const {
    validateCreateProductPayload,
    validateSellerId,
    validateUnitExists,
    createError,
    logValidationStart,
    logLimits,
    logValidationErrors,
    logValidatedData,
} = require("./productValidationService");

/* =========================================================
   REQUIRED PRODUCT FIELDS
========================================================= */

const PRODUCT_REQUIRED_FIELDS = Object.freeze([
    "name",
    "productType",
    "categoryId",
    "price",
    "stockQuantity",
    "description",
]);

const CONDITIONAL_REQUIRED_FIELDS = Object.freeze({
    DRAFT: Object.freeze([
        "name",
        "productType",
        "categoryId",
        "price",
        "stockQuantity",
    ]),

    NON_DRAFT: Object.freeze([
        "name",
        "productType",
        "categoryId",
        "price",
        "stockQuantity",
        "description",
        "media.MAIN_IMAGE",
    ]),
});

/* =========================================================
   DEFAULTS
========================================================= */

const DEFAULT_CURRENCY = "INR";

const ALLOWED_CURRENCIES = Object.freeze(["INR"]);

const DEFAULT_SHIPPING_METHOD = "STANDARD";

const DEFAULTS = Object.freeze({
    unit: "PCS",
    minimumOrderQty: 1,
    lowStockAlert: 5,
    currency: DEFAULT_CURRENCY,

    /* ✅ Shipping defaults — mirror the model */
    freeShipping: false,
    shippingAvailable: true,
    autoIncreaseShipDate: false,
    codAvailable: true,
    shippingMethod: DEFAULT_SHIPPING_METHOD,
    shippingCharge: 0,
});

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

const VEG_TYPES = Object.freeze([
    "VEG",
    "NON_VEG",
    "EGG",
    "NOT_APPLICABLE",
]);

const VEG_TYPE_SET = new Set(VEG_TYPES);

const OFFER_TYPES = Object.freeze(["FLAT", "PERCENTAGE"]);
const OFFER_TYPE_SET = new Set(OFFER_TYPES);

const COUPON_DISCOUNT_TYPES = Object.freeze(["FLAT", "PERCENTAGE"]);
const COUPON_DISCOUNT_TYPE_SET = new Set(COUPON_DISCOUNT_TYPES);

const MEDIA_TYPES = Object.freeze([
    "MAIN_IMAGE",
    "GALLERY_IMAGE",
    "VIDEO",
    "VIDEO_THUMBNAIL",
]);

const MEDIA_TYPE_SET = new Set(MEDIA_TYPES);

const VARIANT_STATUSES = Object.freeze(["ACTIVE", "INACTIVE"]);
const VARIANT_STATUS_SET = new Set(VARIANT_STATUSES);

/* ✅ nutrition is FOOD_DAIRY-only */
const NUTRITION_ALLOWED_PRODUCT_TYPES = Object.freeze(["FOOD_DAIRY"]);
const NUTRITION_ALLOWED_TYPE_SET = new Set(NUTRITION_ALLOWED_PRODUCT_TYPES);

/* =========================================================
   LIMITS
========================================================= */

const LIMITS = Object.freeze({
    /* PRODUCT */
    name: { min: 2, max: 180 },
    productType: { min: 2, max: 40 },
    sku: { min: 2, max: 100 },
    brand: { min: 2, max: 120 },
    manufacturer: { min: 2, max: 180 },
    countryOfOrigin: { min: 2, max: 100 },
    badge: { min: 2, max: 60 },
    shortDescription: { min: 5, max: 500 },
    description: { min: 20, max: 10000 },
    batchNumber: { min: 1, max: 100 },
    fssaiLicenseNumber: { min: 5, max: 100 },

    price: { min: 0.01, max: 9999999999.99, decimals: 2 },
    oldPrice: { min: 0.01, max: 9999999999.99, decimals: 2 },
    discountPercent: { min: 0, max: 100, decimals: 2 },
    taxPercent: { min: 0, max: 100, decimals: 2 },

    /* CURRENCY — INDIA ONLY */
    currency: { min: 3, max: 10 },

    stockQuantity: { min: 0, max: 1000000000 },
    lowStockAlert: { min: 0, max: 1000000000 },
    minimumOrderQty: { min: 1, max: 10 },
    unit: { min: 1, max: 40 },

    tags: {
        maxItems: 20,
        minItemLength: 1,
        maxItemLength: 40,
    },

    /* MEDIA */
    media: {
        maxItems: 20,
        urlMax: 1000,
        titleMin: 2,
        titleMax: 180,
        sortOrderMin: 0,
        sortOrderMax: 1000,
        MAIN_IMAGE: 1,
        GALLERY_IMAGE: 5,
        VIDEO: 5,
        VIDEO_THUMBNAIL: 5,
    },

    /* VARIANTS */
    variants: {
        maxItems: 100,
        nameMin: 2,
        nameMax: 180,
        skuMin: 2,
        skuMax: 100,
        priceMin: 0.01,
        priceMax: 9999999999.99,
        stockMin: 0,
        stockMax: 1000000000,
        oldPriceMin: 0.01,
        oldPriceMax: 9999999999.99,
        unitMin: 1,
        unitMax: 40,
        imageMax: 1000,
        colorMin: 2,
        colorMax: 100,
        sizeMin: 1,
        sizeMax: 100,
        materialMin: 2,
        materialMax: 180,

        /* WEIGHT — accepts grams (0 .. 1,000,000 g = 1000 kg) */
        weightMin: 0,
        weightMax: 1000000,

        attributesMaxFields: 50,
        attributeKeyMin: 1,
        attributeKeyMax: 100,
        attributeStringMax: 500,
    },

    /* SPECIFICATIONS */
    specifications: {
        maxItems: 100,
        groupMin: 2,
        groupMax: 100,
        keyMin: 2,
        keyMax: 120,
        valueMin: 1,
        valueMax: 5000,
        sortOrderMin: 0,
        sortOrderMax: 1000,
    },

    /* DETAILS */
    details: {
        ingredientsMin: 2,
        ingredientsMax: 10000,
        benefitsMin: 2,
        benefitsMax: 10000,
        usageMin: 2,
        usageMax: 10000,
        careInstructionsMin: 2,
        careInstructionsMax: 10000,
        safetyWarningMin: 2,
        safetyWarningMax: 10000,
        whatsInTheBoxMin: 2,
        whatsInTheBoxMax: 10000,
        materialsMin: 2,
        materialsMax: 2000,
        importantInformationMin: 2,
        importantInformationMax: 10000,
        highlightsMaxCount: 20,
        highlightMin: 2,
        highlightMax: 200,
        featuresMaxCount: 30,
        featureMin: 2,
        featureMax: 200,
    },

    /* USAGE STEPS */
    usageSteps: {
        maxItems: 100,
        stepNumberMin: 1,
        stepNumberMax: 100,
        titleMin: 2,
        titleMax: 150,
        descriptionMin: 5,
        descriptionMax: 5000,
    },

    /* SHIPPING */
    shipping: {
        deliveryInformationMin: 2,
        deliveryInformationMax: 5000,
        shippingMethodMin: 2,
        shippingMethodMax: 100,
        shippingChargeMin: 0,
        shippingChargeMax: 9999999999.99,
        shippingFromMin: 2,
        shippingFromMax: 180,
        weightMin: 0.001,
        weightMax: 100000,
        lengthMin: 0.1,
        lengthMax: 100000,
        widthMin: 0.1,
        widthMax: 100000,
        heightMin: 0.1,
        heightMax: 100000,
        packageTypeMin: 2,
        packageTypeMax: 60,
        shippingRegionsMax: 100,
        shippingRegionMin: 2,
        shippingRegionMax: 100,
        shippingRestrictionsMin: 2,
        shippingRestrictionsMax: 5000,
        dateMax: 10,
    },

    /* OFFER */
    offer: {
        titleMin: 2,
        titleMax: 180,
        valueMin: 0.01,
        valueMax: 9999999999.99,
        percentageMin: 0.01,
        percentageMax: 100,
        minimumQuantityMin: 1,
        minimumQuantityMax: 1000000,
        maximumDiscountMin: 0.01,
        maximumDiscountMax: 9999999999.99,
        usageLimitMin: 1,
        usageLimitMax: 1000000000,
        dateMax: 10,
    },

    /* COUPON */
    coupon: {
        codeMin: 3,
        codeMax: 80,
        minimumOrderValueMin: 0,
        minimumOrderValueMax: 9999999999.99,
        discountMin: 0.01,
        discountMax: 9999999999.99,
        maximumDiscountMin: 0.01,
        maximumDiscountMax: 9999999999.99,
        usageLimitMin: 1,
        usageLimitMax: 1000000000,
        perUserLimitMin: 1,
        perUserLimitMax: 1000,
        applicableProductsMax: 500,
        applicableCategoriesMax: 200,
        dateMax: 10,
    },

    /* REWARD */
    reward: {
        coinsMin: 0,
        coinsMax: 1000000000,
        eligibilityRulesMin: 2,
        eligibilityRulesMax: 5000,
    },

    /* RETURN POLICY */
    returnPolicy: {
        cancellationPolicyMin: 2,
        cancellationPolicyMax: 5000,
        returnPolicyMin: 2,
        returnPolicyMax: 5000,
        returnConditionsMin: 2,
        returnConditionsMax: 5000,
        refundMethodMin: 2,
        refundMethodMax: 100,
        returnWindowMin: 1,
        returnWindowMax: 365,
        nonReturnableConditionsMin: 2,
        nonReturnableConditionsMax: 5000,
        refundProcessingTimeMin: 2,
        refundProcessingTimeMax: 100,
        dateMax: 10,
    },

    /* WARRANTY */
    warranty: {
        durationMin: 2,
        durationMax: 80,
        typeMin: 2,
        typeMax: 80,
        providerMin: 2,
        providerMax: 180,
        descriptionMin: 5,
        descriptionMax: 5000,
        conditionsMin: 2,
        conditionsMax: 5000,
        exclusionsMin: 2,
        exclusionsMax: 5000,
        serviceCenterMin: 2,
        serviceCenterMax: 500,
    },

    /* COMPLIANCE */
    compliance: {
        maxCertifications: 20,
        certificationNameMin: 2,
        certificationNameMax: 120,
        certificationNumberMin: 2,
        certificationNumberMax: 120,
        bisMin: 2,
        bisMax: 120,
        isiMin: 2,
        isiMax: 120,
        ceMin: 2,
        ceMax: 120,
        rohsMin: 2,
        rohsMax: 120,
        fssaiMin: 2,
        fssaiMax: 120,
        manufacturerMin: 2,
        manufacturerMax: 180,
        importerMin: 2,
        importerMax: 180,
        licenseMin: 2,
        licenseMax: 120,
        regulatoryInformationMin: 2,
        regulatoryInformationMax: 5000,
        safetyInformationMin: 2,
        safetyInformationMax: 5000,
        countryMin: 2,
        countryMax: 100,
    },

    /* NUTRITION */
    nutrition: {
        ingredientsMin: 2,
        ingredientsMax: 10000,
        allergensMin: 2,
        allergensMax: 5000,
        servingSizeMin: 1,
        servingSizeMax: 100,
        netQuantityMin: 1,
        netQuantityMax: 100,
        batchMin: 2,
        batchMax: 100,
        fssaiMin: 2,
        fssaiMax: 100,
        storageMin: 2,
        storageMax: 5000,
        nutritionMaxFields: 50,
        nutritionKeyMin: 1,
        nutritionKeyMax: 100,
        nutritionStringMin: 1,
        nutritionStringMax: 200,
        nutritionNumberMin: 0,
        nutritionNumberMax: 999999999999,
    },
});

/* =========================================================
   TOP-LEVEL FIELDS
========================================================= */

const PRODUCT_FIELDS = Object.freeze([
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

/* =========================================================
   ✅ NESTED SECTION KEYS
   ---------------------------------------------------------
   These are the top-level keys that contain child objects /
   arrays. They must be listed here so that:
     • normalizeProductPayload() passes them through
     • validateChildSections() sees them
     • validateCreateProductPayload() (central service) does
       not flag them as "Unsupported product field"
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
   DANGEROUS OBJECT KEYS
========================================================= */

const DANGEROUS_KEYS = new Set([
    "__proto__",
    "prototype",
    "constructor",
]);

/* =========================================================
   BASIC HELPERS
========================================================= */

function isPlainObject(value) {
    if (value === null || typeof value !== "object") return false;
    if (Array.isArray(value)) return false;
    const proto = Object.getPrototypeOf(value);
    return proto === Object.prototype || proto === null;
}

function isProvided(value) {
    return !(
        value === undefined ||
        value === null ||
        (typeof value === "string" && value.trim() === "")
    );
}

function normalizeString(value) {
    if (value === undefined || value === null) return "";
    return typeof value === "string" ? value.trim() : String(value).trim();
}

function hasArrayItems(value) {
    return Array.isArray(value) && value.length > 0;
}

function cleanObject(object = {}) {
    const result = {};
    for (const [key, value] of Object.entries(object)) {
        if (value !== undefined) {
            result[key] = value;
        }
    }
    return result;
}

function pickFields(source = {}, allowedFields = []) {
    const result = {};
    if (!isPlainObject(source)) return result;
    for (const field of allowedFields) {
        if (source[field] !== undefined) {
            result[field] = source[field];
        }
    }
    return result;
}

function rejectDangerousKeys(value, path = "", errors = []) {
    if (Array.isArray(value)) {
        value.forEach((item, index) => {
            rejectDangerousKeys(item, `${path}[${index}]`, errors);
        });
        return errors;
    }

    if (!isPlainObject(value)) {
        return errors;
    }

    for (const [key, child] of Object.entries(value)) {
        if (DANGEROUS_KEYS.has(key)) {
            pushError(
                errors,
                path ? `${path}.${key}` : key,
                `Unsafe property "${key}" is not allowed.`,
                "UNSAFE_PROPERTY"
            );
            continue;
        }

        rejectDangerousKeys(child, path ? `${path}.${key}` : key, errors);
    }

    return errors;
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
   ERROR HELPERS
========================================================= */

function pushError(errors, field, message, code, extra = {}) {
    errors.push({ field, message, code, ...extra });
}

function pushRequiredError(errors, field, message = `${field} is required.`) {
    pushError(errors, field, message, "REQUIRED_FIELD");
}

/* =========================================================
   STRING VALIDATION
========================================================= */

function validateRequiredString(value, field, limits = {}, errors) {
    if (value === undefined || value === null || value === "") {
        pushRequiredError(errors, field);
        return null;
    }

    if (typeof value !== "string") {
        pushError(errors, field, `${field} must be a string.`, "INVALID_STRING");
        return null;
    }

    const clean = value.trim();

    if (!clean) {
        pushRequiredError(errors, field);
        return null;
    }

    if (limits.min !== undefined && clean.length < limits.min) {
        pushError(
            errors,
            field,
            `${field} must be at least ${limits.min} characters.`,
            "MIN_LENGTH",
            { min: limits.min }
        );
    }

    if (limits.max !== undefined && clean.length > limits.max) {
        pushError(
            errors,
            field,
            `${field} cannot exceed ${limits.max} characters.`,
            "MAX_LENGTH",
            { max: limits.max }
        );
    }

    return clean;
}

function validateOptionalString(value, field, limits = {}, errors) {
    if (value === undefined || value === null || value === "") return null;

    if (typeof value !== "string") {
        pushError(errors, field, `${field} must be a string.`, "INVALID_STRING");
        return null;
    }

    const clean = value.trim();
    if (!clean) return null;

    if (limits.min !== undefined && clean.length < limits.min) {
        pushError(
            errors,
            field,
            `${field} must be at least ${limits.min} characters.`,
            "MIN_LENGTH",
            { min: limits.min }
        );
    }

    if (limits.max !== undefined && clean.length > limits.max) {
        pushError(
            errors,
            field,
            `${field} cannot exceed ${limits.max} characters.`,
            "MAX_LENGTH",
            { max: limits.max }
        );
    }

    return clean;
}

/* =========================================================
   ENUM VALIDATION
========================================================= */

function validateRequiredEnum(value, field, allowedSet, errors) {
    if (value === undefined || value === null || value === "") {
        pushRequiredError(errors, field);
        return null;
    }

    if (typeof value !== "string") {
        pushError(errors, field, `${field} must be a string.`, "INVALID_ENUM_TYPE");
        return null;
    }

    const normalized = value.trim().toUpperCase();

    if (!allowedSet.has(normalized)) {
        pushError(errors, field, `Invalid ${field}.`, "INVALID_ENUM_VALUE", {
            allowed: [...allowedSet],
        });
        return null;
    }

    return normalized;
}

/* =========================================================
   CURRENCY VALIDATION — INDIA ONLY
========================================================= */

function validateCurrencyValue(value, field, errors, { required = false } = {}) {
    if (value === undefined || value === null || value === "") {
        if (required) {
            pushRequiredError(errors, field);
        }
        return null;
    }

    if (typeof value !== "string") {
        pushError(errors, field, `${field} must be a string.`, "INVALID_STRING");
        return null;
    }

    const normalized = value.trim().toUpperCase();

    if (
        normalized.length < LIMITS.currency.min ||
        normalized.length > LIMITS.currency.max
    ) {
        pushError(
            errors,
            field,
            `${field} must be between ${LIMITS.currency.min} and ${LIMITS.currency.max} characters.`,
            "CURRENCY_LENGTH"
        );
        return null;
    }

    if (!/^[A-Z0-9]+$/.test(normalized)) {
        pushError(
            errors,
            field,
            `${field} may contain only letters and numbers.`,
            "INVALID_CURRENCY_FORMAT"
        );
        return null;
    }

    if (!ALLOWED_CURRENCIES.includes(normalized)) {
        pushError(
            errors,
            field,
            `Only Indian Rupee (INR) is allowed. Received '${normalized}'.`,
            "INVALID_CURRENCY"
        );
        return null;
    }

    return normalized;
}

/* =========================================================
   NUMBER VALIDATION
========================================================= */

function validateRequiredNumber(value, field, limits = {}, errors, integer = false) {
    if (value === undefined || value === null || value === "") {
        pushRequiredError(errors, field);
        return null;
    }

    if (typeof value !== "number" || !Number.isFinite(value)) {
        pushError(errors, field, `${field} must be a valid number.`, "INVALID_NUMBER");
        return null;
    }

    if (integer && !Number.isInteger(value)) {
        pushError(errors, field, `${field} must be a whole number.`, "INVALID_INTEGER");
        return value;
    }

    validateNumberRange(value, field, limits, errors);
    validateDecimalPlaces(value, field, limits.decimals, errors);
    return value;
}

function validateOptionalNumber(value, field, limits = {}, errors, integer = false) {
    if (value === undefined || value === null || value === "") return null;

    if (typeof value !== "number" || !Number.isFinite(value)) {
        pushError(errors, field, `${field} must be a valid number.`, "INVALID_NUMBER");
        return value;
    }

    if (integer && !Number.isInteger(value)) {
        pushError(errors, field, `${field} must be a whole number.`, "INVALID_INTEGER");
    }

    validateNumberRange(value, field, limits, errors);
    validateDecimalPlaces(value, field, limits.decimals, errors);
    return value;
}

function validateNumberRange(value, field, limits, errors) {
    if (limits.min !== undefined && value < limits.min) {
        pushError(
            errors,
            field,
            `${field} must be at least ${limits.min}.`,
            "MIN_VALUE",
            { min: limits.min }
        );
    }
    if (limits.max !== undefined && value > limits.max) {
        pushError(
            errors,
            field,
            `${field} cannot exceed ${limits.max}.`,
            "MAX_VALUE",
            { max: limits.max }
        );
    }
}

function validateDecimalPlaces(value, field, decimals, errors) {
    if (decimals === undefined || !Number.isFinite(value)) return;

    const text = String(value);

    if (text.includes("e") || text.includes("E")) {
        const fixed = Number(value).toFixed(decimals);
        if (Number(fixed) !== value) {
            pushError(
                errors,
                field,
                `${field} cannot have more than ${decimals} decimal places.`,
                "DECIMAL_PRECISION"
            );
        }
        return;
    }

    const decimalPart = text.split(".")[1];

    if (decimalPart && decimalPart.length > decimals) {
        pushError(
            errors,
            field,
            `${field} cannot have more than ${decimals} decimal places.`,
            "DECIMAL_PRECISION",
            { decimals }
        );
    }
}

/* =========================================================
   BOOLEAN VALIDATION
========================================================= */

function validateOptionalBoolean(value, field, errors) {
    if (value === undefined || value === null || value === "") return;

    if (typeof value !== "boolean") {
        pushError(errors, field, `${field} must be true or false.`, "INVALID_BOOLEAN");
    }
}

/* =========================================================
   DATEONLY VALIDATION
========================================================= */

function validateOptionalDateOnly(value, field, errors) {
    if (value === undefined || value === null || value === "") return null;

    if (typeof value !== "string") {
        pushError(
            errors,
            field,
            `${field} must use YYYY-MM-DD format.`,
            "INVALID_DATE_TYPE"
        );
        return null;
    }

    const clean = value.trim();

    if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
        pushError(
            errors,
            field,
            `${field} must use YYYY-MM-DD format.`,
            "INVALID_DATE_FORMAT"
        );
        return null;
    }

    const [year, month, day] = clean.split("-").map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));

    if (
        date.getUTCFullYear() !== year ||
        date.getUTCMonth() !== month - 1 ||
        date.getUTCDate() !== day
    ) {
        pushError(
            errors,
            field,
            `${field} is not a valid calendar date.`,
            "INVALID_DATE"
        );
        return null;
    }

    return clean;
}

/* =========================================================
   UUID
========================================================= */

function validateOptionalUUID(value, field, errors) {
    if (value === undefined || value === null || value === "") return null;

    if (typeof value !== "string" || !isUUID(value.trim(), 4)) {
        pushError(errors, field, `${field} must be a valid UUID v4.`, "INVALID_UUID");
        return null;
    }

    return value.trim().toLowerCase();
}

/* =========================================================
   ARRAY
========================================================= */

function validateArray(value, field, errors, max) {
    if (value === undefined || value === null) return false;

    if (!Array.isArray(value)) {
        pushError(errors, field, `${field} must be an array.`, "INVALID_ARRAY");
        return false;
    }

    if (max !== undefined && value.length > max) {
        pushError(
            errors,
            field,
            `Maximum ${max} items are allowed in ${field}.`,
            "MAX_ITEMS",
            { max }
        );
    }

    return true;
}

/* =========================================================
   STRING ARRAY
========================================================= */

function validateStringArrayField(
    value,
    field,
    errors,
    { maxItems, minItemLength, maxItemLength, rejectDuplicates = false }
) {
    if (value === undefined || value === null) return [];

    if (!Array.isArray(value)) {
        pushError(errors, field, `${field} must be an array.`, "INVALID_ARRAY");
        return [];
    }

    if (maxItems !== undefined && value.length > maxItems) {
        pushError(
            errors,
            field,
            `Maximum ${maxItems} items are allowed.`,
            "MAX_ITEMS"
        );
    }

    const seen = new Set();
    const normalized = [];

    value.forEach((item, index) => {
        const itemField = `${field}[${index}]`;

        if (typeof item !== "string") {
            pushError(
                errors,
                itemField,
                `${itemField} must be a string.`,
                "INVALID_STRING"
            );
            return;
        }

        const clean = item.trim();

        if (!clean) {
            pushError(
                errors,
                itemField,
                `${itemField} cannot be empty.`,
                "EMPTY_STRING"
            );
            return;
        }

        if (minItemLength !== undefined && clean.length < minItemLength) {
            pushError(
                errors,
                itemField,
                `${itemField} must be at least ${minItemLength} characters.`,
                "MIN_LENGTH"
            );
        }

        if (maxItemLength !== undefined && clean.length > maxItemLength) {
            pushError(
                errors,
                itemField,
                `${itemField} cannot exceed ${maxItemLength} characters.`,
                "MAX_LENGTH"
            );
        }

        const duplicateKey = clean.toLowerCase();

        if (rejectDuplicates && seen.has(duplicateKey)) {
            pushError(
                errors,
                itemField,
                "Duplicate values are not allowed.",
                "DUPLICATE_VALUE"
            );
        }

        seen.add(duplicateKey);
        normalized.push(clean);
    });

    return normalized;
}

/* =========================================================
   NORMALIZE FRONTEND PAYLOAD
========================================================= */

function normalizeProductPayload(body = {}) {
    const normalized = { ...body };

    const pricing = isPlainObject(body.pricing) ? body.pricing : {};
    const inventory = isPlainObject(body.inventory) ? body.inventory : {};
    const dates = isPlainObject(body.dates) ? body.dates : {};

    /* CATEGORY ALIASES */
    if (!isProvided(normalized.categoryId) && isProvided(body.category)) {
        normalized.categoryId = body.category;
    }
    if (!isProvided(normalized.subcategoryId) && isProvided(body.subcategory)) {
        normalized.subcategoryId = body.subcategory;
    }
    if (
        !isProvided(normalized.subSubcategoryId) &&
        isProvided(body.subSubcategory)
    ) {
        normalized.subSubcategoryId = body.subSubcategory;
    }

    /* PRICING */
    if (normalized.price === undefined && pricing.price !== undefined) {
        normalized.price = pricing.price;
    }
    if (normalized.oldPrice === undefined && pricing.oldPrice !== undefined) {
        normalized.oldPrice = pricing.oldPrice;
    }
    if (
        normalized.discountPercent === undefined &&
        pricing.discountPercent !== undefined
    ) {
        normalized.discountPercent = pricing.discountPercent;
    }
    if (normalized.taxPercent === undefined) {
        if (pricing.taxPercent !== undefined) {
            normalized.taxPercent = pricing.taxPercent;
        } else if (pricing.gstPercent !== undefined) {
            normalized.taxPercent = pricing.gstPercent;
        }
    }

    /* CURRENCY — flat + nested */
    if (normalized.currency === undefined && pricing.currency !== undefined) {
        normalized.currency = pricing.currency;
    }

    /* INVENTORY */
    if (
        normalized.stockQuantity === undefined &&
        inventory.stock !== undefined
    ) {
        normalized.stockQuantity = inventory.stock;
    }
    if (
        normalized.lowStockAlert === undefined &&
        inventory.lowStockAlert !== undefined
    ) {
        normalized.lowStockAlert = inventory.lowStockAlert;
    }
    if (normalized.unit === undefined && inventory.unit !== undefined) {
        normalized.unit = inventory.unit;
    }
    if (normalized.minimumOrderQty === undefined) {
        if (inventory.minimumOrderQty !== undefined) {
            normalized.minimumOrderQty = inventory.minimumOrderQty;
        } else if (inventory.minOrderQty !== undefined) {
            normalized.minimumOrderQty = inventory.minOrderQty;
        }
    }

    /* DATES */
    if (
        normalized.manufacturingDate === undefined &&
        dates.manufacturingDate !== undefined
    ) {
        normalized.manufacturingDate = dates.manufacturingDate;
    }
    if (normalized.expiryDate === undefined && dates.expiryDate !== undefined) {
        normalized.expiryDate = dates.expiryDate;
    }
    if (normalized.returnUntil === undefined && dates.returnUntil !== undefined) {
        normalized.returnUntil = dates.returnUntil;
    }

    /* DESCRIPTION ALIAS */
    if (
        !isProvided(normalized.shortDescription) &&
        body.subDescription !== undefined
    ) {
        normalized.shortDescription = body.subDescription;
    }

    /* NORMALIZATION */
    if (isProvided(normalized.productType)) {
        normalized.productType = normalizeString(
            normalized.productType
        ).toUpperCase();
    }

    if (!isProvided(normalized.unit)) {
        normalized.unit = DEFAULTS.unit;
    }

    if (normalized.subcategoryId === "") normalized.subcategoryId = null;
    if (normalized.subSubcategoryId === "") normalized.subSubcategoryId = null;

    /* Remove alias keys so they don't leak downstream */
    delete normalized.category;
    delete normalized.subcategory;
    delete normalized.subSubcategory;
    delete normalized.subDescription;
    delete normalized.gstPercent;
    delete normalized.gst;
    delete normalized.minOrderQty;

    return normalized;
}

/* =========================================================
   PRODUCT BASIC VALIDATION
========================================================= */

function validateProductData(body, draft = false) {
    const errors = [];

    if (!isPlainObject(body)) {
        return {
            valid: false,
            errors: [
                {
                    field: "body",
                    message: "Product payload must be an object.",
                    code: "INVALID_OBJECT",
                },
            ],
            data: {},
        };
    }

    rejectDangerousKeys(body, "", errors);

    const normalized = normalizeProductPayload(body);

    /* NAME * */
    normalized.name = validateRequiredString(
        normalized.name,
        "name",
        LIMITS.name,
        errors
    );

    /* PRODUCT TYPE * */
    normalized.productType = validateRequiredEnum(
        normalized.productType,
        "productType",
        PRODUCT_TYPE_SET,
        errors
    );

    /* CATEGORY * */
    normalized.categoryId = validateOptionalUUID(
        normalized.categoryId,
        "categoryId",
        errors
    );

    if (!normalized.categoryId) {
        pushRequiredError(errors, "categoryId", "Category is required.");
    }

    /* SUBCATEGORY */
    normalized.subcategoryId = validateOptionalUUID(
        normalized.subcategoryId,
        "subcategoryId",
        errors
    );

    /* SUB-SUBCATEGORY */
    normalized.subSubcategoryId = validateOptionalUUID(
        normalized.subSubcategoryId,
        "subSubcategoryId",
        errors
    );

    if (normalized.subSubcategoryId && !normalized.subcategoryId) {
        pushError(
            errors,
            "subcategoryId",
            "Subcategory is required when sub-subcategory is selected.",
            "SUBCATEGORY_REQUIRED_FOR_SUB_SUBCATEGORY"
        );
    }

    /* PRICE * */
    normalized.price = validateRequiredNumber(
        normalized.price,
        "price",
        LIMITS.price,
        errors
    );

    /* OLD PRICE */
    normalized.oldPrice = validateOptionalNumber(
        normalized.oldPrice,
        "oldPrice",
        LIMITS.oldPrice,
        errors
    );

    /* DISCOUNT */
    normalized.discountPercent = validateOptionalNumber(
        normalized.discountPercent,
        "discountPercent",
        LIMITS.discountPercent,
        errors
    );

    /* TAX */
    normalized.taxPercent = validateOptionalNumber(
        normalized.taxPercent,
        "taxPercent",
        LIMITS.taxPercent,
        errors
    );

    /* CURRENCY — INDIA ONLY */
    normalized.currency = validateCurrencyValue(
        normalized.currency,
        "currency",
        errors,
        { required: false }
    );

    if (!normalized.currency) {
        normalized.currency = DEFAULT_CURRENCY;
    }

    /* STOCK * */
    normalized.stockQuantity = validateRequiredNumber(
        normalized.stockQuantity,
        "stockQuantity",
        LIMITS.stockQuantity,
        errors,
        true
    );

    /* LOW STOCK ALERT */
    normalized.lowStockAlert = validateOptionalNumber(
        normalized.lowStockAlert,
        "lowStockAlert",
        LIMITS.lowStockAlert,
        errors,
        true
    );

    if (normalized.lowStockAlert === null) {
        normalized.lowStockAlert = DEFAULTS.lowStockAlert;
    }

    /* MINIMUM ORDER QTY */
    normalized.minimumOrderQty = validateOptionalNumber(
        normalized.minimumOrderQty,
        "minimumOrderQty",
        LIMITS.minimumOrderQty,
        errors,
        true
    );

    if (normalized.minimumOrderQty === null) {
        normalized.minimumOrderQty = DEFAULTS.minimumOrderQty;
    }

    /* INVENTORY CROSS-FIELD */
    if (
        Number.isInteger(normalized.lowStockAlert) &&
        Number.isInteger(normalized.stockQuantity) &&
        normalized.lowStockAlert > normalized.stockQuantity
    ) {
        pushError(
            errors,
            "lowStockAlert",
            "Low stock alert cannot exceed stock quantity.",
            "INVALID_LOW_STOCK_ALERT_RANGE"
        );
    }

    if (
        Number.isInteger(normalized.minimumOrderQty) &&
        Number.isInteger(normalized.stockQuantity) &&
        normalized.minimumOrderQty > normalized.stockQuantity
    ) {
        pushError(
            errors,
            "minimumOrderQty",
            "Minimum order quantity cannot exceed stock quantity.",
            "INVALID_MINIMUM_ORDER_QTY"
        );
    }

    /* UNIT */
    const unit = normalizeString(normalized.unit);

    if (!unit) {
        normalized.unit = DEFAULTS.unit;
    } else {
        if (unit.length < LIMITS.unit.min) {
            pushError(
                errors,
                "unit",
                `Unit must be at least ${LIMITS.unit.min} character.`,
                "UNIT_MIN_LENGTH"
            );
        }
        if (unit.length > LIMITS.unit.max) {
            pushError(
                errors,
                "unit",
                `Unit cannot exceed ${LIMITS.unit.max} characters.`,
                "UNIT_MAX_LENGTH"
            );
        }
        if (!/^[A-Z0-9][A-Z0-9 ._\/-]*$/i.test(unit)) {
            pushError(
                errors,
                "unit",
                "Unit contains invalid characters.",
                "INVALID_UNIT"
            );
        }
        normalized.unit = unit.toUpperCase();
    }

    /* SKU */
    normalized.sku = validateOptionalString(
        normalized.sku,
        "sku",
        LIMITS.sku,
        errors
    );

    if (normalized.sku) {
        normalized.sku = normalized.sku.toUpperCase();
        if (!/^[A-Z0-9_-]+$/.test(normalized.sku)) {
            pushError(
                errors,
                "sku",
                "SKU can contain only letters, numbers, hyphens and underscores.",
                "INVALID_SKU"
            );
        }
    }

    /* OPTIONAL PRODUCT STRINGS */
    normalized.brand = validateOptionalString(
        normalized.brand,
        "brand",
        LIMITS.brand,
        errors
    );

    normalized.manufacturer = validateOptionalString(
        normalized.manufacturer,
        "manufacturer",
        LIMITS.manufacturer,
        errors
    );

    normalized.countryOfOrigin = validateOptionalString(
        normalized.countryOfOrigin,
        "countryOfOrigin",
        LIMITS.countryOfOrigin,
        errors
    );

    normalized.badge = validateOptionalString(
        normalized.badge,
        "badge",
        LIMITS.badge,
        errors
    );

    normalized.batchNumber = validateOptionalString(
        normalized.batchNumber,
        "batchNumber",
        LIMITS.batchNumber,
        errors
    );

    normalized.fssaiLicenseNumber = validateOptionalString(
        normalized.fssaiLicenseNumber,
        "fssaiLicenseNumber",
        LIMITS.fssaiLicenseNumber,
        errors
    );

    if (normalized.fssaiLicenseNumber) {
        normalized.fssaiLicenseNumber = normalized.fssaiLicenseNumber.toUpperCase();
        if (!/^[A-Z0-9./_-]+$/.test(normalized.fssaiLicenseNumber)) {
            pushError(
                errors,
                "fssaiLicenseNumber",
                "Invalid FSSAI license number format.",
                "INVALID_FSSAI_FORMAT"
            );
        }
    }

    /* SHORT DESCRIPTION */
    normalized.shortDescription = validateOptionalString(
        normalized.shortDescription,
        "shortDescription",
        LIMITS.shortDescription,
        errors
    );

    /* DESCRIPTION * */
    if (draft) {
        normalized.description = validateOptionalString(
            normalized.description,
            "description",
            LIMITS.description,
            errors
        );
    } else {
        normalized.description = validateRequiredString(
            normalized.description,
            "description",
            LIMITS.description,
            errors
        );
    }

    /* TAGS */
    normalized.tags = validateStringArrayField(normalized.tags, "tags", errors, {
        maxItems: LIMITS.tags.maxItems,
        minItemLength: LIMITS.tags.minItemLength,
        maxItemLength: LIMITS.tags.maxItemLength,
        rejectDuplicates: true,
    });

    /* DATEONLY */
    normalized.manufacturingDate = validateOptionalDateOnly(
        normalized.manufacturingDate,
        "manufacturingDate",
        errors
    );

    normalized.expiryDate = validateOptionalDateOnly(
        normalized.expiryDate,
        "expiryDate",
        errors
    );

    normalized.returnUntil = validateOptionalDateOnly(
        normalized.returnUntil,
        "returnUntil",
        errors
    );

    /* DATE RELATIONSHIPS */
    if (
        normalized.manufacturingDate &&
        normalized.expiryDate &&
        normalized.expiryDate < normalized.manufacturingDate
    ) {
        pushError(
            errors,
            "expiryDate",
            "Expiry date cannot be before manufacturing date.",
            "INVALID_DATE_RANGE"
        );
    }

    if (
        normalized.manufacturingDate &&
        normalized.returnUntil &&
        normalized.returnUntil < normalized.manufacturingDate
    ) {
        pushError(
            errors,
            "returnUntil",
            "Return date cannot be before manufacturing date.",
            "INVALID_RETURN_DATE"
        );
    }

    if (
        normalized.expiryDate &&
        normalized.returnUntil &&
        normalized.returnUntil > normalized.expiryDate
    ) {
        pushError(
            errors,
            "returnUntil",
            "Return date cannot be after expiry date.",
            "INVALID_RETURN_DATE"
        );
    }

    /* PRICE RELATION */
    if (
        Number.isFinite(normalized.price) &&
        Number.isFinite(normalized.oldPrice) &&
        normalized.oldPrice < normalized.price
    ) {
        pushError(
            errors,
            "oldPrice",
            "Old price must be greater than or equal to current price.",
            "INVALID_PRICE_RELATION"
        );
    }

    /* DISCOUNT CONSISTENCY */
    if (
        Number.isFinite(normalized.discountPercent) &&
        Number.isFinite(normalized.oldPrice) &&
        Number.isFinite(normalized.price) &&
        normalized.oldPrice > 0
    ) {
        const calculatedDiscount =
            ((normalized.oldPrice - normalized.price) /
                normalized.oldPrice) *
            100;

        if (Math.abs(calculatedDiscount - normalized.discountPercent) > 0.5) {
            pushError(
                errors,
                "discountPercent",
                "Discount percentage does not match old price and current price.",
                "INVALID_DISCOUNT_RELATION"
            );
        }
    }

    /* MEDIA MAIN IMAGE */
    if (Array.isArray(normalized.media)) {
        const mainImages = normalized.media.filter(
            (item) =>
                isPlainObject(item) &&
                String(item.type || "").trim().toUpperCase() === "MAIN_IMAGE"
        );

        if (!draft && mainImages.length === 0) {
            pushError(
                errors,
                "media",
                "Exactly one MAIN_IMAGE is required for a non-draft product.",
                "MAIN_IMAGE_REQUIRED"
            );
        }

        if (mainImages.length > 1) {
            pushError(
                errors,
                "media",
                "Only one MAIN_IMAGE is allowed.",
                "MULTIPLE_MAIN_IMAGES"
            );
        }
    } else if (!draft) {
        pushError(
            errors,
            "media",
            "MAIN_IMAGE is required for a non-draft product.",
            "MAIN_IMAGE_REQUIRED"
        );
    }

    return {
        valid: errors.length === 0,
        errors,
        data: normalized,
    };
}

/* =========================================================
   MEDIA VALIDATION
========================================================= */

function isValidMediaUrl(value) {
    if (typeof value !== "string") return false;
    const url = value.trim();
    return /^https?:\/\/\S+$/i.test(url) || /^\/[^/]/.test(url);
}

function validateMedia(media, errors, draft = false) {
    if (media === undefined || media === null) return [];

    if (!Array.isArray(media)) {
        pushError(errors, "media", "Media must be an array.", "INVALID_ARRAY");
        return [];
    }

    if (media.length > LIMITS.media.maxItems) {
        pushError(
            errors,
            "media",
            `Maximum ${LIMITS.media.maxItems} media items are allowed.`,
            "MAX_MEDIA"
        );
    }

    const counts = {
        MAIN_IMAGE: 0,
        GALLERY_IMAGE: 0,
        VIDEO: 0,
        VIDEO_THUMBNAIL: 0,
    };

    const sortOrders = new Set();
    const normalized = [];

    media.forEach((item, index) => {
        const field = `media[${index}]`;

        if (!isPlainObject(item)) {
            pushError(
                errors,
                field,
                `${field} must be an object.`,
                "INVALID_OBJECT"
            );
            return;
        }

        const result = { ...item };

        if (typeof result.type !== "string") {
            pushError(
                errors,
                `${field}.type`,
                "Media type is required.",
                "REQUIRED_FIELD"
            );
        } else {
            result.type = result.type.trim().toUpperCase();

            if (!MEDIA_TYPE_SET.has(result.type)) {
                pushError(
                    errors,
                    `${field}.type`,
                    "Invalid media type.",
                    "INVALID_MEDIA_TYPE"
                );
            } else {
                counts[result.type]++;
            }
        }

        /* URL * */
        if (typeof result.url !== "string" || !result.url.trim()) {
            pushRequiredError(errors, `${field}.url`);
        } else {
            result.url = result.url.trim();

            if (result.url.length > LIMITS.media.urlMax) {
                pushError(
                    errors,
                    `${field}.url`,
                    `Media URL cannot exceed ${LIMITS.media.urlMax} characters.`,
                    "MAX_LENGTH"
                );
            }

            if (!isValidMediaUrl(result.url)) {
                pushError(
                    errors,
                    `${field}.url`,
                    "Media URL must be HTTP/HTTPS or an application-relative path.",
                    "INVALID_MEDIA_URL"
                );
            }
        }

        /* THUMBNAIL URL */
        if (
            result.thumbnailUrl !== undefined &&
            result.thumbnailUrl !== null &&
            result.thumbnailUrl !== ""
        ) {
            if (typeof result.thumbnailUrl !== "string") {
                pushError(
                    errors,
                    `${field}.thumbnailUrl`,
                    "thumbnailUrl must be a string.",
                    "INVALID_STRING"
                );
            } else {
                result.thumbnailUrl = result.thumbnailUrl.trim();

                if (result.thumbnailUrl.length > LIMITS.media.urlMax) {
                    pushError(
                        errors,
                        `${field}.thumbnailUrl`,
                        `thumbnailUrl cannot exceed ${LIMITS.media.urlMax} characters.`,
                        "MAX_LENGTH"
                    );
                }

                if (!isValidMediaUrl(result.thumbnailUrl)) {
                    pushError(
                        errors,
                        `${field}.thumbnailUrl`,
                        "Invalid thumbnail URL.",
                        "INVALID_MEDIA_URL"
                    );
                }
            }
        } else {
            result.thumbnailUrl = null;
        }

        /* TITLE */
        result.title = validateOptionalString(
            result.title,
            `${field}.title`,
            { min: LIMITS.media.titleMin, max: LIMITS.media.titleMax },
            errors
        );

        /* SORT ORDER — index fallback prevents duplicate 0 collisions */
        if (
            result.sortOrder === undefined ||
            result.sortOrder === null ||
            result.sortOrder === ""
        ) {
            result.sortOrder = index;
        }

        result.sortOrder = validateRequiredNumber(
            result.sortOrder,
            `${field}.sortOrder`,
            {
                min: LIMITS.media.sortOrderMin,
                max: LIMITS.media.sortOrderMax,
            },
            errors,
            true
        );

        if (Number.isInteger(result.sortOrder)) {
            if (sortOrders.has(result.sortOrder)) {
                pushError(
                    errors,
                    `${field}.sortOrder`,
                    "Duplicate media sortOrder is not allowed.",
                    "DUPLICATE_SORT_ORDER"
                );
            }
            sortOrders.add(result.sortOrder);
        }

        /* VIDEO THUMBNAIL RULE */
        if (result.type === "VIDEO_THUMBNAIL" && result.thumbnailUrl) {
            pushError(
                errors,
                `${field}.thumbnailUrl`,
                "VIDEO_THUMBNAIL must not contain thumbnailUrl.",
                "INVALID_VIDEO_THUMBNAIL"
            );
        }

        normalized.push(result);
    });

    /* MAX COUNTS */
    for (const type of MEDIA_TYPES) {
        if (counts[type] > LIMITS.media[type]) {
            pushError(
                errors,
                "media",
                `Maximum ${LIMITS.media[type]} ${type} item(s) are allowed.`,
                "MEDIA_TYPE_LIMIT"
            );
        }
    }

    /* VIDEO THUMBNAIL REQUIRES VIDEO */
    if (counts.VIDEO_THUMBNAIL > 0 && counts.VIDEO === 0) {
        pushError(
            errors,
            "media",
            "VIDEO_THUMBNAIL requires at least one VIDEO.",
            "VIDEO_REQUIRED_FOR_THUMBNAIL"
        );
    }

    /* MAIN IMAGE */
    if (!draft && counts.MAIN_IMAGE !== 1) {
        pushError(
            errors,
            "media",
            "Exactly one MAIN_IMAGE is required for a non-draft product.",
            "MAIN_IMAGE_REQUIRED"
        );
    }

    if (draft && counts.MAIN_IMAGE > 1) {
        pushError(
            errors,
            "media",
            "Only one MAIN_IMAGE is allowed.",
            "MULTIPLE_MAIN_IMAGES"
        );
    }

    return normalized;
}

/* =========================================================
   VARIANT VALIDATION
========================================================= */

function validateVariants(variants, errors) {
    if (variants === undefined || variants === null) return [];

    if (!Array.isArray(variants)) {
        pushError(errors, "variants", "Variants must be an array.", "INVALID_ARRAY");
        return [];
    }

    if (variants.length > LIMITS.variants.maxItems) {
        pushError(
            errors,
            "variants",
            `Maximum ${LIMITS.variants.maxItems} variants are allowed.`,
            "MAX_VARIANTS"
        );
    }

    const seenSku = new Set();

    return variants
        .map((variant, index) => {
            const field = `variants[${index}]`;

            if (!isPlainObject(variant)) {
                pushError(
                    errors,
                    field,
                    `${field} must be an object.`,
                    "INVALID_OBJECT"
                );
                return null;
            }

            const result = { ...variant };

            /* NAME * */
            result.name = validateRequiredString(
                result.name,
                `${field}.name`,
                { min: LIMITS.variants.nameMin, max: LIMITS.variants.nameMax },
                errors
            );

            /* SKU */
            result.sku = validateOptionalString(
                result.sku,
                `${field}.sku`,
                { min: LIMITS.variants.skuMin, max: LIMITS.variants.skuMax },
                errors
            );

            if (result.sku) {
                result.sku = result.sku.toUpperCase();

                if (!/^[A-Z0-9_-]+$/.test(result.sku)) {
                    pushError(
                        errors,
                        `${field}.sku`,
                        "Variant SKU contains invalid characters.",
                        "INVALID_SKU"
                    );
                }

                if (seenSku.has(result.sku)) {
                    pushError(
                        errors,
                        `${field}.sku`,
                        "Duplicate variant SKU is not allowed.",
                        "DUPLICATE_VARIANT_SKU"
                    );
                }

                seenSku.add(result.sku);
            }

            /* PRICE * */
            result.price = validateRequiredNumber(
                result.price,
                `${field}.price`,
                {
                    min: LIMITS.variants.priceMin,
                    max: LIMITS.variants.priceMax,
                    decimals: 2,
                },
                errors
            );

            /* STOCK * */
            result.stock = validateRequiredNumber(
                result.stock,
                `${field}.stock`,
                {
                    min: LIMITS.variants.stockMin,
                    max: LIMITS.variants.stockMax,
                },
                errors,
                true
            );

            /* OLD PRICE */
            result.oldPrice = validateOptionalNumber(
                result.oldPrice,
                `${field}.oldPrice`,
                {
                    min: LIMITS.variants.oldPriceMin,
                    max: LIMITS.variants.oldPriceMax,
                    decimals: 2,
                },
                errors
            );

            if (
                Number.isFinite(result.oldPrice) &&
                Number.isFinite(result.price) &&
                result.oldPrice < result.price
            ) {
                pushError(
                    errors,
                    `${field}.oldPrice`,
                    "Variant old price cannot be less than variant price.",
                    "INVALID_PRICE_RELATION"
                );
            }

            /* UNIT */
            const unit = normalizeString(result.unit || DEFAULTS.unit);

            if (unit.length < LIMITS.variants.unitMin) {
                pushError(
                    errors,
                    `${field}.unit`,
                    "Variant unit is too short.",
                    "UNIT_MIN_LENGTH"
                );
            }
            if (unit.length > LIMITS.variants.unitMax) {
                pushError(
                    errors,
                    `${field}.unit`,
                    "Variant unit is too long.",
                    "UNIT_MAX_LENGTH"
                );
            }
            if (!/^[A-Z0-9][A-Z0-9 ._\/-]*$/i.test(unit)) {
                pushError(
                    errors,
                    `${field}.unit`,
                    "Invalid variant unit.",
                    "INVALID_UNIT"
                );
            }

            result.unit = unit.toUpperCase();

            /* IMAGE */
            result.image = validateOptionalString(
                result.image,
                `${field}.image`,
                { max: LIMITS.variants.imageMax },
                errors
            );

            if (result.image && !isValidMediaUrl(result.image)) {
                pushError(
                    errors,
                    `${field}.image`,
                    "Invalid variant image URL.",
                    "INVALID_MEDIA_URL"
                );
            }

            /* STATUS */
            if (
                result.status === undefined ||
                result.status === null ||
                result.status === ""
            ) {
                result.status = "ACTIVE";
            } else if (typeof result.status !== "string") {
                pushError(
                    errors,
                    `${field}.status`,
                    "Variant status must be a string.",
                    "INVALID_STATUS"
                );
            } else {
                result.status = result.status.trim().toUpperCase();

                if (!VARIANT_STATUS_SET.has(result.status)) {
                    pushError(
                        errors,
                        `${field}.status`,
                        "Invalid variant status.",
                        "INVALID_STATUS"
                    );
                }
            }

            /* COLOR */
            result.color = validateOptionalString(
                result.color,
                `${field}.color`,
                { min: LIMITS.variants.colorMin, max: LIMITS.variants.colorMax },
                errors
            );

            /* SIZE */
            result.size = validateOptionalString(
                result.size,
                `${field}.size`,
                { min: LIMITS.variants.sizeMin, max: LIMITS.variants.sizeMax },
                errors
            );

            /* MATERIAL */
            result.material = validateOptionalString(
                result.material,
                `${field}.material`,
                {
                    min: LIMITS.variants.materialMin,
                    max: LIMITS.variants.materialMax,
                },
                errors
            );

            /* WEIGHT */
            if (!isProvided(result.weight)) {
                result.weight = null;
            } else {
                const normalizedWeight = normalizeWeight(result.weight);

                if (normalizedWeight === null) {
                    pushError(
                        errors,
                        `${field}.weight`,
                        `${field}.weight must be a valid non-negative number (e.g. 500, "500 g", "1.5 kg").`,
                        "INVALID_WEIGHT"
                    );
                    result.weight = null;
                } else {
                    if (normalizedWeight < LIMITS.variants.weightMin) {
                        pushError(
                            errors,
                            `${field}.weight`,
                            `${field}.weight must be at least ${LIMITS.variants.weightMin}.`,
                            "MIN_VALUE",
                            { min: LIMITS.variants.weightMin }
                        );
                    }
                    if (normalizedWeight > LIMITS.variants.weightMax) {
                        pushError(
                            errors,
                            `${field}.weight`,
                            `${field}.weight cannot exceed ${LIMITS.variants.weightMax} (grams).`,
                            "MAX_VALUE",
                            { max: LIMITS.variants.weightMax }
                        );
                    }

                    result.weight = normalizedWeight;
                }
            }

            /* ATTRIBUTES */
            if (result.attributes !== undefined && result.attributes !== null) {
                if (!isPlainObject(result.attributes)) {
                    pushError(
                        errors,
                        `${field}.attributes`,
                        "Variant attributes must be an object.",
                        "INVALID_OBJECT"
                    );
                } else {
                    const entries = Object.entries(result.attributes);

                    if (entries.length > LIMITS.variants.attributesMaxFields) {
                        pushError(
                            errors,
                            `${field}.attributes`,
                            `Maximum ${LIMITS.variants.attributesMaxFields} attributes are allowed.`,
                            "MAX_ATTRIBUTES"
                        );
                    }

                    const normalizedAttributes = {};

                    for (const [key, value] of entries) {
                        const cleanKey = key.trim();

                        if (cleanKey.length < LIMITS.variants.attributeKeyMin) {
                            pushError(
                                errors,
                                `${field}.attributes.${key}`,
                                "Attribute key is too short.",
                                "ATTRIBUTE_KEY_MIN_LENGTH"
                            );
                        }
                        if (cleanKey.length > LIMITS.variants.attributeKeyMax) {
                            pushError(
                                errors,
                                `${field}.attributes.${key}`,
                                "Attribute key is too long.",
                                "ATTRIBUTE_KEY_MAX_LENGTH"
                            );
                        }

                        if (
                            typeof value !== "string" &&
                            typeof value !== "number" &&
                            typeof value !== "boolean"
                        ) {
                            pushError(
                                errors,
                                `${field}.attributes.${key}`,
                                "Attribute value must be string, number or boolean.",
                                "INVALID_ATTRIBUTE_VALUE"
                            );
                            continue;
                        }

                        if (typeof value === "number" && !Number.isFinite(value)) {
                            pushError(
                                errors,
                                `${field}.attributes.${key}`,
                                "Attribute number must be finite.",
                                "INVALID_NUMBER"
                            );
                        }

                        if (
                            typeof value === "string" &&
                            value.length > LIMITS.variants.attributeStringMax
                        ) {
                            pushError(
                                errors,
                                `${field}.attributes.${key}`,
                                "Attribute string is too long.",
                                "ATTRIBUTE_VALUE_MAX_LENGTH"
                            );
                        }

                        normalizedAttributes[cleanKey] = value;
                    }

                    result.attributes = normalizedAttributes;
                }
            } else {
                result.attributes = null;
            }

            return result;
        })
        .filter(Boolean);
}

/* =========================================================
   SPECIFICATIONS
========================================================= */

function validateSpecifications(specifications, errors) {
    if (specifications === undefined || specifications === null) return [];

    if (!Array.isArray(specifications)) {
        pushError(
            errors,
            "specifications",
            "Specifications must be an array.",
            "INVALID_ARRAY"
        );
        return [];
    }

    if (specifications.length > LIMITS.specifications.maxItems) {
        pushError(
            errors,
            "specifications",
            `Maximum ${LIMITS.specifications.maxItems} specifications are allowed.`,
            "MAX_SPECIFICATIONS"
        );
    }

    const seenKeys = new Set();

    return specifications
        .map((item, index) => {
            const field = `specifications[${index}]`;

            if (!isPlainObject(item)) {
                pushError(
                    errors,
                    field,
                    `${field} must be an object.`,
                    "INVALID_OBJECT"
                );
                return null;
            }

            const result = { ...item };

            result.group = validateOptionalString(
                result.group,
                `${field}.group`,
                {
                    min: LIMITS.specifications.groupMin,
                    max: LIMITS.specifications.groupMax,
                },
                errors
            );

            result.key = validateRequiredString(
                result.key,
                `${field}.key`,
                {
                    min: LIMITS.specifications.keyMin,
                    max: LIMITS.specifications.keyMax,
                },
                errors
            );

            result.value = validateRequiredString(
                result.value,
                `${field}.value`,
                {
                    min: LIMITS.specifications.valueMin,
                    max: LIMITS.specifications.valueMax,
                },
                errors
            );

            result.sortOrder = validateRequiredNumber(
                result.sortOrder,
                `${field}.sortOrder`,
                {
                    min: LIMITS.specifications.sortOrderMin,
                    max: LIMITS.specifications.sortOrderMax,
                },
                errors,
                true
            );

            if (result.key) {
                const key = result.key.toLowerCase();

                if (seenKeys.has(key)) {
                    pushError(
                        errors,
                        `${field}.key`,
                        "Duplicate specification key is not allowed.",
                        "DUPLICATE_SPECIFICATION_KEY"
                    );
                }

                seenKeys.add(key);
            }

            return result;
        })
        .filter(Boolean);
}

/* =========================================================
   DETAILS
========================================================= */

function validateDetails(details, errors) {
    if (details === undefined || details === null) return null;

    if (!isPlainObject(details)) {
        pushError(errors, "details", "Details must be an object.", "INVALID_OBJECT");
        return null;
    }

    const result = { ...details };

    const textFields = [
        ["ingredients", LIMITS.details.ingredientsMin, LIMITS.details.ingredientsMax],
        ["benefits", LIMITS.details.benefitsMin, LIMITS.details.benefitsMax],
        ["usage", LIMITS.details.usageMin, LIMITS.details.usageMax],
        [
            "careInstructions",
            LIMITS.details.careInstructionsMin,
            LIMITS.details.careInstructionsMax,
        ],
        [
            "safetyWarning",
            LIMITS.details.safetyWarningMin,
            LIMITS.details.safetyWarningMax,
        ],
        [
            "whatsInTheBox",
            LIMITS.details.whatsInTheBoxMin,
            LIMITS.details.whatsInTheBoxMax,
        ],
        ["materials", LIMITS.details.materialsMin, LIMITS.details.materialsMax],
        [
            "importantInformation",
            LIMITS.details.importantInformationMin,
            LIMITS.details.importantInformationMax,
        ],
    ];

    for (const [field, min, max] of textFields) {
        result[field] = validateOptionalString(
            result[field],
            `details.${field}`,
            { min, max },
            errors
        );
    }

    result.highlights = validateStringArrayField(
        result.highlights,
        "details.highlights",
        errors,
        {
            maxItems: LIMITS.details.highlightsMaxCount,
            minItemLength: LIMITS.details.highlightMin,
            maxItemLength: LIMITS.details.highlightMax,
            rejectDuplicates: true,
        }
    );

    result.features = validateStringArrayField(
        result.features,
        "details.features",
        errors,
        {
            maxItems: LIMITS.details.featuresMaxCount,
            minItemLength: LIMITS.details.featureMin,
            maxItemLength: LIMITS.details.featureMax,
            rejectDuplicates: true,
        }
    );

    return result;
}

/* =========================================================
   USAGE STEPS
========================================================= */

function validateUsageSteps(usageSteps, errors) {
    if (usageSteps === undefined || usageSteps === null) return [];

    if (!Array.isArray(usageSteps)) {
        pushError(
            errors,
            "usageSteps",
            "Usage steps must be an array.",
            "INVALID_ARRAY"
        );
        return [];
    }

    if (usageSteps.length > LIMITS.usageSteps.maxItems) {
        pushError(
            errors,
            "usageSteps",
            `Maximum ${LIMITS.usageSteps.maxItems} usage steps are allowed.`,
            "MAX_USAGE_STEPS"
        );
    }

    const seenNumbers = new Set();

    return usageSteps
        .map((step, index) => {
            const field = `usageSteps[${index}]`;

            if (!isPlainObject(step)) {
                pushError(
                    errors,
                    field,
                    `${field} must be an object.`,
                    "INVALID_OBJECT"
                );
                return null;
            }

            const result = { ...step };

            if (
                result.stepNumber === undefined ||
                result.stepNumber === null ||
                result.stepNumber === ""
            ) {
                result.stepNumber = index + 1;
            } else {
                result.stepNumber = validateRequiredNumber(
                    result.stepNumber,
                    `${field}.stepNumber`,
                    {
                        min: LIMITS.usageSteps.stepNumberMin,
                        max: LIMITS.usageSteps.stepNumberMax,
                    },
                    errors,
                    true
                );
            }

            if (Number.isInteger(result.stepNumber)) {
                if (seenNumbers.has(result.stepNumber)) {
                    pushError(
                        errors,
                        `${field}.stepNumber`,
                        "Duplicate usage step number is not allowed.",
                        "DUPLICATE_USAGE_STEP"
                    );
                }
                seenNumbers.add(result.stepNumber);
            }

            result.title = validateRequiredString(
                result.title,
                `${field}.title`,
                { min: LIMITS.usageSteps.titleMin, max: LIMITS.usageSteps.titleMax },
                errors
            );

            result.description = validateRequiredString(
                result.description,
                `${field}.description`,
                {
                    min: LIMITS.usageSteps.descriptionMin,
                    max: LIMITS.usageSteps.descriptionMax,
                },
                errors
            );

            return result;
        })
        .filter(Boolean);
}

/* =========================================================
   SHIPPING VALIDATION
========================================================= */

function validateShipping(shipping, errors) {
    if (shipping === undefined || shipping === null) return null;

    if (!isPlainObject(shipping)) {
        pushError(errors, "shipping", "Shipping must be an object.", "INVALID_OBJECT");
        return null;
    }

    const result = { ...shipping };

    /* ✅ Defaults aligned with model */
    if (result.freeShipping === undefined) result.freeShipping = DEFAULTS.freeShipping;
    if (result.shippingAvailable === undefined) result.shippingAvailable = DEFAULTS.shippingAvailable;
    if (result.autoIncreaseShipDate === undefined) result.autoIncreaseShipDate = DEFAULTS.autoIncreaseShipDate;
    if (result.codAvailable === undefined) result.codAvailable = DEFAULTS.codAvailable;

    validateOptionalBoolean(result.freeShipping, "shipping.freeShipping", errors);
    validateOptionalBoolean(
        result.shippingAvailable,
        "shipping.shippingAvailable",
        errors
    );
    validateOptionalBoolean(
        result.autoIncreaseShipDate,
        "shipping.autoIncreaseShipDate",
        errors
    );
    validateOptionalBoolean(result.codAvailable, "shipping.codAvailable", errors);

    /* SHIPPING CHARGE * */
    result.shippingCharge = validateRequiredNumber(
        result.shippingCharge,
        "shipping.shippingCharge",
        {
            min: LIMITS.shipping.shippingChargeMin,
            max: LIMITS.shipping.shippingChargeMax,
            decimals: 2,
        },
        errors
    );

    if (
        result.freeShipping === true &&
        Number.isFinite(result.shippingCharge) &&
        result.shippingCharge !== 0
    ) {
        pushError(
            errors,
            "shipping.shippingCharge",
            "Shipping charge must be 0 when freeShipping is true.",
            "INVALID_FREE_SHIPPING_CHARGE"
        );
    }

    /* TEXT */
    result.deliveryInformation = validateOptionalString(
        result.deliveryInformation,
        "shipping.deliveryInformation",
        {
            min: LIMITS.shipping.deliveryInformationMin,
            max: LIMITS.shipping.deliveryInformationMax,
        },
        errors
    );

    /* ✅ SHIPPING METHOD with fallback */
    result.shippingMethod = validateOptionalString(
        result.shippingMethod,
        "shipping.shippingMethod",
        {
            min: LIMITS.shipping.shippingMethodMin,
            max: LIMITS.shipping.shippingMethodMax,
        },
        errors
    );

    if (result.shippingMethod === null) {
        result.shippingMethod = DEFAULT_SHIPPING_METHOD;
    }

    result.shippingFrom = validateOptionalString(
        result.shippingFrom,
        "shipping.shippingFrom",
        {
            min: LIMITS.shipping.shippingFromMin,
            max: LIMITS.shipping.shippingFromMax,
        },
        errors
    );

    /* WEIGHT */
    if (result.shippingAvailable === true) {
        result.weight = validateRequiredNumber(
            result.weight,
            "shipping.weight",
            {
                min: LIMITS.shipping.weightMin,
                max: LIMITS.shipping.weightMax,
                decimals: 3,
            },
            errors
        );
    } else {
        result.weight = validateOptionalNumber(
            result.weight,
            "shipping.weight",
            {
                min: LIMITS.shipping.weightMin,
                max: LIMITS.shipping.weightMax,
                decimals: 3,
            },
            errors
        );
    }

    /* DIMENSIONS */
    for (const dimension of ["length", "width", "height"]) {
        result[dimension] = validateOptionalNumber(
            result[dimension],
            `shipping.${dimension}`,
            {
                min: LIMITS.shipping[`${dimension}Min`],
                max: LIMITS.shipping[`${dimension}Max`],
                decimals: 3,
            },
            errors
        );
    }

    /* PACKAGE TYPE */
    result.packageType = validateOptionalString(
        result.packageType,
        "shipping.packageType",
        {
            min: LIMITS.shipping.packageTypeMin,
            max: LIMITS.shipping.packageTypeMax,
        },
        errors
    );

    /* SHIPPING REGIONS */
    result.shippingRegions = validateStringArrayField(
        result.shippingRegions,
        "shipping.shippingRegions",
        errors,
        {
            maxItems: LIMITS.shipping.shippingRegionsMax,
            minItemLength: LIMITS.shipping.shippingRegionMin,
            maxItemLength: LIMITS.shipping.shippingRegionMax,
            rejectDuplicates: true,
        }
    );

    /* SHIPPING RESTRICTIONS */
    result.shippingRestrictions = validateOptionalString(
        result.shippingRestrictions,
        "shipping.shippingRestrictions",
        {
            min: LIMITS.shipping.shippingRestrictionsMin,
            max: LIMITS.shipping.shippingRestrictionsMax,
        },
        errors
    );

    /* DELIVERY DATES */
    const requireDates =
        result.shippingAvailable === true ||
        result.autoIncreaseShipDate === true;

    if (requireDates) {
        if (!isProvided(result.earliestDelivery)) {
            pushRequiredError(errors, "shipping.earliestDelivery");
        }
        if (!isProvided(result.maximumDelivery)) {
            pushRequiredError(errors, "shipping.maximumDelivery");
        }
    }

    result.earliestDelivery = validateOptionalDateOnly(
        result.earliestDelivery,
        "shipping.earliestDelivery",
        errors
    );

    result.maximumDelivery = validateOptionalDateOnly(
        result.maximumDelivery,
        "shipping.maximumDelivery",
        errors
    );

    if (
        result.earliestDelivery &&
        result.maximumDelivery &&
        result.maximumDelivery < result.earliestDelivery
    ) {
        pushError(
            errors,
            "shipping.maximumDelivery",
            "Maximum delivery date cannot be before earliest delivery date.",
            "INVALID_DELIVERY_DATE_RANGE"
        );
    }

    return result;
}

/* =========================================================
   OFFER
========================================================= */

function validateOffer(offer, errors) {
    if (offer === undefined || offer === null) return null;

    if (!isPlainObject(offer)) {
        pushError(errors, "offer", "Offer must be an object.", "INVALID_OBJECT");
        return null;
    }

    const result = { ...offer };

    if (result.enabled === undefined) result.enabled = false;

    validateOptionalBoolean(result.enabled, "offer.enabled", errors);

    const enabled = result.enabled === true;

    if (enabled) {
        result.title = validateRequiredString(
            result.title,
            "offer.title",
            { min: LIMITS.offer.titleMin, max: LIMITS.offer.titleMax },
            errors
        );

        result.type = validateRequiredEnum(
            result.type,
            "offer.type",
            OFFER_TYPE_SET,
            errors
        );

        result.value = validateRequiredNumber(
            result.value,
            "offer.value",
            {
                min: LIMITS.offer.valueMin,
                max: LIMITS.offer.valueMax,
                decimals: 2,
            },
            errors
        );

        if (
            result.type === "PERCENTAGE" &&
            Number.isFinite(result.value) &&
            result.value > LIMITS.offer.percentageMax
        ) {
            pushError(
                errors,
                "offer.value",
                "Percentage offer cannot exceed 100%.",
                "INVALID_OFFER_PERCENTAGE"
            );
        }

        if (!isProvided(result.startDate)) {
            pushRequiredError(errors, "offer.startDate");
        }
        if (!isProvided(result.endDate)) {
            pushRequiredError(errors, "offer.endDate");
        }

        result.startDate = validateOptionalDateOnly(
            result.startDate,
            "offer.startDate",
            errors
        );

        result.endDate = validateOptionalDateOnly(
            result.endDate,
            "offer.endDate",
            errors
        );

        if (result.startDate && result.endDate && result.endDate <= result.startDate) {
            pushError(
                errors,
                "offer.endDate",
                "Offer end date must be after start date.",
                "INVALID_OFFER_DATE_RANGE"
            );
        }
    } else {
        result.title = validateOptionalString(
            result.title,
            "offer.title",
            { min: LIMITS.offer.titleMin, max: LIMITS.offer.titleMax },
            errors
        );

        result.type =
            result.type === undefined || result.type === null
                ? null
                : validateRequiredEnum(result.type, "offer.type", OFFER_TYPE_SET, errors);

        result.value = validateOptionalNumber(
            result.value,
            "offer.value",
            {
                min: LIMITS.offer.valueMin,
                max: LIMITS.offer.valueMax,
                decimals: 2,
            },
            errors
        );

        result.startDate = validateOptionalDateOnly(
            result.startDate,
            "offer.startDate",
            errors
        );

        result.endDate = validateOptionalDateOnly(
            result.endDate,
            "offer.endDate",
            errors
        );
    }

    /* OPTIONAL */
    result.minimumQuantity =
        result.minimumQuantity === undefined ||
        result.minimumQuantity === null ||
        result.minimumQuantity === ""
            ? 1
            : validateOptionalNumber(
                  result.minimumQuantity,
                  "offer.minimumQuantity",
                  {
                      min: LIMITS.offer.minimumQuantityMin,
                      max: LIMITS.offer.minimumQuantityMax,
                  },
                  errors,
                  true
              );

    result.maximumDiscount = validateOptionalNumber(
        result.maximumDiscount,
        "offer.maximumDiscount",
        {
            min: LIMITS.offer.maximumDiscountMin,
            max: LIMITS.offer.maximumDiscountMax,
            decimals: 2,
        },
        errors
    );

    result.usageLimit = validateOptionalNumber(
        result.usageLimit,
        "offer.usageLimit",
        {
            min: LIMITS.offer.usageLimitMin,
            max: LIMITS.offer.usageLimitMax,
        },
        errors,
        true
    );

    return result;
}

/* =========================================================
   COUPON
========================================================= */

function validateUUIDArray(value, field, max, errors) {
    if (value === undefined || value === null) return [];

    if (!Array.isArray(value)) {
        pushError(errors, field, `${field} must be an array.`, "INVALID_ARRAY");
        return [];
    }

    if (value.length > max) {
        pushError(errors, field, `Maximum ${max} items are allowed.`, "MAX_ITEMS");
    }

    const seen = new Set();
    const normalized = [];

    value.forEach((id, index) => {
        const itemField = `${field}[${index}]`;

        if (typeof id !== "string" || !isUUID(id.trim(), 4)) {
            pushError(
                errors,
                itemField,
                "Value must be a valid UUID v4.",
                "INVALID_UUID"
            );
            return;
        }

        const normalizedId = id.trim().toLowerCase();

        if (seen.has(normalizedId)) {
            pushError(
                errors,
                itemField,
                "Duplicate UUID is not allowed.",
                "DUPLICATE_UUID"
            );
        }

        seen.add(normalizedId);
        normalized.push(normalizedId);
    });

    return normalized;
}

function validateCoupon(coupon, errors) {
    if (coupon === undefined || coupon === null) return null;

    if (!isPlainObject(coupon)) {
        pushError(errors, "coupon", "Coupon must be an object.", "INVALID_OBJECT");
        return null;
    }

    const result = { ...coupon };

    if (result.enabled === undefined) result.enabled = false;

    validateOptionalBoolean(result.enabled, "coupon.enabled", errors);

    const enabled = result.enabled === true;

    if (enabled) {
        result.code = validateRequiredString(
            result.code,
            "coupon.code",
            { min: LIMITS.coupon.codeMin, max: LIMITS.coupon.codeMax },
            errors
        );

        if (result.code) {
            result.code = result.code.toUpperCase();
            if (!/^[A-Z0-9_-]+$/.test(result.code)) {
                pushError(
                    errors,
                    "coupon.code",
                    "Coupon code can contain only letters, numbers, hyphens and underscores.",
                    "INVALID_COUPON_CODE"
                );
            }
        }

        result.discount = validateRequiredNumber(
            result.discount,
            "coupon.discount",
            {
                min: LIMITS.coupon.discountMin,
                max: LIMITS.coupon.discountMax,
                decimals: 2,
            },
            errors
        );

        result.discountType = validateRequiredEnum(
            result.discountType,
            "coupon.discountType",
            COUPON_DISCOUNT_TYPE_SET,
            errors
        );

        if (
            result.discountType === "PERCENTAGE" &&
            Number.isFinite(result.discount) &&
            result.discount > 100
        ) {
            pushError(
                errors,
                "coupon.discount",
                "Percentage coupon discount cannot exceed 100%.",
                "INVALID_COUPON_PERCENTAGE"
            );
        }

        if (!isProvided(result.startDate)) {
            pushRequiredError(errors, "coupon.startDate");
        }
        if (!isProvided(result.endDate)) {
            pushRequiredError(errors, "coupon.endDate");
        }

        result.startDate = validateOptionalDateOnly(
            result.startDate,
            "coupon.startDate",
            errors
        );

        result.endDate = validateOptionalDateOnly(
            result.endDate,
            "coupon.endDate",
            errors
        );

        if (result.startDate && result.endDate && result.endDate <= result.startDate) {
            pushError(
                errors,
                "coupon.endDate",
                "Coupon end date must be after start date.",
                "INVALID_COUPON_DATE_RANGE"
            );
        }
    } else {
        result.code = validateOptionalString(
            result.code,
            "coupon.code",
            { min: LIMITS.coupon.codeMin, max: LIMITS.coupon.codeMax },
            errors
        );

        if (result.code) result.code = result.code.toUpperCase();

        result.discount = validateOptionalNumber(
            result.discount,
            "coupon.discount",
            {
                min: LIMITS.coupon.discountMin,
                max: LIMITS.coupon.discountMax,
                decimals: 2,
            },
            errors
        );

        result.discountType = result.discountType
            ? String(result.discountType).trim().toUpperCase()
            : null;

        if (
            result.discountType &&
            !COUPON_DISCOUNT_TYPE_SET.has(result.discountType)
        ) {
            pushError(
                errors,
                "coupon.discountType",
                "Invalid coupon discount type.",
                "INVALID_COUPON_DISCOUNT_TYPE"
            );
        }

        result.startDate = validateOptionalDateOnly(
            result.startDate,
            "coupon.startDate",
            errors
        );

        result.endDate = validateOptionalDateOnly(
            result.endDate,
            "coupon.endDate",
            errors
        );
    }

    result.minimumOrderValue =
        result.minimumOrderValue === undefined ||
        result.minimumOrderValue === null ||
        result.minimumOrderValue === ""
            ? 0
            : validateOptionalNumber(
                  result.minimumOrderValue,
                  "coupon.minimumOrderValue",
                  {
                      min: LIMITS.coupon.minimumOrderValueMin,
                      max: LIMITS.coupon.minimumOrderValueMax,
                      decimals: 2,
                  },
                  errors
              );

    result.maximumDiscount = validateOptionalNumber(
        result.maximumDiscount,
        "coupon.maximumDiscount",
        {
            min: LIMITS.coupon.maximumDiscountMin,
            max: LIMITS.coupon.maximumDiscountMax,
            decimals: 2,
        },
        errors
    );

    if (
        Number.isFinite(result.discount) &&
        Number.isFinite(result.maximumDiscount) &&
        result.maximumDiscount < result.discount
    ) {
        pushError(
            errors,
            "coupon.maximumDiscount",
            "Maximum discount cannot be less than discount.",
            "INVALID_MAXIMUM_DISCOUNT"
        );
    }

    result.usageLimit = validateOptionalNumber(
        result.usageLimit,
        "coupon.usageLimit",
        {
            min: LIMITS.coupon.usageLimitMin,
            max: LIMITS.coupon.usageLimitMax,
        },
        errors,
        true
    );

    result.perUserLimit =
        result.perUserLimit === undefined ||
        result.perUserLimit === null ||
        result.perUserLimit === ""
            ? 1
            : validateOptionalNumber(
                  result.perUserLimit,
                  "coupon.perUserLimit",
                  {
                      min: LIMITS.coupon.perUserLimitMin,
                      max: LIMITS.coupon.perUserLimitMax,
                  },
                  errors,
                  true
              );

    result.applicableProducts = validateUUIDArray(
        result.applicableProducts,
        "coupon.applicableProducts",
        LIMITS.coupon.applicableProductsMax,
        errors
    );

    result.applicableCategories = validateUUIDArray(
        result.applicableCategories,
        "coupon.applicableCategories",
        LIMITS.coupon.applicableCategoriesMax,
        errors
    );

    return result;
}

/* =========================================================
   REWARD
========================================================= */

function validateReward(reward, errors) {
    if (reward === undefined || reward === null) return null;

    if (!isPlainObject(reward)) {
        pushError(errors, "reward", "Reward must be an object.", "INVALID_OBJECT");
        return null;
    }

    const result = { ...reward };

    if (result.enabled === undefined) result.enabled = false;

    validateOptionalBoolean(result.enabled, "reward.enabled", errors);

    if (result.coinsEarned === undefined || result.coinsEarned === null) {
        result.coinsEarned = 0;
    }
    if (
        result.coinsRequiredToRedeem === undefined ||
        result.coinsRequiredToRedeem === null
    ) {
        result.coinsRequiredToRedeem = 0;
    }
    if (
        result.maximumCoinsRedeemable === undefined ||
        result.maximumCoinsRedeemable === null
    ) {
        result.maximumCoinsRedeemable = 0;
    }

    result.coinsEarned = validateRequiredNumber(
        result.coinsEarned,
        "reward.coinsEarned",
        { min: LIMITS.reward.coinsMin, max: LIMITS.reward.coinsMax },
        errors,
        true
    );

    result.coinsRequiredToRedeem = validateRequiredNumber(
        result.coinsRequiredToRedeem,
        "reward.coinsRequiredToRedeem",
        { min: LIMITS.reward.coinsMin, max: LIMITS.reward.coinsMax },
        errors,
        true
    );

    result.maximumCoinsRedeemable = validateRequiredNumber(
        result.maximumCoinsRedeemable,
        "reward.maximumCoinsRedeemable",
        { min: LIMITS.reward.coinsMin, max: LIMITS.reward.coinsMax },
        errors,
        true
    );

    if (
        Number.isInteger(result.maximumCoinsRedeemable) &&
        Number.isInteger(result.coinsRequiredToRedeem) &&
        result.maximumCoinsRedeemable > result.coinsRequiredToRedeem
    ) {
        pushError(
            errors,
            "reward.maximumCoinsRedeemable",
            "Maximum coins redeemable cannot exceed coins required to redeem.",
            "INVALID_REWARD_COIN_RANGE"
        );
    }

    result.eligibilityRules = validateOptionalString(
        result.eligibilityRules,
        "reward.eligibilityRules",
        {
            min: LIMITS.reward.eligibilityRulesMin,
            max: LIMITS.reward.eligibilityRulesMax,
        },
        errors
    );

    return result;
}

/* =========================================================
   RETURN POLICY
========================================================= */

function validateReturnPolicy(returnPolicy, errors) {
    if (returnPolicy === undefined || returnPolicy === null) return null;

    if (!isPlainObject(returnPolicy)) {
        pushError(
            errors,
            "returnPolicy",
            "Return policy must be an object.",
            "INVALID_OBJECT"
        );
        return null;
    }

    const result = { ...returnPolicy };

    if (result.cancellationAvailable === undefined) result.cancellationAvailable = true;
    if (result.returnable === undefined) result.returnable = false;
    if (result.replacementAvailable === undefined) result.replacementAvailable = false;
    if (result.refundAvailable === undefined) result.refundAvailable = false;

    validateOptionalBoolean(
        result.cancellationAvailable,
        "returnPolicy.cancellationAvailable",
        errors
    );
    validateOptionalBoolean(result.returnable, "returnPolicy.returnable", errors);
    validateOptionalBoolean(
        result.replacementAvailable,
        "returnPolicy.replacementAvailable",
        errors
    );
    validateOptionalBoolean(
        result.refundAvailable,
        "returnPolicy.refundAvailable",
        errors
    );

    const cancellationAvailable = result.cancellationAvailable === true;
    const returnable = result.returnable === true;
    const replacementAvailable = result.replacementAvailable === true;
    const refundAvailable = result.refundAvailable === true;

    /* CANCELLATION */
    if (cancellationAvailable) {
        result.cancellationPolicy = validateRequiredString(
            result.cancellationPolicy,
            "returnPolicy.cancellationPolicy",
            {
                min: LIMITS.returnPolicy.cancellationPolicyMin,
                max: LIMITS.returnPolicy.cancellationPolicyMax,
            },
            errors
        );
    } else {
        result.cancellationPolicy = validateOptionalString(
            result.cancellationPolicy,
            "returnPolicy.cancellationPolicy",
            {
                min: LIMITS.returnPolicy.cancellationPolicyMin,
                max: LIMITS.returnPolicy.cancellationPolicyMax,
            },
            errors
        );
    }

    /* RETURNABLE */
    if (returnable) {
        if (!isProvided(result.returnUntil)) {
            pushRequiredError(errors, "returnPolicy.returnUntil");
        }

        result.returnUntil = validateOptionalDateOnly(
            result.returnUntil,
            "returnPolicy.returnUntil",
            errors
        );

        result.returnPolicy = validateRequiredString(
            result.returnPolicy,
            "returnPolicy.returnPolicy",
            {
                min: LIMITS.returnPolicy.returnPolicyMin,
                max: LIMITS.returnPolicy.returnPolicyMax,
            },
            errors
        );

        result.returnConditions = validateRequiredString(
            result.returnConditions,
            "returnPolicy.returnConditions",
            {
                min: LIMITS.returnPolicy.returnConditionsMin,
                max: LIMITS.returnPolicy.returnConditionsMax,
            },
            errors
        );

        result.refundMethod = validateRequiredString(
            result.refundMethod,
            "returnPolicy.refundMethod",
            {
                min: LIMITS.returnPolicy.refundMethodMin,
                max: LIMITS.returnPolicy.refundMethodMax,
            },
            errors
        );

        result.returnWindow = validateRequiredNumber(
            result.returnWindow,
            "returnPolicy.returnWindow",
            {
                min: LIMITS.returnPolicy.returnWindowMin,
                max: LIMITS.returnPolicy.returnWindowMax,
            },
            errors,
            true
        );
    } else {
        result.returnUntil = validateOptionalDateOnly(
            result.returnUntil,
            "returnPolicy.returnUntil",
            errors
        );

        result.returnPolicy = validateOptionalString(
            result.returnPolicy,
            "returnPolicy.returnPolicy",
            {
                min: LIMITS.returnPolicy.returnPolicyMin,
                max: LIMITS.returnPolicy.returnPolicyMax,
            },
            errors
        );

        result.returnConditions = validateOptionalString(
            result.returnConditions,
            "returnPolicy.returnConditions",
            {
                min: LIMITS.returnPolicy.returnConditionsMin,
                max: LIMITS.returnPolicy.returnConditionsMax,
            },
            errors
        );

        result.refundMethod = validateOptionalString(
            result.refundMethod,
            "returnPolicy.refundMethod",
            {
                min: LIMITS.returnPolicy.refundMethodMin,
                max: LIMITS.returnPolicy.refundMethodMax,
            },
            errors
        );

        result.returnWindow = validateOptionalNumber(
            result.returnWindow,
            "returnPolicy.returnWindow",
            {
                min: LIMITS.returnPolicy.returnWindowMin,
                max: LIMITS.returnPolicy.returnWindowMax,
            },
            errors,
            true
        );
    }

    /* NON RETURNABLE */
    result.nonReturnableConditions = validateOptionalString(
        result.nonReturnableConditions,
        "returnPolicy.nonReturnableConditions",
        {
            min: LIMITS.returnPolicy.nonReturnableConditionsMin,
            max: LIMITS.returnPolicy.nonReturnableConditionsMax,
        },
        errors
    );

    /* REFUND PROCESSING */
    if (refundAvailable) {
        result.refundProcessingTime = validateRequiredString(
            result.refundProcessingTime,
            "returnPolicy.refundProcessingTime",
            {
                min: LIMITS.returnPolicy.refundProcessingTimeMin,
                max: LIMITS.returnPolicy.refundProcessingTimeMax,
            },
            errors
        );
    } else {
        result.refundProcessingTime = validateOptionalString(
            result.refundProcessingTime,
            "returnPolicy.refundProcessingTime",
            {
                min: LIMITS.returnPolicy.refundProcessingTimeMin,
                max: LIMITS.returnPolicy.refundProcessingTimeMax,
            },
            errors
        );
    }

    /* REPLACEMENT */
    if (replacementAvailable && !returnable) {
        pushError(
            errors,
            "returnPolicy.replacementAvailable",
            "Replacement can be available only when the product is returnable.",
            "REPLACEMENT_REQUIRES_RETURNABLE"
        );
    }

    return result;
}

/* =========================================================
   WARRANTY
========================================================= */

function validateWarranty(warranty, errors) {
    if (warranty === undefined || warranty === null) return null;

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
        pushError(
            errors,
            "warranty",
            "Warranty must be a boolean or an object.",
            "INVALID_WARRANTY"
        );
        return null;
    }

    const result = { ...warranty };

    if (result.available === undefined) result.available = false;

    validateOptionalBoolean(result.available, "warranty.available", errors);

    const available = result.available === true;

    const requiredFields = [
        ["duration", LIMITS.warranty.durationMin, LIMITS.warranty.durationMax],
        ["type", LIMITS.warranty.typeMin, LIMITS.warranty.typeMax],
        ["provider", LIMITS.warranty.providerMin, LIMITS.warranty.providerMax],
        [
            "serviceCenter",
            LIMITS.warranty.serviceCenterMin,
            LIMITS.warranty.serviceCenterMax,
        ],
    ];

    for (const [field, min, max] of requiredFields) {
        result[field] = available
            ? validateRequiredString(
                  result[field],
                  `warranty.${field}`,
                  { min, max },
                  errors
              )
            : validateOptionalString(
                  result[field],
                  `warranty.${field}`,
                  { min, max },
                  errors
              );
    }

    result.description = validateOptionalString(
        result.description,
        "warranty.description",
        {
            min: LIMITS.warranty.descriptionMin,
            max: LIMITS.warranty.descriptionMax,
        },
        errors
    );

    result.conditions = validateOptionalString(
        result.conditions,
        "warranty.conditions",
        {
            min: LIMITS.warranty.conditionsMin,
            max: LIMITS.warranty.conditionsMax,
        },
        errors
    );

    result.exclusions = validateOptionalString(
        result.exclusions,
        "warranty.exclusions",
        {
            min: LIMITS.warranty.exclusionsMin,
            max: LIMITS.warranty.exclusionsMax,
        },
        errors
    );

    return result;
}

/* =========================================================
   COMPLIANCE
========================================================= */

function validateCompliance(compliance, errors) {
    if (compliance === undefined || compliance === null) return null;

    if (!isPlainObject(compliance)) {
        pushError(
            errors,
            "compliance",
            "Compliance must be an object.",
            "INVALID_OBJECT"
        );
        return null;
    }

    const result = { ...compliance };

    /* CERTIFICATIONS */
    if (result.certifications !== undefined && result.certifications !== null) {
        if (!Array.isArray(result.certifications)) {
            pushError(
                errors,
                "compliance.certifications",
                "Certifications must be an array.",
                "INVALID_ARRAY"
            );
        } else {
            if (result.certifications.length > LIMITS.compliance.maxCertifications) {
                pushError(
                    errors,
                    "compliance.certifications",
                    `Maximum ${LIMITS.compliance.maxCertifications} certifications are allowed.`,
                    "MAX_CERTIFICATIONS"
                );
            }

            const seen = new Set();

            result.certifications = result.certifications
                .map((certification, index) => {
                    const field = `compliance.certifications[${index}]`;

                    if (!isPlainObject(certification)) {
                        pushError(
                            errors,
                            field,
                            `${field} must be an object.`,
                            "INVALID_OBJECT"
                        );
                        return null;
                    }

                    const item = { ...certification };

                    item.name = validateRequiredString(
                        item.name,
                        `${field}.name`,
                        {
                            min: LIMITS.compliance.certificationNameMin,
                            max: LIMITS.compliance.certificationNameMax,
                        },
                        errors
                    );

                    item.number = validateRequiredString(
                        item.number,
                        `${field}.number`,
                        {
                            min: LIMITS.compliance.certificationNumberMin,
                            max: LIMITS.compliance.certificationNumberMax,
                        },
                        errors
                    );

                    if (item.name && item.number) {
                        const key = `${item.name}|${item.number}`.toLowerCase();
                        if (seen.has(key)) {
                            pushError(
                                errors,
                                field,
                                "Duplicate certification is not allowed.",
                                "DUPLICATE_CERTIFICATION"
                            );
                        }
                        seen.add(key);
                    }

                    return item;
                })
                .filter(Boolean);
        }
    } else {
        result.certifications = [];
    }

    /* CODE FIELDS */
    const codeFields = [
        ["bis", LIMITS.compliance.bisMin, LIMITS.compliance.bisMax],
        ["isi", LIMITS.compliance.isiMin, LIMITS.compliance.isiMax],
        ["ce", LIMITS.compliance.ceMin, LIMITS.compliance.ceMax],
        ["rohs", LIMITS.compliance.rohsMin, LIMITS.compliance.rohsMax],
        ["fssai", LIMITS.compliance.fssaiMin, LIMITS.compliance.fssaiMax],
    ];

    for (const [field, min, max] of codeFields) {
        result[field] = validateOptionalString(
            result[field],
            `compliance.${field}`,
            { min, max },
            errors
        );

        if (result[field]) {
            result[field] = result[field].toUpperCase();
            if (!/^[A-Z0-9./_-]+$/.test(result[field])) {
                pushError(
                    errors,
                    `compliance.${field}`,
                    "Invalid compliance code format.",
                    "INVALID_COMPLIANCE_CODE"
                );
            }
        }
    }

    result.countryOfOrigin = validateOptionalString(
        result.countryOfOrigin,
        "compliance.countryOfOrigin",
        { min: LIMITS.compliance.countryMin, max: LIMITS.compliance.countryMax },
        errors
    );

    result.manufacturer = validateOptionalString(
        result.manufacturer,
        "compliance.manufacturer",
        {
            min: LIMITS.compliance.manufacturerMin,
            max: LIMITS.compliance.manufacturerMax,
        },
        errors
    );

    result.importer = validateOptionalString(
        result.importer,
        "compliance.importer",
        { min: LIMITS.compliance.importerMin, max: LIMITS.compliance.importerMax },
        errors
    );

    result.license = validateOptionalString(
        result.license,
        "compliance.license",
        { min: LIMITS.compliance.licenseMin, max: LIMITS.compliance.licenseMax },
        errors
    );

    result.regulatoryInformation = validateOptionalString(
        result.regulatoryInformation,
        "compliance.regulatoryInformation",
        {
            min: LIMITS.compliance.regulatoryInformationMin,
            max: LIMITS.compliance.regulatoryInformationMax,
        },
        errors
    );

    result.safetyInformation = validateOptionalString(
        result.safetyInformation,
        "compliance.safetyInformation",
        {
            min: LIMITS.compliance.safetyInformationMin,
            max: LIMITS.compliance.safetyInformationMax,
        },
        errors
    );

    return result;
}

/* =========================================================
   NUTRITION
========================================================= */

function validateNutritionSection(nutrition, errors) {
    if (nutrition === undefined || nutrition === null) return null;

    if (!isPlainObject(nutrition)) {
        pushError(
            errors,
            "nutrition",
            "Nutrition must be an object.",
            "INVALID_OBJECT"
        );
        return null;
    }

    const result = { ...nutrition };

    /* ALIASES -> CANONICAL */
    if (!isProvided(result.batchNumber) && isProvided(result.batch)) {
        result.batchNumber = result.batch;
    }
    if (!isProvided(result.fssaiLicense) && isProvided(result.fssai)) {
        result.fssaiLicense = result.fssai;
    }
    if (!isProvided(result.storageInstructions) && isProvided(result.storage)) {
        result.storageInstructions = result.storage;
    }

    /* VEG TYPE */
    if (isProvided(result.vegType)) {
        if (typeof result.vegType !== "string") {
            pushError(
                errors,
                "nutrition.vegType",
                "vegType must be a string.",
                "INVALID_STRING"
            );
        } else {
            result.vegType = result.vegType.trim().toUpperCase();
            if (!VEG_TYPE_SET.has(result.vegType)) {
                pushError(
                    errors,
                    "nutrition.vegType",
                    "Invalid vegType.",
                    "INVALID_VEG_TYPE"
                );
            }
        }
    } else {
        result.vegType = null;
    }

    /* TEXT FIELDS */
    result.ingredients = validateOptionalString(
        result.ingredients,
        "nutrition.ingredients",
        {
            min: LIMITS.nutrition.ingredientsMin,
            max: LIMITS.nutrition.ingredientsMax,
        },
        errors
    );

    result.allergens = validateOptionalString(
        result.allergens,
        "nutrition.allergens",
        {
            min: LIMITS.nutrition.allergensMin,
            max: LIMITS.nutrition.allergensMax,
        },
        errors
    );

    result.servingSize = validateOptionalString(
        result.servingSize,
        "nutrition.servingSize",
        {
            min: LIMITS.nutrition.servingSizeMin,
            max: LIMITS.nutrition.servingSizeMax,
        },
        errors
    );

    result.netQuantity = validateOptionalString(
        result.netQuantity,
        "nutrition.netQuantity",
        {
            min: LIMITS.nutrition.netQuantityMin,
            max: LIMITS.nutrition.netQuantityMax,
        },
        errors
    );

    result.batchNumber = validateOptionalString(
        result.batchNumber,
        "nutrition.batchNumber",
        { min: LIMITS.nutrition.batchMin, max: LIMITS.nutrition.batchMax },
        errors
    );

    result.fssaiLicense = validateOptionalString(
        result.fssaiLicense,
        "nutrition.fssaiLicense",
        { min: LIMITS.nutrition.fssaiMin, max: LIMITS.nutrition.fssaiMax },
        errors
    );

    result.storageInstructions = validateOptionalString(
        result.storageInstructions,
        "nutrition.storageInstructions",
        { min: LIMITS.nutrition.storageMin, max: LIMITS.nutrition.storageMax },
        errors
    );

    /* BATCH FORMAT */
    if (
        result.batchNumber &&
        !/^[A-Za-z0-9_./-]+$/.test(result.batchNumber)
    ) {
        pushError(
            errors,
            "nutrition.batchNumber",
            "Invalid batch number format.",
            "INVALID_BATCH_NUMBER"
        );
    }

    /* FSSAI FORMAT */
    if (result.fssaiLicense) {
        result.fssaiLicense = result.fssaiLicense.toUpperCase();
        if (!/^[A-Z0-9./_-]+$/.test(result.fssaiLicense)) {
            pushError(
                errors,
                "nutrition.fssaiLicense",
                "Invalid FSSAI license format.",
                "INVALID_FSSAI_FORMAT"
            );
        }
    }

    /* NUTRITION DATA */
    if (result.nutritionData !== undefined && result.nutritionData !== null) {
        if (!isPlainObject(result.nutritionData)) {
            pushError(
                errors,
                "nutrition.nutritionData",
                "nutritionData must be an object.",
                "INVALID_OBJECT"
            );
        } else {
            rejectDangerousKeys(
                result.nutritionData,
                "nutrition.nutritionData",
                errors
            );

            const entries = Object.entries(result.nutritionData);

            if (entries.length > LIMITS.nutrition.nutritionMaxFields) {
                pushError(
                    errors,
                    "nutrition.nutritionData",
                    `Maximum ${LIMITS.nutrition.nutritionMaxFields} nutrition fields are allowed.`,
                    "MAX_NUTRITION_FIELDS"
                );
            }

            const normalizedData = {};
            const seenKeys = new Set();

            for (const [key, value] of entries) {
                const cleanKey = key.trim();
                const keyPath = `nutrition.nutritionData.${cleanKey}`;

                if (cleanKey.length < LIMITS.nutrition.nutritionKeyMin) {
                    pushError(
                        errors,
                        keyPath,
                        "Nutrition key is too short.",
                        "NUTRITION_KEY_MIN_LENGTH"
                    );
                }
                if (cleanKey.length > LIMITS.nutrition.nutritionKeyMax) {
                    pushError(
                        errors,
                        keyPath,
                        "Nutrition key is too long.",
                        "NUTRITION_KEY_MAX_LENGTH"
                    );
                }

                const duplicateKey = cleanKey.toLowerCase();
                if (seenKeys.has(duplicateKey)) {
                    pushError(
                        errors,
                        keyPath,
                        "Duplicate nutrition key is not allowed.",
                        "DUPLICATE_NUTRITION_KEY"
                    );
                }
                seenKeys.add(duplicateKey);

                if (typeof value === "number") {
                    if (!Number.isFinite(value)) {
                        pushError(
                            errors,
                            keyPath,
                            "Nutrition number must be finite.",
                            "INVALID_NUTRITION_NUMBER"
                        );
                    } else if (
                        value < LIMITS.nutrition.nutritionNumberMin ||
                        value > LIMITS.nutrition.nutritionNumberMax
                    ) {
                        pushError(
                            errors,
                            keyPath,
                            "Nutrition number is outside the allowed range.",
                            "NUTRITION_NUMBER_RANGE"
                        );
                    }
                } else if (typeof value === "string") {
                    const cleanValue = value.trim();

                    if (cleanValue.length < LIMITS.nutrition.nutritionStringMin) {
                        pushError(
                            errors,
                            keyPath,
                            "Nutrition string value is too short.",
                            "NUTRITION_VALUE_MIN_LENGTH"
                        );
                    }
                    if (cleanValue.length > LIMITS.nutrition.nutritionStringMax) {
                        pushError(
                            errors,
                            keyPath,
                            "Nutrition string value is too long.",
                            "NUTRITION_VALUE_MAX_LENGTH"
                        );
                    }

                    normalizedData[cleanKey] = cleanValue;
                    continue;
                } else {
                    pushError(
                        errors,
                        keyPath,
                        "Nutrition value must be a string or number.",
                        "INVALID_NUTRITION_VALUE"
                    );
                    continue;
                }

                normalizedData[cleanKey] = value;
            }

            result.nutritionData = normalizedData;
        }
    } else {
        result.nutritionData = null;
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
   ALL CHILD VALIDATION
========================================================= */

function validateChildSections(data, { draft = false } = {}) {
    const errors = [];

    const normalized = { ...data };

    normalized.media = validateMedia(data.media, errors, draft);
    normalized.variants = validateVariants(data.variants, errors);
    normalized.specifications = validateSpecifications(data.specifications, errors);
    normalized.details = validateDetails(data.details, errors);
    normalized.usageSteps = validateUsageSteps(data.usageSteps, errors);
    normalized.shipping = validateShipping(data.shipping, errors);
    normalized.offer = validateOffer(data.offer, errors);
    normalized.coupon = validateCoupon(data.coupon, errors);
    normalized.reward = validateReward(data.reward, errors);
    normalized.returnPolicy = validateReturnPolicy(data.returnPolicy, errors);
    normalized.warranty = validateWarranty(data.warranty, errors);
    normalized.compliance = validateCompliance(data.compliance, errors);

    /* NUTRITION — only for FOOD_DAIRY */
    const normalizedProductType =
        typeof data.productType === "string"
            ? data.productType.trim().toUpperCase()
            : null;

    const hasNutrition =
        data.nutrition !== undefined && data.nutrition !== null;

    if (hasNutrition && !isNutritionAllowedForProductType(normalizedProductType)) {
        pushError(
            errors,
            "nutrition",
            "Nutrition information is only allowed for FOOD_DAIRY products.",
            "NUTRITION_NOT_APPLICABLE",
            {
                allowedFor: [...NUTRITION_ALLOWED_PRODUCT_TYPES],
                received: normalizedProductType,
            }
        );
        normalized.nutrition = null;
    } else {
        normalized.nutrition = validateNutritionSection(data.nutrition, errors);
    }

    return {
        valid: errors.length === 0,
        errors,
        data: normalized,
    };
}

/* =========================================================
   BUILD PRODUCT DATA
========================================================= */

function buildProductData(data, sellerId, draft) {
    const productData = cleanObject(pickFields(data, PRODUCT_FIELDS));

    /* SECURITY: sellerId always server controlled */
    productData.sellerId = sellerId;

    /* Status always server controlled */
    productData.status = draft ? "DRAFT" : "PENDING";

    if (Product.rawAttributes && Product.rawAttributes.isDraft) {
        productData.isDraft = Boolean(draft);
    }

    if (!productData.unit) {
        productData.unit = DEFAULTS.unit;
    }

    if (!productData.currency) {
        productData.currency = DEFAULT_CURRENCY;
    }

    if (
        productData.minimumOrderQty === undefined ||
        productData.minimumOrderQty === null
    ) {
        productData.minimumOrderQty = DEFAULTS.minimumOrderQty;
    }

    if (
        productData.lowStockAlert === undefined ||
        productData.lowStockAlert === null
    ) {
        productData.lowStockAlert = DEFAULTS.lowStockAlert;
    }

    productData.subcategoryId = productData.subcategoryId || null;
    productData.subSubcategoryId = productData.subSubcategoryId || null;

    return productData;
}

/* =========================================================
   CREATE CHILD RECORD
========================================================= */

async function createIfObject(Model, productId, value, transaction, allowedFields) {
    if (!isPlainObject(value)) return null;

    const data = pickFields(value, allowedFields);

    if (Object.keys(data).length === 0) return null;

    return Model.create({ productId, ...data }, { transaction });
}

/* =========================================================
   VALIDATION ERROR
========================================================= */

function throwValidationError(message, details, code = "PRODUCT_VALIDATION_ERROR") {
    const error = createError(message, 422);
    error.code = code;
    error.details = details;
    throw error;
}

/* =========================================================
   ✅ SANITIZE CHILD SECTIONS BEFORE CENTRAL VALIDATION
   ---------------------------------------------------------
   The central validator (validateCreateProductPayload) only
   knows about top-level product columns. It will reject any
   unknown key (shipping, offer, coupon, reward, returnPolicy,
   compliance, etc.) as UNSUPPORTED_FIELD.

   We must therefore:
     1. Strip child sections out of the payload we send to the
        central validator.
     2. Keep them locally so they can be validated by
        validateChildSections() and persisted afterwards.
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
   CREATE PRODUCT
========================================================= */

async function createProduct({ sellerId, body = {}, draft = false }) {
    /* SELLER SECURITY */
    validateSellerId(sellerId);

    /* BODY */
    if (!isPlainObject(body)) {
        throw createError("Product payload must be an object.", 400);
    }

    const normalizedBody = normalizeProductPayload(body);
    const isDraft = Boolean(draft);

    console.log(
        "\n╔══════════════════════════════════════════════════════╗"
    );
    console.log("║  SJR CROWNIA — CREATE PRODUCT SERVICE              ║");
    console.log(
        "╚══════════════════════════════════════════════════════╝"
    );

    console.log(
        "► REQUIRED (*) FIELDS :",
        isDraft
            ? CONDITIONAL_REQUIRED_FIELDS.DRAFT.join(", ")
            : PRODUCT_REQUIRED_FIELDS.join(", ")
    );

    console.log("► DRAFT MODE          :", isDraft);
    console.log("► SELLER ID           :", sellerId);

    if (typeof logValidationStart === "function") {
        logValidationStart("CREATE_PRODUCT", normalizedBody);
    }
    if (typeof logLimits === "function") {
        logLimits();
    }

    /* BASIC PRODUCT VALIDATION */
    const localValidation = validateProductData(normalizedBody, isDraft);

    if (!localValidation.valid) {
        if (typeof logValidationErrors === "function") {
            logValidationErrors(localValidation.errors);
        }
        throwValidationError(
            "Product validation failed.",
            localValidation.errors,
            "PRODUCT_VALIDATION_ERROR"
        );
    }

    console.log("► BASIC VALIDATION    : ✅ PASS");

    if (typeof logValidatedData === "function") {
        logValidatedData(localValidation.data);
    }

    /* UNIT MASTER */
    await validateUnitExists(localValidation.data.unit);

    console.log(
        "► UNIT MASTER         : ✅ EXISTS —",
        localValidation.data.unit
    );

    /* TRANSACTION */
    const transaction = await sequelize.transaction();

    try {
        /* ✅ SPLIT: separate top-level columns from child sections */
        const { root: rootPayload, children: childPayload } =
            extractChildSections(localValidation.data);

        /* CENTRAL PRODUCT VALIDATION — only top-level columns */
        const validationResult = await validateCreateProductPayload(
            rootPayload,
            sellerId,
            { transaction, draft: isDraft }
        );

        const { data = {} } = validationResult || {};

        /* Merge central-validated root fields with locally-validated children */
        const mergedData = normalizeProductPayload({
            ...rootPayload,
            ...data,
            ...childPayload,
        });

        /* CHILD VALIDATION */
        const childValidation = validateChildSections(
            {
                ...mergedData,
                media: mergedData.media,
                variants: mergedData.variants,
                specifications: mergedData.specifications,
                details: mergedData.details,
                usageSteps: mergedData.usageSteps,
                shipping: mergedData.shipping,
                offer: mergedData.offer,
                coupon: mergedData.coupon,
                reward: mergedData.reward,
                returnPolicy: mergedData.returnPolicy,
                warranty: mergedData.warranty,
                compliance: mergedData.compliance,
                nutrition: mergedData.nutrition,
            },
            { draft: isDraft }
        );

        if (!childValidation.valid) {
            console.error(
                "[SJR CROWNIA] CHILD VALIDATION FAILED:",
                childValidation.errors
            );
            throwValidationError(
                "Product child-section validation failed.",
                childValidation.errors,
                "PRODUCT_CHILD_VALIDATION_ERROR"
            );
        }

        const finalData = childValidation.data;

        /* FINAL BASIC VALIDATION */
        const finalValidation = validateProductData(finalData, isDraft);

        if (!finalValidation.valid) {
            if (typeof logValidationErrors === "function") {
                logValidationErrors(finalValidation.errors);
            }
            throwValidationError(
                "Final product validation failed.",
                finalValidation.errors,
                "PRODUCT_VALIDATION_ERROR"
            );
        }

        console.log("► FINAL VALIDATION    : ✅ PASS");

        /* BUILD PRODUCT */
        const productData = buildProductData(
            finalValidation.data,
            sellerId,
            isDraft
        );

        const product = await Product.create(productData, { transaction });
        const productId = product.id;

        console.log("► PRODUCT RECORD      : ✅ CREATED", productId);

        /* MEDIA */
        const media = finalData.media || [];

        if (media.length > 0) {
            const mediaRows = media.map((item, index) => ({
                productId,
                type: item.type,
                url: item.url,
                thumbnailUrl: item.thumbnailUrl || null,
                title: item.title || null,
                sortOrder: Number.isInteger(item.sortOrder)
                    ? item.sortOrder
                    : index,
            }));

            await ProductMedia.bulkCreate(mediaRows, { transaction });
            console.log(
                "► MEDIA RECORDS       : ✅ CREATED —",
                mediaRows.length
            );
        } else if (!isDraft) {
            throwValidationError("MAIN_IMAGE is required.", [
                {
                    field: "media",
                    message: "MAIN_IMAGE is required for a non-draft product.",
                    code: "MAIN_IMAGE_REQUIRED",
                },
            ]);
        }

        /* VARIANTS */
        const variants = finalData.variants || [];

        if (variants.length > 0) {
            const variantRows = variants.map((variant) => ({
                productId,
                name: variant.name,
                sku: variant.sku || null,
                price: variant.price,
                stock: variant.stock,
                oldPrice: variant.oldPrice || null,
                unit: variant.unit || DEFAULTS.unit,
                color: variant.color || null,
                size: variant.size || null,
                material: variant.material || null,
                weight: variant.weight || null,
                image: variant.image || null,
                status: variant.status || "ACTIVE",
                attributes: variant.attributes || null,
            }));

            await ProductVariant.bulkCreate(variantRows, { transaction });
            console.log(
                "► VARIANT RECORDS     : ✅ CREATED —",
                variantRows.length
            );
        }

        /* SPECIFICATIONS */
        const specifications = finalData.specifications || [];

        if (specifications.length > 0) {
            const rows = specifications.map((spec) => ({
                productId,
                group: spec.group || null,
                key: spec.key,
                value: spec.value,
                sortOrder: spec.sortOrder,
            }));

            await ProductSpecification.bulkCreate(rows, { transaction });
            console.log(
                "► SPECIFICATIONS      : ✅ CREATED —",
                rows.length
            );
        }

        /* DETAILS */
        if (isPlainObject(finalData.details)) {
            await createIfObject(
                ProductDetail,
                productId,
                finalData.details,
                transaction,
                [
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
                ]
            );
            console.log("► DETAILS             : ✅ CREATED");
        }

        /* USAGE STEPS */
        const usageSteps = finalData.usageSteps || [];

        if (usageSteps.length > 0) {
            const rows = usageSteps.map((step) => ({
                productId,
                stepNumber: step.stepNumber,
                title: step.title,
                description: step.description,
            }));

            await ProductUsageStep.bulkCreate(rows, { transaction });
            console.log("► USAGE STEPS         : ✅ CREATED —", rows.length);
        }

        /* NUTRITION */
        if (isPlainObject(finalData.nutrition)) {
            const nutritionData = pickFields(
                finalData.nutrition,
                NUTRITION_ALLOWED_FIELDS
            );

            await ProductNutrition.create(
                { productId, ...nutritionData },
                { transaction }
            );
            console.log("► NUTRITION           : ✅ CREATED");
        }

        /* SHIPPING */
        if (isPlainObject(finalData.shipping)) {
            const shippingData = pickFields(
                finalData.shipping,
                SHIPPING_ALLOWED_FIELDS
            );

            if (
                shippingData.shippingMethod === undefined ||
                shippingData.shippingMethod === null
            ) {
                shippingData.shippingMethod = DEFAULT_SHIPPING_METHOD;
            }

            await ProductShipping.create(
                { productId, ...shippingData },
                { transaction }
            );
            console.log("► SHIPPING            : ✅ CREATED");
        }

        /* OFFER */
        if (isPlainObject(finalData.offer)) {
            const offerData = pickFields(finalData.offer, [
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

            await ProductOffer.create(
                { productId, ...offerData },
                { transaction }
            );
            console.log("► OFFER               : ✅ CREATED");
        }

        /* COUPON */
        if (isPlainObject(finalData.coupon)) {
            const couponData = pickFields(finalData.coupon, [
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

            await ProductCoupon.create(
                { productId, ...couponData },
                { transaction }
            );
            console.log("► COUPON              : ✅ CREATED");
        }

        /* REWARD */
        if (isPlainObject(finalData.reward)) {
            const rewardData = pickFields(finalData.reward, [
                "enabled",
                "coinsEarned",
                "coinsRequiredToRedeem",
                "maximumCoinsRedeemable",
                "eligibilityRules",
            ]);

            await ProductReward.create(
                { productId, ...rewardData },
                { transaction }
            );
            console.log("► REWARD              : ✅ CREATED");
        }

        /* RETURN POLICY */
        if (isPlainObject(finalData.returnPolicy)) {
            const returnPolicyData = pickFields(finalData.returnPolicy, [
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

            await ProductReturnPolicy.create(
                { productId, ...returnPolicyData },
                { transaction }
            );
            console.log("► RETURN POLICY       : ✅ CREATED");
        }

        /* WARRANTY */
        if (isPlainObject(finalData.warranty)) {
            const warrantyData = pickFields(finalData.warranty, [
                "available",
                "duration",
                "type",
                "provider",
                "description",
                "conditions",
                "exclusions",
                "serviceCenter",
            ]);

            await ProductWarranty.create(
                { productId, ...warrantyData },
                { transaction }
            );
            console.log("► WARRANTY            : ✅ CREATED");
        }

        /* COMPLIANCE */
        if (isPlainObject(finalData.compliance)) {
            const complianceData = pickFields(finalData.compliance, [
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

            await ProductCompliance.create(
                { productId, ...complianceData },
                { transaction }
            );
            console.log("► COMPLIANCE          : ✅ CREATED");
        }

        await lockProductUnitsForUse({
            unitNames: [
                product.unit,
                ...(finalData.variants || []).map(
                    (variant) => variant.unit || DEFAULTS.unit
                ),
            ],
            transaction,
        });

        /* COMMIT */
        await transaction.commit();
        console.log("► TRANSACTION         : ✅ COMMITTED");
        console.log(
            "══════════════════════════════════════════════════════\n"
        );

        return product;
    } catch (error) {
        if (!transaction.finished) {
            await transaction.rollback();
        }

        console.error("[SJR CROWNIA] CREATE PRODUCT FAILED:", {
            code: error.code,
            message: error.message,
            sellerId,
            draft: isDraft,
        });

        throw error;
    }
}

/* =========================================================
   EXPORTS
========================================================= */

module.exports = {
    createProduct,
    normalizeProductPayload,
    validateProductData,
    validateChildSections,
    validateMedia,
    validateVariants,
    validateSpecifications,
    validateDetails,
    validateUsageSteps,
    validateShipping,
    validateOffer,
    validateCoupon,
    validateReward,
    validateReturnPolicy,
    validateWarranty,
    validateCompliance,
    validateNutritionSection,
    validateCurrencyValue,
    buildProductData,

    normalizeWeight,
    isNutritionAllowedForProductType,

    PRODUCT_REQUIRED_FIELDS,
    CONDITIONAL_REQUIRED_FIELDS,
    DEFAULTS,
    LIMITS,
    PRODUCT_FIELDS,
    PRODUCT_TYPES,
    VEG_TYPES,
    OFFER_TYPES,
    COUPON_DISCOUNT_TYPES,
    MEDIA_TYPES,
    VARIANT_STATUSES,

    NUTRITION_ALLOWED_PRODUCT_TYPES,

    /* ✅ New exports */
    PRODUCT_CHILD_SECTIONS,
    NUTRITION_ALLOWED_FIELDS,
    SHIPPING_ALLOWED_FIELDS,
    DEFAULT_SHIPPING_METHOD,

    DEFAULT_CURRENCY,
    ALLOWED_CURRENCIES,
};