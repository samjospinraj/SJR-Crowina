"use strict";

const { DataTypes } = require("sequelize");
const { sequelize } = require("../../../config/db");

/*
=========================================================
SJR CROWNIA — PRODUCT REWARD MODEL
FILE: src/models/seller/product/ProductReward.js

REQUIRED (*)
---------------------------------------------------------
id *
productId *
enabled *
coinsEarned *
coinsRequiredToRedeem *
maximumCoinsRedeemable *

OPTIONAL
---------------------------------------------------------
eligibilityRules

REVISION NOTES
---------------------------------------------------------
* FIXED (already in place): duplicate UNIQUE index on
  `productId` — was declared both as `unique: true` on
  the field AND as a unique entry in `indexes`. The
  unique constraint is now declared ONLY on the field,
  which is the single source of truth.

* FIXED (CRITICAL): the built-in `len` validator is NOT
  null-safe — it throws on `null` even with
  `allowNull: true`. Replaced on `eligibilityRules`
  with `safeLengthValidator` (same fix already applied
  to ProductDetail / ProductNutrition / ProductOffer /
  ProductReturnPolicy). Without this, saving a reward
  without `eligibilityRules` crashed.

* FIXED (CRITICAL): removed `notEmpty` on `productId`
  — it threw on `null` with a misleading message
  before `notNull` could fire.

* FIXED: added `set` handlers on `coinsEarned`,
  `coinsRequiredToRedeem`, and `maximumCoinsRedeemable`
  so `""` from form submissions becomes `null`. This
  lets `notNull` fire with a clear "X is required"
  message instead of the confusing "must be a whole
  number" that `isInt("")` produced.

* FIXED: removed custom `isString` validator on
  `eligibilityRules` — the type check now lives inside
  `safeLengthValidator` (which throws the length
  message for non-strings, matching every other model
  in the codebase). This also stops overriding
  Sequelize's built-in `isString`.

* FIXED: `productId` now has a `set` handler that
  trims + lowercases non-empty UUID strings for
  consistency with Product / ProductCompliance /
  ProductMedia / ProductNutrition / ProductOffer /
  ProductReturnPolicy.

* ADDED: `beforeValidate` hook as defense-in-depth
  for `bulkCreate` / `Model.update({...}, {where})`
  paths that bypass instance setters.

* ADDED: `defaultValue: null` on `eligibilityRules`
  for clarity (matches sibling models).

* ADDED: named index `idx_product_rewards_enabled`
  so it's easy to reference in migrations.

* ADDED: constant exports (`MAX_COINS`,
  `MIN_ELIGIBILITY_RULES_LENGTH`,
  `MAX_ELIGIBILITY_RULES_LENGTH`). Model is assigned
  FIRST, then constants — the ordering that
  ProductNutrition got wrong.

* KEPT: model-level `validateRewardRules` as
  defense-in-depth. In the normal path, field
  validators fire first and this block is
  unreachable; it only helps when field validators
  are skipped (`save({ validate: false })` followed
  by a manual `.validate()` call).

DESIGN NOTES (flagged, not changed)
---------------------------------------------------------
* `coinsRequiredToRedeem === 0 && maximumCoinsRedeemable > 0`
  is allowed (you'd configure a max to redeem but no
  minimum to redeem). If that configuration is
  meaningless in your domain, add a cross-field check.

* `coinsEarned > 0 && coinsRequiredToRedeem === 0` while
  `enabled === true` means the reward accumulates but
  cannot be redeemed — a "points only, never spend"
  config. Allowed by design; not flagged.
=========================================================
*/

/* =========================================================
   CONSTANTS
========================================================= */

const MAX_COINS = 1000000000;

const MIN_ELIGIBILITY_RULES_LENGTH = 2;
const MAX_ELIGIBILITY_RULES_LENGTH = 5000;

/* =========================================================
   HELPERS
========================================================= */

/**
 * Optional string:
 * - null / undefined / "" / spaces → null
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
 * NULL-SAFE length validator factory.
 *
 * Sequelize's built-in `len` validator FAILS on null
 * values even when `allowNull: true`. This wrapper
 * skips validation when the value is null/undefined
 * and only checks length for actual strings.
 *
 * Also handles the type check (throws the same length
 * message for non-strings) so we don't need a separate
 * `isString` validator, which would override
 * Sequelize's built-in.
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
 * Convert "" / whitespace-only / null / undefined to
 * null. Non-string primitives pass through so isInt
 * produces a meaningful error.
 */
function normalizeNullableNumber(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === "string" && value.trim() === "") return null;
  return value;
}

/* =========================================================
   PRODUCT REWARD
========================================================= */

