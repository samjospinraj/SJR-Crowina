"use strict";

const { DataTypes } = require("sequelize");
const { sequelize } = require("../../../config/db");

/*
=========================================================
SJR CROWNIA — PRODUCT COUPON MODEL
FILE:
src/models/seller/product/ProductCoupon.js

RULES
---------------------------------------------------------
* = REQUIRED

Always required:
- id
- productId
- enabled
- minimumOrderValue

Conditionally required when enabled === true:
- code
- discount
- discountType
- startDate
- endDate

Optional:
- maximumDiscount
- usageLimit
- perUserLimit
- applicableProducts
- applicableCategories

Automatic validation:
- UUID v4
- Required validation
- Min / max numeric limits
- Min / max string limits
- Date validation
- End date > start date
- Discount type validation
- Percentage discount <= 100
- Maximum discount validation
- Array validation
- UUID array validation
- Duplicate UUID prevention
- Empty optional values => null
- Code normalization

✅ UNIQUE INDEX FIX
---------------------------------------------------------
Removed duplicate UNIQUE declarations on:
  • productId — was declared both as `unique: true` on
    the field AND as `uq_product_coupons_product_id` in
    `indexes`. Sequelize emitted two unique indexes; each
    `sync({ alter: true })` run added another, which
    eventually hit MySQL's 64-index limit.

  • code — same problem with `uq_product_coupons_code`.

The remaining unique constraint is:
  • productId — via `unique: true` on the field

The non-unique indexes (enabled, startDate, endDate,
discountType) are preserved.

✅ CODE-UNIQUENESS FIX
---------------------------------------------------------
`code` was previously `unique: true` GLOBALLY, which
combined with `productId: unique` meant each coupon
code (e.g. "SAVE10") could be used at most once across
the ENTIRE platform — Seller A taking "SAVE10"
permanently blocked Seller B.

Since `productId` is unique (one coupon per product),
code is effectively unique per product through
productId. The global `unique: true` on `code` was
therefore both redundant AND overly restrictive, so it
has been removed. Callers that look up a coupon by
code must now scope the lookup by `productId`
(e.g. `where: { productId, code }`).

✅ SETTER NORMALIZATION
---------------------------------------------------------
Added `set` handlers on optional numeric / date fields
so `""` from form submissions becomes `null` (or `0`
for the notNull `minimumOrderValue`) instead of
triggering confusing decimal / int / date validation
errors.

✅ EMPTY-ARRAY NORMALIZATION
---------------------------------------------------------
`applicableProducts: []` and `applicableCategories:
[]` now normalize to `null`, matching the behavior of
`tags` / `images` / `metaKeywords` on the sibling
Product model.

⚠️  DESIGN NOTES
---------------------------------------------------------
* `productId: unique` + `applicableProducts` (max 500)
  is a contradictory pairing. If the business rule
  genuinely allows ONE coupon to apply to MANY products,
  `productId` should NOT be unique — instead use a
  composite unique on (productId, code) and drop the
  "one per product" rule. Kept as documented for now.
* No sellerId — seller is derived via productId →
  Product.sellerId. Coupons-by-seller queries require
  a join.
* startDate / endDate use DATE (with time). A same-day
  coupon is rejected because the check is end > start.
  Switch to DATEONLY if same-day coupons are valid.
* perUserLimit: ""/missing → default 1; null → unlimited.
=========================================================
*/

/* =========================================================
   CONSTANTS
========================================================= */

const MAX_AMOUNT = 9999999999.99;

const MAX_USAGE_LIMIT = 1000000000;

const MAX_PER_USER_LIMIT = 1000;

const MAX_APPLICABLE_PRODUCTS = 500;

const MAX_APPLICABLE_CATEGORIES = 200;

const COUPON_CODE_MIN = 3;

const COUPON_CODE_MAX = 80;

const DISCOUNT_TYPES = Object.freeze([
  "FLAT",
  "PERCENTAGE",
]);

/* =========================================================
   UUID V4 REGEX
========================================================= */

const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/* =========================================================
   HELPERS
========================================================= */

/**
 * Validate finite numeric value.
 */
function validateFiniteNumber(value, fieldName) {
  if (value === null || value === undefined || value === "") {
    return;
  }

  const number = Number(value);

  if (!Number.isFinite(number)) {
    throw new Error(`${fieldName} must be a valid number.`);
  }
}

/**
 * Convert empty strings to null.
 * null / undefined pass through.
 */
function emptyToNull(value) {
  if (value === undefined || value === null) {
    return value;
  }

  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed === "" ? null : trimmed;
  }

  return value;
}

