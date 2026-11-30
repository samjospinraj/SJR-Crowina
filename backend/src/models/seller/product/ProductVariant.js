"use strict";

const { DataTypes } = require("sequelize");
const { sequelize } = require("../../../config/db");

/* =========================================================
   SJR CROWNIA — PRODUCT VARIANT MODEL
   FILE:
   src/models/seller/product/ProductVariant.js
========================================================= */

/* =========================================================
   CONSTANTS
========================================================= */

const VARIANT_NAME_MIN = 2;
const VARIANT_NAME_MAX = 120;

const SKU_MIN = 2;
const SKU_MAX = 100;

const PRICE_MIN = 0.01;
const PRICE_MAX = 9999999999.99;

const STOCK_MIN = 0;
const STOCK_MAX = 1000000000;

const UNIT_MIN = 1;
const UNIT_MAX = 40;

const IMAGE_MIN = 1;
const IMAGE_MAX = 1000;

const COLOR_MIN = 2;
const COLOR_MAX = 80;

const SIZE_MIN = 1;
const SIZE_MAX = 80;

const MATERIAL_MIN = 2;
const MATERIAL_MAX = 100;

const WEIGHT_MIN = 1;
const WEIGHT_MAX = 80;

const ATTRIBUTES_MAX_KEYS = 50;
const ATTRIBUTE_KEY_MIN = 1;
const ATTRIBUTE_KEY_MAX = 100;
const ATTRIBUTE_STRING_VALUE_MAX = 500;

/* =========================================================
   HELPERS
========================================================= */

function normalizeOptionalString(value) {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

function normalizeRequiredString(value) {
  if (value === null || value === undefined) return value;
  if (typeof value !== "string") return value;
  return value.trim();
}

function normalizeUpperString(value) {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed.toUpperCase();
}

/* Trim string, keep empty string so validators can flag it. */
function normalizeNumericString(value) {
  if (typeof value === "string") return value.trim();
  return value;
}

function validateStringLength(
  value,
  fieldName,
  min,
  max,
  { required = false, allowEmpty = false } = {}
) {
  if (value === null || value === undefined) {
    if (required) throw new Error(`${fieldName} is required.`);
    return;
  }

  if (typeof value !== "string") {
    throw new Error(`${fieldName} must be a valid text value.`);
  }

  const trimmed = value.trim();

  if (!allowEmpty && trimmed.length === 0) {
    if (required) throw new Error(`${fieldName} cannot be empty.`);
    return;
  }

  if (trimmed.length < min || trimmed.length > max) {
    throw new Error(
      `${fieldName} must be between ${min} and ${max} characters.`
    );
  }
}

function isStrictNumber(value, { allowNumericString = false } = {}) {
  if (typeof value === "number") return Number.isFinite(value);

  if (allowNumericString && typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed === "") return false;
    const n = Number(trimmed);
    return Number.isFinite(n);
  }

  return false;
}

function getDecimalPlaces(value) {
  if (value === null || value === undefined) return 0;

  const text = typeof value === "string" ? value.trim() : String(value);
  if (!text) return 0;

  const unsigned = text.replace(/^[+-]/, "");
  const lower = unsigned.toLowerCase();

  if (lower.includes("e")) {
    const [coefficient, exponentText] = lower.split("e");
    const exponent = Number(exponentText);
    if (!Number.isFinite(exponent)) return Infinity;

    const coefficientParts = coefficient.split(".");
    const coefficientDecimals =
      coefficientParts.length === 2 ? coefficientParts[1].length : 0;

    return Math.max(0, coefficientDecimals - exponent);
  }

  if (!lower.includes(".")) return 0;
  return lower.split(".")[1].length;
}

