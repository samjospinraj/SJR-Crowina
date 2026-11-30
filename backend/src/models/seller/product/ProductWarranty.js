// "use strict";

// const { DataTypes } = require("sequelize");
// const { sequelize } = require("../../../config/db");

// /* =========================================================
//    CONSTANTS
// ========================================================= */

// const DURATION_MIN = 2;
// const DURATION_MAX = 80;

// const TYPE_MIN = 2;
// const TYPE_MAX = 80;

// const PROVIDER_MIN = 2;
// const PROVIDER_MAX = 180;

// const DESCRIPTION_MIN = 5;
// const DESCRIPTION_MAX = 5000;

// const CONDITIONS_MIN = 2;
// const CONDITIONS_MAX = 5000;

// const EXCLUSIONS_MIN = 2;
// const EXCLUSIONS_MAX = 5000;

// const SERVICE_CENTER_MIN = 2;
// const SERVICE_CENTER_MAX = 500;

// const UUID_V4_REGEX =
//   /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// /* =========================================================
//    HELPERS
// ========================================================= */

// /**
//  * Optional string:
//  * - null / undefined / "" / spaces => null
//  * - trims normal strings
//  * - leaves non-string values untouched so validators can
//  *   return a proper validation error
//  */
// function normalizeOptionalString(value) {
//   if (value === null || value === undefined) {
//     return null;
//   }

//   if (typeof value !== "string") {
//     return value;
//   }

//   const trimmed = value.trim();

//   return trimmed === "" ? null : trimmed;
// }

// /**
//  * Validate an optional string, collecting the error into
//  * `errors` rather than throwing. Returns true when the
//  * value is acceptable (or absent).
//  */
// function validateOptionalString(
//   value,
//   fieldName,
//   min,
//   max,
//   errors = null
// ) {
//   if (value === null || value === undefined) {
//     return true;
//   }

//   if (typeof value !== "string") {
//     const message = `${fieldName} must be a valid text value.`;
//     if (errors) errors.push({ field: fieldName, message });
//     else throw new Error(message);
//     return false;
//   }

//   const trimmed = value.trim();

//   if (trimmed === "") {
//     return true;
//   }

//   if (trimmed.length < min || trimmed.length > max) {
//     const message = `${fieldName} must be between ${min} and ${max} characters.`;
//     if (errors) errors.push({ field: fieldName, message });
//     else throw new Error(message);
//     return false;
//   }

//   return true;
// }

// /**
//  * Validate a required string, collecting the error into
//  * `errors` rather than throwing on the first failure.
//  * Returns true when the value is acceptable.
//  */
// function validateRequiredString(
//   value,
//   fieldName,
//   min,
//   max,
//   errors = null
// ) {
//   const pushError = (message) => {
//     if (errors) errors.push({ field: fieldName, message });
//     else throw new Error(message);
//   };

//   if (value === null || value === undefined) {
//     pushError(`${fieldName} is required.`);
//     return false;
//   }

//   if (typeof value !== "string") {
//     pushError(`${fieldName} must be a valid text value.`);
//     return false;
//   }

//   const trimmed = value.trim();

//   if (trimmed.length === 0) {
//     pushError(`${fieldName} cannot be empty.`);
//     return false;
//   }

//   if (trimmed.length < min || trimmed.length > max) {
//     pushError(
//       `${fieldName} must be between ${min} and ${max} characters.`
//     );
//     return false;
//   }

//   return true;
// }

// function isValidUuidV4(value) {
//   if (typeof value !== "string") {
//     return false;
//   }

//   return UUID_V4_REGEX.test(value);
// }

// /* =========================================================
//    PRODUCT WARRANTY

//    ✅ FIX
//    ---------------------------------------------------------
//    Removed the duplicate UNIQUE index declaration on
//    `productId`. It was declared BOTH:
//      • on the field via `unique: true`
//      • in `indexes` via
//          { unique: true, fields: ["productId"] }

