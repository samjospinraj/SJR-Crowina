"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER PRODUCT VARIANT ROUTES
   ========================================================= */

const express = require("express");

const router = express.Router({ mergeParams: true });

/* =========================================================
   CONTROLLER
========================================================= */

const productVariantController = require(
  "../../../controllers/seller/product/productVariantController"
);

/* =========================================================
   CENTRAL VARIANT VALIDATOR
========================================================= */

const variantValidatorModule = require(
  "../../../validators/seller/product/productVariantValidator"
);

if (
  !variantValidatorModule ||
  typeof variantValidatorModule.validateVariantArray !== "function"
) {
  throw new Error(
    "[SJR CROWNIA] productVariantValidator.validateVariantArray must be a function."
  );
}

const { validateVariantArray } = variantValidatorModule;

/* =========================================================
   IMAGE UPLOAD MIDDLEWARE (Multer + Sharp)
========================================================= */

const {
  uploadVariantMixed,
  handleMulterError,
  processUploadedImages,
} = require(
  "../../../middleware/seller/product/uploadProductVariantImage"
);

/* =========================================================
   CONTROLLER EXPORT VALIDATION
========================================================= */

if (
  !productVariantController ||
  typeof productVariantController.saveVariants !== "function"
) {
  throw new TypeError(
    "[SJR CROWNIA] productVariantController.saveVariants must be a function."
  );
}

if (typeof productVariantController.listVariants !== "function") {
  throw new TypeError(
    "[SJR CROWNIA] productVariantController.listVariants must be a function."
  );
}

if (typeof productVariantController.deleteVariant !== "function") {
  throw new TypeError(
    "[SJR CROWNIA] productVariantController.deleteVariant must be a function."
  );
}

/* =========================================================
   UUID V4
========================================================= */

const UUID_LENGTH = 36;

const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/* =========================================================
   VARIANT LIMITS
========================================================= */

const VARIANT_LIMITS = {
  maxVariants: 100,

  name: { min: 2, max: 120 },
  sku: { min: 2, max: 100 },

  price: { min: 0.01, max: 9999999999.99, decimals: 2 },
  stock: { min: 0, max: 1000000000 },

  oldPrice: { min: 0.01, max: 9999999999.99, decimals: 2 },

  unit: { min: 1, max: 40 },
  image: { min: 1, max: 1000 },
  color: { min: 2, max: 80 },
  size: { min: 1, max: 80 },
  material: { min: 2, max: 100 },
  weight: { min: 1, max: 80 },

  maxAttributes: 50,
  attributeKey: { min: 1, max: 100 },

  /* ✅ ALIGNED WITH MODEL: empty strings allowed */
  attributeValue: { min: 0, max: 500 },

  attributeNumber: {
    min: -9999999999.99,
    max: 9999999999.99,
    decimals: 4,
  },
};

/* =========================================================
   VARIANT STATUSES
========================================================= */

const VARIANT_STATUSES = new Set(["ACTIVE", "INACTIVE"]);

/* =========================================================
   ALLOWED VARIANT FIELDS
========================================================= */

const ALLOWED_VARIANT_FIELDS = new Set([
  "name",
  "sku",
  "price",
  "stock",
  "oldPrice",
  "unit",
  "image",
  "status",
  "color",
  "size",
  "material",
  "weight",
  "attributes",
]);

/* =========================================================
   ALLOWED TOP-LEVEL BODY FIELDS
========================================================= */

const ALLOWED_BODY_FIELDS = new Set(["variants"]);

/* =========================================================
   FORBIDDEN CLIENT-CONTROLLED FIELDS
========================================================= */

const FORBIDDEN_FIELDS = new Set([
  "id",
  "variantId",
  "sellerId",
  "productId",
  "createdBy",
  "updatedBy",
  "createdAt",
  "updatedAt",
]);

/* =========================================================
   ✅ SECURITY: FORBIDDEN OBJECT KEYS
========================================================= */

const FORBIDDEN_OBJECT_KEYS = new Set([
  "__proto__",
  "prototype",
  "constructor",
]);

/* =========================================================
   SKU PATTERN
========================================================= */

const SKU_REGEX = /^[A-Z0-9_-]+$/;

/* =========================================================
   ✅ SECURITY: CONTROL CHARACTER REGEX
   ---------------------------------------------------------
   Covers:
     • C0 controls:   U+0000–U+001F
     • DEL:           U+007F
     • C1 controls:   U+0080–U+009F
     • Zero-width:    U+200B–U+200F
     • Bidi overrides: U+202A–U+202E (RTL spoofing)
     • Word joiners / separators: U+2028, U+2029, U+2060
     • BOM:           U+FEFF
========================================================= */

const CONTROL_CHAR_REGEX =
  /[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2028\u2029\u2060\uFEFF]/;

/* =========================================================
   DECIMAL VALIDATION
========================================================= */

function hasValidDecimalPlaces(value, maxDecimals = 2) {
  if (typeof value !== "number") return false;
  if (!Number.isFinite(value)) return false;

  const stringValue = String(value);

  if (stringValue.includes("e") || stringValue.includes("E")) {
    return false;
  }

  const decimalPart = stringValue.split(".")[1];

  if (!decimalPart) return true;

  return decimalPart.length <= maxDecimals;
}

/* =========================================================
   ERROR HELPER
========================================================= */

function createValidationError(
  message,
  code = "PRODUCT_VARIANT_VALIDATION_ERROR",
  field = "body"
) {
  const error = new Error(message);

  error.name = "ValidationError";
  error.code = code;
  error.statusCode = 400;
  error.status = 400;
  error.field = field;

  return error;
}

/* =========================================================
   PLAIN OBJECT
========================================================= */

function isPlainObject(value) {
  if (
    value === null ||
    typeof value !== "object" ||
    Array.isArray(value)
  ) {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);

  return prototype === Object.prototype || prototype === null;
}