/* =========================================================
   MODEL
========================================================= */

const ProductCoupon = sequelize.define(
  "ProductCoupon",

  {
    /* =====================================================
       ID *
       UUID V4
    ===================================================== */

    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,

      validate: {
        notNull: {
          msg: "Coupon ID is required.",
        },

        isUUID: {
          args: 4,
          msg: "Coupon ID must be a valid UUID v4.",
        },
      },
    },

    /* =====================================================
       PRODUCT ID *
       ONE COUPON RECORD PER PRODUCT

       UUID V4
       UNIQUE (via field-level `unique: true`)
    ===================================================== */

    productId: {
      type: DataTypes.UUID,
      allowNull: false,
      unique: true,

      validate: {
        notNull: {
          msg: "Product ID is required.",
        },

        notEmpty: {
          msg: "Product ID cannot be empty.",
        },

        isUUID: {
          args: 4,
          msg: "Product ID must be a valid UUID v4.",
        },
      },
    },

    /* =====================================================
       ENABLED *
       DEFAULT: false
    ===================================================== */

    enabled: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,

      validate: {
        notNull: {
          msg: "Coupon enabled status is required.",
        },

        isBoolean(value) {
          if (typeof value !== "boolean") {
            throw new Error("Coupon enabled must be true or false.");
          }
        },
      },
    },

    /* =====================================================
       COUPON CODE
       OPTIONAL WHEN DISABLED
       REQUIRED WHEN ENABLED

       MIN: 3
       MAX: 80

       Allowed:
       A-Z, 0-9, -, _

       NOT globally unique.
       Two coupons on DIFFERENT products may share a code.
       Combined with `productId: unique` this means each
       product has at most one coupon, and the coupon code
       is scoped by product.
    ===================================================== */

    code: {
      type: DataTypes.STRING(80),
      allowNull: true,
      defaultValue: null,

      set(value) {
        if (
          value === null ||
          value === undefined ||
          String(value).trim() === ""
        ) {
          this.setDataValue("code", null);
          return;
        }

        this.setDataValue("code", String(value).trim().toUpperCase());
      },

      validate: {
        len: {
          args: [COUPON_CODE_MIN, COUPON_CODE_MAX],
          msg: "Coupon code must be between 3 and 80 characters.",
        },

        isValidCode(value) {
          if (value === null || value === undefined) {
            return;
          }

          if (
            !/^[A-Z0-9_-]+$/.test(String(value).trim().toUpperCase())
          ) {
            throw new Error(
              "Coupon code can contain only letters, numbers, hyphens and underscores."
            );
          }
        },

        requiredWhenEnabled(value) {
          if (
            this.enabled === true &&
            (!value || String(value).trim() === "")
          ) {
            throw new Error(
              "Coupon code is required when coupon is enabled."
            );
          }
        },
      },
    },

    /* =====================================================
       MINIMUM ORDER VALUE *
       DEFAULT: 0
       MIN: 0
       MAX: 9,999,999,999.99

       Setter converts "" → 0 so HTML form submissions
       don't trip the isDecimal validator.
    ===================================================== */

    minimumOrderValue: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0,

      set(value) {
        if (typeof value === "string" && value.trim() === "") {
          this.setDataValue("minimumOrderValue", 0);
          return;
        }
        this.setDataValue("minimumOrderValue", value);
      },

      validate: {
        notNull: {
          msg: "Minimum order value is required.",
        },

        isDecimal: {
          msg: "Minimum order value must be a valid decimal number.",
        },

        min: {
          args: [0],
          msg: "Minimum order value cannot be negative.",
        },

        max: {
          args: [MAX_AMOUNT],
          msg: "Minimum order value cannot exceed 9,999,999,999.99.",
        },

        isFiniteValue(value) {
          validateFiniteNumber(value, "Minimum order value");
        },
      },
    },

    /* =====================================================
       DISCOUNT
       OPTIONAL WHEN DISABLED
       REQUIRED WHEN ENABLED

       MIN: 0.01
       MAX: 9,999,999,999.99

       For PERCENTAGE: MAX: 100
    ===================================================== */

    discount: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue("discount", emptyToNull(value));
      },

      validate: {
        isDecimal: {
          msg: "Discount must be a valid decimal number.",
        },

        min: {
          args: [0.01],
          msg: "Discount must be greater than 0.",
        },

        max: {
          args: [MAX_AMOUNT],
          msg: "Discount cannot exceed 9,999,999,999.99.",
        },

        isFiniteValue(value) {
          validateFiniteNumber(value, "Discount");
        },

        requiredWhenEnabled(value) {
          if (
            this.enabled === true &&
            (value === null || value === undefined || value === "")
          ) {
            throw new Error(
              "Discount is required when coupon is enabled."
            );
          }
        },

        percentageLimit(value) {
          if (
            this.discountType === "PERCENTAGE" &&
            value != null &&
            Number(value) > 100
          ) {
            throw new Error("Percentage discount cannot exceed 100%.");
          }
        },
      },
    },

    /* =====================================================
       MAXIMUM DISCOUNT
       OPTIONAL

       MIN: 0.01
       MAX: 9,999,999,999.99

       Must be >= discount
    ===================================================== */

    maximumDiscount: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue("maximumDiscount", emptyToNull(value));
      },

      validate: {
        isDecimal: {
          msg: "Maximum discount must be a valid decimal number.",
        },

        min: {
          args: [0.01],
          msg: "Maximum discount must be greater than 0.",
        },

        max: {
          args: [MAX_AMOUNT],
          msg: "Maximum discount cannot exceed 9,999,999,999.99.",
        },

        isFiniteValue(value) {
          validateFiniteNumber(value, "Maximum discount");
        },

        greaterThanOrEqualDiscount(value) {
          if (value == null || this.discount == null) {
            return;
          }

          if (Number(value) < Number(this.discount)) {
            throw new Error(
              "Maximum discount cannot be less than the discount."
            );
          }
        },
      },
    },

    /* =====================================================
       DISCOUNT TYPE
       OPTIONAL WHEN DISABLED
       REQUIRED WHEN ENABLED

       FLAT | PERCENTAGE
    ===================================================== */

    discountType: {
      type: DataTypes.ENUM(...DISCOUNT_TYPES),
      allowNull: true,
      defaultValue: null,

      set(value) {
        if (
          value === null ||
          value === undefined ||
          String(value).trim() === ""
        ) {
          this.setDataValue("discountType", null);
          return;
        }

        this.setDataValue(
          "discountType",
          String(value).trim().toUpperCase()
        );
      },

      validate: {
        isIn: {
          args: [DISCOUNT_TYPES],
          msg: "Discount type must be FLAT or PERCENTAGE.",
        },

        requiredWhenEnabled(value) {
          if (this.enabled === true && !value) {
            throw new Error(
              "Discount type is required when coupon is enabled."
            );
          }
        },
      },
    },

    /* =====================================================
       START DATE
       OPTIONAL WHEN DISABLED
       REQUIRED WHEN ENABLED
    ===================================================== */

    startDate: {
      type: DataTypes.DATE,
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue("startDate", emptyToNull(value));
      },

      validate: {
        isDate: {
          msg: "Start date must be a valid date.",
        },

        requiredWhenEnabled(value) {
          if (this.enabled === true && !value) {
            throw new Error(
              "Start date is required when coupon is enabled."
            );
          }
        },
      },
    },

    /* =====================================================
       END DATE
       OPTIONAL WHEN DISABLED
       REQUIRED WHEN ENABLED
       END > START
    ===================================================== */

    endDate: {
      type: DataTypes.DATE,
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue("endDate", emptyToNull(value));
      },

      validate: {
        isDate: {
          msg: "End date must be a valid date.",
        },

        requiredWhenEnabled(value) {
          if (this.enabled === true && !value) {
            throw new Error(
              "End date is required when coupon is enabled."
            );
          }
        },

        afterStartDate(value) {
          if (value == null || this.startDate == null) {
            return;
          }

          const start = new Date(this.startDate);
          const end = new Date(value);

          if (
            Number.isNaN(start.getTime()) ||
            Number.isNaN(end.getTime())
          ) {
            return;
          }

          if (end <= start) {
            throw new Error("End date must be later than start date.");
          }
        },
      },
    },

    /* =====================================================
       USAGE LIMIT
       OPTIONAL

       MIN: 1
       MAX: 1,000,000,000

       "" → null (no usage limit).
    ===================================================== */

    usageLimit: {
      type: DataTypes.INTEGER,
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue("usageLimit", emptyToNull(value));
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

    /* =====================================================
       PER USER LIMIT
       OPTIONAL

       DEFAULT: 1
       MIN: 1
       MAX: 1,000

       "" → null (unlimited per user).
       Missing from payload → default 1.
    ===================================================== */

    perUserLimit: {
      type: DataTypes.INTEGER,
      allowNull: true,
      defaultValue: 1,

      set(value) {
        this.setDataValue("perUserLimit", emptyToNull(value));
      },

      validate: {
        isInt: {
          msg: "Per user limit must be a whole number.",
        },

        min: {
          args: [1],
          msg: "Per user limit must be at least 1.",
        },

        max: {
          args: [MAX_PER_USER_LIMIT],
          msg: "Per user limit cannot exceed 1,000.",
        },
      },
    },

    /* =====================================================
       APPLICABLE PRODUCTS
       OPTIONAL
       Array of UUID v4
       MAX: 500
       Empty array → null
    ===================================================== */

    applicableProducts: {
      type: DataTypes.JSON,
      allowNull: true,
      defaultValue: null,

      set(value) {
        if (value === null || value === undefined || value === "") {
          this.setDataValue("applicableProducts", null);
          return;
        }

        if (Array.isArray(value)) {
          const normalized = value.map((id) =>
            typeof id === "string" ? id.trim().toLowerCase() : id
          );

          this.setDataValue(
            "applicableProducts",
            normalized.length > 0 ? normalized : null
          );
          return;
        }

        this.setDataValue("applicableProducts", value);
      },

      validate: {
        isValidProducts(value) {
          if (value === null || value === undefined) {
            return;
          }

          if (!Array.isArray(value)) {
            throw new Error("Applicable products must be an array.");
          }

          if (value.length > MAX_APPLICABLE_PRODUCTS) {
            throw new Error(
              "Maximum 500 applicable products are allowed."
            );
          }

          const seen = new Set();

          value.forEach((productId, index) => {
            const position = index + 1;

            if (
              typeof productId !== "string" ||
              !UUID_V4_REGEX.test(productId)
            ) {
              throw new Error(
                `Applicable product ${position} must be a valid UUID v4.`
              );
            }

            const normalized = productId.toLowerCase();

            if (seen.has(normalized)) {
              throw new Error(
                `Duplicate applicable product at position ${position} is not allowed.`
              );
            }

            seen.add(normalized);
          });
        },
      },
    },

    /* =====================================================
       APPLICABLE CATEGORIES
       OPTIONAL
       Array of UUID v4
       MAX: 200
       Empty array → null
    ===================================================== */

    applicableCategories: {
      type: DataTypes.JSON,
      allowNull: true,
      defaultValue: null,

      set(value) {
        if (value === null || value === undefined || value === "") {
          this.setDataValue("applicableCategories", null);
          return;
        }

        if (Array.isArray(value)) {
          const normalized = value.map((id) =>
            typeof id === "string" ? id.trim().toLowerCase() : id
          );

          this.setDataValue(
            "applicableCategories",
            normalized.length > 0 ? normalized : null
          );
          return;
        }

        this.setDataValue("applicableCategories", value);
      },

      validate: {
        isValidCategories(value) {
          if (value === null || value === undefined) {
            return;
          }

          if (!Array.isArray(value)) {
            throw new Error("Applicable categories must be an array.");
          }

          if (value.length > MAX_APPLICABLE_CATEGORIES) {
            throw new Error(
              "Maximum 200 applicable categories are allowed."
            );
          }

          const seen = new Set();

          value.forEach((categoryId, index) => {
            const position = index + 1;

            if (
              typeof categoryId !== "string" ||
              !UUID_V4_REGEX.test(categoryId)
            ) {
              throw new Error(
                `Applicable category ${position} must be a valid UUID v4.`
              );
            }

            const normalized = categoryId.toLowerCase();

            if (seen.has(normalized)) {
              throw new Error(
                `Duplicate applicable category at position ${position} is not allowed.`
              );
            }

            seen.add(normalized);
          });
        },
      },
    },
  },

  /* =======================================================
     MODEL OPTIONS
     -------------------------------------------------------
     Only NON-unique secondary indexes are listed here.
     The unique constraint on `productId` is declared on
     the field itself via `unique: true` — declaring it
     again here produced duplicate unique indexes and
     caused the "Too many keys specified; max 64 keys
     allowed" error.

     `code` is intentionally NOT unique: with
     `productId: unique`, each product has at most one
     coupon, so the code is scoped by product. Making
     `code` globally unique would prevent two different
     products (from different sellers) from sharing a
     code such as "SAVE10".
  ======================================================= */

  {
    tableName: "ProductCoupons",

    timestamps: true,

    indexes: [
      {
        name: "idx_product_coupons_enabled",
        fields: ["enabled"],
      },

      {
        name: "idx_product_coupons_start_date",
        fields: ["startDate"],
      },

      {
        name: "idx_product_coupons_end_date",
        fields: ["endDate"],
      },

      {
        name: "idx_product_coupons_discount_type",
        fields: ["discountType"],
      },

      /*
       * Non-unique lookup index for code. Lookups must
       * still be scoped by productId (or by seller via
       * join on Product) — the index just makes the
       * filter cheap.
       */
      {
        name: "idx_product_coupons_code",
        fields: ["code"],
      },
    ],
  }
);

