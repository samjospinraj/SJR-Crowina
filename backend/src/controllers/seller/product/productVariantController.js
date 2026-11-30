"use strict";

/* =========================================================
   SJR CROWNIA
   PRODUCT VARIANT CONTROLLER

   FILE:
   src/controllers/seller/product/productVariantController.js

   REQUIRED (*) per variant:
   ---------------------------------------------------------
   name*
   price*
   stock*

   OPTIONAL:
   ---------------------------------------------------------
   sku, oldPrice, unit, image, status,
   color, size, material, weight, attributes

   IMAGE UPLOAD:
   ---------------------------------------------------------
   When the route pipeline has processed uploads, the
   controller persists each Sharp-processed buffer to disk
   (or S3/Cloudinary) and injects the resulting URL into
   the variant's `image` field.

   Uploaded files are exposed by the route as:
     req.__variantInternal[i].uploadedImage

   The controller:
     1. Persists each uploaded image
     2. Sets variant.image = saved.path
     3. Rolls back persisted files on failure
========================================================= */

const { isUUID } = require("validator");
const path = require("path");
const fs = require("fs/promises");
const crypto = require("crypto");

const Product = require("../../../models/seller/product/Product");
const ProductVariant = require("../../../models/seller/product/ProductVariant");

const {
  replaceMany,
  deleteChildById,        // ✅ positional wrapper
} = require("../../../services/seller/product/productChildService");

const {
  validateVariantPayload,
} = require("../../../validators/seller/product/productVariantValidator");

/* =========================================================
   IMAGE STORAGE CONFIG
========================================================= */

const IMAGE_STORAGE_ROOT = path.join(
  process.cwd(),
  "uploads",
  "variants"
);

const IMAGE_PUBLIC_PREFIX = "/uploads/variants";

/* =========================================================
   CONSTANTS
========================================================= */

const MAX_VARIANTS = 100;

/* =========================================================
   LIMITS (ALIGNED WITH MODEL)
========================================================= */

const LIMITS = Object.freeze({
  NAME_MIN: 2,
  NAME_MAX: 120,

  SKU_MIN: 2,
  SKU_MAX: 100,

  PRICE_MIN: 0.01,
  PRICE_MAX: 9999999999.99,
  PRICE_DECIMALS: 2,

  STOCK_MIN: 0,
  STOCK_MAX: 1000000000,

  OLD_PRICE_MIN: 0.01,
  OLD_PRICE_MAX: 9999999999.99,
  OLD_PRICE_DECIMALS: 2,

  UNIT_MIN: 1,
  UNIT_MAX: 40,

  IMAGE_MIN: 1,
  IMAGE_MAX: 1000,

  COLOR_MIN: 2,
  COLOR_MAX: 80,

  SIZE_MIN: 1,
  SIZE_MAX: 80,

  MATERIAL_MIN: 2,
  MATERIAL_MAX: 100,

  WEIGHT_MIN: 1,
  WEIGHT_MAX: 80,

  ATTRIBUTES_MAX_KEYS: 50,
  ATTRIBUTE_KEY_MIN: 1,
  ATTRIBUTE_KEY_MAX: 100,
  ATTRIBUTE_STRING_MAX: 500,
  ATTRIBUTE_NUMBER_MIN: -9999999999.99,
  ATTRIBUTE_NUMBER_MAX: 9999999999.99,
  ATTRIBUTE_NUMBER_DECIMALS: 4,
});

/* =========================================================
   VARIANT STATUS
========================================================= */

const VARIANT_STATUSES = new Set(["ACTIVE", "INACTIVE"]);

/* =========================================================
   ALLOWED FIELDS
========================================================= */

const ALLOWED_FIELDS = new Set([
  "sku",
  "name",
  "price",
  "stock",

  "color",
  "size",
  "material",
  "weight",

  "oldPrice",
  "unit",
  "image",
  "status",

  "attributes",
]);

const PROTECTED_FIELDS = new Set([
  "id",
  "variantId",
  "productId",
  "sellerId",
  "seller",
  "sellerInfo",
  "createdBy",
  "updatedBy",
  "createdAt",
  "updatedAt",
  "deletedAt",
]);

/* =========================================================
   HELPERS
========================================================= */

const getSellerId = (req) =>
  req.seller?.id ??
  req.seller?.sellerId ??
  req.user?.id ??
  req.user?.sellerId ??
  req.auth?.id ??
  req.auth?.sellerId ??
  null;

