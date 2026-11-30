"use strict";

/**
 * Migration: create-product-warranties  (IDEMPOTENT)
 * Table:     ProductWarranties   ← MIXED CASE, matches the model verbatim.
 * Model:     src/models/seller/product/ProductWarranty.js
 *
 * ✅ productId UNIQUE IS DONE RIGHT.
 *    The model declares `unique: true` on the field and INTENTIONALLY
 *    omits productId from `indexes[]`. This is the correct pattern
 *    (same as ProductReturnPolicy / ProductReward).
 *
 *    The migration emits exactly ONE unique index named `productId`
 *    (matching sync()'s output for the field-level `unique: true`).
 *    Do NOT add `uq_product_warranties_product_id` — that would
 *    reintroduce the double-unique bug the model header explicitly
 *    says was fixed.
 *
 * ⚠️ TWO FLAGS — read before editing:
 *
 * 1. UNNAMED INDEX IN THE MODEL.
 *    The model's `indexes` array has one entry with no `name:`:
 *        [{ fields: ["available"] }]
 *    Sequelize's sync() will auto-generate a name that differs by
 *    dialect and version. This migration uses the stable name:
 *        idx_product_warranties_available
 *    If `sync()` is still in the boot path, `sync({ alter: true })`
 *    will add a DUPLICATE index under its own auto-generated name.
 *
 * 2. TABLE NAME CASE. "ProductWarranties" (mixed case). This
 *    migration matches it verbatim. On Windows/MySQL this is
 *    case-insensitive; on Linux/PostgreSQL it is case-sensitive.
 *    Normalize later by changing model `tableName` AND `TABLE`
 *    below in the same commit, plus a rename migration for
 *    existing data.
 *
 * 3. NO `deletedAt` — model is NOT paranoid.
 *
 * Safe to re-run:
 *  - Skips createTable if the table already exists.
 *  - Skips addIndex if an index with that name already exists.
 *  - down() tolerates a missing table.
 *
 * Parity verified against the model:
 *  - UUID primary key (DataTypes.UUIDV4).
 *  - 9 columns + createdAt/updatedAt, camelCase.
 *  - 1 BOOLEAN NOT NULL, 2 STRING(80), 1 STRING(180), 1 STRING(500),
 *    3 TEXT.
 *  - ONE non-unique index (stable-named) + ONE unique on productId.
 *
 * INTENTIONAL non-FK on productId.
 *
 * ENUMs: none here.
 */

const TABLE = "ProductWarranties";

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

                available: {
                    type: Sequelize.BOOLEAN,
                    allowNull: false,
                    defaultValue: false,
                },

                duration: {
                    type: Sequelize.STRING(80),
                    allowNull: true,
                    defaultValue: null,
                },

                type: {
                    type: Sequelize.STRING(80),
                    allowNull: true,
                    defaultValue: null,
                },

                provider: {
                    type: Sequelize.STRING(180),
                    allowNull: true,
                    defaultValue: null,
                },

                description: {
                    type: Sequelize.TEXT,
                    allowNull: true,
                    defaultValue: null,
                },

                conditions: {
                    type: Sequelize.TEXT,
                    allowNull: true,
                    defaultValue: null,
                },

                exclusions: {
                    type: Sequelize.TEXT,
                    allowNull: true,
                    defaultValue: null,
                },

                serviceCenter: {
                    type: Sequelize.STRING(500),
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
        // ⚠️ DO NOT add a named `uq_product_warranties_product_id` index.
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
        await addIndexIfMissing(queryInterface, TABLE, ["available"], {
            name: "idx_product_warranties_available",
        });
    },

    async down(queryInterface, Sequelize) {
        if (await tableExists(queryInterface, TABLE)) {
            await queryInterface.dropTable(TABLE);
        }
        // No ENUMs to drop.
    },
};