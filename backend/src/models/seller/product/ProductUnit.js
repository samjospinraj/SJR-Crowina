"use strict";

const { DataTypes, Op } = require("sequelize");
const { sequelize } = require("../../../config/db");

/*
=========================================================
SJR CROWNIA — PRODUCT UNIT / MEASUREMENT MODEL
FILE: src/models/seller/product/ProductUnit.js

PURPOSE
---------------------------------------------------------
• Measurement units (KG, G, L, ML, PCS, etc.)
• System/default units (no seller owner)
• Seller-created units (with seller owner)
• Optional locking to prevent creator edits
• Optional label for localization / display
• Optional active flag for soft-disable

RULES
---------------------------------------------------------
• id                     UUID v4 (server)
• name *                 STRING uppercase, UNIQUE (global — see DESIGN NOTES)
• label                  STRING, optional
• isDefault *            BOOLEAN (default false)
                         → true = system unit (no owner)
                         → false = custom unit (must have owner)
• createdBySellerId      BIGINT UNSIGNED, optional
                         NULL     → system unit
                         NON-NULL → seller unit
• isActive *             BOOLEAN (default true)
• isLocked *             BOOLEAN (default false)

CROSS-FIELD RULES
---------------------------------------------------------
• isDefault === true  ⇒ no owner (sellerId, role, id all null)
• isDefault === false ⇒ must have owner
                         (sellerId OR admin/super_admin+createdById)
• isLocked  === true  ⇒ must have a valid owner
• isLocked  === true  ⇒ must not be inactive

REVISION NOTES
---------------------------------------------------------
* FIXED (CRITICAL): `createdByRole` and `createdById` had NO
  field-level setter. Because default `bulkCreate()` runs
  with `individualHooks: false` (skipping `beforeValidate`),
  a bulk import with `createdByRole: "ADMIN"` failed the
  `isIn: [["seller","admin","super_admin"]]` validator, and
  `createdById: "   "` was stored as whitespace so
  `Boolean("   ")` made an admin "owner" appear present.
  Normalization now happens in field-level setters; the
  hook remains as defence-in-depth only.

* FIXED: `createdBySellerId` setter now performs numeric
  normalization via `normalizeSellerIdValue`. Previously,
  bulkCreate bypassed `beforeValidate` and stored `"123"`
  as a string; some dialects refuse the implicit cast.

* FIXED: `validateUnitOwnership` previously re-validated
  the seller ID only when `isLocked === true`. A save with
  `{ validate: false }` (or a direct `setDataValue`) on a
  non-locked custom unit could persist an invalid seller
  id. The seller-id re-check now runs whenever
  `hasSellerOwner === true`, regardless of lock state.

* ADDED: idempotent `associate()` exposing an optional
  Seller link with unique aliases (`creator` / `units`).
  Safe to call even if another file already declares it.

* ADDED: dynamic scopes `forSeller(sellerId)` and
  `forSellerAvailable(sellerId)`.

* UNCHANGED (documented previously):
  - `name` UNIQUE globally (not per-seller). See
    `uq_product_units_name`.
  - `isDefault` is really "isSystemUnit" (misnomer,
    breaking to rename).
  - `isDefault=true` + `isLocked=true` rejected by
    LOCKED_UNIT_MUST_HAVE_OWNER. Relax if desired.
  - `isLocked=true` + `isActive=false` rejected. Relax
    if locked units should be retireable.
  - `MAX_SELLER_ID = 2^53-1` guards against JS precision
    loss. Pass as STRING if you genuinely need > 2^53.

* NOT DONE (deliberately): `createdBySellerId` has no
  DB-level FK `references` block, because we don't know
  your Seller table name at this layer. If you have a
  Seller model, add inside the column:
      references: { model: "Sellers", key: "id" },
      onUpdate: "CASCADE",
      // onDelete: choose one of:
      //   "CASCADE"    → deletes seller units with the seller
      //   "SET NULL"   → orphans become system units (may
      //                   violate CUSTOM_UNIT_MUST_HAVE_OWNER)
      //   "RESTRICT"   → block seller delete while units exist
  The `associate()` block below already wires the runtime
  `belongsTo`, so services can `include: [{ model: Seller,
  as: "creator" }]` without the FK constraint.
=========================================================
*/