const requireSeller = (req, res) => {
  const sellerId = getSellerId(req);

  if (
    sellerId === null ||
    sellerId === undefined ||
    sellerId === ""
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

const isPlainObject = (value) =>
  value !== null &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  (Object.getPrototypeOf(value) === Object.prototype ||
    Object.getPrototypeOf(value) === null);

const validationError = (
  message,
  code = "INVALID_PRODUCT_VARIANT",
  details
) =>
  Object.assign(new Error(message), {
    statusCode: 422,
    code,
    ...(details ? { details } : {}),
  });

const normalizeWhitespace = (value) =>
  value.trim().replace(/\s+/g, " ");

/* ---------------------------------------------------------
   DECIMAL PLACES
--------------------------------------------------------- */

const hasMaxDecimalPlaces = (value, max) => {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return false;
  }

  const str = String(value);

  if (str.includes("e") || str.includes("E")) {
    return false;
  }

  const [, decimals = ""] = str.split(".");

  return decimals.length <= max;
};

/* ---------------------------------------------------------
   SECURE IMAGE URL
--------------------------------------------------------- */

const isValidImagePath = (value) => {
  if (typeof value !== "string") return false;

  const url = value.trim();
  if (url === "") return false;

  if (/^https?:\/\/[^\s\\]+$/i.test(url)) return true;

  if (url.startsWith("/") && !url.startsWith("//")) {
    return /^\/[^\s\\]+$/.test(url);
  }

  return false;
};

/* =========================================================
   ✅ IMAGE PERSISTENCE
========================================================= */

const ensureDir = async (dir) => {
  await fs.mkdir(dir, { recursive: true });
};

const buildImageFilename = (extension) => {
  const id = crypto.randomUUID();
  const ts = Date.now();
  return `${ts}-${id}${extension}`;
};

/**
 * Persist one Sharp-processed file to disk.
 *
 * @param {Object} file - One entry from req.__variantInternal[i].uploadedImage
 * @returns {Promise<{ path: string, absolutePath: string }>}
 */
const persistUploadedImage = async (file) => {
  if (!file || !Buffer.isBuffer(file.buffer)) {
    throw Object.assign(new Error("Invalid uploaded image."), {
      statusCode: 500,
      code: "INVALID_UPLOADED_IMAGE",
    });
  }

  const dateFolder = new Date().toISOString().slice(0, 10); // YYYY-MM-DD
  const targetDir = path.join(IMAGE_STORAGE_ROOT, dateFolder);

  await ensureDir(targetDir);

  const extension = file.extension || ".webp";
  const filename = buildImageFilename(extension);
  const absolutePath = path.join(targetDir, filename);

  await fs.writeFile(absolutePath, file.buffer);

  const publicPath = `${IMAGE_PUBLIC_PREFIX}/${dateFolder}/${filename}`;

  return {
    path: publicPath,
    absolutePath,
  };
};

/**
 * Delete a persisted image (used for rollback on failure).
 */
const deletePersistedImage = async (publicPath) => {
  if (typeof publicPath !== "string") return;

  if (!publicPath.startsWith(IMAGE_PUBLIC_PREFIX)) return;

  const relative = publicPath.slice(IMAGE_PUBLIC_PREFIX.length);
  const absolutePath = path.join(IMAGE_STORAGE_ROOT, relative);

  try {
    await fs.unlink(absolutePath);
  } catch {
    /* ignore — file may already be gone */
  }
};

/* =========================================================
   ID VALIDATION
========================================================= */

const requireProductId = (req, res) => {
  const { productId } = req.params;

  if (productId === undefined || productId === null || productId === "") {
    res.status(400).json({
      success: false,
      message: "Product ID is required.",
      code: "PRODUCT_ID_REQUIRED",
    });
    return null;
  }

  if (typeof productId !== "string" || !isUUID(productId, 4)) {
    res.status(400).json({
      success: false,
      message: "Invalid product ID.",
      code: "INVALID_PRODUCT_ID",
    });
    return null;
  }

  return productId;
};

const requireVariantId = (req, res) => {
  const { variantId } = req.params;

  if (variantId === undefined || variantId === null || variantId === "") {
    res.status(400).json({
      success: false,
      message: "Variant ID is required.",
      code: "VARIANT_ID_REQUIRED",
    });
    return null;
  }

  if (typeof variantId !== "string" || !isUUID(variantId, 4)) {
    res.status(400).json({
      success: false,
      message: "Invalid variant ID.",
      code: "INVALID_VARIANT_ID",
    });
    return null;
  }

  return variantId;
};

/* =========================================================
   FIELD VALIDATORS
========================================================= */

const validateRequiredString = (value, fieldName, { min, max }) => {
  if (value === undefined || value === null) {
    throw validationError(
      `${fieldName} is required.`,
      "VARIANT_FIELD_REQUIRED",
      { [fieldName]: `${fieldName} is required.` }
    );
  }

  if (typeof value !== "string") {
    throw validationError(
      `${fieldName} must be a string.`,
      "INVALID_VARIANT_FIELD",
      { [fieldName]: `${fieldName} must be a string.` }
    );
  }

  const normalized = normalizeWhitespace(value);

  if (normalized.length === 0) {
    throw validationError(
      `${fieldName} is required.`,
      "VARIANT_FIELD_REQUIRED",
      { [fieldName]: `${fieldName} is required.` }
    );
  }

  if (normalized.length < min) {
    throw validationError(
      `${fieldName} must contain at least ${min} characters.`,
      "VARIANT_FIELD_TOO_SHORT",
      {
        [fieldName]: `${fieldName} must contain at least ${min} characters.`,
      }
    );
  }

  if (normalized.length > max) {
    throw validationError(
      `${fieldName} must not exceed ${max} characters.`,
      "VARIANT_FIELD_TOO_LONG",
      {
        [fieldName]: `${fieldName} must not exceed ${max} characters.`,
      }
    );
  }

  return normalized;
};

const validateOptionalString = (value, fieldName, { min, max }) => {
  if (value === undefined || value === null) {
    return undefined;
  }

  if (typeof value !== "string") {
    throw validationError(
      `${fieldName} must be a string.`,
      "INVALID_VARIANT_FIELD",
      { [fieldName]: `${fieldName} must be a string.` }
    );
  }

  const normalized = normalizeWhitespace(value);

  if (normalized.length === 0) {
    throw validationError(
      `${fieldName} cannot be empty.`,
      "VARIANT_FIELD_EMPTY",
      { [fieldName]: `${fieldName} cannot be empty.` }
    );
  }

  if (normalized.length < min) {
    throw validationError(
      `${fieldName} must contain at least ${min} characters.`,
      "VARIANT_FIELD_TOO_SHORT",
      {
        [fieldName]: `${fieldName} must contain at least ${min} characters.`,
      }
    );
  }

  if (normalized.length > max) {
    throw validationError(
      `${fieldName} must not exceed ${max} characters.`,
      "VARIANT_FIELD_TOO_LONG",
      {
        [fieldName]: `${fieldName} must not exceed ${max} characters.`,
      }
    );
  }

  return normalized;
};

const validateRequiredNumber = (
  value,
  fieldName,
  { min, max, integer = false, decimals = null, required = false }
) => {
  const isBlank =
    value === undefined ||
    value === null ||
    (typeof value === "string" && value.trim() === "");

  if (isBlank) {
    if (required) {
      throw validationError(
        `${fieldName} is required.`,
        "VARIANT_FIELD_REQUIRED",
        { [fieldName]: `${fieldName} is required.` }
      );
    }
    return undefined;
  }

  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw validationError(
      `${fieldName} must be a valid number.`,
      "INVALID_VARIANT_NUMBER",
      { [fieldName]: `${fieldName} must be a valid number.` }
    );
  }

  if (integer && !Number.isInteger(value)) {
    throw validationError(
      `${fieldName} must be an integer.`,
      "VARIANT_FIELD_MUST_BE_INTEGER",
      { [fieldName]: `${fieldName} must be an integer.` }
    );
  }

  if (min !== undefined && value < min) {
    throw validationError(
      `${fieldName} must be at least ${min}.`,
      "VARIANT_FIELD_MIN_VALUE",
      { [fieldName]: `${fieldName} must be at least ${min}.` }
    );
  }

  if (max !== undefined && value > max) {
    throw validationError(
      `${fieldName} must not exceed ${max}.`,
      "VARIANT_FIELD_MAX_VALUE",
      { [fieldName]: `${fieldName} must not exceed ${max}.` }
    );
  }

  if (decimals !== null && !integer && !hasMaxDecimalPlaces(value, decimals)) {
    throw validationError(
      `${fieldName} cannot have more than ${decimals} decimal places.`,
      "VARIANT_FIELD_DECIMAL_PLACES",
      {
        [fieldName]: `${fieldName} cannot have more than ${decimals} decimal places.`,
      }
    );
  }

  return value;
};

