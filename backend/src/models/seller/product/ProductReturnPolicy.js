"use strict";

const { DataTypes } = require("sequelize");
const { sequelize } = require("../../../config/db");

/*
=========================================================
SJR CROWNIA — PRODUCT RETURN POLICY MODEL
FILE: src/models/seller/product/ProductReturnPolicy.js

DESIGN NOTES
---------------------------------------------------------
• One policy per product (`productId` unique).

• `returnWindow` is the SINGLE source of truth for the
  return period. It is expressed in days.

• `returnUntil` is NOT stored on the policy.

  Rationale
  ---------
  `returnUntil` is an ABSOLUTE date that depends on when
  the order was DELIVERED. That information is not known
  at product-policy time and is not product-scoped — it
  is order-scoped.

  Two equivalent-looking fields on the policy would drift
  over time (e.g. `returnUntil: "2026-11-30"` alongside
  `returnWindow: 7` — 42 days vs 7 days, a contradiction).

  Instead, `returnUntil` is COMPUTED at order delivery
  time as:

      returnUntil = deliveredAt + returnWindow days

  and stored on the OrderItem (or equivalent order-scoped
  entity), not here.

INDEXES
---------------------------------------------------------
• `productId` is UNIQUE via `unique: true` on the field.
  It is intentionally NOT also listed in the `indexes`
  array — doing so caused Sequelize to emit duplicate
  unique indexes, which crashed `sync({ alter: true })`
  with MySQL's 64-index limit.

• The remaining indexes are non-unique secondary indexes
  and are safe to declare here.

REVISION NOTES
---------------------------------------------------------
* FIXED (CRITICAL): the built-in `len` validator is NOT
  null-safe — it throws on `null` even with
  `allowNull: true`. All six optional text fields
  (`cancellationPolicy`, `returnPolicy`,
  `returnConditions`, `refundMethod`,
  `nonReturnableConditions`, `refundProcessingTime`)
  replaced `len` with `safeLengthValidator` (same fix
  already applied to ProductDetail / ProductNutrition /
  ProductOffer). Without this, saving a policy where
  e.g. `returnable=false` crashed because
  `returnPolicy=null` failed `len`.

* FIXED (CRITICAL): removed `notEmpty` on `productId` —
  it threw on `null` with a misleading message before
  `notNull` could fire.

* FIXED (CRITICAL): added a `set` handler on
  `returnWindow` so `""` from form submissions becomes
  `null` (instead of `Number("") = 0`, which passed
  `isInt` and only failed the `min: [1]` check with a
  confusing message) and so numeric strings like
  `"7"` become numbers.

* FIXED: `returnWindow.requiredWhenReturnable` now uses
  `isEmpty(value)` so it also catches `""` (defense in
  depth for `bulkCreate` paths that bypass the setter).

* FIXED: renamed custom `isString` validators →
  removed them entirely. The type check is now inside
  `safeLengthValidator` (which throws "must be between
  X and Y characters" for non-strings, matching every
  other model in the codebase). This also stops
  overriding Sequelize's built-in `isString`.

* FIXED: `productId` now has a `set` handler that
  trims + lowercases non-empty UUID strings for
  consistency with Product / ProductCompliance /
  ProductMedia / ProductNutrition / ProductOffer.

* FIXED: model-level `returnWindow` validation now
  uses `isEmpty()` for the null check (consistent with
  the field-level validator) — the previous explicit
  `=== null || === undefined` comparison missed `""`.

* ADDED: `beforeValidate` hook as defense-in-depth
  for `bulkCreate` / `Model.update({...}, {where})`
  paths that bypass instance setters.

* ADDED: constant exports (`MIN_POLICY_TEXT`,
  `MAX_POLICY_TEXT`, `MIN_SHORT_TEXT`, `MAX_SHORT_TEXT`,
  `MIN_RETURN_WINDOW`, `MAX_RETURN_WINDOW`) — model
  assigned FIRST, then constants (the ordering that
  ProductNutrition got wrong).

* KEPT: model-level `validateReturnPolicyRules` as
  defense-in-depth. In the normal path, field
  validators fire first and this block is unreachable;
  it only helps when field validators are skipped
  (e.g. `save({ validate: false })` followed by a
  manual `.validate()` call).

DESIGN NOTES (flagged, not changed)
---------------------------------------------------------
* `refundMethod` is required when `returnable=true`,
  but NOT when `refundAvailable=true` alone. If your
  business allows refunds without returns (e.g.
  damaged-on-arrival claims), you should move
  `requiredWhenRefundAvailable` onto `refundMethod` as
  well.

* `replacementAvailable=true` does not require
  `returnable=true`. Business-wise replacement usually
  implies the item is returned first. If your domain
  requires this, add a cross-field check to
  `validateReturnPolicyRules`.
=========================================================
*/

