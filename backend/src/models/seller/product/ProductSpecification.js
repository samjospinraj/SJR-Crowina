"use strict";

const { DataTypes, Op } = require("sequelize");
const { sequelize } = require("../../../config/db");

/*
=========================================================
SJR CROWNIA — PRODUCT SPECIFICATION MODEL
FILE: src/models/seller/product/ProductSpecification.js

REQUIRED (*)
---------------------------------------------------------
id *
productId *
key *
value *
sortOrder *

OPTIONAL
---------------------------------------------------------
group

UNIQUENESS CONTRACT
---------------------------------------------------------
Within a single product, `key` must be unique per
`group`:
  • Two specs with the SAME productId and the SAME
    non-null group MUST have different `key` values.
  • Two specs with the SAME productId and group = NULL
    MUST also have different `key` values.

⚠️  NULL-group caveat
The DB unique index uq_product_specifications_product_
group_key (productId, group, key) enforces the first
case correctly. But MySQL/Postgres treat NULL != NULL
for uniqueness — so when `group IS NULL`, the DB index
does NOT fire. Duplicate NULL-group specs are therefore
rejected by the `beforeCreate` / `beforeBulkCreate` /
`beforeUpdate` hooks below, not by the DB index.

See DESIGN NOTES for alternatives if you need a pure
DB-level guarantee (e.g. a generated column or a
sentinel value).

REVISION NOTES
---------------------------------------------------------
* FIXED (CRITICAL): the unique index on
  (productId, group, key) did NOT fire for the
  `group IS NULL` case (MySQL/Postgres treat NULL !=
  NULL for uniqueness). The `beforeCreate` /
  `beforeBulkCreate` / `beforeUpdate` hooks now
  explicitly reject duplicate (productId, NULL, key)
  combinations, and produce a clean error message for
  duplicates in the non-null case too (previously the
  unique index fired as an opaque ER_DUP_ENTRY).

* FIXED (CRITICAL): added a `set` handler on
  `sortOrder` so `""` from form submissions becomes
  `0` (the default) and numeric strings like `"5"`
  become `5`. Previously `""` passed the custom
  validator (because Number("") === 0) but failed at
  INSERT time in MySQL strict mode.

* FIXED: added a `set` handler on `productId` that
  trims + lowercases non-empty UUID strings for
  consistency with every other child model in this
  package.

* FIXED: removed `notNull` from `key` and `value` —
  it fired twice (once via notNull, once via
  validateStringLength with required: true) producing
  two identical "is required" messages. The custom
  validator now handles the required case alone.

* ADDED: `beforeValidate` hook for defense-in-depth
  on bulkCreate / Model.update({...}, {where}) paths
  that bypass instance setters.

* ADDED: `defaultValue: null` on `group`.

* ADDED: named the three non-unique indexes
  (idx_product_specifications_product_id,
  idx_product_specifications_product_group,
  idx_product_specifications_product_sort).

* ADDED: constant exports (GROUP_MIN_LENGTH,
  GROUP_MAX_LENGTH, KEY_MIN_LENGTH, KEY_MAX_LENGTH,
  VALUE_MIN_LENGTH, VALUE_MAX_LENGTH, MIN_SORT_ORDER,
  MAX_SORT_ORDER) — model assigned FIRST, then
  constants (the ordering that ProductNutrition got
  wrong).

* DOCUMENTED: `group` is a reserved SQL keyword.
  Sequelize quotes it automatically, but raw SQL
  against this table must backtick it.

DESIGN NOTES (flagged, not changed)
---------------------------------------------------------
* Case sensitivity: `key` is case-sensitive ("Color"
  and "color" are distinct). If you want them to
  collide, either normalize `key` to lowercase in the
  setter or add a LOWER(key) unique index.

* No seller scoping: seller is derived via productId →
  Product.sellerId. No need to duplicate.

* Race condition: the beforeCreate duplicate check is
  count-then-insert (not atomic). Two concurrent
  creates can both pass the check for the same
  NULL-group key. For an airtight fix, use a
  generated column that substitutes NULL → '' in
  the unique index (MySQL 5.7+ / Postgres 12+), or
  wrap writes in SERIALIZABLE / SELECT … FOR UPDATE.
=========================================================
*/

/* =========================================================
   CONSTANTS
========================================================= */

const GROUP_MIN_LENGTH = 2;
const GROUP_MAX_LENGTH = 100;

const KEY_MIN_LENGTH = 2;
const KEY_MAX_LENGTH = 120;

const VALUE_MIN_LENGTH = 1;
const VALUE_MAX_LENGTH = 5000;

