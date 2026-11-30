"use strict";

const { DataTypes } = require("sequelize");
const { sequelize } = require("../../../config/db");

/*
=========================================================
SJR CROWNIA — PRODUCT OFFER MODEL
FILE: src/models/seller/product/ProductOffer.js

REQUIRED (*)
---------------------------------------------------------
id *
productId *
enabled *

REQUIRED WHEN enabled === true
---------------------------------------------------------
title
type
value
startDate
endDate

OPTIONAL
---------------------------------------------------------
minimumQuantity
maximumDiscount
usageLimit

REVISION NOTES
---------------------------------------------------------
* FIXED (CRITICAL): duplicate UNIQUE constraint on
  `productId` — it was declared both as `unique: true`
  on the field AND as a unique index entry. Sequelize
  therefore emitted two unique indexes; each
  `sync({ alter: true })` added another, eventually
  hitting MySQL's 64-index limit. The field-level
  `unique: true` has been removed; the named
  table-level index is the single source of truth
  (same pattern already applied to ProductCompliance,
  ProductDetail, ProductCoupon, ProductNutrition).

* FIXED (CRITICAL): the built-in `len` validator is
  NOT null-safe — it throws on `null` even with
  `allowNull: true`. Replaced on `title` with
  `safeLengthValidator` (same fix already applied to
  ProductDetail and ProductNutrition). Without this,
  saving an offer with `enabled=false` and `title=null`
  crashed.

* FIXED: custom `isDecimal` regex
  `/^\d+(\.\d{1,2})?$/` rejected legitimate
  floating-point results (e.g. `0.1 + 0.2` stringifies
  to "0.30000000000000004"). Replaced with a
  round-and-compare check (`hasMaxTwoDecimalPlaces`)
  that tolerates float precision loss up to 1e-9.

* FIXED: added `set` handlers on optional numeric
  fields (`value`, `maximumDiscount`, `usageLimit`,
  `minimumQuantity`) so `""` from form submissions
  becomes `null` instead of triggering confusing
  isDecimal / isInt errors.

* FIXED: `type` setter now converts `""` → `null` so
  an empty form value does not produce a misleading
  "must be FLAT or PERCENTAGE" error.

* FIXED: removed `notEmpty` on `productId` — it threw
  on `null` with a misleading message before `notNull`
  could fire.

* FIXED: removed redundant validators
  `validMaximumDiscount` and `flatPositive` — they
  re-checked `>= 0.01` which `min: { args: [0.01] }`
  already covers. Sequelize collects ALL validator
  errors, so a single bad value produced two errors
  with slightly different wording.

* FIXED: renamed custom `isDate` / `isDecimal`
  validators to `isValidDate` / `isValidDecimal` —
  defining them as functions previously OVERRODE
  Sequelize's built-ins, which was confusing.

* FIXED: `startDate` / `endDate` setters now also
  normalize whitespace-only strings (`"   "`) to null.

* ADDED: `beforeValidate` hook as defense-in-depth
  for `bulkCreate` / `Model.update({...}, {where})`
  paths that may bypass instance setters.

* ADDED: `OFFER_TYPES` constant as single source of
  truth (was previously hard-coded in three places).

* ADDED: constant exports (`OFFER_TYPES`,
  `MAX_MONEY`, `MAX_TITLE_LENGTH`, `MAX_QUANTITY`,
  `MAX_USAGE_LIMIT`) for consumers and tests.

* KEPT: model-level `validateOfferRules` as defense
  in depth — it fires when field validators are
  skipped (e.g. `{ validate: false }` followed by a
  manual `.validate()` call). In the normal path it
  is redundant with the field validators, but that's
  harmless.
=========================================================
*/

/* =========================================================
   CONSTANTS
========================================================= */

const MAX_MONEY = 9999999999.99;
const MAX_TITLE_LENGTH = 180;
const MAX_QUANTITY = 1000000;
const MAX_USAGE_LIMIT = 1000000000;

const OFFER_TYPES = Object.freeze(["FLAT", "PERCENTAGE"]);

/* =========================================================
   HELPERS
========================================================= */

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
 * Normalize "" / whitespace-only / null / undefined to
 * null. Non-string primitives pass through so isInt /
 * isDecimal validators can produce a meaningful error.
 */
function normalizeNullableNumber(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === "string" && value.trim() === "") return null;
  return value;
}

function normalizeNullableDate(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === "string" && value.trim() === "") return null;
  return value;
}