//    Sequelize emitted two unique indexes for the same column.
//    Each `sync({ alter: true })` run added another, which
//    eventually exceeded MySQL's 64-index limit — the same
//    failure mode that broke `ProductCoupons`,
//    `ProductReward`, `ProductReturnPolicy`, and others.

//    The unique constraint is now enforced solely by
//    `unique: true` on the field.

//    ✅ ALSO IMPROVED
//    ---------------------------------------------------------
//    `beforeSave` now collects ALL missing required fields
//    when the warranty is available, instead of throwing on
//    the first one. Callers get a complete error list.
// ========================================================= */

// const ProductWarranty = sequelize.define(
//   "ProductWarranty",
//   {
//     /* =======================================================
//        ID *
//        UUID V4
//     ======================================================= */
//     id: {
//       type: DataTypes.UUID,
//       defaultValue: DataTypes.UUIDV4,
//       primaryKey: true,
//       allowNull: false,

//       validate: {
//         notNull: {
//           msg: "Warranty ID is required.",
//         },

//         isUUID: {
//           args: 4,
//           msg: "Warranty ID must be a valid UUID.",
//         },
//       },
//     },

//     /* =======================================================
//        PRODUCT ID *
//        ONE WARRANTY PER PRODUCT
//        UUID V4

//        UNIQUE via field-level `unique: true`
//     ======================================================= */
//     productId: {
//       type: DataTypes.UUID,
//       allowNull: false,
//       unique: true,

//       validate: {
//         notNull: {
//           msg: "Product ID is required.",
//         },

//         notEmpty: {
//           msg: "Product ID cannot be empty.",
//         },

//         isUUID: {
//           args: 4,
//           msg: "Product ID must be a valid UUID.",
//         },
//       },
//     },

//     /* =======================================================
//        AVAILABLE *
//        DEFAULT: false
//     ======================================================= */
//     available: {
//       type: DataTypes.BOOLEAN,
//       allowNull: false,
//       defaultValue: false,

//       validate: {
//         notNull: {
//           msg: "Warranty availability is required.",
//         },

//         isBoolean(value) {
//           if (typeof value !== "boolean") {
//             throw new Error(
//               "Warranty availability must be true or false."
//             );
//           }
//         },
//       },
//     },

//     /* =======================================================
//        DURATION
//        REQUIRED WHEN AVAILABLE = TRUE
//        MIN: 2
//        MAX: 80
//     ======================================================= */
//     duration: {
//       type: DataTypes.STRING(80),
//       allowNull: true,

//       comment: "Example: 1 Year, 6 Months",

//       validate: {
//         isValidDuration(value) {
//           validateOptionalString(
//             value,
//             "Warranty duration",
//             DURATION_MIN,
//             DURATION_MAX
//           );
//         },
//       },

//       set(value) {
//         this.setDataValue(
//           "duration",
//           normalizeOptionalString(value)
//         );
//       },
//     },

//     /* =======================================================
//        TYPE
//        REQUIRED WHEN AVAILABLE = TRUE
//        MIN: 2
//        MAX: 80
//     ======================================================= */
//     type: {
//       type: DataTypes.STRING(80),
//       allowNull: true,

//       comment:
//         "Example: Manufacturer / Seller / Extended",

//       validate: {
//         isValidType(value) {
//           validateOptionalString(
//             value,
//             "Warranty type",
//             TYPE_MIN,
//             TYPE_MAX
//           );
//         },
//       },

//       set(value) {
//         this.setDataValue(
//           "type",
//           normalizeOptionalString(value)
//         );
//       },
//     },

//     /* =======================================================
//        PROVIDER
//        REQUIRED WHEN AVAILABLE = TRUE
//        MIN: 2
//        MAX: 180
//     ======================================================= */
//     provider: {
//       type: DataTypes.STRING(180),
//       allowNull: true,

//       validate: {
//         isValidProvider(value) {
//           validateOptionalString(
//             value,
//             "Warranty provider",
//             PROVIDER_MIN,
//             PROVIDER_MAX
//           );
//         },
//       },

//       set(value) {
//         this.setDataValue(
//           "provider",
//           normalizeOptionalString(value)
//         );
//       },
//     },