const MIN_SORT_ORDER = 0;
const MAX_SORT_ORDER = 1000;

const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/* =========================================================
   HELPERS
========================================================= */

/**
 * Normalize optional string.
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
 * Normalize required string.
 *
 * null / undefined / "" are all normalized to null so
 * the required validator produces the correct
 * "is required" message (rather than the confusing
 * "must be between X and Y characters" that "" would
 * produce).
 */
function normalizeRequiredString(value) {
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
 * Validate string length.
 */
function validateStringLength(
  value,
  {
    fieldName,
    min,
    max,
    required = false,
  }
) {
  if (value === null || value === undefined) {
    if (required) {
      throw new Error(`${fieldName} is required.`);
    }

    return;
  }

  if (typeof value !== "string") {
    throw new Error(`${fieldName} must be a string.`);
  }

  const trimmed = value.trim();

  if (required && trimmed.length === 0) {
    throw new Error(`${fieldName} is required.`);
  }

  if (trimmed.length < min || trimmed.length > max) {
    throw new Error(
      `${fieldName} must be between ${min.toLocaleString()} and ${max.toLocaleString()} characters.`
    );
  }
}

/**
 * Find an existing specification that would collide
 * with the given record (same productId + group + key).
 * Handles the `group IS NULL` case correctly.
 */
async function findExistingDuplicate(
  spec,
  { transaction, excludeId } = {}
) {
  if (!spec.productId || !spec.key) return null;

  const where = {
    productId: spec.productId,
    key: spec.key,
  };

  if (spec.group === null || spec.group === undefined) {
    where.group = null; // Sequelize translates to IS NULL
  } else {
    where.group = spec.group;
  }

  if (excludeId) {
    where.id = { [Op.ne]: excludeId };
  }

  return ProductSpecification.findOne({ where, transaction });
}

/**
 * Build the in-batch duplicate key used by
 * beforeBulkCreate. Treats null/undefined group as a
 * single "no group" bucket, matching the DB semantics
 * we want.
 */
function buildDuplicateKey(spec) {
  const groupKey =
    spec.group === null || spec.group === undefined
      ? ""
      : spec.group;
  return `${spec.productId}::${groupKey}::${spec.key}`;
}

/**
 * Build a human-readable duplicate error message.
 */
function duplicateErrorMessage(spec) {
  const groupLabel =
    spec.group === null || spec.group === undefined
      ? "(no group)"
      : `in group "${spec.group}"`;
  return `Specification "${spec.key}" ${groupLabel} already exists for this product.`;
}

/* =========================================================
   MODEL
========================================================= */

const ProductSpecification = sequelize.define(
  "ProductSpecification",
  {
    /* =======================================================
       ID *
       REQUIRED
       AUTO-GENERATED UUID V4
    ======================================================= */
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,

      validate: {
        notNull: {
          msg: "Specification ID is required.",
        },

        isUUID: {
          args: 4,
          msg: "Specification ID must be a valid UUID.",
        },
      },
    },

    /* =======================================================
       PRODUCT ID *
       REQUIRED
       UUID V4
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
       GROUP
       OPTIONAL
       MIN: 2
       MAX: 100

       Blank string becomes NULL.

       ⚠️  `group` is a reserved SQL keyword. Sequelize
           quotes it automatically, but raw SQL against
           this table must backtick it.
    ======================================================= */
    group: {
      type: DataTypes.STRING(100),
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue(
          "group",
          normalizeOptionalString(value)
        );
      },

      validate: {
        isValidGroup(value) {
          if (value === null || value === undefined) {
            return;
          }

          validateStringLength(value, {
            fieldName: "Specification group",
            min: GROUP_MIN_LENGTH,
            max: GROUP_MAX_LENGTH,
            required: false,
          });
        },
      },
    },

    /* =======================================================
       KEY *
       REQUIRED
       MIN: 2
       MAX: 120

       `notNull` is intentionally NOT declared here — the
       custom `validateStringLength({ required: true })`
       in `isValidKey` fires the same "is required"
       message, and having both caused Sequelize to emit
       two identical errors for null values.
    ======================================================= */
    key: {
      type: DataTypes.STRING(120),
      allowNull: false,

      set(value) {
        this.setDataValue(
          "key",
          normalizeRequiredString(value)
        );
      },

      validate: {
        isValidKey(value) {
          validateStringLength(value, {
            fieldName: "Specification key",
            min: KEY_MIN_LENGTH,
            max: KEY_MAX_LENGTH,
            required: true,
          });
        },
      },
    },

    /* =======================================================
       VALUE *
       REQUIRED
       MIN: 1
       MAX: 5,000

       `notNull` is intentionally NOT declared here — see
       the note on `key` above.
    ======================================================= */
    value: {
      type: DataTypes.TEXT,
      allowNull: false,

      set(value) {
        this.setDataValue(
          "value",
          normalizeRequiredString(value)
        );
      },

      validate: {
        isValidValue(value) {
          validateStringLength(value, {
            fieldName: "Specification value",
            min: VALUE_MIN_LENGTH,
            max: VALUE_MAX_LENGTH,
            required: true,
          });
        },
      },
    },

    /* =======================================================
       SORT ORDER *
       REQUIRED
       DEFAULT: 0

       MIN: 0
       MAX: 1,000
       INTEGER ONLY

       Setter converts:
         ""        → 0  (default)
         "5"       → 5
         "5.5"     → "5.5" (isValidSortOrder rejects it)
         null/undef → 0
    ======================================================= */
    sortOrder: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,

      set(value) {
        if (value === null || value === undefined) {
          this.setDataValue("sortOrder", 0);
          return;
        }

        if (typeof value === "string") {
          const trimmed = value.trim();

          if (trimmed === "") {
            this.setDataValue("sortOrder", 0);
            return;
          }

          if (/^\d+$/.test(trimmed)) {
            this.setDataValue("sortOrder", Number(trimmed));
            return;
          }
        }

        this.setDataValue("sortOrder", value);
      },

      validate: {
        notNull: {
          msg: "Sort order is required.",
        },

        isValidSortOrder(value) {
          if (value === null || value === undefined) {
            throw new Error("Sort order is required.");
          }

          const numericValue = Number(value);

          if (!Number.isFinite(numericValue)) {
            throw new Error(
              "Sort order must be a valid number."
            );
          }

          if (!Number.isInteger(numericValue)) {
            throw new Error(
              "Sort order must be a whole number."
            );
          }

          if (numericValue < MIN_SORT_ORDER) {
            throw new Error(
              "Sort order cannot be negative."
            );
          }

          if (numericValue > MAX_SORT_ORDER) {
            throw new Error(
              "Sort order cannot exceed 1,000."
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
    tableName: "ProductSpecifications",

    timestamps: true,

    indexes: [
      {
        name: "idx_product_specifications_product_id",
        fields: ["productId"],
      },

      {
        name: "idx_product_specifications_product_group",
        fields: ["productId", "group"],
      },

      {
        name: "idx_product_specifications_product_sort",
        fields: ["productId", "sortOrder"],
      },

      /*
       * Uniqueness for the (productId, group, key) triple
       * when `group IS NOT NULL`. NULL-group uniqueness is
       * enforced by the beforeCreate / beforeBulkCreate /
       * beforeUpdate hooks (see the header comment).
       */
      {
        name: "uq_product_specifications_product_group_key",
        unique: true,
        fields: ["productId", "group", "key"],
      },
    ],

    /* =======================================================
       HOOKS
    ======================================================= */
    hooks: {
      /* -----------------------------------------------------
         BEFORE VALIDATE
         Defense-in-depth for bulkCreate / Model.update
         paths that bypass instance setters.
      ----------------------------------------------------- */
      beforeValidate(spec) {
        /* PRODUCT ID */
        if (typeof spec.productId === "string") {
          spec.productId = spec.productId.trim().toLowerCase();
        }

        /* GROUP */
        if (typeof spec.group === "string") {
          const trimmed = spec.group.trim();
          spec.group = trimmed === "" ? null : trimmed;
        }

        /* KEY */
        if (typeof spec.key === "string") {
          const trimmed = spec.key.trim();
          spec.key = trimmed === "" ? null : trimmed;
        }

        /* VALUE */
        if (typeof spec.value === "string") {
          const trimmed = spec.value.trim();
          spec.value = trimmed === "" ? null : trimmed;
        }

        /* SORT ORDER */
        if (spec.sortOrder === null || spec.sortOrder === undefined) {
          spec.sortOrder = 0;
        } else if (typeof spec.sortOrder === "string") {
          const trimmed = spec.sortOrder.trim();
          if (trimmed === "") {
            spec.sortOrder = 0;
          } else if (/^\d+$/.test(trimmed)) {
            spec.sortOrder = Number(trimmed);
          }
        }
      },

      /* -----------------------------------------------------
         BEFORE CREATE
         Rejects duplicates that the DB unique index
         cannot catch (group IS NULL case) and produces a
         clean message for the non-null case (instead of
         the opaque ER_DUP_ENTRY error).
      ----------------------------------------------------- */
      async beforeCreate(spec, options) {
        const existing = await findExistingDuplicate(spec, {
          transaction: options?.transaction,
        });

        if (existing) {
          throw new Error(duplicateErrorMessage(spec));
        }
      },

      /* -----------------------------------------------------
         BEFORE BULK CREATE
         Rejects both in-batch duplicates and duplicates
         with existing DB rows.
      ----------------------------------------------------- */
      async beforeBulkCreate(specs, options) {
        if (!Array.isArray(specs) || specs.length === 0) {
          return;
        }

        /* In-batch duplicates */
        const seen = new Set();

        for (const spec of specs) {
          if (!spec.productId || !spec.key) continue;

          const key = buildDuplicateKey(spec);

          if (seen.has(key)) {
            throw new Error(duplicateErrorMessage(spec));
          }

          seen.add(key);
        }

        /* DB duplicates */
        for (const spec of specs) {
          if (!spec.productId || !spec.key) continue;

          const existing = await findExistingDuplicate(spec, {
            transaction: options?.transaction,
          });

          if (existing) {
            throw new Error(duplicateErrorMessage(spec));
          }
        }
      },

      /* -----------------------------------------------------
         BEFORE UPDATE
         Only re-check duplicates when one of the columns
         that participate in the unique key has changed.
      ----------------------------------------------------- */
      async beforeUpdate(spec, options) {
        const changed =
          spec.changed("productId") ||
          spec.changed("group") ||
          spec.changed("key");

        if (!changed) return;

        const existing = await findExistingDuplicate(spec, {
          transaction: options?.transaction,
          excludeId: spec.id,
        });

        if (existing) {
          throw new Error(duplicateErrorMessage(spec));
        }
      },
    },

    /* =======================================================
       MODEL-LEVEL VALIDATION
       -------------------------------------------------------
       Defense-in-depth. Field validators already cover
       these checks in the normal path; this block only
       helps when field validators are skipped
       (save({ validate: false }) + manual .validate()).
    ======================================================= */
    validate: {
      validateSpecification() {
        const productId = this.getDataValue("productId");
        const group = this.getDataValue("group");
        const key = this.getDataValue("key");
        const value = this.getDataValue("value");
        const sortOrder = this.getDataValue("sortOrder");

        /* PRODUCT ID */
        if (!productId) {
          throw new Error("Product ID is required.");
        }

        /* GROUP */
        if (group !== null && group !== undefined) {
          validateStringLength(group, {
            fieldName: "Specification group",
            min: GROUP_MIN_LENGTH,
            max: GROUP_MAX_LENGTH,
            required: false,
          });
        }

        /* KEY */
        validateStringLength(key, {
          fieldName: "Specification key",
          min: KEY_MIN_LENGTH,
          max: KEY_MAX_LENGTH,
          required: true,
        });

        /* VALUE */
        validateStringLength(value, {
          fieldName: "Specification value",
          min: VALUE_MIN_LENGTH,
          max: VALUE_MAX_LENGTH,
          required: true,
        });

        /* SORT ORDER */
        if (sortOrder === null || sortOrder === undefined) {
          throw new Error("Sort order is required.");
        }

        const numericSortOrder = Number(sortOrder);

        if (!Number.isFinite(numericSortOrder)) {
          throw new Error(
            "Sort order must be a valid number."
          );
        }

        if (!Number.isInteger(numericSortOrder)) {
          throw new Error(
            "Sort order must be a whole number."
          );
        }

        if (numericSortOrder < MIN_SORT_ORDER) {
          throw new Error("Sort order cannot be negative.");
        }

        if (numericSortOrder > MAX_SORT_ORDER) {
          throw new Error(
            "Sort order cannot exceed 1,000."
          );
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
   `module.exports = ProductSpecification` at the end to
   overwrite every constant export above it.)
========================================================= */

module.exports = ProductSpecification;

module.exports.GROUP_MIN_LENGTH = GROUP_MIN_LENGTH;
module.exports.GROUP_MAX_LENGTH = GROUP_MAX_LENGTH;
module.exports.KEY_MIN_LENGTH = KEY_MIN_LENGTH;
module.exports.KEY_MAX_LENGTH = KEY_MAX_LENGTH;
module.exports.VALUE_MIN_LENGTH = VALUE_MIN_LENGTH;
module.exports.VALUE_MAX_LENGTH = VALUE_MAX_LENGTH;
module.exports.MIN_SORT_ORDER = MIN_SORT_ORDER;
module.exports.MAX_SORT_ORDER = MAX_SORT_ORDER;
module.exports.UUID_V4_REGEX = UUID_V4_REGEX;