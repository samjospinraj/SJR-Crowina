"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER PRODUCT CONTROLLER

   FILE:
   controllers/seller/product/productController.js

   ✅ FIXES IN THIS VERSION
   ---------------------------------------------------------
   • listProducts now reads the service's nested pagination
     shape (result.pagination.*) instead of flat fields.
   • Added a safety guard so listProducts always responds,
     even if the service returns undefined/malformed data.
   • Kept the previous fixes:
       - update service require path (productUpdateService)
       - requireSeller rejects 0 / "0"
       - handleError matches ProductValidationServiceError
       - child sections are shape-checked before forwarding
========================================================= */

const { isUUID } = require("validator");

/* =========================================================
   SERVICES
========================================================= */

const {
  createProduct: createProductService,
} = require("../../../services/seller/product/createProductService");

const {
  updateProduct: updateProductService,
} = require("../../../services/seller/product/updateProductService");

const {
  deleteProduct: deleteProductService,
} = require("../../../services/seller/product/deleteProductService");

const {
  getProduct: getProductService,
  listProducts: listProductsService,
} = require("../../../services/seller/product/getProductService");

/* =========================================================
   CENTRAL MODEL ASSOCIATIONS
========================================================= */

require("../../../models/seller/productAssociations");

/* =========================================================
   CONSTANTS
========================================================= */

const PRODUCT_STATUSES = new Set([
  "DRAFT",
  "PENDING",
  "ACTIVE",
  "INACTIVE",
  "REJECTED",
]);

