"use strict";

const { DataTypes } = require("sequelize");
const { sequelize } = require("../../../config/db");

/*
=========================================================
SJR CROWNIA — PRODUCT COMPLIANCE MODEL
FILE:
src/models/seller/product/ProductCompliance.js

RULES
---------------------------------------------------------
* = REQUIRED

Required:
- id
- productId

Optional:
- certifications
- bis
- isi
- ce
- rohs
- fssai
- countryOfOrigin
- manufacturer
- importer
- license
- regulatoryInformation
- safetyInformation

Automatic validation:
- Required validation
- UUID v4 validation
- Min / max length
- Empty optional strings => null
- String trimming
- Certification array validation
- Certification object validation
- Maximum 20 certifications
- Duplicate certification prevention
- Empty certifications array normalized to null

REVISION NOTES
---------------------------------------------------------
* FIXED: `id` normalization on new records now unsets the
  attribute (→ undefined) so Sequelize's `defaultValue:
  DataTypes.UUIDV4` actually fires. Previously it set
  null → null (a no-op) and validation failed for the
  explicit-null case.
* FIXED: `productId` is now validated as UUID v4 in the
  beforeValidate hook via the (previously unused)
  `normalizeUUIDV4` helper — malformed UUIDs fail early
  with a clear message instead of leaking through.
* FIXED: empty `certifications: []` is now normalized to
  `null`, matching the behavior of `tags` / `images` /
  `metaKeywords` in the sibling Product model.
* USED: `trimString` helper is now actually used inside
  `normalizeCertification` (was dead code).
=========================================================
*/

/* =========================================================
   CONSTANTS
========================================================= */

const MAX_CERTIFICATIONS = 20;

const CERTIFICATION_NAME_MIN = 2;
const CERTIFICATION_NAME_MAX = 120;

const CERTIFICATION_NUMBER_MIN = 2;
const CERTIFICATION_NUMBER_MAX = 120;

/* UUID v4 pattern (single source of truth) */
const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/* =========================================================
   HELPERS
========================================================= */

/**
 * Convert empty strings to null.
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

/**
 * Trim string value. Non-strings are returned unchanged.
 */
function trimString(value) {
  if (typeof value !== "string") {
    return value;
  }

  return value.trim();
}

/**
 * Normalize UUID v4 to lowercase.
 *
 * Returns null for null/undefined/empty.
 * Throws for malformed values.
 */
function normalizeUUIDV4(value, fieldName) {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  const normalized = String(value).trim().toLowerCase();

  if (!UUID_V4_REGEX.test(normalized)) {
    throw new Error(`${fieldName} must be a valid UUID v4.`);
  }

  return normalized;
}

/* =========================================================
   CERTIFICATION NORMALIZATION
========================================================= */

/**
 * Normalize a single certification object.
 *
 * Only `name` and `number` keys are preserved — all other
 * keys are stripped to prevent data pollution.
 */
function normalizeCertification(certification) {
  if (
    !certification ||
    typeof certification !== "object" ||
    Array.isArray(certification)
  ) {
    return certification;
  }

  return {
    name: trimString(certification.name),
    number: trimString(certification.number),
  };
}

/* =========================================================
   MODEL
========================================================= */

