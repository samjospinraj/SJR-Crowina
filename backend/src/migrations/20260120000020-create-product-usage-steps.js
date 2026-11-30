"use strict";

/**
 * Migration: create-product-usage-steps  (IDEMPOTENT)
 * Table:     ProductUsageSteps   ← MIXED CASE, matches the model verbatim.
 * Model:     src/models/seller/product/ProductUsageStep.js
 *
 * ⚠️ THREE FLAGS — read before editing:
 *
 * 1. INDEX NAMES USE A DIFFERENT CONVENTION FROM THE REST OF THE SERIES.
 *    This table names its indexes `product_usage_steps_*` (matching the
 *    snake_case form of the table name), NOT `idx_product_usage_steps_*`
 *    or `uq_product_usage_steps_*` like the other product/* tables.
 *
 *    DO NOT "normalize" them to the idx_/uq_ convention. The model uses
 *    these exact names; sync() would generate the same names (because
 *    the model provides them explicitly), so the migration must match
 *    verbatim or you'll get duplicate indexes on the next sync() run.
 *
 *    This naming is actually CLEANER than the rest of the series — it's
 *    just inconsistent with the other tables. Flag for the cleanup PR
 *    if you decide to standardize the whole project's index naming.
 *
 * 2. TABLE NAME CASE. "ProductUsageSteps" (mixed case). This migration
 *    matches it verbatim. On Windows/MySQL this is case-insensitive;
 *    on Linux/PostgreSQL it is case-sensitive. Normalize later by
 *    changing model `tableName` AND `TABLE` below in the same commit,
 *    plus a rename migration for existing data.
 *
 * 3. NO `deletedAt` — model is NOT paranoid.
 *
 * NOTE: The model's `beforeBulkCreate` hook auto-assigns stepNumber
 * when it's missing — but ONLY when bulkCreate is called with
 * individualHooks: false. If the service uses individualHooks: true,
 * the hook does not fire, beforeValidate defaults each row to 1, and
 * the unique index (productId, stepNumber) will reject the second row.
 * That's a SERVICE-layer concern, not a migration concern. The DB
 * correctly emits the composite unique index as a backstop.
 *
 * Safe to re-run:
 *  - Skips createTable if the table already exists.
 *  - Skips addIndex if an index with that name already exists.
 *  - down() tolerates a missing table.
 *
 * Parity verified against the model:
 *  - UUID primary key (DataTypes.UUIDV4).
 *  - 4 columns + createdAt/updatedAt, camelCase.
 *  - 1 STRING(150) NOT NULL, 1 TEXT NOT NULL, 1 INTEGER NOT NULL.
 *  - 2 indexes: 1 non-unique on (productId), 1 unique on (productId, stepNumber).
 *
 * INTENTIONAL non-FK on productId.
 *
 * ENUMs: none here.
 */

const TABLE = "ProductUsageSteps";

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
                    allowNull: false,
                    primaryKey: true,
                },

                // NO physical FK, NO single-column unique.
                // Composite uniqueness on (productId, stepNumber) below.
                productId: { type: Sequelize.UUID, allowNull: false },

                stepNumber: {
                    type: Sequelize.INTEGER,
                    allowNull: false,
                },

                title: {
                    type: Sequelize.STRING(150),
                    allowNull: false,
                },

                description: {
                    type: Sequelize.TEXT,
                    allowNull: false,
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

        // ------------------- INDEXES (names MUST match the model verbatim) -------------------
        // ⚠️ DO NOT rename these to idx_product_usage_steps_* / uq_product_usage_steps_*.
        //    The model uses `product_usage_steps_*` and sync() would produce the
        //    same names. Renaming here would create duplicates on the next
        //    sync() run.
        await addIndexIfMissing(queryInterface, TABLE, ["productId"], {
            name: "product_usage_steps_product_id",
        });
        await addIndexIfMissing(
            queryInterface,
            TABLE,
            ["productId", "stepNumber"],
            {
                name: "product_usage_steps_product_id_step_number",
                unique: true,
            }
        );
    },

    async down(queryInterface, Sequelize) {
        if (await tableExists(queryInterface, TABLE)) {
            await queryInterface.dropTable(TABLE);
        }
        // No ENUMs to drop.
    },
};