const normalizeSKU = (value) =>
  typeof value !== "string"
    ? value
    : normalizeWhitespace(value).toUpperCase();

const validateSKUFormat = (sku) => {
  const pattern = /^[A-Z0-9][A-Z0-9_-]*$/;

  if (!pattern.test(sku)) {
    throw validationError(
      "sku may contain only uppercase letters, numbers, hyphens, and underscores, and must start with a letter or number.",
      "INVALID_VARIANT_SKU_FORMAT",
      { sku: "Invalid SKU format." }
    );
  }

  return sku;
};

const validateVariantFields = (variant, index) => {
  const fields = Object.keys(variant);

  const protectedFields = fields.filter((f) => PROTECTED_FIELDS.has(f));

  if (protectedFields.length > 0) {
    throw validationError(
      `Protected field(s) are not allowed in variant ${index + 1}: ${protectedFields.join(", ")}.`,
      "VARIANT_PROTECTED_FIELDS"
    );
  }

  const unknown = fields.filter((f) => !ALLOWED_FIELDS.has(f));

  if (unknown.length > 0) {
    throw validationError(
      `Unsupported field(s) in variant ${index + 1}: ${unknown.join(", ")}.`,
      "INVALID_VARIANT_FIELDS"
    );
  }
};

/* =========================================================
   ATTRIBUTES NORMALIZATION + VALIDATION
========================================================= */

