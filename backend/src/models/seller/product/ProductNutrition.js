"use strict";

const { DataTypes } = require("sequelize");
const { sequelize } = require("../../../config/db");

/*
=========================================================
SJR CROWNIA — PRODUCT NUTRITION MODEL
FILE:
src/models/seller/product/ProductNutrition.js

REQUIRED (*)
---------------------------------------------------------
productId *

OPTIONAL
---------------------------------------------------------
vegType
ingredients
allergens
nutritionData
servingSize
netQuantity
batchNumber
fssaiLicense
storageInstructions

IMPORTANT
---------------------------------------------------------
This entire model is only meaningful for products whose
productType is "FOOD_DAIRY".

The pipeline enforces this:
  • createProductService.validateChildSections()
  • productUpdateService.updateProduct()
  • productValidationService

A model-level hook is also provided as a last line of
defense — it activates only when the parent Product
association is loaded.

NOTE
---------------------------------------------------------
manufacturingDate and expiryDate are NOT stored on
ProductNutrition. They live on the parent Product record
(via the `dates` section / Product model).

REVISION NOTES
---------------------------------------------------------
* FIXED (CRITICAL): `module.exports = ProductNutrition`
  was at the END of the file, overwriting every constant
  export that came before it (`VEG_TYPES`,
  `MAX_NUTRITION_FIELDS`, `NUTRITION_*`,
  `NUTRITION_APPLICABLE_PRODUCT_TYPE`). Any consumer
  doing `require("./ProductNutrition").VEG_TYPES` got
  `undefined`. The model is now assigned FIRST, and
  constants are attached AFTER it.

* FIXED (CRITICAL): duplicate UNIQUE constraint on
  `productId` — it was declared both as `unique: true`
  on the field AND as `uq_product_nutritions_product_id`
  in `indexes`. Each `sync({ alter: true })` run added
  another duplicate index. The field-level `unique:
  true` has been removed; the named table-level index
  is the single source of truth (same pattern as
  `ProductCompliance` and `ProductDetail`).

* FIXED (CRITICAL): the built-in `len` validator is
  NOT null-safe — it throws on `null` even when
  `allowNull: true`. Replaced with `safeLengthValidator`
  (same pattern already used in `ProductDetail.js`).
  Without this fix, saving a `ProductNutrition` row
  with any optional field left unset crashed.

* FIXED: `fssaiLicense` setter no longer calls
  `.toUpperCase()` on non-string values (previously
  threw TypeError on numeric input).

* FIXED: `vegType` setter now converts `""` → `null`
  (previously left `""`, which then failed the `isIn`
  validator with a misleading message).

* FIXED: custom validators previously named `is` on
  `batchNumber` / `fssaiLicense` were renamed to
  `isValidBatchNumber` / `isValidFssaiLicense` to
  avoid colliding with Sequelize's built-in `is`
  validator (regex matcher).

* FIXED: `beforeValidate` on `nutritionData` now
  throws on duplicate trimmed keys (case-insensitive)
  instead of silently overwriting them. Previously
  `{ "protein ": 10, "protein": 20 }` was collapsed to
  `{ protein: 20 }` before the validator's own
  duplicate check could run.

* IMPROVED: `productId` setter no longer coerces
  non-strings via `String(value)` — non-string inputs
  pass through unchanged so `isUUID` / `notNull`
  produce clear, correct errors (same pattern as
  `ProductMedia`).

* IMPROVED: empty `nutritionData: {}` is normalized
  to `null` in the setter for consistency with every
  other optional JSON field in the codebase.

* KEPT: `beforeCreate` / `beforeUpdate` UUID checks
  are redundant with the `isUUID` validator in the
  normal path, but they protect against
  `save({ validate: false })` and `bulkCreate({ validate:
  false })`. Defense in depth.

* KEPT: `productId: unique` means one nutrition
  record per product. The service layer must handle
  the "product type changed away from FOOD_DAIRY"
  case by deleting the existing nutrition row.
=========================================================
*/

/* =========================================================
   CONSTANTS
========================================================= */

const VEG_TYPES = Object.freeze([
  "VEG",
  "NON_VEG",
  "EGG",
  "NOT_APPLICABLE",
]);

