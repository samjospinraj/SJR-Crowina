"use strict";

const { DataTypes } = require("sequelize");
const { sequelize } = require("../../../config/db");

/*
=========================================================
SJR CROWNIA — PRODUCT DETAIL MODEL
FILE:
src/models/seller/product/ProductDetail.js

RULES
---------------------------------------------------------
* = REQUIRED

Required:
- id
- productId

Optional:
- ingredients
- benefits
- usage
- careInstructions
- safetyWarning
- whatsInTheBox
- highlights
- features
- materials
- importantInformation

Automatic validation:
- UUID v4 validation
- Required validation
- String trimming
- Empty string -> null
- Minimum / maximum character limits (NULL-SAFE)
- Array validation
- Maximum array item count
- Minimum / maximum item length
- Duplicate highlight prevention
- Duplicate feature prevention

✅ UNIQUE INDEX FIX
---------------------------------------------------------
`productId` was declared BOTH as `unique: true` on the
field AND as `uq_product_details_product_id` in
`indexes`. Sequelize therefore emitted two unique
indexes; each `sync({ alter: true })` run added another,
eventually hitting MySQL's 64-index limit.

The unique constraint is now declared ONLY via the
table-level index `uq_product_details_product_id`. The
field-level `unique: true` has been removed. This
matches the pattern used by the sibling
`ProductCompliance` model.

✅ PRODUCT ID NORMALIZATION FIX
---------------------------------------------------------
`beforeValidate` now:
  • Converts "", "   ", and undefined → null
    (whitespace-only values used to slip through and
    trigger a misleading "must be a valid UUID v4"
    error instead of "Product ID is required.")
  • Trims and lowercases non-empty UUID strings for
    consistency with Product / ProductCompliance.

✅ DESIGN NOTES
---------------------------------------------------------
* `normalizeStringArray` drops non-string items and
  empty strings. The validators on `highlights` /
  `features` therefore never see non-string items when
  going through the setter — the type check inside the
  validator is a DEFENSE-IN-DEPTH guard that only fires
  when callers bypass the setter via `setDataValue` or
  `bulkCreate`. Documented here so future maintainers
  don't mistake it for the primary type check.

* `tableName: "ProductDetails"` is PascalCase while the
  sibling `Product` model uses `products` (snake_case).
  Kept as-is to avoid breaking existing migrations —
  align in a future migration if desired.

* No `sellerId` — seller is derived via `productId` →
  `Product.sellerId`. Seller-scoped queries on details
  require a join to `products`.
=========================================================
*/

/* =========================================================
   CONSTANTS
========================================================= */

const LIMITS = Object.freeze({
  INGREDIENTS_MIN: 2,
  INGREDIENTS_MAX: 10000,

  BENEFITS_MIN: 2,
  BENEFITS_MAX: 10000,

  USAGE_MIN: 2,
  USAGE_MAX: 10000,

  CARE_MIN: 2,
  CARE_MAX: 10000,

  SAFETY_MIN: 2,
  SAFETY_MAX: 10000,

  BOX_MIN: 2,
  BOX_MAX: 10000,

  HIGHLIGHTS_MAX: 20,
  HIGHLIGHT_MIN: 2,
  HIGHLIGHT_MAX: 200,

  FEATURES_MAX: 30,
  FEATURE_MIN: 2,
  FEATURE_MAX: 200,

  MATERIALS_MIN: 2,
  MATERIALS_MAX: 2000,

  IMPORTANT_INFORMATION_MIN: 2,
  IMPORTANT_INFORMATION_MAX: 10000,
});

/* =========================================================
   UUID V4 REGEX
========================================================= */

const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/* =========================================================
   HELPERS
========================================================= */

/**
 * Convert empty strings to null.
 * Non-strings are returned as-is (let validators handle type errors).
 */
function normalizeNullableString(value) {
  if (value === undefined || value === null) {
    return value;
  }

  if (typeof value !== "string") {
    return value;
  }

  const trimmed = value.trim();

  return trimmed === "" ? null : trimmed;
}