const PRODUCT_TYPES = new Set([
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

/* =========================================================
   CURRENCY — INDIA ONLY
========================================================= */

const DEFAULT_CURRENCY = "INR";
const ALLOWED_CURRENCIES = Object.freeze(["INR"]);

/* =========================================================
   LIST QUERY LIMITS
========================================================= */

const MAX_PAGE = 1000000;
const MAX_LIMIT = 100;
const MAX_SEARCH_LENGTH = 180;

/* =========================================================
   DEFAULTS
========================================================= */

const DEFAULT_UNIT = "PCS";
const DEFAULT_MINIMUM_ORDER_QTY = 1;
const DEFAULT_LOW_STOCK_ALERT = 5;

/* =========================================================
   UUID
========================================================= */

const UUID_LENGTH = 36;

/* =========================================================
   LIST QUERY FIELDS
========================================================= */

const ALLOWED_LIST_QUERY_FIELDS = new Set([
  "status",
  "categoryId",
  "subcategoryId",
  "subSubcategoryId",
  "search",
  "page",
  "limit",
  "sortBy",
  "sortOrder",
]);

const ALLOWED_SORT_FIELDS = new Set([
  "createdAt",
  "updatedAt",
  "name",
  "price",
  "stockQuantity",
  "status",
]);

/* =========================================================
   PRODUCT LIMITS
========================================================= */

const PRODUCT_LIMITS = {
  name: { min: 2, max: 180 },
  productType: { min: 2, max: 40 },
  shortDescription: { min: 5, max: 500 },
  description: { min: 20, max: 10000 },
  sku: { min: 2, max: 100 },
  brand: { min: 2, max: 120 },
  manufacturer: { min: 2, max: 180 },
  countryOfOrigin: { min: 2, max: 100 },
  badge: { min: 2, max: 60 },
  batchNumber: { min: 1, max: 100 },
  fssaiLicenseNumber: { min: 5, max: 100 },
  unit: { min: 1, max: 40 },
  currency: { min: 3, max: 10 },

  price: { min: 0.01, max: 9999999999.99, decimals: 2 },
  oldPrice: { min: 0.01, max: 9999999999.99, decimals: 2 },
  discountPercent: { min: 0, max: 100, decimals: 2 },
  taxPercent: { min: 0, max: 100, decimals: 2 },

  stock: { min: 0, max: 1000000000 },
  lowStockAlert: { min: 0, max: 1000000000 },
  minimumOrderQty: { min: 1, max: 10 },

  tag: { min: 1, max: 40 },
  tags: { maxItems: 20 },

  date: { max: 10 },
  returnUntil: { max: 10 },

  variants: { maxItems: 100 },
  media: { maxItems: 20 },
  specifications: { maxItems: 100 },
  usageSteps: { maxItems: 50 },

  details: { maxFields: 25 },
};

/* =========================================================
   BULK LIMITS
========================================================= */

const MAX_BULK_PRODUCTS = 50;

/* =========================================================
   ALLOWED TOP-LEVEL PRODUCT FIELDS
========================================================= */

const ALLOWED_PRODUCT_FIELDS = new Set([
  "name",
  "productType",
  "categoryId",
  "subcategoryId",
  "subSubcategoryId",

  "sku",
  "brand",
  "manufacturer",
  "countryOfOrigin",
  "badge",
  "shortDescription",
  "description",
  "batchNumber",
  "fssaiLicenseNumber",

  "pricing",
  "inventory",
  "dates",

  "price",
  "oldPrice",
  "discountPercent",
  "taxPercent",
  "gstPercent",
  "currency",

  "stockQuantity",
  "lowStockAlert",
  "minimumOrderQty",
  "minOrderQty",
  "unit",

  "manufacturingDate",
  "expiryDate",

  "returnUntil",
  "warranty",
  "tags",

  /* Child sections */
  "variants",
  "media",
  "specifications",
  "nutrition",
  "details",
  "usageSteps",
  "shipping",
  "offer",
  "coupon",
  "reward",
  "returnPolicy",
  "compliance",

  "submit",
]);

/* =========================================================
   PROTECTED TOP-LEVEL FIELDS
========================================================= */

const PROTECTED_PRODUCT_FIELDS = new Set([
  "id",
  "productId",
  "sellerId",
  "seller",
  "sellerInfo",
  "createdBy",
  "updatedBy",
  "createdAt",
  "updatedAt",
  "deletedAt",
  "status",
]);

/* =========================================================
   ALLOWED NESTED FIELDS
========================================================= */

const ALLOWED_PRICING_FIELDS = new Set([
  "price",
  "oldPrice",
  "discountPercent",
  "gstPercent",
  "taxPercent",
  "currency",
]);

const ALLOWED_INVENTORY_FIELDS = new Set([
  "stock",
  "lowStockAlert",
  "unit",
  "minimumOrderQty",
  "minOrderQty",
]);

const ALLOWED_DATES_FIELDS = new Set([
  "manufacturingDate",
  "expiryDate",
]);

/* =========================================================
   ALLOWED details.* FIELDS
========================================================= */

const ALLOWED_DETAILS_FIELDS = new Set([
  "ingredients",
  "benefits",
  "usage",
  "careInstructions",
  "safetyWarning",
  "whatsInTheBox",
  "materials",
  "importantInformation",
  "storageInstructions",
  "allergens",
  "vegType",
  "servingSize",
  "netQuantity",
  "highlights",
  "features",
  "nutritionData",
]);

/* =========================================================
   PROTECTED NESTED FIELDS
========================================================= */

const PROTECTED_PRICING_FIELDS = new Set([
  "id",
  "pricingId",
  "productId",
  "sellerId",
  "createdBy",
  "updatedBy",
  "createdAt",
  "updatedAt",
  "deletedAt",
]);

const PROTECTED_INVENTORY_FIELDS = new Set([
  "id",
  "inventoryId",
  "productId",
  "sellerId",
  "createdBy",
  "updatedBy",
  "createdAt",
  "updatedAt",
  "deletedAt",
]);

const PROTECTED_DATES_FIELDS = new Set([
  "id",
  "dateId",
  "productId",
  "sellerId",
  "createdBy",
  "updatedBy",
  "createdAt",
  "updatedAt",
  "deletedAt",
]);

const PROTECTED_DETAILS_FIELDS = new Set([
  "id",
  "detailsId",
  "productId",
  "sellerId",
  "createdBy",
  "updatedBy",
  "createdAt",
  "updatedAt",
  "deletedAt",
]);

/* =========================================================
   CLIENT-CONTROLLED CHILD ARRAY LIMITS
========================================================= */

const CHILD_ARRAY_LIMITS = {
  variants: 100,
  media: 20,
  specifications: 100,
  usageSteps: 50,
};

/* =========================================================
   FLAT METADATA FIELDS -> details.*
========================================================= */

const DETAIL_FLAT_FIELDS = Object.freeze([
  "ingredients",
  "benefits",
  "usage",
  "careInstructions",
  "safetyWarning",
  "whatsInTheBox",
  "materials",
  "importantInformation",
  "storageInstructions",
  "allergens",
  "vegType",
  "servingSize",
  "netQuantity",
  "highlights",
  "features",
  "nutritionData",
]);

/* =========================================================
   UUID V4
========================================================= */

const isValidUUIDv4 = (value) =>
  typeof value === "string" &&
  value.length === UUID_LENGTH &&
  isUUID(value, 4);

/* =========================================================
   PLAIN OBJECT
========================================================= */

const isPlainObject = (value) => {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);

  return prototype === Object.prototype || prototype === null;
};

/* =========================================================
   STRING HELPERS
========================================================= */

const isString = (value) => typeof value === "string";

const isMissing = (value) =>
  value === undefined ||
  value === null ||
  (typeof value === "string" && value.trim() === "");

const normalizeString = (value) =>
  typeof value === "string" ? value.trim() : value;

const isStrictNumber = (value) =>
  typeof value === "number" && Number.isFinite(value);

const isStrictInteger = (value) =>
  typeof value === "number" &&
  Number.isInteger(value) &&
  Number.isFinite(value) &&
  Number.isSafeInteger(value);

const containsControlCharacters = (value) =>
  typeof value === "string" &&
  /[\u0000-\u001F\u007F]/.test(value);

/* =========================================================
   ERROR FACTORY
========================================================= */

const createValidationError = (field, message, code, extra = {}) => ({
  field,
  message,
  code,
  ...extra,
});

/* =========================================================
   STRING VALIDATION
========================================================= */

const validateString = (value, field, limits, errors, options = {}) => {
  const { required = false, allowNull = true } = options;

  if (value === null) {
    if (required) {
      errors.push(
        createValidationError(field, `${field} is required.`, "REQUIRED_FIELD")
      );
    }
    return null;
  }

  if (value === undefined) {
    if (required) {
      errors.push(
        createValidationError(field, `${field} is required.`, "REQUIRED_FIELD")
      );
    }
    return undefined;
  }

  if (!isString(value)) {
    errors.push(
      createValidationError(
        field,
        `${field} must be a string.`,
        "INVALID_TYPE",
        { expected: "string", actual: typeof value }
      )
    );
    return null;
  }

  const normalized = value.trim();

  if (normalized.length === 0) {
    if (required) {
      errors.push(
        createValidationError(field, `${field} cannot be empty.`, "EMPTY_FIELD")
      );
    }
    return allowNull ? null : undefined;
  }

  if (containsControlCharacters(normalized)) {
    errors.push(
      createValidationError(
        field,
        `${field} contains invalid control characters.`,
        "CONTROL_CHARACTER"
      )
    );
    return null;
  }

  if (limits?.min !== undefined && normalized.length < limits.min) {
    errors.push(
      createValidationError(
        field,
        `${field} must contain at least ${limits.min} characters.`,
        "MIN_LENGTH",
        { min: limits.min }
      )
    );
  }

  if (limits?.max !== undefined && normalized.length > limits.max) {
    errors.push(
      createValidationError(
        field,
        `${field} must not exceed ${limits.max} characters.`,
        "MAX_LENGTH",
        { max: limits.max }
      )
    );
  }

  return normalized;
};

/* =========================================================
   DECIMAL PRECISION
========================================================= */

const hasValidDecimalPlaces = (value, maxDecimals) => {
  if (!isStrictNumber(value)) return false;
  const text = String(value);
  if (!text.includes(".")) return true;
  return text.split(".")[1].length <= maxDecimals;
};

/* =========================================================
   STRICT NUMBER VALIDATION
========================================================= */

const validateNumber = (value, field, limits, errors, options = {}) => {
  const { required = false, integer = false } = options;

  if (
    value === undefined ||
    value === null ||
    (typeof value === "string" && value.trim() === "")
  ) {
    if (required) {
      errors.push(
        createValidationError(field, `${field} is required.`, "REQUIRED_FIELD")
      );
    }
    return null;
  }

  if (typeof value === "string") {
    errors.push(
      createValidationError(
        field,
        `${field} must be a number, not a numeric string.`,
        "INVALID_NUMBER_TYPE",
        { expected: "number", actual: "string" }
      )
    );
    return null;
  }

  if (!isStrictNumber(value)) {
    errors.push(
      createValidationError(
        field,
        `${field} must be a valid number.`,
        "INVALID_NUMBER",
        { expected: "number", actual: typeof value }
      )
    );
    return null;
  }

  if (integer) {
    if (!Number.isInteger(value) || !Number.isSafeInteger(value)) {
      errors.push(
        createValidationError(
          field,
          `${field} must be a safe integer.`,
          "INVALID_INTEGER"
        )
      );
      return null;
    }
  }

  if (
    limits?.decimals !== undefined &&
    !hasValidDecimalPlaces(value, limits.decimals)
  ) {
    errors.push(
      createValidationError(
        field,
        `${field} must not contain more than ${limits.decimals} decimal places.`,
        "INVALID_DECIMAL_PRECISION",
        { maxDecimals: limits.decimals }
      )
    );
  }

  if (limits?.min !== undefined && value < limits.min) {
    errors.push(
      createValidationError(
        field,
        `${field} must be at least ${limits.min}.`,
        "MIN_VALUE",
        { min: limits.min }
      )
    );
  }

  if (limits?.max !== undefined && value > limits.max) {
    errors.push(
      createValidationError(
        field,
        `${field} must not exceed ${limits.max}.`,
        "MAX_VALUE",
        { max: limits.max }
      )
    );
  }

  return value;
};

/* =========================================================
   BOOLEAN VALIDATION
========================================================= */

const validateBoolean = (value, field, errors, options = {}) => {
  const { required = false, defaultValue } = options;

  if (value === undefined || value === null) {
    if (required) {
      errors.push(
        createValidationError(field, `${field} is required.`, "REQUIRED_FIELD")
      );
    }
    if (defaultValue !== undefined) return defaultValue;
    return null;
  }

  if (typeof value !== "boolean") {
    errors.push(
      createValidationError(
        field,
        `${field} must be a boolean.`,
        "INVALID_BOOLEAN",
        { expected: "boolean", actual: typeof value }
      )
    );
    return null;
  }

  return value;
};

/* =========================================================
   AUTHENTICATED SELLER ID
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
   REQUIRE SELLER
========================================================= */

const requireSeller = (req, res) => {
  const sellerId = getSellerId(req);

  if (
    sellerId === null ||
    sellerId === undefined ||
    sellerId === "" ||
    sellerId === 0 ||
    sellerId === "0"
  ) {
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
   PRODUCT ID
========================================================= */

const validateProductId = (req, res) => {
  const productId = req.params?.productId;

  if (typeof productId !== "string" || productId.trim() === "") {
    res.status(400).json({
      success: false,
      message: "Product ID is required.",
      code: "PRODUCT_ID_REQUIRED",
    });
    return null;
  }

  const normalized = productId.trim();

  if (normalized.length !== UUID_LENGTH) {
    res.status(400).json({
      success: false,
      message: "Product ID must contain exactly 36 characters.",
      code: "INVALID_PRODUCT_ID_LENGTH",
      min: UUID_LENGTH,
      max: UUID_LENGTH,
    });
    return null;
  }

  if (!isValidUUIDv4(normalized)) {
    res.status(400).json({
      success: false,
      message: "Product ID must be a valid UUID v4.",
      code: "INVALID_PRODUCT_ID",
    });
    return null;
  }

  return normalized.toLowerCase();
};

/* =========================================================
   REQUEST BODY
========================================================= */

const validateBody = (req, res) => {
  if (req.body === undefined || req.body === null) {
    res.status(400).json({
      success: false,
      message: "Request body is required.",
      code: "REQUEST_BODY_REQUIRED",
    });
    return null;
  }

  if (!isPlainObject(req.body)) {
    res.status(400).json({
      success: false,
      message: "Request body must be a plain object.",
      code: "INVALID_REQUEST_BODY",
    });
    return null;
  }

  if (Object.keys(req.body).length === 0) {
    res.status(400).json({
      success: false,
      message: "Request body cannot be empty.",
      code: "EMPTY_REQUEST_BODY",
    });
    return null;
  }

  return { ...req.body };
};

/* =========================================================
   TOP-LEVEL FIELD SECURITY
========================================================= */

const validateTopLevelFields = (body) => {
  const errors = [];

  for (const key of Object.keys(body)) {
    if (PROTECTED_PRODUCT_FIELDS.has(key)) {
      errors.push(
        createValidationError(
          key,
          `Field "${key}" is protected and cannot be supplied by the client.`,
          "PROTECTED_FIELD"
        )
      );
      continue;
    }

    if (!ALLOWED_PRODUCT_FIELDS.has(key)) {
      errors.push(
        createValidationError(
          key,
          `Unsupported product field "${key}".`,
          "UNSUPPORTED_FIELD"
        )
      );
    }
  }

  return errors;
};

/* =========================================================
   NESTED FIELD SECURITY
========================================================= */

const validateNestedFields = (
  object,
  fieldName,
  allowedFields,
  protectedFields
) => {
  const errors = [];

  if (object === undefined) return errors;
  if (!isPlainObject(object)) return errors;

  for (const key of Object.keys(object)) {
    if (protectedFields.has(key)) {
      errors.push(
        createValidationError(
          `${fieldName}.${key}`,
          `Field "${fieldName}.${key}" is protected and cannot be supplied by the client.`,
          "PROTECTED_FIELD"
        )
      );
      continue;
    }

    if (!allowedFields.has(key)) {
      errors.push(
        createValidationError(
          `${fieldName}.${key}`,
          `Unsupported field "${fieldName}.${key}".`,
          "UNSUPPORTED_FIELD"
        )
      );
    }
  }

  return errors;
};

/* =========================================================
   CATEGORY ALIASES
========================================================= */

const normalizeCategoryFields = (body) => {
  const normalized = { ...body };

  if (isMissing(normalized.categoryId) && !isMissing(normalized.category)) {
    normalized.categoryId = normalized.category;
  }
  if (isMissing(normalized.categoryId) && !isMissing(normalized.category_id)) {
    normalized.categoryId = normalized.category_id;
  }

  if (isMissing(normalized.subcategoryId) && !isMissing(normalized.subcategory)) {
    normalized.subcategoryId = normalized.subcategory;
  }
  if (
    isMissing(normalized.subcategoryId) &&
    !isMissing(normalized.subcategory_id)
  ) {
    normalized.subcategoryId = normalized.subcategory_id;
  }

  if (
    isMissing(normalized.subSubcategoryId) &&
    !isMissing(normalized.subSubcategory)
  ) {
    normalized.subSubcategoryId = normalized.subSubcategory;
  }
  if (
    isMissing(normalized.subSubcategoryId) &&
    !isMissing(normalized.sub_subcategory_id)
  ) {
    normalized.subSubcategoryId = normalized.sub_subcategory_id;
  }

  delete normalized.category;
  delete normalized.category_id;
  delete normalized.subcategory;
  delete normalized.subcategory_id;
  delete normalized.subSubcategory;
  delete normalized.sub_subcategory_id;

  return normalized;
};

/* =========================================================
   DATE ALIASES
========================================================= */

const normalizeDateAliases = (body) => {
  const normalized = { ...body };

  const dates = isPlainObject(normalized.dates) ? { ...normalized.dates } : {};

  if (
    dates.manufacturingDate === undefined &&
    normalized.manufacturingDate !== undefined
  ) {
    dates.manufacturingDate = normalized.manufacturingDate;
  }

  if (
    dates.expiryDate === undefined &&
    normalized.expiryDate !== undefined
  ) {
    dates.expiryDate = normalized.expiryDate;
  }

  delete normalized.manufacturingDate;
  delete normalized.expiryDate;

  normalized.dates = dates;

  return normalized;
};

/* =========================================================
   FLAT -> NESTED PRICING ALIASES
========================================================= */

const normalizePricingAliases = (body) => {
  const normalized = { ...body };

  const pricing = isPlainObject(normalized.pricing)
    ? { ...normalized.pricing }
    : {};

  if (pricing.price === undefined && normalized.price !== undefined) {
    pricing.price = normalized.price;
  }
  if (pricing.oldPrice === undefined && normalized.oldPrice !== undefined) {
    pricing.oldPrice = normalized.oldPrice;
  }
  if (
    pricing.discountPercent === undefined &&
    normalized.discountPercent !== undefined
  ) {
    pricing.discountPercent = normalized.discountPercent;
  }
  if (
    pricing.taxPercent === undefined &&
    normalized.taxPercent !== undefined
  ) {
    pricing.taxPercent = normalized.taxPercent;
  }
  if (
    pricing.taxPercent === undefined &&
    normalized.gstPercent !== undefined
  ) {
    pricing.taxPercent = normalized.gstPercent;
  }
  if (pricing.currency === undefined && normalized.currency !== undefined) {
    pricing.currency = normalized.currency;
  }

  delete normalized.price;
  delete normalized.oldPrice;
  delete normalized.discountPercent;
  delete normalized.taxPercent;
  delete normalized.gstPercent;
  delete normalized.currency;

  normalized.pricing = pricing;

  return normalized;
};

/* =========================================================
   FLAT -> NESTED INVENTORY ALIASES
========================================================= */

const normalizeInventoryAliases = (body) => {
  const normalized = { ...body };

  const inventory = isPlainObject(normalized.inventory)
    ? { ...normalized.inventory }
    : {};

  if (inventory.stock === undefined && normalized.stockQuantity !== undefined) {
    inventory.stock = normalized.stockQuantity;
  }
  if (
    inventory.lowStockAlert === undefined &&
    normalized.lowStockAlert !== undefined
  ) {
    inventory.lowStockAlert = normalized.lowStockAlert;
  }
  if (
    inventory.minimumOrderQty === undefined &&
    normalized.minimumOrderQty !== undefined
  ) {
    inventory.minimumOrderQty = normalized.minimumOrderQty;
  }
  if (
    inventory.minimumOrderQty === undefined &&
    normalized.minOrderQty !== undefined
  ) {
    inventory.minimumOrderQty = normalized.minOrderQty;
  }
  if (inventory.unit === undefined && normalized.unit !== undefined) {
    inventory.unit = normalized.unit;
  }

  delete normalized.stockQuantity;
  delete normalized.lowStockAlert;
  delete normalized.minimumOrderQty;
  delete normalized.minOrderQty;
  delete normalized.unit;

  normalized.inventory = inventory;

  return normalized;
};

/* =========================================================
   FLAT -> details.*
========================================================= */

const normalizeDetailsAliases = (body) => {
  const normalized = { ...body };

  const details = isPlainObject(normalized.details)
    ? { ...normalized.details }
    : {};

  for (const field of DETAIL_FLAT_FIELDS) {
    if (details[field] === undefined && normalized[field] !== undefined) {
      details[field] = normalized[field];
    }
    delete normalized[field];
  }

  if (Object.keys(details).length > 0) {
    normalized.details = details;
  } else {
    delete normalized.details;
  }

  return normalized;
};

/* =========================================================
   FLATTEN NESTED -> FLAT FOR SERVICE LAYER
========================================================= */

const flattenNestedForService = (body) => {
  const flat = { ...body };

  if (isPlainObject(flat.pricing)) {
    const p = flat.pricing;

    if (p.price !== undefined) flat.price = p.price;
    if (p.oldPrice !== undefined) flat.oldPrice = p.oldPrice;
    if (p.discountPercent !== undefined) flat.discountPercent = p.discountPercent;
    if (p.taxPercent !== undefined) flat.taxPercent = p.taxPercent;
    if (p.currency !== undefined) flat.currency = p.currency;

    delete flat.pricing;
  }

  if (isPlainObject(flat.inventory)) {
    const i = flat.inventory;

    if (i.stock !== undefined) flat.stockQuantity = i.stock;
    if (i.lowStockAlert !== undefined) flat.lowStockAlert = i.lowStockAlert;
    if (i.minimumOrderQty !== undefined) flat.minimumOrderQty = i.minimumOrderQty;
    if (i.unit !== undefined) flat.unit = i.unit;

    delete flat.inventory;
  }

  if (isPlainObject(flat.dates)) {
    const d = flat.dates;

    if (d.manufacturingDate !== undefined) flat.manufacturingDate = d.manufacturingDate;
    if (d.expiryDate !== undefined) flat.expiryDate = d.expiryDate;

    delete flat.dates;
  }

  return flat;
};

/* =========================================================
   CATEGORY UUID
========================================================= */

const validateCategoryId = (value, field, errors, options = {}) => {
  const { required = false } = options;

  if (isMissing(value)) {
    if (required) {
      errors.push(
        createValidationError(field, `${field} is required.`, "REQUIRED_FIELD")
      );
    }
    return null;
  }

  if (typeof value !== "string") {
    errors.push(
      createValidationError(
        field,
        `${field} must be a string UUID.`,
        "INVALID_CATEGORY_ID_TYPE",
        { expected: "string", actual: typeof value }
      )
    );
    return null;
  }

  const normalized = value.trim();

  if (normalized.length !== UUID_LENGTH) {
    errors.push(
      createValidationError(
        field,
        `${field} must contain exactly 36 characters.`,
        "INVALID_CATEGORY_ID_LENGTH",
        { min: UUID_LENGTH, max: UUID_LENGTH }
      )
    );
    return null;
  }

  if (!isValidUUIDv4(normalized)) {
    errors.push(
      createValidationError(
        field,
        `${field} must be a valid UUID v4.`,
        "INVALID_CATEGORY_ID"
      )
    );
    return null;
  }

  return normalized.toLowerCase();
};

/* =========================================================
   PRODUCT TYPE (*)
========================================================= */

const validateProductType = (value, errors, options = {}) => {
  const { required = false } = options;

  if (isMissing(value)) {
    if (required) {
      errors.push(
        createValidationError(
          "productType",
          "productType is required.",
          "REQUIRED_FIELD"
        )
      );
    }
    return null;
  }

  if (typeof value !== "string") {
    errors.push(
      createValidationError(
        "productType",
        "productType must be a string.",
        "INVALID_PRODUCT_TYPE_TYPE",
        { expected: "string", actual: typeof value }
      )
    );
    return null;
  }

  const normalized = value.trim().toUpperCase();

  if (normalized.length < PRODUCT_LIMITS.productType.min) {
    errors.push(
      createValidationError(
        "productType",
        `productType must contain at least ${PRODUCT_LIMITS.productType.min} characters.`,
        "PRODUCT_TYPE_MIN_LENGTH",
        { min: PRODUCT_LIMITS.productType.min }
      )
    );
    return null;
  }

  if (normalized.length > PRODUCT_LIMITS.productType.max) {
    errors.push(
      createValidationError(
        "productType",
        `productType must not exceed ${PRODUCT_LIMITS.productType.max} characters.`,
        "PRODUCT_TYPE_MAX_LENGTH",
        { max: PRODUCT_LIMITS.productType.max }
      )
    );
    return null;
  }

  if (!/^[A-Z0-9_]+$/.test(normalized)) {
    errors.push(
      createValidationError(
        "productType",
        "productType contains invalid characters.",
        "INVALID_PRODUCT_TYPE_FORMAT"
      )
    );
    return null;
  }

  if (!PRODUCT_TYPES.has(normalized)) {
    errors.push(
      createValidationError(
        "productType",
        `productType must be one of: ${Array.from(PRODUCT_TYPES).join(", ")}.`,
        "INVALID_PRODUCT_TYPE",
        { allowed: Array.from(PRODUCT_TYPES) }
      )
    );
    return null;
  }

  return normalized;
};

/* =========================================================
   TAGS
========================================================= */

const validateTags = (value, errors) => {
  if (value === undefined || value === null) return undefined;

  if (!Array.isArray(value)) {
    errors.push(
      createValidationError(
        "tags",
        "tags must be an array.",
        "INVALID_TAGS_TYPE",
        { expected: "array", actual: typeof value }
      )
    );
    return undefined;
  }

  if (value.length > PRODUCT_LIMITS.tags.maxItems) {
    errors.push(
      createValidationError(
        "tags",
        `tags cannot contain more than ${PRODUCT_LIMITS.tags.maxItems} items.`,
        "MAX_ITEMS",
        { max: PRODUCT_LIMITS.tags.maxItems }
      )
    );
  }

  const normalizedTags = [];
  const seenTags = new Set();

  value.forEach((tag, index) => {
    const field = `tags[${index}]`;

    if (typeof tag !== "string") {
      errors.push(
        createValidationError(
          field,
          `${field} must be a string.`,
          "INVALID_TAG_TYPE",
          { expected: "string", actual: typeof tag }
        )
      );
      return;
    }

    const normalized = tag.trim();

    if (normalized.length === 0) {
      errors.push(
        createValidationError(field, `${field} cannot be empty.`, "EMPTY_TAG")
      );
      return;
    }

    if (containsControlCharacters(normalized)) {
      errors.push(
        createValidationError(
          field,
          `${field} contains invalid control characters.`,
          "TAG_CONTROL_CHARACTER"
        )
      );
      return;
    }

    if (normalized.length < PRODUCT_LIMITS.tag.min) {
      errors.push(
        createValidationError(
          field,
          `${field} must contain at least ${PRODUCT_LIMITS.tag.min} character.`,
          "TAG_MIN_LENGTH",
          { min: PRODUCT_LIMITS.tag.min }
        )
      );
    }

    if (normalized.length > PRODUCT_LIMITS.tag.max) {
      errors.push(
        createValidationError(
          field,
          `${field} must not exceed ${PRODUCT_LIMITS.tag.max} characters.`,
          "TAG_MAX_LENGTH",
          { max: PRODUCT_LIMITS.tag.max }
        )
      );
    }

    const duplicateKey = normalized.toLowerCase();

    if (seenTags.has(duplicateKey)) {
      errors.push(
        createValidationError(
          field,
          `Duplicate tag "${normalized}" is not allowed.`,
          "DUPLICATE_TAG"
        )
      );
    }

    seenTags.add(duplicateKey);
    normalizedTags.push(normalized);
  });

  return normalizedTags;
};

/* =========================================================
   STRICT DATE VALIDATION
========================================================= */

const validateDateString = (value, field, errors) => {
  if (value === undefined || value === null) return null;

  if (typeof value !== "string") {
    errors.push(
      createValidationError(
        field,
        `${field} must be a date string.`,
        "INVALID_DATE_TYPE",
        { expected: "string", actual: typeof value }
      )
    );
    return null;
  }

  const normalized = value.trim();

  if (normalized.length === 0) {
    errors.push(
      createValidationError(field, `${field} cannot be empty.`, "EMPTY_DATE")
    );
    return null;
  }

  if (normalized.length !== PRODUCT_LIMITS.date.max) {
    errors.push(
      createValidationError(
        field,
        `${field} must use exactly YYYY-MM-DD format.`,
        "INVALID_DATE_LENGTH",
        { expectedLength: PRODUCT_LIMITS.date.max }
      )
    );
    return null;
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized)) {
    errors.push(
      createValidationError(
        field,
        `${field} must use YYYY-MM-DD format.`,
        "INVALID_DATE_FORMAT"
      )
    );
    return null;
  }

  const [yearString, monthString, dayString] = normalized.split("-");

  const year = Number(yearString);
  const month = Number(monthString);
  const day = Number(dayString);

  const date = new Date(Date.UTC(year, month - 1, day));

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    errors.push(
      createValidationError(
        field,
        `${field} must be a valid calendar date.`,
        "INVALID_DATE"
      )
    );
    return null;
  }

  return { value: normalized, time: date.getTime() };
};

/* =========================================================
   WARRANTY
========================================================= */

const validateWarranty = (value, errors) => {
  if (value === undefined || value === null) return undefined;

  if (typeof value === "boolean") return value;
  if (isPlainObject(value)) return value;

  errors.push(
    createValidationError(
      "warranty",
      "warranty must be a boolean or a plain object.",
      "INVALID_WARRANTY",
      { expected: "boolean | object", actual: typeof value }
    )
  );

  return null;
};

/* =========================================================
   NUTRITION (OBJECT)
========================================================= */

const validateNutritionObject = (value, errors) => {
  if (value === undefined || value === null) return undefined;

  if (!isPlainObject(value)) {
    errors.push(
      createValidationError(
        "nutrition",
        "nutrition must be a plain object.",
        "INVALID_NUTRITION_OBJECT",
        { expected: "object", actual: typeof value }
      )
    );
    return undefined;
  }

  return value;
};

/* =========================================================
   DETAILS (PLAIN OBJECT)
========================================================= */

const validateDetails = (value, errors) => {
  if (value === undefined || value === null) return undefined;

  if (!isPlainObject(value)) {
    errors.push(
      createValidationError(
        "details",
        "details must be a plain object.",
        "INVALID_DETAILS_TYPE",
        {
          expected: "object",
          actual: Array.isArray(value) ? "array" : typeof value,
        }
      )
    );
    return undefined;
  }

  const keys = Object.keys(value);

  if (keys.length > PRODUCT_LIMITS.details.maxFields) {
    errors.push(
      createValidationError(
        "details",
        `details cannot contain more than ${PRODUCT_LIMITS.details.maxFields} fields.`,
        "MAX_FIELDS",
        { max: PRODUCT_LIMITS.details.maxFields }
      )
    );
  }

  errors.push(
    ...validateNestedFields(
      value,
      "details",
      ALLOWED_DETAILS_FIELDS,
      PROTECTED_DETAILS_FIELDS
    )
  );

  return value;
};

/* =========================================================
   USAGE STEPS (ARRAY)
========================================================= */

const validateUsageSteps = (value, errors) => {
  if (value === undefined || value === null) return undefined;

  if (!Array.isArray(value)) {
    errors.push(
      createValidationError(
        "usageSteps",
        "usageSteps must be an array.",
        "INVALID_USAGE_STEPS_TYPE",
        { expected: "array", actual: typeof value }
      )
    );
    return undefined;
  }

  if (value.length > PRODUCT_LIMITS.usageSteps.maxItems) {
    errors.push(
      createValidationError(
        "usageSteps",
        `usageSteps cannot contain more than ${PRODUCT_LIMITS.usageSteps.maxItems} items.`,
        "MAX_ITEMS",
        { max: PRODUCT_LIMITS.usageSteps.maxItems }
      )
    );
  }

  value.forEach((item, index) => {
    if (!isPlainObject(item)) {
      errors.push(
        createValidationError(
          `usageSteps[${index}]`,
          `usageSteps[${index}] must be a plain object.`,
          "INVALID_CHILD_OBJECT"
        )
      );
    }
  });

  return value;
};

/* =========================================================
   MINIMUM ORDER QTY ALIAS
========================================================= */

const normalizeMinimumOrderQtyAlias = (inventory, errors) => {
  const hasCanonical = Object.prototype.hasOwnProperty.call(
    inventory,
    "minimumOrderQty"
  );
  const hasAlias = Object.prototype.hasOwnProperty.call(
    inventory,
    "minOrderQty"
  );

  if (hasCanonical && hasAlias) {
    const canonical = inventory.minimumOrderQty;
    const alias = inventory.minOrderQty;

    if (canonical !== alias) {
      errors.push(
        createValidationError(
          "inventory.minimumOrderQty",
          "minimumOrderQty and minOrderQty cannot contain different values.",
          "CONFLICTING_MIN_ORDER_QTY_ALIASES"
        )
      );
      return;
    }

    delete inventory.minOrderQty;
    return;
  }

  if (!hasCanonical && hasAlias) {
    inventory.minimumOrderQty = inventory.minOrderQty;
    delete inventory.minOrderQty;
  }
};

/* =========================================================
   CHILD ARRAY STRUCTURE
========================================================= */

const validateChildArray = (value, field, maxItems, errors, options = {}) => {
  const { required = false, allowEmpty = true } = options;

  if (value === undefined || value === null) {
    if (required) {
      errors.push(
        createValidationError(field, `${field} is required.`, "REQUIRED_FIELD")
      );
    }
    return undefined;
  }

  if (!Array.isArray(value)) {
    errors.push(
      createValidationError(
        field,
        `${field} must be an array.`,
        "INVALID_ARRAY_TYPE",
        { expected: "array", actual: typeof value }
      )
    );
    return undefined;
  }

  if (!allowEmpty && value.length === 0) {
    errors.push(
      createValidationError(field, `${field} cannot be empty.`, "EMPTY_ARRAY")
    );
  }

  if (maxItems !== undefined && value.length > maxItems) {
    errors.push(
      createValidationError(
        field,
        `${field} cannot contain more than ${maxItems} items.`,
        "MAX_ITEMS",
        { max: maxItems }
      )
    );
  }

  value.forEach((item, index) => {
    if (!isPlainObject(item)) {
      errors.push(
        createValidationError(
          `${field}[${index}]`,
          `${field}[${index}] must be a plain object.`,
          "INVALID_CHILD_OBJECT"
        )
      );
    }
  });

  return value;
};

/* =========================================================
   OBJECT-OR-BOOLEAN SECTION VALIDATOR
========================================================= */

const validateObjectOrBooleanSection = (value, field, errors) => {
  if (value === undefined || value === null) return undefined;

  if (typeof value === "boolean") return value;
  if (isPlainObject(value)) return value;

  errors.push(
    createValidationError(
      field,
      `${field} must be a plain object or a boolean.`,
      `INVALID_${field.toUpperCase()}`,
      { expected: "object | boolean", actual: typeof value }
    )
  );

  return undefined;
};

/* =========================================================
   VALIDATE PRODUCT BODY
========================================================= */

const validateProductBody = (body, options = {}) => {
  const { isUpdate = false, submit = false } = options;

  const errors = [];

  let normalized = normalizeCategoryFields(body);
  normalized = normalizeDateAliases(normalized);
  normalized = normalizePricingAliases(normalized);
  normalized = normalizeInventoryAliases(normalized);
  normalized = normalizeDetailsAliases(normalized);

  errors.push(...validateTopLevelFields(normalized));

  /* NAME */
  if (!isUpdate || normalized.name !== undefined) {
    normalized.name = validateString(
      normalized.name,
      "name",
      PRODUCT_LIMITS.name,
      errors,
      { required: !isUpdate }
    );
  }

  /* PRODUCT TYPE */
  if (!isUpdate || normalized.productType !== undefined) {
    normalized.productType = validateProductType(
      normalized.productType,
      errors,
      { required: !isUpdate || submit }
    );
  }

  /* CATEGORY */
  if (!isUpdate || normalized.categoryId !== undefined) {
    normalized.categoryId = validateCategoryId(
      normalized.categoryId,
      "categoryId",
      errors,
      { required: !isUpdate }
    );
  }

  /* SUBCATEGORY */
  if (
    normalized.subcategoryId !== undefined &&
    normalized.subcategoryId !== null
  ) {
    normalized.subcategoryId = validateCategoryId(
      normalized.subcategoryId,
      "subcategoryId",
      errors
    );
  }

  /* SUB-SUBCATEGORY */
  if (
    normalized.subSubcategoryId !== undefined &&
    normalized.subSubcategoryId !== null
  ) {
    normalized.subSubcategoryId = validateCategoryId(
      normalized.subSubcategoryId,
      "subSubcategoryId",
      errors
    );
  }

  /* SKU */
  if (normalized.sku !== undefined && normalized.sku !== null) {
    normalized.sku = validateString(
      normalized.sku,
      "sku",
      PRODUCT_LIMITS.sku,
      errors
    );

    if (normalized.sku) {
      normalized.sku = normalized.sku.toUpperCase();

      if (!/^[A-Z0-9_-]+$/.test(normalized.sku)) {
        errors.push(
          createValidationError(
            "sku",
            "sku may contain only letters, numbers, hyphens and underscores.",
            "INVALID_SKU"
          )
        );
      }
    }
  }

  /* BRAND */
  if (normalized.brand !== undefined && normalized.brand !== null) {
    normalized.brand = validateString(
      normalized.brand,
      "brand",
      PRODUCT_LIMITS.brand,
      errors
    );
  }

  /* MANUFACTURER */
  if (
    normalized.manufacturer !== undefined &&
    normalized.manufacturer !== null
  ) {
    normalized.manufacturer = validateString(
      normalized.manufacturer,
      "manufacturer",
      PRODUCT_LIMITS.manufacturer,
      errors
    );
  }

  /* COUNTRY OF ORIGIN */
  if (
    normalized.countryOfOrigin !== undefined &&
    normalized.countryOfOrigin !== null
  ) {
    normalized.countryOfOrigin = validateString(
      normalized.countryOfOrigin,
      "countryOfOrigin",
      PRODUCT_LIMITS.countryOfOrigin,
      errors
    );
  }

  /* BADGE */
  if (normalized.badge !== undefined && normalized.badge !== null) {
    normalized.badge = validateString(
      normalized.badge,
      "badge",
      PRODUCT_LIMITS.badge,
      errors
    );
  }

  /* SHORT DESCRIPTION */
  if (
    normalized.shortDescription !== undefined &&
    normalized.shortDescription !== null
  ) {
    normalized.shortDescription = validateString(
      normalized.shortDescription,
      "shortDescription",
      PRODUCT_LIMITS.shortDescription,
      errors
    );
  }

  /* BATCH NUMBER */
  if (
    normalized.batchNumber !== undefined &&
    normalized.batchNumber !== null
  ) {
    normalized.batchNumber = validateString(
      normalized.batchNumber,
      "batchNumber",
      PRODUCT_LIMITS.batchNumber,
      errors
    );
  }

  /* FSSAI LICENSE */
  if (
    normalized.fssaiLicenseNumber !== undefined &&
    normalized.fssaiLicenseNumber !== null
  ) {
    normalized.fssaiLicenseNumber = validateString(
      normalized.fssaiLicenseNumber,
      "fssaiLicenseNumber",
      PRODUCT_LIMITS.fssaiLicenseNumber,
      errors
    );

    if (normalized.fssaiLicenseNumber) {
      normalized.fssaiLicenseNumber =
        normalized.fssaiLicenseNumber.toUpperCase();

      if (!/^[A-Z0-9./_-]+$/.test(normalized.fssaiLicenseNumber)) {
        errors.push(
          createValidationError(
            "fssaiLicenseNumber",
            "fssaiLicenseNumber contains invalid characters.",
            "INVALID_FSSAI_LICENSE"
          )
        );
      }
    }
  }

  /* WARRANTY */
  if (normalized.warranty !== undefined) {
    normalized.warranty = validateWarranty(normalized.warranty, errors);
  }

  /* PRICING */
  if (normalized.pricing !== undefined && !isPlainObject(normalized.pricing)) {
    errors.push(
      createValidationError(
        "pricing",
        "pricing must be a plain object.",
        "INVALID_PRICING_OBJECT"
      )
    );
  }

  const pricing = isPlainObject(normalized.pricing)
    ? { ...normalized.pricing }
    : {};

  errors.push(
    ...validateNestedFields(
      pricing,
      "pricing",
      ALLOWED_PRICING_FIELDS,
      PROTECTED_PRICING_FIELDS
    )
  );

  /* PRICE */
  if (!isUpdate || pricing.price !== undefined) {
    pricing.price = validateNumber(
      pricing.price,
      "pricing.price",
      PRODUCT_LIMITS.price,
      errors,
      { required: !isUpdate }
    );
  }

  /* OLD PRICE */
  if (pricing.oldPrice !== undefined && pricing.oldPrice !== null) {
    pricing.oldPrice = validateNumber(
      pricing.oldPrice,
      "pricing.oldPrice",
      PRODUCT_LIMITS.oldPrice,
      errors
    );
  }

  /* DISCOUNT */
  if (
    pricing.discountPercent !== undefined &&
    pricing.discountPercent !== null
  ) {
    pricing.discountPercent = validateNumber(
      pricing.discountPercent,
      "pricing.discountPercent",
      PRODUCT_LIMITS.discountPercent,
      errors
    );
  }

  /* TAX */
  if (pricing.taxPercent !== undefined && pricing.taxPercent !== null) {
    pricing.taxPercent = validateNumber(
      pricing.taxPercent,
      "pricing.taxPercent",
      PRODUCT_LIMITS.taxPercent,
      errors
    );
  }

  /* GST -> TAX */
  if (pricing.gstPercent !== undefined) {
    const gst = validateNumber(
      pricing.gstPercent,
      "pricing.gstPercent",
      PRODUCT_LIMITS.taxPercent,
      errors
    );

    if (pricing.taxPercent === undefined && isStrictNumber(gst)) {
      pricing.taxPercent = gst;
    }

    delete pricing.gstPercent;
  }

  /* CURRENCY */
  if (pricing.currency !== undefined && pricing.currency !== null) {
    pricing.currency = validateString(
      pricing.currency,
      "pricing.currency",
      PRODUCT_LIMITS.currency,
      errors
    );

    if (pricing.currency) {
      pricing.currency = pricing.currency.toUpperCase();

      if (!/^[A-Z0-9]+$/.test(pricing.currency)) {
        errors.push(
          createValidationError(
            "pricing.currency",
            "currency may contain only letters and numbers.",
            "INVALID_CURRENCY"
          )
        );
      }
    }
  }

  /* CROSS-FIELD PRICE */
  if (isStrictNumber(pricing.price) && isStrictNumber(pricing.oldPrice)) {
    if (pricing.oldPrice < pricing.price) {
      errors.push(
        createValidationError(
          "pricing.oldPrice",
          "Old price cannot be lower than current price.",
          "INVALID_PRICE_RELATION"
        )
      );
    }
  }

  /* DISCOUNT CONSISTENCY */
  if (
    isStrictNumber(pricing.price) &&
    isStrictNumber(pricing.oldPrice) &&
    isStrictNumber(pricing.discountPercent) &&
    pricing.oldPrice > 0
  ) {
    const calculated =
      ((pricing.oldPrice - pricing.price) / pricing.oldPrice) * 100;

    if (Math.abs(calculated - pricing.discountPercent) > 0.5) {
      errors.push(
        createValidationError(
          "pricing.discountPercent",
          "discountPercent does not match oldPrice and price.",
          "DISCOUNT_MISMATCH"
        )
      );
    }
  }

  if (
    isStrictNumber(pricing.discountPercent) &&
    pricing.discountPercent > 0 &&
    !isStrictNumber(pricing.oldPrice)
  ) {
    errors.push(
      createValidationError(
        "pricing.discountPercent",
        "oldPrice is required when discountPercent is greater than 0.",
        "OLD_PRICE_REQUIRED_FOR_DISCOUNT"
      )
    );
  }

  normalized.pricing = pricing;

  /* INVENTORY */
  if (
    normalized.inventory !== undefined &&
    !isPlainObject(normalized.inventory)
  ) {
    errors.push(
      createValidationError(
        "inventory",
        "inventory must be a plain object.",
        "INVALID_INVENTORY_OBJECT"
      )
    );
  }

  const inventory = isPlainObject(normalized.inventory)
    ? { ...normalized.inventory }
    : {};

  errors.push(
    ...validateNestedFields(
      inventory,
      "inventory",
      ALLOWED_INVENTORY_FIELDS,
      PROTECTED_INVENTORY_FIELDS
    )
  );

  normalizeMinimumOrderQtyAlias(inventory, errors);

  if (!isUpdate || inventory.stock !== undefined) {
    inventory.stock = validateNumber(
      inventory.stock,
      "inventory.stock",
      PRODUCT_LIMITS.stock,
      errors,
      { required: !isUpdate, integer: true }
    );
  }

  if (inventory.lowStockAlert !== undefined && inventory.lowStockAlert !== null) {
    inventory.lowStockAlert = validateNumber(
      inventory.lowStockAlert,
      "inventory.lowStockAlert",
      PRODUCT_LIMITS.lowStockAlert,
      errors,
      { integer: true }
    );
  }

  if (!isUpdate && inventory.lowStockAlert === undefined) {
    inventory.lowStockAlert = DEFAULT_LOW_STOCK_ALERT;
  }

  if (
    isStrictInteger(inventory.stock) &&
    isStrictInteger(inventory.lowStockAlert) &&
    inventory.lowStockAlert > inventory.stock
  ) {
    errors.push(
      createValidationError(
        "inventory.lowStockAlert",
        "lowStockAlert cannot be greater than stock.",
        "INVALID_LOW_STOCK_ALERT"
      )
    );
  }

  /* UNIT */
  if (isMissing(inventory.unit)) {
    if (submit) {
      errors.push(
        createValidationError(
          "inventory.unit",
          "inventory.unit is required when submitting a product.",
          "REQUIRED_ON_SUBMIT"
        )
      );
    } else if (!isUpdate) {
      inventory.unit = DEFAULT_UNIT;
    }
  } else if (typeof inventory.unit !== "string") {
    errors.push(
      createValidationError(
        "inventory.unit",
        "inventory.unit must be a string.",
        "INVALID_UNIT_TYPE",
        { expected: "string", actual: typeof inventory.unit }
      )
    );
  } else {
    const unit = inventory.unit.trim().toUpperCase();

    if (containsControlCharacters(unit)) {
      errors.push(
        createValidationError(
          "inventory.unit",
          "inventory.unit contains invalid control characters.",
          "UNIT_CONTROL_CHARACTER"
        )
      );
    }

    if (unit.length < PRODUCT_LIMITS.unit.min) {
      errors.push(
        createValidationError(
          "inventory.unit",
          `inventory.unit must contain at least ${PRODUCT_LIMITS.unit.min} character.`,
          "UNIT_MIN_LENGTH"
        )
      );
    }

    if (unit.length > PRODUCT_LIMITS.unit.max) {
      errors.push(
        createValidationError(
          "inventory.unit",
          `inventory.unit must not exceed ${PRODUCT_LIMITS.unit.max} characters.`,
          "UNIT_MAX_LENGTH"
        )
      );
    }

    if (!/^[A-Z0-9][A-Z0-9 ._/-]*$/.test(unit)) {
      errors.push(
        createValidationError(
          "inventory.unit",
          "inventory.unit contains invalid characters.",
          "INVALID_UNIT_CHARACTERS"
        )
      );
    }

    inventory.unit = unit;
  }

  /* MINIMUM ORDER QTY */
  if (
    inventory.minimumOrderQty !== undefined &&
    inventory.minimumOrderQty !== null
  ) {
    inventory.minimumOrderQty = validateNumber(
      inventory.minimumOrderQty,
      "inventory.minimumOrderQty",
      PRODUCT_LIMITS.minimumOrderQty,
      errors,
      { integer: true }
    );
  } else if (!isUpdate) {
    inventory.minimumOrderQty = DEFAULT_MINIMUM_ORDER_QTY;
  }

  if (
    isStrictInteger(inventory.stock) &&
    isStrictInteger(inventory.minimumOrderQty) &&
    inventory.minimumOrderQty > inventory.stock
  ) {
    errors.push(
      createValidationError(
        "inventory.minimumOrderQty",
        "minimumOrderQty cannot be greater than available stock.",
        "INVALID_MINIMUM_ORDER_QTY"
      )
    );
  }

  normalized.inventory = inventory;

  /* TAGS */
  if (normalized.tags !== undefined) {
    normalized.tags = validateTags(normalized.tags, errors);
  }

  /* DATES */
  if (normalized.dates !== undefined && !isPlainObject(normalized.dates)) {
    errors.push(
      createValidationError(
        "dates",
        "dates must be a plain object.",
        "INVALID_DATES_OBJECT"
      )
    );
  }

  const dates = isPlainObject(normalized.dates) ? { ...normalized.dates } : {};

  errors.push(
    ...validateNestedFields(
      dates,
      "dates",
      ALLOWED_DATES_FIELDS,
      PROTECTED_DATES_FIELDS
    )
  );

  const manufacturing = validateDateString(
    dates.manufacturingDate,
    "dates.manufacturingDate",
    errors
  );

  const expiry = validateDateString(
    dates.expiryDate,
    "dates.expiryDate",
    errors
  );

  const returnUntil = validateDateString(
    normalized.returnUntil,
    "returnUntil",
    errors
  );

  if (returnUntil) {
    normalized.returnUntil = returnUntil.value;
  }

  if (manufacturing && expiry && expiry.time < manufacturing.time) {
    errors.push(
      createValidationError(
        "dates.expiryDate",
        "expiryDate cannot be before manufacturingDate.",
        "INVALID_DATE_RANGE"
      )
    );
  }

  if (manufacturing && returnUntil && returnUntil.time < manufacturing.time) {
    errors.push(
      createValidationError(
        "returnUntil",
        "returnUntil cannot be before manufacturingDate.",
        "INVALID_RETURN_UNTIL_DATE"
      )
    );
  }

  if (returnUntil && expiry && returnUntil.time > expiry.time) {
    errors.push(
      createValidationError(
        "returnUntil",
        "returnUntil cannot be after expiryDate.",
        "INVALID_RETURN_UNTIL_DATE_RANGE"
      )
    );
  }

  if (manufacturing) dates.manufacturingDate = manufacturing.value;
  if (expiry) dates.expiryDate = expiry.value;

  normalized.dates = dates;

  /* DESCRIPTION */
  if (submit && isMissing(normalized.description)) {
    errors.push(
      createValidationError(
        "description",
        "description is required when submitting a product.",
        "DESCRIPTION_REQUIRED_ON_SUBMIT"
      )
    );
  }

  if (
    normalized.description !== undefined &&
    normalized.description !== null
  ) {
    normalized.description = validateString(
      normalized.description,
      "description",
      PRODUCT_LIMITS.description,
      errors
    );
  }

  /* CHILD ARRAYS */
  if (normalized.variants !== undefined) {
    normalized.variants = validateChildArray(
      normalized.variants,
      "variants",
      CHILD_ARRAY_LIMITS.variants,
      errors
    );
  }

  if (normalized.media !== undefined) {
    normalized.media = validateChildArray(
      normalized.media,
      "media",
      CHILD_ARRAY_LIMITS.media,
      errors
    );
  }

  if (normalized.specifications !== undefined) {
    normalized.specifications = validateChildArray(
      normalized.specifications,
      "specifications",
      CHILD_ARRAY_LIMITS.specifications,
      errors
    );
  }

  if (normalized.nutrition !== undefined) {
    normalized.nutrition = validateNutritionObject(normalized.nutrition, errors);
  }

  if (normalized.usageSteps !== undefined) {
    normalized.usageSteps = validateUsageSteps(normalized.usageSteps, errors);
  }

  if (normalized.details !== undefined) {
    normalized.details = validateDetails(normalized.details, errors);
  }

  const passThroughObjectSections = [
    "shipping",
    "offer",
    "coupon",
    "reward",
    "returnPolicy",
    "compliance",
  ];

  for (const section of passThroughObjectSections) {
    if (normalized[section] !== undefined && normalized[section] !== null) {
      if (!isPlainObject(normalized[section])) {
        errors.push(
          createValidationError(
            section,
            `${section} must be a plain object.`,
            `INVALID_${section.toUpperCase()}_OBJECT`
          )
        );
      }
    }
  }

  /* SUBMIT REQUIRED FIELDS */
  if (submit) {
    if (isMissing(normalized.name)) {
      errors.push(
        createValidationError(
          "name",
          "name is required when submitting a product.",
          "REQUIRED_ON_SUBMIT"
        )
      );
    }

    if (isMissing(normalized.productType)) {
      errors.push(
        createValidationError(
          "productType",
          "productType is required when submitting a product.",
          "REQUIRED_ON_SUBMIT"
        )
      );
    }

    if (isMissing(normalized.categoryId)) {
      errors.push(
        createValidationError(
          "categoryId",
          "categoryId is required when submitting a product.",
          "REQUIRED_ON_SUBMIT"
        )
      );
    }

    if (isMissing(pricing.price)) {
      errors.push(
        createValidationError(
          "pricing.price",
          "pricing.price is required when submitting a product.",
          "REQUIRED_ON_SUBMIT"
        )
      );
    }

    if (isMissing(inventory.stock)) {
      errors.push(
        createValidationError(
          "inventory.stock",
          "inventory.stock is required when submitting a product.",
          "REQUIRED_ON_SUBMIT"
        )
      );
    }

    if (isMissing(inventory.unit)) {
      errors.push(
        createValidationError(
          "inventory.unit",
          "inventory.unit is required when submitting a product.",
          "REQUIRED_ON_SUBMIT"
        )
      );
    }
  }

  /* REMOVE CLIENT-CONTROLLED FIELDS */
  delete normalized.seller;
  delete normalized.sellerId;
  delete normalized.sellerInfo;

  delete normalized.createdBy;
  delete normalized.updatedBy;

  delete normalized.id;
  delete normalized.productId;

  delete normalized.status;

  delete normalized.submit;

  return {
    valid: errors.length === 0,
    errors,
    body: normalized,
  };
};

/* =========================================================
   SANITIZE CREATE / UPDATE BODY
========================================================= */

const sanitizeProductBody = (body) => {
  const normalized = normalizeCategoryFields(body);
  const sanitized = { ...normalized };

  delete sanitized.id;
  delete sanitized.productId;
  delete sanitized.sellerId;
  delete sanitized.seller;
  delete sanitized.sellerInfo;
  delete sanitized.createdBy;
  delete sanitized.updatedBy;
  delete sanitized.createdAt;
  delete sanitized.updatedAt;
  delete sanitized.deletedAt;

  delete sanitized.status;

  delete sanitized.category;
  delete sanitized.category_id;
  delete sanitized.subcategory;
  delete sanitized.subcategory_id;
  delete sanitized.subSubcategory;
  delete sanitized.sub_subcategory_id;

  delete sanitized.submit;

  return flattenNestedForService(sanitized);
};

/* =========================================================
   VALIDATE + PREPARE PRODUCT BODY
========================================================= */

const validateAndPrepareProductBody = (req, res, options = {}) => {
  const body = validateBody(req, res);

  if (!body) return null;

  const validation = validateProductBody(body, options);

  if (!validation.valid) {
    res.status(422).json({
      success: false,
      message: "Product validation failed.",
      code: "PRODUCT_VALIDATION_ERROR",
      errors: validation.errors,
    });

    return null;
  }

  return sanitizeProductBody(validation.body);
};

/* =========================================================
   PARSE SUBMIT FLAG
========================================================= */

const parseSubmitFlag = (req, res) => {
  const queryValue = req.query?.submit;
  const bodyValue = req.body?.submit;

  const value =
    queryValue !== undefined
      ? queryValue
      : bodyValue !== undefined
      ? bodyValue
      : false;

  if (value === true || value === "true") return true;
  if (value === false || value === "false") return false;

  res.status(400).json({
    success: false,
    message: "submit must be either true or false.",
    code: "INVALID_SUBMIT_VALUE",
  });

  return null;
};

/* =========================================================
   LIST QUERY VALIDATION
========================================================= */

const validateListQuery = (req, res) => {
  const query = { ...(req.query || {}) };

  for (const key of Object.keys(query)) {
    if (!ALLOWED_LIST_QUERY_FIELDS.has(key)) {
      res.status(400).json({
        success: false,
        message: `Unsupported query parameter: ${key}.`,
        code: "INVALID_QUERY_PARAMETER",
        field: key,
      });
      return null;
    }
  }

  if (query.status !== undefined) {
    if (typeof query.status !== "string") {
      res.status(422).json({
        success: false,
        message: "status must be a string.",
        code: "INVALID_PRODUCT_STATUS",
      });
      return null;
    }

    const status = query.status.trim().toUpperCase();

    if (!PRODUCT_STATUSES.has(status)) {
      res.status(422).json({
        success: false,
        message:
          "Invalid product status. Allowed values: DRAFT, PENDING, ACTIVE, INACTIVE, REJECTED.",
        code: "INVALID_PRODUCT_STATUS",
      });
      return null;
    }

    query.status = status;
  }

  const uuidFields = ["categoryId", "subcategoryId", "subSubcategoryId"];

  for (const field of uuidFields) {
    if (query[field] !== undefined) {
      if (
        typeof query[field] !== "string" ||
        query[field].trim().length !== UUID_LENGTH ||
        !isValidUUIDv4(query[field].trim())
      ) {
        res.status(422).json({
          success: false,
          message: `${field} must be a valid UUID v4.`,
          code: "INVALID_CATEGORY_ID",
          field,
        });
        return null;
      }

      query[field] = query[field].trim().toLowerCase();
    }
  }

  if (query.search !== undefined) {
    if (typeof query.search !== "string") {
      res.status(422).json({
        success: false,
        message: "search must be a string.",
        code: "INVALID_SEARCH",
      });
      return null;
    }

    query.search = query.search.trim();

    if (query.search.length > MAX_SEARCH_LENGTH) {
      res.status(422).json({
        success: false,
        message: `search cannot exceed ${MAX_SEARCH_LENGTH} characters.`,
        code: "SEARCH_TOO_LONG",
        max: MAX_SEARCH_LENGTH,
      });
      return null;
    }

    if (containsControlCharacters(query.search)) {
      res.status(422).json({
        success: false,
        message: "search contains invalid control characters.",
        code: "INVALID_SEARCH",
      });
      return null;
    }
  }

  if (query.page !== undefined) {
    if (typeof query.page !== "string" || !/^\d+$/.test(query.page)) {
      res.status(422).json({
        success: false,
        message: "page must be a positive integer.",
        code: "INVALID_PAGE",
      });
      return null;
    }

    const page = Number(query.page);

    if (!Number.isSafeInteger(page) || page < 1 || page > MAX_PAGE) {
      res.status(422).json({
        success: false,
        message: `page must be between 1 and ${MAX_PAGE}.`,
        code: "INVALID_PAGE",
        min: 1,
        max: MAX_PAGE,
      });
      return null;
    }

    query.page = page;
  }

  if (query.limit !== undefined) {
    if (typeof query.limit !== "string" || !/^\d+$/.test(query.limit)) {
      res.status(422).json({
        success: false,
        message: "limit must be a positive integer.",
        code: "INVALID_LIMIT",
      });
      return null;
    }

    const limit = Number(query.limit);

    if (!Number.isSafeInteger(limit) || limit < 1 || limit > MAX_LIMIT) {
      res.status(422).json({
        success: false,
        message: `limit must be between 1 and ${MAX_LIMIT}.`,
        code: "INVALID_LIMIT",
        min: 1,
        max: MAX_LIMIT,
      });
      return null;
    }

    query.limit = limit;
  }

  if (query.sortOrder !== undefined) {
    if (typeof query.sortOrder !== "string") {
      res.status(422).json({
        success: false,
        message: "sortOrder must be a string.",
        code: "INVALID_SORT_ORDER",
      });
      return null;
    }

    const sortOrder = query.sortOrder.trim().toUpperCase();

    if (sortOrder !== "ASC" && sortOrder !== "DESC") {
      res.status(422).json({
        success: false,
        message: "sortOrder must be ASC or DESC.",
        code: "INVALID_SORT_ORDER",
      });
      return null;
    }

    query.sortOrder = sortOrder;
  }

  if (query.sortBy !== undefined) {
    if (typeof query.sortBy !== "string") {
      res.status(422).json({
        success: false,
        message: "sortBy must be a string.",
        code: "INVALID_SORT_FIELD",
      });
      return null;
    }

    const sortBy = query.sortBy.trim();

    if (!ALLOWED_SORT_FIELDS.has(sortBy)) {
      res.status(422).json({
        success: false,
        message: "Invalid sort field.",
        code: "INVALID_SORT_FIELD",
      });
      return null;
    }

    query.sortBy = sortBy;
  }

  return query;
};

/* =========================================================
   ERROR HANDLER
========================================================= */

const handleError = (res, error) => {
  console.error("[SJR CROWNIA] Product Controller Error:", error);

  /* ✅ Prevent "headers already sent" cascades from hanging the request */
  if (res.headersSent) {
    try {
      return res.end();
    } catch {
      return undefined;
    }
  }

  const isServiceError =
    error?.name === "ProductServiceError" ||
    error?.name === "ProductValidationServiceError";

  if (isServiceError) {
    const status =
      Number.isInteger(error.statusCode) &&
      error.statusCode >= 400 &&
      error.statusCode <= 599
        ? error.statusCode
        : 400;

    return res.status(status).json({
      success: false,
      message: error.message || "Product service error.",
      code: error.code || "PRODUCT_SERVICE_ERROR",
      ...(error.details !== undefined ? { details: error.details } : {}),
      ...(error.errors !== undefined && error.errors !== error.details
        ? { errors: error.errors }
        : {}),
    });
  }

  if (error?.name === "SequelizeValidationError") {
    return res.status(422).json({
      success: false,
      message: "Product validation failed.",
      code: "PRODUCT_VALIDATION_ERROR",
      errors: Array.isArray(error.errors)
        ? error.errors.map((item) => ({
            field: item.path,
            message: item.message,
            value: item.value,
            validatorKey: item.validatorKey,
          }))
        : [],
    });
  }

  if (error?.name === "SequelizeUniqueConstraintError") {
    return res.status(409).json({
      success: false,
      message: "A product with the provided unique value already exists.",
      code: "PRODUCT_UNIQUE_CONSTRAINT_ERROR",
      errors: Array.isArray(error.errors)
        ? error.errors.map((item) => ({
            field: item.path,
            message: item.message,
          }))
        : [],
    });
  }

  if (error?.name === "SequelizeForeignKeyConstraintError") {
    return res.status(422).json({
      success: false,
      message: "One or more referenced records are invalid.",
      code: "PRODUCT_FOREIGN_KEY_ERROR",
    });
  }

  if (error?.name === "SequelizeDatabaseError") {
    return res.status(500).json({
      success: false,
      message: "A database error occurred while processing the product.",
      code: "PRODUCT_DATABASE_ERROR",
    });
  }

  const status =
    Number.isInteger(error?.statusCode) &&
    error.statusCode >= 400 &&
    error.statusCode <= 599
      ? error.statusCode
      : Number.isInteger(error?.status) &&
        error.status >= 400 &&
        error.status <= 599
      ? error.status
      : 500;

  const response = {
    success: false,
    message: error?.message || "Something went wrong.",
    code: error?.code || "PRODUCT_ERROR",
  };

  if (error?.details !== undefined) {
    response.details = error.details;
  }

  return res.status(status).json(response);
};

/* =========================================================
   CREATE PRODUCT
========================================================= */

exports.createProduct = async (req, res) => {
  try {
    const sellerId = requireSeller(req, res);
    if (!sellerId) return;

    const submit = parseSubmitFlag(req, res);
    if (submit === null) return;

    const productData = validateAndPrepareProductBody(req, res, {
      isUpdate: false,
      submit,
    });
    if (!productData) return;

    const product = await createProductService({
      sellerId,
      body: productData,
      draft: !submit,
    });

    return res.status(201).json({
      success: true,
      message: submit
        ? "Product created and submitted successfully."
        : "Product draft created successfully.",
      code: submit ? "PRODUCT_CREATED" : "PRODUCT_DRAFT_CREATED",
      data: { product },
    });
  } catch (error) {
    return handleError(res, error);
  }
};

/* =========================================================
   BULK CREATE PRODUCTS
========================================================= */

exports.createProductsBulk = async (req, res) => {
  try {
    const sellerId = requireSeller(req, res);
    if (!sellerId) return;

    if (!Array.isArray(req.body)) {
      return res.status(400).json({
        success: false,
        code: "INVALID_BULK_BODY",
        message: "Bulk request body must be an array.",
        field: "body",
      });
    }

    if (req.body.length === 0) {
      return res.status(400).json({
        success: false,
        code: "EMPTY_BULK_BODY",
        message: "Bulk request body cannot be empty.",
        field: "body",
      });
    }

    if (req.body.length > MAX_BULK_PRODUCTS) {
      return res.status(400).json({
        success: false,
        code: "BULK_LIMIT_EXCEEDED",
        message: `Bulk request cannot exceed ${MAX_BULK_PRODUCTS} products.`,
        field: "body",
        max: MAX_BULK_PRODUCTS,
      });
    }

    const results = [];

    for (let i = 0; i < req.body.length; i++) {
      const item = req.body[i];

      if (!isPlainObject(item)) {
        results.push({
          index: i,
          success: false,
          code: "INVALID_BULK_ITEM",
          message: `Item at index ${i} must be a plain object.`,
        });
        continue;
      }

      const validation = validateProductBody(item, {
        isUpdate: false,
        submit: false,
      });

      if (!validation.valid) {
        results.push({
          index: i,
          success: false,
          code: "PRODUCT_VALIDATION_ERROR",
          errors: validation.errors,
        });
        continue;
      }

      const productData = sanitizeProductBody(validation.body);

      try {
        const product = await createProductService({
          sellerId,
          body: productData,
          draft: true,
        });

        results.push({
          index: i,
          success: true,
          code: "PRODUCT_DRAFT_CREATED",
          product,
        });
      } catch (error) {
        results.push({
          index: i,
          success: false,
          code: error?.code || "PRODUCT_SERVICE_ERROR",
          message: error?.message || "Service error.",
          ...(error?.details !== undefined ? { details: error.details } : {}),
        });
      }
    }

    const created = results.filter((r) => r.success).length;
    const failed = results.length - created;
    const allSucceeded = failed === 0;

    return res.status(allSucceeded ? 201 : 207).json({
      success: allSucceeded,
      message: `${created} created, ${failed} failed.`,
      code: allSucceeded ? "BULK_CREATED" : "BULK_PARTIAL",
      data: {
        created,
        failed,
        total: results.length,
        results,
      },
    });
  } catch (error) {
    return handleError(res, error);
  }
};

/* =========================================================
   GET SINGLE PRODUCT
========================================================= */

exports.getProduct = async (req, res) => {
  try {
    const sellerId = requireSeller(req, res);
    if (!sellerId) return;

    const productId = validateProductId(req, res);
    if (!productId) return;

    const product = await getProductService(productId, sellerId);

    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Product not found.",
        code: "PRODUCT_NOT_FOUND",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Product fetched successfully.",
      code: "PRODUCT_FETCHED",
      data: { product },
    });
  } catch (error) {
    return handleError(res, error);
  }
};