/* =========================================================
   CONSTANTS
========================================================= */

const MIN_POLICY_TEXT = 2;
const MAX_POLICY_TEXT = 5000;

const MIN_SHORT_TEXT = 2;
const MAX_SHORT_TEXT = 100;

const MIN_RETURN_WINDOW = 1;
const MAX_RETURN_WINDOW = 365;

/* =========================================================
   HELPERS
========================================================= */

/**
 * Optional string:
 * - null / undefined / "" / spaces => null
 * - trims normal strings
 * - leaves non-string values untouched so validators can
 *   return a proper validation error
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
 * Check whether a value is empty.
 *
 * Note: 0 and false are NOT considered empty.
 */
function isEmpty(value) {
  return (
    value === null ||
    value === undefined ||
    value === ""
  );
}

/**
 * NULL-SAFE length validator factory.
 *
 * Sequelize's built-in `len` validator FAILS on null
 * values even when `allowNull: true`. This wrapper skips
 * validation when the value is null/undefined and only
 * checks length for actual strings.
 *
 * Also handles the type check: throws the same message
 * for non-string values so we don't need a separate
 * `isString` validator (which would override
 * Sequelize's built-in).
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
 * Normalize a value intended for `returnWindow`.
 *   - null / undefined / "" / whitespace → null
 *   - numeric strings like "7" → 7
 *   - other values pass through unchanged
 */
function normalizeNullableInteger(value) {
  if (value === null || value === undefined) return null;

  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed === "") return null;
    if (/^-?\d+$/.test(trimmed)) return Number(trimmed);
    return trimmed; // let isInt report the error
  }

  return value;
}

/* =========================================================
   PRODUCT RETURN POLICY
========================================================= */