/* =========================================================
   CONTROL CHARACTER CHECK
========================================================= */

function containsControlCharacters(value) {
  return typeof value === "string" && CONTROL_CHAR_REGEX.test(value);
}

/* =========================================================
   ✅ SECURITY: DANGEROUS KEY CHECK
========================================================= */

function hasDangerousKeys(obj) {
  if (!isPlainObject(obj)) return false;

  for (const key of Object.keys(obj)) {
    if (FORBIDDEN_OBJECT_KEYS.has(key)) return true;
  }

  return false;
}

/* =========================================================
   ✅ SECURITY: RECURSIVE SANITIZER
========================================================= */

function containsDangerousKeysDeep(value) {
  if (Array.isArray(value)) {
    return value.some(containsDangerousKeysDeep);
  }

  if (isPlainObject(value)) {
    if (hasDangerousKeys(value)) return true;

    for (const v of Object.values(value)) {
      if (containsDangerousKeysDeep(v)) return true;
    }
  }

  return false;
}

/* =========================================================
   ✅ SECURE IMAGE URL CHECK
========================================================= */

function isValidImagePath(value) {
  if (typeof value !== "string") return false;

  const url = value.trim();
  if (url === "") return false;

  /* Absolute HTTP(S) URL */
  if (/^https?:\/\/[^\s\\]+$/i.test(url)) return true;

  /* Relative path: single leading "/" but NOT "//" */
  if (url.startsWith("/") && !url.startsWith("//")) {
    return /^\/[^\s\\]+$/.test(url);
  }

  return false;
}

/* =========================================================
   ✅ CONTENT TYPE HELPER
========================================================= */

function isMultipartRequest(req) {
  const contentType = String(req.headers["content-type"] || "");
  return contentType.toLowerCase().includes("multipart/form-data");
}

/* =========================================================
   ✅ MULTIPART PARSER
========================================================= */

function parseVariantsFieldFromMultipart(req, res, next) {
  if (!isMultipartRequest(req)) return next();

  if (
    req.body === undefined ||
    req.body === null ||
    !Object.prototype.hasOwnProperty.call(req.body, "variants")
  ) {
    return next();
  }

  const rawVariants = req.body.variants;

  if (Array.isArray(rawVariants)) {
    /* ✅ Deep sanitize even if already parsed */
    if (containsDangerousKeysDeep(rawVariants)) {
      return next(
        createValidationError(
          "variants contains forbidden object keys.",
          "VARIANTS_FORBIDDEN_KEYS",
          "variants"
        )
      );
    }

    return next();
  }

  if (typeof rawVariants !== "string") {
    return next(
      createValidationError(
        "variants must be a JSON string when using multipart/form-data.",
        "VARIANTS_MULTIPART_TYPE",
        "variants"
      )
    );
  }

  if (rawVariants.length > 5 * 1024 * 1024) {
    return next(
      createValidationError(
        "variants JSON payload is too large.",
        "VARIANTS_MULTIPART_TOO_LARGE",
        "variants"
      )
    );
  }

  let parsed;

  try {
    parsed = JSON.parse(rawVariants);
  } catch {
    return next(
      createValidationError(
        "variants must be a valid JSON array.",
        "VARIANTS_MULTIPART_JSON_INVALID",
        "variants"
      )
    );
  }

  if (!Array.isArray(parsed)) {
    return next(
      createValidationError(
        "variants must be a JSON array.",
        "VARIANTS_MULTIPART_NOT_ARRAY",
        "variants"
      )
    );
  }

  /* ✅ SECURITY: Reject prototype pollution attempts */
  if (containsDangerousKeysDeep(parsed)) {
    return next(
      createValidationError(
        "variants contains forbidden object keys.",
        "VARIANTS_FORBIDDEN_KEYS",
        "variants"
      )
    );
  }

  req.body.variants = parsed;

  return next();
}

/* =========================================================
   ✅ IMAGE ATTACHMENT HELPER (FIXED)
   ---------------------------------------------------------
   Runs AFTER `processUploadedImages`, so `req.processedFiles`
   is populated.

   Behavior:
     • If variant has `imageIndex` → attach file at that index.
       Out-of-range / non-integer indices are REJECTED.
     • If variant has no `imageIndex` → assign next unused
       file sequentially.
     • Files are never assigned to more than one variant.
     • `imageIndex` and `image` cannot be supplied together.
     • `imageIndex` supplied without matching file → error.
========================================================= */