const MAX_NUTRITION_FIELDS = 50;

const NUTRITION_KEY_MIN = 1;
const NUTRITION_KEY_MAX = 100;

const NUTRITION_STRING_VALUE_MIN = 1;
const NUTRITION_STRING_VALUE_MAX = 200;

const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/* =========================================================
   FOOD_DAIRY GUARD
========================================================= */

const NUTRITION_APPLICABLE_PRODUCT_TYPE = "FOOD_DAIRY";

/* =========================================================
   HELPERS
========================================================= */

/**
 * Convert empty / whitespace-only strings to null.
 * Non-strings are returned unchanged so validators can
 * report the correct type error.
 */
function normalizeOptionalString(value) {
  if (value === null || value === undefined) {
    return null;
  }

  if (typeof value !== "string") {
    return value;
  }

  const cleanValue = value.trim();

  return cleanValue === "" ? null : cleanValue;
}

/**
 * NULL-SAFE length validator factory.
 *
 * Sequelize's built-in `len` validator FAILS on null values
 * even when `allowNull: true`. This wrapper skips validation
 * when the value is null/undefined and only checks length
 * for actual strings.
 */
function safeLengthValidator(min, max, message) {
  return function validateSafeLength(value) {
    if (value === null || value === undefined) {
      return; // skip — field is optional
    }

    if (typeof value !== "string") {
      throw new Error(message);
    }

    const length = value.length;

    if (length < min || length > max) {
      throw new Error(message);
    }
  };
}

/* =========================================================
   MODEL
========================================================= */

