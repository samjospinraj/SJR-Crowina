"use strict";

/**
 * Migration: create-product-compliances  (IDEMPOTENT)
 * Table:     ProductCompliances   ← MIXED CASE, matches the model verbatim.
 * Model:     src/models/seller/product/ProductCompliance.js
 *
 * ⚠️ TABLE NAME IS "ProductCompliances", not "product_compliances".
 *    This is inconsistent with every other table in the project but
 *    it is what the model says. Do NOT lowercase it here — you would
 *    get a different table than Sequelize queries at runtime.
 *
 *    If you want to normalize the name later:
 *      1. rename the table in a dedicated migration,
 *      2. change `tableName` in the model,
 *      3. change TABLE below to match.
 *    Never do one without the other.
 *
 * Safe to re-run:
 *  - Skips createTable if the table already exists (case-sensitive
 *    on MySQL-in-Linux and always on PostgreSQL).
 *  - Skips addIndex if the index already exists.
 *  - down() tolerates a missing table.
 *
 * Parity verified against the model, including:
 *  - UUID primary key (DataTypes.UUIDV4).
 *  - 13 columns + createdAt/updatedAt, camelCase.
 *  - `deletedAt` is NOT emitted (model is not paranoid).
 *  - certifications is JSON (dialect-dependent).
 *  - uq_product_compliances_product_id is a UNIQUE index on
 *    productId (one compliance per product).
 *
 * INTENTIONAL non-FK:
 *  - `productId` has NO physical FK. The model declares no
 *    `references`; service code enforces the relationship. If you
 *    ever add a real FK, do it in a separate migration AND update
 *    the model — otherwise sync() and this migration diverge.
 *
 * ENUMs: none here.
 */

const TABLE = "ProductCompliances";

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
                // Unique index below enforces one compliance per product.
                productId: {
                    type: Sequelize.UUID,
                    allowNull: false,
                },

                certifications: {
                    type: Sequelize.JSON,
                    allowNull: true,
                    defaultValue: null,
                },

                bis: { type: Sequelize.STRING(120), allowNull: true, defaultValue: null },
                isi: { type: Sequelize.STRING(120), allowNull: true, defaultValue: null },
                ce:  { type: Sequelize.STRING(120), allowNull: true, defaultValue: null },
                rohs: { type: Sequelize.STRING(120), allowNull: true, defaultValue: null },
                fssai: { type: Sequelize.STRING(120), allowNull: true, defaultValue: null },

                countryOfOrigin: { type: Sequelize.STRING(100), allowNull: true, defaultValue: null },
                manufacturer:    { type: Sequelize.STRING(180), allowNull: true, defaultValue: null },
                importer:        { type: Sequelize.STRING(180), allowNull: true, defaultValue: null },
                license:         { type: Sequelize.STRING(120), allowNull: true, defaultValue: null },

                regulatoryInformation: { type: Sequelize.TEXT, allowNull: true, defaultValue: null },
                safetyInformation:     { type: Sequelize.TEXT, allowNull: true, defaultValue: null },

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

                // NO deletedAt — the model is not paranoid.
            });
        } else {
            // eslint-disable-next-line no-console
            console.warn(`[migration] ${TABLE} already exists — skipping createTable.`);
        }

        // ------------------- INDEXES (match the model) -------------------
        await addIndexIfMissing(queryInterface, TABLE, ["productId"], {
            name: "uq_product_compliances_product_id",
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