"use strict";

/**
 * Migration: create-product-shippings  (IDEMPOTENT)
 * Table:     ProductShippings   ← MIXED CASE, matches the model verbatim.
 * Model:     src/models/seller/product/ProductShipping.js
 *
 * ⚠️ THREE FLAGS — read before editing:
 *
 * 1. DOUBLE UNIQUE ON productId (REGRESSION).
 *    The model declares BOTH
 *        productId: { unique: true }                       (field-level)
 *    AND   indexes: [{ unique: true, fields: ["productId"] }]
 *    This is the SAME bug that ProductReturnPolicy and ProductReward
 *    fixed. This migration reproduces BOTH unique indexes so the DB
 *    matches sync():
 *        "productId"                               (from unique: true)
 *        "idx_product_shippings_product_id"        (from indexes[], stable name)
 *    If you later fix the model to the clean pattern (drop one of the
 *    two), update this migration and add a drop-index migration in the
 *    same commit.
 *
 * 2. UNNAMED INDEXES IN THE MODEL.
 *    All SIX entries in `indexes` lack `name:` — the largest such table
 *    in this series. Sequelize's sync() auto-generates names that
 *    differ by dialect and version. This migration uses STABLE names:
 *        idx_product_shippings_product_id          (unique)
 *        idx_product_shippings_shipping_available
 *        idx_product_shippings_free_shipping
 *        idx_product_shippings_cod_available
 *        idx_product_shippings_auto_increase_ship_date
 *        idx_product_shippings_shipping_method
 *    If `sync()` is still in the boot path, `sync({ alter: true })`
 *    will add DUPLICATES under its own auto-generated names. FIX
 *    `sync()` FIRST, or add explicit `name:` to the model and use the
 *    same names here.
 *
 * 3. TABLE NAME CASE. "ProductShippings" (mixed case + plural mass
 *    noun). This migration matches it verbatim. On Windows/MySQL this
 *    is case-insensitive; on Linux/PostgreSQL it is case-sensitive.
 *    Normalize later by changing model `tableName` AND `TABLE` below in
 *    the same commit, plus a rename migration for existing data.
 *
 * 4. NO `deletedAt` — model is NOT paranoid.
 *
 * Safe to re-run:
 *  - Skips createTable if the table already exists.
 *  - Skips addIndex if an index with that name already exists.
 *  - down() tolerates a missing table.
 *
 * Parity verified against the model:
 *  - UUID primary key (DataTypes.UUIDV4).
 *  - 19 columns + createdAt/updatedAt, camelCase.
 *  - 4 BOOLEAN flags, 2 DECIMAL(12,2), 3 DECIMAL(10,2), 1 DECIMAL(10,3),
 *    2 DATEONLY, 2 JSON/TEXT, several STRING.
 *  - 6 indexes (1 unique + 5 non-unique) — all stable-named here.
 *
 * INTENTIONAL non-FK on productId.
 *
 * ENUMs: none here.
 */

const TABLE = "ProductShippings";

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

                // NO physical FK — logical pointer only.
                // Unique handled below via BOTH indexes (see flag 1).
                productId: { type: Sequelize.UUID, allowNull: false },

                freeShipping: {
                    type: Sequelize.BOOLEAN,
                    allowNull: false,
                    defaultValue: false,
                },

                shippingAvailable: {
                    type: Sequelize.BOOLEAN,
                    allowNull: false,
                    defaultValue: true,
                },

                autoIncreaseShipDate: {
                    type: Sequelize.BOOLEAN,
                    allowNull: false,
                    defaultValue: false,
                },

                deliveryInformation: {
                    type: Sequelize.TEXT,
                    allowNull: true,
                    defaultValue: null,
                },

                shippingMethod: {
                    type: Sequelize.STRING(100),
                    allowNull: true,
                    defaultValue: "STANDARD",
                },

                shippingCharge: {
                    type: Sequelize.DECIMAL(12, 2),
                    allowNull: false,
                    defaultValue: 0,
                },

                earliestDelivery: {
                    type: Sequelize.DATEONLY,
                    allowNull: true,
                    defaultValue: null,
                },

                maximumDelivery: {
                    type: Sequelize.DATEONLY,
                    allowNull: true,
                    defaultValue: null,
                },

                shippingFrom: {
                    type: Sequelize.STRING(180),
                    allowNull: true,
                    defaultValue: null,
                },

                codAvailable: {
                    type: Sequelize.BOOLEAN,
                    allowNull: false,
                    defaultValue: true,
                },

                // Weight: 3 decimals, up to 99,999.999
                weight: {
                    type: Sequelize.DECIMAL(10, 3),
                    allowNull: true,
                    defaultValue: null,
                },

                // Dimensions: 2 decimals, up to 99,999,999.99
                length: {
                    type: Sequelize.DECIMAL(10, 2),
                    allowNull: true,
                    defaultValue: null,
                },
                width: {
                    type: Sequelize.DECIMAL(10, 2),
                    allowNull: true,
                    defaultValue: null,
                },
                height: {
                    type: Sequelize.DECIMAL(10, 2),
                    allowNull: true,
                    defaultValue: null,
                },

                packageType: {
                    type: Sequelize.STRING(60),
                    allowNull: true,
                    defaultValue: null,
                },

                shippingRegions: {
                    type: Sequelize.JSON,
                    allowNull: true,
                    defaultValue: null,
                },

                shippingRestrictions: {
                    type: Sequelize.TEXT,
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

        // ------------------- UNIQUE INDEXES (two — see flag 1) -------------------

        // 1) From `unique: true` on the field.
        //    Sequelize names this index after the field: "productId".
        await addIndexIfMissing(queryInterface, TABLE, ["productId"], {
            name: "productId",
            unique: true,
        });

        // 2) From `indexes: [{ unique: true, fields: ["productId"] }]`.
        //    The model has no `name:` here, so we pick a stable name.
        //    ⚠️ If you ever fix the model to the clean single-unique
        //    pattern (like ProductReturnPolicy / ProductReward), remove
        //    one of these two and add a drop-index migration.
        await addIndexIfMissing(queryInterface, TABLE, ["productId"], {
            name: "idx_product_shippings_product_id",
            unique: true,
        });

        // ------------------- NON-UNIQUE INDEXES (stable names) -------------------
        // The model's indexes have no `name:` — Sequelize auto-generates
        // names that differ by dialect/version. These stable names are
        // the migration's target.
        await addIndexIfMissing(queryInterface, TABLE, ["shippingAvailable"], {
            name: "idx_product_shippings_shipping_available",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["freeShipping"], {
            name: "idx_product_shippings_free_shipping",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["codAvailable"], {
            name: "idx_product_shippings_cod_available",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["autoIncreaseShipDate"], {
            name: "idx_product_shippings_auto_increase_ship_date",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["shippingMethod"], {
            name: "idx_product_shippings_shipping_method",
        });
    },

    async down(queryInterface, Sequelize) {
        if (await tableExists(queryInterface, TABLE)) {
            await queryInterface.dropTable(TABLE);
        }
        // No ENUMs to drop.
    },
};