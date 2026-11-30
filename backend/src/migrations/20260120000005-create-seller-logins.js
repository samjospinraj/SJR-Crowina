"use strict";

/**
 * Migration: create-seller-logins  (IDEMPOTENT)
 * Table:     seller_logins
 * Model:     src/models/SellerLogin.js
 *
 * Safe to re-run:
 *  - Skips createTable if the table already exists.
 *  - Skips addIndex if an index with that name already exists.
 *  - down() tolerates a missing table.
 *
 * Parity (unchanged from the non-idempotent version):
 *  - 13 columns, camelCase (model uses `underscored: false`).
 *  - 10 index names + field order match the model verbatim.
 *    NOTE: index names use the `*_idx` SUFFIX convention here
 *    (seller_logins_*_idx), unlike the other feature tables which use
 *    the `idx_*` PREFIX. Copied verbatim — do NOT normalize.
 *  - `status` ENUM has 6 values including "logged_out".
 *
 * INTENTIONAL non-FK:
 *  - `sellerId` has NO physical FK. The association in
 *    src/models/index.js must use `constraints: false`.
 *
 * ENUMs on PostgreSQL are dropped explicitly in down().
 */

const TABLE = "seller_logins";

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

                verificationMethod: {
                    type: Sequelize.ENUM("email", "sms", "whatsapp", "telegram"),
                    allowNull: false,
                    defaultValue: "email",
                },

                loginStartedAt: {
                    type: Sequelize.DATE,
                    allowNull: false,
                    defaultValue: Sequelize.literal("CURRENT_TIMESTAMP"),
                },

                otpSentAt:     { type: Sequelize.DATE, allowNull: true, defaultValue: null },
                otpVerifiedAt: { type: Sequelize.DATE, allowNull: true, defaultValue: null },
                loginAt:       { type: Sequelize.DATE, allowNull: true, defaultValue: null },
                logoutAt:      { type: Sequelize.DATE, allowNull: true, defaultValue: null },

                status: {
                    type: Sequelize.ENUM(
                        "pending",
                        "success",
                        "failed",
                        "expired",
                        "locked",
                        "logged_out"
                    ),
                    allowNull: false,
                    defaultValue: "pending",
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

        // ------------------- INDEXES (names + order match the model verbatim) -------------------
        await addIndexIfMissing(queryInterface, TABLE, ["sellerId"], {
            name: "seller_logins_seller_id_idx",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["sellerId", "createdAt"], {
            name: "seller_logins_seller_created_idx",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["email"], {
            name: "seller_logins_email_idx",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["status"], {
            name: "seller_logins_status_idx",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["verificationMethod"], {
            name: "seller_logins_verification_method_idx",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["loginAt"], {
            name: "seller_logins_login_at_idx",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["loginStartedAt"], {
            name: "seller_logins_login_started_at_idx",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["otpVerifiedAt"], {
            name: "seller_logins_otp_verified_at_idx",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["sellerId", "status"], {
            name: "seller_logins_seller_status_idx",
        });
        await addIndexIfMissing(
            queryInterface,
            TABLE,
            ["sellerId", "verificationMethod", "status"],
            { name: "seller_logins_seller_method_status_idx" }
        );
    },

    async down(queryInterface, Sequelize) {
        if (await tableExists(queryInterface, TABLE)) {
            await queryInterface.dropTable(TABLE);
        }

        if (queryInterface.sequelize.getDialect() === "postgres") {
            await queryInterface.sequelize.query(
                'DROP TYPE IF EXISTS "enum_seller_logins_verificationMethod";'
            );
            await queryInterface.sequelize.query(
                'DROP TYPE IF EXISTS "enum_seller_logins_status";'
            );
        }
    },
};