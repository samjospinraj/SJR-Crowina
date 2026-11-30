"use strict";

/**
 * Migration: create-product-variants  (IDEMPOTENT)
 * Table:     ProductVariants   ← MIXED CASE, matches the model verbatim.
 * Model:     src/models/seller/product/ProductVariant.js
 *
 * ⚠️ FOUR FLAGS — read before editing:
 *
 * 1. UNNAMED INDEXES IN THE MODEL.
 *    All five entries in `indexes` lack `name:`:
 *        { fields: ["productId"] }
 *        { unique: true, fields: ["sku"] }
 *        { unique: true, fields: ["productId", "name"] }
 *        { fields: ["status"] }
 *        { fields: ["productId", "status"] }
 *    Sequelize's sync() will auto-generate names that differ by
 *    dialect/version. This migration uses STABLE names:
 *        idx_product_variants_product_id
 *        uq_product_variants_sku                  (unique)
 *        uq_product_variants_product_id_name      (unique)
 *        idx_product_variants_status
 *        idx_product_variants_product_id_status
 *    If `sync()` is still in the boot path, `sync({ alter: true })`
 *    will add DUPLICATES under auto-generated names.
 *
 * 2. TABLE NAME CASE. "ProductVariants" (mixed case). This migration
 *    matches it verbatim. On Windows/MySQL this is case-insensitive;
 *    on Linux/PostgreSQL it is case-sensitive. Normalize later by
 *    changing model `tableName` AND `TABLE` below in the same commit.
 *
 * 3. UNIQUE ON NULLABLE sku (BEHAVIORAL TRAP).
 *    `sku` is allowNull: true, and the unique index on `sku` treats
 *    NULL as distinct. So MULTIPLE variants with `sku = NULL` are
 *    allowed. This is likely INTENDED ("unique SKU when present, but
 *    many variants without SKU are fine").
 *
 *    What to watch out for: `sku = ''` (empty string) is NOT null
 *    and WILL collide. The model's `set()` normalizes '' → null, so
 *    ORM writes are safe. But raw SQL or bulk inserts bypassing
 *    `set()` could insert empty strings and cause unexpected
 *    duplicate-key errors. Flag for the service owner.
 *
 * 4. TABLE NAME CASE. "ProductVariants" is the 12th mixed-case table
 *    in this series. Normalize in the cleanup PR if you're doing one.
 *
 * ✅ NO double unique regression — `sku` and `name` do NOT have
 *    `unique: true` on the field. The unique constraints come ONLY
 *    from `indexes[]`. Do NOT add `unique: true` to those fields in
 *    this migration; that would create second unique indexes and
 *    reintroduce the bug.
 *
 * ✅ `weight` is STRING(80), NOT DECIMAL. The model allows arbitrary
 *    strings like "500g", "1.5kg", "approx 200 g". Do NOT change to
 *    DECIMAL in this migration — it would diverge from sync().
 *
 * 5. `attributes` is JSON, no CHECK constraints. The model enforces
 *    structure at the app layer only. The migration correctly emits
 *    plain JSON — matches sync().
 *
 * 6. NO `deletedAt` — model is NOT paranoid.
 *
 * Safe to re-run:
 *  - Skips createTable if the table already exists.
 *  - Skips addIndex if an index with that name already exists.
 *  - down() tolerates a missing table.
 *
 * Parity verified against the model:
 *  - UUID primary key (DataTypes.UUIDV4).
 *  - 15 columns + createdAt/updatedAt, camelCase.
 *  - 2 DECIMAL(12,2) (price, oldPrice), 1 INTEGER (stock),
 *    1 ENUM(status), 1 JSON (attributes), 1 STRING(1000) (image),
 *    several STRING(40-120).
 *  - 5 indexes: 3 non-unique + 2 unique (stable-named).
 *
 * INTENTIONAL non-FK on productId.
 *
 * ENUMs on PostgreSQL are dropped explicitly in down().
 */

const TABLE = "ProductVariants";

const VARIANT_STATUSES = ["ACTIVE", "INACTIVE"];

async function tableExists(queryInterface, table) {
    const tables = await queryInterface.showAllTables();
    return tables
        .map((t) => (typeof t === "string" ? t : t.tableName))
        .includes(table);
}

async function indexExists(queryInterface, table, indexName) {
    const indexes = await queryInterface.showIndex(table);
    return indexes.some((i) => i.name === indexName);
}

