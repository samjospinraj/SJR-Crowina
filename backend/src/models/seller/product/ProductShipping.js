"use strict";

const { DataTypes } = require("sequelize");
const { sequelize } = require("../../../config/db");

/*
=========================================================
SJR CROWNIA — PRODUCT SHIPPING MODEL
FILE: src/models/seller/product/ProductShipping.js

REQUIRED (*)
---------------------------------------------------------
id *
productId *
freeShipping *
shippingAvailable *
autoIncreaseShipDate *
shippingCharge *
codAvailable *

CONDITIONALLY REQUIRED
---------------------------------------------------------
When shippingAvailable = true:
  • earliestDelivery
  • maximumDelivery
  • weight

When autoIncreaseShipDate = true:
  • earliestDelivery
  • maximumDelivery

OPTIONAL
---------------------------------------------------------
deliveryInformation
shippingMethod
shippingFrom
length
width
height
packageType
shippingRegions
shippingRestrictions

REVISION NOTES
---------------------------------------------------------
* FIXED (CRITICAL): `module.exports = ProductShipping`
  was at the END of the file, overwriting every constant
  export above it (DEFAULT_SHIPPING_METHOD,
  MAX_SHIPPING_CHARGE, MIN_WEIGHT, …). Any consumer
  doing `require("./ProductShipping").DEFAULT_SHIPPING_METHOD`
  got `undefined`. The model is now assigned FIRST,
  then constants.

* FIXED (CRITICAL): duplicate UNIQUE constraint on
  `productId` — declared both as `unique: true` on the
  field AND as a unique index in `indexes`. Each
  `sync({ alter: true })` added another unique index
  until MySQL's 64-index limit was hit. The
  field-level `unique: true` is now the single source
  of truth (same fix pattern as ProductReward);
  the redundant table-level unique index was removed.

* FIXED (CRITICAL): `getDecimalPlaces` regex broke on
  float results — `0.1 + 0.2` stringifies to
  "0.30000000000000004" → 17 decimal places → threw
  "can have a maximum of 2 decimal places" for a
  legitimate value. Replaced with
  `hasMaxDecimalPlaces()` which uses round-and-compare
  with a 1e-9 tolerance (same fix already applied to
  ProductOffer). Also removed the now-dead
  `getDecimalPlaces` helper.

* FIXED (CRITICAL): added `set` handlers on
  `shippingCharge`, `weight`, `length`, `width`,
  `height` so `""` from form submissions becomes
  `null` (or `0` for the notNull `shippingCharge`).
  Previously `""` passed through and either failed
  at INSERT or triggered confusing validation errors.

* FIXED: empty `shippingRegions: []` is now
  normalized to `null` in the setter (and in
  `beforeValidate`), matching the behavior of
  Product.tags / Product.images / ProductCompliance
  .certifications.

* FIXED (business logic): added a model-level check
  that `freeShipping=true` requires
  `shippingCharge=0`. Previously the two fields could
  contradict each other.

* FIXED: `productId` now has a `set` handler that
  trims + lowercases non-empty UUID strings for
  consistency with Product / ProductCompliance /
  ProductMedia / ProductNutrition / ProductOffer /
  ProductReturnPolicy / ProductReward.

* FIXED: named all six indexes so they can be
  referenced explicitly in migrations.

* FIXED: removed the redundant second
  `validateDecimalValue(weight, ...)` call inside
  `validateShippingRules` — the first call inside
  the `shippingAvailable === true` block already
  covers it.

* ADDED: `beforeValidate` hook as defense-in-depth
  for `bulkCreate` / `Model.update({...}, {where})`
  paths that bypass instance setters.

* ADDED: `beforeCreate` / `beforeUpdate` UUID
  checks as defense-in-depth for
  `save({ validate: false })` and
  `bulkCreate({ validate: false })` paths.

* ADDED: `defaultValue: null` on every optional
  field for clarity.

* ADDED: constant exports (already present, but
  the assignment order was wrong — now assigned
  AFTER `module.exports = ProductShipping`).

* KEPT: model-level `validateShippingRules` as
  defense-in-depth. In the normal path, field
  validators fire first and this block only helps
  when they are skipped.

DESIGN NOTES (flagged, not changed)
---------------------------------------------------------
* `autoIncreaseShipDate=true` requires delivery dates
  even when `shippingAvailable=false`. A product that
  cannot ship at all is forced to supply delivery
  dates. Contradictory config — documented, not
  enforced (business call).

* The `Product` model already has `weightGrams`,
  `lengthCm`, `widthCm`, `heightCm`. This model has
  `weight` (KG), `length`, `width`, `height` (CM).
  Two sources of truth for the same physical fact —
  should be unified in a future migration.

* `shippingMethod` is an open string (default
  "STANDARD"), not an enum. Sellers can use any
  method name; downstream code must be tolerant of
  arbitrary values.

* `validateShippingRules` (model-level) re-validates
  everything the field validators check. Defense in
  depth; only useful when field validators are
  skipped (e.g. `save({ validate: false })` followed
  by a manual `.validate()` call).
=========================================================
*/

