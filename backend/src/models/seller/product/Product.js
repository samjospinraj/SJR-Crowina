"use strict";

const { DataTypes } = require("sequelize");
const { sequelize } = require("../../../config/db");

/*
=========================================================
SJR CROWNIA — PRODUCT MODEL
FILE: src/models/seller/product/Product.js

CURRENCY POLICY
---------------------------------------------------------
* Only Indian Rupee (INR) is allowed.
* Any other currency value (USD, EUR, GBP, ...) is rejected
  with a clear validation error.

REVISION NOTES
---------------------------------------------------------
* Added SEO fields (slug, metaTitle, metaDescription, metaKeywords)
* Added media fields (thumbnail, images)
* Added shipping/logistics fields (weightGrams, lengthCm, widthCm,
  heightCm, warrantyPeriodDays, isReturnable)
* Added India GST field (hsnCode)
* Added lifecycle fields (publishedAt, rejectionReason,
  viewCount, soldCount, isFeatured)
* Added logical validations:
    - FOOD_DAIRY (non-draft) requires FSSAI, batch number,
      manufacturing date and expiry date.
    - ACTIVE requires a thumbnail, sets publishedAt, and rejects
      already-expired food products.
    - PENDING food products are also rejected when already expired.
    - REJECTED requires a rejectionReason.
    - discountPercent is auto-filled from oldPrice/price when
      missing, and validated for consistency when provided.
    - discountPercent > 0 requires oldPrice to be present.
    - manufacturingDate cannot be in the future.
    - slug is auto-generated from name if omitted.
* SKU is now unique PER SELLER (uq_products_seller_sku) instead
  of globally, which is the correct behavior for a multi-seller
  marketplace.
* Added null-coalescing setters for optional DECIMAL / DATE /
  DATEONLY fields so that empty form values become NULL.
=========================================================
*/

/* =========================================================
   PRODUCT TYPES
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

/* ---------------------------------------------------------
   PRODUCT TYPES THAT ARE STRICTLY FOOD (FSSAI REQUIRED)
--------------------------------------------------------- */

const FOOD_PRODUCT_TYPES = Object.freeze(["FOOD_DAIRY"]);

/* =========================================================
   PRODUCT STATUSES
========================================================= */

const PRODUCT_STATUSES = Object.freeze([
  "DRAFT",
  "PENDING",
  "ACTIVE",
  "INACTIVE",
  "REJECTED",
]);

/* =========================================================
   CURRENCY
   ---------------------------------------------------------
   INDIA ONLY.
   Only "INR" is allowed. Add more codes here only if the
   business decision changes.
========================================================= */

const DEFAULT_CURRENCY = "INR";
const ALLOWED_CURRENCIES = Object.freeze(["INR"]);
const CURRENCY_MIN_LENGTH = 3;
const CURRENCY_MAX_LENGTH = 10;

/* =========================================================
   CONSTANTS
========================================================= */

const MAX_PRICE = 9999999999.99;
const MAX_STOCK = 1000000000;
const MAX_LOW_STOCK_ALERT = 1000000000;
const MAX_MINIMUM_ORDER_QTY = 10;

const MAX_IMAGES = 20;
const MAX_TAGS = 20;
const MAX_META_KEYWORDS = 30;

const MAX_WEIGHT_GRAMS = 9999999.999;
const MAX_DIMENSION_CM = 999999.99;
const MAX_WARRANTY_DAYS = 3650;

const MAX_VIEW_COUNT = 2147483647;
const MAX_SOLD_COUNT = 2147483647;

const IMAGE_URL_MAX_LENGTH = 500;

/* =========================================================
   HELPERS
========================================================= */

function emptyToNull(value) {
  if (value === undefined || value === null) return value;
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed === "" ? null : trimmed;
  }
  return value;
}

function validateUUIDV4(value, fieldName) {
  if (value === null || value === undefined || value === "") return;

  const uuidV4Regex =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

  if (!uuidV4Regex.test(String(value))) {
    throw new Error(`${fieldName} must be a valid UUID v4.`);
  }
}

function validateFiniteNumber(value, fieldName) {
  if (value === null || value === undefined || value === "") return;

  const number = Number(value);

  if (!Number.isFinite(number)) {
    throw new Error(`${fieldName} must be a valid number.`);
  }
}

function isValidHttpUrl(value) {
  if (typeof value !== "string" || value.trim() === "") return false;
  try {
    const url = new URL(value.trim());
    return url.protocol === "http:" || url.protocol === "https:";
  } catch (_err) {
    return false;
  }
}

function isValidProductImageUrl(value) {
  if (isValidHttpUrl(value)) return true;
  return (
    typeof value === "string" &&
    /^\/(?!\/)[^\s\\]+$/.test(value.trim())
  );
}

function slugify(text) {
  if (text === null || text === undefined) return "";
  return String(text)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 220);
}

/* =========================================================
   MODEL
========================================================= */