function attachUploadedImages(req, res, next) {
  if (!isMultipartRequest(req)) return next();

  if (!Array.isArray(req.body?.variants)) return next();

  const files = Array.isArray(req.processedFiles)
    ? req.processedFiles
    : [];

  /* -------------------------------------------------------
     Bucket files by field name
  ------------------------------------------------------- */
  const filesByField = {};
  for (const f of files) {
    if (!filesByField[f.field]) filesByField[f.field] = [];
    filesByField[f.field].push(f);
  }

  /* -------------------------------------------------------
     Only allow "image" and "images" fields.
     "gallery" is not supported — reject explicitly.
  ------------------------------------------------------- */
  if (filesByField.gallery && filesByField.gallery.length > 0) {
    return next(
      createValidationError(
        "The 'gallery' field is not supported for variants.",
        "VARIANT_IMAGE_GALLERY_UNSUPPORTED",
        "gallery"
      )
    );
  }

  const primaryFiles = [
    ...(filesByField.image || []),
    ...(filesByField.images || []),
  ];

  /* -------------------------------------------------------
     If no files at all, but a variant asked for one → error
  ------------------------------------------------------- */
  const usedFileIndices = new Set();
  let cursor = 0;

  for (let i = 0; i < req.body.variants.length; i += 1) {
    const variant = req.body.variants[i];

    if (!isPlainObject(variant)) continue;

    const hasImageIndex = Object.prototype.hasOwnProperty.call(
      variant,
      "imageIndex"
    );

    const hasImageString =
      typeof variant.image === "string" && variant.image.trim() !== "";

    /* ---------------------------------------------------
       Reject: imageIndex + image supplied together
    --------------------------------------------------- */
    if (hasImageIndex && hasImageString) {
      return next(
        createValidationError(
          `variants[${i}] cannot supply both 'image' and 'imageIndex'.`,
          "VARIANT_IMAGE_CONFLICT",
          `variants[${i}]`
        )
      );
    }

    /* ---------------------------------------------------
       imageIndex path
    --------------------------------------------------- */
    if (hasImageIndex) {
      const rawIndex = variant.imageIndex;

      if (!Number.isInteger(rawIndex)) {
        return next(
          createValidationError(
            `variants[${i}].imageIndex must be an integer.`,
            "VARIANT_IMAGE_INDEX_TYPE",
            `variants[${i}].imageIndex`
          )
        );
      }

      if (rawIndex < 0 || rawIndex >= primaryFiles.length) {
        return next(
          createValidationError(
            `variants[${i}].imageIndex ${rawIndex} is out of range (0-${primaryFiles.length - 1}).`,
            "VARIANT_IMAGE_INDEX_RANGE",
            `variants[${i}].imageIndex`
          )
        );
      }

      if (usedFileIndices.has(rawIndex)) {
        return next(
          createValidationError(
            `variants[${i}].imageIndex ${rawIndex} is already used by another variant.`,
            "VARIANT_IMAGE_INDEX_DUPLICATE",
            `variants[${i}].imageIndex`
          )
        );
      }

      variant.__uploadedImage = primaryFiles[rawIndex];
      usedFileIndices.add(rawIndex);

      delete variant.imageIndex;
      continue;
    }

    /* ---------------------------------------------------
       Sequential auto-assign path (only if variant has
       no `image` and no `imageIndex`)
    --------------------------------------------------- */
    if (!hasImageString) {
      while (
        cursor < primaryFiles.length &&
        usedFileIndices.has(cursor)
      ) {
        cursor += 1;
      }

      if (cursor < primaryFiles.length) {
        variant.__uploadedImage = primaryFiles[cursor];
        usedFileIndices.add(cursor);
        cursor += 1;
      }
    }
  }

  return next();
}

/* =========================================================
   ✅ EXTRACT INTERNAL FIELDS (FIXED)
   ---------------------------------------------------------
   Only strips internal fields for multipart requests.
   JSON requests keep `imageIndex` (which will then be
   rejected by unknown-field validation).
========================================================= */

function extractInternalVariantFields(req, res, next) {
  if (!isMultipartRequest(req)) return next();

  if (!Array.isArray(req.body?.variants)) return next();

  req.__variantInternal = req.body.variants.map((variant) => {
    if (!isPlainObject(variant)) return {};

    const internal = {
      uploadedImage: variant.__uploadedImage,
    };

    delete variant.__uploadedImage;
    delete variant.imageIndex;

    return internal;
  });

  return next();
}

/* =========================================================
   PRODUCT UUID VALIDATION
========================================================= */

function validateProductId(req, res, next) {
  const productId = req.params.productId;

  if (typeof productId !== "string") {
    return next(
      createValidationError(
        "Product ID is required.",
        "PRODUCT_ID_REQUIRED",
        "productId"
      )
    );
  }

  const normalizedProductId = productId.trim();

  if (normalizedProductId.length === 0) {
    return next(
      createValidationError(
        "Product ID is required.",
        "PRODUCT_ID_REQUIRED",
        "productId"
      )
    );
  }

  if (normalizedProductId.length !== UUID_LENGTH) {
    return next(
      createValidationError(
        "Product ID must contain exactly 36 characters.",
        "PRODUCT_ID_LENGTH",
        "productId"
      )
    );
  }

  if (!UUID_V4_REGEX.test(normalizedProductId)) {
    return next(
      createValidationError(
        "Product ID must be a valid UUID v4.",
        "PRODUCT_ID_INVALID",
        "productId"
      )
    );
  }

  req.params.productId = normalizedProductId.toLowerCase();

  return next();
}

/* =========================================================
   VARIANT UUID VALIDATION
========================================================= */

function validateVariantId(req, res, next) {
  const variantId = req.params.variantId;

  if (typeof variantId !== "string") {
    return next(
      createValidationError(
        "Variant ID is required.",
        "VARIANT_ID_REQUIRED",
        "variantId"
      )
    );
  }

  const normalizedVariantId = variantId.trim();

  if (normalizedVariantId.length === 0) {
    return next(
      createValidationError(
        "Variant ID is required.",
        "VARIANT_ID_REQUIRED",
        "variantId"
      )
    );
  }

  if (normalizedVariantId.length !== UUID_LENGTH) {
    return next(
      createValidationError(
        "Variant ID must contain exactly 36 characters.",
        "VARIANT_ID_LENGTH",
        "variantId"
      )
    );
  }

  if (!UUID_V4_REGEX.test(normalizedVariantId)) {
    return next(
      createValidationError(
        "Variant ID must be a valid UUID v4.",
        "VARIANT_ID_INVALID",
        "variantId"
      )
    );
  }

  req.params.variantId = normalizedVariantId.toLowerCase();

  return next();
}

/* =========================================================
   BODY VALIDATION
========================================================= */

function validateBody(req, res, next) {
  if (req.body === undefined || req.body === null) {
    return next(
      createValidationError(
        "Variant request body is required.",
        "VARIANT_BODY_REQUIRED"
      )
    );
  }

  if (!isPlainObject(req.body)) {
    return next(
      createValidationError(
        "Variant request body must be a plain object.",
        "VARIANT_BODY_TYPE"
      )
    );
  }

  /* ✅ Defer empty-body check to validateRequiredVariants for clearer errors */

  return next();
}

/* =========================================================
   FORBIDDEN FIELD VALIDATION
========================================================= */