const ProductCompliance = sequelize.define(
  "ProductCompliance",

  {
    /* =====================================================
       ID *
       UUID v4
    ===================================================== */

    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,

      validate: {
        notNull: {
          msg: "Compliance ID is required.",
        },

        isUUID: {
          args: 4,
          msg: "Compliance ID must be a valid UUID v4.",
        },
      },
    },

    /* =====================================================
       PRODUCT ID *
       ONE COMPLIANCE RECORD PER PRODUCT

       UUID v4
       UNIQUE
    ===================================================== */

    productId: {
      type: DataTypes.UUID,
      allowNull: false,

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
       CERTIFICATIONS
       OPTIONAL

       Maximum: 20 certifications

       Each certification:
       {
         name: string,
         number: string
       }

       name:   MIN 2, MAX 120
       number: MIN 2, MAX 120
    ===================================================== */

    certifications: {
      type: DataTypes.JSON,
      allowNull: true,
      defaultValue: null,

      set(value) {
        if (
          value === null ||
          value === undefined ||
          value === ""
        ) {
          this.setDataValue("certifications", null);
          return;
        }

        if (Array.isArray(value)) {
          /*
           * Guard array length BEFORE normalizing to avoid
           * wasted work on obviously invalid payloads.
           */
          if (value.length > MAX_CERTIFICATIONS) {
            throw new Error(
              `Maximum ${MAX_CERTIFICATIONS} certifications are allowed.`
            );
          }

          const normalized = value.map(normalizeCertification);

          /*
           * Empty array → null for consistency with
           * Product.tags / Product.images.
           */
          this.setDataValue(
            "certifications",
            normalized.length > 0 ? normalized : null
          );
          return;
        }

        this.setDataValue("certifications", value);
      },

      validate: {
        isValidCertifications(value) {
          /* NULL / undefined = valid */
          if (value === null || value === undefined) {
            return;
          }

          if (!Array.isArray(value)) {
            throw new Error("Certifications must be an array.");
          }

          if (value.length > MAX_CERTIFICATIONS) {
            throw new Error(
              `Maximum ${MAX_CERTIFICATIONS} certifications are allowed.`
            );
          }

          const seenNames = new Map(); // lowercase name -> index

          for (let index = 0; index < value.length; index += 1) {
            const certification = value[index];
            const position = index + 1;

            if (
              !certification ||
              typeof certification !== "object" ||
              Array.isArray(certification)
            ) {
              throw new Error(
                `Certification ${position} must be an object.`
              );
            }

            /* -------------------------------------------------
               Reject unexpected keys
            ------------------------------------------------- */

            for (const key of Object.keys(certification)) {
              if (key !== "name" && key !== "number") {
                throw new Error(
                  `Certification ${position} contains unsupported field "${key}".`
                );
              }
            }

            /* -------------------------------------------------
               name
            ------------------------------------------------- */

            if (typeof certification.name !== "string") {
              throw new Error(
                `Certification ${position} name is required.`
              );
            }

            const name = certification.name.trim();

            if (
              name.length < CERTIFICATION_NAME_MIN ||
              name.length > CERTIFICATION_NAME_MAX
            ) {
              throw new Error(
                `Certification ${position} name must be between ${CERTIFICATION_NAME_MIN} and ${CERTIFICATION_NAME_MAX} characters.`
              );
            }

            /* -------------------------------------------------
               number
            ------------------------------------------------- */

            if (typeof certification.number !== "string") {
              throw new Error(
                `Certification ${position} number is required.`
              );
            }

            const number = certification.number.trim();

            if (
              number.length < CERTIFICATION_NUMBER_MIN ||
              number.length > CERTIFICATION_NUMBER_MAX
            ) {
              throw new Error(
                `Certification ${position} number must be between ${CERTIFICATION_NUMBER_MIN} and ${CERTIFICATION_NUMBER_MAX} characters.`
              );
            }

            /* -------------------------------------------------
               Duplicate name (case-insensitive)
            ------------------------------------------------- */

            const duplicateKey = name.toLowerCase();

            if (seenNames.has(duplicateKey)) {
              const originalPosition = seenNames.get(duplicateKey);

              throw new Error(
                `Duplicate certification "${name}" at position ${position} (already provided at position ${originalPosition}).`
              );
            }

            seenNames.set(duplicateKey, position);
          }
        },
      },
    },

    /* =====================================================
       BIS — OPTIONAL — MIN 2, MAX 120
    ===================================================== */

    bis: {
      type: DataTypes.STRING(120),
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue("bis", emptyToNull(value));
      },

      validate: {
        len: {
          args: [2, 120],
          msg: "BIS number must be between 2 and 120 characters.",
        },
      },
    },

    /* =====================================================
       ISI — OPTIONAL — MIN 2, MAX 120
    ===================================================== */

    isi: {
      type: DataTypes.STRING(120),
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue("isi", emptyToNull(value));
      },

      validate: {
        len: {
          args: [2, 120],
          msg: "ISI number must be between 2 and 120 characters.",
        },
      },
    },

    /* =====================================================
       CE — OPTIONAL — MIN 2, MAX 120
    ===================================================== */

    ce: {
      type: DataTypes.STRING(120),
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue("ce", emptyToNull(value));
      },

      validate: {
        len: {
          args: [2, 120],
          msg: "CE number must be between 2 and 120 characters.",
        },
      },
    },

    /* =====================================================
       RoHS — OPTIONAL — MIN 2, MAX 120
    ===================================================== */

    rohs: {
      type: DataTypes.STRING(120),
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue("rohs", emptyToNull(value));
      },

      validate: {
        len: {
          args: [2, 120],
          msg: "RoHS number must be between 2 and 120 characters.",
        },
      },
    },

    /* =====================================================
       FSSAI — OPTIONAL — MIN 2, MAX 120
    ===================================================== */

    fssai: {
      type: DataTypes.STRING(120),
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue("fssai", emptyToNull(value));
      },

      validate: {
        len: {
          args: [2, 120],
          msg: "FSSAI number must be between 2 and 120 characters.",
        },
      },
    },

    /* =====================================================
       COUNTRY OF ORIGIN — OPTIONAL — MIN 2, MAX 100
    ===================================================== */

    countryOfOrigin: {
      type: DataTypes.STRING(100),
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue("countryOfOrigin", emptyToNull(value));
      },

      validate: {
        len: {
          args: [2, 100],
          msg:
            "Country of origin must be between 2 and 100 characters.",
        },
      },
    },

    /* =====================================================
       MANUFACTURER — OPTIONAL — MIN 2, MAX 180
    ===================================================== */

    manufacturer: {
      type: DataTypes.STRING(180),
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue("manufacturer", emptyToNull(value));
      },

      validate: {
        len: {
          args: [2, 180],
          msg: "Manufacturer must be between 2 and 180 characters.",
        },
      },
    },

    /* =====================================================
       IMPORTER — OPTIONAL — MIN 2, MAX 180
    ===================================================== */

    importer: {
      type: DataTypes.STRING(180),
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue("importer", emptyToNull(value));
      },

      validate: {
        len: {
          args: [2, 180],
          msg: "Importer must be between 2 and 180 characters.",
        },
      },
    },

    /* =====================================================
       LICENSE — OPTIONAL — MIN 2, MAX 120
    ===================================================== */

    license: {
      type: DataTypes.STRING(120),
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue("license", emptyToNull(value));
      },

      validate: {
        len: {
          args: [2, 120],
          msg: "License must be between 2 and 120 characters.",
        },
      },
    },

    /* =====================================================
       REGULATORY INFORMATION — OPTIONAL — MIN 2, MAX 5,000
    ===================================================== */

    regulatoryInformation: {
      type: DataTypes.TEXT,
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue(
          "regulatoryInformation",
          emptyToNull(value)
        );
      },

      validate: {
        len: {
          args: [2, 5000],
          msg:
            "Regulatory information must be between 2 and 5,000 characters.",
        },
      },
    },

    /* =====================================================
       SAFETY INFORMATION — OPTIONAL — MIN 2, MAX 5,000
    ===================================================== */

    safetyInformation: {
      type: DataTypes.TEXT,
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue("safetyInformation", emptyToNull(value));
      },

      validate: {
        len: {
          args: [2, 5000],
          msg:
            "Safety information must be between 2 and 5,000 characters.",
        },
      },
    },
  },

  /* =======================================================
     MODEL OPTIONS
  ======================================================= */

  {
    tableName: "ProductCompliances",

    timestamps: true,

    /*
     * Unique constraint is declared ONLY via the table-level
     * index below. Do NOT also set `unique: true` on the
     * column — that would create a duplicate constraint.
     */

    indexes: [
      {
        name: "uq_product_compliances_product_id",
        unique: true,
        fields: ["productId"],
      },
    ],
  }
);