//     /* =======================================================
//        DESCRIPTION
//        REQUIRED WHEN AVAILABLE = TRUE
//        MIN: 5
//        MAX: 5000
//     ======================================================= */
//     description: {
//       type: DataTypes.TEXT,
//       allowNull: true,

//       validate: {
//         isValidDescription(value) {
//           validateOptionalString(
//             value,
//             "Warranty description",
//             DESCRIPTION_MIN,
//             DESCRIPTION_MAX
//           );
//         },
//       },

//       set(value) {
//         this.setDataValue(
//           "description",
//           normalizeOptionalString(value)
//         );
//       },
//     },

//     /* =======================================================
//        CONDITIONS
//        REQUIRED WHEN AVAILABLE = TRUE
//        MIN: 2
//        MAX: 5000
//     ======================================================= */
//     conditions: {
//       type: DataTypes.TEXT,
//       allowNull: true,

//       validate: {
//         isValidConditions(value) {
//           validateOptionalString(
//             value,
//             "Warranty conditions",
//             CONDITIONS_MIN,
//             CONDITIONS_MAX
//           );
//         },
//       },

//       set(value) {
//         this.setDataValue(
//           "conditions",
//           normalizeOptionalString(value)
//         );
//       },
//     },

//     /* =======================================================
//        EXCLUSIONS
//        OPTIONAL
//        MIN: 2
//        MAX: 5000
//     ======================================================= */
//     exclusions: {
//       type: DataTypes.TEXT,
//       allowNull: true,

//       validate: {
//         isValidExclusions(value) {
//           validateOptionalString(
//             value,
//             "Warranty exclusions",
//             EXCLUSIONS_MIN,
//             EXCLUSIONS_MAX
//           );
//         },
//       },

//       set(value) {
//         this.setDataValue(
//           "exclusions",
//           normalizeOptionalString(value)
//         );
//       },
//     },

//     /* =======================================================
//        SERVICE CENTER
//        REQUIRED WHEN AVAILABLE = TRUE
//        MIN: 2
//        MAX: 500
//     ======================================================= */
//     serviceCenter: {
//       type: DataTypes.STRING(500),
//       allowNull: true,

//       validate: {
//         isValidServiceCenter(value) {
//           validateOptionalString(
//             value,
//             "Service center details",
//             SERVICE_CENTER_MIN,
//             SERVICE_CENTER_MAX
//           );
//         },
//       },

//       set(value) {
//         this.setDataValue(
//           "serviceCenter",
//           normalizeOptionalString(value)
//         );
//       },
//     },
//   },

//   /* =========================================================
//      MODEL OPTIONS
//   ========================================================= */
//   {
//     tableName: "ProductWarranties",

//     timestamps: true,

//     indexes: [
//       {
//         fields: ["available"],
//       },
//     ],

//     /* =======================================================
//        MODEL HOOKS
//     ======================================================= */
//     hooks: {
//       /* =====================================================
//          BEFORE VALIDATE
//       ===================================================== */
//       beforeValidate: (warranty) => {
//         /* -----------------------------------------------
//            PRODUCT ID
//         ------------------------------------------------ */
//         if (
//           warranty.productId !== null &&
//           warranty.productId !== undefined &&
//           typeof warranty.productId === "string"
//         ) {
//           warranty.productId = warranty.productId.trim();
//         }

//         /* -----------------------------------------------
//            NORMALIZE OPTIONAL STRINGS
//         ------------------------------------------------ */
//         if (warranty.duration !== undefined) {
//           warranty.duration = normalizeOptionalString(
//             warranty.duration
//           );
//         }

//         if (warranty.type !== undefined) {
//           warranty.type = normalizeOptionalString(
//             warranty.type
//           );
//         }

//         if (warranty.provider !== undefined) {
//           warranty.provider = normalizeOptionalString(
//             warranty.provider
//           );
//         }

//         if (warranty.description !== undefined) {
//           warranty.description = normalizeOptionalString(
//             warranty.description
//           );
//         }