const ProductReturnPolicy = sequelize.define(
  "ProductReturnPolicy",
  {
    /* =======================================================
       ID
       AUTO GENERATED
       REQUIRED *
       UUID v4
    ======================================================= */
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,

      validate: {
        notNull: {
          msg: "Return policy ID is required.",
        },

        isUUID: {
          args: 4,
          msg: "Return policy ID must be a valid UUID v4.",
        },
      },
    },

    /* =======================================================
       PRODUCT ID *
       REQUIRED
       ONE POLICY PER PRODUCT

       UNIQUE via field-level `unique: true` (single
       source of truth — intentionally NOT also listed
       in the `indexes` array, which would emit a
       duplicate unique index).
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
       CANCELLATION AVAILABLE *
       REQUIRED
       DEFAULT: true
    ======================================================= */
    cancellationAvailable: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,

      validate: {
        notNull: {
          msg: "Cancellation availability is required.",
        },

        isBoolean(value) {
          if (typeof value !== "boolean") {
            throw new Error(
              "Cancellation availability must be true or false."
            );
          }
        },
      },
    },

    /* =======================================================
       CANCELLATION POLICY
       REQUIRED WHEN cancellationAvailable = true
       MIN: 2
       MAX: 5,000
    ======================================================= */
    cancellationPolicy: {
      type: DataTypes.TEXT,
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue(
          "cancellationPolicy",
          normalizeOptionalString(value)
        );
      },

      validate: {
        isValidCancellationPolicy: safeLengthValidator(
          MIN_POLICY_TEXT,
          MAX_POLICY_TEXT,
          "Cancellation policy must be between 2 and 5,000 characters."
        ),

        requiredWhenAvailable(value) {
          if (
            this.cancellationAvailable === true &&
            isEmpty(value)
          ) {
            throw new Error(
              "Cancellation policy is required when cancellation is available."
            );
          }
        },
      },
    },

    /* =======================================================
       RETURNABLE *
       REQUIRED
       DEFAULT: false
    ======================================================= */
    returnable: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,

      validate: {
        notNull: {
          msg: "Returnable status is required.",
        },

        isBoolean(value) {
          if (typeof value !== "boolean") {
            throw new Error(
              "Returnable status must be true or false."
            );
          }
        },
      },
    },

    /* =======================================================
       RETURN WINDOW
       -------------------------------------------------------
       REQUIRED WHEN returnable = true
       MIN: 1 DAY
       MAX: 365 DAYS

       This is the SINGLE source of truth for the return
       period. An order-scoped `returnUntil` date is
       derived as:

           returnUntil = deliveredAt + returnWindow days

       at order delivery time.

       Setter converts "" → null and "7" → 7 so HTML
       form submissions don't trigger confusing
       isInt / min errors.
    ======================================================= */
    returnWindow: {
      type: DataTypes.INTEGER,
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue(
          "returnWindow",
          normalizeNullableInteger(value)
        );
      },

      validate: {
        isInt: {
          msg: "Return window must be a whole number of days.",
        },

        min: {
          args: [MIN_RETURN_WINDOW],
          msg: "Return window must be at least 1 day.",
        },

        max: {
          args: [MAX_RETURN_WINDOW],
          msg: "Return window cannot exceed 365 days.",
        },

        requiredWhenReturnable(value) {
          if (
            this.returnable === true &&
            isEmpty(value)
          ) {
            throw new Error(
              "Return window is required when the product is returnable."
            );
          }
        },
      },
    },

    /* =======================================================
       RETURN POLICY
       REQUIRED WHEN returnable = true
       MIN: 2
       MAX: 5,000
    ======================================================= */
    returnPolicy: {
      type: DataTypes.TEXT,
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue(
          "returnPolicy",
          normalizeOptionalString(value)
        );
      },

      validate: {
        isValidReturnPolicy: safeLengthValidator(
          MIN_POLICY_TEXT,
          MAX_POLICY_TEXT,
          "Return policy must be between 2 and 5,000 characters."
        ),

        requiredWhenReturnable(value) {
          if (this.returnable === true && isEmpty(value)) {
            throw new Error(
              "Return policy is required when the product is returnable."
            );
          }
        },
      },
    },

    /* =======================================================
       RETURN CONDITIONS
       REQUIRED WHEN returnable = true
       MIN: 2
       MAX: 5,000
    ======================================================= */
    returnConditions: {
      type: DataTypes.TEXT,
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue(
          "returnConditions",
          normalizeOptionalString(value)
        );
      },

      validate: {
        isValidReturnConditions: safeLengthValidator(
          MIN_POLICY_TEXT,
          MAX_POLICY_TEXT,
          "Return conditions must be between 2 and 5,000 characters."
        ),

        requiredWhenReturnable(value) {
          if (this.returnable === true && isEmpty(value)) {
            throw new Error(
              "Return conditions are required when the product is returnable."
            );
          }
        },
      },
    },

    /* =======================================================
       REFUND METHOD
       REQUIRED WHEN returnable = true
       MIN: 2
       MAX: 100
    ======================================================= */
    refundMethod: {
      type: DataTypes.STRING(MAX_SHORT_TEXT),
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue(
          "refundMethod",
          normalizeOptionalString(value)
        );
      },

      validate: {
        isValidRefundMethod: safeLengthValidator(
          MIN_SHORT_TEXT,
          MAX_SHORT_TEXT,
          "Refund method must be between 2 and 100 characters."
        ),

        requiredWhenReturnable(value) {
          if (this.returnable === true && isEmpty(value)) {
            throw new Error(
              "Refund method is required when the product is returnable."
            );
          }
        },
      },
    },

    /* =======================================================
       REPLACEMENT AVAILABLE *
       REQUIRED
       DEFAULT: false
    ======================================================= */
    replacementAvailable: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,

      validate: {
        notNull: {
          msg: "Replacement availability is required.",
        },

        isBoolean(value) {
          if (typeof value !== "boolean") {
            throw new Error(
              "Replacement availability must be true or false."
            );
          }
        },
      },
    },

    /* =======================================================
       REFUND AVAILABLE *
       REQUIRED
       DEFAULT: false
    ======================================================= */
    refundAvailable: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,

      validate: {
        notNull: {
          msg: "Refund availability is required.",
        },

        isBoolean(value) {
          if (typeof value !== "boolean") {
            throw new Error(
              "Refund availability must be true or false."
            );
          }
        },
      },
    },

    /* =======================================================
       NON-RETURNABLE CONDITIONS
       OPTIONAL
       MIN: 2
       MAX: 5,000
    ======================================================= */
    nonReturnableConditions: {
      type: DataTypes.TEXT,
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue(
          "nonReturnableConditions",
          normalizeOptionalString(value)
        );
      },

      validate: {
        isValidNonReturnableConditions: safeLengthValidator(
          MIN_POLICY_TEXT,
          MAX_POLICY_TEXT,
          "Non-returnable conditions must be between 2 and 5,000 characters."
        ),
      },
    },

    /* =======================================================
       REFUND PROCESSING TIME
       REQUIRED WHEN refundAvailable = true
       MIN: 2
       MAX: 100
    ======================================================= */
    refundProcessingTime: {
      type: DataTypes.STRING(MAX_SHORT_TEXT),
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue(
          "refundProcessingTime",
          normalizeOptionalString(value)
        );
      },

      validate: {
        isValidRefundProcessingTime: safeLengthValidator(
          MIN_SHORT_TEXT,
          MAX_SHORT_TEXT,
          "Refund processing time must be between 2 and 100 characters."
        ),

        requiredWhenRefundAvailable(value) {
          if (this.refundAvailable === true && isEmpty(value)) {
            throw new Error(
              "Refund processing time is required when refund is available."
            );
          }
        },
      },
    },
  },

  /* =========================================================
     MODEL OPTIONS
  ========================================================= */
  {
    tableName: "ProductReturnPolicies",

    timestamps: true,

    indexes: [
      /*
       * NOTE: `productId` UNIQUE is declared on the field
       * itself (`unique: true`) — intentionally NOT listed
       * here to avoid duplicate unique indexes.
       */

      {
        name: "idx_product_return_policies_returnable",
        fields: ["returnable"],
      },

      {
        name: "idx_product_return_policies_replacement_available",
        fields: ["replacementAvailable"],
      },

      {
        name: "idx_product_return_policies_refund_available",
        fields: ["refundAvailable"],
      },

      {
        name: "idx_product_return_policies_cancellation_available",
        fields: ["cancellationAvailable"],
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
      beforeValidate(policy) {
        /* PRODUCT ID */
        if (typeof policy.productId === "string") {
          policy.productId = policy.productId.trim().toLowerCase();
        }

        /* TEXT FIELDS */
        const textFields = [
          "cancellationPolicy",
          "returnPolicy",
          "returnConditions",
          "refundMethod",
          "nonReturnableConditions",
          "refundProcessingTime",
        ];

        for (const field of textFields) {
          if (typeof policy[field] === "string") {
            const trimmed = policy[field].trim();
            policy[field] = trimmed === "" ? null : trimmed;
          }
        }

        /* RETURN WINDOW */
        if (typeof policy.returnWindow === "string") {
          const trimmed = policy.returnWindow.trim();
          if (trimmed === "") {
            policy.returnWindow = null;
          } else if (/^-?\d+$/.test(trimmed)) {
            policy.returnWindow = Number(trimmed);
          }
        }
      },
    },

    /* =======================================================
       MODEL-LEVEL CROSS-FIELD VALIDATION
       -------------------------------------------------------
       Defense-in-depth. In the normal create/save path,
       field validators (requiredWhenAvailable,
       requiredWhenReturnable, requiredWhenRefundAvailable,
       safeLengthValidator) fire first. This block only
       helps when field validators were skipped
       (e.g. save({ validate: false }) followed by a
       manual .validate() call).
    ======================================================= */
    validate: {
      validateReturnPolicyRules() {
        /* ---------------------------------------------------
           CANCELLATION
        --------------------------------------------------- */
        if (
          this.cancellationAvailable === true &&
          isEmpty(this.cancellationPolicy)
        ) {
          throw new Error(
            "Cancellation policy is required when cancellation is available."
          );
        }

        /* ---------------------------------------------------
           RETURNABLE
        --------------------------------------------------- */
        if (this.returnable === true) {
          if (isEmpty(this.returnPolicy)) {
            throw new Error(
              "Return policy is required when the product is returnable."
            );
          }

          if (isEmpty(this.returnConditions)) {
            throw new Error(
              "Return conditions are required when the product is returnable."
            );
          }

          if (isEmpty(this.refundMethod)) {
            throw new Error(
              "Refund method is required when the product is returnable."
            );
          }

          /* FIX: use isEmpty() so "" (from bulkCreate paths
             that bypass the setter) is also caught. */
          if (isEmpty(this.returnWindow)) {
            throw new Error(
              "Return window is required when the product is returnable."
            );
          }

          if (!Number.isInteger(Number(this.returnWindow))) {
            throw new Error(
              "Return window must be a whole number."
            );
          }

          if (
            Number(this.returnWindow) < MIN_RETURN_WINDOW ||
            Number(this.returnWindow) > MAX_RETURN_WINDOW
          ) {
            throw new Error(
              "Return window must be between 1 and 365 days."
            );
          }
        }

        /* ---------------------------------------------------
           REFUND
        --------------------------------------------------- */
        if (
          this.refundAvailable === true &&
          isEmpty(this.refundProcessingTime)
        ) {
          throw new Error(
            "Refund processing time is required when refund is available."
          );
        }

        /* ---------------------------------------------------
           TEXT LENGTH SAFETY
        --------------------------------------------------- */
        const textFields = [
          {
            name: "cancellationPolicy",
            value: this.cancellationPolicy,
            min: MIN_POLICY_TEXT,
            max: MAX_POLICY_TEXT,
          },
          {
            name: "returnPolicy",
            value: this.returnPolicy,
            min: MIN_POLICY_TEXT,
            max: MAX_POLICY_TEXT,
          },
          {
            name: "returnConditions",
            value: this.returnConditions,
            min: MIN_POLICY_TEXT,
            max: MAX_POLICY_TEXT,
          },
          {
            name: "nonReturnableConditions",
            value: this.nonReturnableConditions,
            min: MIN_POLICY_TEXT,
            max: MAX_POLICY_TEXT,
          },
          {
            name: "refundMethod",
            value: this.refundMethod,
            min: MIN_SHORT_TEXT,
            max: MAX_SHORT_TEXT,
          },
          {
            name: "refundProcessingTime",
            value: this.refundProcessingTime,
            min: MIN_SHORT_TEXT,
            max: MAX_SHORT_TEXT,
          },
        ];

        for (const field of textFields) {
          if (
            field.value === null ||
            field.value === undefined
          ) {
            continue;
          }

          if (typeof field.value !== "string") {
            throw new Error(`${field.name} must be a string.`);
          }

          const length = field.value.trim().length;

          if (length < field.min || length > field.max) {
            throw new Error(
              `${field.name} must be between ${field.min} and ${field.max} characters.`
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
   Model FIRST, then constants. (The opposite order —
   which was the bug in ProductNutrition — would cause
   `module.exports = ProductReturnPolicy` at the end to
   overwrite every constant export above it.)
========================================================= */

module.exports = ProductReturnPolicy;

module.exports.MIN_POLICY_TEXT = MIN_POLICY_TEXT;
module.exports.MAX_POLICY_TEXT = MAX_POLICY_TEXT;
module.exports.MIN_SHORT_TEXT = MIN_SHORT_TEXT;
module.exports.MAX_SHORT_TEXT = MAX_SHORT_TEXT;
module.exports.MIN_RETURN_WINDOW = MIN_RETURN_WINDOW;
module.exports.MAX_RETURN_WINDOW = MAX_RETURN_WINDOW;