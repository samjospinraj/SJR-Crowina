"use strict";

/**
 * Migration: create-seller-otps  (IDEMPOTENT)
 * Table:     seller_otps
 * Model:     src/models/SellerOtp.js
 *
 * Safe to re-run:
 *  - Skips createTable if the table already exists.
 *  - Skips addIndex if an index with that name already exists.
 *  - down() tolerates a missing table.
 *
 * Parity (unchanged from the non-idempotent version):
 *  - 12 columns, camelCase (model uses `underscored: false`).
 *  - 8 index names + field order match the model.
 *  - timestamps: true → explicit createdAt / updatedAt.
 *
 * INTENTIONAL non-FK:
 *  - `registrationId` has NO physical FK. The model declares no
 *    `references`; the association in src/models/index.js must use
 *    `constraints: false`.
 *
 * ENUMs on PostgreSQL are dropped explicitly in down().
 */

const TABLE = "seller_otps";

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
                registrationId: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false },

                email:   { type: Sequelize.STRING(255), allowNull: false },
                otpHash: { type: Sequelize.STRING(255), allowNull: false },

                verificationMethod: {
                    type: Sequelize.ENUM("email", "sms", "whatsapp", "telegram"),
                    allowNull: false,
                    defaultValue: "email",
                },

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
        await addIndexIfMissing(queryInterface, TABLE, ["registrationId"], {
            name: "idx_seller_otps_registration_id",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["email"], {
            name: "idx_seller_otps_email",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["expiresAt"], {
            name: "idx_seller_otps_expires_at",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["sentAt"], {
            name: "idx_seller_otps_sent_at",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["registrationId", "verified"], {
            name: "idx_seller_otps_registration_verified",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["registrationId", "email"], {
            name: "idx_seller_otps_registration_email",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["registrationId", "createdAt"], {
            name: "idx_seller_otps_registration_created_at",
        });
        await addIndexIfMissing(
            queryInterface,
            TABLE,
            ["registrationId", "verificationMethod"],
            { name: "idx_seller_otps_registration_method" }
        );
    },

    async down(queryInterface, Sequelize) {
        if (await tableExists(queryInterface, TABLE)) {
            await queryInterface.dropTable(TABLE);
        }

        if (queryInterface.sequelize.getDialect() === "postgres") {
            await queryInterface.sequelize.query(
                'DROP TYPE IF EXISTS "enum_seller_otps_verificationMethod";'
            );
        }
    },
};