function rejectForbiddenFields(req, res, next) {
  const forbiddenFields = Object.keys(req.body).filter((field) =>
    FORBIDDEN_FIELDS.has(field)
  );

  if (forbiddenFields.length > 0) {
    const error = createValidationError(
      "Client-controlled fields are not allowed.",
      "VARIANT_FORBIDDEN_FIELDS"
    );

    error.details = forbiddenFields.map((field) => ({
      field,
      message: `${field} is controlled by the server.`,
    }));

    return next(error);
  }

  return next();
}

/* =========================================================
   TOP-LEVEL FIELD VALIDATION
========================================================= */

function validateTopLevelFields(req, res, next) {
  const unknownFields = Object.keys(req.body).filter(
    (field) => !ALLOWED_BODY_FIELDS.has(field)
  );

  if (unknownFields.length > 0) {
    const error = createValidationError(
      "Variant request contains unsupported fields.",
      "VARIANT_UNKNOWN_BODY_FIELDS"
    );

    error.details = unknownFields.map((field) => ({
      field,
      message: `${field} is not allowed in the variant request.`,
    }));

    return next(error);
  }

  return next();
}

/* =========================================================
   REQUIRED variants*
========================================================= */

function validateRequiredVariants(req, res, next) {
  if (!Object.prototype.hasOwnProperty.call(req.body, "variants")) {
    return next(
      createValidationError(
        "variants is required.",
        "VARIANTS_REQUIRED",
        "variants"
      )
    );
  }

  if (req.body.variants === null || req.body.variants === undefined) {
    return next(
      createValidationError(
        "variants is required.",
        "VARIANTS_REQUIRED",
        "variants"
      )
    );
  }

  return next();
}

/* =========================================================
   VARIANTS ARRAY VALIDATION
========================================================= */

function validateVariantsArray(req, res, next) {
  const variants = req.body.variants;

  if (!Array.isArray(variants)) {
    return next(
      createValidationError(
        "variants must be an array.",
        "VARIANTS_TYPE",
        "variants"
      )
    );
  }

  if (variants.length > VARIANT_LIMITS.maxVariants) {
    return next(
      createValidationError(
        `variants must not contain more than ${VARIANT_LIMITS.maxVariants} variants.`,
        "VARIANTS_MAX_ITEMS",
        "variants"
      )
    );
  }

  return next();
}

/* =========================================================
   VARIANT ROW VALIDATION
========================================================= */

function validateVariantRows(req, res, next) {
  const variants = req.body.variants;

  for (let index = 0; index < variants.length; index += 1) {
    const variant = variants[index];
    const fieldPrefix = `variants[${index}]`;

    if (!isPlainObject(variant)) {
      return next(
        createValidationError(
          `${fieldPrefix} must be a plain object.`,
          "VARIANT_ROW_TYPE",
          fieldPrefix
        )
      );
    }

    if (Object.keys(variant).length === 0) {
      return next(
        createValidationError(
          `${fieldPrefix} cannot be empty.`,
          "VARIANT_ROW_EMPTY",
          fieldPrefix
        )
      );
    }

    /* ✅ Security: reject dangerous keys */
    if (hasDangerousKeys(variant)) {
      return next(
        createValidationError(
          `${fieldPrefix} contains forbidden object keys.`,
          "VARIANT_ROW_FORBIDDEN_KEYS",
          fieldPrefix
        )
      );
    }

    const unknownFields = Object.keys(variant).filter(
      (field) => !ALLOWED_VARIANT_FIELDS.has(field)
    );

    if (unknownFields.length > 0) {
      const error = createValidationError(
        `${fieldPrefix} contains unsupported fields.`,
        "VARIANT_UNKNOWN_FIELDS",
        fieldPrefix
      );

      error.details = unknownFields.map((field) => ({
        field: `${fieldPrefix}.${field}`,
        message: `${field} is not allowed in a variant.`,
      }));

      return next(error);
    }
  }

  return next();
}

/* =========================================================
   name*
========================================================= */

function validateVariantNames(req, res, next) {
  const variants = req.body.variants;

  for (let index = 0; index < variants.length; index += 1) {
    const variant = variants[index];
    const field = `variants[${index}].name`;

    if (variant.name === undefined || variant.name === null) {
      return next(
        createValidationError(
          `${field} is required.`,
          "VARIANT_NAME_REQUIRED",
          field
        )
      );
    }

    if (typeof variant.name !== "string") {
      return next(
        createValidationError(
          `${field} must be a string.`,
          "VARIANT_NAME_TYPE",
          field
        )
      );
    }

    const value = variant.name.trim();

    if (value.length === 0) {
      return next(
        createValidationError(
          `${field} cannot be empty.`,
          "VARIANT_NAME_EMPTY",
          field
        )
      );
    }

    if (containsControlCharacters(value)) {
      return next(
        createValidationError(
          `${field} contains invalid control characters.`,
          "VARIANT_NAME_CONTROL_CHARACTER",
          field
        )
      );
    }

    if (value.length < VARIANT_LIMITS.name.min) {
      return next(
        createValidationError(
          `${field} must contain at least ${VARIANT_LIMITS.name.min} characters.`,
          "VARIANT_NAME_MIN_LENGTH",
          field
        )
      );
    }

    if (value.length > VARIANT_LIMITS.name.max) {
      return next(
        createValidationError(
          `${field} must not exceed ${VARIANT_LIMITS.name.max} characters.`,
          "VARIANT_NAME_MAX_LENGTH",
          field
        )
      );
    }

    variant.name = value;
  }

  return next();
}

/* =========================================================
   price*
========================================================= */