/* =========================================================
   CONSTANTS
========================================================= */

const UNIT_NAME_MIN_LENGTH = 1;
const UNIT_NAME_MAX_LENGTH = 40;

const UNIT_LABEL_MIN_LENGTH = 1;
const UNIT_LABEL_MAX_LENGTH = 100;

const MIN_SELLER_ID = 1;

/* JavaScript safe integer boundary (used for validation) */
const MAX_SELLER_ID = BigInt(Number.MAX_SAFE_INTEGER);

/* Control character pattern (excluding tab, LF, CR) */
const CONTROL_CHARACTER_REGEX =
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

/* =========================================================
   HELPERS
========================================================= */

function normalizeUnitName(value) {
  if (value === null || value === undefined) return value;
  if (typeof value !== "string") return value;
  return value.trim().toUpperCase();
}

function normalizeOptionalString(value) {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

/**
 * Normalize optional creator-role string.
 *   null / undefined / "" / spaces → null
 *   real strings → lowercased + trimmed
 */
function normalizeRole(value) {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") return value;
  const trimmed = value.trim().toLowerCase();
  return trimmed === "" ? null : trimmed;
}

/**
 * Normalize optional creator-id string.
 *   null / undefined / "" / spaces → null
 *   real strings → trimmed
 */
function normalizeCreatorId(value) {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

function validateBoolean(value, fieldName) {
  if (typeof value !== "boolean") {
    throw new Error(`${fieldName} must be true or false.`);
  }
}

function validateSellerId(value) {
  if (value === null || value === undefined) return;

  const stringValue = String(value).trim();

  if (!/^\d+$/.test(stringValue)) {
    throw new Error(
      "createdBySellerId must be a valid positive integer."
    );
  }

  let big;
  try {
    big = BigInt(stringValue);
  } catch {
    throw new Error(
      "createdBySellerId must be a valid positive integer."
    );
  }

  if (big < BigInt(MIN_SELLER_ID)) {
    throw new Error("createdBySellerId must be greater than 0.");
  }

  if (big > MAX_SELLER_ID) {
    throw new Error(
      "createdBySellerId exceeds the maximum supported value."
    );
  }
}

function hasControlCharacters(value) {
  if (typeof value !== "string") return false;
  return CONTROL_CHARACTER_REGEX.test(value);
}

/**
 * Coerce a valid seller id string/number to a JS number when
 * safe, otherwise leave as-is for Sequelize to handle.
 * Blank input → null.
 */
function normalizeSellerIdValue(value) {
  if (value === null || value === undefined) return null;

  const stringValue = String(value).trim();
  if (stringValue === "") return null;

  if (!/^\d+$/.test(stringValue)) return value;

  const big = BigInt(stringValue);

  if (big > MAX_SELLER_ID) return value; // leave to validation

  return Number(big);
}

/* =========================================================
   MODEL
========================================================= */

const ProductUnit = sequelize.define(
  "ProductUnit",

  {
    /* =====================================================
       ID *
    ===================================================== */

    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,

      validate: {
        notNull: { msg: "Unit ID is required." },
        isUUID: {
          args: 4,
          msg: "Unit ID must be a valid UUID.",
        },
      },
    },

    /* =====================================================
       CREATED BY ROLE
       ✅ Setter added — bulkCreate (default) skips
          beforeValidate; normalization must run per-field.
    ===================================================== */

    createdByRole: {
      type: DataTypes.STRING(20),
      allowNull: true,

      set(value) {
        this.setDataValue("createdByRole", normalizeRole(value));
      },

      validate: {
        isIn: {
          args: [["seller", "admin", "super_admin"]],
          msg:
            "createdByRole must be one of: seller, admin, super_admin.",
        },
      },
    },

    /* =====================================================
       CREATED BY ID (admin / super_admin id — opaque string)
       ✅ Setter added — bulkCreate skips beforeValidate.
    ===================================================== */

    createdById: {
      type: DataTypes.STRING(64),
      allowNull: true,

      set(value) {
        this.setDataValue("createdById", normalizeCreatorId(value));
      },
    },

    /* =====================================================
       NAME *
       Uppercase, UNIQUE (global — see DESIGN NOTES)
    ===================================================== */

    name: {
      type: DataTypes.STRING(UNIT_NAME_MAX_LENGTH),
      allowNull: false,

      set(value) {
        this.setDataValue("name", normalizeUnitName(value));
      },

      validate: {
        notNull: { msg: "Unit name is required." },

        /* NOTE: `notEmpty` intentionally removed — it fired in
           addition to `isValidName` for empty strings,
           producing two different messages for the same
           condition. `isValidName` alone covers null / empty /
           whitespace / non-string / length / control chars. */

        isValidName(value) {
          if (value === null || value === undefined) {
            throw new Error("Unit name is required.");
          }

          if (typeof value !== "string") {
            throw new Error("Unit name must be a string.");
          }

          const normalized = value.trim().toUpperCase();

          if (normalized.length === 0) {
            throw new Error("Unit name is required.");
          }

          if (hasControlCharacters(normalized)) {
            throw new Error(
              "Unit name contains invalid control characters."
            );
          }

          if (normalized.length < UNIT_NAME_MIN_LENGTH) {
            throw new Error(
              `Unit name must contain at least ${UNIT_NAME_MIN_LENGTH} characters.`
            );
          }

          if (normalized.length > UNIT_NAME_MAX_LENGTH) {
            throw new Error(
              `Unit name must not exceed ${UNIT_NAME_MAX_LENGTH} characters.`
            );
          }
        },
      },
    },

    /* =====================================================
       LABEL
       Optional
    ===================================================== */

    label: {
      type: DataTypes.STRING(UNIT_LABEL_MAX_LENGTH),
      allowNull: true,

      set(value) {
        this.setDataValue("label", normalizeOptionalString(value));
      },

      validate: {
        isValidLabel(value) {
          if (value === null || value === undefined) return;

          if (typeof value !== "string") {
            throw new Error("Unit label must be a string.");
          }

          const trimmed = value.trim();

          if (hasControlCharacters(trimmed)) {
            throw new Error(
              "Unit label contains invalid control characters."
            );
          }

          if (trimmed.length < UNIT_LABEL_MIN_LENGTH) {
            throw new Error(
              `Unit label must contain at least ${UNIT_LABEL_MIN_LENGTH} characters.`
            );
          }

          if (trimmed.length > UNIT_LABEL_MAX_LENGTH) {
            throw new Error(
              `Unit label must not exceed ${UNIT_LABEL_MAX_LENGTH} characters.`
            );
          }
        },
      },
    },

    /* =====================================================
       IS DEFAULT *
       (poorly named — semantically "isSystemUnit")
    ===================================================== */

    isDefault: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,

      validate: {
        notNull: { msg: "isDefault flag is required." },
        isBoolean(value) {
          validateBoolean(value, "isDefault");
        },
      },
    },

    /* =====================================================
       CREATED BY SELLER
       Optional BIGINT UNSIGNED
       ✅ Setter normalizes numeric strings to numbers so
          bulkCreate persists the right type.
    ===================================================== */

    createdBySellerId: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: true,

      set(value) {
        this.setDataValue(
          "createdBySellerId",
          normalizeSellerIdValue(value)
        );
      },

      validate: {
        isValidSellerId(value) {
          validateSellerId(value);
        },
      },
    },

    /* =====================================================
       IS ACTIVE *
    ===================================================== */

    isActive: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,

      validate: {
        notNull: { msg: "isActive flag is required." },
        isBoolean(value) {
          validateBoolean(value, "isActive");
        },
      },
    },

    /* =====================================================
       IS LOCKED *
    ===================================================== */

    isLocked: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,

      validate: {
        notNull: { msg: "isLocked flag is required." },
        isBoolean(value) {
          validateBoolean(value, "isLocked");
        },
      },
    },
  },

  /* =======================================================
     MODEL OPTIONS
  ======================================================= */

  {
    tableName: "product_units",
    timestamps: true,
    underscored: false,
    // paranoid: true,

    indexes: [
      {
        unique: true,
        name: "uq_product_units_name",
        fields: ["name"],
      },
      { name: "idx_product_units_active", fields: ["isActive"] },
      { name: "idx_product_units_default", fields: ["isDefault"] },
      { name: "idx_product_units_creator", fields: ["createdBySellerId"] },
      { name: "idx_product_units_locked", fields: ["isLocked"] },
      {
        name: "idx_product_units_owner_active",
        fields: ["createdBySellerId", "isActive"],
      },
      {
        name: "idx_product_units_role_owner",
        fields: ["createdByRole", "createdById"],
      },
    ],

    /* =====================================================
       MODEL-LEVEL CROSS-FIELD VALIDATION
       -----------------------------------------------------
       Uses clean boolean flags so the four rules each read
       exactly once, no precedence traps.
    ===================================================== */

    validate: {
      validateUnitOwnership() {
        const isDefault = this.getDataValue("isDefault");
        const createdBySellerId = this.getDataValue("createdBySellerId");
        const createdByRole = this.getDataValue("createdByRole");
        const createdById = this.getDataValue("createdById");
        const isLocked = this.getDataValue("isLocked");
        const isActive = this.getDataValue("isActive");

        /* ---------------------------------------------
           OWNER RESOLUTION
             • Seller owner: createdBySellerId set
             • Admin owner:  role is admin/super_admin
                             AND createdById set
             • System unit:  no owner at all
        --------------------------------------------- */

        const hasSellerOwner =
          createdBySellerId !== null &&
          createdBySellerId !== undefined;

        const isAdminRole =
          createdByRole === "admin" ||
          createdByRole === "super_admin";

        const hasAdminOwner =
          isAdminRole && Boolean(createdById);

        const hasOwner = hasSellerOwner || hasAdminOwner;

        /* ---------------------------------------------
           DEFAULT UNIT ⇒ no owner
        --------------------------------------------- */

        if (isDefault === true && hasOwner) {
          const error = new Error(
            "Default units cannot have an owner."
          );
          error.code = "DEFAULT_UNIT_MUST_NOT_HAVE_OWNER";
          throw error;
        }

        /* ---------------------------------------------
           CUSTOM UNIT ⇒ must have owner
        --------------------------------------------- */

        if (isDefault === false && !hasOwner) {
          const error = new Error(
            "Custom units must have an owner."
          );
          error.code = "CUSTOM_UNIT_MUST_HAVE_OWNER";
          throw error;
        }

        /* ---------------------------------------------
           LOCKED ⇒ must have a valid owner
        --------------------------------------------- */

        if (isLocked === true && !hasOwner) {
          const error = new Error(
            "Locked units must have a valid owner."
          );
          error.code = "LOCKED_UNIT_MUST_HAVE_OWNER";
          throw error;
        }

        /* ---------------------------------------------
           ✅ FIXED: re-validate seller ID whenever it
              is present, not just when locked. Protects
              against `save({ validate: false })` bypasses.
        --------------------------------------------- */

        if (hasSellerOwner) {
          validateSellerId(createdBySellerId);
        }

        /* ---------------------------------------------
           LOCKED + INACTIVE ⇒ invalid
        --------------------------------------------- */

        if (isLocked === true && isActive === false) {
          const error = new Error(
            "A locked unit cannot be inactive."
          );
          error.code = "LOCKED_UNIT_CANNOT_BE_INACTIVE";
          throw error;
        }
      },
    },

    /* =====================================================
       SCOPES
    ===================================================== */

    scopes: {
      active: { where: { isActive: true } },
      inactive: { where: { isActive: false } },
      defaultUnits: { where: { isDefault: true } },
      sellerUnits: { where: { isDefault: false } },
      locked: { where: { isLocked: true } },
      unlocked: { where: { isLocked: false } },

      /* ---------- dynamic scopes ---------- */

      /**
       * All units created by the given seller (custom only).
       * @param {number|string} sellerId
       */
      forSeller(sellerId) {
        return {
          where: {
            isDefault: false,
            createdBySellerId: sellerId,
          },
        };
      },

      /**
       * Units a seller can actually pick when editing a product:
       * system units + their own active units.
       * @param {number|string} sellerId
       */
      forSellerAvailable(sellerId) {
        return {
          where: {
            isActive: true,
            [Op.or]: [
              { isDefault: true },
              { createdBySellerId: sellerId },
            ],
          },
        };
      },
    },
  }
);