function validateDecimal(
  value,
  fieldName,
  min,
  max,
  decimalPlaces = 2,
  { allowNumericString = true } = {}
) {
  if (value === null || value === undefined || value === "") {
    throw new Error(`${fieldName} is required.`);
  }

  if (!isStrictNumber(value, { allowNumericString })) {
    throw new Error(
      `${fieldName} must be a valid number${
        allowNumericString ? "" : " (numeric strings are not allowed)"
      }.`
    );
  }

  const num = typeof value === "string" ? Number(value.trim()) : value;

  if (num < min) {
    throw new Error(`${fieldName} must be at least ${min}.`);
  }

  if (num > max) {
    throw new Error(
      `${fieldName} cannot exceed ${max.toLocaleString("en-US")}.`
    );
  }

  if (getDecimalPlaces(value) > decimalPlaces) {
    throw new Error(
      `${fieldName} cannot have more than ${decimalPlaces} decimal places.`
    );
  }
}

function validateInteger(
  value,
  fieldName,
  min,
  max,
  { allowNumericString = true } = {}
) {
  if (value === null || value === undefined || value === "") {
    throw new Error(`${fieldName} is required.`);
  }

  if (!isStrictNumber(value, { allowNumericString })) {
    throw new Error(
      `${fieldName} must be a valid number${
        allowNumericString ? "" : " (numeric strings are not allowed)"
      }.`
    );
  }

  const num = typeof value === "string" ? Number(value.trim()) : value;

  if (!Number.isInteger(num)) {
    throw new Error(`${fieldName} must be a valid integer.`);
  }

  if (num < min) {
    throw new Error(`${fieldName} cannot be less than ${min}.`);
  }

  if (num > max) {
    throw new Error(
      `${fieldName} cannot exceed ${max.toLocaleString("en-US")}.`
    );
  }
}

function isValidUuid(value) {
  if (typeof value !== "string") return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value
  );
}

function isValidImagePath(value) {
  if (typeof value !== "string" || value.trim() === "") return false;

  const trimmed = value.trim();

  const isAbsoluteUrl = /^https?:\/\/[^\s]+$/i.test(trimmed);

  const isRelativePath =
    trimmed.startsWith("/") && !trimmed.startsWith("//")
      ? /^\/[^\s\\]+$/.test(trimmed)
      : false;

  return isAbsoluteUrl || isRelativePath;
}

function normalizeAttributesValue(value) {
  if (value === null || value === undefined) return null;

  if (typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Variant attributes must be a JSON object.");
  }

  const normalized = {};

  for (const [key, rawValue] of Object.entries(value)) {
    const normalizedKey = String(key).trim();
    let normalizedValue = rawValue;

    if (typeof rawValue === "string") {
      normalizedValue = rawValue.trim();
    }

    normalized[normalizedKey] = normalizedValue;
  }

  return normalized;
}

function validateAttributesValue(value) {
  if (value === null || value === undefined) return;

  if (typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Variant attributes must be a JSON object.");
  }

  const keys = Object.keys(value);

  if (keys.length > ATTRIBUTES_MAX_KEYS) {
    throw new Error(
      `A variant can have a maximum of ${ATTRIBUTES_MAX_KEYS} custom attributes.`
    );
  }

  const seen = new Set();

  for (const key of keys) {
    if (typeof key !== "string") {
      throw new Error("Variant attribute names must be strings.");
    }

    const trimmedKey = key.trim();

    if (seen.has(trimmedKey.toLowerCase())) {
      throw new Error(
        `Duplicate variant attribute name detected: "${trimmedKey}".`
      );
    }
    seen.add(trimmedKey.toLowerCase());

    if (
      trimmedKey.length < ATTRIBUTE_KEY_MIN ||
      trimmedKey.length > ATTRIBUTE_KEY_MAX
    ) {
      throw new Error(
        `Each attribute name must be between ${ATTRIBUTE_KEY_MIN} and ${ATTRIBUTE_KEY_MAX} characters.`
      );
    }

    const attributeValue = value[key];

    if (
      typeof attributeValue !== "string" &&
      typeof attributeValue !== "number" &&
      typeof attributeValue !== "boolean"
    ) {
      throw new Error(
        `Invalid value for variant attribute "${key}". Only string, number, and boolean values are allowed.`
      );
    }

    if (
      typeof attributeValue === "number" &&
      !Number.isFinite(attributeValue)
    ) {
      throw new Error(
        `Variant attribute "${key}" must contain a finite number.`
      );
    }

    if (
      typeof attributeValue === "string" &&
      attributeValue.trim().length > ATTRIBUTE_STRING_VALUE_MAX
    ) {
      throw new Error(
        `Variant attribute "${key}" cannot exceed ${ATTRIBUTE_STRING_VALUE_MAX} characters.`
      );
    }
  }
}