const Product = sequelize.define(
  "Product",
  {
    /* =====================================================
       ID *
    ===================================================== */

    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,

      validate: {
        notNull: { msg: "Product ID is required." },
        isUUID: {
          args: 4,
          msg: "Product ID must be a valid UUID v4.",
        },
      },
    },

    /* =====================================================
       SELLER ID *
    ===================================================== */

    sellerId: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: false,
      comment: "Authenticated seller ID from seller JWT",

      validate: {
        notNull: { msg: "Seller is required." },
        isInt: { msg: "Seller ID must be a valid integer." },
        min: {
          args: [1],
          msg: "Seller ID must be greater than 0.",
        },
      },
    },

    /* =====================================================
       PRODUCT TYPE *
    ===================================================== */

    productType: {
      type: DataTypes.STRING(40),
      allowNull: false,

      set(value) {
        this.setDataValue(
          "productType",
          typeof value === "string" ? value.trim().toUpperCase() : value
        );
      },

      validate: {
        notNull: { msg: "Product type is required." },
        notEmpty: { msg: "Product type cannot be empty." },
        len: {
          args: [2, 40],
          msg: "Product type must be between 2 and 40 characters.",
        },
        isIn: {
          args: [PRODUCT_TYPES],
          msg:
            "Invalid product type. Allowed values: " +
            PRODUCT_TYPES.join(", ") +
            ".",
        },
      },
    },

    /* =====================================================
       CATEGORY ID *
    ===================================================== */

    categoryId: {
      type: DataTypes.UUID,
      allowNull: false,

      validate: {
        notNull: { msg: "Category is required." },
        notEmpty: { msg: "Category cannot be empty." },
        isUUID: {
          args: 4,
          msg: "Category ID must be a valid UUID v4.",
        },
      },
    },

    /* =====================================================
       SUBCATEGORY ID
    ===================================================== */

    subcategoryId: {
      type: DataTypes.UUID,
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue("subcategoryId", emptyToNull(value));
      },

      validate: {
        isUUID(value) {
          validateUUIDV4(value, "Subcategory ID");
        },
      },
    },

    /* =====================================================
       SUB-SUBCATEGORY ID
    ===================================================== */

    subSubcategoryId: {
      type: DataTypes.UUID,
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue("subSubcategoryId", emptyToNull(value));
      },

      validate: {
        isUUID(value) {
          validateUUIDV4(value, "Sub-subcategory ID");
        },
      },
    },

    /* =====================================================
       NAME *
    ===================================================== */

    name: {
      type: DataTypes.STRING(180),
      allowNull: false,

      set(value) {
        this.setDataValue(
          "name",
          typeof value === "string" ? value.trim() : value
        );
      },

      validate: {
        notNull: { msg: "Product name is required." },
        notEmpty: { msg: "Product name cannot be empty." },
        len: {
          args: [2, 180],
          msg: "Product name must be between 2 and 180 characters.",
        },
      },
    },

    /* =====================================================
       SLUG (SEO-friendly, unique per seller)
       -----------------------------------------------------
       * Auto-generated from name in beforeValidate when empty.
       * Lowercase, hyphens only.
       * Unique per seller (uq_products_seller_slug).
    ===================================================== */

    slug: {
      type: DataTypes.STRING(220),
      allowNull: true,
      defaultValue: null,

      set(value) {
        if (
          value === null ||
          value === undefined ||
          String(value).trim() === ""
        ) {
          this.setDataValue("slug", null);
          return;
        }
        this.setDataValue("slug", slugify(value));
      },

      validate: {
        len: {
          args: [2, 220],
          msg: "Slug must be between 2 and 220 characters.",
        },
        isValidSlug(value) {
          if (value === null || value === undefined) return;
          if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)) {
            throw new Error(
              "Slug can contain only lowercase letters, numbers, and single hyphens."
            );
          }
        },
      },
    },

    /* =====================================================
       BRAND
    ===================================================== */

    brand: {
      type: DataTypes.STRING(120),
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue("brand", emptyToNull(value));
      },

      validate: {
        len: {
          args: [2, 120],
          msg: "Brand must be between 2 and 120 characters.",
        },
      },
    },

    /* =====================================================
       SKU
    ===================================================== */

    sku: {
      type: DataTypes.STRING(100),
      allowNull: true,
      defaultValue: null,

      set(value) {
        if (
          value === null ||
          value === undefined ||
          String(value).trim() === ""
        ) {
          this.setDataValue("sku", null);
          return;
        }
        this.setDataValue("sku", String(value).trim().toUpperCase());
      },

      validate: {
        len: {
          args: [2, 100],
          msg: "SKU must be between 2 and 100 characters.",
        },
        isValidSKU(value) {
          if (value === null || value === undefined) return;
          if (!/^[A-Z0-9_-]+$/.test(value)) {
            throw new Error(
              "SKU can contain only letters, numbers, hyphens and underscores."
            );
          }
        },
      },
    },

    /* =====================================================
       BATCH NUMBER
    ===================================================== */

    batchNumber: {
      type: DataTypes.STRING(100),
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue("batchNumber", emptyToNull(value));
      },

      validate: {
        len: {
          args: [1, 100],
          msg: "Batch number must be between 1 and 100 characters.",
        },
      },
    },

    /* =====================================================
       FSSAI LICENSE NUMBER
    ===================================================== */

    fssaiLicenseNumber: {
      type: DataTypes.STRING(100),
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue(
          "fssaiLicenseNumber",
          value === null ||
            value === undefined ||
            String(value).trim() === ""
            ? null
            : String(value).trim().toUpperCase()
        );
      },

      validate: {
        len: {
          args: [5, 100],
          msg:
            "FSSAI / Food License Number must be between 5 and 100 characters.",
        },
      },
    },

    /* =====================================================
       HSN CODE (INDIA GST)
       -----------------------------------------------------
       * Optional string; format: digits and letters.
       * Typically 4–8 digits for goods.
    ===================================================== */

    hsnCode: {
      type: DataTypes.STRING(20),
      allowNull: true,
      defaultValue: null,

      set(value) {
        if (
          value === null ||
          value === undefined ||
          String(value).trim() === ""
        ) {
          this.setDataValue("hsnCode", null);
          return;
        }
        this.setDataValue("hsnCode", String(value).trim().toUpperCase());
      },

      validate: {
        len: {
          args: [4, 20],
          msg: "HSN code must be between 4 and 20 characters.",
        },
        isValidHsn(value) {
          if (value === null || value === undefined) return;
          if (!/^[0-9A-Z]+$/.test(value)) {
            throw new Error(
              "HSN code can contain only letters and numbers."
            );
          }
        },
      },
    },

    /* =====================================================
       STATUS *
    ===================================================== */

    status: {
      type: DataTypes.ENUM(...PRODUCT_STATUSES),
      allowNull: false,
      defaultValue: "DRAFT",

      validate: {
        notNull: { msg: "Product status is required." },
        isIn: {
          args: [PRODUCT_STATUSES],
          msg:
            "Invalid product status. Allowed values: " +
            PRODUCT_STATUSES.join(", ") +
            ".",
        },
      },
    },

    /* =====================================================
       PRICE *
    ===================================================== */

    price: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,

      validate: {
        notNull: { msg: "Price is required." },
        isDecimal: { msg: "Price must be a valid decimal number." },
        min: {
          args: [0.01],
          msg: "Price must be at least 0.01.",
        },
        max: {
          args: [MAX_PRICE],
          msg: "Price cannot exceed 9,999,999,999.99.",
        },
        isFinitePrice(value) {
          validateFiniteNumber(value, "Price");
        },
      },
    },

    /* =====================================================
       OLD PRICE
       -----------------------------------------------------
       Setter converts "" → null so HTML form submissions
       don't trigger confusing decimal validation errors.
    ===================================================== */

    oldPrice: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue("oldPrice", emptyToNull(value));
      },

      validate: {
        isDecimal: { msg: "Old price must be a valid decimal number." },
        min: {
          args: [0.01],
          msg: "Old price must be at least 0.01.",
        },
        max: {
          args: [MAX_PRICE],
          msg: "Old price cannot exceed 9,999,999,999.99.",
        },
        isFiniteOldPrice(value) {
          validateFiniteNumber(value, "Old price");
        },
        greaterThanOrEqualPrice(value) {
          if (
            value === null ||
            value === undefined ||
            this.price === null ||
            this.price === undefined
          ) {
            return;
          }

          const oldPriceNumber = Number(value);
          const priceNumber = Number(this.price);

          if (
            Number.isFinite(oldPriceNumber) &&
            Number.isFinite(priceNumber) &&
            oldPriceNumber < priceNumber
          ) {
            throw new Error(
              "Old price must be greater than or equal to the current price."
            );
          }
        },
      },
    },

    /* =====================================================
       DISCOUNT %
    ===================================================== */

    discountPercent: {
      type: DataTypes.DECIMAL(5, 2),
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue("discountPercent", emptyToNull(value));
      },

      validate: {
        isDecimal: {
          msg: "Discount must be a valid decimal number.",
        },
        min: { args: [0], msg: "Discount cannot be negative." },
        max: { args: [100], msg: "Discount cannot exceed 100%." },
        isFiniteDiscount(value) {
          validateFiniteNumber(value, "Discount");
        },
      },
    },

    /* =====================================================
       TAX / GST %
    ===================================================== */

    taxPercent: {
      type: DataTypes.DECIMAL(5, 2),
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue("taxPercent", emptyToNull(value));
      },

      validate: {
        isDecimal: {
          msg: "Tax percentage must be a valid decimal number.",
        },
        min: { args: [0], msg: "Tax cannot be negative." },
        max: { args: [100], msg: "Tax cannot exceed 100%." },
        isFiniteTax(value) {
          validateFiniteNumber(value, "Tax percentage");
        },
      },
    },

    /* =====================================================
       CURRENCY — INDIA ONLY (INR)
       -----------------------------------------------------
       * Only "INR" is allowed.
       * Any other value (USD, EUR, GBP, ...) is rejected.
       * Empty / null / undefined → "INR".
       * Always uppercased.
    ===================================================== */

    currency: {
      type: DataTypes.STRING(CURRENCY_MAX_LENGTH),
      allowNull: false,
      defaultValue: DEFAULT_CURRENCY,

      set(value) {
        if (
          value === null ||
          value === undefined ||
          String(value).trim() === ""
        ) {
          this.setDataValue("currency", DEFAULT_CURRENCY);
          return;
        }

        this.setDataValue("currency", String(value).trim().toUpperCase());
      },

      validate: {
        notNull: {
          msg: "Currency is required.",
        },

        notEmpty: {
          msg: "Currency cannot be empty.",
        },

        len: {
          args: [CURRENCY_MIN_LENGTH, CURRENCY_MAX_LENGTH],
          msg: "Currency must be between 3 and 10 characters.",
        },

        isIn: {
          args: [ALLOWED_CURRENCIES],
          msg:
            "Only Indian Rupee (INR) is allowed. Received an unsupported currency.",
        },

        isValidCurrency(value) {
          if (value === null || value === undefined) return;
          if (!/^[A-Z0-9]+$/.test(value)) {
            throw new Error("Currency may contain only letters and numbers.");
          }
        },
      },
    },

    /* =====================================================
       STOCK QUANTITY *
    ===================================================== */

    stockQuantity: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,

      validate: {
        notNull: { msg: "Stock quantity is required." },
        isInt: { msg: "Stock quantity must be a whole number." },
        min: {
          args: [0],
          msg: "Stock quantity cannot be negative.",
        },
        max: {
          args: [MAX_STOCK],
          msg: "Stock quantity cannot exceed 1,000,000,000.",
        },
      },
    },

    /* =====================================================
       LOW STOCK ALERT *
    ===================================================== */

    lowStockAlert: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 5,

      validate: {
        notNull: { msg: "Low stock alert is required." },
        isInt: { msg: "Low stock alert must be a whole number." },
        min: {
          args: [0],
          msg: "Low stock alert cannot be negative.",
        },
        max: {
          args: [MAX_LOW_STOCK_ALERT],
          msg: "Low stock alert cannot exceed 1,000,000,000.",
        },
      },
    },

    /* =====================================================
       MINIMUM ORDER QUANTITY *
    ===================================================== */

    minimumOrderQty: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 1,

      validate: {
        notNull: {
          msg: "Minimum order quantity is required.",
        },
        isInt: {
          msg: "Minimum order quantity must be a whole number.",
        },
        min: {
          args: [1],
          msg: "Minimum order quantity must be at least 1.",
        },
        max: {
          args: [MAX_MINIMUM_ORDER_QTY],
          msg: "Minimum order quantity cannot exceed 10.",
        },
      },
    },

    /* =====================================================
       UNIT *
    ===================================================== */

    unit: {
      type: DataTypes.STRING(40),
      allowNull: false,
      defaultValue: "PCS",

      set(value) {
        if (
          value === null ||
          value === undefined ||
          String(value).trim() === ""
        ) {
          this.setDataValue("unit", "PCS");
          return;
        }
        this.setDataValue("unit", String(value).trim().toUpperCase());
      },

      validate: {
        notNull: { msg: "Unit is required." },
        notEmpty: { msg: "Unit cannot be empty." },
        len: {
          args: [1, 40],
          msg: "Unit must be between 1 and 40 characters.",
        },
      },
    },

    /* =====================================================
       SHIPPING — WEIGHT & DIMENSIONS
    ===================================================== */

    weightGrams: {
      type: DataTypes.DECIMAL(10, 3),
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue("weightGrams", emptyToNull(value));
      },

      validate: {
        isDecimal: { msg: "Weight must be a valid decimal number." },
        min: { args: [0], msg: "Weight cannot be negative." },
        max: {
          args: [MAX_WEIGHT_GRAMS],
          msg: "Weight cannot exceed 9,999,999.999 grams.",
        },
        isFiniteWeight(value) {
          validateFiniteNumber(value, "Weight");
        },
      },
    },

    lengthCm: {
      type: DataTypes.DECIMAL(8, 2),
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue("lengthCm", emptyToNull(value));
      },

      validate: {
        isDecimal: { msg: "Length must be a valid decimal number." },
        min: { args: [0], msg: "Length cannot be negative." },
        max: {
          args: [MAX_DIMENSION_CM],
          msg: "Length cannot exceed 999,999.99 cm.",
        },
        isFiniteLength(value) {
          validateFiniteNumber(value, "Length");
        },
      },
    },

    widthCm: {
      type: DataTypes.DECIMAL(8, 2),
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue("widthCm", emptyToNull(value));
      },

      validate: {
        isDecimal: { msg: "Width must be a valid decimal number." },
        min: { args: [0], msg: "Width cannot be negative." },
        max: {
          args: [MAX_DIMENSION_CM],
          msg: "Width cannot exceed 999,999.99 cm.",
        },
        isFiniteWidth(value) {
          validateFiniteNumber(value, "Width");
        },
      },
    },

    heightCm: {
      type: DataTypes.DECIMAL(8, 2),
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue("heightCm", emptyToNull(value));
      },

      validate: {
        isDecimal: { msg: "Height must be a valid decimal number." },
        min: { args: [0], msg: "Height cannot be negative." },
        max: {
          args: [MAX_DIMENSION_CM],
          msg: "Height cannot exceed 999,999.99 cm.",
        },
        isFiniteHeight(value) {
          validateFiniteNumber(value, "Height");
        },
      },
    },

    /* =====================================================
       WARRANTY
    ===================================================== */

    warrantyPeriodDays: {
      type: DataTypes.INTEGER,
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue("warrantyPeriodDays", emptyToNull(value));
      },

      validate: {
        isInt: { msg: "Warranty period must be a whole number." },
        min: { args: [0], msg: "Warranty period cannot be negative." },
        max: {
          args: [MAX_WARRANTY_DAYS],
          msg: "Warranty period cannot exceed 3,650 days.",
        },
      },
    },

    /* =====================================================
       RETURN FLAG
    ===================================================== */

    isReturnable: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,

      validate: {
        notNull: { msg: "Returnable flag is required." },
        isBoolean(value) {
          if (typeof value !== "boolean") {
            throw new Error("Returnable flag must be true or false.");
          }
        },
      },
    },

    /* =====================================================
       BADGE
    ===================================================== */

    badge: {
      type: DataTypes.STRING(60),
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue("badge", emptyToNull(value));
      },

      validate: {
        len: {
          args: [2, 60],
          msg: "Badge must be between 2 and 60 characters.",
        },
      },
    },

    /* =====================================================
       TAGS
    ===================================================== */

    tags: {
      type: DataTypes.JSON,
      allowNull: true,
      defaultValue: null,

      set(value) {
        if (value === null || value === undefined || value === "") {
          this.setDataValue("tags", null);
          return;
        }

        if (Array.isArray(value)) {
          const normalizedTags = value
            .map((tag) => (typeof tag === "string" ? tag.trim() : tag))
            .filter((tag) => typeof tag === "string" && tag.length > 0);

          this.setDataValue(
            "tags",
            normalizedTags.length > 0 ? normalizedTags : null
          );
          return;
        }

        this.setDataValue("tags", value);
      },

      validate: {
        isValidTags(value) {
          if (value === null || value === undefined) return;
          if (!Array.isArray(value)) {
            throw new Error("Tags must be an array.");
          }
          if (value.length > MAX_TAGS) {
            throw new Error(`Maximum ${MAX_TAGS} tags are allowed.`);
          }

          const normalizedTags = new Set();

          for (const tag of value) {
            if (typeof tag !== "string") {
              throw new Error("Each tag must be a string.");
            }
            const cleanTag = tag.trim();
            if (cleanTag.length < 1 || cleanTag.length > 40) {
              throw new Error(
                "Each tag must be between 1 and 40 characters."
              );
            }
            const duplicateKey = cleanTag.toLowerCase();
            if (normalizedTags.has(duplicateKey)) {
              throw new Error("Duplicate tags are not allowed.");
            }
            normalizedTags.add(duplicateKey);
          }
        },
      },
    },

    /* =====================================================
       THUMBNAIL (primary image URL)
    ===================================================== */

    thumbnail: {
      type: DataTypes.STRING(IMAGE_URL_MAX_LENGTH),
      allowNull: true,
      defaultValue: null,

      set(value) {
        if (
          value === null ||
          value === undefined ||
          String(value).trim() === ""
        ) {
          this.setDataValue("thumbnail", null);
          return;
        }
        this.setDataValue("thumbnail", String(value).trim());
      },

      validate: {
        isValidThumbnail(value) {
          if (value === null || value === undefined) return;
          if (!isValidProductImageUrl(value)) {
            throw new Error(
              "Thumbnail must be a valid HTTP/HTTPS URL or root-relative image path."
            );
          }
        },
      },
    },

    /* =====================================================
       IMAGES (gallery URLs)
    ===================================================== */

    images: {
      type: DataTypes.JSON,
      allowNull: true,
      defaultValue: null,

      set(value) {
        if (value === null || value === undefined || value === "") {
          this.setDataValue("images", null);
          return;
        }

        if (Array.isArray(value)) {
          const cleaned = value
            .map((item) => (typeof item === "string" ? item.trim() : item))
            .filter((item) => typeof item === "string" && item.length > 0);

          this.setDataValue(
            "images",
            cleaned.length > 0 ? cleaned : null
          );
          return;
        }

        this.setDataValue("images", value);
      },

      validate: {
        isValidImages(value) {
          if (value === null || value === undefined) return;
          if (!Array.isArray(value)) {
            throw new Error("Images must be an array of URLs.");
          }
          if (value.length > MAX_IMAGES) {
            throw new Error(
              `Maximum ${MAX_IMAGES} gallery images are allowed.`
            );
          }

          const seen = new Set();

          for (const url of value) {
            if (typeof url !== "string") {
              throw new Error("Each image must be a URL string.");
            }
            if (url.length > IMAGE_URL_MAX_LENGTH) {
              throw new Error(
                `Each image URL cannot exceed ${IMAGE_URL_MAX_LENGTH} characters.`
              );
            }
            if (!isValidProductImageUrl(url)) {
              throw new Error(`Invalid image URL or path: ${url}`);
            }
            const key = url.toLowerCase();
            if (seen.has(key)) {
              throw new Error("Duplicate image URLs are not allowed.");
            }
            seen.add(key);
          }
        },
      },
    },

    /* =====================================================
       SHORT DESCRIPTION
    ===================================================== */

    shortDescription: {
      type: DataTypes.STRING(500),
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue("shortDescription", emptyToNull(value));
      },

      validate: {
        len: {
          args: [5, 500],
          msg: "Short description must be between 5 and 500 characters.",
        },
      },
    },

    /* =====================================================
       DESCRIPTION *
    ===================================================== */

    description: {
      type: DataTypes.TEXT,
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue(
          "description",
          typeof value === "string" ? value.trim() : value
        );
      },

      validate: {
        len: {
          args: [20, 10000],
          msg: "Description must be between 20 and 10,000 characters.",
        },
      },
    },

    /* =====================================================
       MANUFACTURING DATE
    ===================================================== */

    manufacturingDate: {
      type: DataTypes.DATEONLY,
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue("manufacturingDate", emptyToNull(value));
      },

      validate: {
        isDate: {
          msg: "Manufacturing date must be a valid date.",
        },
      },
    },

    /* =====================================================
       EXPIRY DATE
    ===================================================== */

    expiryDate: {
      type: DataTypes.DATEONLY,
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue("expiryDate", emptyToNull(value));
      },

      validate: {
        isDate: { msg: "Expiry date must be a valid date." },
        afterManufacturing(value) {
          if (
            value === null ||
            value === undefined ||
            this.manufacturingDate === null ||
            this.manufacturingDate === undefined
          ) {
            return;
          }
          const manufacturing = new Date(this.manufacturingDate);
          const expiry = new Date(value);

          if (
            !Number.isNaN(manufacturing.getTime()) &&
            !Number.isNaN(expiry.getTime()) &&
            expiry < manufacturing
          ) {
            throw new Error(
              "Expiry date cannot be before manufacturing date."
            );
          }
        },
      },
    },

    /* =====================================================
       MANUFACTURER
    ===================================================== */

    manufacturer: {
      type: DataTypes.STRING(180),
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue("manufacturer", emptyToNull(value));
      },

      validate: {
        len: {
          args: [2, 180],
          msg: "Manufacturer must be between 2 and 180 characters.",
        },
      },
    },

    /* =====================================================
       COUNTRY OF ORIGIN
    ===================================================== */

    countryOfOrigin: {
      type: DataTypes.STRING(100),
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue("countryOfOrigin", emptyToNull(value));
      },

      validate: {
        len: {
          args: [2, 100],
          msg: "Country of origin must be between 2 and 100 characters.",
        },
      },
    },

    /* =====================================================
       IS FEATURED
    ===================================================== */

    isFeatured: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,

      validate: {
        notNull: { msg: "Featured flag is required." },
        isBoolean(value) {
          if (typeof value !== "boolean") {
            throw new Error("Featured flag must be true or false.");
          }
        },
      },
    },

    /* =====================================================
       IS DRAFT *
    ===================================================== */

    isDraft: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,

      validate: {
        notNull: { msg: "Draft flag is required." },
        isBoolean(value) {
          if (typeof value !== "boolean") {
            throw new Error("Draft flag must be true or false.");
          }
        },
      },
    },

    /* =====================================================
       REJECTION REASON
    ===================================================== */

    rejectionReason: {
      type: DataTypes.TEXT,
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue("rejectionReason", emptyToNull(value));
      },

      validate: {
        len: {
          args: [5, 2000],
          msg: "Rejection reason must be between 5 and 2,000 characters.",
        },
      },
    },

    /* =====================================================
       PUBLISHED AT
    ===================================================== */

    publishedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue("publishedAt", emptyToNull(value));
      },

      validate: {
        isDate: { msg: "Published date must be a valid date." },
      },
    },

    /* =====================================================
       VIEW COUNT
    ===================================================== */

    viewCount: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      defaultValue: 0,

      validate: {
        notNull: { msg: "View count is required." },
        isInt: { msg: "View count must be a whole number." },
        min: { args: [0], msg: "View count cannot be negative." },
        max: { args: [MAX_VIEW_COUNT], msg: "View count is too large." },
      },
    },

    /* =====================================================
       SOLD COUNT
    ===================================================== */

    soldCount: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      defaultValue: 0,

      validate: {
        notNull: { msg: "Sold count is required." },
        isInt: { msg: "Sold count must be a whole number." },
        min: { args: [0], msg: "Sold count cannot be negative." },
        max: { args: [MAX_SOLD_COUNT], msg: "Sold count is too large." },
      },
    },

    /* =====================================================
       SEO — META TITLE
    ===================================================== */

    metaTitle: {
      type: DataTypes.STRING(180),
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue("metaTitle", emptyToNull(value));
      },

      validate: {
        len: {
          args: [5, 180],
          msg: "Meta title must be between 5 and 180 characters.",
        },
      },
    },

    /* =====================================================
       SEO — META DESCRIPTION
    ===================================================== */

    metaDescription: {
      type: DataTypes.STRING(320),
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue("metaDescription", emptyToNull(value));
      },

      validate: {
        len: {
          args: [10, 320],
          msg: "Meta description must be between 10 and 320 characters.",
        },
      },
    },

    /* =====================================================
       SEO — META KEYWORDS
    ===================================================== */

    metaKeywords: {
      type: DataTypes.JSON,
      allowNull: true,
      defaultValue: null,

      set(value) {
        if (value === null || value === undefined || value === "") {
          this.setDataValue("metaKeywords", null);
          return;
        }

        if (Array.isArray(value)) {
          const cleaned = value
            .map((kw) => (typeof kw === "string" ? kw.trim() : kw))
            .filter((kw) => typeof kw === "string" && kw.length > 0);

          this.setDataValue(
            "metaKeywords",
            cleaned.length > 0 ? cleaned : null
          );
          return;
        }

        this.setDataValue("metaKeywords", value);
      },

      validate: {
        isValidMetaKeywords(value) {
          if (value === null || value === undefined) return;
          if (!Array.isArray(value)) {
            throw new Error("Meta keywords must be an array.");
          }
          if (value.length > MAX_META_KEYWORDS) {
            throw new Error(
              `Maximum ${MAX_META_KEYWORDS} meta keywords are allowed.`
            );
          }

          const seen = new Set();

          for (const kw of value) {
            if (typeof kw !== "string") {
              throw new Error("Each meta keyword must be a string.");
            }
            const clean = kw.trim();
            if (clean.length < 2 || clean.length > 50) {
              throw new Error(
                "Each meta keyword must be between 2 and 50 characters."
              );
            }
            const key = clean.toLowerCase();
            if (seen.has(key)) {
              throw new Error(
                "Duplicate meta keywords are not allowed."
              );
            }
            seen.add(key);
          }
        },
      },
    },
  },

  /* =======================================================
     MODEL OPTIONS
     -------------------------------------------------------
     NOTE: Add `paranoid: true` here and a `deletedAt`
     column in the migration if soft delete is required.
  ======================================================= */

  {
    tableName: "products",
    timestamps: true,

    indexes: [
      {
        name: "idx_products_seller_id",
        fields: ["sellerId"],
      },
      {
        name: "idx_products_product_type",
        fields: ["productType"],
      },
      {
        name: "idx_products_category_id",
        fields: ["categoryId"],
      },
      {
        name: "idx_products_subcategory_id",
        fields: ["subcategoryId"],
      },
      {
        name: "idx_products_sub_subcategory_id",
        fields: ["subSubcategoryId"],
      },
      {
        name: "idx_products_status",
        fields: ["status"],
      },
      /* SKU is unique PER SELLER, not globally. */
      {
        name: "uq_products_seller_sku",
        unique: true,
        fields: ["sellerId", "sku"],
      },
      {
        name: "idx_products_batch_number",
        fields: ["batchNumber"],
      },
      {
        name: "idx_products_fssai_license_number",
        fields: ["fssaiLicenseNumber"],
      },
      {
        name: "idx_products_currency",
        fields: ["currency"],
      },
      {
        name: "uq_products_seller_slug",
        unique: true,
        fields: ["sellerId", "slug"],
      },
      {
        name: "idx_products_hsn_code",
        fields: ["hsnCode"],
      },
      {
        name: "idx_products_is_featured",
        fields: ["isFeatured"],
      },
      {
        name: "idx_products_published_at",
        fields: ["publishedAt"],
      },
      {
        name: "idx_products_seller_status",
        fields: ["sellerId", "status"],
      },
      {
        name: "idx_products_status_published_at",
        fields: ["status", "publishedAt"],
      },
    ],
  }
);