const normalizeAttributes = (attributes, fieldPrefix) => {
  if (attributes === undefined || attributes === null) {
    return undefined;
  }

  if (!isPlainObject(attributes)) {
    throw validationError(
      `${fieldPrefix} must be a plain object.`,
      "INVALID_VARIANT_ATTRIBUTES"
    );
  }

  const keys = Object.keys(attributes);

  if (keys.length > LIMITS.ATTRIBUTES_MAX_KEYS) {
    throw validationError(
      `${fieldPrefix} must not contain more than ${LIMITS.ATTRIBUTES_MAX_KEYS} attributes.`,
      "VARIANT_ATTRIBUTES_MAX_KEYS"
    );
  }

  const normalized = {};
  const seenKeys = new Set();

  for (const originalKey of keys) {
    const normalizedKey = normalizeWhitespace(String(originalKey));

    if (normalizedKey.length === 0) {
      throw validationError(
        `${fieldPrefix} contains an empty attribute name.`,
        "VARIANT_ATTRIBUTE_KEY_EMPTY"
      );
    }

    if (
      normalizedKey.length < LIMITS.ATTRIBUTE_KEY_MIN ||
      normalizedKey.length > LIMITS.ATTRIBUTE_KEY_MAX
    ) {
      throw validationError(
        `${fieldPrefix}.${normalizedKey} must contain ${LIMITS.ATTRIBUTE_KEY_MIN}-${LIMITS.ATTRIBUTE_KEY_MAX} characters.`,
        "VARIANT_ATTRIBUTE_KEY_LENGTH"
      );
    }

    const lowerKey = normalizedKey.toLowerCase();

    if (seenKeys.has(lowerKey)) {
      throw validationError(
        `${fieldPrefix}.${normalizedKey} duplicates another attribute key.`,
        "VARIANT_ATTRIBUTE_KEY_DUPLICATE"
      );
    }

    seenKeys.add(lowerKey);

    const value = attributes[originalKey];

    if (
      typeof value !== "string" &&
      typeof value !== "number" &&
      typeof value !== "boolean"
    ) {
      throw validationError(
        `${fieldPrefix}.${normalizedKey} must be a string, number, or boolean.`,
        "VARIANT_ATTRIBUTE_VALUE_TYPE"
      );
    }

    if (typeof value === "number") {
      if (!Number.isFinite(value)) {
        throw validationError(
          `${fieldPrefix}.${normalizedKey} must be a finite number.`,
          "VARIANT_ATTRIBUTE_VALUE_NUMBER_INVALID"
        );
      }

      if (
        value < LIMITS.ATTRIBUTE_NUMBER_MIN ||
        value > LIMITS.ATTRIBUTE_NUMBER_MAX
      ) {
        throw validationError(
          `${fieldPrefix}.${normalizedKey} must be between ${LIMITS.ATTRIBUTE_NUMBER_MIN} and ${LIMITS.ATTRIBUTE_NUMBER_MAX}.`,
          "VARIANT_ATTRIBUTE_VALUE_NUMBER_RANGE"
        );
      }

      if (!hasMaxDecimalPlaces(value, LIMITS.ATTRIBUTE_NUMBER_DECIMALS)) {
        throw validationError(
          `${fieldPrefix}.${normalizedKey} cannot have more than ${LIMITS.ATTRIBUTE_NUMBER_DECIMALS} decimal places.`,
          "VARIANT_ATTRIBUTE_VALUE_NUMBER_DECIMALS"
        );
      }

      normalized[normalizedKey] = value;
      continue;
    }

    if (typeof value === "boolean") {
      normalized[normalizedKey] = value;
      continue;
    }

    const normalizedValue = value.trim();

    if (normalizedValue.length > LIMITS.ATTRIBUTE_STRING_MAX) {
      throw validationError(
        `${fieldPrefix}.${normalizedKey} cannot exceed ${LIMITS.ATTRIBUTE_STRING_MAX} characters.`,
        "VARIANT_ATTRIBUTE_VALUE_MAX_LENGTH"
      );
    }

    normalized[normalizedKey] = normalizedValue;
  }

  return normalized;
};