function validateVariantPrices(req, res, next) {
  const variants = req.body.variants;

  for (let index = 0; index < variants.length; index += 1) {
    const variant = variants[index];
    const field = `variants[${index}].price`;

    if (variant.price === undefined || variant.price === null) {
      return next(
        createValidationError(
          `${field} is required.`,
          "VARIANT_PRICE_REQUIRED",
          field
        )
      );
    }

    if (typeof variant.price !== "number") {
      return next(
        createValidationError(
          `${field} must be a number.`,
          "VARIANT_PRICE_TYPE",
          field
        )
      );
    }

    if (!Number.isFinite(variant.price)) {
      return next(
        createValidationError(
          `${field} must be a finite number.`,
          "VARIANT_PRICE_INVALID",
          field
        )
      );
    }

    if (
      !hasValidDecimalPlaces(variant.price, VARIANT_LIMITS.price.decimals)
    ) {
      return next(
        createValidationError(
          `${field} must not contain more than ${VARIANT_LIMITS.price.decimals} decimal places.`,
          "VARIANT_PRICE_DECIMAL_PLACES",
          field
        )
      );
    }

    if (variant.price < VARIANT_LIMITS.price.min) {
      return next(
        createValidationError(
          `${field} must be at least ${VARIANT_LIMITS.price.min}.`,
          "VARIANT_PRICE_MIN",
          field
        )
      );
    }

    if (variant.price > VARIANT_LIMITS.price.max) {
      return next(
        createValidationError(
          `${field} must not exceed ${VARIANT_LIMITS.price.max}.`,
          "VARIANT_PRICE_MAX",
          field
        )
      );
    }
  }

  return next();
}

/* =========================================================
   stock*
========================================================= */

function validateVariantStocks(req, res, next) {
  const variants = req.body.variants;

  for (let index = 0; index < variants.length; index += 1) {
    const variant = variants[index];
    const field = `variants[${index}].stock`;

    if (variant.stock === undefined || variant.stock === null) {
      return next(
        createValidationError(
          `${field} is required.`,
          "VARIANT_STOCK_REQUIRED",
          field
        )
      );
    }

    if (typeof variant.stock !== "number") {
      return next(
        createValidationError(
          `${field} must be an integer.`,
          "VARIANT_STOCK_TYPE",
          field
        )
      );
    }

    if (!Number.isFinite(variant.stock)) {
      return next(
        createValidationError(
          `${field} must be a finite number.`,
          "VARIANT_STOCK_INVALID",
          field
        )
      );
    }

    if (!Number.isSafeInteger(variant.stock)) {
      return next(
        createValidationError(
          `${field} must be a safe integer.`,
          "VARIANT_STOCK_SAFE_INTEGER",
          field
        )
      );
    }

    if (variant.stock < VARIANT_LIMITS.stock.min) {
      return next(
        createValidationError(
          `${field} must be at least ${VARIANT_LIMITS.stock.min}.`,
          "VARIANT_STOCK_MIN",
          field
        )
      );
    }

    if (variant.stock > VARIANT_LIMITS.stock.max) {
      return next(
        createValidationError(
          `${field} must not exceed ${VARIANT_LIMITS.stock.max}.`,
          "VARIANT_STOCK_MAX",
          field
        )
      );
    }
  }

  return next();
}

/* =========================================================
   OPTIONAL STRING
========================================================= */

function validateOptionalString(variant, fieldName, limits, index) {
  const value = variant[fieldName];

  if (value === undefined || value === null) return null;

  const field = `variants[${index}].${fieldName}`;
  const codeBase = fieldName.toUpperCase();

  if (typeof value !== "string") {
    return createValidationError(
      `${field} must be a string.`,
      `VARIANT_${codeBase}_TYPE`,
      field
    );
  }

  const normalized = value.trim();

  if (normalized.length === 0) {
    return createValidationError(
      `${field} cannot be empty when supplied.`,
      `VARIANT_${codeBase}_EMPTY`,
      field
    );
  }

  if (containsControlCharacters(normalized)) {
    return createValidationError(
      `${field} contains invalid control characters.`,
      `VARIANT_${codeBase}_CONTROL_CHARACTER`,
      field
    );
  }

  if (normalized.length < limits.min) {
    return createValidationError(
      `${field} must contain at least ${limits.min} characters.`,
      `VARIANT_${codeBase}_MIN_LENGTH`,
      field
    );
  }

  if (normalized.length > limits.max) {
    return createValidationError(
      `${field} must not exceed ${limits.max} characters.`,
      `VARIANT_${codeBase}_MAX_LENGTH`,
      field
    );
  }

  variant[fieldName] = normalized;

  return null;
}

/* =========================================================
   OPTIONAL VARIANT STRING FIELDS
========================================================= */

function validateOptionalVariantFields(req, res, next) {
  const variants = req.body.variants;

  const fieldLimits = {
    color: VARIANT_LIMITS.color,
    size: VARIANT_LIMITS.size,
    material: VARIANT_LIMITS.material,
    weight: VARIANT_LIMITS.weight,
  };

  for (let index = 0; index < variants.length; index += 1) {
    const variant = variants[index];

    for (const [fieldName, limits] of Object.entries(fieldLimits)) {
      const error = validateOptionalString(
        variant,
        fieldName,
        limits,
        index
      );

      if (error) return next(error);
    }
  }

  return next();
}

/* =========================================================
   UNIT
========================================================= */

function validateVariantUnits(req, res, next) {
  const variants = req.body.variants;

  for (let index = 0; index < variants.length; index += 1) {
    const variant = variants[index];

    if (variant.unit === undefined || variant.unit === null) {
      variant.unit = "PCS";
      continue;
    }

    const field = `variants[${index}].unit`;

    if (typeof variant.unit !== "string") {
      return next(
        createValidationError(
          `${field} must be a string.`,
          "VARIANT_UNIT_TYPE",
          field
        )
      );
    }

    const normalized = variant.unit.trim().replace(/\s+/g, " ").toUpperCase();

    if (normalized.length === 0) {
      return next(
        createValidationError(
          `${field} cannot be empty when supplied.`,
          "VARIANT_UNIT_EMPTY",
          field
        )
      );
    }

    if (containsControlCharacters(normalized)) {
      return next(
        createValidationError(
          `${field} contains invalid control characters.`,
          "VARIANT_UNIT_CONTROL_CHARACTER",
          field
        )
      );
    }

    if (
      normalized.length < VARIANT_LIMITS.unit.min ||
      normalized.length > VARIANT_LIMITS.unit.max
    ) {
      return next(
        createValidationError(
          `${field} must contain ${VARIANT_LIMITS.unit.min}-${VARIANT_LIMITS.unit.max} characters.`,
          "VARIANT_UNIT_LENGTH",
          field
        )
      );
    }

    variant.unit = normalized;
  }

  return next();
}