async function addIndexIfMissing(queryInterface, table, fields, options) {
    if (await indexExists(queryInterface, table, options.name)) return;
    await queryInterface.addIndex(table, fields, options);
}

/** @type {import('sequelize-cli').Migration} */
module.exports = {
    async up(queryInterface, Sequelize) {
        if (!(await tableExists(queryInterface, TABLE))) {
            await queryInterface.createTable(TABLE, {
                id: {
                    type: Sequelize.UUID,
                    defaultValue: Sequelize.UUIDV4,
                    primaryKey: true,
                    allowNull: false,
                },

                // NO physical FK, NO single-column unique on productId.
                productId: { type: Sequelize.UUID, allowNull: false },

                name: {
                    type: Sequelize.STRING(120),
                    allowNull: false,
                },

                // ⚠️ NO field-level `unique: true`. Uniqueness comes
                //    ONLY from uq_product_variants_sku below.
                //    sku is nullable; duplicate NULL SKUs are allowed.
                sku: {
                    type: Sequelize.STRING(100),
                    allowNull: true,
                    defaultValue: null,
                },

                price: {
                    type: Sequelize.DECIMAL(12, 2),
                    allowNull: false,
                },

                stock: {
                    type: Sequelize.INTEGER,
                    allowNull: false,
                    defaultValue: 0,
                },

                oldPrice: {
                    type: Sequelize.DECIMAL(12, 2),
                    allowNull: true,
                    defaultValue: null,
                },

                unit: {
                    type: Sequelize.STRING(40),
                    allowNull: false,
                    defaultValue: "PCS",
                },

                image: {
                    type: Sequelize.STRING(1000),
                    allowNull: true,
                    defaultValue: null,
                },

                status: {
                    type: Sequelize.ENUM(...VARIANT_STATUSES),
                    allowNull: false,
                    defaultValue: "ACTIVE",
                },

                color: {
                    type: Sequelize.STRING(80),
                    allowNull: true,
                    defaultValue: null,
                },

                size: {
                    type: Sequelize.STRING(80),
                    allowNull: true,
                    defaultValue: null,
                },

                material: {
                    type: Sequelize.STRING(100),
                    allowNull: true,
                    defaultValue: null,
                },

                // ⚠️ STRING(80), NOT DECIMAL. The model accepts arbitrary
                //    strings like "500g", "1.5kg", "approx 200 g".
                weight: {
                    type: Sequelize.STRING(80),
                    allowNull: true,
                    defaultValue: null,
                },

                attributes: {
                    type: Sequelize.JSON,
                    allowNull: true,
                    defaultValue: null,
                },

                createdAt: {
                    type: Sequelize.DATE,
                    allowNull: false,
                    defaultValue: Sequelize.literal("CURRENT_TIMESTAMP"),
                },
                updatedAt: {
                    type: Sequelize.DATE,
                    allowNull: false,
                    defaultValue: Sequelize.literal("CURRENT_TIMESTAMP"),
                },

                // NO deletedAt — model is not paranoid.
            });
        } else {
            // eslint-disable-next-line no-console
            console.warn(`[migration] ${TABLE} already exists — skipping createTable.`);
        }

        // ------------------- NON-UNIQUE INDEXES (stable names) -------------------
        await addIndexIfMissing(queryInterface, TABLE, ["productId"], {
            name: "idx_product_variants_product_id",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["status"], {
            name: "idx_product_variants_status",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["productId", "status"], {
            name: "idx_product_variants_product_id_status",
        });

        // ------------------- UNIQUE INDEXES (stable names) -------------------
        // ⚠️ DO NOT also add `unique: true` on the `sku` or `name`
        //    fields in createTable. The model declares uniqueness ONLY
        //    via `indexes[]`; adding field-level unique would create
        //    second unique indexes and reintroduce the double-unique
        //    bug.
        await addIndexIfMissing(queryInterface, TABLE, ["sku"], {
            name: "uq_product_variants_sku",
            unique: true,
        });
        await addIndexIfMissing(queryInterface, TABLE, ["productId", "name"], {
            name: "uq_product_variants_product_id_name",
            unique: true,
        });
    },

    async down(queryInterface, Sequelize) {
        if (await tableExists(queryInterface, TABLE)) {
            await queryInterface.dropTable(TABLE);
        }

        if (queryInterface.sequelize.getDialect() === "postgres") {
            await queryInterface.sequelize.query(
                'DROP TYPE IF EXISTS "enum_ProductVariants_status";'
            );
        }
    },
};