//         if (warranty.conditions !== undefined) {
//           warranty.conditions = normalizeOptionalString(
//             warranty.conditions
//           );
//         }

//         if (warranty.exclusions !== undefined) {
//           warranty.exclusions = normalizeOptionalString(
//             warranty.exclusions
//           );
//         }

//         if (warranty.serviceCenter !== undefined) {
//           warranty.serviceCenter = normalizeOptionalString(
//             warranty.serviceCenter
//           );
//         }
//       },

//       /* =====================================================
//          BEFORE SAVE
//       ===================================================== */
//       beforeSave: (warranty) => {
//         /* -----------------------------------------------
//            PRODUCT ID
//         ------------------------------------------------ */
//         if (!isValidUuidV4(warranty.productId)) {
//           throw new Error(
//             "Product ID must be a valid UUID v4."
//           );
//         }

//         /* -----------------------------------------------
//            AVAILABLE
//         ------------------------------------------------ */
//         if (typeof warranty.available !== "boolean") {
//           throw new Error(
//             "Warranty availability must be true or false."
//           );
//         }

//         /* -----------------------------------------------
//            COLLECT ALL ERRORS
//            -------------------------------------------------
//            ✅ Previously this threw on the FIRST missing
//               field. Now it collects them so the caller sees
//               a complete error list.
//         ------------------------------------------------ */
//         const errors = [];

//         if (warranty.available === true) {
//           validateRequiredString(
//             warranty.duration,
//             "Warranty duration",
//             DURATION_MIN,
//             DURATION_MAX,
//             errors
//           );

//           validateRequiredString(
//             warranty.type,
//             "Warranty type",
//             TYPE_MIN,
//             TYPE_MAX,
//             errors
//           );

//           validateRequiredString(
//             warranty.provider,
//             "Warranty provider",
//             PROVIDER_MIN,
//             PROVIDER_MAX,
//             errors
//           );

//           validateRequiredString(
//             warranty.description,
//             "Warranty description",
//             DESCRIPTION_MIN,
//             DESCRIPTION_MAX,
//             errors
//           );

//           validateRequiredString(
//             warranty.conditions,
//             "Warranty conditions",
//             CONDITIONS_MIN,
//             CONDITIONS_MAX,
//             errors
//           );

//           validateRequiredString(
//             warranty.serviceCenter,
//             "Service center details",
//             SERVICE_CENTER_MIN,
//             SERVICE_CENTER_MAX,
//             errors
//           );
//         }

//         /* -----------------------------------------------
//            OPTIONAL EXCLUSIONS
//         ------------------------------------------------ */
//         if (
//           warranty.exclusions !== null &&
//           warranty.exclusions !== undefined
//         ) {
//           validateOptionalString(
//             warranty.exclusions,
//             "Warranty exclusions",
//             EXCLUSIONS_MIN,
//             EXCLUSIONS_MAX,
//             errors
//           );
//         }

//         if (errors.length > 0) {
//           const error = new Error(
//             "Warranty validation failed."
//           );

//           error.errors = errors;
//           throw error;
//         }
//       },
//     },
//   }
// );

// module.exports = ProductWarranty;


"use strict";

const { DataTypes } = require("sequelize");
const { sequelize } = require("../../../config/db");

/* =========================================================
   SJR CROWNIA — PRODUCT WARRANTY MODEL
   FILE:
   src/models/seller/product/ProductWarranty.js
========================================================= */

/* =========================================================
   CONSTANTS
========================================================= */

const DURATION_MIN = 2;
const DURATION_MAX = 80;

const TYPE_MIN = 2;
const TYPE_MAX = 80;

const PROVIDER_MIN = 2;
const PROVIDER_MAX = 180;

const DESCRIPTION_MIN = 5;
const DESCRIPTION_MAX = 5000;

const CONDITIONS_MIN = 2;
const CONDITIONS_MAX = 5000;

const EXCLUSIONS_MIN = 2;
const EXCLUSIONS_MAX = 5000;

