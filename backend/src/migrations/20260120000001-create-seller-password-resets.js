"use strict";

/**
 * Migration: create-seller-password-resets  (IDEMPOTENT)
 * Table:     seller_password_resets
 * Model:     src/models/SellerPasswordReset.js
 *
 * Safe to re-run:
 *  - Skips createTable if the table already exists.
 *  - Skips addIndex if an index with that name already exists.
 *  - down() tolerates a missing table.
 *
 * Parity (unchanged from the non-idempotent version):
 *  - 21 columns, camelCase (model uses `underscored: false`).
 *  - 11 index names + field order match the model.
 *  - timestamps: true → explicit createdAt / updatedAt.
 *
 * INTENTIONAL non-FKs (do not "fix" these):
 *  - `sellerId` has NO physical FK.
 *  - `passwordHistoryId` has NO physical FK (mutual-FK cycle with
 *    SellerPasswordHistory). Joins are logical via the aliases in
 *    src/models/index.js.
 *
 * ENUMs on PostgreSQL are dropped explicitly in down().
 */

const TABLE = "seller_password_resets";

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

                email:     { type: Sequelize.STRING(255), allowNull: false },
                tokenHash: { type: Sequelize.STRING(255), allowNull: false },

                otpHash: {
                    type: Sequelize.STRING(255),
                    allowNull: true,
                    defaultValue: null,
                },

                channel: {
                    type: Sequelize.ENUM("email", "sms", "whatsapp", "telegram"),
                    allowNull: false,
                    defaultValue: "email",
                },

                telegramChatId: {
                    type: Sequelize.STRING(100),
                    allowNull: true,
                    defaultValue: null,
                },

                requestedAt: {
                    type: Sequelize.DATE,
                    allowNull: false,
                    defaultValue: Sequelize.literal("CURRENT_TIMESTAMP"),
                },

                resendAllowedAt: {
                    type: Sequelize.DATE,
                    allowNull: true,
                    defaultValue: null,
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

                verifiedViaToken: {
                    type: Sequelize.BOOLEAN,
                    allowNull: false,
                    defaultValue: false,
                },

                status: {
                    type: Sequelize.ENUM(
                        "pending",
                        "verified",
                        "used",
                        "expired",
                        "cancelled",
                        "locked"
                    ),
                    allowNull: false,
                    defaultValue: "pending",
                },

                verifiedAt:  { type: Sequelize.DATE, allowNull: true, defaultValue: null },
                usedAt:      { type: Sequelize.DATE, allowNull: true, defaultValue: null },
                cancelledAt: { type: Sequelize.DATE, allowNull: true, defaultValue: null },
                cancelledBy: { type: Sequelize.BIGINT.UNSIGNED, allowNull: true, defaultValue: null },

                // LOGICAL pointer only — NO references, NO onDelete.
                passwordHistoryId: {
                    type: Sequelize.BIGINT.UNSIGNED,
                    allowNull: true,
                    defaultValue: null,
                },

                ipAddress: {
                    type: Sequelize.STRING(100),
                    allowNull: true,
                    defaultValue: null,
                },

                userAgent: {
                    type: Sequelize.STRING(2000),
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
            name: "idx_seller_password_resets_seller_id",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["email"], {
            name: "idx_seller_password_resets_email",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["tokenHash"], {
            name: "idx_seller_password_resets_token_hash",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["status"], {
            name: "idx_seller_password_resets_status",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["expiresAt"], {
            name: "idx_seller_password_resets_expires_at",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["requestedAt"], {
            name: "idx_seller_password_resets_requested_at",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["resendAllowedAt"], {
            name: "idx_seller_password_resets_resend_allowed_at",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["sellerId", "status"], {
            name: "idx_seller_password_resets_seller_status",
        });
        await addIndexIfMissing(
            queryInterface,
            TABLE,
            ["sellerId", "channel", "status"],
            { name: "idx_seller_password_resets_seller_channel_status" }
        );
        await addIndexIfMissing(queryInterface, TABLE, ["sellerId", "createdAt"], {
            name: "idx_seller_password_resets_seller_created_at",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["email", "status"], {
            name: "idx_seller_password_resets_email_status",
        });
    },

    async down(queryInterface, Sequelize) {
        if (await tableExists(queryInterface, TABLE)) {
            await queryInterface.dropTable(TABLE);
        }

        if (queryInterface.sequelize.getDialect() === "postgres") {
            await queryInterface.sequelize.query(
                'DROP TYPE IF EXISTS "enum_seller_password_resets_channel";'
            );
            await queryInterface.sequelize.query(
                'DROP TYPE IF EXISTS "enum_seller_password_resets_status";'
            );
        }
    },
};