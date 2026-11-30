"use strict";

/**
 * Migration: create-product-rewards  (IDEMPOTENT)
 * Table:     ProductRewards   ← MIXED CASE, matches the model verbatim.
 * Model:     src/models/seller/product/ProductReward.js
 *
 * ⚠️ TWO FLAGS — read before editing:
 *
 * 1. UNNAMED INDEX IN THE MODEL.
 *    The model's `indexes` array has one entry with no `name:`:
 *        [{ fields: ["enabled"] }]
 *    Sequelize's sync() will auto-generate a name that differs by
 *    dialect and version. This migration uses the stable name:
 *        idx_product_rewards_enabled
 *    If `sync()` is still in the boot path, `sync({ alter: true })`
 *    will add a DUPLICATE index under its own auto-generated name.
 *    FIX `sync()` FIRST, or add explicit `name:` to the model and
 *    use the same name here.
 *
 * 2. TABLE NAME CASE. "ProductRewards" (mixed case). This migration
 *    matches it verbatim. On Windows/MySQL this is case-insensitive;
 *    on Linux/PostgreSQL it is case-sensitive. Normalize later by
 *    changing model `tableName` AND `TABLE` below in the same
 *    commit, plus a rename migration for existing data.
 *
 * ✅ productId UNIQUE IS DONE RIGHT — DO NOT ADD A NAMED UNIQUE INDEX.
 *    The model declares `unique: true` on the field and INTENTIONALLY
 *    omits productId from `indexes[]`. This is the correct pattern
 *    (unlike ProductDetails / ProductNutritions / ProductOffers).
 *    The migration emits exactly ONE unique index named `productId`
 *    (matching sync()'s output for the field-level `unique: true`).
 *    Do NOT also add `uq_product_rewards_product_id` — that would
 *    reintroduce the duplicate-unique bug the model header explicitly
 *    says was fixed.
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
 *  - 7 columns + createdAt/updatedAt, camelCase.
 *  - 3 INTEGER fields (coinsEarned, coinsRequiredToRedeem,
 *    maximumCoinsRedeemable), 1 BOOLEAN, 1 TEXT.
 *  - ONE non-unique index (stable-named) + ONE unique on productId.
 *
 * INTENTIONAL non-FK on productId.
 *
 * ENUMs: none here.
 */

const TABLE = "ProductRewards";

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

                // Unique handled below via a single index named "productId".
                // NO physical FK — logical pointer only.
                productId: { type: Sequelize.UUID, allowNull: false },

                enabled: {
                    type: Sequelize.BOOLEAN,
                    allowNull: false,
                    defaultValue: false,
                },

                coinsEarned: {
                    type: Sequelize.INTEGER,
                    allowNull: false,
                    defaultValue: 0,
                },

                coinsRequiredToRedeem: {
                    type: Sequelize.INTEGER,
                    allowNull: false,
                    defaultValue: 0,
                },

                maximumCoinsRedeemable: {
                    type: Sequelize.INTEGER,
                    allowNull: false,
                    defaultValue: 0,
                },

                eligibilityRules: {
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

        // ------------------- UNIQUE INDEX (ONE, from field-level unique: true) -------------------
        // ⚠️ DO NOT add a named `uq_product_rewards_product_id` index.
        //    The model intentionally declares uniqueness only via
        //    `unique: true` on the field; adding a second unique index
        //    would reintroduce the double-unique bug the model header
        //    explicitly says was fixed.
        await addIndexIfMissing(queryInterface, TABLE, ["productId"], {
            name: "productId",
            unique: true,
        });

        // ------------------- NON-UNIQUE INDEX (stable name) -------------------
        // The model's index has no `name:` — Sequelize auto-generates
        // one that differs by dialect/version. This stable name is the
        // migration's target; the model should eventually be updated to
        // declare the same `name:` so sync() and db:migrate agree.
        await addIndexIfMissing(queryInterface, TABLE, ["enabled"], {
            name: "idx_product_rewards_enabled",
        });
    },

    async down(queryInterface, Sequelize) {
        if (await tableExists(queryInterface, TABLE)) {
            await queryInterface.dropTable(TABLE);
        }
        // No ENUMs to drop.
    },
};