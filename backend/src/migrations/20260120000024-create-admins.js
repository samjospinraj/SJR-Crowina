"use strict";

/**
 * Migration: create-admins  (IDEMPOTENT)
 * Table:     admins   ✅ snake_case (matches model `underscored: true`)
 * Model:     src/models/admin/adminModel.js
 *
 * ⚠️ THIS TABLE MUST EXIST BEFORE admin_audit_logs.
 *    `AdminAuditLog.admin_id` has a real FK to `admins.id`.
 *    If `20260120000024-create-admin-audit-logs.js` was already run
 *    and succeeded, it means `admins` was created by sync() or a
 *    prior migration — in which case the idempotent wrapper below
 *    will skip createTable and only add missing indexes. Either way,
 *    this migration is safe to run.
 *
 *    If you are on a FRESH DB and both migrations have not run yet:
 *    this file MUST have a LOWER timestamp than the audit-log file.
 *    Rename both files if needed:
 *        …000023-create-admins.js               ← this file (before)
 *        …000024-create-admin-audit-logs.js     ← the other one
 *    (…000023 is already used by SellerProfiles in this series —
 *     so on a fresh DB, rename the audit-log file to …000025.)
 *
 * ⚠️ FOUR FLAGS — read before editing:
 *
 * 1. SNAKE_CASE COLUMNS. The model uses `underscored: true`.
 *    Columns are user_id, password_hash, is_active,
 *    failed_login_attempts, locked_until, last_login_at,
 *    created_at, updated_at. NOT camelCase.
 *
 * 2. DOUBLE UNIQUE ON TWO FIELDS (userId AND email).
 *    The model declares `unique: true` on BOTH fields AND
 *    re-declares them in `indexes[]` (unnamed). sync() creates
 *    FOUR unique indexes on top of the PK:
 *        "userId"                (from unique: true on userId)
 *        "email"                 (from unique: true on email)
 *        auto-named for user_id  (from indexes[])
 *        auto-named for email    (from indexes[])
 *    This migration reproduces all four with stable names for the
 *    two that would otherwise be auto-generated:
 *        "userId"                (field-level)
 *        "email"                 (field-level)
 *        "uq_admins_user_id"     (from indexes[])
 *        "uq_admins_email"       (from indexes[])
 *    That's the model state. Flag for cleanup.
 *
 * 3. TABLE NAME IS ALREADY SNAKE_CASE ("admins"). ✅
 *
 * 4. NO `deletedAt` — model is NOT paranoid.
 *
 * NOTE: The model has `defaultScope: { exclude: ["passwordHash"] }`.
 *       That is RUNTIME behavior only — no migration impact. The
 *       password_hash column must still exist.
 *
 * Safe to re-run:
 *  - Skips createTable if the table already exists.
 *  - Skips addIndex if an index with that name already exists.
 *  - down() tolerates a missing table.
 *
 * Parity verified against the model:
 *  - UUID primary key.
 *  - 9 columns + created_at/updated_at, ALL snake_case.
 *  - 4 unique indexes on userId/email (double-unique — see flag 2).
 *  - 3 non-unique indexes on role/is_active/locked_until.
 *
 * ENUMs on PostgreSQL are dropped explicitly in down().
 */

const TABLE = "admins";

const ADMIN_ROLES = ["super_admin", "admin", "moderator"];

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

                // ⚠️ snake_case; unique indexes handled below.
                //    DO NOT add `unique: true` here — the four unique
                //    indexes are created explicitly below to match
                //    sync()'s output.
                user_id: {
                    type: Sequelize.INTEGER,
                    allowNull: false,
                },

                name: {
                    type: Sequelize.STRING(120),
                    allowNull: false,
                },

                email: {
                    type: Sequelize.STRING(180),
                    allowNull: false,
                },

                password_hash: {
                    type: Sequelize.STRING(255),
                    allowNull: false,
                },

                role: {
                    type: Sequelize.ENUM(...ADMIN_ROLES),
                    allowNull: false,
                    defaultValue: "admin",
                },

                is_active: {
                    type: Sequelize.BOOLEAN,
                    allowNull: false,
                    defaultValue: true,
                },

                failed_login_attempts: {
                    type: Sequelize.INTEGER,
                    allowNull: false,
                    defaultValue: 0,
                },

                locked_until: {
                    type: Sequelize.DATE,
                    allowNull: true,
                    defaultValue: null,
                },

                last_login_at: {
                    type: Sequelize.DATE,
                    allowNull: true,
                    defaultValue: null,
                },

                // snake_case — because underscored: true
                created_at: {
                    type: Sequelize.DATE,
                    allowNull: false,
                    defaultValue: Sequelize.literal("CURRENT_TIMESTAMP"),
                },
                updated_at: {
                    type: Sequelize.DATE,
                    allowNull: false,
                    defaultValue: Sequelize.literal("CURRENT_TIMESTAMP"),
                },

                // NO deleted_at — model is not paranoid.
            });
        } else {
            // eslint-disable-next-line no-console
            console.warn(`[migration] ${TABLE} already exists — skipping createTable.`);
        }

        // ------------------- UNIQUE INDEXES (FOUR — see flag 2) -------------------

        // 1) From `unique: true` on userId (field-level).
        //    Sequelize names it after the attribute: "userId".
        await addIndexIfMissing(queryInterface, TABLE, ["user_id"], {
            name: "userId",
            unique: true,
        });

        // 2) From `unique: true` on email (field-level).
        //    Sequelize names it after the attribute: "email".
        await addIndexIfMissing(queryInterface, TABLE, ["email"], {
            name: "email",
            unique: true,
        });

        // 3) From `indexes: [{ unique: true, fields: ["user_id"] }]`.
        //    Unnamed in the model — stable name assigned here.
        await addIndexIfMissing(queryInterface, TABLE, ["user_id"], {
            name: "uq_admins_user_id",
            unique: true,
        });

        // 4) From `indexes: [{ unique: true, fields: ["email"] }]`.
        //    Unnamed in the model — stable name assigned here.
        await addIndexIfMissing(queryInterface, TABLE, ["email"], {
            name: "uq_admins_email",
            unique: true,
        });

        // ------------------- NON-UNIQUE INDEXES (stable names) -------------------
        // ⚠️ `fields` MUST be snake_case — the model uses
        //    underscored: true.
        await addIndexIfMissing(queryInterface, TABLE, ["role"], {
            name: "idx_admins_role",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["is_active"], {
            name: "idx_admins_is_active",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["locked_until"], {
            name: "idx_admins_locked_until",
        });
    },

    async down(queryInterface, Sequelize) {
        if (await tableExists(queryInterface, TABLE)) {
            await queryInterface.dropTable(TABLE);
        }

        if (queryInterface.sequelize.getDialect() === "postgres") {
            await queryInterface.sequelize.query(
                'DROP TYPE IF EXISTS "enum_admins_role";'
            );
        }
    },
};