/* =========================================================
   LIST PRODUCTS
   ---------------------------------------------------------
   ✅ FIX:
     • Correctly reads the service's nested pagination shape:
         result.products
         result.pagination.{page, limit, total, totalPages,
                            hasNextPage, hasPreviousPage}
     • Guarantees a response even when the service returns an
       unexpected shape — prevents request hang.
========================================================= */

exports.listProducts = async (req, res) => {
  try {
    const sellerId = requireSeller(req, res);
    if (!sellerId) return;

    const query = validateListQuery(req, res);
    if (!query) return;

    const result = await listProductsService(sellerId, query);

    /* If the service somehow returns an array, normalize it. */
    if (Array.isArray(result)) {
      return res.status(200).json({
        success: true,
        message: "Products fetched successfully.",
        code: "PRODUCTS_FETCHED",
        data: {
          products: result,
          count: result.length,
          pagination: {
            page: query.page || 1,
            limit: query.limit || result.length,
            total: result.length,
            totalPages: 1,
            hasNextPage: false,
            hasPreviousPage: false,
          },
        },
      });
    }

    /* Guard against a malformed service response so we never
       hang the request. */
    if (!result || typeof result !== "object") {
      return res.status(200).json({
        success: true,
        message: "Products fetched successfully.",
        code: "PRODUCTS_FETCHED",
        data: {
          products: [],
          count: 0,
          pagination: {
            page: query.page || 1,
            limit: query.limit || 20,
            total: 0,
            totalPages: 0,
            hasNextPage: false,
            hasPreviousPage: false,
          },
        },
      });
    }

    const products = Array.isArray(result.products) ? result.products : [];
    const pagination = result.pagination || {};

    const total = Number.isFinite(pagination.total)
      ? pagination.total
      : products.length;

    const page = Number.isFinite(pagination.page)
      ? pagination.page
      : query.page || 1;

    const limit = Number.isFinite(pagination.limit)
      ? pagination.limit
      : query.limit || products.length || 20;

    const totalPages = Number.isFinite(pagination.totalPages)
      ? pagination.totalPages
      : limit > 0
      ? Math.ceil(total / limit)
      : 0;

    return res.status(200).json({
      success: true,
      message: "Products fetched successfully.",
      code: "PRODUCTS_FETCHED",
      data: {
        products,
        count: products.length,
        pagination: {
          page,
          limit,
          total,
          totalPages,
          hasNextPage:
            typeof pagination.hasNextPage === "boolean"
              ? pagination.hasNextPage
              : page < totalPages,
          hasPreviousPage:
            typeof pagination.hasPreviousPage === "boolean"
              ? pagination.hasPreviousPage
              : page > 1 && totalPages > 0,
        },
        /* Flat fallbacks for backward compatibility */
        total,
        page,
        limit,
        totalPages,
      },
    });
  } catch (error) {
    return handleError(res, error);
  }
};