function isEmptyValue(value) {
  return (
    value === null ||
    value === undefined ||
    value === ""
  );
}

function isValidFiniteNumber(value) {
  if (value === null || value === undefined || value === "") {
    return false;
  }

  /* Reject non-primitive types explicitly */
  if (typeof value === "object" || typeof value === "boolean") {
    return false;
  }

  const number = Number(value);

  return Number.isFinite(number);
}

function parseDateSafely(value) {
  if (!value) return null;

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return date;
}

/**
 * NULL-SAFE length validator factory.
 *
 * Sequelize's built-in `len` validator FAILS on null
 * values even when `allowNull: true`. This wrapper skips
 * validation when the value is null/undefined and only
 * checks length for actual strings.
 */
function safeLengthValidator(min, max, message) {
  return function validateSafeLength(value) {
    if (value === null || value === undefined) {
      return; // skip — field is optional
    }

    if (typeof value !== "string") {
      throw new Error(message);
    }

    if (value.length < min || value.length > max) {
      throw new Error(message);
    }
  };
}

/**
 * Returns true if the number, when rounded to two decimal
 * places, is within floating-point tolerance of the input.
 *
 * Robust to float precision loss:
 *   0.1 + 0.2  → 0.30000000000000004  → ACCEPTED (rounds to 0.30)
 *   100.001    → 100.001              → REJECTED (rounds to 100.00)
 *
 * Previous regex `/^\d+(\.\d{1,2})?$/` rejected the first case.
 */
function hasMaxTwoDecimalPlaces(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return false;
  const rounded = Math.round(num * 100) / 100;
  return Math.abs(num - rounded) < 1e-9;
}

/* =========================================================
   MODEL
========================================================= */

