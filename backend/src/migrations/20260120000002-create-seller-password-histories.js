"use strict";

/**
 * Migration: create-seller-password-histories  (IDEMPOTENT)
 * Table:     seller_password_histories
 * Model:     src/models/SellerPasswordHistory.js
 *
 * Safe to re-run:
 *  - Skips createTable if the table already exists.
 *  - Skips addIndex if an index with that name already exists.
 *  - down() tolerates a missing table.
 *
 * Parity (unchanged from the non-idempotent version):
 *  - 7 columns, camelCase (model uses `underscored: false`).
 *  - 4 index names + field order match the model.
 *  - timestamps: true → explicit createdAt / updatedAt.
 *
 * INTENTIONAL non-FKs (do not "fix" these):
 *  - `sellerId` has NO physical FK.
 *  - `resetId` has NO physical FK (mutual-FK cycle with
 *    SellerPasswordReset). Joins are logical via the aliases in
 *    src/models/index.js.
 *
 * ENUMs on PostgreSQL are dropped explicitly in down().
 */

const TABLE = "seller_password_histories";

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
                    type: Sequelize.BIGINT.UNSIGNED,
                    autoIncrement: true,
                    primaryKey: true,
                    allowNull: false,
                },

                // NO physical FK — logical pointer only.
                sellerId: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false },

                passwordHash: { type: Sequelize.STRING(255), allowNull: false },

                changedBy: {
                    type: Sequelize.BIGINT.UNSIGNED,
                    allowNull: true,
                    defaultValue: null,
                },

                reason: {
                    type: Sequelize.ENUM(
                        "forgot_password",
                        "manual_change",
                        "admin_reset",
                        "security"
                    ),
                    allowNull: false,
                    defaultValue: "forgot_password",
                },

                // LOGICAL pointer only — NO references, NO onDelete.
                resetId: {
                    type: Sequelize.BIGINT.UNSIGNED,
                    allowNull: true,
                    defaultValue: null,
                },

                ipAddress: {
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
            });
        } else {
            // eslint-disable-next-line no-console
            console.warn(`[migration] ${TABLE} already exists — skipping createTable.`);
        }

        // ------------------- INDEXES (names + order match the model) -------------------
        await addIndexIfMissing(queryInterface, TABLE, ["sellerId"], {
            name: "idx_seller_password_histories_seller_id",
        });
        await addIndexIfMissing(
            queryInterface,
            TABLE,
            ["sellerId", "createdAt"],
            { name: "idx_seller_password_histories_seller_created_at" }
        );
        await addIndexIfMissing(queryInterface, TABLE, ["resetId"], {
            name: "idx_seller_password_histories_reset_id",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["reason"], {
            name: "idx_seller_password_histories_reason",
        });
    },

    async down(queryInterface, Sequelize) {
        if (await tableExists(queryInterface, TABLE)) {
            await queryInterface.dropTable(TABLE);
        }

        if (queryInterface.sequelize.getDialect() === "postgres") {
            await queryInterface.sequelize.query(
                'DROP TYPE IF EXISTS "enum_seller_password_histories_reason";'
            );
        }
    },
};