/* =========================================================
   UPDATE PRODUCT
========================================================= */

exports.updateProduct = async (req, res) => {
  try {
    const sellerId = requireSeller(req, res);
    if (!sellerId) return;

    const productId = validateProductId(req, res);
    if (!productId) return;

    const submit = parseSubmitFlag(req, res);
    if (submit === null) return;

    const productData = validateAndPrepareProductBody(req, res, {
      isUpdate: true,
      submit,
    });
    if (!productData) return;

    const product = await updateProductService({
      productId,
      sellerId,
      body: productData,
      submit,
    });

    return res.status(200).json({
      success: true,
      message: submit
        ? "Product submitted successfully."
        : "Product updated successfully.",
      code: submit ? "PRODUCT_SUBMITTED" : "PRODUCT_UPDATED",
      data: { product },
    });
  } catch (error) {
    return handleError(res, error);
  }
};

/* =========================================================
   DELETE PRODUCT
========================================================= */

exports.deleteProduct = async (req, res) => {
  try {
    const sellerId = requireSeller(req, res);
    if (!sellerId) return;

    const productId = validateProductId(req, res);
    if (!productId) return;

    await deleteProductService({ productId, sellerId });

    return res.status(200).json({
      success: true,
      message: "Product deleted successfully.",
      code: "PRODUCT_DELETED",
    });
  } catch (error) {
    return handleError(res, error);
  }
};

