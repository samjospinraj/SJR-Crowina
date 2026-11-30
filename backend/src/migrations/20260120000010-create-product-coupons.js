"use strict";

/**
 * Migration: create-product-coupons  (IDEMPOTENT)
 * Table:     ProductCoupons   ← MIXED CASE, matches the model verbatim.
 * Model:     src/models/seller/product/ProductCoupon.js
 *
 * ⚠️ TWO THINGS THAT ARE EASY TO GET WRONG — read before editing:
 *
 * 1. UNIQUE INDEX NAMES.
 *    The model declares `unique: true` on the FIELDS productId and
 *    code, and does NOT list uq_* entries in `indexes`. Sequelize's
 *    sync() therefore creates unique indexes named after the fields:
 *        "productId"  and  "code".
 *    This migration does the same so that sync() and the migration
 *    agree. If you rename them to uq_product_coupons_*, sync() will
 *    add a SECOND unique index under the field name and you will
 *    have duplicates again (that was the original bug).
 *
 * 2. TABLE NAME CASE.
 *    The model says "ProductCoupons" (mixed case). This migration
 *    matches. On Windows/MySQL this is case-insensitive, but on
 *    Linux or PostgreSQL, "ProductCoupons" ≠ "product_coupons" ≠
 *    "productcoupons". If you want to normalize the name, change
 *    BOTH the model's `tableName` AND `TABLE` below, in one commit.
 *
 * Safe to re-run:
 *  - Skips createTable if the table already exists.
 *  - Skips addIndex if an index with that name already exists.
 *  - down() tolerates a missing table.
 *
 * Parity verified against the model:
 *  - UUID primary key (DataTypes.UUIDV4).
 *  - 14 columns + createdAt/updatedAt, camelCase.
 *  - deletedAt is NOT emitted (model is not paranoid).
 *  - DECIMAL(12,2) for money fields; INTEGER for limits.
 *  - JSON for applicableProducts / applicableCategories.
 *  - discountType ENUM(FLAT, PERCENTAGE).
 *  - 4 non-unique indexes + 2 unique (field-named).
 *
 * ENUMs on PostgreSQL are dropped explicitly in down().
 */

const TABLE = "ProductCoupons";

const DISCOUNT_TYPES = ["FLAT", "PERCENTAGE"];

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

                // Unique handled below via an index named "productId"
                // (matches sync() output from `unique: true` on the field).
                productId: { type: Sequelize.UUID, allowNull: false },

                enabled: {
                    type: Sequelize.BOOLEAN,
                    allowNull: false,
                    defaultValue: false,
                },

                // Unique handled below via an index named "code".
                code: {
                    type: Sequelize.STRING(80),
                    allowNull: true,
                    defaultValue: null,
                },

                minimumOrderValue: {
                    type: Sequelize.DECIMAL(12, 2),
                    allowNull: false,
                    defaultValue: 0,
                },

                discount: {
                    type: Sequelize.DECIMAL(12, 2),
                    allowNull: true,
                    defaultValue: null,
                },

                maximumDiscount: {
                    type: Sequelize.DECIMAL(12, 2),
                    allowNull: true,
                    defaultValue: null,
                },

                discountType: {
                    type: Sequelize.ENUM(...DISCOUNT_TYPES),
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

                usageLimit: {
                    type: Sequelize.INTEGER,
                    allowNull: true,
                    defaultValue: null,
                },

                perUserLimit: {
                    type: Sequelize.INTEGER,
                    allowNull: true,
                    defaultValue: 1,
                },

                applicableProducts: {
                    type: Sequelize.JSON,
                    allowNull: true,
                    defaultValue: null,
                },

                applicableCategories: {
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

        // ------------------- UNIQUE INDEXES -------------------
        // ⚠️ Names MUST be "productId" and "code" to match sync()'s
        //    output for `unique: true` on the field. Do NOT rename
        //    them to uq_product_coupons_* unless you ALSO change the
        //    model to declare them in `indexes: []` and remove
        //    `unique: true` from the fields.
        await addIndexIfMissing(queryInterface, TABLE, ["productId"], {
            name: "productId",
            unique: true,
        });
        await addIndexIfMissing(queryInterface, TABLE, ["code"], {
            name: "code",
            unique: true,
        });

        // ------------------- NON-UNIQUE INDEXES (match the model) -------------------
        await addIndexIfMissing(queryInterface, TABLE, ["enabled"], {
            name: "idx_product_coupons_enabled",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["startDate"], {
            name: "idx_product_coupons_start_date",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["endDate"], {
            name: "idx_product_coupons_end_date",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["discountType"], {
            name: "idx_product_coupons_discount_type",
        });
    },

    async down(queryInterface, Sequelize) {
        if (await tableExists(queryInterface, TABLE)) {
            await queryInterface.dropTable(TABLE);
        }

        if (queryInterface.sequelize.getDialect() === "postgres") {
            await queryInterface.sequelize.query(
                'DROP TYPE IF EXISTS "enum_ProductCoupons_discountType";'
            );
        }
    },
};