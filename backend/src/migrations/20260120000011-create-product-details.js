"use strict";

/**
 * Migration: create-product-details  (IDEMPOTENT)
 * Table:     ProductDetails   ← MIXED CASE, matches the model verbatim.
 * Model:     src/models/seller/product/ProductDetail.js
 *
 * ⚠️ THREE FLAGS — read before editing:
 *
 * 1. TABLE NAME CASE. The model says "ProductDetails" (mixed case).
 *    This migration matches. On Windows/MySQL this is case-insensitive;
 *    on Linux and PostgreSQL it is case-sensitive. If you normalize the
 *    name later, change BOTH the model's `tableName` AND `TABLE` below
 *    in the same commit — never one without the other.
 *
 * 2. DOUBLE UNIQUE INDEX ON productId. The model declares BOTH
 *        productId: { unique: true }              (field-level)
 *    AND   indexes: [{ name: "uq_product_details_product_id", ... }]
 *    Sequelize's sync() creates TWO unique indexes:
 *        "productId"                        (from `unique: true`)
 *        "uq_product_details_product_id"    (from `indexes`)
 *    This migration reproduces both so the DB matches sync() output.
 *    That is the SAME shape as the ProductCoupon bug the project
 *    header says was fixed — flag for a follow-up model cleanup
 *    (drop one of the two, and mirror the change here).
 *
 * 3. NO physical FK on productId. The model declares no `references`;
 *    service code enforces the relationship. Do NOT add a real FK in
 *    this migration — that would diverge from sync().
 *
 * Safe to re-run:
 *  - Skips createTable if the table already exists.
 *  - Skips addIndex if an index with that name already exists.
 *  - down() tolerates a missing table.
 *
 * Parity verified against the model:
 *  - UUID primary key (DataTypes.UUIDV4).
 *  - 11 columns + createdAt/updatedAt, camelCase.
 *  - deletedAt is NOT emitted (model is not paranoid).
 *  - 8 TEXT fields, 2 JSON fields (highlights, features).
 *  - Unique index on productId — twice (see flag 2).
 */

const TABLE = "ProductDetails";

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

                // Unique handled below via BOTH indexes (see flag 2).
                // NO physical FK — logical pointer only.
                productId: { type: Sequelize.UUID, allowNull: false },

                ingredients:          { type: Sequelize.TEXT, allowNull: true, defaultValue: null },
                benefits:             { type: Sequelize.TEXT, allowNull: true, defaultValue: null },
                usage:                { type: Sequelize.TEXT, allowNull: true, defaultValue: null },
                careInstructions:     { type: Sequelize.TEXT, allowNull: true, defaultValue: null },
                safetyWarning:        { type: Sequelize.TEXT, allowNull: true, defaultValue: null },
                whatsInTheBox:        { type: Sequelize.TEXT, allowNull: true, defaultValue: null },
                materials:            { type: Sequelize.TEXT, allowNull: true, defaultValue: null },
                importantInformation: { type: Sequelize.TEXT, allowNull: true, defaultValue: null },

                highlights: {
                    type: Sequelize.JSON,
                    allowNull: true,
                    defaultValue: null,
                },

                features: {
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

        // ------------------- UNIQUE INDEXES (two — see flag 2) -------------------

        // 1) From `unique: true` on the field.
        //    Sequelize names this index after the field: "productId".
        await addIndexIfMissing(queryInterface, TABLE, ["productId"], {
            name: "productId",
            unique: true,
        });

        // 2) From `indexes: [{ name: "uq_product_details_product_id", ... }]`.
        await addIndexIfMissing(queryInterface, TABLE, ["productId"], {
            name: "uq_product_details_product_id",
            unique: true,
        });
    },

    async down(queryInterface, Sequelize) {
        if (await tableExists(queryInterface, TABLE)) {
            await queryInterface.dropTable(TABLE);
        }
        // No ENUMs to drop.
    },
};