const SERVICE_CENTER_MIN = 2;
const SERVICE_CENTER_MAX = 500;

/* =========================================================
   HELPERS
========================================================= */

/**
 * Optional string normalizer:
 *   null / undefined / "" / whitespace-only → null
 *   real strings → trimmed
 *   non-strings    → passthrough (so validators can flag type)
 */
function normalizeOptionalString(value) {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") return value;

  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

/**
 * Validate an optional string. Throws on format problems when
 * the value is present. Returns true when absent / acceptable.
 *
 * Used only inside FIELD validators (which throw).
 */
function validateOptionalString(value, fieldName, min, max) {
  if (value === null || value === undefined) return true;

  if (typeof value !== "string") {
    throw new Error(`${fieldName} must be a valid text value.`);
  }

  const trimmed = value.trim();
  if (trimmed === "") return true;

  if (trimmed.length < min || trimmed.length > max) {
    throw new Error(
      `${fieldName} must be between ${min} and ${max} characters.`
    );
  }

  return true;
}

/**
 * True if `value` is a non-null, non-empty (after trim) value.
 */
function isPresent(value) {
  return (
    value !== null &&
    value !== undefined &&
    String(value).trim() !== ""
  );
}

/**
 * Throws when `available === true` and `value` is missing.
 * Used inside MODEL-level validators (Sequelize aggregates
 * the errors into a ValidationError).
 */
function assertRequiredWhenAvailable(value, fieldName, available) {
  if (available !== true) return;
  if (isPresent(value)) return;

  throw new Error(
    `${fieldName} is required when the warranty is available.`
  );
}

/* =========================================================
   PRODUCT WARRANTY

   ✅ NOTES
   ---------------------------------------------------------
   • `unique: true` on `productId` enforces one warranty per
     product. The unique constraint is declared ONLY on the
     field (not duplicated inside `indexes`) — the previous
     duplicate caused MySQL to accumulate indexes and hit
     the 64-index ceiling on repeated `sync({ alter: true })`.

   • Cross-field rule "available === true ⇒ required fields"
     now lives in a MODEL-level `validate()`. That means it
     runs on ALL validation-enabled write paths:
        instance.save()              ✅
        instance.create()            ✅
        Model.bulkCreate()           ✅  (default, no individualHooks)
        Model.update({validate:true}) ✅
     `beforeSave` (per-instance only) is no longer used for
     this rule — it silently skipped default bulk writes.

   • `Model.update(...)` without `{ validate: true }` will
     skip validation entirely (Sequelize-wide limitation).
     Services toggling `available` via update must pass
     `{ validate: true }`.
========================================================= */

const ProductWarranty = sequelize.define(
  "ProductWarranty",
  {
    /* =======================================================
       ID *
    ======================================================= */
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,

      validate: {
        notNull: { msg: "Warranty ID is required." },
        isUUID: {
          args: 4,
          msg: "Warranty ID must be a valid UUID.",
        },
      },
    },

    /* =======================================================
       PRODUCT ID *
       ONE WARRANTY PER PRODUCT
       ✅ FK to Products — cascade on delete so warranties
          never outlive their product.
       ⚠️ Adjust `references.model` if your Product model
          uses a custom `tableName` (e.g. "products").
    ======================================================= */
    productId: {
      type: DataTypes.UUID,
      allowNull: false,
      unique: true,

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

      /* ✅ Normalize on EVERY path (including bulkCreate,
            which skips `beforeValidate`). */
      set(value) {
        this.setDataValue(
          "productId",
          typeof value === "string" ? value.trim() : value
        );
      },
    },

    /* =======================================================
       AVAILABLE *
       DEFAULT: false
    ======================================================= */
    available: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,

      validate: {
        notNull: { msg: "Warranty availability is required." },

        isBoolean(value) {
          if (typeof value !== "boolean") {
            throw new Error(
              "Warranty availability must be true or false."
            );
          }
        },
      },
    },

    /* =======================================================
       DURATION
       REQUIRED WHEN AVAILABLE = TRUE
    ======================================================= */
    duration: {
      type: DataTypes.STRING(DURATION_MAX),
      allowNull: true,
      comment: "Example: 1 Year, 6 Months",

      validate: {
        isValidDuration(value) {
          validateOptionalString(
            value,
            "Warranty duration",
            DURATION_MIN,
            DURATION_MAX
          );
        },
      },

      set(value) {
        this.setDataValue(
          "duration",
          normalizeOptionalString(value)
        );
      },
    },

    /* =======================================================
       TYPE
       REQUIRED WHEN AVAILABLE = TRUE
    ======================================================= */
    type: {
      type: DataTypes.STRING(TYPE_MAX),
      allowNull: true,
      comment: "Example: Manufacturer / Seller / Extended",

      validate: {
        isValidType(value) {
          validateOptionalString(
            value,
            "Warranty type",
            TYPE_MIN,
            TYPE_MAX
          );
        },
      },

      set(value) {
        this.setDataValue(
          "type",
          normalizeOptionalString(value)
        );
      },
    },

    /* =======================================================
       PROVIDER
       REQUIRED WHEN AVAILABLE = TRUE
    ======================================================= */
    provider: {
      type: DataTypes.STRING(PROVIDER_MAX),
      allowNull: true,

      validate: {
        isValidProvider(value) {
          validateOptionalString(
            value,
            "Warranty provider",
            PROVIDER_MIN,
            PROVIDER_MAX
          );
        },
      },

      set(value) {
        this.setDataValue(
          "provider",
          normalizeOptionalString(value)
        );
      },
    },

    /* =======================================================
       DESCRIPTION
       REQUIRED WHEN AVAILABLE = TRUE
    ======================================================= */
    description: {
      type: DataTypes.TEXT,
      allowNull: true,

      validate: {
        isValidDescription(value) {
          validateOptionalString(
            value,
            "Warranty description",
            DESCRIPTION_MIN,
            DESCRIPTION_MAX
          );
        },
      },

      set(value) {
        this.setDataValue(
          "description",
          normalizeOptionalString(value)
        );
      },
    },

    /* =======================================================
       CONDITIONS
       REQUIRED WHEN AVAILABLE = TRUE
    ======================================================= */
    conditions: {
      type: DataTypes.TEXT,
      allowNull: true,

      validate: {
        isValidConditions(value) {
          validateOptionalString(
            value,
            "Warranty conditions",
            CONDITIONS_MIN,
            CONDITIONS_MAX
          );
        },
      },

      set(value) {
        this.setDataValue(
          "conditions",
          normalizeOptionalString(value)
        );
      },
    },

    /* =======================================================
       EXCLUSIONS
       OPTIONAL (never required, even when available)
    ======================================================= */
    exclusions: {
      type: DataTypes.TEXT,
      allowNull: true,

      validate: {
        isValidExclusions(value) {
          validateOptionalString(
            value,
            "Warranty exclusions",
            EXCLUSIONS_MIN,
            EXCLUSIONS_MAX
          );
        },
      },

      set(value) {
        this.setDataValue(
          "exclusions",
          normalizeOptionalString(value)
        );
      },
    },

    /* =======================================================
       SERVICE CENTER
       REQUIRED WHEN AVAILABLE = TRUE
    ======================================================= */
    serviceCenter: {
      type: DataTypes.STRING(SERVICE_CENTER_MAX),
      allowNull: true,

      validate: {
        isValidServiceCenter(value) {
          validateOptionalString(
            value,
            "Service center details",
            SERVICE_CENTER_MIN,
            SERVICE_CENTER_MAX
          );
        },
      },

      set(value) {
        this.setDataValue(
          "serviceCenter",
          normalizeOptionalString(value)
        );
      },
    },
  },

  /* =========================================================
     MODEL OPTIONS
  ========================================================= */
  {
    tableName: "ProductWarranties",

    timestamps: true,

    indexes: [
      {
        fields: ["available"],
      },
    ],

    /* =======================================================
       MODEL-LEVEL VALIDATION
       -------------------------------------------------------
       Runs on every validation-enabled path, including
       default `Model.bulkCreate()` (which skips per-instance
       `beforeValidate` / `beforeSave` hooks).

       Each named validator checks ONE field so Sequelize
       aggregates ALL errors into a single ValidationError.
       Field format checks stay on the field-level validators
       above — no duplication.
    ======================================================= */
    validate: {
      checkDurationWhenAvailable() {
        assertRequiredWhenAvailable(
          this.duration,
          "Warranty duration",
          this.available
        );
      },

      checkTypeWhenAvailable() {
        assertRequiredWhenAvailable(
          this.type,
          "Warranty type",
          this.available
        );
      },

      checkProviderWhenAvailable() {
        assertRequiredWhenAvailable(
          this.provider,
          "Warranty provider",
          this.available
        );
      },

      checkDescriptionWhenAvailable() {
        assertRequiredWhenAvailable(
          this.description,
          "Warranty description",
          this.available
        );
      },

      checkConditionsWhenAvailable() {
        assertRequiredWhenAvailable(
          this.conditions,
          "Warranty conditions",
          this.available
        );
      },

      checkServiceCenterWhenAvailable() {
        assertRequiredWhenAvailable(
          this.serviceCenter,
          "Service center details",
          this.available
        );
      },
    },

    /* =======================================================
       HOOKS
       -------------------------------------------------------
       `beforeValidate` is per-instance; setters already
       normalize, so this is defence-in-depth. It is skipped
       for default `bulkCreate`, which is fine because the
       setters handle normalization and the model-level
       validators handle the cross-field invariant.
    ======================================================= */
    hooks: {
      beforeValidate: (warranty) => {
        /* productId — defensive trim */
        if (
          warranty.productId !== null &&
          warranty.productId !== undefined &&
          typeof warranty.productId === "string"
        ) {
          warranty.productId = warranty.productId.trim();
        }

        /* Optional strings — defensive normalize */
        if (warranty.duration !== undefined) {
          warranty.duration = normalizeOptionalString(warranty.duration);
        }
        if (warranty.type !== undefined) {
          warranty.type = normalizeOptionalString(warranty.type);
        }
        if (warranty.provider !== undefined) {
          warranty.provider = normalizeOptionalString(warranty.provider);
        }
        if (warranty.description !== undefined) {
          warranty.description = normalizeOptionalString(warranty.description);
        }
        if (warranty.conditions !== undefined) {
          warranty.conditions = normalizeOptionalString(warranty.conditions);
        }
        if (warranty.exclusions !== undefined) {
          warranty.exclusions = normalizeOptionalString(warranty.exclusions);
        }
        if (warranty.serviceCenter !== undefined) {
          warranty.serviceCenter = normalizeOptionalString(
            warranty.serviceCenter
          );
        }
      },
    },
  }
);

/* =========================================================
   ASSOCIATIONS
   ---------------------------------------------------------
   ✅ Idempotent — skips if the link already exists,
      so a duplicate declaration in Product.js / index.js
      will NOT crash boot with "unique aliases" errors.
   ✅ hasOne (not hasMany) because one warranty per product.
========================================================= */

ProductWarranty.associate = (models) => {
  if (!models || !models.Product) return;

  /* ---------- belongsTo Product (our side) ---------- */
  const alreadyLinkedToProduct = Object.values(
    ProductWarranty.associations || {}
  ).some((assoc) => assoc.target === models.Product);

  if (!alreadyLinkedToProduct) {
    ProductWarranty.belongsTo(models.Product, {
      foreignKey: "productId",
      as: "product",
      onUpdate: "CASCADE",
      onDelete: "CASCADE",
    });
  }

  /* ---------- hasOne ProductWarranty (Product side) ---------- */
  if (
    !models.Product.associations ||
    !models.Product.associations.warranty
  ) {
    models.Product.hasOne(ProductWarranty, {
      foreignKey: "productId",
      as: "warranty",
      onUpdate: "CASCADE",
      onDelete: "CASCADE",
    });
  }
};

module.exports = ProductWarranty;