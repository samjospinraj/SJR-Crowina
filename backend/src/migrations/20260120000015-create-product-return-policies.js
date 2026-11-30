"use strict";

/**
 * Migration: create-product-return-policies  (IDEMPOTENT)
 * Table:     ProductReturnPolicies   ← MIXED CASE, matches the model verbatim.
 * Model:     src/models/seller/product/ProductReturnPolicy.js
 *
 * ⚠️ THREE FLAGS — read before editing:
 *
 * 1. UNNAMED INDEXES IN THE MODEL.
 *    The model's `indexes` array has no `name:` on any entry:
 *        [{ fields: ["returnable"] },
 *         { fields: ["replacementAvailable"] },
 *         { fields: ["refundAvailable"] },
 *         { fields: ["cancellationAvailable"] }]
 *    Sequelize's sync() will auto-generate names that differ by
 *    dialect and version. This migration uses STABLE names:
 *        idx_product_return_policies_returnable
 *        idx_product_return_policies_replacement_available
 *        idx_product_return_policies_refund_available
 *        idx_product_return_policies_cancellation_available
 *    If `sync()` is still in the boot path, `sync({ alter: true })`
 *    will add DUPLICATE indexes because it won't recognize these
 *    names. FIX `sync()` FIRST, or add explicit `name:` to the
 *    model's indexes and use the same names here.
 *
 * 2. productId UNIQUE IS DONE RIGHT — DO NOT ADD A NAMED UNIQUE INDEX.
 *    The model declares `unique: true` on the field and INTENTIONALLY
 *    omits productId from `indexes[]`. This is the correct pattern
 *    (unlike ProductDetails / ProductNutritions / ProductOffers).
 *    The migration emits exactly ONE unique index named `productId`
 *    (matching sync()'s output for the field-level `unique: true`).
 *    Do NOT also add `uq_product_return_policies_product_id` — that
 *    would reintroduce the duplicate-unique bug the model header
 *    explicitly says was fixed.
 *
 * 3. TABLE NAME CASE. "ProductReturnPolicies" (mixed case). This
 *    migration matches it verbatim. On Windows/MySQL this is
 *    case-insensitive; on Linux/PostgreSQL it is case-sensitive.
 *    Normalize later by changing model `tableName` AND `TABLE` below
 *    in the same commit, plus a rename migration for existing data.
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
 *  - 13 columns + createdAt/updatedAt, camelCase.
 *  - 6 TEXT fields, 2 STRING(100) fields, 4 BOOLEAN, 1 INTEGER.
 *  - FOUR non-unique indexes (stable-named here) + ONE unique on productId.
 *
 * INTENTIONAL non-FK on productId.
 *
 * ENUMs: none here.
 */

const TABLE = "ProductReturnPolicies";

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

                cancellationAvailable: {
                    type: Sequelize.BOOLEAN,
                    allowNull: false,
                    defaultValue: true,
                },

                cancellationPolicy: {
                    type: Sequelize.TEXT,
                    allowNull: true,
                    defaultValue: null,
                },

                returnable: {
                    type: Sequelize.BOOLEAN,
                    allowNull: false,
                    defaultValue: false,
                },

                returnWindow: {
                    type: Sequelize.INTEGER,
                    allowNull: true,
                    defaultValue: null,
                },

                returnPolicy: {
                    type: Sequelize.TEXT,
                    allowNull: true,
                    defaultValue: null,
                },

                returnConditions: {
                    type: Sequelize.TEXT,
                    allowNull: true,
                    defaultValue: null,
                },

                refundMethod: {
                    type: Sequelize.STRING(100),
                    allowNull: true,
                    defaultValue: null,
                },

                replacementAvailable: {
                    type: Sequelize.BOOLEAN,
                    allowNull: false,
                    defaultValue: false,
                },

                refundAvailable: {
                    type: Sequelize.BOOLEAN,
                    allowNull: false,
                    defaultValue: false,
                },

                nonReturnableConditions: {
                    type: Sequelize.TEXT,
                    allowNull: true,
                    defaultValue: null,
                },

                refundProcessingTime: {
                    type: Sequelize.STRING(100),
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
        // ⚠️ DO NOT add a named `uq_product_return_policies_product_id`
        //    index. The model intentionally declares uniqueness only via
        //    `unique: true` on the field; adding a second unique index
        //    would reintroduce the double-unique bug the model header
        //    explicitly says was fixed.
        await addIndexIfMissing(queryInterface, TABLE, ["productId"], {
            name: "productId",
            unique: true,
        });

        // ------------------- NON-UNIQUE INDEXES (stable names) -------------------
        // The model's indexes have no `name:` — Sequelize auto-generates
        // names that differ by dialect/version. These stable names are the
        // migration's target; the model should eventually be updated to
        // declare the same `name:` so sync() and db:migrate agree.
        await addIndexIfMissing(queryInterface, TABLE, ["returnable"], {
            name: "idx_product_return_policies_returnable",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["replacementAvailable"], {
            name: "idx_product_return_policies_replacement_available",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["refundAvailable"], {
            name: "idx_product_return_policies_refund_available",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["cancellationAvailable"], {
            name: "idx_product_return_policies_cancellation_available",
        });
    },

    async down(queryInterface, Sequelize) {
        if (await tableExists(queryInterface, TABLE)) {
            await queryInterface.dropTable(TABLE);
        }
        // No ENUMs to drop.
    },
};