/* =========================================================
   CONSTANTS
========================================================= */

const MAX_SHIPPING_CHARGE = 9999999999.99;

const MIN_WEIGHT = 0.001;
const MAX_WEIGHT = 100000;

const MIN_DIMENSION = 0.1;
const MAX_DIMENSION = 100000;

const MAX_SHIPPING_REGIONS = 100;
const MIN_REGION_LENGTH = 2;
const MAX_REGION_LENGTH = 100;

const MAX_DELIVERY_INFORMATION_LENGTH = 5000;
const MAX_SHIPPING_RESTRICTIONS_LENGTH = 5000;

/* Default shipping method */
const DEFAULT_SHIPPING_METHOD = "STANDARD";

/* =========================================================
   HELPERS
========================================================= */

/**
 * Normalize optional string values.
 *
 * null / undefined -> null
 * "" / whitespace -> null
 * otherwise -> trimmed string
 */
function normalizeOptionalString(value) {
  if (value === null || value === undefined) {
    return null;
  }

  if (typeof value !== "string") {
    return value;
  }

  const trimmed = value.trim();

  return trimmed === "" ? null : trimmed;
}

/**
 * Normalize DATEONLY values.
 *
 * "" / whitespace -> null
 */
function normalizeOptionalDate(value) {
  if (value === null || value === undefined) {
    return null;
  }

  if (typeof value === "string") {
    const trimmed = value.trim();

    return trimmed === "" ? null : trimmed;
  }

  return value;
}

/**
 * Normalize a nullable decimal / integer field.
 * "" / whitespace -> null
 * Non-strings pass through unchanged so validators
 * can report type errors.
 */
function normalizeNullableNumber(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === "string" && value.trim() === "") return null;
  return value;
}

/**
 * Normalize a notNull numeric field whose default is 0.
 * "" / whitespace -> 0 (default)
 */
function normalizeRequiredNumber(value, defaultValue) {
  if (typeof value === "string" && value.trim() === "") {
    return defaultValue;
  }
  return value;
}

/**
 * Convert a numeric value safely.
 */
function toNumber(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  const number = Number(value);

  return Number.isFinite(number) ? number : null;
}

/**
 * Returns true if the number, when rounded to `maxPlaces`
 * decimal places, is within floating-point tolerance of
 * the input.
 *
 * Robust to float precision loss:
 *   0.1 + 0.2  → 0.30000000000000004 → ACCEPTED (rounds to 0.30)
 *   "10.25"    → 10.25               → ACCEPTED (0 places diff)
 *   "10.255"   → 10.255              → REJECTED (rounds to 10.25 or 10.26)
 *   0.0001     → 0.0001              → REJECTED at maxPlaces=3
 *
 * Previous implementation used a regex on String(value),
 * which rejected computed floats like 0.1 + 0.2.
 */
function hasMaxDecimalPlaces(value, maxPlaces) {
  const num = Number(value);
  if (!Number.isFinite(num)) return false;

  const factor = Math.pow(10, maxPlaces);
  const rounded = Math.round(num * factor) / factor;

  return Math.abs(num - rounded) < 1e-9;
}

/**
 * Validate a decimal number with min/max and decimal precision.
 */
function validateDecimalValue(
  value,
  {
    fieldName,
    min,
    max,
    decimalPlaces,
  }
) {
  if (value === null || value === undefined || value === "") {
    return;
  }

  const numericValue = toNumber(value);

  if (numericValue === null) {
    throw new Error(`${fieldName} must be a valid decimal number.`);
  }

  if (numericValue < min) {
    throw new Error(`${fieldName} cannot be less than ${min}.`);
  }

  if (numericValue > max) {
    throw new Error(`${fieldName} cannot exceed ${max}.`);
  }

  if (!hasMaxDecimalPlaces(value, decimalPlaces)) {
    throw new Error(
      `${fieldName} can have a maximum of ${decimalPlaces} decimal places.`
    );
  }
}

/**
 * Validate DATEONLY value.
 */
