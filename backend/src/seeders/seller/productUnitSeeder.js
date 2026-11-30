"use strict";

/* =========================================================
   SJR CROWNIA
   PRODUCT UNIT MASTER SEED

   FILE:
   src/seeds/productUnitsSeed.js

   PURPOSE
   ---------------------------------------------------------
   • Idempotently seed the shared ProductUnit master table
     with default units.
   • Safe to run on every startup — existing rows are
     preserved (findOrCreate by name).
   • Reactivates any previously disabled default units.

   IMPORTANT
   ---------------------------------------------------------
   • isDefault       = true
   • createdBySellerId = null (system-owned)
   • isLocked        = false (until first product uses it)
========================================================= */

const ProductUnit = require(
  "../../models/seller/product/ProductUnit"
);

/* =========================================================
   DEFAULT UNITS
========================================================= */

const DEFAULT_UNITS = Object.freeze([
  /* ---------------- Weight ---------------- */
  { name: "KG",     label: "Kilogram"   },
  { name: "G",      label: "Gram"       },
  { name: "MG",     label: "Milligram"  },

  /* ---------------- Volume ---------------- */
  { name: "L",      label: "Litre"      },
  { name: "ML",     label: "Millilitre" },

  /* ---------------- Count / Packaging ---------------- */
  { name: "PCS",    label: "Pieces"     },
  { name: "BOX",    label: "Box"        },
  { name: "PACK",   label: "Pack"       },
  { name: "PAIR",   label: "Pair"       },
  { name: "DOZEN",  label: "Dozen"      },
  { name: "BOTTLE", label: "Bottle"     },
  { name: "JAR",    label: "Jar"        },
  { name: "CAN",    label: "Can"        },
  { name: "TUBE",   label: "Tube"       },
  { name: "SACHET", label: "Sachet"     },
  { name: "TRAY",   label: "Tray"       },
  { name: "BUNDLE", label: "Bundle"     },
  { name: "ROLL",   label: "Roll"       },
  { name: "SHEET",  label: "Sheet"      },
  { name: "STRIP",  label: "Strip"      },

  /* ---------------- Length ---------------- */
  { name: "M",      label: "Meter"      },
  { name: "CM",     label: "Centimetre" },
  { name: "MM",     label: "Millimetre" },
  { name: "FT",     label: "Feet"       },
  { name: "INCH",   label: "Inch"       },

  /* ---------------- Area ---------------- */
  { name: "SQFT",   label: "Square Feet"  },
  { name: "SQM",    label: "Square Meter" },

  /* ---------------- Other ---------------- */
  { name: "SET",    label: "Set"        },
  { name: "KIT",    label: "Kit"        },
]);

/* =========================================================
   SEED FUNCTION
========================================================= */

async function seedProductUnits() {
  console.log(
    "\n╔══════════════════════════════════════════════════════╗"
  );
  console.log(
    "║  SJR CROWNIA — SEEDING PRODUCT UNITS                ║"
  );
  console.log(
    "╚══════════════════════════════════════════════════════╝"
  );

  let created  = 0;
  let existing = 0;
  let reactivated = 0;

  for (const unit of DEFAULT_UNITS) {
    const name = String(unit.name).trim().toUpperCase();

    /* -----------------------------------------------------
       FIND OR CREATE
    ----------------------------------------------------- */
    const [row, wasCreated] = await ProductUnit.findOrCreate({
      where: { name },
      defaults: {
        name,
        label: unit.label,
        isDefault: true,
        createdBySellerId: null,
        isActive: true,
        isLocked: false,
      },
    });

    if (wasCreated) {
      created += 1;
      console.log(
        `  ✓ CREATED     ${name.padEnd(10)} — ${unit.label}`
      );
      continue;
    }

    /* -----------------------------------------------------
       EXISTING — reactivate if needed
    ----------------------------------------------------- */
    existing += 1;

    if (row.isActive !== true) {
      await row.update({ isActive: true });
      reactivated += 1;
      console.log(
        `  ↻ REACTIVATED ${name.padEnd(10)} — ${unit.label}`
      );
    } else {
      console.log(
        `  · EXISTS      ${name.padEnd(10)} — ${unit.label}`
      );
    }
  }

  console.log(
    "──────────────────────────────────────────────────────"
  );
  console.log(
    `[SJR CROWNIA] PRODUCT UNITS SEEDED — created: ${created}, existing: ${existing}, reactivated: ${reactivated}`
  );
  console.log(
    "══════════════════════════════════════════════════════\n"
  );

  return { created, existing, reactivated };
}

/* =========================================================
   EXPORTS
========================================================= */

module.exports = {
  DEFAULT_UNITS,
  seedProductUnits,
};