/* =========================================================
   BEFORE VALIDATE HOOK
========================================================= */

ProductCoupon.addHook("beforeValidate", (coupon) => {
  /* -----------------------------------------------------
     PRODUCT ID
  ----------------------------------------------------- */

  if (coupon.productId === "" || coupon.productId === undefined) {
    coupon.productId = null;
  }

  /* -----------------------------------------------------
     CODE
  ----------------------------------------------------- */

  if (typeof coupon.code === "string") {
    coupon.code = coupon.code.trim().toUpperCase();

    if (coupon.code === "") {
      coupon.code = null;
    }
  }

  /* -----------------------------------------------------
     DISCOUNT TYPE
  ----------------------------------------------------- */

  if (typeof coupon.discountType === "string") {
    coupon.discountType = coupon.discountType.trim().toUpperCase();

    if (coupon.discountType === "") {
      coupon.discountType = null;
    }
  }

  /* -----------------------------------------------------
     APPLICABLE PRODUCTS
     Empty array → null (safety net for bulkCreate).
  ----------------------------------------------------- */

  if (Array.isArray(coupon.applicableProducts)) {
    if (coupon.applicableProducts.length === 0) {
      coupon.applicableProducts = null;
    } else {
      coupon.applicableProducts = coupon.applicableProducts.map((id) =>
        typeof id === "string" ? id.trim().toLowerCase() : id
      );
    }
  }

  /* -----------------------------------------------------
     APPLICABLE CATEGORIES
     Empty array → null (safety net for bulkCreate).
  ----------------------------------------------------- */

  if (Array.isArray(coupon.applicableCategories)) {
    if (coupon.applicableCategories.length === 0) {
      coupon.applicableCategories = null;
    } else {
      coupon.applicableCategories = coupon.applicableCategories.map((id) =>
        typeof id === "string" ? id.trim().toLowerCase() : id
      );
    }
  }

  /* -----------------------------------------------------
     DATE CROSS VALIDATION
  ----------------------------------------------------- */

  if (coupon.startDate != null && coupon.endDate != null) {
    const start = new Date(coupon.startDate);
    const end = new Date(coupon.endDate);

    if (
      !Number.isNaN(start.getTime()) &&
      !Number.isNaN(end.getTime()) &&
      end <= start
    ) {
      throw new Error("End date must be later than start date.");
    }
  }

  /* -----------------------------------------------------
     PERCENTAGE DISCOUNT LIMIT
  ----------------------------------------------------- */

  if (coupon.discountType === "PERCENTAGE" && coupon.discount != null) {
    const discount = Number(coupon.discount);

    if (Number.isFinite(discount) && discount > 100) {
      throw new Error("Percentage discount cannot exceed 100%.");
    }
  }

  /* -----------------------------------------------------
     MAXIMUM DISCOUNT vs DISCOUNT
  ----------------------------------------------------- */

  if (
    coupon.discountType === "PERCENTAGE" &&
    coupon.maximumDiscount != null &&
    coupon.discount != null
  ) {
    const discount = Number(coupon.discount);
    const maximumDiscount = Number(coupon.maximumDiscount);

    if (
      Number.isFinite(discount) &&
      Number.isFinite(maximumDiscount) &&
      maximumDiscount < discount
    ) {
      throw new Error(
        "Maximum discount cannot be less than the discount."
      );
    }
  }

  /* -----------------------------------------------------
     PER USER LIMIT <= USAGE LIMIT
  ----------------------------------------------------- */

  if (coupon.perUserLimit != null && coupon.usageLimit != null) {
    const perUserLimit = Number(coupon.perUserLimit);
    const usageLimit = Number(coupon.usageLimit);

    if (
      Number.isInteger(perUserLimit) &&
      Number.isInteger(usageLimit) &&
      perUserLimit > usageLimit
    ) {
      throw new Error(
        "Per user limit cannot exceed the total usage limit."
      );
    }
  }
});

/* =========================================================
   EXPORT
========================================================= */

module.exports = ProductCoupon;