/* =========================================================
   NORMALIZE ONE VARIANT
========================================================= */

const normalizeVariant = (input, index = 0) => {
  if (!isPlainObject(input)) {
    throw validationError(
      `Variant at index ${index} must be a valid object.`,
      "INVALID_VARIANT_STRUCTURE"
    );
  }

  const raw = { ...input };

  validateVariantFields(raw, index);

  /* SKU */
  let sku;

  if (raw.sku !== undefined && raw.sku !== null && raw.sku !== "") {
    sku = normalizeSKU(
      validateRequiredString(raw.sku, "sku", {
        min: LIMITS.SKU_MIN,
        max: LIMITS.SKU_MAX,
      })
    );

    validateSKUFormat(sku);
  }

  /* NAME */
  const name = validateRequiredString(raw.name, "name", {
    min: LIMITS.NAME_MIN,
    max: LIMITS.NAME_MAX,
  });

  /* PRICE */
  const price = validateRequiredNumber(raw.price, "price", {
    required: true,
    min: LIMITS.PRICE_MIN,
    max: LIMITS.PRICE_MAX,
    decimals: LIMITS.PRICE_DECIMALS,
  });

  /* STOCK */
  const stock = validateRequiredNumber(raw.stock, "stock", {
    required: true,
    min: LIMITS.STOCK_MIN,
    max: LIMITS.STOCK_MAX,
    integer: true,
  });

  /* OLD PRICE */
  const oldPrice = validateRequiredNumber(raw.oldPrice, "oldPrice", {
    min: LIMITS.OLD_PRICE_MIN,
    max: LIMITS.OLD_PRICE_MAX,
    decimals: LIMITS.OLD_PRICE_DECIMALS,
  });

  /* UNIT */
  let unit = "PCS";

  if (raw.unit !== undefined && raw.unit !== null && raw.unit !== "") {
    if (typeof raw.unit !== "string") {
      throw validationError("unit must be a string.", "INVALID_VARIANT_UNIT");
    }

    const u = normalizeWhitespace(raw.unit).toUpperCase();

    if (u.length < LIMITS.UNIT_MIN || u.length > LIMITS.UNIT_MAX) {
      throw validationError(
        `unit must contain ${LIMITS.UNIT_MIN}-${LIMITS.UNIT_MAX} characters.`,
        "INVALID_VARIANT_UNIT"
      );
    }

    unit = u;
  }

  /* OPTIONAL STRINGS */
  const color = validateOptionalString(raw.color, "color", {
    min: LIMITS.COLOR_MIN,
    max: LIMITS.COLOR_MAX,
  });

  const size = validateOptionalString(raw.size, "size", {
    min: LIMITS.SIZE_MIN,
    max: LIMITS.SIZE_MAX,
  });

  const material = validateOptionalString(raw.material, "material", {
    min: LIMITS.MATERIAL_MIN,
    max: LIMITS.MATERIAL_MAX,
  });

  const weight = validateOptionalString(raw.weight, "weight", {
    min: LIMITS.WEIGHT_MIN,
    max: LIMITS.WEIGHT_MAX,
  });

  /* IMAGE (may be overwritten by persisted upload below) */
  const image = validateOptionalString(raw.image, "image", {
    min: LIMITS.IMAGE_MIN,
    max: LIMITS.IMAGE_MAX,
  });

  if (image !== undefined && !isValidImagePath(image)) {
    throw validationError(
      "image must be a valid HTTP/HTTPS URL or relative path.",
      "INVALID_VARIANT_IMAGE"
    );
  }

  /* STATUS */
  let status = "ACTIVE";

  if (raw.status !== undefined && raw.status !== null && raw.status !== "") {
    if (typeof raw.status !== "string") {
      throw validationError(
        "status must be a string.",
        "INVALID_VARIANT_STATUS"
      );
    }

    const s = normalizeWhitespace(raw.status).toUpperCase();

    if (!VARIANT_STATUSES.has(s)) {
      throw validationError(
        `status must be one of: ${Array.from(VARIANT_STATUSES).join(", ")}.`,
        "INVALID_VARIANT_STATUS"
      );
    }

    status = s;
  }

  /* ATTRIBUTES */
  const attributes = normalizeAttributes(
    raw.attributes,
    `variants[${index}].attributes`
  );

  /* CROSS-FIELD */
  if (oldPrice !== undefined && oldPrice < price) {
    throw validationError(
      "oldPrice must be greater than or equal to price.",
      "INVALID_VARIANT_OLD_PRICE"
    );
  }

  /* BUILD NORMALIZED */
  const normalized = {
    name,
    price,
    stock,
    unit,
    status,
  };

  if (sku !== undefined) normalized.sku = sku;
  if (oldPrice !== undefined) normalized.oldPrice = oldPrice;
  if (image !== undefined) normalized.image = image;
  if (color !== undefined) normalized.color = color;
  if (size !== undefined) normalized.size = size;
  if (material !== undefined) normalized.material = material;
  if (weight !== undefined) normalized.weight = weight;
  if (attributes !== undefined) normalized.attributes = attributes;

  return normalized;
};