const ProductOffer = sequelize.define(
  "ProductOffer",
  {
    /* =======================================================
       ID *
       AUTO GENERATED
       UUID v4
    ======================================================= */
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,

      validate: {
        notNull: {
          msg: "Offer ID is required.",
        },

        isUUID: {
          args: 4,
          msg: "Offer ID must be a valid UUID v4.",
        },
      },
    },

    /* =======================================================
       PRODUCT ID *
       REQUIRED
       ONE OFFER PER PRODUCT
       UNIQUE (via table-level index only — see REVISION
              NOTES in header; do NOT add `unique: true`
              here or Sequelize will create a duplicate
              unique index.)
    ======================================================= */
    productId: {
      type: DataTypes.UUID,
      allowNull: false,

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

        this.setDataValue(
          "productId",
          value.trim().toLowerCase()
        );
      },

      validate: {
        notNull: {
          msg: "Product ID is required.",
        },

        /* NOTE: `notEmpty` was intentionally removed — it
           threw on null with a misleading message before
           `notNull` could fire. */

        isUUID: {
          args: 4,
          msg: "Product ID must be a valid UUID v4.",
        },
      },
    },

    /* =======================================================
       ENABLED *
       REQUIRED
       DEFAULT: false
    ======================================================= */
    enabled: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,

      validate: {
        notNull: {
          msg: "Offer enabled status is required.",
        },

        isBoolean(value) {
          if (typeof value !== "boolean") {
            throw new Error(
              "Offer enabled status must be true or false."
            );
          }
        },
      },
    },

    /* =======================================================
       TITLE
       REQUIRED WHEN ENABLED
       MIN: 2
       MAX: 180
    ======================================================= */
    title: {
      type: DataTypes.STRING(MAX_TITLE_LENGTH),
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue(
          "title",
          normalizeOptionalString(value)
        );
      },

      validate: {
        isValidTitle: safeLengthValidator(
          2,
          MAX_TITLE_LENGTH,
          `Offer title must be between 2 and ${MAX_TITLE_LENGTH} characters.`
        ),

        requiredWhenEnabled(value) {
          if (
            this.enabled === true &&
            isEmptyValue(value)
          ) {
            throw new Error(
              "Offer title is required when the offer is enabled."
            );
          }
        },
      },
    },

    /* =======================================================
       TYPE
       REQUIRED WHEN ENABLED
       FLAT / PERCENTAGE
       "" → null
    ======================================================= */
    type: {
      type: DataTypes.ENUM(...OFFER_TYPES),
      allowNull: true,
      defaultValue: null,

      set(value) {
        if (typeof value !== "string") {
          this.setDataValue("type", value);
          return;
        }

        const cleanValue = value.trim().toUpperCase();

        this.setDataValue(
          "type",
          cleanValue === "" ? null : cleanValue
        );
      },

      validate: {
        isIn: {
          args: [OFFER_TYPES],
          msg: "Offer type must be FLAT or PERCENTAGE.",
        },

        requiredWhenEnabled(value) {
          if (
            this.enabled === true &&
            isEmptyValue(value)
          ) {
            throw new Error(
              "Offer type is required when the offer is enabled."
            );
          }
        },
      },
    },

    /* =======================================================
       VALUE
       REQUIRED WHEN ENABLED
       MIN: 0.01
       MAX: 9,999,999,999.99

       FLAT:       0.01 - 9,999,999,999.99
       PERCENTAGE: 0.01 - 100
    ======================================================= */
    value: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue(
          "value",
          normalizeNullableNumber(value)
        );
      },

      validate: {
        isValidDecimal(value) {
          if (value === null || value === undefined) {
            return;
          }

          if (!isValidFiniteNumber(value)) {
            throw new Error(
              "Offer value must be a valid finite decimal number."
            );
          }

          if (!hasMaxTwoDecimalPlaces(value)) {
            throw new Error(
              "Offer value can contain a maximum of 2 decimal places."
            );
          }
        },

        min: {
          args: [0.01],
          msg: "Offer value must be at least 0.01.",
        },

        max: {
          args: [MAX_MONEY],
          msg: "Offer value cannot exceed 9,999,999,999.99.",
        },

        requiredWhenEnabled(value) {
          if (
            this.enabled === true &&
            isEmptyValue(value)
          ) {
            throw new Error(
              "Offer value is required when the offer is enabled."
            );
          }
        },

        percentageLimit(value) {
          if (
            this.type === "PERCENTAGE" &&
            value !== null &&
            value !== undefined &&
            Number(value) > 100
          ) {
            throw new Error(
              "Percentage offer value cannot exceed 100%."
            );
          }
        },
      },
    },

    /* =======================================================
       START DATE
       REQUIRED WHEN ENABLED
       "" / whitespace → null
    ======================================================= */
    startDate: {
      type: DataTypes.DATE,
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue(
          "startDate",
          normalizeNullableDate(value)
        );
      },

      validate: {
        isValidDate(value) {
          if (value === null || value === undefined) {
            return;
          }

          if (!parseDateSafely(value)) {
            throw new Error(
              "Start date must be a valid date."
            );
          }
        },

        requiredWhenEnabled(value) {
          if (
            this.enabled === true &&
            isEmptyValue(value)
          ) {
            throw new Error(
              "Start date is required when the offer is enabled."
            );
          }
        },
      },
    },

    /* =======================================================
       END DATE
       REQUIRED WHEN ENABLED
       MUST BE AFTER START DATE
       "" / whitespace → null
    ======================================================= */
    endDate: {
      type: DataTypes.DATE,
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue(
          "endDate",
          normalizeNullableDate(value)
        );
      },

      validate: {
        isValidDate(value) {
          if (value === null || value === undefined) {
            return;
          }

          if (!parseDateSafely(value)) {
            throw new Error(
              "End date must be a valid date."
            );
          }
        },

        requiredWhenEnabled(value) {
          if (
            this.enabled === true &&
            isEmptyValue(value)
          ) {
            throw new Error(
              "End date is required when the offer is enabled."
            );
          }
        },

        afterStartDate(value) {
          if (
            value === null ||
            value === undefined ||
            !this.startDate
          ) {
            return;
          }

          const start = parseDateSafely(this.startDate);
          const end = parseDateSafely(value);

          if (!start || !end) {
            return;
          }

          if (end <= start) {
            throw new Error(
              "End date must be later than start date."
            );
          }
        },
      },
    },

    /* =======================================================
       MINIMUM QUANTITY
       OPTIONAL
       DEFAULT: 1
       MIN: 1
       MAX: 1,000,000
       "" → null
    ======================================================= */
    minimumQuantity: {
      type: DataTypes.INTEGER,
      allowNull: true,
      defaultValue: 1,

      set(value) {
        this.setDataValue(
          "minimumQuantity",
          normalizeNullableNumber(value)
        );
      },

      validate: {
        isInt: {
          msg: "Minimum quantity must be a whole number.",
        },

        min: {
          args: [1],
          msg: "Minimum quantity must be at least 1.",
        },

        max: {
          args: [MAX_QUANTITY],
          msg: "Minimum quantity cannot exceed 1,000,000.",
        },
      },
    },

    /* =======================================================
       MAXIMUM DISCOUNT
       OPTIONAL
       MIN: 0.01
       MAX: 9,999,999,999.99

       Meaningful for both FLAT and PERCENTAGE offers:
         • PERCENTAGE: caps the absolute discount amount
         • FLAT:       can act as a floor/max cap when the
                       offer is combined with other rules
       "" → null
    ======================================================= */
    maximumDiscount: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue(
          "maximumDiscount",
          normalizeNullableNumber(value)
        );
      },

      validate: {
        isValidDecimal(value) {
          if (value === null || value === undefined) {
            return;
          }

          if (!isValidFiniteNumber(value)) {
            throw new Error(
              "Maximum discount must be a valid finite decimal number."
            );
          }

          if (!hasMaxTwoDecimalPlaces(value)) {
            throw new Error(
              "Maximum discount can contain a maximum of 2 decimal places."
            );
          }
        },

        min: {
          args: [0.01],
          msg: "Maximum discount must be at least 0.01.",
        },

        max: {
          args: [MAX_MONEY],
          msg: "Maximum discount cannot exceed 9,999,999,999.99.",
        },
      },
    },

    /* =======================================================
       USAGE LIMIT
       OPTIONAL
       MIN: 1
       MAX: 1,000,000,000
       "" → null
    ======================================================= */
    usageLimit: {
      type: DataTypes.INTEGER,
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue(
          "usageLimit",
          normalizeNullableNumber(value)
        );
      },

      validate: {
        isInt: {
          msg: "Usage limit must be a whole number.",
        },

        min: {
          args: [1],
          msg: "Usage limit must be at least 1.",
        },

        max: {
          args: [MAX_USAGE_LIMIT],
          msg: "Usage limit cannot exceed 1,000,000,000.",
        },
      },
    },
  },

  /* =========================================================
     MODEL OPTIONS
  ========================================================= */
  {
    tableName: "ProductOffers",

    timestamps: true,

    indexes: [
      /*
       * Single source of truth for the "one offer per
       * product" constraint. Do NOT add `unique: true` on
       * the field as well — that produces a duplicate
       * unique index.
       */
      {
        name: "uq_product_offers_product_id",
        unique: true,
        fields: ["productId"],
      },

      {
        name: "idx_product_offers_enabled",
        fields: ["enabled"],
      },

      {
        name: "idx_product_offers_dates",
        fields: ["startDate", "endDate"],
      },
    ],

    /* =======================================================
       BEFORE VALIDATE HOOK
       -------------------------------------------------------
       Defense-in-depth for paths that bypass instance
       setters (e.g. `Model.update({...}, { where })`,
       `bulkCreate`).
    ======================================================= */
    hooks: {
      beforeValidate(offer) {
        /* PRODUCT ID */
        if (typeof offer.productId === "string") {
          offer.productId = offer.productId.trim().toLowerCase();
        }

        /* TITLE */
        if (typeof offer.title === "string") {
          const trimmed = offer.title.trim();
          offer.title = trimmed === "" ? null : trimmed;
        }

        /* TYPE */
        if (typeof offer.type === "string") {
          const clean = offer.type.trim().toUpperCase();
          offer.type = clean === "" ? null : clean;
        }

        /* DATES */
        if (
          typeof offer.startDate === "string" &&
          offer.startDate.trim() === ""
        ) {
          offer.startDate = null;
        }
        if (
          typeof offer.endDate === "string" &&
          offer.endDate.trim() === ""
        ) {
          offer.endDate = null;
        }

        /* NUMERIC FIELDS */
        const numericFields = [
          "value",
          "maximumDiscount",
          "usageLimit",
          "minimumQuantity",
        ];
        for (const field of numericFields) {
          if (
            typeof offer[field] === "string" &&
            offer[field].trim() === ""
          ) {
            offer[field] = null;
          }
        }
      },
    },

    /* =======================================================
       MODEL-LEVEL CROSS-FIELD VALIDATION
       -------------------------------------------------------
       Defense-in-depth. In the normal create/save path,
       field validators (requiredWhenEnabled,
       percentageLimit, afterStartDate) run FIRST and throw
       on violations, so this block is only reached when
       field validators were skipped (e.g.
       save({ validate: false }) followed by a manual
       .validate() call).
    ======================================================= */
    validate: {
      validateOfferRules() {
        const enabled = this.enabled;
        const title = this.title;
        const type = this.type;
        const value = this.value;
        const startDate = this.startDate;
        const endDate = this.endDate;
        const maximumDiscount = this.maximumDiscount;

        /* ---------------------------------------------------
           ENABLED OFFER REQUIRED FIELDS
        --------------------------------------------------- */
        if (enabled === true) {
          if (
            title === null ||
            title === undefined ||
            String(title).trim() === ""
          ) {
            throw new Error(
              "Offer title is required when the offer is enabled."
            );
          }

          if (!type) {
            throw new Error(
              "Offer type is required when the offer is enabled."
            );
          }

          if (
            value === null ||
            value === undefined ||
            value === ""
          ) {
            throw new Error(
              "Offer value is required when the offer is enabled."
            );
          }

          if (!startDate) {
            throw new Error(
              "Start date is required when the offer is enabled."
            );
          }

          if (!endDate) {
            throw new Error(
              "End date is required when the offer is enabled."
            );
          }
        }

        /* ---------------------------------------------------
           TITLE LENGTH
        --------------------------------------------------- */
        if (title !== null && title !== undefined) {
          const titleLength = String(title).trim().length;

          if (
            titleLength < 2 ||
            titleLength > MAX_TITLE_LENGTH
          ) {
            throw new Error(
              `Offer title must be between 2 and ${MAX_TITLE_LENGTH} characters.`
            );
          }
        }

        /* ---------------------------------------------------
           PERCENTAGE OFFER
        --------------------------------------------------- */
        if (
          type === "PERCENTAGE" &&
          value !== null &&
          value !== undefined
        ) {
          const numericValue = Number(value);

          if (!Number.isFinite(numericValue)) {
            throw new Error(
              "Percentage offer value must be a valid number."
            );
          }

          if (numericValue < 0.01) {
            throw new Error(
              "Percentage offer value must be at least 0.01%."
            );
          }

          if (numericValue > 100) {
            throw new Error(
              "Percentage offer value cannot exceed 100%."
            );
          }
        }

        /* ---------------------------------------------------
           FLAT OFFER
        --------------------------------------------------- */
        if (
          type === "FLAT" &&
          value !== null &&
          value !== undefined
        ) {
          const numericValue = Number(value);

          if (!Number.isFinite(numericValue)) {
            throw new Error(
              "Flat offer value must be a valid number."
            );
          }

          if (numericValue < 0.01) {
            throw new Error(
              "Flat offer value must be at least 0.01."
            );
          }

          if (numericValue > MAX_MONEY) {
            throw new Error(
              "Flat offer value cannot exceed 9,999,999,999.99."
            );
          }
        }

        /* ---------------------------------------------------
           MAXIMUM DISCOUNT
        --------------------------------------------------- */
        if (
          maximumDiscount !== null &&
          maximumDiscount !== undefined
        ) {
          const maxDiscount = Number(maximumDiscount);

          if (!Number.isFinite(maxDiscount)) {
            throw new Error(
              "Maximum discount must be a valid number."
            );
          }

          if (maxDiscount < 0.01) {
            throw new Error(
              "Maximum discount must be at least 0.01."
            );
          }

          if (maxDiscount > MAX_MONEY) {
            throw new Error(
              "Maximum discount cannot exceed 9,999,999,999.99."
            );
          }
        }

        /* ---------------------------------------------------
           DATE RELATIONSHIP
        --------------------------------------------------- */
        if (startDate && endDate) {
          const start = parseDateSafely(startDate);
          const end = parseDateSafely(endDate);

          if (start && end && end <= start) {
            throw new Error(
              "End date must be later than start date."
            );
          }
        }
      },
    },
  }
);

/* =========================================================
   EXPORT
   ---------------------------------------------------------
   Model FIRST, then constants. (The opposite order — which
   was the bug in ProductNutrition — would cause
   `module.exports = ProductOffer` at the end to overwrite
   every constant export above it.)
========================================================= */

module.exports = ProductOffer;

module.exports.OFFER_TYPES = OFFER_TYPES;
module.exports.MAX_MONEY = MAX_MONEY;
module.exports.MAX_TITLE_LENGTH = MAX_TITLE_LENGTH;
module.exports.MAX_QUANTITY = MAX_QUANTITY;
module.exports.MAX_USAGE_LIMIT = MAX_USAGE_LIMIT;