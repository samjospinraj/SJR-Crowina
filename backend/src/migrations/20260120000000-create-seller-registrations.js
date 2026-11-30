"use strict";

/**
 * Migration: create-seller-registrations  (IDEMPOTENT)
 * Table:     seller_registrations
 * Model:     src/models/SellerRegistration.js
 *
 * Safe to re-run:
 *  - Skips createTable if the table already exists.
 *  - Skips addIndex if an index with that name already exists.
 *  - down() is also tolerant of a missing table.
 *
 * ⚠️  If you run this against a DB where `sequelize.sync()` already
 *     created the table, the columns from the model will be present
 *     but any column the model has and this migration doesn't emit
 *     will NOT be created — this migration only creates the schema
 *     it declares. Reconcile drift with `SHOW COLUMNS` if needed.
 */

const TABLE = "seller_registrations";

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
                firstName:          { type: Sequelize.STRING(50),  allowNull: false },
                lastName:           { type: Sequelize.STRING(50),  allowNull: false },
                storeName:          { type: Sequelize.STRING(100), allowNull: false },
                email:              { type: Sequelize.STRING(255), allowNull: false },
                phone:              { type: Sequelize.STRING(20),  allowNull: false },
                passwordHash:       { type: Sequelize.STRING(255), allowNull: false },
                verificationMethod: {
                    type: Sequelize.ENUM("email", "sms", "whatsapp", "telegram"),
                    allowNull: false,
                    defaultValue: "email",
                },
                verified: {
                    type: Sequelize.BOOLEAN,
                    allowNull: false,
                    defaultValue: false,
                },
                telegramChatId:             { type: Sequelize.STRING(100), allowNull: true, defaultValue: null },
                telegramLinkToken:          { type: Sequelize.STRING(120), allowNull: true, defaultValue: null },
                telegramLinkTokenExpiresAt: { type: Sequelize.DATE,        allowNull: true, defaultValue: null },
                expiresAt:                  { type: Sequelize.DATE,        allowNull: false },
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
            // Table pre-existed (likely from sequelize.sync()).
            // We do NOT touch its columns here — reconcile with SHOW COLUMNS.
            // eslint-disable-next-line no-console
            console.warn(`[migration] ${TABLE} already exists — skipping createTable.`);
        }

        // ---------- UNIQUE INDEXES ----------
        await addIndexIfMissing(queryInterface, TABLE, ["email"], {
            name: "uq_seller_registrations_email", unique: true,
        });
        await addIndexIfMissing(queryInterface, TABLE, ["phone"], {
            name: "uq_seller_registrations_phone", unique: true,
        });
        await addIndexIfMissing(queryInterface, TABLE, ["telegramLinkToken"], {
            name: "uq_seller_registrations_telegram_link_token", unique: true,
        });

        // ---------- NON-UNIQUE INDEXES ----------
        await addIndexIfMissing(queryInterface, TABLE, ["expiresAt"], {
            name: "idx_seller_registrations_expires_at",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["telegramChatId"], {
            name: "idx_seller_registrations_telegram_chat_id",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["verified"], {
            name: "idx_seller_registrations_verified",
        });
    },

    async down(queryInterface, Sequelize) {
        if (await tableExists(queryInterface, TABLE)) {
            await queryInterface.dropTable(TABLE);
        }
        if (queryInterface.sequelize.getDialect() === "postgres") {
            await queryInterface.sequelize.query(
                'DROP TYPE IF EXISTS "enum_seller_registrations_verificationMethod";'
            );
        }
    },
};