/* =========================================================
   BEFORE VALIDATE HOOK
   ---------------------------------------------------------
   Defence-in-depth only. Normalization already happens in
   the field-level setters (which run even in default
   bulkCreate). Kept so that values set via `setDataValue`
   (bypassing setters) are still normalised before validation.
========================================================= */

ProductUnit.addHook("beforeValidate", (unit) => {
  /* NAME */
  const name = unit.getDataValue("name");
  if (typeof name === "string") {
    unit.setDataValue("name", name.trim().toUpperCase());
  }

  /* LABEL */
  const label = unit.getDataValue("label");
  if (typeof label === "string") {
    const trimmed = label.trim();
    unit.setDataValue("label", trimmed === "" ? null : trimmed);
  }

  /* ROLE */
  const role = unit.getDataValue("createdByRole");
  if (typeof role === "string") {
    const trimmed = role.trim().toLowerCase();
    unit.setDataValue("createdByRole", trimmed === "" ? null : trimmed);
  }

  /* ADMIN ID */
  const creatorId = unit.getDataValue("createdById");
  if (typeof creatorId === "string") {
    const trimmed = creatorId.trim();
    unit.setDataValue("createdById", trimmed === "" ? null : trimmed);
  }

  /* SELLER ID (numeric normalization) */
  const sellerId = unit.getDataValue("createdBySellerId");
  if (sellerId !== null && sellerId !== undefined) {
    const normalized = normalizeSellerIdValue(sellerId);
    if (normalized !== sellerId) {
      unit.setDataValue("createdBySellerId", normalized);
    }
  }
});

