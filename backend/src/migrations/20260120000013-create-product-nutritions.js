"use strict";

/**
 * Migration: create-product-nutritions  (IDEMPOTENT)
 * Table:     ProductNutritions   ← MIXED CASE, matches the model verbatim.
 * Model:     src/models/seller/product/ProductNutrition.js
 *
 * ⚠️ FLAGS — read before editing:
 *
 * 1. TABLE NAME CASE. The model says "ProductNutritions"
 *    (mixed case, plural "mass noun"). This migration matches
 *    it verbatim. On Windows/MySQL this is case-insensitive;
 *    on Linux/PostgreSQL it is case-sensitive.
 *
 *    If you want to normalize later to "product_nutrition",
 *    change BOTH the model `tableName` AND `TABLE` below in the
 *    same commit, and add a follow-up rename migration for
 *    existing data. Never change one without the other.
 *
 * 2. DOUBLE UNIQUE INDEX ON productId. The model declares BOTH
 *        productId: { unique: true }                   (field-level)
 *    AND   indexes: [{ name: "uq_product_nutritions_product_id" }]
 *    Sequelize's sync() creates TWO unique indexes:
 *        "productId"                          (from `unique: true`)
 *        "uq_product_nutritions_product_id"   (from `indexes`)
 *    This migration reproduces both so the DB matches sync().
 *    That's the same shape as the ProductDetail bug — flag for a
 *    follow-up model cleanup (drop one of the two, and mirror
 *    the change here + a drop-index migration).
 *
 * 3. NO physical FK on productId. The model declares no
 *    `references`; service code enforces the relationship.
 *    Do NOT add a real FK in this migration — it would diverge
 *    from sync().
 *
 * 4. The model's `beforeValidate` hook enforces FOOD_DAIRY
 *    applicability at the app layer only (when the parent
 *    Product is eager-loaded). That is NOT a DB constraint;
 *    the migration correctly emits nothing for it.
 *
 * Safe to re-run:
 *  - Skips createTable if the table already exists.
 *  - Skips addIndex if an index with that name already exists.
 *  - down() tolerates a missing table.
 *
 * Parity verified against the model:
 *  - UUID primary key (DataTypes.UUIDV4).
 *  - 10 columns + createdAt/updatedAt, camelCase.
 *  - deletedAt is NOT emitted (model is not paranoid).
 *  - vegType ENUM has 4 values.
 *  - nutritionData is JSON (dialect-dependent).
 *  - 4 TEXT fields (ingredients, allergens, storageInstructions,
 *    + nutritionData is JSON not TEXT), 4 STRING(100) fields.
 *  - Two unique indexes on productId (see flag 2).
 *
 * ENUMs on PostgreSQL are dropped explicitly in down().
 */

const TABLE = "ProductNutritions";

const VEG_TYPES = [
    "VEG",
    "NON_VEG",
    "EGG",
    "NOT_APPLICABLE",
];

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

                vegType: {
                    type: Sequelize.ENUM(...VEG_TYPES),
                    allowNull: true,
                    defaultValue: null,
                },

                ingredients: {
                    type: Sequelize.TEXT,
                    allowNull: true,
                    defaultValue: null,
                },

                allergens: {
                    type: Sequelize.TEXT,
                    allowNull: true,
                    defaultValue: null,
                },

                nutritionData: {
                    type: Sequelize.JSON,
                    allowNull: true,
                    defaultValue: null,
                },

                servingSize: {
                    type: Sequelize.STRING(100),
                    allowNull: true,
                    defaultValue: null,
                },

                netQuantity: {
                    type: Sequelize.STRING(100),
                    allowNull: true,
                    defaultValue: null,
                },

                batchNumber: {
                    type: Sequelize.STRING(100),
                    allowNull: true,
                    defaultValue: null,
                },

                fssaiLicense: {
                    type: Sequelize.STRING(100),
                    allowNull: true,
                    defaultValue: null,
                },

                storageInstructions: {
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

        // ------------------- UNIQUE INDEXES (two — see flag 2) -------------------

        // 1) From `unique: true` on the field.
        //    Sequelize names this index after the field: "productId".
        await addIndexIfMissing(queryInterface, TABLE, ["productId"], {
            name: "productId",
            unique: true,
        });

        // 2) From `indexes: [{ name: "uq_product_nutritions_product_id", ... }]`.
        await addIndexIfMissing(queryInterface, TABLE, ["productId"], {
            name: "uq_product_nutritions_product_id",
            unique: true,
        });
    },

    async down(queryInterface, Sequelize) {
        if (await tableExists(queryInterface, TABLE)) {
            await queryInterface.dropTable(TABLE);
        }

        if (queryInterface.sequelize.getDialect() === "postgres") {
            await queryInterface.sequelize.query(
                'DROP TYPE IF EXISTS "enum_ProductNutritions_vegType";'
            );
        }
    },
};