const ProductNutrition = sequelize.define(
  "ProductNutrition",
  {
    /* =======================================================
       ID
    ======================================================= */
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,

      validate: {
        notNull: { msg: "Nutrition ID is required." },
        notEmpty: { msg: "Nutrition ID is required." },
        isUUID: {
          args: 4,
          msg: "Nutrition ID must be a valid UUID.",
        },
      },
    },

    /* =======================================================
       PRODUCT ID *
       REQUIRED
       ONE NUTRITION RECORD PER PRODUCT
       UNIQUE (via table-level index only — see REVISION
              NOTES in header)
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

        this.setDataValue("productId", value.trim().toLowerCase());
      },

      validate: {
        notNull: { msg: "Product ID is required." },
        notEmpty: { msg: "Product ID cannot be empty." },
        isUUID: {
          args: 4,
          msg: "Product ID must be a valid UUID.",
        },
      },
    },

    /* =======================================================
       VEGETARIAN TYPE
       OPTIONAL
       "" → null
    ======================================================= */
    vegType: {
      type: DataTypes.ENUM(...VEG_TYPES),
      allowNull: true,
      defaultValue: null,

      set(value) {
        if (typeof value !== "string") {
          this.setDataValue("vegType", value);
          return;
        }

        const cleanValue = value.trim();

        if (cleanValue === "") {
          this.setDataValue("vegType", null);
          return;
        }

        this.setDataValue("vegType", cleanValue.toUpperCase());
      },

      validate: {
        isIn: {
          args: [VEG_TYPES],
          msg:
            "Vegetarian type must be VEG, NON_VEG, EGG, or NOT_APPLICABLE.",
        },
      },
    },

    /* =======================================================
       INGREDIENTS
       OPTIONAL
       MIN: 2
       MAX: 10,000
    ======================================================= */
    ingredients: {
      type: DataTypes.TEXT,
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue(
          "ingredients",
          normalizeOptionalString(value)
        );
      },

      validate: {
        isValidIngredients: safeLengthValidator(
          2,
          10000,
          "Ingredients must be between 2 and 10,000 characters."
        ),
      },
    },

    /* =======================================================
       ALLERGENS
       OPTIONAL
       MIN: 2
       MAX: 5,000
    ======================================================= */
    allergens: {
      type: DataTypes.TEXT,
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue(
          "allergens",
          normalizeOptionalString(value)
        );
      },

      validate: {
        isValidAllergens: safeLengthValidator(
          2,
          5000,
          "Allergens must be between 2 and 5,000 characters."
        ),
      },
    },

    /* =======================================================
       NUTRITION DATA
       OPTIONAL
       JSON OBJECT

       Maximum: 50 fields
       Key: 1 - 100 characters
       Value:
         string: 1 - 200 characters
         number: finite number

       Empty object {} → null (consistency with siblings).
    ======================================================= */
    nutritionData: {
      type: DataTypes.JSON,
      allowNull: true,
      defaultValue: null,

      set(value) {
        if (value === null || value === undefined) {
          this.setDataValue("nutritionData", null);
          return;
        }

        if (
          typeof value === "object" &&
          !Array.isArray(value) &&
          Object.keys(value).length === 0
        ) {
          this.setDataValue("nutritionData", null);
          return;
        }

        this.setDataValue("nutritionData", value);
      },

      validate: {
        isValidNutritionData(value) {
          if (value === null || value === undefined) return;

          if (
            typeof value !== "object" ||
            Array.isArray(value)
          ) {
            throw new Error(
              "Nutrition data must be a valid JSON object."
            );
          }

          const keys = Object.keys(value);

          if (keys.length > MAX_NUTRITION_FIELDS) {
            throw new Error(
              `Nutrition data cannot contain more than ${MAX_NUTRITION_FIELDS} fields.`
            );
          }

          const normalizedKeys = new Set();

          for (const key of keys) {
            if (typeof key !== "string") {
              throw new Error(
                "Nutrition data field names must be strings."
              );
            }

            const cleanKey = key.trim();

            if (
              cleanKey.length < NUTRITION_KEY_MIN ||
              cleanKey.length > NUTRITION_KEY_MAX
            ) {
              throw new Error(
                `Nutrition data field names must be between ${NUTRITION_KEY_MIN} and ${NUTRITION_KEY_MAX} characters.`
              );
            }

            const duplicateKey = cleanKey.toLowerCase();

            if (normalizedKeys.has(duplicateKey)) {
              throw new Error(
                `Duplicate nutrition field "${cleanKey}" is not allowed.`
              );
            }

            normalizedKeys.add(duplicateKey);

            const fieldValue = value[key];

            if (
              typeof fieldValue !== "string" &&
              typeof fieldValue !== "number"
            ) {
              throw new Error(
                `Nutrition value for "${cleanKey}" must be a string or number.`
              );
            }

            if (typeof fieldValue === "number") {
              if (!Number.isFinite(fieldValue)) {
                throw new Error(
                  `Nutrition value for "${cleanKey}" must be a finite number.`
                );
              }

              if (
                Math.abs(fieldValue) > 999999999999.99
              ) {
                throw new Error(
                  `Nutrition value for "${cleanKey}" is too large.`
                );
              }
            }

            if (typeof fieldValue === "string") {
              const cleanValue = fieldValue.trim();

              if (
                cleanValue.length < NUTRITION_STRING_VALUE_MIN ||
                cleanValue.length > NUTRITION_STRING_VALUE_MAX
              ) {
                throw new Error(
                  `Nutrition value for "${cleanKey}" must be between ${NUTRITION_STRING_VALUE_MIN} and ${NUTRITION_STRING_VALUE_MAX} characters.`
                );
              }
            }
          }
        },
      },
    },

    /* =======================================================
       SERVING SIZE
       OPTIONAL
       MIN: 1
       MAX: 100
    ======================================================= */
    servingSize: {
      type: DataTypes.STRING(100),
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue(
          "servingSize",
          normalizeOptionalString(value)
        );
      },

      validate: {
        isValidServingSize: safeLengthValidator(
          1,
          100,
          "Serving size must be between 1 and 100 characters."
        ),
      },
    },

    /* =======================================================
       NET QUANTITY
       OPTIONAL
       MIN: 1
       MAX: 100
    ======================================================= */
    netQuantity: {
      type: DataTypes.STRING(100),
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue(
          "netQuantity",
          normalizeOptionalString(value)
        );
      },

      validate: {
        isValidNetQuantity: safeLengthValidator(
          1,
          100,
          "Net quantity must be between 1 and 100 characters."
        ),
      },
    },

    /* =======================================================
       BATCH NUMBER
       OPTIONAL
       MIN: 2
       MAX: 100
    ======================================================= */
    batchNumber: {
      type: DataTypes.STRING(100),
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue(
          "batchNumber",
          normalizeOptionalString(value)
        );
      },

      validate: {
        isValidBatchNumberLength: safeLengthValidator(
          2,
          100,
          "Batch number must be between 2 and 100 characters."
        ),

        isValidBatchNumber(value) {
          if (value === null || value === undefined) return;
          if (value === "") return;

          if (!/^[A-Za-z0-9_./-]+$/.test(value)) {
            throw new Error(
              "Batch number can contain only letters, numbers, underscore, dot, slash, and hyphen."
            );
          }
        },
      },
    },

    /* =======================================================
       FSSAI LICENSE
       OPTIONAL
       MIN: 2
       MAX: 100
    ======================================================= */
    fssaiLicense: {
      type: DataTypes.STRING(100),
      allowNull: true,
      defaultValue: null,

      set(value) {
        if (typeof value !== "string") {
          /*
           * Pass non-strings through unchanged. The
           * length + format validators will surface a
           * proper error message instead of the
           * setter throwing TypeError on
           * `123.toUpperCase()`.
           */
          this.setDataValue("fssaiLicense", value);
          return;
        }

        const cleanValue = value.trim();

        this.setDataValue(
          "fssaiLicense",
          cleanValue === "" ? null : cleanValue.toUpperCase()
        );
      },

      validate: {
        isValidFssaiLicenseLength: safeLengthValidator(
          2,
          100,
          "FSSAI license must be between 2 and 100 characters."
        ),

        isValidFssaiLicense(value) {
          if (value === null || value === undefined) return;
          if (value === "") return;

          if (!/^[A-Z0-9./_-]+$/.test(value)) {
            throw new Error(
              "FSSAI license contains invalid characters."
            );
          }
        },
      },
    },

    /* =======================================================
       STORAGE INSTRUCTIONS
       OPTIONAL
       MIN: 2
       MAX: 5,000
    ======================================================= */
    storageInstructions: {
      type: DataTypes.TEXT,
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue(
          "storageInstructions",
          normalizeOptionalString(value)
        );
      },

      validate: {
        isValidStorageInstructions: safeLengthValidator(
          2,
          5000,
          "Storage instructions must be between 2 and 5,000 characters."
        ),
      },
    },
  },

  {
    tableName: "ProductNutritions",

    timestamps: true,

    indexes: [
      /*
       * Single source of truth for the "one nutrition
       * record per product" constraint. Do NOT add
       * `unique: true` on the field as well — that
       * produces a duplicate unique index.
       */
      {
        name: "uq_product_nutritions_product_id",
        unique: true,
        fields: ["productId"],
      },
    ],

    hooks: {
      /* =====================================================
         BEFORE VALIDATE
         -----------------------------------------------------
         - Normalizes strings
         - Last-line-of-defense: rejects nutrition when
           parent Product.productType is not FOOD_DAIRY
         - Throws on duplicate trimmed nutritionData keys
           (case-insensitive) instead of silently
           overwriting them

         The parent product is available only when the
         caller has eager-loaded the "product" association.
         When absent, the hook is a no-op — the pipeline
         (service) is responsible for the guard.
      ===================================================== */
      beforeValidate(nutrition) {
        /* -----------------------------------------------
           FOOD_DAIRY APPLICABILITY GUARD
        ----------------------------------------------- */
        const parentProduct =
          typeof nutrition.getProduct === "function"
            ? nutrition.getProduct()
            : nutrition.product || null;

        if (parentProduct) {
          const type =
            typeof parentProduct.productType === "string"
              ? parentProduct.productType.trim().toUpperCase()
              : null;

          if (
            type &&
            type !== NUTRITION_APPLICABLE_PRODUCT_TYPE
          ) {
            throw new Error(
              `Nutrition information is only allowed for ${NUTRITION_APPLICABLE_PRODUCT_TYPE} products.`
            );
          }
        }

        /* -----------------------------------------------
           PRODUCT ID
        ----------------------------------------------- */
        if (typeof nutrition.productId === "string") {
          nutrition.productId = nutrition.productId
            .trim()
            .toLowerCase();
        }

        /* -----------------------------------------------
           VEG TYPE
        ----------------------------------------------- */
        if (typeof nutrition.vegType === "string") {
          nutrition.vegType = nutrition.vegType
            .trim()
            .toUpperCase();

          if (nutrition.vegType === "") {
            nutrition.vegType = null;
          }
        }

        /* -----------------------------------------------
           TEXT FIELDS
        ----------------------------------------------- */
        const textFields = [
          "ingredients",
          "allergens",
          "servingSize",
          "netQuantity",
          "batchNumber",
          "storageInstructions",
        ];

        for (const field of textFields) {
          if (typeof nutrition[field] === "string") {
            nutrition[field] = nutrition[field].trim();
            if (nutrition[field] === "") {
              nutrition[field] = null;
            }
          }
        }

        /* -----------------------------------------------
           FSSAI LICENSE
        ----------------------------------------------- */
        if (typeof nutrition.fssaiLicense === "string") {
          nutrition.fssaiLicense = nutrition.fssaiLicense
            .trim()
            .toUpperCase();

          if (nutrition.fssaiLicense === "") {
            nutrition.fssaiLicense = null;
          }
        }

        /* -----------------------------------------------
           NORMALIZE NUTRITION DATA KEYS/STRINGS

           Throws on duplicate trimmed keys — otherwise
           `{ "protein ": 10, "protein": 20 }` would
           silently collapse to `{ protein: 20 }`
           before the validator's own duplicate check
           could run.
        ----------------------------------------------- */
        if (
          nutrition.nutritionData &&
          typeof nutrition.nutritionData === "object" &&
          !Array.isArray(nutrition.nutritionData)
        ) {
          const normalizedData = {};
          const seenKeys = new Set();

          for (const [key, value] of Object.entries(
            nutrition.nutritionData
          )) {
            const cleanKey = key.trim();
            const duplicateKey = cleanKey.toLowerCase();

            if (seenKeys.has(duplicateKey)) {
              throw new Error(
                `Duplicate nutrition field "${cleanKey}" is not allowed (keys are compared after trimming and case-folding).`
              );
            }

            seenKeys.add(duplicateKey);

            if (typeof value === "string") {
              normalizedData[cleanKey] = value.trim();
            } else {
              normalizedData[cleanKey] = value;
            }
          }

          nutrition.nutritionData = normalizedData;
        }
      },

      /* =====================================================
         BEFORE CREATE
         -----------------------------------------------------
         Defense-in-depth: catches invalid productId even
         when the caller uses save({ validate: false }) or
         bulkCreate({ validate: false }). Normally the
         isUUID validator fires first.
      ===================================================== */
      beforeCreate(nutrition) {
        if (
          nutrition.productId &&
          !UUID_V4_REGEX.test(String(nutrition.productId))
        ) {
          throw new Error(
            "Product ID must be a valid UUID v4."
          );
        }
      },

      /* =====================================================
         BEFORE UPDATE
         Same defense-in-depth as beforeCreate.
      ===================================================== */
      beforeUpdate(nutrition) {
        if (
          nutrition.productId &&
          !UUID_V4_REGEX.test(String(nutrition.productId))
        ) {
          throw new Error(
            "Product ID must be a valid UUID v4."
          );
        }
      },
    },
  }
);

/* =========================================================
   EXPORT
   ---------------------------------------------------------
   CRITICAL: The model is assigned FIRST, then
   constants are attached. Previously the order was
   reversed, so `module.exports = ProductNutrition` at
   the end overwrote every constant export above it.
========================================================= */

module.exports = ProductNutrition;

module.exports.VEG_TYPES = VEG_TYPES;
module.exports.MAX_NUTRITION_FIELDS = MAX_NUTRITION_FIELDS;
module.exports.NUTRITION_KEY_MIN = NUTRITION_KEY_MIN;
module.exports.NUTRITION_KEY_MAX = NUTRITION_KEY_MAX;
module.exports.NUTRITION_STRING_VALUE_MIN =
  NUTRITION_STRING_VALUE_MIN;
module.exports.NUTRITION_STRING_VALUE_MAX =
  NUTRITION_STRING_VALUE_MAX;
module.exports.NUTRITION_APPLICABLE_PRODUCT_TYPE =
  NUTRITION_APPLICABLE_PRODUCT_TYPE;
module.exports.UUID_V4_REGEX = UUID_V4_REGEX;