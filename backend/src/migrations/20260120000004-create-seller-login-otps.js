"use strict";

/**
 * Migration: create-seller-login-otps  (IDEMPOTENT)
 * Table:     seller_login_otps
 * Model:     src/models/SellerLoginOtp.js
 *
 * Safe to re-run:
 *  - Skips createTable if the table already exists.
 *  - Skips addIndex if an index with that name already exists.
 *  - down() tolerates a missing table.
 *
 * Parity (unchanged from the non-idempotent version):
 *  - 12 columns, camelCase (model uses `underscored: false`).
 *  - 10 index names + field order match the model.
 *  - timestamps: true → explicit createdAt / updatedAt.
 *  - `channel` enum is ONLY ("email","telegram") and has NO default.
 *
 * INTENTIONAL non-FK:
 *  - `sellerId` has NO physical FK. The association in
 *    src/models/index.js must use `constraints: false`.
 *
 * ENUMs on PostgreSQL are dropped explicitly in down().
 */

const TABLE = "seller_login_otps";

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

                email: { type: Sequelize.STRING(255), allowNull: false },

                telegramChatId: {
                    type: Sequelize.STRING(100),
                    allowNull: true,
                    defaultValue: null,
                },

                // ONLY two values, NO default.
                channel: {
                    type: Sequelize.ENUM("email", "telegram"),
                    allowNull: false,
                },

                otpHash: { type: Sequelize.STRING(255), allowNull: false },

                sentAt: {
                    type: Sequelize.DATE,
                    allowNull: false,
                    defaultValue: Sequelize.literal("CURRENT_TIMESTAMP"),
                },

                expiresAt: { type: Sequelize.DATE, allowNull: false },

                attempts: {
                    type: Sequelize.INTEGER.UNSIGNED,
                    allowNull: false,
                    defaultValue: 0,
                },

                // Pinned literal — deterministic across envs.
                maxAttempts: {
                    type: Sequelize.INTEGER.UNSIGNED,
                    allowNull: false,
                    defaultValue: 5,
                },

                lockedUntil: {
                    type: Sequelize.DATE,
                    allowNull: true,
                    defaultValue: null,
                },

                verified: {
                    type: Sequelize.BOOLEAN,
                    allowNull: false,
                    defaultValue: false,
                },

                verifiedAt: {
                    type: Sequelize.DATE,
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
            name: "idx_seller_login_otps_seller_id",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["email"], {
            name: "idx_seller_login_otps_email",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["telegramChatId"], {
            name: "idx_seller_login_otps_telegram_chat_id",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["channel"], {
            name: "idx_seller_login_otps_channel",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["expiresAt"], {
            name: "idx_seller_login_otps_expires_at",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["sentAt"], {
            name: "idx_seller_login_otps_sent_at",
        });
        await addIndexIfMissing(
            queryInterface,
            TABLE,
            ["sellerId", "channel", "verified"],
            { name: "idx_seller_login_otps_seller_channel_verified" }
        );
        await addIndexIfMissing(
            queryInterface,
            TABLE,
            ["sellerId", "createdAt"],
            { name: "idx_seller_login_otps_seller_created_at" }
        );
        await addIndexIfMissing(
            queryInterface,
            TABLE,
            ["email", "channel", "verified"],
            { name: "idx_seller_login_otps_email_channel_verified" }
        );
        await addIndexIfMissing(
            queryInterface,
            TABLE,
            ["sellerId", "expiresAt"],
            { name: "idx_seller_login_otps_seller_expires_at" }
        );
    },

    async down(queryInterface, Sequelize) {
        if (await tableExists(queryInterface, TABLE)) {
            await queryInterface.dropTable(TABLE);
        }

        if (queryInterface.sequelize.getDialect() === "postgres") {
            await queryInterface.sequelize.query(
                'DROP TYPE IF EXISTS "enum_seller_login_otps_channel";'
            );
        }
    },
};