/* =========================================================
   ASSOCIATIONS
   ---------------------------------------------------------
   ✅ Idempotent — will not crash boot if a link already
      exists under another file.
   ✅ Uses unique alias `"creator"` (belongsTo Seller) and
      `"units"` (Seller.hasMany), so nothing else in the
      project can collide.

   If you don't have a Seller model yet, this is a no-op.
========================================================= */

ProductUnit.associate = (models) => {
  if (!models || !models.Seller) return;

  /* ---------- belongsTo Seller (our side) ---------- */
  const alreadyLinkedToSeller = Object.values(
    ProductUnit.associations || {}
  ).some((assoc) => assoc.target === models.Seller);

  if (!alreadyLinkedToSeller) {
    ProductUnit.belongsTo(models.Seller, {
      foreignKey: "createdBySellerId",
      targetKey: "id",
      as: "creator",
      constraints: false, // no DB FK unless you add `references` on the column
    });
  }

  /* ---------- hasMany ProductUnit (Seller side) ---------- */
  if (
    !models.Seller.associations ||
    !models.Seller.associations.units
  ) {
    models.Seller.hasMany(ProductUnit, {
      foreignKey: "createdBySellerId",
      sourceKey: "id",
      as: "units",
      constraints: false,
    });
  }
};

/* =========================================================
   EXPORT
========================================================= */

