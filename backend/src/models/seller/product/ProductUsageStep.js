"use strict";

const { DataTypes } = require("sequelize");
const { sequelize } = require("../../../config/db");

/* =========================================================
   SJR CROWNIA — PRODUCT USAGE STEP MODEL
   FILE:
   src/models/seller/product/ProductUsageStep.js
========================================================= */

/* =========================================================
   CONSTANTS
========================================================= */

const STEP_NUMBER_MIN = 1;
const STEP_NUMBER_MAX = 100;

const TITLE_MIN_LENGTH = 2;
const TITLE_MAX_LENGTH = 150;

const DESCRIPTION_MIN_LENGTH = 5;
const DESCRIPTION_MAX_LENGTH = 5000;

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/* =========================================================
   HELPERS
========================================================= */

function normalizeRequiredString(value) {
  if (value === null || value === undefined) return value;
  if (typeof value !== "string") return value;
  return value.trim();
}

function validateRequiredString(value, { fieldName, min, max }) {
  if (value === null || value === undefined) {
    throw new Error(`${fieldName} is required.`);
  }
  if (typeof value !== "string") {
    throw new Error(`${fieldName} must be a string.`);
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    throw new Error(`${fieldName} is required.`);
  }
  if (trimmed.length < min || trimmed.length > max) {
    throw new Error(
      `${fieldName} must be between ${min.toLocaleString()} and ${max.toLocaleString()} characters.`
    );
  }
}

function validateInteger(value, { fieldName, min, max }) {
  if (value === null || value === undefined) {
    throw new Error(`${fieldName} is required.`);
  }
  // Reject empty strings early so Number("") === 0 does not
  // produce a misleading "must be at least N" message.
  if (typeof value === "string" && value.trim() === "") {
    throw new Error(`${fieldName} is required.`);
  }
  const numericValue = Number(value);
  if (!Number.isFinite(numericValue)) {
    throw new Error(`${fieldName} must be a valid number.`);
  }
  if (!Number.isInteger(numericValue)) {
    throw new Error(`${fieldName} must be a whole number.`);
  }
  if (numericValue < min) {
    throw new Error(`${fieldName} must be at least ${min}.`);
  }
  if (numericValue > max) {
    throw new Error(`${fieldName} cannot exceed ${max}.`);
  }
}

function looksLikeUuid(value) {
  return typeof value === "string" && UUID_REGEX.test(value.trim());
}

/* =========================================================
   MODEL
========================================================= */