/* =========================================================
   CENTRAL VALIDATION (optional secondary pass)
========================================================= */

const runCentralVariantValidator = async (rawVariant, index) => {
  if (typeof validateVariantPayload !== "function") {
    throw Object.assign(
      new Error("Product variant central validator is not configured."),
      {
        statusCode: 500,
        code: "VARIANT_VALIDATOR_NOT_CONFIGURED",
      }
    );
  }

  try {
    const result = await validateVariantPayload(rawVariant, {});

    if (result === false) {
      throw validationError(
        `Variant ${index + 1} failed central validation.`,
        "VARIANT_VALIDATION_FAILED"
      );
    }

    if (result && typeof result === "object" && result.valid === false) {
      throw validationError(
        `Variant ${index + 1} failed central validation.`,
        "VARIANT_VALIDATION_FAILED",
        result.errors
      );
    }

    return rawVariant;
  } catch (error) {
    if (error?.statusCode) throw error;

    throw validationError(
      error?.message ||
        `Variant ${index + 1} failed central validation.`,
      error?.code || "VARIANT_VALIDATION_FAILED"
    );
  }
};

/* =========================================================
   NORMALIZE ALL VARIANTS
========================================================= */

const normalizeVariants = async (variants) => {
  if (!Array.isArray(variants)) {
    throw validationError(
      "Variants must be provided as an array.",
      "INVALID_VARIANTS"
    );
  }

  if (variants.length > MAX_VARIANTS) {
    throw validationError(
      `A product can have a maximum of ${MAX_VARIANTS} variants.`,
      "MAX_VARIANTS_EXCEEDED",
      { maximum: MAX_VARIANTS, received: variants.length }
    );
  }

  if (variants.length === 0) return [];

  const normalizedVariants = [];

  for (let index = 0; index < variants.length; index += 1) {
    const raw = variants[index];

    if (!isPlainObject(raw)) {
      throw validationError(
        `Variant at index ${index} must be a valid object.`,
        "INVALID_VARIANT_STRUCTURE"
      );
    }

    /* Secondary central validation */
    await runCentralVariantValidator(raw, index);

    normalizedVariants.push(normalizeVariant(raw, index));
  }

  return normalizedVariants;
};

/* =========================================================
   DUPLICATE DETECTION
========================================================= */

const findDuplicateSKUs = (variants) => {
  const map = new Map();
  const duplicates = [];

  variants.forEach((variant, index) => {
    if (!isPlainObject(variant) || typeof variant.sku !== "string") {
      return;
    }

    const sku = variant.sku.trim().toUpperCase();

    if (!sku) return;

    if (map.has(sku)) {
      duplicates.push({
        sku,
        firstIndex: map.get(sku),
        duplicateIndex: index,
      });
      return;
    }

    map.set(sku, index);
  });

  return duplicates;
};

/* ✅ NEW: duplicate names within payload */
const findDuplicateNames = (variants) => {
  const map = new Map();
  const duplicates = [];

  variants.forEach((variant, index) => {
    if (!isPlainObject(variant) || typeof variant.name !== "string") {
      return;
    }

    const name = variant.name.trim().toLowerCase();

    if (!name) return;

    if (map.has(name)) {
      duplicates.push({
        name: variant.name,
        firstIndex: map.get(name),
        duplicateIndex: index,
      });
      return;
    }

    map.set(name, index);
  });

  return duplicates;
};