/**
 * Normalize JSON string arrays.
 *
 * - Non-arrays are returned as-is
 * - Non-string items are DROPPED (not kept, not converted)
 * - Empty strings are dropped
 * - Result is null when nothing valid remains
 *
 * NOTE: Because this filter runs in the setter, the
 * validators on `highlights` / `features` will only see
 * non-string items when callers bypass the setter
 * (e.g. `setDataValue` or `bulkCreate`). The type check
 * inside those validators is therefore defense-in-depth,
 * not the primary validation surface.
 */
function normalizeStringArray(value) {
  if (!Array.isArray(value)) {
    return value;
  }

  const normalized = value
    .filter((item) => typeof item === "string")
    .map((item) => item.trim())
    .filter((item) => item !== "");

  return normalized.length > 0 ? normalized : null;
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

const ProductDetail = sequelize.define(
  "ProductDetail",

  {
    /* =====================================================
       ID *

       UUID V4
       AUTO GENERATED
    ===================================================== */

    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,

      validate: {
        notNull: {
          msg: "Product detail ID is required.",
        },

        isUUID: {
          args: 4,
          msg: "Product detail ID must be a valid UUID v4.",
        },
      },
    },

    /* =====================================================
       PRODUCT ID *

       ONE DETAIL RECORD PER PRODUCT
       UUID V4
       UNIQUE (via table-level index only — see FIX note
       in the header; do NOT add `unique: true` here or
       Sequelize will create a duplicate index.)
    ===================================================== */

    productId: {
      type: DataTypes.UUID,
      allowNull: false,

      validate: {
        notNull: {
          msg: "Product ID is required.",
        },

        /* NOTE: `notEmpty` was intentionally removed — it
           throws on null with a misleading message before
           `notNull` fires. Empty / whitespace values are
           converted to null in `beforeValidate`. */

        isUUID: {
          args: 4,
          msg: "Product ID must be a valid UUID v4.",
        },
      },
    },

    /* =====================================================
       INGREDIENTS
       OPTIONAL
       MIN: 2
       MAX: 10,000
    ===================================================== */

    ingredients: {
      type: DataTypes.TEXT,
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue("ingredients", normalizeNullableString(value));
      },

      validate: {
        isValidIngredients: safeLengthValidator(
          LIMITS.INGREDIENTS_MIN,
          LIMITS.INGREDIENTS_MAX,
          "Ingredients must be between 2 and 10,000 characters."
        ),
      },
    },

    /* =====================================================
       BENEFITS
       OPTIONAL
       MIN: 2
       MAX: 10,000
    ===================================================== */

    benefits: {
      type: DataTypes.TEXT,
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue("benefits", normalizeNullableString(value));
      },

      validate: {
        isValidBenefits: safeLengthValidator(
          LIMITS.BENEFITS_MIN,
          LIMITS.BENEFITS_MAX,
          "Benefits must be between 2 and 10,000 characters."
        ),
      },
    },

    /* =====================================================
       USAGE
       OPTIONAL
       MIN: 2
       MAX: 10,000
    ===================================================== */

    usage: {
      type: DataTypes.TEXT,
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue("usage", normalizeNullableString(value));
      },

      validate: {
        isValidUsage: safeLengthValidator(
          LIMITS.USAGE_MIN,
          LIMITS.USAGE_MAX,
          "Usage instructions must be between 2 and 10,000 characters."
        ),
      },
    },

    /* =====================================================
       CARE INSTRUCTIONS
       OPTIONAL
       MIN: 2
       MAX: 10,000
    ===================================================== */

    careInstructions: {
      type: DataTypes.TEXT,
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue(
          "careInstructions",
          normalizeNullableString(value)
        );
      },

      validate: {
        isValidCareInstructions: safeLengthValidator(
          LIMITS.CARE_MIN,
          LIMITS.CARE_MAX,
          "Care instructions must be between 2 and 10,000 characters."
        ),
      },
    },

    /* =====================================================
       SAFETY WARNING
       OPTIONAL
       MIN: 2
       MAX: 10,000
    ===================================================== */

    safetyWarning: {
      type: DataTypes.TEXT,
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue(
          "safetyWarning",
          normalizeNullableString(value)
        );
      },

      validate: {
        isValidSafetyWarning: safeLengthValidator(
          LIMITS.SAFETY_MIN,
          LIMITS.SAFETY_MAX,
          "Safety warning must be between 2 and 10,000 characters."
        ),
      },
    },

    /* =====================================================
       WHAT'S IN THE BOX
       OPTIONAL
       MIN: 2
       MAX: 10,000
    ===================================================== */

    whatsInTheBox: {
      type: DataTypes.TEXT,
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue(
          "whatsInTheBox",
          normalizeNullableString(value)
        );
      },

      validate: {
        isValidWhatsInTheBox: safeLengthValidator(
          LIMITS.BOX_MIN,
          LIMITS.BOX_MAX,
          "What's in the box must be between 2 and 10,000 characters."
        ),
      },
    },

    /* =====================================================
       HIGHLIGHTS
       OPTIONAL
       MAX ITEMS: 20
       EACH ITEM: MIN 2 / MAX 200

       Non-string items are dropped by the setter —
       the validator's type check is defense-in-depth
       for callers that bypass the setter.
    ===================================================== */

    highlights: {
      type: DataTypes.JSON,
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue("highlights", normalizeStringArray(value));
      },

      validate: {
        isValidHighlights(value) {
          if (value === null || value === undefined) {
            return;
          }

          if (!Array.isArray(value)) {
            throw new Error("Highlights must be an array.");
          }

          if (value.length > LIMITS.HIGHLIGHTS_MAX) {
            throw new Error(
              `Maximum ${LIMITS.HIGHLIGHTS_MAX} highlights are allowed.`
            );
          }

          const seen = new Set();

          value.forEach((highlight, index) => {
            const position = index + 1;

            /*
             * Defense-in-depth: normally the setter has
             * already stripped non-string items, but this
             * catches direct `setDataValue` writes.
             */
            if (typeof highlight !== "string") {
              throw new Error(
                `Highlight ${position} must be a string.`
              );
            }

            const cleanHighlight = highlight.trim();

            if (
              cleanHighlight.length < LIMITS.HIGHLIGHT_MIN ||
              cleanHighlight.length > LIMITS.HIGHLIGHT_MAX
            ) {
              throw new Error(
                `Highlight ${position} must be between ${LIMITS.HIGHLIGHT_MIN} and ${LIMITS.HIGHLIGHT_MAX} characters.`
              );
            }

            const duplicateKey = cleanHighlight.toLowerCase();

            if (seen.has(duplicateKey)) {
              throw new Error(
                `Duplicate highlight "${cleanHighlight}" is not allowed.`
              );
            }

            seen.add(duplicateKey);
          });
        },
      },
    },

    /* =====================================================
       FEATURES
       OPTIONAL
       MAX ITEMS: 30
       EACH ITEM: MIN 2 / MAX 200

       Non-string items are dropped by the setter —
       the validator's type check is defense-in-depth
       for callers that bypass the setter.
    ===================================================== */

    features: {
      type: DataTypes.JSON,
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue("features", normalizeStringArray(value));
      },

      validate: {
        isValidFeatures(value) {
          if (value === null || value === undefined) {
            return;
          }

          if (!Array.isArray(value)) {
            throw new Error("Features must be an array.");
          }

          if (value.length > LIMITS.FEATURES_MAX) {
            throw new Error(
              `Maximum ${LIMITS.FEATURES_MAX} features are allowed.`
            );
          }

          const seen = new Set();

          value.forEach((feature, index) => {
            const position = index + 1;

            /*
             * Defense-in-depth: normally the setter has
             * already stripped non-string items, but this
             * catches direct `setDataValue` writes.
             */
            if (typeof feature !== "string") {
              throw new Error(
                `Feature ${position} must be a string.`
              );
            }

            const cleanFeature = feature.trim();

            if (
              cleanFeature.length < LIMITS.FEATURE_MIN ||
              cleanFeature.length > LIMITS.FEATURE_MAX
            ) {
              throw new Error(
                `Feature ${position} must be between ${LIMITS.FEATURE_MIN} and ${LIMITS.FEATURE_MAX} characters.`
              );
            }

            const duplicateKey = cleanFeature.toLowerCase();

            if (seen.has(duplicateKey)) {
              throw new Error(
                `Duplicate feature "${cleanFeature}" is not allowed.`
              );
            }

            seen.add(duplicateKey);
          });
        },
      },
    },

    /* =====================================================
       MATERIALS
       OPTIONAL
       MIN: 2
       MAX: 2,000
    ===================================================== */

    materials: {
      type: DataTypes.TEXT,
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue("materials", normalizeNullableString(value));
      },

      validate: {
        isValidMaterials: safeLengthValidator(
          LIMITS.MATERIALS_MIN,
          LIMITS.MATERIALS_MAX,
          "Materials must be between 2 and 2,000 characters."
        ),
      },
    },

    /* =====================================================
       IMPORTANT INFORMATION
       OPTIONAL
       MIN: 2
       MAX: 10,000
    ===================================================== */

    importantInformation: {
      type: DataTypes.TEXT,
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue(
          "importantInformation",
          normalizeNullableString(value)
        );
      },

      validate: {
        isValidImportantInformation: safeLengthValidator(
          LIMITS.IMPORTANT_INFORMATION_MIN,
          LIMITS.IMPORTANT_INFORMATION_MAX,
          "Important information must be between 2 and 10,000 characters."
        ),
      },
    },
  },

  /* =======================================================
     MODEL OPTIONS
     -------------------------------------------------------
     ✅ Only the table-level UNIQUE index is declared.
        The field-level `unique: true` on `productId` was
        removed to prevent Sequelize from emitting two
        unique indexes (see FIX note in header).
  ======================================================= */

  {
    tableName: "ProductDetails",

    timestamps: true,

    indexes: [
      {
        name: "uq_product_details_product_id",
        unique: true,
        fields: ["productId"],
      },
    ],
  }
);