const ProductUsageStep = sequelize.define(
  "ProductUsageStep",
  {
    /* =======================================================
       ID *
    ======================================================= */
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      allowNull: false,
      primaryKey: true,

      validate: {
        notNull: { msg: "Usage step ID is required." },
        isUUID: {
          args: 4,
          msg: "Usage step ID must be a valid UUID.",
        },
      },
    },

    /* =======================================================
       PRODUCT ID *
       ✅ FK reference to Products.
       NOTE: `model` must match the target table name. If
       your Product model uses a different `tableName`
       (e.g. "products", "seller_products", …) update it here
       and in the `associate()` block below.
    ======================================================= */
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
        isUUID: {
          args: 4,
          msg: "Product ID must be a valid UUID.",
        },
      },
    },

    /* =======================================================
       STEP NUMBER *
       REQUIRED
       MIN: 1
       MAX: 100
       UNIQUE PER PRODUCT
    ======================================================= */
    stepNumber: {
      type: DataTypes.INTEGER,
      allowNull: false,

      validate: {
        notNull: { msg: "Step number is required." },

        isValidStepNumber(value) {
          validateInteger(value, {
            fieldName: "Step number",
            min: STEP_NUMBER_MIN,
            max: STEP_NUMBER_MAX,
          });
        },
      },
    },

    /* =======================================================
       TITLE *
    ======================================================= */
    title: {
      type: DataTypes.STRING(TITLE_MAX_LENGTH),
      allowNull: false,

      set(value) {
        this.setDataValue("title", normalizeRequiredString(value));
      },

      validate: {
        notNull: { msg: "Step title is required." },

        isValidTitle(value) {
          validateRequiredString(value, {
            fieldName: "Step title",
            min: TITLE_MIN_LENGTH,
            max: TITLE_MAX_LENGTH,
          });
        },
      },
    },

    /* =======================================================
       DESCRIPTION *
    ======================================================= */
    description: {
      type: DataTypes.TEXT,
      allowNull: false,

      set(value) {
        this.setDataValue("description", normalizeRequiredString(value));
      },

      validate: {
        notNull: { msg: "Step description is required." },

        isValidDescription(value) {
          validateRequiredString(value, {
            fieldName: "Step description",
            min: DESCRIPTION_MIN_LENGTH,
            max: DESCRIPTION_MAX_LENGTH,
          });
        },
      },
    },
  },

  /* =========================================================
     MODEL OPTIONS
  ========================================================= */
  {
    tableName: "ProductUsageSteps",

    timestamps: true,

    indexes: [
      {
        name: "product_usage_steps_product_id",
        fields: ["productId"],
      },
      {
        name: "product_usage_steps_product_id_step_number",
        unique: true,
        fields: ["productId", "stepNumber"],
      },
    ],

    validate: {
      validateUsageStep() {
        const productId = this.getDataValue("productId");
        const stepNumber = this.getDataValue("stepNumber");
        const title = this.getDataValue("title");
        const description = this.getDataValue("description");

        if (!productId) {
          throw new Error("Product ID is required.");
        }

        validateInteger(stepNumber, {
          fieldName: "Step number",
          min: STEP_NUMBER_MIN,
          max: STEP_NUMBER_MAX,
        });

        validateRequiredString(title, {
          fieldName: "Step title",
          min: TITLE_MIN_LENGTH,
          max: TITLE_MAX_LENGTH,
        });

        validateRequiredString(description, {
          fieldName: "Step description",
          min: DESCRIPTION_MIN_LENGTH,
          max: DESCRIPTION_MAX_LENGTH,
        });
      },
    },
  }
);

/* =========================================================
   HELPER (needs the model, so declared after it)
   ---------------------------------------------------------
   Returns MAX(stepNumber) + 1 for a given product.
   ⚠️ Concurrency note:
     Two simultaneous single creates on the SAME product can
     both compute the same "next" number. The unique index
     `(productId, stepNumber)` will reject the loser with a
     duplicate-key error — surface that to the caller as a
     retryable 409 in the service layer, or wrap the create
     in a `transaction` + `SELECT ... FOR UPDATE` on the
     parent product row for guaranteed serialization.
========================================================= */

async function getNextAvailableStepNumber(productId, transaction) {
  const max = await ProductUsageStep.max("stepNumber", {
    where: { productId },
    transaction,
  });
  return (Number.isFinite(max) ? max : 0) + 1;
}

/* =========================================================
   ✅ BEFORE BULK CREATE
   ---------------------------------------------------------
   Auto-assigns stepNumber per row when the incoming item
   does not provide one.

   ✅ Collision-safe:
     - Collects all explicitly provided stepNumbers first.
     - Then walks from the lowest available integer and skips
       any number already used in this batch.
     - This prevents duplicates like [{stepNumber: 2}, {}]
       both receiving 2.

   NOTE: Fires on every bulkCreate. If the caller passes
         `individualHooks: true`, `beforeValidate` (below)
         will still run per-instance but will short-circuit
         because stepNumber is already set here.
========================================================= */

