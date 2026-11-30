"use strict";

/**
 * Migration: create-moderator-audit-logs  (IDEMPOTENT)
 * Table:     moderator_audit_logs   ✅ snake_case
 * Model:     src/models/admin/ModeratorAuditLog.js
 *
 * ⚠️ PRE-FLIGHT: `moderators` table must exist before this migration.
 *    `moderator_id` has a real FK to `moderators.id`. If `moderators`
 *    doesn't exist, createTable fails with a foreign-key error.
 *
 * ⚠️ FOUR FLAGS — read before editing:
 *
 * 1. SNAKE_CASE COLUMNS. `underscored: true` in the model — every
 *    column is snake_case (moderator_id, created_at, etc.).
 *
 * 2. REAL FK TO moderators.id. Same shape as admin_audit_logs →
 *    admins. If `moderators` doesn't exist yet, either create it
 *    first or (temporarily) drop the `references` block and add the
 *    FK via addConstraint in a follow-up migration.
 *
 * 3. ELEVEN UNNAMED INDEXES IN THE MODEL. All 11 entries in
 *    `indexes` lack `name:`. sync() will auto-generate names that
 *    differ by dialect/version. This migration uses stable names
 *    (idx_moderator_audit_logs_*).
 *
 * 4. `moderatorRole` IS STRING(32), NOT AN ENUM. The model's
 *    ALLOWED_ROLES is only ["moderator"] — but it's still a free
 *    STRING column with an app-layer validator. Do NOT emit
 *    ENUM(...) for moderator_role in the migration.
 *
 * 5. NO `deletedAt` — model is NOT paranoid. Append-only is
 *    enforced by hooks at runtime (beforeUpdate/beforeDestroy/
 *    beforeBulkUpdate/beforeBulkDestroy + static truncate guard).
 *    Migration emits NO triggers, NO CHECK constraints. If you
 *    want a DB-level guarantee, coordinate with your DBA.
 *
 * Safe to re-run:
 *  - Skips createTable if the table already exists.
 *  - Skips addIndex if an index with that name already exists.
 *  - down() tolerates a missing table.
 *
 * Parity verified against the model:
 *  - UUID primary key.
 *  - 13 columns + created_at/updated_at, ALL snake_case.
 *  - 1 real FK (moderator_id → moderators.id).
 *  - 11 indexes (all stable-named here).
 *
 * ENUMs: none here (moderatorRole is STRING, not ENUM).
 */

const TABLE = "moderator_audit_logs";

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

                // ⚠️ REAL FK — the `moderators` table must exist first.
                //    Snake_case column name (model: `field: "moderator_id"`).
                moderator_id: {
                    type: Sequelize.UUID,
                    allowNull: true,
                    references: { model: "moderators", key: "id" },
                    onDelete: "SET NULL",
                    onUpdate: "CASCADE",
                },

                moderator_email: {
                    type: Sequelize.STRING(320),
                    allowNull: true,
                    defaultValue: null,
                },

                // ⚠️ STRING, NOT ENUM. ALLOWED_ROLES is app-layer only.
                moderator_role: {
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
        //    underscored: true.
        await addIndexIfMissing(queryInterface, TABLE, ["moderator_id"], {
            name: "idx_moderator_audit_logs_moderator_id",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["moderator_email"], {
            name: "idx_moderator_audit_logs_moderator_email",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["action"], {
            name: "idx_moderator_audit_logs_action",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["permission_used"], {
            name: "idx_moderator_audit_logs_permission_used",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["target_type", "target_id"], {
            name: "idx_moderator_audit_logs_target_type_target_id",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["created_at"], {
            name: "idx_moderator_audit_logs_created_at",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["success"], {
            name: "idx_moderator_audit_logs_success",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["action", "success"], {
            name: "idx_moderator_audit_logs_action_success",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["moderator_id", "created_at"], {
            name: "idx_moderator_audit_logs_moderator_id_created_at",
        });
        await addIndexIfMissing(
            queryInterface,
            TABLE,
            ["target_type", "target_id", "created_at"],
            { name: "idx_moderator_audit_logs_target_type_target_id_created_at" }
        );
        await addIndexIfMissing(queryInterface, TABLE, ["action", "created_at"], {
            name: "idx_moderator_audit_logs_action_created_at",
        });
    },

    async down(queryInterface, Sequelize) {
        if (await tableExists(queryInterface, TABLE)) {
            await queryInterface.dropTable(TABLE);
        }
        // No ENUMs to drop.
    },
};