/* =========================================================
   BEFORE VALIDATE HOOK
   ---------------------------------------------------------
   Normalizes:
     • id (lowercase; empty → undefined on new records so
           defaultValue fires)
     • productId (lowercase + validated as UUID v4)
     • optional string fields (empty → null)
     • certifications (trim name/number, strip unknown keys,
           empty array → null)
========================================================= */

ProductCompliance.addHook("beforeValidate", (compliance) => {
  /* -----------------------------------------------------
     ID
     -----------------------------------------------------
     * If a non-empty string is supplied: trim + lowercase.
     * If null/"" on a NEW record: unset the attribute so
       Sequelize's `defaultValue: DataTypes.UUIDV4` fires
       on insert. (Previously we set null → null which is a
       no-op and makes validation fail.)
  ----------------------------------------------------- */

  if (typeof compliance.id === "string" && compliance.id.trim() !== "") {
    compliance.id = compliance.id.trim().toLowerCase();
  } else if (
    compliance.isNewRecord &&
    (compliance.id === null || compliance.id === "")
  ) {
    compliance.setDataValue("id", undefined);
  }

  /* -----------------------------------------------------
     PRODUCT ID
     -----------------------------------------------------
     * Empty → null (clear `notNull` failure).
     * Non-empty string → normalized + validated as UUID v4
       here, so malformed values fail early with a clear
       message instead of leaking through to a later stage.
  ----------------------------------------------------- */

  if (
    compliance.productId === "" ||
    compliance.productId === undefined
  ) {
    compliance.productId = null;
  } else if (typeof compliance.productId === "string") {
    compliance.productId = normalizeUUIDV4(
      compliance.productId,
      "Product ID"
    );
  }

  /* -----------------------------------------------------
     OPTIONAL STRING FIELDS
     (set() already handles these, but re-run here as a
      safety net for bulkCreate/raw writes.)
  ----------------------------------------------------- */

  const optionalStringFields = [
    "bis",
    "isi",
    "ce",
    "rohs",
    "fssai",
    "countryOfOrigin",
    "manufacturer",
    "importer",
    "license",
    "regulatoryInformation",
    "safetyInformation",
  ];

  for (const field of optionalStringFields) {
    if (typeof compliance[field] === "string") {
      compliance[field] = emptyToNull(compliance[field]);
    }
  }

  /* -----------------------------------------------------
     CERTIFICATIONS NORMALIZATION
     -----------------------------------------------------
     * Strip unknown keys + trim name/number.
     * Empty array → null (matches Product.tags behavior).
  ----------------------------------------------------- */

  if (Array.isArray(compliance.certifications)) {
    if (compliance.certifications.length === 0) {
      compliance.certifications = null;
    } else {
      compliance.certifications = compliance.certifications.map(
        normalizeCertification
      );
    }
  }
});

/* =========================================================
   EXPORT
========================================================= */

module.exports = ProductCompliance;

/* =========================================================
   METADATA EXPORTS (for consumers / tests)
========================================================= */

module.exports.MAX_CERTIFICATIONS = MAX_CERTIFICATIONS;
module.exports.CERTIFICATION_NAME_MIN = CERTIFICATION_NAME_MIN;
module.exports.CERTIFICATION_NAME_MAX = CERTIFICATION_NAME_MAX;
module.exports.CERTIFICATION_NUMBER_MIN = CERTIFICATION_NUMBER_MIN;
module.exports.CERTIFICATION_NUMBER_MAX = CERTIFICATION_NUMBER_MAX;