ProductUsageStep.addHook("beforeBulkCreate", (instances) => {
  if (!Array.isArray(instances) || instances.length === 0) return;

  const used = new Set();

  // 1) Reserve all explicitly provided step numbers.
  instances.forEach((instance) => {
    const value = instance.getDataValue("stepNumber");
    if (value !== undefined && value !== null && value !== "") {
      const numeric = Number(value);
      if (Number.isFinite(numeric)) used.add(numeric);
    }
  });

  // 2) Assign the lowest free number to every missing row.
  let candidate = STEP_NUMBER_MIN;

  instances.forEach((instance) => {
    const value = instance.getDataValue("stepNumber");

    if (value === undefined || value === null || value === "") {
      while (used.has(candidate)) {
        candidate += 1;
      }

      if (candidate > STEP_NUMBER_MAX) {
        throw new Error(
          `Cannot auto-assign step number: maximum of ${STEP_NUMBER_MAX} steps per product reached.`
        );
      }

      instance.setDataValue("stepNumber", candidate);
      used.add(candidate);
      candidate += 1;
    }
  });
});

/* =========================================================
   ✅ BEFORE VALIDATE
   ---------------------------------------------------------
   - Normalizes strings (defensive; setters already do this).
   - Auto-fills stepNumber for SINGLE-instance creates only,
     using MAX(stepNumber) + 1 for the given product.
     Bulk creates are handled by `beforeBulkCreate` above, so
     this hook never runs for them (Sequelize passes
     `hooks: false` to per-instance validation when
     `individualHooks: false`). If it *does* run (because the
     caller passed `individualHooks: true`), stepNumber is
     already set → short-circuits without a DB query.
   - Skips when `isNewRecord === false` (updates).
========================================================= */

ProductUsageStep.addHook("beforeValidate", async (usageStep, options = {}) => {
  /* Normalize title */
  const title = usageStep.getDataValue("title");
  if (typeof title === "string") {
    usageStep.setDataValue("title", title.trim());
  }

  /* Normalize description */
  const description = usageStep.getDataValue("description");
  if (typeof description === "string") {
    usageStep.setDataValue("description", description.trim());
  }

  /* Auto-fill stepNumber — creates only. */
  if (!usageStep.isNewRecord) return;

  const stepNumber = usageStep.getDataValue("stepNumber");
  if (stepNumber !== undefined && stepNumber !== null && stepNumber !== "") {
    return;
  }

  const productId = usageStep.getDataValue("productId");
  if (!looksLikeUuid(productId)) {
    // Let the `isUUID` validator produce the proper message.
    return;
  }

  const next = await getNextAvailableStepNumber(productId, options.transaction);

  if (next > STEP_NUMBER_MAX) {
    throw new Error(
      `Cannot auto-assign step number: maximum of ${STEP_NUMBER_MAX} steps per product reached.`
    );
  }

  usageStep.setDataValue("stepNumber", next);
});

/* =========================================================
   ASSOCIATIONS
   ---------------------------------------------------------
   ✅ Idempotent — will not crash if the link is already
      declared elsewhere (e.g. Product.js, index.js).

   ✅ Uses unique aliases:
        ProductUsageStep.belongsTo(Product, { as: "usageStepProduct" })
        Product.hasMany(ProductUsageStep,   { as: "usageSteps" })

   If you *want* the old `as: "product"` alias, first remove
   the duplicate declaration that is currently colliding:
       grep -rn "as:\\s*[\"']product[\"']" src/models
========================================================= */

ProductUsageStep.associate = (models) => {
  if (!models || !models.Product) return;

  /* ---------- belongsTo (our side) ---------- */
  const alreadyLinkedToProduct = Object.values(
    ProductUsageStep.associations || {}
  ).some((assoc) => assoc.target === models.Product);

  if (!alreadyLinkedToProduct) {
    ProductUsageStep.belongsTo(models.Product, {
      foreignKey: "productId",
      as: "usageStepProduct", // ✅ unique alias — never clashes with "product"
      onUpdate: "CASCADE",
      onDelete: "CASCADE",
    });
  }

  /* ---------- hasMany (reverse side) ---------- */
  if (!models.Product.associations ||
      !models.Product.associations.usageSteps) {
    models.Product.hasMany(ProductUsageStep, {
      foreignKey: "productId",
      as: "usageSteps",
      onUpdate: "CASCADE",
      onDelete: "CASCADE",
    });
  }
};

module.exports = ProductUsageStep;