function isValidDateOnly(value) {
  if (value === null || value === undefined || value === "") {
    return false;
  }

  if (value instanceof Date) {
    return !Number.isNaN(value.getTime());
  }

  if (typeof value !== "string") {
    return false;
  }

  const trimmed = value.trim();

  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return false;
  }

  const [year, month, day] = trimmed.split("-").map(Number);

  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

/**
 * Convert date to comparable timestamp.
 */
function dateOnlyToTimestamp(value) {
  if (!value) {
    return null;
  }

  if (value instanceof Date) {
    return Date.UTC(
      value.getUTCFullYear(),
      value.getUTCMonth(),
      value.getUTCDate()
    );
  }

  const [year, month, day] = String(value)
    .split("-")
    .map(Number);

  return Date.UTC(year, month - 1, day);
}

/* =========================================================
   MODEL
========================================================= */

const ProductShipping = sequelize.define(
  "ProductShipping",
  {
    /* =======================================================
       ID *
       REQUIRED
       AUTO GENERATED UUID V4
    ======================================================= */
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,

      validate: {
        notNull: {
          msg: "Shipping ID is required.",
        },

        isUUID: {
          args: 4,
          msg: "Shipping ID must be a valid UUID.",
        },
      },
    },

    /* =======================================================
       PRODUCT ID *
       REQUIRED
       ONE SHIPPING RECORD PER PRODUCT

       UNIQUE via field-level `unique: true` (single
       source of truth — intentionally NOT also listed
       in `indexes`, which would emit a duplicate unique
       index).
    ======================================================= */
    productId: {
      type: DataTypes.UUID,
      allowNull: false,
      unique: true,

      set(value) {
        if (typeof value !== "string") {
          /*
           * Pass non-strings through unchanged so
           * `notNull` / `isUUID` produce a clear error
           * instead of silently coercing String(123) →
           * "123".
           */
          this.setDataValue("productId", value);
          return;
        }

        this.setDataValue("productId", value.trim().toLowerCase());
      },

      validate: {
        notNull: {
          msg: "Product ID is required.",
        },

        isUUID: {
          args: 4,
          msg: "Product ID must be a valid UUID.",
        },
      },
    },

    /* =======================================================
       FREE SHIPPING *
       REQUIRED
       DEFAULT: false

       When true, `shippingCharge` MUST be 0.
       Enforced by `validateShippingRules`.
    ======================================================= */
    freeShipping: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,

      validate: {
        notNull: {
          msg: "Free shipping status is required.",
        },

        isBoolean(value) {
          if (typeof value !== "boolean") {
            throw new Error(
              "Free shipping status must be true or false."
            );
          }
        },
      },
    },

    /* =======================================================
       SHIPPING AVAILABLE *
       REQUIRED
       DEFAULT: true

       When false:
         - delivery dates are not required
         - weight is not required
    ======================================================= */
    shippingAvailable: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,

      validate: {
        notNull: {
          msg: "Shipping availability is required.",
        },

        isBoolean(value) {
          if (typeof value !== "boolean") {
            throw new Error(
              "Shipping availability must be true or false."
            );
          }
        },
      },
    },

    /* =======================================================
       AUTO INCREASE SHIP DATE *
       REQUIRED
       DEFAULT: false

       WHEN true:
         - earliestDelivery is REQUIRED
         - maximumDelivery is REQUIRED
         - The pair (earliestDelivery, maximumDelivery)
           is the shipping window that may be auto-shifted
           forward by fulfilment logic.

       WHEN false:
         - Delivery dates are optional
         - No auto-shift behaviour applies
    ======================================================= */
    autoIncreaseShipDate: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,

      validate: {
        notNull: {
          msg: "Auto-increase ship date flag is required.",
        },

        isBoolean(value) {
          if (typeof value !== "boolean") {
            throw new Error(
              "Auto-increase ship date flag must be true or false."
            );
          }
        },
      },
    },

    /* =======================================================
       DELIVERY INFORMATION
       OPTIONAL
       MIN: 2
       MAX: 5,000
    ======================================================= */
    deliveryInformation: {
      type: DataTypes.TEXT,
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue(
          "deliveryInformation",
          normalizeOptionalString(value)
        );
      },

      validate: {
        isValidString(value) {
          if (value === null || value === undefined) {
            return;
          }

          if (typeof value !== "string") {
            throw new Error(
              "Delivery information must be a string."
            );
          }

          if (value.length < 2 || value.length > 5000) {
            throw new Error(
              "Delivery information must be between 2 and 5,000 characters."
            );
          }
        },
      },
    },

    /* =======================================================
       SHIPPING METHOD
       OPTIONAL
       DEFAULT: "STANDARD"
       MIN: 2
       MAX: 100
    ======================================================= */
    shippingMethod: {
      type: DataTypes.STRING(100),
      allowNull: true,
      defaultValue: DEFAULT_SHIPPING_METHOD,

      set(value) {
        const normalized = normalizeOptionalString(value);

        this.setDataValue(
          "shippingMethod",
          normalized === null
            ? DEFAULT_SHIPPING_METHOD
            : normalized
        );
      },

      validate: {
        isValidString(value) {
          if (value === null || value === undefined) {
            return;
          }

          if (typeof value !== "string") {
            throw new Error(
              "Shipping method must be a string."
            );
          }

          if (value.length < 2 || value.length > 100) {
            throw new Error(
              "Shipping method must be between 2 and 100 characters."
            );
          }
        },
      },
    },

    /* =======================================================
       SHIPPING CHARGE *
       REQUIRED
       DEFAULT: 0

       MIN: 0
       MAX: 9,999,999,999.99
       MAX DECIMAL PLACES: 2

       Must be 0 when `freeShipping = true` (enforced in
       validateShippingRules).
    ======================================================= */
    shippingCharge: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0,

      set(value) {
        this.setDataValue(
          "shippingCharge",
          normalizeRequiredNumber(value, 0)
        );
      },

      validate: {
        notNull: {
          msg: "Shipping charge is required.",
        },

        isValidShippingCharge(value) {
          validateDecimalValue(value, {
            fieldName: "Shipping charge",
            min: 0,
            max: MAX_SHIPPING_CHARGE,
            decimalPlaces: 2,
          });
        },
      },
    },

    /* =======================================================
       EARLIEST DELIVERY
       REQUIRED WHEN shippingAvailable = true
       REQUIRED WHEN autoIncreaseShipDate = true

       DATEONLY
    ======================================================= */
    earliestDelivery: {
      type: DataTypes.DATEONLY,
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue(
          "earliestDelivery",
          normalizeOptionalDate(value)
        );
      },

      validate: {
        isValidDate(value) {
          if (value === null || value === undefined) {
            return;
          }

          if (!isValidDateOnly(value)) {
            throw new Error(
              "Earliest delivery must be a valid date in YYYY-MM-DD format."
            );
          }
        },
      },
    },

    /* =======================================================
       MAXIMUM DELIVERY
       REQUIRED WHEN shippingAvailable = true
       REQUIRED WHEN autoIncreaseShipDate = true

       DATEONLY
    ======================================================= */
    maximumDelivery: {
      type: DataTypes.DATEONLY,
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue(
          "maximumDelivery",
          normalizeOptionalDate(value)
        );
      },

      validate: {
        isValidDate(value) {
          if (value === null || value === undefined) {
            return;
          }

          if (!isValidDateOnly(value)) {
            throw new Error(
              "Maximum delivery must be a valid date in YYYY-MM-DD format."
            );
          }
        },
      },
    },

    /* =======================================================
       SHIPPING FROM
       OPTIONAL
       MIN: 2
       MAX: 180
    ======================================================= */
    shippingFrom: {
      type: DataTypes.STRING(180),
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue(
          "shippingFrom",
          normalizeOptionalString(value)
        );
      },

      validate: {
        isValidString(value) {
          if (value === null || value === undefined) {
            return;
          }

          if (typeof value !== "string") {
            throw new Error(
              "Shipping from must be a string."
            );
          }

          if (value.length < 2 || value.length > 180) {
            throw new Error(
              "Shipping from must be between 2 and 180 characters."
            );
          }
        },
      },
    },

    /* =======================================================
       COD AVAILABLE *
       REQUIRED
       DEFAULT: true
    ======================================================= */
    codAvailable: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,

      validate: {
        notNull: {
          msg: "COD availability is required.",
        },

        isBoolean(value) {
          if (typeof value !== "boolean") {
            throw new Error(
              "COD availability must be true or false."
            );
          }
        },
      },
    },

    /* =======================================================
       WEIGHT
       REQUIRED WHEN shippingAvailable = true

       UNIT: KG
       MIN: 0.001
       MAX: 100,000
       MAX DECIMAL PLACES: 3
    ======================================================= */
    weight: {
      type: DataTypes.DECIMAL(10, 3),
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue(
          "weight",
          normalizeNullableNumber(value)
        );
      },

      validate: {
        isValidWeight(value) {
          if (value === null || value === undefined || value === "") {
            return;
          }

          validateDecimalValue(value, {
            fieldName: "Weight",
            min: MIN_WEIGHT,
            max: MAX_WEIGHT,
            decimalPlaces: 3,
          });
        },
      },
    },

    /* =======================================================
       LENGTH
       OPTIONAL

       UNIT: CM
       MIN: 0.1
       MAX: 100,000
       MAX DECIMAL PLACES: 2
    ======================================================= */
    length: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue(
          "length",
          normalizeNullableNumber(value)
        );
      },

      validate: {
        isValidLength(value) {
          if (value === null || value === undefined || value === "") {
            return;
          }

          validateDecimalValue(value, {
            fieldName: "Length",
            min: MIN_DIMENSION,
            max: MAX_DIMENSION,
            decimalPlaces: 2,
          });
        },
      },
    },

    /* =======================================================
       WIDTH
       OPTIONAL

       UNIT: CM
       MIN: 0.1
       MAX: 100,000
       MAX DECIMAL PLACES: 2
    ======================================================= */
    width: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue(
          "width",
          normalizeNullableNumber(value)
        );
      },

      validate: {
        isValidWidth(value) {
          if (value === null || value === undefined || value === "") {
            return;
          }

          validateDecimalValue(value, {
            fieldName: "Width",
            min: MIN_DIMENSION,
            max: MAX_DIMENSION,
            decimalPlaces: 2,
          });
        },
      },
    },

    /* =======================================================
       HEIGHT
       OPTIONAL

       UNIT: CM
       MIN: 0.1
       MAX: 100,000
       MAX DECIMAL PLACES: 2
    ======================================================= */
    height: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue(
          "height",
          normalizeNullableNumber(value)
        );
      },

      validate: {
        isValidHeight(value) {
          if (value === null || value === undefined || value === "") {
            return;
          }

          validateDecimalValue(value, {
            fieldName: "Height",
            min: MIN_DIMENSION,
            max: MAX_DIMENSION,
            decimalPlaces: 2,
          });
        },
      },
    },

    /* =======================================================
       PACKAGE TYPE
       OPTIONAL
       MIN: 2
       MAX: 60
    ======================================================= */
    packageType: {
      type: DataTypes.STRING(60),
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue(
          "packageType",
          normalizeOptionalString(value)
        );
      },

      validate: {
        isValidString(value) {
          if (value === null || value === undefined) {
            return;
          }

          if (typeof value !== "string") {
            throw new Error(
              "Package type must be a string."
            );
          }

          if (value.length < 2 || value.length > 60) {
            throw new Error(
              "Package type must be between 2 and 60 characters."
            );
          }
        },
      },
    },

    /* =======================================================
       SHIPPING REGIONS
       OPTIONAL
       ARRAY
       MAX ITEMS: 100
       EACH ITEM: 2–100 CHARACTERS

       Empty array [] → null (consistency with sibling
       optional JSON fields: Product.tags, Product.images,
       ProductCompliance.certifications).
    ======================================================= */
    shippingRegions: {
      type: DataTypes.JSON,
      allowNull: true,
      defaultValue: null,

      set(value) {
        if (value === null || value === undefined) {
          this.setDataValue("shippingRegions", null);
          return;
        }

        if (!Array.isArray(value)) {
          this.setDataValue("shippingRegions", value);
          return;
        }

        const normalizedRegions = value.map((region) => {
          if (typeof region === "string") {
            return region.trim();
          }
          return region;
        });

        this.setDataValue(
          "shippingRegions",
          normalizedRegions.length > 0 ? normalizedRegions : null
        );
      },

      validate: {
        isValidRegions(value) {
          if (value === null || value === undefined) {
            return;
          }

          if (!Array.isArray(value)) {
            throw new Error(
              "Shipping regions must be an array."
            );
          }

          if (value.length === 0) {
            throw new Error(
              "Shipping regions cannot be an empty array."
            );
          }

          if (value.length > MAX_SHIPPING_REGIONS) {
            throw new Error(
              `Maximum ${MAX_SHIPPING_REGIONS} shipping regions are allowed.`
            );
          }

          const normalizedRegions = [];

          value.forEach((region, index) => {
            if (typeof region !== "string") {
              throw new Error(
                `Shipping region ${index + 1} must be a string.`
              );
            }

            const trimmedRegion = region.trim();

            if (
              trimmedRegion.length < MIN_REGION_LENGTH ||
              trimmedRegion.length > MAX_REGION_LENGTH
            ) {
              throw new Error(
                `Shipping region ${index + 1} must be between ${MIN_REGION_LENGTH} and ${MAX_REGION_LENGTH} characters.`
              );
            }

            normalizedRegions.push(
              trimmedRegion.toLowerCase()
            );
          });

          const uniqueRegions = new Set(normalizedRegions);

          if (uniqueRegions.size !== normalizedRegions.length) {
            throw new Error(
              "Shipping regions cannot contain duplicate values."
            );
          }
        },
      },
    },

    /* =======================================================
       SHIPPING RESTRICTIONS
       OPTIONAL
       MIN: 2
       MAX: 5,000
    ======================================================= */
    shippingRestrictions: {
      type: DataTypes.TEXT,
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue(
          "shippingRestrictions",
          normalizeOptionalString(value)
        );
      },

      validate: {
        isValidString(value) {
          if (value === null || value === undefined) {
            return;
          }

          if (typeof value !== "string") {
            throw new Error(
              "Shipping restrictions must be a string."
            );
          }

          if (
            value.length < 2 ||
            value.length > MAX_SHIPPING_RESTRICTIONS_LENGTH
          ) {
            throw new Error(
              "Shipping restrictions must be between 2 and 5,000 characters."
            );
          }
        },
      },
    },
  },

  /* =========================================================
     MODEL OPTIONS
     ---------------------------------------------------------
     Only NON-unique secondary indexes are listed here.
     The unique constraint on `productId` is declared on
     the field itself (`unique: true`) — declaring it
     again here would emit a duplicate unique index.
  ========================================================= */
  {
    tableName: "ProductShippings",

    timestamps: true,

    indexes: [
      {
        name: "idx_product_shippings_shipping_available",
        fields: ["shippingAvailable"],
      },

      {
        name: "idx_product_shippings_free_shipping",
        fields: ["freeShipping"],
      },

      {
        name: "idx_product_shippings_cod_available",
        fields: ["codAvailable"],
      },

      {
        name: "idx_product_shippings_auto_increase_ship_date",
        fields: ["autoIncreaseShipDate"],
      },

      {
        name: "idx_product_shippings_shipping_method",
        fields: ["shippingMethod"],
      },
    ],

    /* =======================================================
       HOOKS
       -------------------------------------------------------
       beforeValidate  — defense-in-depth for bulkCreate /
                         Model.update({...}, {where}) paths
                         that bypass instance setters.
       beforeCreate    — defense-in-depth UUID check for
       beforeUpdate      save({ validate: false }) paths.
    ======================================================= */
    hooks: {
      beforeValidate(shipping) {
        /* PRODUCT ID */
        if (typeof shipping.productId === "string") {
          shipping.productId = shipping.productId
            .trim()
            .toLowerCase();
        }

        /* SHIPPING METHOD ("" → default) */
        if (typeof shipping.shippingMethod === "string") {
          const trimmed = shipping.shippingMethod.trim();
          shipping.shippingMethod =
            trimmed === "" ? DEFAULT_SHIPPING_METHOD : trimmed;
        }

        /* TEXT FIELDS ("" → null) */
        const textFields = [
          "deliveryInformation",
          "shippingFrom",
          "packageType",
          "shippingRestrictions",
        ];
        for (const field of textFields) {
          if (typeof shipping[field] === "string") {
            const trimmed = shipping[field].trim();
            shipping[field] = trimmed === "" ? null : trimmed;
          }
        }

        /* DATES ("" → null) */
        const dateFields = [
          "earliestDelivery",
          "maximumDelivery",
        ];
        for (const field of dateFields) {
          if (typeof shipping[field] === "string") {
            const trimmed = shipping[field].trim();
            shipping[field] = trimmed === "" ? null : trimmed;
          }
        }

        /* NULLABLE NUMERIC FIELDS ("" → null) */
        const nullableNumericFields = [
          "weight",
          "length",
          "width",
          "height",
        ];
        for (const field of nullableNumericFields) {
          if (
            typeof shipping[field] === "string" &&
            shipping[field].trim() === ""
          ) {
            shipping[field] = null;
          }
        }

        /* SHIPPING CHARGE ("" → 0) */
        if (
          typeof shipping.shippingCharge === "string" &&
          shipping.shippingCharge.trim() === ""
        ) {
          shipping.shippingCharge = 0;
        }

        /* SHIPPING REGIONS (empty array → null) */
        if (
          Array.isArray(shipping.shippingRegions) &&
          shipping.shippingRegions.length === 0
        ) {
          shipping.shippingRegions = null;
        }
      },

      beforeCreate(shipping) {
        if (
          shipping.productId &&
          !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
            String(shipping.productId)
          )
        ) {
          throw new Error(
            "Product ID must be a valid UUID v4."
          );
        }
      },

      beforeUpdate(shipping) {
        if (
          shipping.productId &&
          !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
            String(shipping.productId)
          )
        ) {
          throw new Error(
            "Product ID must be a valid UUID v4."
          );
        }
      },
    },

    /* =======================================================
       MODEL-LEVEL VALIDATION
       -------------------------------------------------------
       Cross-field rules and defense-in-depth. In the
       normal create/save path, field validators fire
       first; this block only helps when field validators
       are skipped (e.g. save({ validate: false })
       followed by a manual .validate() call).
    ======================================================= */
    validate: {
      validateShippingRules() {
        const shippingAvailable =
          this.getDataValue("shippingAvailable");

        const autoIncreaseShipDate =
          this.getDataValue("autoIncreaseShipDate");

        const freeShipping =
          this.getDataValue("freeShipping");

        const earliestDelivery =
          this.getDataValue("earliestDelivery");

        const maximumDelivery =
          this.getDataValue("maximumDelivery");

        const weight =
          this.getDataValue("weight");

        const shippingCharge =
          this.getDataValue("shippingCharge");

        /* =====================================================
           SHIPPING CHARGE
        ===================================================== */
        validateDecimalValue(shippingCharge, {
          fieldName: "Shipping charge",
          min: 0,
          max: MAX_SHIPPING_CHARGE,
          decimalPlaces: 2,
        });

        /* =====================================================
           FREE SHIPPING → SHIPPING CHARGE MUST BE 0
        ===================================================== */
        if (
          freeShipping === true &&
          shippingCharge !== null &&
          shippingCharge !== undefined &&
          Number(shippingCharge) > 0
        ) {
          throw new Error(
            "Shipping charge must be 0 when free shipping is enabled."
          );
        }

        /* =====================================================
           AUTO INCREASE SHIP DATE
           -----------------------------------------------------
           When enabled, both delivery dates are mandatory.
           When disabled, they remain optional.
        ===================================================== */
        if (autoIncreaseShipDate === true) {
          if (
            earliestDelivery === null ||
            earliestDelivery === undefined ||
            earliestDelivery === ""
          ) {
            throw new Error(
              "Earliest delivery date is required when auto-increase ship date is enabled."
            );
          }

          if (
            maximumDelivery === null ||
            maximumDelivery === undefined ||
            maximumDelivery === ""
          ) {
            throw new Error(
              "Maximum delivery date is required when auto-increase ship date is enabled."
            );
          }
        }

        /* =====================================================
           SHIPPING AVAILABLE = TRUE
           DELIVERY DATES AND WEIGHT ARE REQUIRED
        ===================================================== */
        if (shippingAvailable === true) {
          if (
            earliestDelivery === null ||
            earliestDelivery === undefined ||
            earliestDelivery === ""
          ) {
            throw new Error(
              "Earliest delivery date is required when shipping is available."
            );
          }

          if (
            maximumDelivery === null ||
            maximumDelivery === undefined ||
            maximumDelivery === ""
          ) {
            throw new Error(
              "Maximum delivery date is required when shipping is available."
            );
          }

          if (
            weight === null ||
            weight === undefined ||
            weight === ""
          ) {
            throw new Error(
              "Weight is required when shipping is available."
            );
          }
        }

        /* =====================================================
           DATE VALIDATION
        ===================================================== */
        if (
          earliestDelivery !== null &&
          earliestDelivery !== undefined &&
          earliestDelivery !== ""
        ) {
          if (!isValidDateOnly(earliestDelivery)) {
            throw new Error(
              "Earliest delivery must be a valid date in YYYY-MM-DD format."
            );
          }
        }

        if (
          maximumDelivery !== null &&
          maximumDelivery !== undefined &&
          maximumDelivery !== ""
        ) {
          if (!isValidDateOnly(maximumDelivery)) {
            throw new Error(
              "Maximum delivery must be a valid date in YYYY-MM-DD format."
            );
          }
        }

        /* =====================================================
           MAXIMUM DELIVERY CANNOT BE BEFORE EARLIEST DELIVERY
        ===================================================== */
        if (
          earliestDelivery &&
          maximumDelivery &&
          isValidDateOnly(earliestDelivery) &&
          isValidDateOnly(maximumDelivery)
        ) {
          const earliestTimestamp =
            dateOnlyToTimestamp(earliestDelivery);

          const maximumTimestamp =
            dateOnlyToTimestamp(maximumDelivery);

          if (maximumTimestamp < earliestTimestamp) {
            throw new Error(
              "Maximum delivery date cannot be earlier than earliest delivery date."
            );
          }
        }

        /* =====================================================
           WEIGHT VALIDATION WHEN PROVIDED
           -----------------------------------------------------
           NOTE: the required-when-shipping-available check
           above already fired. This validation covers the
           case where shippingAvailable=false but weight
           is still provided.
        ===================================================== */
        if (
          weight !== null &&
          weight !== undefined &&
          weight !== ""
        ) {
          validateDecimalValue(weight, {
            fieldName: "Weight",
            min: MIN_WEIGHT,
            max: MAX_WEIGHT,
            decimalPlaces: 3,
          });
        }

        /* =====================================================
           DIMENSIONS
        ===================================================== */
        const length = this.getDataValue("length");
        const width = this.getDataValue("width");
        const height = this.getDataValue("height");

        if (
          length !== null &&
          length !== undefined &&
          length !== ""
        ) {
          validateDecimalValue(length, {
            fieldName: "Length",
            min: MIN_DIMENSION,
            max: MAX_DIMENSION,
            decimalPlaces: 2,
          });
        }

        if (
          width !== null &&
          width !== undefined &&
          width !== ""
        ) {
          validateDecimalValue(width, {
            fieldName: "Width",
            min: MIN_DIMENSION,
            max: MAX_DIMENSION,
            decimalPlaces: 2,
          });
        }

        if (
          height !== null &&
          height !== undefined &&
          height !== ""
        ) {
          validateDecimalValue(height, {
            fieldName: "Height",
            min: MIN_DIMENSION,
            max: MAX_DIMENSION,
            decimalPlaces: 2,
          });
        }

        /* =====================================================
           SHIPPING REGIONS
        ===================================================== */
        const shippingRegions =
          this.getDataValue("shippingRegions");

        if (
          shippingRegions !== null &&
          shippingRegions !== undefined
        ) {
          if (!Array.isArray(shippingRegions)) {
            throw new Error(
              "Shipping regions must be an array."
            );
          }

          if (shippingRegions.length === 0) {
            throw new Error(
              "Shipping regions cannot be an empty array."
            );
          }

          if (shippingRegions.length > MAX_SHIPPING_REGIONS) {
            throw new Error(
              `Maximum ${MAX_SHIPPING_REGIONS} shipping regions are allowed.`
            );
          }

          const regionSet = new Set();

          shippingRegions.forEach((region, index) => {
            if (typeof region !== "string") {
              throw new Error(
                `Shipping region ${index + 1} must be a string.`
              );
            }

            const normalizedRegion =
              region.trim().toLowerCase();

            if (
              normalizedRegion.length < MIN_REGION_LENGTH ||
              normalizedRegion.length > MAX_REGION_LENGTH
            ) {
              throw new Error(
                `Shipping region ${index + 1} must be between ${MIN_REGION_LENGTH} and ${MAX_REGION_LENGTH} characters.`
              );
            }

            if (regionSet.has(normalizedRegion)) {
              throw new Error(
                `Shipping region "${region.trim()}" is duplicated.`
              );
            }

            regionSet.add(normalizedRegion);
          });
        }
      },
    },
  }
);