/* =========================================================
   OLD PRICE
========================================================= */

function validateVariantOldPrices(req, res, next) {
  const variants = req.body.variants;

  for (let index = 0; index < variants.length; index += 1) {
    const variant = variants[index];

    if (variant.oldPrice === undefined || variant.oldPrice === null) {
      continue;
    }

    const field = `variants[${index}].oldPrice`;

    if (typeof variant.oldPrice !== "number") {
      return next(
        createValidationError(
          `${field} must be a number.`,
          "VARIANT_OLD_PRICE_TYPE",
          field
        )
      );
    }

    if (!Number.isFinite(variant.oldPrice)) {
      return next(
        createValidationError(
          `${field} must be a finite number.`,
          "VARIANT_OLD_PRICE_INVALID",
          field
        )
      );
    }

    if (
      !hasValidDecimalPlaces(
        variant.oldPrice,
        VARIANT_LIMITS.oldPrice.decimals
      )
    ) {
      return next(
        createValidationError(
          `${field} must not contain more than ${VARIANT_LIMITS.oldPrice.decimals} decimal places.`,
          "VARIANT_OLD_PRICE_DECIMAL_PLACES",
          field
        )
      );
    }

    if (variant.oldPrice < VARIANT_LIMITS.oldPrice.min) {
      return next(
        createValidationError(
          `${field} must be at least ${VARIANT_LIMITS.oldPrice.min}.`,
          "VARIANT_OLD_PRICE_MIN",
          field
        )
      );
    }

    if (variant.oldPrice > VARIANT_LIMITS.oldPrice.max) {
      return next(
        createValidationError(
          `${field} must not exceed ${VARIANT_LIMITS.oldPrice.max}.`,
          "VARIANT_OLD_PRICE_MAX",
          field
        )
      );
    }

    if (
      typeof variant.price === "number" &&
      variant.oldPrice < variant.price
    ) {
      return next(
        createValidationError(
          `${field} must be greater than or equal to price.`,
          "VARIANT_OLD_PRICE_RANGE",
          field
        )
      );
    }
  }

  return next();
}

/* =========================================================
   IMAGE
========================================================= */

function validateVariantImages(req, res, next) {
  const variants = req.body.variants;

  for (let index = 0; index < variants.length; index += 1) {
    const variant = variants[index];

    if (variant.image === undefined || variant.image === null) {
      continue;
    }

    const field = `variants[${index}].image`;

    if (typeof variant.image !== "string") {
      return next(
        createValidationError(
          `${field} must be a string.`,
          "VARIANT_IMAGE_TYPE",
          field
        )
      );
    }

    const normalized = variant.image.trim();

    if (normalized.length === 0) {
      return next(
        createValidationError(
          `${field} cannot be empty when supplied.`,
          "VARIANT_IMAGE_EMPTY",
          field
        )
      );
    }

    if (containsControlCharacters(normalized)) {
      return next(
        createValidationError(
          `${field} contains invalid control characters.`,
          "VARIANT_IMAGE_CONTROL_CHARACTER",
          field
        )
      );
    }

    if (
      normalized.length < VARIANT_LIMITS.image.min ||
      normalized.length > VARIANT_LIMITS.image.max
    ) {
      return next(
        createValidationError(
          `${field} must contain ${VARIANT_LIMITS.image.min}-${VARIANT_LIMITS.image.max} characters.`,
          "VARIANT_IMAGE_LENGTH",
          field
        )
      );
    }

    if (!isValidImagePath(normalized)) {
      return next(
        createValidationError(
          `${field} must be a valid HTTP/HTTPS URL or relative path.`,
          "VARIANT_IMAGE_URL",
          field
        )
      );
    }

    variant.image = normalized;
  }

  return next();
}

/* =========================================================
   STATUS
========================================================= */

function validateVariantStatuses(req, res, next) {
  const variants = req.body.variants;

  for (let index = 0; index < variants.length; index += 1) {
    const variant = variants[index];

    if (variant.status === undefined || variant.status === null) {
      variant.status = "ACTIVE";
      continue;
    }

    const field = `variants[${index}].status`;

    if (typeof variant.status !== "string") {
      return next(
        createValidationError(
          `${field} must be a string.`,
          "VARIANT_STATUS_TYPE",
          field
        )
      );
    }

    const normalized = variant.status.trim().toUpperCase();

    if (normalized.length === 0) {
      return next(
        createValidationError(
          `${field} cannot be empty when supplied.`,
          "VARIANT_STATUS_EMPTY",
          field
        )
      );
    }

    if (containsControlCharacters(normalized)) {
      return next(
        createValidationError(
          `${field} contains invalid control characters.`,
          "VARIANT_STATUS_CONTROL_CHARACTER",
          field
        )
      );
    }

    if (!VARIANT_STATUSES.has(normalized)) {
      return next(
        createValidationError(
          `${field} must be ACTIVE or INACTIVE.`,
          "VARIANT_STATUS_INVALID",
          field
        )
      );
    }

    variant.status = normalized;
  }

  return next();
}

/* =========================================================
   SKU
========================================================= */