/* =========================================================
   PATCH ALIAS
========================================================= */

exports.patchProduct = exports.updateProduct;

/* =========================================================
   EXPORT HELPERS
========================================================= */

exports.getSellerId = getSellerId;
exports.requireSeller = requireSeller;
exports.isPlainObject = isPlainObject;
exports.isStrictNumber = isStrictNumber;
exports.isStrictInteger = isStrictInteger;

exports.validateProductId = validateProductId;
exports.validateBody = validateBody;
exports.validateProductBody = validateProductBody;

exports.normalizeCategoryFields = normalizeCategoryFields;
exports.normalizeDateAliases = normalizeDateAliases;
exports.normalizePricingAliases = normalizePricingAliases;
exports.normalizeInventoryAliases = normalizeInventoryAliases;
exports.normalizeDetailsAliases = normalizeDetailsAliases;
exports.flattenNestedForService = flattenNestedForService;
exports.normalizeMinimumOrderQtyAlias = normalizeMinimumOrderQtyAlias;
exports.sanitizeProductBody = sanitizeProductBody;
exports.validateListQuery = validateListQuery;
exports.validateDateString = validateDateString;
exports.validateWarranty = validateWarranty;
exports.validateProductType = validateProductType;
exports.validateUsageSteps = validateUsageSteps;
exports.validateDetails = validateDetails;
exports.handleError = handleError;

exports.PRODUCT_TYPES = PRODUCT_TYPES;
exports.PRODUCT_LIMITS = PRODUCT_LIMITS;
exports.MAX_BULK_PRODUCTS = MAX_BULK_PRODUCTS;

exports.DEFAULT_CURRENCY = DEFAULT_CURRENCY;
exports.ALLOWED_CURRENCIES = ALLOWED_CURRENCIES;