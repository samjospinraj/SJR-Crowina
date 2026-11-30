"use strict";

/**
 * Migration: create-products  (IDEMPOTENT)
 * Table:     products
 * Model:     src/models/seller/product/Product.js
 *
 * Safe to re-run:
 *  - Skips createTable if the table already exists.
 *  - Skips addIndex if an index with that name already exists.
 *  - down() tolerates a missing table.
 *
 * Parity verified against the model, including:
 *  - UUID primary key (DataTypes.UUIDV4).
 *  - 30 columns, camelCase names.
 *  - `deletedAt` is NOT emitted (model has no `paranoid: true`).
 *  - status ENUM has 5 values, default "DRAFT".
 *  - price / oldPrice are DECIMAL(12,2); discountPercent / taxPercent
 *    are DECIMAL(5,2); currency defaults to "INR".
 *  - manufacturingDate / expiryDate are DATEONLY, not DATE.
 *  - tags is JSON (dialect-dependent: JSONB-ish on PG, JSON on MySQL,
 *    TEXT on SQLite) — matches DataTypes.JSON in the model.
 *  - uq_products_sku is a plain UNIQUE index (allows multiple NULLs
 *    on MySQL and PostgreSQL alike).
 *
 * INTENTIONAL non-FKs (matches the model — do not "fix"):
 *  - sellerId, categoryId, subcategoryId, subSubcategoryId have no
 *    `references`. FKs are logical only; service code enforces them.
 *
 * ENUMs on PostgreSQL are dropped explicitly in down().
 */

const TABLE = "products";

const PRODUCT_STATUSES = [
    "DRAFT",
    "PENDING",
    "ACTIVE",
    "INACTIVE",
    "REJECTED",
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

                // NO physical FK — logical pointer only.
                sellerId: {
                    type: Sequelize.BIGINT.UNSIGNED,
                    allowNull: false,
                },

                productType: { type: Sequelize.STRING(40), allowNull: false },

                // NO physical FK — logical pointer only.
                categoryId: { type: Sequelize.UUID, allowNull: false },

                subcategoryId: {
                    type: Sequelize.UUID,
                    allowNull: true,
                    defaultValue: null,
                },

                subSubcategoryId: {
                    type: Sequelize.UUID,
                    allowNull: true,
                    defaultValue: null,
                },

                name: { type: Sequelize.STRING(180), allowNull: false },

                brand: { type: Sequelize.STRING(120), allowNull: true, defaultValue: null },
                sku:   { type: Sequelize.STRING(100), allowNull: true, defaultValue: null },

                batchNumber: {
                    type: Sequelize.STRING(100),
                    allowNull: true,
                    defaultValue: null,
                },
                fssaiLicenseNumber: {
                    type: Sequelize.STRING(100),
                    allowNull: true,
                    defaultValue: null,
                },

                status: {
                    type: Sequelize.ENUM(...PRODUCT_STATUSES),
                    allowNull: false,
                    defaultValue: "DRAFT",
                },

                price: {
                    type: Sequelize.DECIMAL(12, 2),
                    allowNull: false,
                },
                oldPrice: {
                    type: Sequelize.DECIMAL(12, 2),
                    allowNull: true,
                    defaultValue: null,
                },
                discountPercent: {
                    type: Sequelize.DECIMAL(5, 2),
                    allowNull: true,
                    defaultValue: null,
                },
                taxPercent: {
                    type: Sequelize.DECIMAL(5, 2),
                    allowNull: true,
                    defaultValue: null,
                },

                currency: {
                    type: Sequelize.STRING(10),
                    allowNull: false,
                    defaultValue: "INR",
                },

                stockQuantity: {
                    type: Sequelize.INTEGER,
                    allowNull: false,
                    defaultValue: 0,
                },
                lowStockAlert: {
                    type: Sequelize.INTEGER,
                    allowNull: false,
                    defaultValue: 5,
                },
                minimumOrderQty: {
                    type: Sequelize.INTEGER,
                    allowNull: false,
                    defaultValue: 1,
                },

                unit: {
                    type: Sequelize.STRING(40),
                    allowNull: false,
                    defaultValue: "PCS",
                },

                badge: {
                    type: Sequelize.STRING(60),
                    allowNull: true,
                    defaultValue: null,
                },

                tags: {
                    type: Sequelize.JSON,
                    allowNull: true,
                    defaultValue: null,
                },

                shortDescription: {
                    type: Sequelize.STRING(500),
                    allowNull: true,
                    defaultValue: null,
                },

                description: {
                    type: Sequelize.TEXT,
                    allowNull: false,
                },

                manufacturingDate: {
                    type: Sequelize.DATEONLY,
                    allowNull: true,
                    defaultValue: null,
                },
                expiryDate: {
                    type: Sequelize.DATEONLY,
                    allowNull: true,
                    defaultValue: null,
                },

                manufacturer: {
                    type: Sequelize.STRING(180),
                    allowNull: true,
                    defaultValue: null,
                },
                countryOfOrigin: {
                    type: Sequelize.STRING(100),
                    allowNull: true,
                    defaultValue: null,
                },

                isDraft: {
                    type: Sequelize.BOOLEAN,
                    allowNull: false,
                    defaultValue: true,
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

                // NO deletedAt — the model is not paranoid.
            });
        } else {
            // eslint-disable-next-line no-console
            console.warn(`[migration] ${TABLE} already exists — skipping createTable.`);
        }

        // ------------------- INDEXES (names + order match the model verbatim) -------------------
        await addIndexIfMissing(queryInterface, TABLE, ["sellerId"], {
            name: "idx_products_seller_id",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["productType"], {
            name: "idx_products_product_type",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["categoryId"], {
            name: "idx_products_category_id",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["subcategoryId"], {
            name: "idx_products_subcategory_id",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["subSubcategoryId"], {
            name: "idx_products_sub_subcategory_id",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["status"], {
            name: "idx_products_status",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["sku"], {
            name: "uq_products_sku",
            unique: true,
        });
        await addIndexIfMissing(queryInterface, TABLE, ["batchNumber"], {
            name: "idx_products_batch_number",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["fssaiLicenseNumber"], {
            name: "idx_products_fssai_license_number",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["currency"], {
            name: "idx_products_currency",
        });
    },

    async down(queryInterface, Sequelize) {
        if (await tableExists(queryInterface, TABLE)) {
            await queryInterface.dropTable(TABLE);
        }

        if (queryInterface.sequelize.getDialect() === "postgres") {
            await queryInterface.sequelize.query(
                'DROP TYPE IF EXISTS "enum_products_status";'
            );
        }
    },
};