/* =========================================================
   PAYLOAD EXTRACTION
========================================================= */

const getVariantsPayload = (req) => {
  if (Array.isArray(req.body)) return req.body;

  if (!isPlainObject(req.body)) {
    throw validationError(
      "Request body must be a valid object or array.",
      "INVALID_REQUEST_BODY"
    );
  }

  const keys = Object.keys(req.body);

  if (req.body.variants !== undefined) {
    const unsupported = keys.filter((k) => k !== "variants");

    if (unsupported.length > 0) {
      throw validationError(
        `Unsupported request field(s): ${unsupported.join(", ")}.`,
        "INVALID_VARIANT_REQUEST_FIELDS"
      );
    }

    return req.body.variants;
  }

  throw validationError("Variants are required.", "VARIANTS_REQUIRED");
};

/* =========================================================
   OWNERSHIP
========================================================= */

const verifyProductOwnership = async (productId, sellerId) => {
  const product = await Product.findOne({
    where: { id: productId, sellerId },
    attributes: ["id"],
  });

  if (!product) {
    throw Object.assign(
      new Error(
        "Product not found or does not belong to the authenticated seller."
      ),
      {
        statusCode: 404,
        code: "PRODUCT_NOT_FOUND",
      }
    );
  }

  return product;
};

/* =========================================================
   ERROR HANDLER
========================================================= */

const handleError = (res, error, req = null) => {
  const requestId =
    req?.id ?? req?.headers?.["x-request-id"] ?? "n/a";

  console.error(
    `[SJR CROWNIA] Product Variant Controller Error (req: ${requestId}):`,
    error?.message || error
  );

  if (Number.isInteger(error?.statusCode)) {
    return res.status(error.statusCode).json({
      success: false,
      message: error.message || "Unable to process product variants.",
      code: error.code || "PRODUCT_VARIANT_ERROR",
      ...(error.details ? { details: error.details } : {}),
      ...(error.fields ? { fields: error.fields } : {}),
    });
  }

  if (error?.name === "SequelizeValidationError") {
    return res.status(422).json({
      success: false,
      message: "Product variant validation failed.",
      code: "VARIANT_VALIDATION_ERROR",
      details:
        error.errors?.map((i) => ({
          field: i.path,
          message: i.message,
          value: i.value,
        })) || [],
    });
  }

  if (error?.name === "SequelizeUniqueConstraintError") {
    return res.status(409).json({
      success: false,
      message: "A duplicate product variant already exists.",
      code: "VARIANT_DUPLICATE",
    });
  }

  if (error?.name === "SequelizeForeignKeyConstraintError") {
    return res.status(409).json({
      success: false,
      message: "The variant references invalid product data.",
      code: "VARIANT_FOREIGN_KEY_ERROR",
    });
  }

  if (error?.name === "SequelizeDatabaseError") {
    return res.status(500).json({
      success: false,
      message: "Database error while processing product variants.",
      code: "VARIANT_DATABASE_ERROR",
    });
  }

  return res.status(500).json({
    success: false,
    message: error?.message || "Unable to process product variants.",
    code: error?.code || "PRODUCT_VARIANT_ERROR",
  });
};

/* =========================================================
   ROUTE HANDLERS
========================================================= */