function validateVariantSKUs(req, res, next) {
  const variants = req.body.variants;

  for (let index = 0; index < variants.length; index += 1) {
    const variant = variants[index];

    if (variant.sku === undefined || variant.sku === null) {
      continue;
    }

    const field = `variants[${index}].sku`;

    if (typeof variant.sku !== "string") {
      return next(
        createValidationError(
          `${field} must be a string.`,
          "VARIANT_SKU_TYPE",
          field
        )
      );
    }

    const sku = variant.sku.trim().toUpperCase();

    if (sku.length === 0) {
      return next(
        createValidationError(
          `${field} cannot be empty when supplied.`,
          "VARIANT_SKU_EMPTY",
          field
        )
      );
    }

    if (containsControlCharacters(sku)) {
      return next(
        createValidationError(
          `${field} contains invalid control characters.`,
          "VARIANT_SKU_CONTROL_CHARACTER",
          field
        )
      );
    }

    if (sku.length < VARIANT_LIMITS.sku.min) {
      return next(
        createValidationError(
          `${field} must contain at least ${VARIANT_LIMITS.sku.min} characters.`,
          "VARIANT_SKU_MIN_LENGTH",
          field
        )
      );
    }

    if (sku.length > VARIANT_LIMITS.sku.max) {
      return next(
        createValidationError(
          `${field} must not exceed ${VARIANT_LIMITS.sku.max} characters.`,
          "VARIANT_SKU_MAX_LENGTH",
          field
        )
      );
    }

    if (!SKU_REGEX.test(sku)) {
      return next(
        createValidationError(
          `${field} contains invalid characters. Only A-Z, 0-9, underscore and hyphen are allowed.`,
          "VARIANT_SKU_INVALID",
          field
        )
      );
    }

    variant.sku = sku;
  }

  return next();
}

/* =========================================================
   ATTRIBUTES
========================================================= */

function validateVariantAttributes(req, res, next) {
  const variants = req.body.variants;

  for (let index = 0; index < variants.length; index += 1) {
    const variant = variants[index];

    if (variant.attributes === undefined || variant.attributes === null) {
      continue;
    }

    const field = `variants[${index}].attributes`;

    if (!isPlainObject(variant.attributes)) {
      return next(
        createValidationError(
          `${field} must be a plain object.`,
          "VARIANT_ATTRIBUTES_TYPE",
          field
        )
      );
    }

    const keys = Object.keys(variant.attributes);

    if (keys.length > VARIANT_LIMITS.maxAttributes) {
      return next(
        createValidationError(
          `${field} must not contain more than ${VARIANT_LIMITS.maxAttributes} attributes.`,
          "VARIANT_ATTRIBUTES_MAX_ITEMS",
          field
        )
      );
    }

    const normalizedAttributes = {};
    const normalizedKeys = new Set();

    for (const originalKey of keys) {
      const attributeField = `${field}.${originalKey}`;

      /* ✅ Security: reject dangerous attribute names */
      if (FORBIDDEN_OBJECT_KEYS.has(originalKey)) {
        return next(
          createValidationError(
            `${attributeField} uses a forbidden attribute name.`,
            "VARIANT_ATTRIBUTE_KEY_FORBIDDEN",
            attributeField
          )
        );
      }

      const normalizedKey = originalKey.trim().replace(/\s+/g, " ");

      if (normalizedKey.length === 0) {
        return next(
          createValidationError(
            `${field} contains an empty attribute name.`,
            "VARIANT_ATTRIBUTE_KEY_EMPTY",
            field
          )
        );
      }

      if (containsControlCharacters(normalizedKey)) {
        return next(
          createValidationError(
            `${attributeField} contains invalid control characters.`,
            "VARIANT_ATTRIBUTE_KEY_CONTROL_CHARACTER",
            attributeField
          )
        );
      }

      if (normalizedKey.length < VARIANT_LIMITS.attributeKey.min) {
        return next(
          createValidationError(
            `${attributeField} must contain at least ${VARIANT_LIMITS.attributeKey.min} character.`,
            "VARIANT_ATTRIBUTE_KEY_MIN",
            attributeField
          )
        );
      }

      if (normalizedKey.length > VARIANT_LIMITS.attributeKey.max) {
        return next(
          createValidationError(
            `${attributeField} must not exceed ${VARIANT_LIMITS.attributeKey.max} characters.`,
            "VARIANT_ATTRIBUTE_KEY_MAX",
            attributeField
          )
        );
      }

      const duplicateKey = normalizedKey.toLowerCase();

      if (normalizedKeys.has(duplicateKey)) {
        return next(
          createValidationError(
            `${attributeField} duplicates another attribute key.`,
            "VARIANT_ATTRIBUTE_KEY_DUPLICATE",
            attributeField
          )
        );
      }

      normalizedKeys.add(duplicateKey);

      const value = variant.attributes[originalKey];

      if (
        typeof value !== "string" &&
        typeof value !== "number" &&
        typeof value !== "boolean"
      ) {
        return next(
          createValidationError(
            `${attributeField} must be a string, number, or boolean.`,
            "VARIANT_ATTRIBUTE_VALUE_TYPE",
            attributeField
          )
        );
      }

      /* NUMBER */
      if (typeof value === "number") {
        if (!Number.isFinite(value)) {
          return next(
            createValidationError(
              `${attributeField} must contain a finite number.`,
              "VARIANT_ATTRIBUTE_VALUE_NUMBER_INVALID",
              attributeField
            )
          );
        }

        if (
          value < VARIANT_LIMITS.attributeNumber.min ||
          value > VARIANT_LIMITS.attributeNumber.max
        ) {
          return next(
            createValidationError(
              `${attributeField} must be between ${VARIANT_LIMITS.attributeNumber.min} and ${VARIANT_LIMITS.attributeNumber.max}.`,
              "VARIANT_ATTRIBUTE_VALUE_NUMBER_RANGE",
              attributeField
            )
          );
        }

        if (
          !hasValidDecimalPlaces(
            value,
            VARIANT_LIMITS.attributeNumber.decimals
          )
        ) {
          return next(
            createValidationError(
              `${attributeField} cannot have more than ${VARIANT_LIMITS.attributeNumber.decimals} decimal places.`,
              "VARIANT_ATTRIBUTE_VALUE_NUMBER_DECIMAL_PLACES",
              attributeField
            )
          );
        }

        normalizedAttributes[normalizedKey] = value;
        continue;
      }

      /* BOOLEAN */
      if (typeof value === "boolean") {
        normalizedAttributes[normalizedKey] = value;
        continue;
      }

      /* STRING */
      const normalizedValue = value.trim();

      if (containsControlCharacters(normalizedValue)) {
        return next(
          createValidationError(
            `${attributeField} contains invalid control characters.`,
            "VARIANT_ATTRIBUTE_VALUE_CONTROL_CHARACTER",
            attributeField
          )
        );
      }

      if (normalizedValue.length < VARIANT_LIMITS.attributeValue.min) {
        return next(
          createValidationError(
            `${attributeField} must contain at least ${VARIANT_LIMITS.attributeValue.min} character(s).`,
            "VARIANT_ATTRIBUTE_VALUE_MIN",
            attributeField
          )
        );
      }

      if (normalizedValue.length > VARIANT_LIMITS.attributeValue.max) {
        return next(
          createValidationError(
            `${attributeField} must not exceed ${VARIANT_LIMITS.attributeValue.max} characters.`,
            "VARIANT_ATTRIBUTE_VALUE_MAX",
            attributeField
          )
        );
      }

      normalizedAttributes[normalizedKey] = normalizedValue;
    }

    variant.attributes = normalizedAttributes;
  }

  return next();
}

