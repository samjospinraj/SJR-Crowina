"use strict";

/**
 * Migration: create-admin-audit-logs  (IDEMPOTENT)
 * Table:     admin_audit_logs   ✅ snake_case (matches model `underscored: true`)
 * Model:     src/models/admin/AdminAuditLog.js
 *
 * ⚠️ THIS TABLE IS DIFFERENT FROM THE PREVIOUS 23 — READ CAREFULLY:
 *
 * 1. SNAKE_CASE COLUMNS.
 *    The model sets `underscored: true` and explicitly maps fields via
 *    `field: "admin_id"` etc. Every column in this table is snake_case,
 *    NOT camelCase. This is the FIRST table in the series with this
 *    convention. The migration must emit snake_case columns and snake_case
 *    index field references.
 *
 *    If you write `adminId` in this migration, sync() will expect
 *    `admin_id` and every read will fail.
 *
 * 2. REAL FOREIGN KEY TO admins.id.
 *    Unlike every previous table in the series, this model declares a
 *    real physical FK:
 *        references: { model: "admins", key: "id" }
 *        onDelete:   "SET NULL"
 *        onUpdate:   "CASCADE"
 *    The `admins` table MUST exist before this migration runs. If it
 *    doesn't, createTable fails with a foreign-key error.
 *
 *    If your project has no `admins` table yet:
 *      • Create it first in a separate migration, OR
 *      • Remove the `references` block below and add the FK later via
 *        queryInterface.addConstraint(...).
 *
 * 3. ELEVEN UNNAMED INDEXES IN THE MODEL.
 *    All 11 entries in `indexes` lack `name:`. Sequelize's sync() will
 *    auto-generate names that differ by dialect/version. This migration
 *    uses stable names (idx_admin_audit_logs_*).
 *
 * 4. NO deletedAt — model is NOT paranoid.
 *    Append-only enforcement is done via beforeUpdate/beforeDestroy/
 *    beforeBulkUpdate/beforeBulkDestroy hooks + a static truncate guard.
 *    That's RUNTIME behavior — the migration emits NO triggers, NO
 *    CHECK constraints. If you want a real DB guarantee, revoke
 *    TRUNCATE/UPDATE/DELETE on the app's DB role for this table, or
 *    add triggers in a separate migration.
 *
 * Safe to re-run:
 *  - Skips createTable if the table already exists.
 *  - Skips addIndex if an index with that name already exists.
 *  - down() tolerates a missing table.
 *
 * Parity verified against the model:
 *  - UUID primary key (DataTypes.UUIDV4).
 *  - 13 columns + created_at/updated_at, ALL snake_case.
 *  - 1 real FK (admin_id → admins.id).
 *  - 11 indexes (all stable-named here).
 *
 * ENUMs: none here.
 */

const TABLE = "admin_audit_logs";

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

                // ⚠️ REAL FK — the `admins` table must exist first.
                //    Snake_case column name (model: `field: "admin_id"`).
                admin_id: {
                    type: Sequelize.UUID,
                    allowNull: true,
                    references: { model: "admins", key: "id" },
                    onDelete: "SET NULL",
                    onUpdate: "CASCADE",
                },

                admin_email: {
                    type: Sequelize.STRING(320),
                    allowNull: true,
                    defaultValue: null,
                },

                admin_role: {
                    type: Sequelize.STRING(32),
                    allowNull: true,
                    defaultValue: null,
                },

                action: {
                    type: Sequelize.STRING(128),
                    allowNull: false,
                },

                permission_used: {
                    type: Sequelize.STRING(64),
                    allowNull: true,
                    defaultValue: null,
                },

                target_type: {
                    type: Sequelize.STRING(64),
                    allowNull: true,
                    defaultValue: null,
                },

                target_id: {
                    type: Sequelize.STRING(128),
                    allowNull: true,
                    defaultValue: null,
                },

                method: {
                    type: Sequelize.STRING(16),
                    allowNull: true,
                    defaultValue: null,
                },

                path: {
                    type: Sequelize.STRING(2048),
                    allowNull: true,
                    defaultValue: null,
                },

                status_code: {
                    type: Sequelize.INTEGER,
                    allowNull: true,
                    defaultValue: null,
                },

                ip: {
                    type: Sequelize.STRING(64),
                    allowNull: true,
                    defaultValue: null,
                },

                user_agent: {
                    type: Sequelize.STRING(512),
                    allowNull: true,
                    defaultValue: null,
                },

                success: {
                    type: Sequelize.BOOLEAN,
                    allowNull: false,
                    defaultValue: false,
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

        // ------------------- INDEXES (11, stable names — see flag 3) -------------------
        // ⚠️ `fields` MUST be snake_case here — the model uses
        //    underscored: true, so the actual DB columns are
        //    admin_id, created_at, permission_used, etc.
        await addIndexIfMissing(queryInterface, TABLE, ["admin_id"], {
            name: "idx_admin_audit_logs_admin_id",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["admin_email"], {
            name: "idx_admin_audit_logs_admin_email",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["action"], {
            name: "idx_admin_audit_logs_action",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["permission_used"], {
            name: "idx_admin_audit_logs_permission_used",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["target_type", "target_id"], {
            name: "idx_admin_audit_logs_target_type_target_id",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["created_at"], {
            name: "idx_admin_audit_logs_created_at",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["success"], {
            name: "idx_admin_audit_logs_success",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["action", "success"], {
            name: "idx_admin_audit_logs_action_success",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["admin_id", "created_at"], {
            name: "idx_admin_audit_logs_admin_id_created_at",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["action", "created_at"], {
            name: "idx_admin_audit_logs_action_created_at",
        });
        await addIndexIfMissing(
            queryInterface,
            TABLE,
            ["target_type", "target_id", "created_at"],
            { name: "idx_admin_audit_logs_target_type_target_id_created_at" }
        );
    },

    async down(queryInterface, Sequelize) {
        if (await tableExists(queryInterface, TABLE)) {
            await queryInterface.dropTable(TABLE);
        }
        // No ENUMs to drop.
    },
};