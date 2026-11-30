"use strict";

/**
 * Migration: create-sellers  (IDEMPOTENT)
 * Table:     sellers
 * Model:     src/models/Seller.js (ACTIVE version, underscored: false)
 *
 * Safe to re-run:
 *  - Skips createTable if the table already exists.
 *  - Skips addIndex if an index with that name already exists.
 *  - down() tolerates a missing table.
 *
 * ⚠️ If the pre-existing `sellers` table was created with snake_case
 *    columns, this migration will record "applied" but the active model
 *    will fail at runtime. Check `SHOW COLUMNS FROM sellers` before
 *    running. If you see first_name / store_name / …, stop and use the
 *    snake_case migration + flip `underscored` in Seller.js instead.
 *
 * Parity (unchanged from the non-idempotent version):
 *  - 30 columns, camelCase (model uses `underscored: false`).
 *  - 11 index names + field order match the model.
 *  - timestamps: true → explicit createdAt / updatedAt.
 *  - ENUMs: role (1), verificationMethod (4), status (4).
 *
 * INTENTIONAL non-FKs:
 *  - approvedBy / rejectedBy / suspendedBy / reactivatedBy / updatedBy
 *    have no `references`.
 *
 * ENUMs on PostgreSQL are dropped explicitly in down().
 */

const TABLE = "sellers";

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

                firstName:    { type: Sequelize.STRING(50),  allowNull: false },
                lastName:     { type: Sequelize.STRING(50),  allowNull: false },
                storeName:    { type: Sequelize.STRING(100), allowNull: false },
                email:        { type: Sequelize.STRING(255), allowNull: false },
                phone:        { type: Sequelize.STRING(20),  allowNull: false },
                passwordHash: { type: Sequelize.STRING(255), allowNull: false },

                role: {
                    type: Sequelize.ENUM("seller"),
                    allowNull: false,
                    defaultValue: "seller",
                },

                emailVerified: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
                phoneVerified: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },

                telegramChatId: {
                    type: Sequelize.STRING(100),
                    allowNull: true,
                    defaultValue: null,
                },
                telegramVerified: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },

                verificationMethod: {
                    type: Sequelize.ENUM("email", "sms", "whatsapp", "telegram"),
                    allowNull: false,
                    defaultValue: "email",
                },

                status: {
                    type: Sequelize.ENUM("active", "inactive", "blocked", "suspended"),
                    allowNull: false,
                    defaultValue: "active",
                },

                lastLoginAt: { type: Sequelize.DATE, allowNull: true, defaultValue: null },
                verifiedAt:  { type: Sequelize.DATE, allowNull: true, defaultValue: null },

                approvedAt: { type: Sequelize.DATE, allowNull: true, defaultValue: null },
                approvedBy: { type: Sequelize.BIGINT.UNSIGNED, allowNull: true, defaultValue: null },

                rejectedAt:      { type: Sequelize.DATE, allowNull: true, defaultValue: null },
                rejectedBy:      { type: Sequelize.BIGINT.UNSIGNED, allowNull: true, defaultValue: null },
                rejectionReason: { type: Sequelize.STRING(500), allowNull: true, defaultValue: null },

                suspendedAt:      { type: Sequelize.DATE, allowNull: true, defaultValue: null },
                suspendedBy:      { type: Sequelize.BIGINT.UNSIGNED, allowNull: true, defaultValue: null },
                suspensionReason: { type: Sequelize.STRING(500), allowNull: true, defaultValue: null },

                reactivatedAt: { type: Sequelize.DATE, allowNull: true, defaultValue: null },
                reactivatedBy: { type: Sequelize.BIGINT.UNSIGNED, allowNull: true, defaultValue: null },

                updatedBy: { type: Sequelize.BIGINT.UNSIGNED, allowNull: true, defaultValue: null },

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

        // ---------------- UNIQUE INDEXES ----------------
        await addIndexIfMissing(queryInterface, TABLE, ["storeName"], {
            name: "uq_sellers_store_name", unique: true,
        });
        await addIndexIfMissing(queryInterface, TABLE, ["email"], {
            name: "uq_sellers_email", unique: true,
        });
        await addIndexIfMissing(queryInterface, TABLE, ["phone"], {
            name: "uq_sellers_phone", unique: true,
        });
        await addIndexIfMissing(queryInterface, TABLE, ["telegramChatId"], {
            name: "uq_sellers_telegram_chat_id", unique: true,
        });

        // ---------------- NON-UNIQUE INDEXES ----------------
        await addIndexIfMissing(queryInterface, TABLE, ["status"], {
            name: "idx_sellers_status",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["role"], {
            name: "idx_sellers_role",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["verificationMethod"], {
            name: "idx_sellers_verification_method",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["approvedAt"], {
            name: "idx_sellers_approved_at",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["rejectedAt"], {
            name: "idx_sellers_rejected_at",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["suspendedAt"], {
            name: "idx_sellers_suspended_at",
        });
        await addIndexIfMissing(
            queryInterface,
            TABLE,
            ["status", "approvedAt", "rejectedAt"],
            { name: "idx_sellers_status_approved_rejected" }
        );
    },

    async down(queryInterface, Sequelize) {
        if (await tableExists(queryInterface, TABLE)) {
            await queryInterface.dropTable(TABLE);
        }

        if (queryInterface.sequelize.getDialect() === "postgres") {
            await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_sellers_role";');
            await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_sellers_verificationMethod";');
            await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_sellers_status";');
        }
    },
};