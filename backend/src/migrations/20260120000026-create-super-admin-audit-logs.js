"use strict";

/**
 * Migration: create-super-admin-audit-logs  (IDEMPOTENT)
 * Table:     super_admin_audit_logs   ✅ snake_case
 * Model:     src/models/admin/SuperAdminAuditLog.js
 *
 * ⚠️ FOUR FLAGS — read before editing:
 *
 * 1. SNAKE_CASE COLUMNS. `underscored: true` — columns are
 *    super_admin_id, super_admin_email, super_admin_role,
 *    permission_used, target_type, target_id, target_role,
 *    escalation_effect, status_code, user_agent, created_at,
 *    updated_at. NOT camelCase.
 *
 * 2. NO PHYSICAL FK TO super_admins. Unlike AdminAuditLog and
 *    ModeratorAuditLog, this model declares NO `references` on
 *    superAdminId. It is a LOGICAL pointer only.
 *
 *    Consequence: the migration emits NO FK. That means
 *    migration ordering with super_admins does NOT matter —
 *    this table can be created before or after super_admins.
 *    Both sync() and db:migrate agree on the absence of the FK.
 *
 *    If you ever want a real FK, add it via queryInterface.addConstraint
 *    in a follow-up migration AND add `references:` to the column in
 *    the model — otherwise sync() and the migration diverge.
 *
 * 3. FOURTEEN UNNAMED INDEXES. The most in the entire series.
 *    sync() will auto-generate names that differ by dialect/version.
 *    This migration uses stable names (idx_super_admin_audit_logs_*).
 *
 * 4. `target_role` AND `escalation_effect` ARE STRING, NOT ENUM.
 *    The ALLOWED_ESCALATION_EFFECTS = ["grant","revoke","update"]
 *    validator is app-layer only — the DB column accepts any
 *    VARCHAR(16). Migration must emit VARCHAR, not ENUM.
 *
 * 5. NO `deletedAt` — model is NOT paranoid. Append-only is
 *    enforced by hooks at runtime. Migration emits no triggers,
 *    no CHECK constraints. For a DB-level guarantee, revoke
 *    UPDATE/DELETE/TRUNCATE on the app's role or add triggers.
 *
 * Safe to re-run:
 *  - Skips createTable if the table already exists.
 *  - Skips addIndex if an index with that name already exists.
 *  - down() tolerates a missing table.
 *
 * Parity verified against the model:
 *  - UUID primary key.
 *  - 15 columns + created_at/updated_at, ALL snake_case.
 *  - NO physical FK.
 *  - 14 indexes (all stable-named here).
 *
 * ENUMs: none here.
 */

const TABLE = "super_admin_audit_logs";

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

                // ⚠️ NO `references` — logical pointer only.
                //    See flag 2 in the header.
                super_admin_id: {
                    type: Sequelize.UUID,
                    allowNull: true,
                    defaultValue: null,
                },

                super_admin_email: {
                    type: Sequelize.STRING(320),
                    allowNull: true,
                    defaultValue: null,
                },

                super_admin_role: {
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

                // ⚠️ STRING(32), NOT ENUM — app-layer validated.
                target_role: {
                    type: Sequelize.STRING(32),
                    allowNull: true,
                    defaultValue: null,
                },

                // ⚠️ STRING(16), NOT ENUM — app-layer validated.
                escalation_effect: {
                    type: Sequelize.STRING(16),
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

        // ------------------- INDEXES (14, stable names — see flag 3) -------------------
        // ⚠️ `fields` MUST be snake_case here — the model uses
        //    underscored: true.
        await addIndexIfMissing(queryInterface, TABLE, ["super_admin_id"], {
            name: "idx_super_admin_audit_logs_super_admin_id",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["super_admin_email"], {
            name: "idx_super_admin_audit_logs_super_admin_email",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["action"], {
            name: "idx_super_admin_audit_logs_action",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["permission_used"], {
            name: "idx_super_admin_audit_logs_permission_used",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["target_type", "target_id"], {
            name: "idx_super_admin_audit_logs_target_type_target_id",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["target_role"], {
            name: "idx_super_admin_audit_logs_target_role",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["escalation_effect"], {
            name: "idx_super_admin_audit_logs_escalation_effect",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["created_at"], {
            name: "idx_super_admin_audit_logs_created_at",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["success"], {
            name: "idx_super_admin_audit_logs_success",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["action", "success"], {
            name: "idx_super_admin_audit_logs_action_success",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["super_admin_id", "created_at"], {
            name: "idx_super_admin_audit_logs_super_admin_id_created_at",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["action", "created_at"], {
            name: "idx_super_admin_audit_logs_action_created_at",
        });
        await addIndexIfMissing(
            queryInterface,
            TABLE,
            ["target_type", "target_id", "created_at"],
            { name: "idx_super_admin_audit_logs_target_type_target_id_created_at" }
        );
        await addIndexIfMissing(queryInterface, TABLE, ["escalation_effect", "created_at"], {
            name: "idx_super_admin_audit_logs_escalation_effect_created_at",
        });
    },

    async down(queryInterface, Sequelize) {
        if (await tableExists(queryInterface, TABLE)) {
            await queryInterface.dropTable(TABLE);
        }
        // No ENUMs to drop.
    },
};