/* Convert a value to a finite number or throw. */
function toFiniteNumber(value, fieldName) {
  const num =
    typeof value === "string" ? Number(value.trim()) : value;
  if (typeof num !== "number" || !Number.isFinite(num)) {
    throw new Error(`${fieldName} must be a valid number.`);
  }
  return num;
}

/* Cross-field: oldPrice, when set, must be >= price. */
function assertOldPriceNotBelowPrice(price, oldPrice) {
  if (
    price === null ||
    price === undefined ||
    price === "" ||
    oldPrice === null ||
    oldPrice === undefined ||
    oldPrice === ""
  ) {
    return;
  }

  const p = toFiniteNumber(price, "Variant price");
  const op = toFiniteNumber(oldPrice, "Variant old price");

  if (op < p) {
    throw new Error(
      "Variant old price must be greater than or equal to the current price."
    );
  }
}

/* =========================================================
   MODEL
========================================================= */

const ProductVariant = sequelize.define(
  "ProductVariant",
  {
    /* =========================================================
       ID *
    ========================================================= */
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,

      validate: {
        notNull: { msg: "Variant ID is required." },
        isUUID: {
          args: 4,
          msg: "Variant ID must be a valid UUID.",
        },
      },
    },

    /* =========================================================
       PRODUCT ID *
       ✅ FK to Products — cascade on delete so variants never
          outlive their product. Adjust `model` if your Product
          model uses a custom `tableName`.
    ========================================================= */
    productId: {
      type: DataTypes.UUID,
      allowNull: false,

      references: {
        model: "Products",
        key: "id",
      },

      onUpdate: "CASCADE",
      onDelete: "CASCADE",

      validate: {
        notNull: { msg: "Product ID is required." },
        notEmpty: { msg: "Product ID cannot be empty." },
        isUUID: {
          args: 4,
          msg: "Product ID must be a valid UUID.",
        },
      },
    },

    /* =========================================================
       NAME *
    ========================================================= */
    name: {
      type: DataTypes.STRING(VARIANT_NAME_MAX),
      allowNull: false,

      validate: {
        notNull: { msg: "Variant name is required." },
        notEmpty: { msg: "Variant name cannot be empty." },
        len: {
          args: [VARIANT_NAME_MIN, VARIANT_NAME_MAX],
          msg: `Variant name must be between ${VARIANT_NAME_MIN} and ${VARIANT_NAME_MAX} characters.`,
        },
      },

      set(value) {
        this.setDataValue("name", normalizeRequiredString(value));
      },
    },

    /* =========================================================
       SKU (optional, unique when present)
    ========================================================= */
    sku: {
      type: DataTypes.STRING(SKU_MAX),
      allowNull: true,

      validate: {
        len: {
          args: [SKU_MIN, SKU_MAX],
          msg: `SKU must be between ${SKU_MIN} and ${SKU_MAX} characters.`,
        },

        isValidSKU(value) {
          if (value === null || value === undefined) return;
          if (typeof value !== "string") {
            throw new Error("SKU must be a valid text value.");
          }

          const trimmed = value.trim();
          if (trimmed === "") return;

          if (trimmed.length < SKU_MIN || trimmed.length > SKU_MAX) {
            throw new Error(
              `SKU must be between ${SKU_MIN} and ${SKU_MAX} characters.`
            );
          }

          if (!/^[A-Z0-9_-]+$/.test(trimmed)) {
            throw new Error(
              "SKU may contain only letters, numbers, hyphens, and underscores."
            );
          }
        },
      },

      set(value) {
        this.setDataValue("sku", normalizeUpperString(value));
      },
    },

    /* =========================================================
       PRICE *
    ========================================================= */
    price: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,

      validate: {
        notNull: { msg: "Variant price is required." },
        notEmpty: { msg: "Variant price is required." },

        isValidPrice(value) {
          validateDecimal(value, "Variant price", PRICE_MIN, PRICE_MAX, 2);
        },
      },

      /* Trim numeric strings so DECIMAL casts are predictable. */
      set(value) {
        this.setDataValue("price", normalizeNumericString(value));
      },
    },

    /* =========================================================
       STOCK *
    ========================================================= */
    stock: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,

      validate: {
        notNull: { msg: "Variant stock is required." },

        isValidStock(value) {
          validateInteger(value, "Variant stock", STOCK_MIN, STOCK_MAX);
        },
      },

      set(value) {
        this.setDataValue("stock", normalizeNumericString(value));
      },
    },

    /* =========================================================
       OLD PRICE (optional)
       ✅ Empty string normalizes to null so DECIMAL columns
          don't receive "" (Postgres rejects, MySQL zeroes).
    ========================================================= */
    oldPrice: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: true,
      defaultValue: null,

      validate: {
        isValidOldPrice(value) {
          if (value === null || value === undefined || value === "") return;

          validateDecimal(
            value,
            "Variant old price",
            PRICE_MIN,
            PRICE_MAX,
            2
          );
        },
      },

      set(value) {
        if (value === null || value === undefined) {
          this.setDataValue("oldPrice", null);
          return;
        }

        if (typeof value === "string" && value.trim() === "") {
          this.setDataValue("oldPrice", null);
          return;
        }

        this.setDataValue("oldPrice", normalizeNumericString(value));
      },
    },

    /* =========================================================
       UNIT *
    ========================================================= */
    unit: {
      type: DataTypes.STRING(UNIT_MAX),
      allowNull: false,
      defaultValue: "PCS",

      validate: {
        notNull: { msg: "Variant unit is required." },
        notEmpty: { msg: "Variant unit is required." },
        len: {
          args: [UNIT_MIN, UNIT_MAX],
          msg: `Variant unit must be between ${UNIT_MIN} and ${UNIT_MAX} characters.`,
        },
      },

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
    },

    /* =========================================================
       IMAGE
    ========================================================= */
    image: {
      type: DataTypes.STRING(IMAGE_MAX),
      allowNull: true,

      validate: {
        len: {
          args: [IMAGE_MIN, IMAGE_MAX],
          msg: `Variant image URL must be between ${IMAGE_MIN} and ${IMAGE_MAX} characters.`,
        },

        isValidImage(value) {
          if (value === null || value === undefined) return;
          if (typeof value !== "string") {
            throw new Error("Variant image must be a valid text value.");
          }

          const trimmed = value.trim();
          if (trimmed === "") return;

          if (!isValidImagePath(trimmed)) {
            throw new Error(
              "Variant image must be a valid HTTP/HTTPS URL or relative path."
            );
          }
        },
      },

      set(value) {
        this.setDataValue("image", normalizeOptionalString(value));
      },
    },

    /* =========================================================
       STATUS *
    ========================================================= */
    status: {
      type: DataTypes.ENUM("ACTIVE", "INACTIVE"),
      allowNull: false,
      defaultValue: "ACTIVE",

      validate: {
        notNull: { msg: "Variant status is required." },
        notEmpty: { msg: "Variant status is required." },
        isIn: {
          args: [["ACTIVE", "INACTIVE"]],
          msg: "Variant status must be ACTIVE or INACTIVE.",
        },
      },

      set(value) {
        if (typeof value === "string") {
          this.setDataValue("status", value.trim().toUpperCase());
        } else {
          this.setDataValue("status", value);
        }
      },
    },

    /* =========================================================
       COLOR
    ========================================================= */
    color: {
      type: DataTypes.STRING(COLOR_MAX),
      allowNull: true,

      validate: {
        len: {
          args: [COLOR_MIN, COLOR_MAX],
          msg: `Color must be between ${COLOR_MIN} and ${COLOR_MAX} characters.`,
        },
      },

      set(value) {
        this.setDataValue("color", normalizeOptionalString(value));
      },
    },

    /* =========================================================
       SIZE
    ========================================================= */
    size: {
      type: DataTypes.STRING(SIZE_MAX),
      allowNull: true,

      validate: {
        len: {
          args: [SIZE_MIN, SIZE_MAX],
          msg: `Size must be between ${SIZE_MIN} and ${SIZE_MAX} characters.`,
        },
      },

      set(value) {
        this.setDataValue("size", normalizeOptionalString(value));
      },
    },

    /* =========================================================
       MATERIAL
    ========================================================= */
    material: {
      type: DataTypes.STRING(MATERIAL_MAX),
      allowNull: true,

      validate: {
        len: {
          args: [MATERIAL_MIN, MATERIAL_MAX],
          msg: `Material must be between ${MATERIAL_MIN} and ${MATERIAL_MAX} characters.`,
        },
      },

      set(value) {
        this.setDataValue("material", normalizeOptionalString(value));
      },
    },

    /* =========================================================
       WEIGHT
    ========================================================= */
    weight: {
      type: DataTypes.STRING(WEIGHT_MAX),
      allowNull: true,

      validate: {
        len: {
          args: [WEIGHT_MIN, WEIGHT_MAX],
          msg: `Weight must be between ${WEIGHT_MIN} and ${WEIGHT_MAX} characters.`,
        },
      },

      set(value) {
        this.setDataValue("weight", normalizeOptionalString(value));
      },
    },

    /* =========================================================
       CUSTOM ATTRIBUTES
       NOTE: For PostgreSQL consider `DataTypes.JSONB` for
       indexing / containment operators.
    ========================================================= */
    attributes: {
      type: DataTypes.JSON,
      allowNull: true,

      validate: {
        isValidAttributes(value) {
          validateAttributesValue(value);
        },
      },

      set(value) {
        this.setDataValue("attributes", normalizeAttributesValue(value));
      },
    },
  },

  /* =========================================================
     MODEL OPTIONS
  ========================================================= */
  {
    tableName: "ProductVariants",
    timestamps: true,

    indexes: [
      { fields: ["productId"] },
      { unique: true, fields: ["sku"] },
      { unique: true, fields: ["productId", "name"] },
      { fields: ["status"] },
      { fields: ["productId", "status"] },
    ],

    /* =========================================================
       MODEL-LEVEL VALIDATION
       ---------------------------------------------------------
       Runs during `instance.validate()` — i.e. for .save(),
       .create(), bulkCreate (even with individualHooks: false),
       and Model.update({ validate: true }).

       This is the ONLY place cross-field checks are guaranteed
       to run on every write path. `beforeSave` (below) is
       per-instance and silently skipped by default
       `bulkCreate()`.
    ========================================================= */
    validate: {
      validateVariant() {
        const productId = this.getDataValue("productId");
        const price = this.getDataValue("price");
        const oldPrice = this.getDataValue("oldPrice");
        const stock = this.getDataValue("stock");
        const name = this.getDataValue("name");
        const unit = this.getDataValue("unit");
        const status = this.getDataValue("status");

        if (!productId) {
          throw new Error("Product ID is required.");
        }

        if (!isValidUuid(productId)) {
          throw new Error("Product ID must be a valid UUID v4.");
        }

        /* Required numeric fields */
        validateDecimal(price, "Variant price", PRICE_MIN, PRICE_MAX, 2);
        validateInteger(stock, "Variant stock", STOCK_MIN, STOCK_MAX);

        /* oldPrice (optional) — validators already cover format */
        if (oldPrice !== null && oldPrice !== undefined && oldPrice !== "") {
          validateDecimal(
            oldPrice,
            "Variant old price",
            PRICE_MIN,
            PRICE_MAX,
            2
          );

          /* ✅ Cross-field invariant, guaranteed on every write path */
          assertOldPriceNotBelowPrice(price, oldPrice);
        }

        /* Required strings */
        validateStringLength(
          name,
          "Variant name",
          VARIANT_NAME_MIN,
          VARIANT_NAME_MAX,
          { required: true }
        );
        validateStringLength(
          unit,
          "Variant unit",
          UNIT_MIN,
          UNIT_MAX,
          { required: true }
        );

        if (status !== "ACTIVE" && status !== "INACTIVE") {
          throw new Error("Variant status must be ACTIVE or INACTIVE.");
        }
      },
    },

    hooks: {
      /* =======================================================
         BEFORE VALIDATE
         -------------------------------------------------------
         Per-instance hook. Runs for .save() / .create() /
         bulkCreate({ individualHooks: true }) / .update() on
         an instance. NOT run for default bulkCreate().
         Most normalization already happens in field setters;
         this hook only re-normalizes defensively and short-
         circuits when the value is already correct.
      ======================================================= */
      beforeValidate: (variant) => {
        if (typeof variant.name === "string") {
          variant.name = variant.name.trim();
        }

        if (variant.sku !== undefined) {
          variant.sku = normalizeUpperString(variant.sku);
        }

        if (variant.image !== undefined) {
          variant.image = normalizeOptionalString(variant.image);
        }

        if (variant.color !== undefined) {
          variant.color = normalizeOptionalString(variant.color);
        }

        if (variant.size !== undefined) {
          variant.size = normalizeOptionalString(variant.size);
        }

        if (variant.material !== undefined) {
          variant.material = normalizeOptionalString(variant.material);
        }

        if (variant.weight !== undefined) {
          variant.weight = normalizeOptionalString(variant.weight);
        }

        if (
          variant.unit === null ||
          variant.unit === undefined ||
          String(variant.unit).trim() === ""
        ) {
          variant.unit = "PCS";
        } else {
          variant.unit = String(variant.unit).trim().toUpperCase();
        }

        if (typeof variant.status === "string") {
          variant.status = variant.status.trim().toUpperCase();
        }

        if (variant.attributes !== undefined) {
          variant.attributes = normalizeAttributesValue(variant.attributes);
        }

        if (variant.oldPrice !== undefined) {
          if (
            variant.oldPrice === null ||
            (typeof variant.oldPrice === "string" &&
              variant.oldPrice.trim() === "")
          ) {
            variant.oldPrice = null;
          }
        }

        /* Cross-field is now guaranteed by the model-level validator
           above — this duplicate is harmless and catches early. */
        assertOldPriceNotBelowPrice(variant.price, variant.oldPrice);
      },

      /* =======================================================
         BEFORE SAVE
         -------------------------------------------------------
         Defence-in-depth. Runs for .save() / .create() /
         bulkCreate({ individualHooks: true }) — NOT for default
         bulkCreate() or static Model.update(). The model-level
         validator covers those paths.
      ======================================================= */
      beforeSave: (variant) => {
        const price = variant.price;
        const oldPrice = variant.oldPrice;
        const stock = variant.stock;

        /* PRICE */
        validateDecimal(price, "Variant price", PRICE_MIN, PRICE_MAX, 2);

        /* STOCK */
        validateInteger(stock, "Variant stock", STOCK_MIN, STOCK_MAX);

        /* OLD PRICE + cross-field (numeric comparison, not string) */
        if (oldPrice !== null && oldPrice !== undefined && oldPrice !== "") {
          validateDecimal(
            oldPrice,
            "Variant old price",
            PRICE_MIN,
            PRICE_MAX,
            2
          );

          const oldP = toFiniteNumber(oldPrice, "Variant old price");
          const newP = toFiniteNumber(price, "Variant price");

          if (oldP < newP) {
            throw new Error(
              "Variant old price must be greater than or equal to the current price."
            );
          }
        }

        /* PRODUCT ID (defence-in-depth — field validator also covers) */
        if (!isValidUuid(variant.productId)) {
          throw new Error("Product ID must be a valid UUID v4.");
        }

        /* NAME */
        validateStringLength(
          variant.name,
          "Variant name",
          VARIANT_NAME_MIN,
          VARIANT_NAME_MAX,
          { required: true }
        );

        /* UNIT */
        validateStringLength(
          variant.unit,
          "Variant unit",
          UNIT_MIN,
          UNIT_MAX,
          { required: true }
        );

        /* SKU */
        if (variant.sku !== null && variant.sku !== undefined) {
          const sku = String(variant.sku).trim();

          if (sku.length < SKU_MIN || sku.length > SKU_MAX) {
            throw new Error(
              `SKU must be between ${SKU_MIN} and ${SKU_MAX} characters.`
            );
          }

          if (!/^[A-Z0-9_-]+$/.test(sku)) {
            throw new Error(
              "SKU may contain only letters, numbers, hyphens, and underscores."
            );
          }
        }

        /* IMAGE */
        if (variant.image !== null && variant.image !== undefined) {
          const image = String(variant.image).trim();

          if (image.length < IMAGE_MIN || image.length > IMAGE_MAX) {
            throw new Error(
              `Variant image URL must be between ${IMAGE_MIN} and ${IMAGE_MAX} characters.`
            );
          }

          if (!isValidImagePath(image)) {
            throw new Error(
              "Variant image must be a valid HTTP/HTTPS URL or relative path."
            );
          }
        }

        /* COLOR */
        if (variant.color !== null && variant.color !== undefined) {
          validateStringLength(
            variant.color,
            "Color",
            COLOR_MIN,
            COLOR_MAX
          );
        }

        /* SIZE */
        if (variant.size !== null && variant.size !== undefined) {
          validateStringLength(variant.size, "Size", SIZE_MIN, SIZE_MAX);
        }

        /* MATERIAL */
        if (variant.material !== null && variant.material !== undefined) {
          validateStringLength(
            variant.material,
            "Material",
            MATERIAL_MIN,
            MATERIAL_MAX
          );
        }

        /* WEIGHT */
        if (variant.weight !== null && variant.weight !== undefined) {
          validateStringLength(
            variant.weight,
            "Weight",
            WEIGHT_MIN,
            WEIGHT_MAX
          );
        }

        /* STATUS */
        if (
          variant.status !== "ACTIVE" &&
          variant.status !== "INACTIVE"
        ) {
          throw new Error("Variant status must be ACTIVE or INACTIVE.");
        }

        /* ATTRIBUTES */
        if (variant.attributes !== undefined) {
          validateAttributesValue(variant.attributes);
        }
      },
    },
  }
);

/* =========================================================
   ASSOCIATIONS
   ---------------------------------------------------------
   ✅ Idempotent — will NOT crash if the link is already
      declared elsewhere (Product.js, models/index.js).
   ✅ Unique reverse alias `"variants"` so multiple product
      related models can coexist.
   ✅ FK cascades match the column-level references block.
========================================================= */

ProductVariant.associate = (models) => {
  if (!models || !models.Product) return;

  /* ---------- belongsTo Product (our side) ---------- */
  const alreadyLinkedToProduct = Object.values(
    ProductVariant.associations || {}
  ).some((assoc) => assoc.target === models.Product);

  if (!alreadyLinkedToProduct) {
    ProductVariant.belongsTo(models.Product, {
      foreignKey: "productId",
      as: "product",
      onUpdate: "CASCADE",
      onDelete: "CASCADE",
    });
  }

  /* ---------- hasMany ProductVariant (Product side) ---------- */
  if (
    !models.Product.associations ||
    !models.Product.associations.variants
  ) {
    models.Product.hasMany(ProductVariant, {
      foreignKey: "productId",
      as: "variants",
      onUpdate: "CASCADE",
      onDelete: "CASCADE",
    });
  }
};

module.exports = ProductVariant;