/* =========================================================
   MODEL LEVEL BEFORE VALIDATE HOOK
========================================================= */

Product.addHook("beforeValidate", (product) => {
  /* -----------------------------------------------------
     PRODUCT TYPE
  ----------------------------------------------------- */

  if (typeof product.productType === "string") {
    product.productType = product.productType.trim().toUpperCase();
  }

  /* -----------------------------------------------------
     CATEGORY
  ----------------------------------------------------- */

  if (product.categoryId === "" || product.categoryId === undefined) {
    product.categoryId = null;
  }

  /* -----------------------------------------------------
     SUBCATEGORY
  ----------------------------------------------------- */

  if (
    product.subcategoryId === "" ||
    product.subcategoryId === undefined
  ) {
    product.subcategoryId = null;
  }

  /* -----------------------------------------------------
     SUB-SUBCATEGORY
  ----------------------------------------------------- */

  if (
    product.subSubcategoryId === "" ||
    product.subSubcategoryId === undefined
  ) {
    product.subSubcategoryId = null;
  }

  /* -----------------------------------------------------
     SUB-SUBCATEGORY REQUIRES SUBCATEGORY
  ----------------------------------------------------- */

  if (
    product.subSubcategoryId != null &&
    product.subcategoryId == null
  ) {
    throw new Error(
      "Subcategory is required when sub-subcategory is selected."
    );
  }

  /* -----------------------------------------------------
     SLUG — AUTO-GENERATE FROM NAME WHEN MISSING
     -----------------------------------------------------
     If slugify() returns an empty string (e.g. purely
     non-ASCII name), leave slug as null so the length
     validator doesn't blow up.
  ----------------------------------------------------- */

  if (
    product.slug === null ||
    product.slug === undefined ||
    String(product.slug).trim() === ""
  ) {
    if (
      typeof product.name === "string" &&
      product.name.trim().length >= 2
    ) {
      const generatedSlug = slugify(product.name);
      product.slug = generatedSlug.length >= 2 ? generatedSlug : null;
    }
  }

  /* -----------------------------------------------------
     UNIT
  ----------------------------------------------------- */

  if (
    product.unit === null ||
    product.unit === undefined ||
    String(product.unit).trim() === ""
  ) {
    product.unit = "PCS";
  }

  if (typeof product.unit === "string") {
    product.unit = product.unit.trim().toUpperCase();
  }

  /* -----------------------------------------------------
     CURRENCY — INDIA ONLY
     Any non-INR value is rejected (case-insensitive).
  ----------------------------------------------------- */

  if (
    product.currency === null ||
    product.currency === undefined ||
    String(product.currency).trim() === ""
  ) {
    product.currency = DEFAULT_CURRENCY;
  }

  if (typeof product.currency === "string") {
    product.currency = product.currency.trim().toUpperCase();
  }

  /* -----------------------------------------------------
     SKU
  ----------------------------------------------------- */

  if (typeof product.sku === "string") {
    product.sku = product.sku.trim().toUpperCase();
    if (product.sku === "") product.sku = null;
  }

  /* -----------------------------------------------------
     BATCH NUMBER
  ----------------------------------------------------- */

  if (typeof product.batchNumber === "string") {
    product.batchNumber = product.batchNumber.trim();
    if (product.batchNumber === "") product.batchNumber = null;
  }

  /* -----------------------------------------------------
     FSSAI LICENSE
  ----------------------------------------------------- */

  if (typeof product.fssaiLicenseNumber === "string") {
    product.fssaiLicenseNumber = product.fssaiLicenseNumber
      .trim()
      .toUpperCase();
    if (product.fssaiLicenseNumber === "") {
      product.fssaiLicenseNumber = null;
    }
  }

  /* -----------------------------------------------------
     HSN CODE
  ----------------------------------------------------- */

  if (typeof product.hsnCode === "string") {
    product.hsnCode = product.hsnCode.trim().toUpperCase();
    if (product.hsnCode === "") product.hsnCode = null;
  }

  /* -----------------------------------------------------
     THUMBNAIL
  ----------------------------------------------------- */

  if (typeof product.thumbnail === "string") {
    product.thumbnail = product.thumbnail.trim();
    if (product.thumbnail === "") product.thumbnail = null;
  }

  /* -----------------------------------------------------
     OPTIONAL STRING FIELDS
  ----------------------------------------------------- */

  if (typeof product.brand === "string") {
    product.brand = emptyToNull(product.brand);
  }
  if (typeof product.badge === "string") {
    product.badge = emptyToNull(product.badge);
  }
  if (typeof product.shortDescription === "string") {
    product.shortDescription = emptyToNull(product.shortDescription);
  }
  if (typeof product.manufacturer === "string") {
    product.manufacturer = emptyToNull(product.manufacturer);
  }
  if (typeof product.countryOfOrigin === "string") {
    product.countryOfOrigin = emptyToNull(product.countryOfOrigin);
  }
  if (typeof product.metaTitle === "string") {
    product.metaTitle = emptyToNull(product.metaTitle);
  }
  if (typeof product.metaDescription === "string") {
    product.metaDescription = emptyToNull(product.metaDescription);
  }
  if (typeof product.rejectionReason === "string") {
    product.rejectionReason = emptyToNull(product.rejectionReason);
  }

  /* -----------------------------------------------------
     DESCRIPTION
  ----------------------------------------------------- */

  if (typeof product.description === "string") {
    product.description = product.description.trim();
  }

  /* -----------------------------------------------------
     TAGS
  ----------------------------------------------------- */

  if (Array.isArray(product.tags)) {
    const cleaned = product.tags
      .map((tag) => (typeof tag === "string" ? tag.trim() : tag))
      .filter((tag) => typeof tag === "string" && tag.length > 0);
    product.tags = cleaned.length > 0 ? cleaned : null;
  }

  /* -----------------------------------------------------
     IMAGES
  ----------------------------------------------------- */

  if (Array.isArray(product.images)) {
    const cleaned = product.images
      .map((url) => (typeof url === "string" ? url.trim() : url))
      .filter((url) => typeof url === "string" && url.length > 0);
    product.images = cleaned.length > 0 ? cleaned : null;
  }

  /* -----------------------------------------------------
     META KEYWORDS
  ----------------------------------------------------- */

  if (Array.isArray(product.metaKeywords)) {
    const cleaned = product.metaKeywords
      .map((kw) => (typeof kw === "string" ? kw.trim() : kw))
      .filter((kw) => typeof kw === "string" && kw.length > 0);
    product.metaKeywords = cleaned.length > 0 ? cleaned : null;
  }

  /* -----------------------------------------------------
     STATUS / DRAFT CONSISTENCY
  ----------------------------------------------------- */

  if (product.status === "DRAFT") {
    product.isDraft = true;
  }

  if (
    product.status === "PENDING" ||
    product.status === "ACTIVE" ||
    product.status === "INACTIVE" ||
    product.status === "REJECTED"
  ) {
    product.isDraft = false;
  }

  /* -----------------------------------------------------
     PRICE / OLD PRICE CROSS VALIDATION
  ----------------------------------------------------- */

  if (product.oldPrice != null && product.price != null) {
    const price = Number(product.price);
    const oldPrice = Number(product.oldPrice);

    if (
      Number.isFinite(price) &&
      Number.isFinite(oldPrice) &&
      oldPrice < price
    ) {
      throw new Error(
        "Old price must be greater than or equal to the current price."
      );
    }
  }

  /* -----------------------------------------------------
     DISCOUNT % — AUTO-FILL / CONSISTENCY CHECK
  ----------------------------------------------------- */

  if (product.oldPrice != null && product.price != null) {
    const price = Number(product.price);
    const oldPrice = Number(product.oldPrice);

    if (
      Number.isFinite(price) &&
      Number.isFinite(oldPrice) &&
      oldPrice > 0 &&
      price >= 0
    ) {
      const computedDiscount =
        Math.round(((oldPrice - price) / oldPrice) * 10000) / 100;

      if (product.discountPercent == null) {
        product.discountPercent = computedDiscount;
      } else {
        const provided = Number(product.discountPercent);
        if (
          Number.isFinite(provided) &&
          Math.abs(provided - computedDiscount) > 0.5
        ) {
          throw new Error(
            `Discount percent (${provided}) does not match old price vs price ratio (${computedDiscount.toFixed(
              2
            )}%).`
          );
        }
      }
    }
  }

  /* -----------------------------------------------------
     DISCOUNT % WITHOUT OLD PRICE
  ----------------------------------------------------- */

  if (product.oldPrice == null && product.discountPercent != null) {
    const discount = Number(product.discountPercent);
    if (Number.isFinite(discount) && discount > 0) {
      throw new Error(
        "Discount percent cannot be greater than 0 without an old price."
      );
    }
  }

  /* -----------------------------------------------------
     MANUFACTURING DATE — NOT IN THE FUTURE
  ----------------------------------------------------- */

  if (product.manufacturingDate != null) {
    const mfgDate = new Date(product.manufacturingDate);

    if (!Number.isNaN(mfgDate.getTime())) {
      const today = new Date();
      today.setHours(23, 59, 59, 999);

      if (mfgDate.getTime() > today.getTime()) {
        throw new Error("Manufacturing date cannot be in the future.");
      }
    }
  }

  /* -----------------------------------------------------
     MANUFACTURING / EXPIRY
  ----------------------------------------------------- */

  if (
    product.manufacturingDate != null &&
    product.expiryDate != null
  ) {
    const manufacturingDate = new Date(product.manufacturingDate);
    const expiryDate = new Date(product.expiryDate);

    if (
      !Number.isNaN(manufacturingDate.getTime()) &&
      !Number.isNaN(expiryDate.getTime()) &&
      expiryDate < manufacturingDate
    ) {
      throw new Error(
        "Expiry date cannot be before manufacturing date."
      );
    }
  }

  /* -----------------------------------------------------
     FOOD PRODUCT — REQUIRED COMPLIANCE DATA
     (Non-draft food products must be fully compliant.)
  ----------------------------------------------------- */

  const isFoodProduct =
    typeof product.productType === "string" &&
    FOOD_PRODUCT_TYPES.includes(product.productType);

  const isNonDraft = product.status && product.status !== "DRAFT";

  if (isFoodProduct && isNonDraft) {
    if (!product.fssaiLicenseNumber) {
      throw new Error(
        "FSSAI / Food License Number is required for food products once the product leaves DRAFT status."
      );
    }
    if (!product.batchNumber) {
      throw new Error(
        "Batch number is required for food products once the product leaves DRAFT status."
      );
    }
    if (!product.manufacturingDate) {
      throw new Error(
        "Manufacturing date is required for food products once the product leaves DRAFT status."
      );
    }
    if (!product.expiryDate) {
      throw new Error(
        "Expiry date is required for food products once the product leaves DRAFT status."
      );
    }
  }

  /* -----------------------------------------------------
     ACTIVE STATUS — PUBLISHABILITY CHECKS
  ----------------------------------------------------- */

  if (product.status === "ACTIVE") {
    if (!product.thumbnail) {
      throw new Error(
        "A thumbnail image is required to activate a product."
      );
    }

    if (!product.publishedAt) {
      product.publishedAt = new Date();
    }
  }

  /* -----------------------------------------------------
     EXPIRED FOOD CHECK — ACTIVE OR PENDING
     -----------------------------------------------------
     A food product that has already expired should not be
     allowed to go ACTIVE or sit in the PENDING approval
     queue.
  ----------------------------------------------------- */

  if (
    isFoodProduct &&
    product.expiryDate &&
    (product.status === "ACTIVE" || product.status === "PENDING")
  ) {
    const expiry = new Date(product.expiryDate);
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (!Number.isNaN(expiry.getTime()) && expiry < today) {
      throw new Error(
        `Cannot set product status to ${product.status} when the expiry date has already passed.`
      );
    }
  }

  /* -----------------------------------------------------
     REJECTED STATUS — REASON REQUIRED
  ----------------------------------------------------- */

  if (
    product.status === "REJECTED" &&
    !product.rejectionReason
  ) {
    throw new Error(
      "Rejection reason is required when product status is REJECTED."
    );
  }
});

/* =========================================================
   EXPORT
========================================================= */

module.exports = Product;

module.exports.PRODUCT_TYPES = PRODUCT_TYPES;
module.exports.FOOD_PRODUCT_TYPES = FOOD_PRODUCT_TYPES;
module.exports.PRODUCT_STATUSES = PRODUCT_STATUSES;
module.exports.DEFAULT_CURRENCY = DEFAULT_CURRENCY;
module.exports.ALLOWED_CURRENCIES = ALLOWED_CURRENCIES;