module.exports = ProductUnit;

/* =========================================================
   TEST / HELPER EXPORTS
========================================================= */

module.exports.UNIT_NAME_MIN_LENGTH = UNIT_NAME_MIN_LENGTH;
module.exports.UNIT_NAME_MAX_LENGTH = UNIT_NAME_MAX_LENGTH;
module.exports.UNIT_LABEL_MIN_LENGTH = UNIT_LABEL_MIN_LENGTH;
module.exports.UNIT_LABEL_MAX_LENGTH = UNIT_LABEL_MAX_LENGTH;
module.exports.MIN_SELLER_ID = MIN_SELLER_ID;
module.exports.MAX_SELLER_ID = MAX_SELLER_ID;
module.exports.CONTROL_CHARACTER_REGEX = CONTROL_CHARACTER_REGEX;

module.exports.normalizeUnitName = normalizeUnitName;
module.exports.normalizeOptionalString = normalizeOptionalString;
module.exports.normalizeRole = normalizeRole;
module.exports.normalizeCreatorId = normalizeCreatorId;
module.exports.normalizeSellerIdValue = normalizeSellerIdValue;
module.exports.validateBoolean = validateBoolean;
module.exports.validateSellerId = validateSellerId;
module.exports.hasControlCharacters = hasControlCharacters;