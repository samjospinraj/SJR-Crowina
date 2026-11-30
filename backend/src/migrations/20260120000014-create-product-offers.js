"use strict";

/**
 * Migration: create-product-offers  (IDEMPOTENT)
 * Table:     ProductOffers   ← MIXED CASE, matches the model verbatim.
 * Model:     src/models/seller/product/ProductOffer.js
 *
 * ⚠️ FOUR FLAGS — read before editing:
 *
 * 1. INDEX NAMES ARE NOT DECLARED IN THE MODEL.
 *    The model's `indexes` array has no `name:` on any entry:
 *        [{ unique: true, fields: ["productId"] },
 *         { fields: ["enabled"] },
 *         { fields: ["startDate", "endDate"] }]
 *    Sequelize's sync() will auto-generate names, which differ by
 *    dialect and version. This migration uses STABLE names:
 *        idx_product_offers_product_id            (unique)
 *        idx_product_offers_enabled
 *        idx_product_offers_start_date_end_date
 *    If `sync()` is still in the boot path, `sync({ alter: true })`
 *    will add DUPLICATE indexes because it won't recognize these
 *    names. FIX `sync()` FIRST (see flag 4) or add explicit `name:`
 *    to the model's indexes and use the same names here.
 *
 * 2. DOUBLE UNIQUE INDEX ON productId.
 *    The model declares BOTH
 *        productId: { unique: true }                 (field-level)
 *    AND   indexes: [{ unique: true, fields: ["productId"] }]
 *    This migration reproduces BOTH unique indexes:
 *        "productId"                              (from unique: true)
 *        "idx_product_offers_product_id"          (from indexes[])
 *    Same shape as ProductDetail / ProductNutrition — flag for a
 *    follow-up model cleanup (drop one, mirror here, add a
 *    drop-index migration).
 *
 * 3. TABLE NAME CASE. "ProductOffers" (mixed case). This migration
 *    matches verbatim. Normalize later by changing model `tableName`
 *    AND `TABLE` below in the same commit.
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
 *  - 11 columns + createdAt/updatedAt, camelCase.
 *  - type ENUM has 2 values: FLAT, PERCENTAGE.
 *  - value / maximumDiscount are DECIMAL(12,2).
 *  - minimumQuantity default 1; usageLimit nullable.
 *
 * INTENTIONAL non-FK on productId.
 *
 * ENUMs on PostgreSQL are dropped explicitly in down().
 */

const TABLE = "ProductOffers";

const OFFER_TYPES = ["FLAT", "PERCENTAGE"];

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
                // Unique handled below via BOTH indexes (see flag 2).
                productId: { type: Sequelize.UUID, allowNull: false },

                enabled: {
                    type: Sequelize.BOOLEAN,
                    allowNull: false,
                    defaultValue: false,
                },

                title: {
                    type: Sequelize.STRING(180),
                    allowNull: true,
                    defaultValue: null,
                },

                type: {
                    type: Sequelize.ENUM(...OFFER_TYPES),
                    allowNull: true,
                    defaultValue: null,
                },

                value: {
                    type: Sequelize.DECIMAL(12, 2),
                    allowNull: true,
                    defaultValue: null,
                },

                startDate: {
                    type: Sequelize.DATE,
                    allowNull: true,
                    defaultValue: null,
                },

                endDate: {
                    type: Sequelize.DATE,
                    allowNull: true,
                    defaultValue: null,
                },

                minimumQuantity: {
                    type: Sequelize.INTEGER,
                    allowNull: true,
                    defaultValue: 1,
                },

                maximumDiscount: {
                    type: Sequelize.DECIMAL(12, 2),
                    allowNull: true,
                    defaultValue: null,
                },

                usageLimit: {
                    type: Sequelize.INTEGER,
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

        // ------------------- UNIQUE INDEXES (two — see flag 2) -------------------

        // 1) From `unique: true` on the field.
        //    Sequelize names this index after the field: "productId".
        await addIndexIfMissing(queryInterface, TABLE, ["productId"], {
            name: "productId",
            unique: true,
        });

        // 2) From `indexes: [{ unique: true, fields: ["productId"] }]`.
        //    The model has no `name:` here, so we pick a stable name.
        //    ⚠️ If `sync()` runs later, it will try to add a duplicate
        //    under an auto-generated name. Fix `sync()` first (flag 4).
        await addIndexIfMissing(queryInterface, TABLE, ["productId"], {
            name: "idx_product_offers_product_id",
            unique: true,
        });

        // ------------------- NON-UNIQUE INDEXES (match the model) -------------------
        await addIndexIfMissing(queryInterface, TABLE, ["enabled"], {
            name: "idx_product_offers_enabled",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["startDate", "endDate"], {
            name: "idx_product_offers_start_date_end_date",
        });
    },

    async down(queryInterface, Sequelize) {
        if (await tableExists(queryInterface, TABLE)) {
            await queryInterface.dropTable(TABLE);
        }

        if (queryInterface.sequelize.getDialect() === "postgres") {
            await queryInterface.sequelize.query(
                'DROP TYPE IF EXISTS "enum_ProductOffers_type";'
            );
        }
    },
};