const ProductReward = sequelize.define(
  "ProductReward",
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
          msg: "Reward ID is required.",
        },

        isUUID: {
          args: 4,
          msg: "Reward ID must be a valid UUID v4.",
        },
      },
    },

    /* =======================================================
       PRODUCT ID *
       REQUIRED
       ONE REWARD PER PRODUCT

       UNIQUE via field-level `unique: true` (single
       source of truth — intentionally NOT also listed
       in the `indexes` array, which would emit a
       duplicate unique index and eventually hit MySQL's
       64-index limit).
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
          msg: "Reward enabled status is required.",
        },

        isBoolean(value) {
          if (typeof value !== "boolean") {
            throw new Error(
              "Reward enabled status must be true or false."
            );
          }
        },
      },
    },

    /* =======================================================
       COINS EARNED *
       REQUIRED
       DEFAULT: 0
       MIN: 0
       MAX: 1,000,000,000

       "" → null (→ notNull fires with a clear message)
    ======================================================= */
    coinsEarned: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,

      set(value) {
        this.setDataValue(
          "coinsEarned",
          normalizeNullableNumber(value)
        );
      },

      validate: {
        notNull: {
          msg: "Coins earned is required.",
        },

        isInt: {
          msg: "Coins earned must be a whole number.",
        },

        min: {
          args: [0],
          msg: "Coins earned cannot be negative.",
        },

        max: {
          args: [MAX_COINS],
          msg: "Coins earned cannot exceed 1,000,000,000.",
        },
      },
    },

    /* =======================================================
       COINS REQUIRED TO REDEEM *
       REQUIRED
       DEFAULT: 0
       MIN: 0
       MAX: 1,000,000,000

       "" → null (→ notNull fires with a clear message)
    ======================================================= */
    coinsRequiredToRedeem: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,

      set(value) {
        this.setDataValue(
          "coinsRequiredToRedeem",
          normalizeNullableNumber(value)
        );
      },

      validate: {
        notNull: {
          msg: "Coins required to redeem is required.",
        },

        isInt: {
          msg: "Coins required to redeem must be a whole number.",
        },

        min: {
          args: [0],
          msg: "Coins required to redeem cannot be negative.",
        },

        max: {
          args: [MAX_COINS],
          msg:
            "Coins required to redeem cannot exceed 1,000,000,000.",
        },
      },
    },

    /* =======================================================
       MAXIMUM COINS REDEEMABLE *
       REQUIRED
       DEFAULT: 0
       MIN: 0
       MAX: 1,000,000,000

       "" → null (→ notNull fires with a clear message)
    ======================================================= */
    maximumCoinsRedeemable: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,

      set(value) {
        this.setDataValue(
          "maximumCoinsRedeemable",
          normalizeNullableNumber(value)
        );
      },

      validate: {
        notNull: {
          msg: "Maximum coins redeemable is required.",
        },

        isInt: {
          msg:
            "Maximum coins redeemable must be a whole number.",
        },

        min: {
          args: [0],
          msg:
            "Maximum coins redeemable cannot be negative.",
        },

        max: {
          args: [MAX_COINS],
          msg:
            "Maximum coins redeemable cannot exceed 1,000,000,000.",
        },
      },
    },

    /* =======================================================
       ELIGIBILITY RULES
       OPTIONAL
       MIN: 2
       MAX: 5,000
    ======================================================= */
    eligibilityRules: {
      type: DataTypes.TEXT,
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue(
          "eligibilityRules",
          normalizeOptionalString(value)
        );
      },

      validate: {
        isValidEligibilityRules: safeLengthValidator(
          MIN_ELIGIBILITY_RULES_LENGTH,
          MAX_ELIGIBILITY_RULES_LENGTH,
          "Eligibility rules must be between 2 and 5,000 characters."
        ),
      },
    },
  },

  /* =========================================================
     MODEL OPTIONS
     ---------------------------------------------------------
     Only NON-unique secondary indexes are listed here.
     The unique constraint on `productId` is declared on
     the field via `unique: true` — declaring it again
     here would emit a duplicate unique index.
  ========================================================= */
  {
    tableName: "ProductRewards",

    timestamps: true,

    indexes: [
      {
        name: "idx_product_rewards_enabled",
        fields: ["enabled"],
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
      beforeValidate(reward) {
        /* PRODUCT ID */
        if (typeof reward.productId === "string") {
          reward.productId = reward.productId.trim().toLowerCase();
        }

        /* ELIGIBILITY RULES */
        if (typeof reward.eligibilityRules === "string") {
          const trimmed = reward.eligibilityRules.trim();
          reward.eligibilityRules = trimmed === "" ? null : trimmed;
        }

        /* NUMERIC FIELDS */
        const numericFields = [
          "coinsEarned",
          "coinsRequiredToRedeem",
          "maximumCoinsRedeemable",
        ];

        for (const field of numericFields) {
          if (
            typeof reward[field] === "string" &&
            reward[field].trim() === ""
          ) {
            reward[field] = null;
          }
        }
      },
    },

    /* =======================================================
       MODEL-LEVEL CROSS-FIELD VALIDATION
       -------------------------------------------------------
       Defense-in-depth. In the normal create/save path,
       field validators fire first and this block is
       unreachable; it only helps when field validators
       are skipped (e.g. `save({ validate: false })`
       followed by a manual `.validate()` call).
    ======================================================= */
    validate: {
      validateRewardRules() {
        const coinsEarned = Number(this.coinsEarned);
        const coinsRequired = Number(
          this.coinsRequiredToRedeem
        );
        const maximumRedeemable = Number(
          this.maximumCoinsRedeemable
        );

        /* ---------------------------------------------------
           BASIC FINITE NUMBER CHECK
        --------------------------------------------------- */
        if (!Number.isFinite(coinsEarned)) {
          throw new Error(
            "Coins earned must be a valid whole number."
          );
        }

        if (!Number.isFinite(coinsRequired)) {
          throw new Error(
            "Coins required to redeem must be a valid whole number."
          );
        }

        if (!Number.isFinite(maximumRedeemable)) {
          throw new Error(
            "Maximum coins redeemable must be a valid whole number."
          );
        }

        /* ---------------------------------------------------
           INTEGER CHECK
        --------------------------------------------------- */
        if (!Number.isInteger(coinsEarned)) {
          throw new Error(
            "Coins earned must be a whole number."
          );
        }

        if (!Number.isInteger(coinsRequired)) {
          throw new Error(
            "Coins required to redeem must be a whole number."
          );
        }

        if (!Number.isInteger(maximumRedeemable)) {
          throw new Error(
            "Maximum coins redeemable must be a whole number."
          );
        }

        /* ---------------------------------------------------
           RANGE CHECK
        --------------------------------------------------- */
        if (coinsEarned < 0 || coinsEarned > MAX_COINS) {
          throw new Error(
            "Coins earned must be between 0 and 1,000,000,000."
          );
        }

        if (coinsRequired < 0 || coinsRequired > MAX_COINS) {
          throw new Error(
            "Coins required to redeem must be between 0 and 1,000,000,000."
          );
        }

        if (
          maximumRedeemable < 0 ||
          maximumRedeemable > MAX_COINS
        ) {
          throw new Error(
            "Maximum coins redeemable must be between 0 and 1,000,000,000."
          );
        }

        /* ---------------------------------------------------
           REDEMPTION RELATIONSHIP

           If redemption is configured, the maximum amount
           redeemable should not be lower than the minimum
           number of coins required to redeem.

           0 means redemption is not configured / disabled.
        --------------------------------------------------- */
        if (
          coinsRequired > 0 &&
          maximumRedeemable > 0 &&
          maximumRedeemable < coinsRequired
        ) {
          throw new Error(
            "Maximum coins redeemable cannot be less than coins required to redeem."
          );
        }

        /* ---------------------------------------------------
           ENABLED REWARD RULES
        --------------------------------------------------- */
        if (this.enabled === true) {
          if (coinsEarned <= 0) {
            throw new Error(
              "Coins earned must be greater than 0 when the reward is enabled."
            );
          }
        }

        /* ---------------------------------------------------
           REDEMPTION CONFIGURATION
        --------------------------------------------------- */
        if (
          coinsRequired > 0 &&
          maximumRedeemable === 0
        ) {
          throw new Error(
            "Maximum coins redeemable must be greater than 0 when coins required to redeem is configured."
          );
        }

        /* ---------------------------------------------------
           ELIGIBILITY RULES LENGTH
        --------------------------------------------------- */
        if (
          this.eligibilityRules !== null &&
          this.eligibilityRules !== undefined
        ) {
          if (typeof this.eligibilityRules !== "string") {
            throw new Error(
              "Eligibility rules must be a string."
            );
          }

          const length =
            this.eligibilityRules.trim().length;

          if (
            length < MIN_ELIGIBILITY_RULES_LENGTH ||
            length > MAX_ELIGIBILITY_RULES_LENGTH
          ) {
            throw new Error(
              "Eligibility rules must be between 2 and 5,000 characters."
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
   `module.exports = ProductReward` at the end to
   overwrite every constant export above it.)
========================================================= */

module.exports = ProductReward;

module.exports.MAX_COINS = MAX_COINS;
module.exports.MIN_ELIGIBILITY_RULES_LENGTH =
  MIN_ELIGIBILITY_RULES_LENGTH;
module.exports.MAX_ELIGIBILITY_RULES_LENGTH =
  MAX_ELIGIBILITY_RULES_LENGTH;