const saveVariants = async (req, res) => {
  const persistedImages = [];

  try {
    const sellerId = requireSeller(req, res);
    if (!sellerId) return;

    const productId = requireProductId(req, res);
    if (!productId) return;

    const variants = getVariantsPayload(req);

    if (!Array.isArray(variants)) {
      return res.status(422).json({
        success: false,
        message: "Variants must be provided as an array.",
        code: "INVALID_VARIANTS",
      });
    }

    if (variants.length > MAX_VARIANTS) {
      return res.status(422).json({
        success: false,
        message: `A product can have a maximum of ${MAX_VARIANTS} variants.`,
        code: "MAX_VARIANTS_EXCEEDED",
      });
    }

    /* -------- Structure check -------- */
    const structureErrors = [];
    variants.forEach((v, i) => {
      if (!isPlainObject(v)) {
        structureErrors.push({
          index: i,
          errors: ["Variant must be a valid object."],
        });
      }
    });

    if (structureErrors.length > 0) {
      return res.status(422).json({
        success: false,
        message: "Variant structure validation failed.",
        code: "INVALID_VARIANT_STRUCTURE",
        details: structureErrors,
      });
    }

    /* -------- Normalize -------- */
    const normalizedVariants = await normalizeVariants(variants);

    /* -------- Duplicate SKU check -------- */
    const duplicateSKUs = findDuplicateSKUs(normalizedVariants);

    if (duplicateSKUs.length > 0) {
      return res.status(422).json({
        success: false,
        message: "Duplicate variant SKU detected.",
        code: "DUPLICATE_VARIANT_SKU",
        details: duplicateSKUs,
      });
    }

    /* -------- Duplicate name check -------- */
    const duplicateNames = findDuplicateNames(normalizedVariants);

    if (duplicateNames.length > 0) {
      return res.status(422).json({
        success: false,
        message: "Duplicate variant name detected.",
        code: "DUPLICATE_VARIANT_NAME",
        details: duplicateNames,
      });
    }

    /* -------- Verify ownership AFTER validation -------- */
    await verifyProductOwnership(productId, sellerId);

    /* =====================================================
       ✅ PERSIST UPLOADED IMAGES
       -----------------------------------------------------
       Each variant may have a Sharp-processed file attached
       at req.__variantInternal[i].uploadedImage.
       Persist each to disk and inject the resulting public
       path into variant.image.
    ===================================================== */

    const internal = Array.isArray(req.__variantInternal)
      ? req.__variantInternal
      : [];

    const variantsWithImages = await Promise.all(
      normalizedVariants.map(async (variant, i) => {
        const uploaded = internal[i]?.uploadedImage;

        if (!uploaded) {
          /* Keep client-supplied image if any */
          return variant;
        }

        const saved = await persistUploadedImage(uploaded);
        persistedImages.push(saved.path);

        return {
          ...variant,
          image: saved.path,
        };
      })
    );

    /* -------- Attach productId -------- */
    const variantsWithProduct = variantsWithImages.map((v) => ({
      ...v,
      productId,
    }));

    /* -------- Persist to DB -------- */
    const savedVariants = await replaceMany(
      ProductVariant,
      productId,
      sellerId,
      variantsWithProduct
    );

    return res.status(200).json({
      success: true,
      message: "Product variants saved successfully.",
      code: "PRODUCT_VARIANTS_SAVED",
      data: {
        productId,
        variants: Array.isArray(savedVariants) ? savedVariants : [],
        count: Array.isArray(savedVariants) ? savedVariants.length : 0,
      },
    });
  } catch (error) {
    /* -------- Rollback persisted images on failure -------- */
    if (persistedImages.length > 0) {
      await Promise.all(
        persistedImages.map((p) =>
          deletePersistedImage(p).catch(() => {})
        )
      );
    }

    return handleError(res, error, req);
  }
};

const listVariants = async (req, res) => {
  try {
    const sellerId = requireSeller(req, res);
    if (!sellerId) return;

    const productId = requireProductId(req, res);
    if (!productId) return;

    await verifyProductOwnership(productId, sellerId);

    const variants = await ProductVariant.findAll({
      where: { productId },
      order: [
        ["name", "ASC"],
        ["sku", "ASC"],
      ],
    });

    return res.status(200).json({
      success: true,
      message: "Product variants fetched successfully.",
      code: "PRODUCT_VARIANTS_FETCHED",
      data: {
        productId,
        variants: variants.map((v) =>
          typeof v.toJSON === "function" ? v.toJSON() : v
        ),
        count: variants.length,
      },
    });
  } catch (error) {
    return handleError(res, error, req);
  }
};

const deleteVariant = async (req, res) => {
  try {
    const sellerId = requireSeller(req, res);
    if (!sellerId) return;

    const productId = requireProductId(req, res);
    if (!productId) return;

    const variantId = requireVariantId(req, res);
    if (!variantId) return;

    await verifyProductOwnership(productId, sellerId);

    /* Optional: delete the variant's image file */
    const existing = await ProductVariant.findOne({
      where: { id: variantId, productId },
      attributes: ["id", "image"],
    });

    await deleteChildById(ProductVariant, variantId, productId, sellerId);

    if (existing?.image) {
      await deletePersistedImage(existing.image).catch(() => {});
    }

    return res.status(200).json({
      success: true,
      message: "Variant deleted successfully.",
      code: "PRODUCT_VARIANT_DELETED",
      data: { productId, variantId },
    });
  } catch (error) {
    return handleError(res, error, req);
  }
};

/* =========================================================
   EXPORTS
========================================================= */

module.exports = {
  saveVariants,
  replaceVariants: saveVariants,
  listVariants,
  deleteVariant,

  getSellerId,

  normalizeVariant,
  normalizeVariants,

  findDuplicateSKUs,
  findDuplicateNames,
  validateSKUFormat,

  persistUploadedImage,
  deletePersistedImage,

  VARIANT_STATUSES,
};