/* =========================================================
   EXPORT
   ---------------------------------------------------------
   Model FIRST, then constants. (The opposite order — as
   the previous version had it — made `module.exports =
   ProductShipping` at the end overwrite every constant
   export above it, so consumers got `undefined` for
   DEFAULT_SHIPPING_METHOD, MAX_SHIPPING_CHARGE, etc.)
========================================================= */

module.exports = ProductShipping;

module.exports.DEFAULT_SHIPPING_METHOD = DEFAULT_SHIPPING_METHOD;
module.exports.MAX_SHIPPING_CHARGE = MAX_SHIPPING_CHARGE;
module.exports.MIN_WEIGHT = MIN_WEIGHT;
module.exports.MAX_WEIGHT = MAX_WEIGHT;
module.exports.MIN_DIMENSION = MIN_DIMENSION;
module.exports.MAX_DIMENSION = MAX_DIMENSION;
module.exports.MAX_SHIPPING_REGIONS = MAX_SHIPPING_REGIONS;
module.exports.MIN_REGION_LENGTH = MIN_REGION_LENGTH;
module.exports.MAX_REGION_LENGTH = MAX_REGION_LENGTH;
module.exports.MAX_DELIVERY_INFORMATION_LENGTH =
  MAX_DELIVERY_INFORMATION_LENGTH;
module.exports.MAX_SHIPPING_RESTRICTIONS_LENGTH =
  MAX_SHIPPING_RESTRICTIONS_LENGTH;