/* =========================================================
   BEFORE VALIDATE HOOK
   ---------------------------------------------------------
   The set() handlers already normalize strings and arrays,
   so the hook only needs to:
   - Normalize productId (trim, lowercase, "" → null)
   - Re-run text normalization (defense in depth for
     bulkCreate, which bypasses setters)
   - Re-run array normalization (defense in depth)
========================================================= */

ProductDetail.addHook("beforeValidate", (productDetail) => {
  /* -----------------------------------------------------
     PRODUCT ID
     -----------------------------------------------------
     * undefined / "" / whitespace-only → null
       (notNull will then produce the correct error).
     * Non-empty string → trimmed + lowercased for
       consistency with Product / ProductCompliance.
  ----------------------------------------------------- */

  if (
    productDetail.productId === "" ||
    productDetail.productId === undefined
  ) {
    productDetail.productId = null;
  } else if (typeof productDetail.productId === "string") {
    const trimmed = productDetail.productId.trim();
    productDetail.productId =
      trimmed === "" ? null : trimmed.toLowerCase();
  }

  /* -----------------------------------------------------
     NORMALIZE TEXT FIELDS
     (defense in depth — safe to run after set())
  ----------------------------------------------------- */

  const textFields = [
    "ingredients",
    "benefits",
    "usage",
    "careInstructions",
    "safetyWarning",
    "whatsInTheBox",
    "materials",
    "importantInformation",
  ];

  for (const field of textFields) {
    if (typeof productDetail[field] === "string") {
      const trimmed = productDetail[field].trim();
      productDetail[field] = trimmed === "" ? null : trimmed;
    }
  }

  /* -----------------------------------------------------
     NORMALIZE HIGHLIGHTS
     (defense in depth for bulkCreate)
  ----------------------------------------------------- */

  if (Array.isArray(productDetail.highlights)) {
    const normalized = productDetail.highlights
      .filter((item) => typeof item === "string")
      .map((item) => item.trim())
      .filter((item) => item !== "");

    productDetail.highlights =
      normalized.length > 0 ? normalized : null;
  }

  /* -----------------------------------------------------
     NORMALIZE FEATURES
     (defense in depth for bulkCreate)
  ----------------------------------------------------- */

  if (Array.isArray(productDetail.features)) {
    const normalized = productDetail.features
      .filter((item) => typeof item === "string")
      .map((item) => item.trim())
      .filter((item) => item !== "");

    productDetail.features =
      normalized.length > 0 ? normalized : null;
  }
});

/* =========================================================
   EXPORT
========================================================= */

module.exports = ProductDetail;

/* =========================================================
   METADATA EXPORTS (for consumers / tests)
========================================================= */

module.exports.LIMITS = LIMITS;
module.exports.UUID_V4_REGEX = UUID_V4_REGEX;