/* =========================================================
   CONTROL CHARACTERS (FINAL PASS)
========================================================= */

function validateNoControlCharacters(req, res, next) {
  const variants = req.body.variants;

  const stringFields = [
    "name",
    "sku",
    "unit",
    "image",
    "status",
    "color",
    "size",
    "material",
    "weight",
  ];

  for (let index = 0; index < variants.length; index += 1) {
    const variant = variants[index];

    for (const fieldName of stringFields) {
      const value = variant[fieldName];

      if (containsControlCharacters(value)) {
        return next(
          createValidationError(
            `variants[${index}].${fieldName} contains invalid control characters.`,
            "VARIANT_CONTROL_CHARACTER",
            `variants[${index}].${fieldName}`
          )
        );
      }
    }

    if (isPlainObject(variant.attributes)) {
      for (const [key, value] of Object.entries(variant.attributes)) {
        if (containsControlCharacters(key)) {
          return next(
            createValidationError(
              `variants[${index}].attributes contains an invalid attribute key.`,
              "VARIANT_ATTRIBUTE_KEY_CONTROL_CHARACTER",
              `variants[${index}].attributes`
            )
          );
        }

        if (containsControlCharacters(value)) {
          return next(
            createValidationError(
              `variants[${index}].attributes.${key} contains invalid control characters.`,
              "VARIANT_ATTRIBUTE_VALUE_CONTROL_CHARACTER",
              `variants[${index}].attributes.${key}`
            )
          );
        }
      }
    }
  }

  return next();
}

/* =========================================================
   CENTRAL VALIDATOR
   ---------------------------------------------------------
   Runs validator but does NOT overwrite req.body.variants.
   Stores result on req.centralValidatedVariants so the
   controller can use either.
========================================================= */

function validateWithCentralValidator(req, res, next) {
  try {
    const result = validateVariantArray(req.body.variants);

    if (result === false) {
      return next(
        createValidationError(
          "Variant validation failed.",
          "PRODUCT_VARIANT_VALIDATION_ERROR"
        )
      );
    }

    if (result && result.valid === false) {
      const error = createValidationError(
        "Variant validation failed.",
        "PRODUCT_VARIANT_VALIDATION_ERROR"
      );

      error.details = result.errors || {};
      return next(error);
    }

    if (result && result.success === false) {
      const error = createValidationError(
        "Variant validation failed.",
        "PRODUCT_VARIANT_VALIDATION_ERROR"
      );

      error.details = result.errors || {};
      return next(error);
    }

    if (
      result &&
      result.errors &&
      Object.keys(result.errors).length > 0
    ) {
      const error = createValidationError(
        "Variant validation failed.",
        "PRODUCT_VARIANT_VALIDATION_ERROR"
      );

      error.details = result.errors;
      return next(error);
    }

    /* ✅ Store result; do not overwrite req.body.variants */
    if (result && typeof result === "object") {
      req.centralValidatedVariants =
        result.normalized ?? result.data ?? req.body.variants;
    } else {
      req.centralValidatedVariants = req.body.variants;
    }

    return next();
  } catch (error) {
    return next(error);
  }
}

/* =========================================================
   POST
========================================================= */

router.post(
  "/:productId/variants",

  uploadVariantMixed,
  handleMulterError,

  parseVariantsFieldFromMultipart,
  processUploadedImages,
  attachUploadedImages,
  extractInternalVariantFields,

  validateProductId,
  validateBody,
  rejectForbiddenFields,
  validateTopLevelFields,
  validateRequiredVariants,
  validateVariantsArray,
  validateVariantRows,

  validateVariantNames,
  validateVariantPrices,
  validateVariantStocks,
  validateVariantSKUs,
  validateOptionalVariantFields,
  validateVariantUnits,
  validateVariantOldPrices,
  validateVariantImages,
  validateVariantStatuses,
  validateVariantAttributes,
  validateNoControlCharacters,

  validateWithCentralValidator,

  productVariantController.saveVariants
);

/* =========================================================
   GET
========================================================= */

router.get(
  "/:productId/variants",
  validateProductId,
  productVariantController.listVariants
);

/* =========================================================
   DELETE
========================================================= */

router.delete(
  "/:productId/variants/:variantId",
  validateProductId,
  validateVariantId,
  productVariantController.deleteVariant
);

/* =========================================================
   EXPORT
========================================================= */

module.exports = router;