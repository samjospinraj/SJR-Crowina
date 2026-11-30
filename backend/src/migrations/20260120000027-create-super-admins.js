"use strict";

/**
 * Migration: create-super-admins  (IDEMPOTENT)
 * Table:     super_admins   ✅ snake_case
 * Model:     src/models/admin/superAdminModel.js
 *
 * ⚠️ FIVE FLAGS — read before editing:
 *
 * 1. SNAKE_CASE COLUMNS. `underscored: true` — columns are user_id,
 *    password_hash, is_active, mfa_enabled, mfa_secret_ciphertext,
 *    recovery_key_hash, recovery_key_used_at, ip_allowlist,
 *    can_manage_super_admins, privilege_escalation_count,
 *    last_privilege_escalation_at, failed_login_attempts,
 *    locked_until, last_login_at, created_at, updated_at.
 *
 * 2. DOUBLE UNIQUE ON userId AND email. Same bug as admins /
 *    moderators. FOUR unique indexes total (2 field-named + 2
 *    stable-named). Flag for cleanup.
 *
 * 3. mfa_secret_ciphertext IS VARCHAR(1024), NOT VARCHAR(512).
 *    The 32-512 byte check is on the base64-DECODED content
 *    (44-684 base64 chars) — app-layer only. The column must be
 *    wide enough for the base64 string, hence 1024. Do not shrink.
 *
 * 4. defaultScope excludes password_hash, mfa_secret_ciphertext,
 *    recovery_key_hash. Those three columns MUST exist — the
 *    migration emits them. If they're missing, every write fails.
 *
 * 5. ip_allowlist IS JSON, NOT A JOIN TABLE. Same pattern as
 *    Moderator.assignedCategoryIds. Do not create a separate
 *    table for CIDR entries. The JSON column holds the array.
 *    On PostgreSQL, `Sequelize.JSON` (not `JSONB`) to match sync().
 *
 * 6. NO `deletedAt` — model is NOT paranoid. `beforeDestroy` guards
 *    the "last manager" invariant at runtime — not the schema.
 *
 * 7. NO FK TO ANY OTHER TABLE from this side. The `SuperAdmin.
 *    associate()` has a hasMany to SuperAdminAuditLog, but
 *    SuperAdminAuditLog.superAdminId has NO `references` — so the
 *    DB has NO FK. Both sync() and db:migrate agree. Migration
 *    order with super_admin_audit_logs is flexible.
 *
 * Safe to re-run:
 *  - Skips createTable if the table already exists.
 *  - Skips addIndex if an index with that name already exists.
 *  - down() tolerates a missing table.
 *
 * Parity verified against the model:
 *  - UUID primary key.
 *  - 16 columns + created_at/updated_at, ALL snake_case.
 *  - 4 unique indexes on userId/email + 3 non-unique indexes.
 *  - JSON column for ip_allowlist.
 *  - ENUM("super_admin") for role.
 *
 * ENUMs on PostgreSQL are dropped explicitly in down().
 */

const TABLE = "super_admins";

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

                // Unique handled below via BOTH indexes (see flag 2).
                user_id: {
                    type: Sequelize.INTEGER,
                    allowNull: false,
                },

                // ⚠️ ENUM with a single value. Different from
                //    super_admin_audit_logs.super_admin_role (VARCHAR).
                role: {
                    type: Sequelize.ENUM("super_admin"),
                    allowNull: false,
                    defaultValue: "super_admin",
                },

                name: {
                    type: Sequelize.STRING(120),
                    allowNull: false,
                },

                // Unique handled below via BOTH indexes (see flag 2).
                email: {
                    type: Sequelize.STRING(180),
                    allowNull: false,
                },

                password_hash: {
                    type: Sequelize.STRING(255),
                    allowNull: false,
                },

                is_active: {
                    type: Sequelize.BOOLEAN,
                    allowNull: false,
                    defaultValue: true,
                },

                mfa_enabled: {
                    type: Sequelize.BOOLEAN,
                    allowNull: false,
                    defaultValue: false,
                },

                // ⚠️ VARCHAR(1024) — see flag 3. Do not shrink.
                mfa_secret_ciphertext: {
                    type: Sequelize.STRING(1024),
                    allowNull: true,
                    defaultValue: null,
                },

                recovery_key_hash: {
                    type: Sequelize.STRING(255),
                    allowNull: true,
                    defaultValue: null,
                },

                recovery_key_used_at: {
                    type: Sequelize.DATE,
                    allowNull: true,
                    defaultValue: null,
                },

                // ⚠️ JSON — see flag 5. NOT a join table.
                ip_allowlist: {
                    type: Sequelize.JSON,
                    allowNull: true,
                    defaultValue: null,
                },

                can_manage_super_admins: {
                    type: Sequelize.BOOLEAN,
                    allowNull: false,
                    defaultValue: false,
                },

                privilege_escalation_count: {
                    type: Sequelize.INTEGER,
                    allowNull: false,
                    defaultValue: 0,
                },

                last_privilege_escalation_at: {
                    type: Sequelize.DATE,
                    allowNull: true,
                    defaultValue: null,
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

        // ------------------- UNIQUE INDEXES (four — see flag 2) -------------------

        // 1) From `unique: true` on userId (field-level).
        await addIndexIfMissing(queryInterface, TABLE, ["user_id"], {
            name: "userId",
            unique: true,
        });

        // 2) From `unique: true` on email (field-level).
        await addIndexIfMissing(queryInterface, TABLE, ["email"], {
            name: "email",
            unique: true,
        });

        // 3) From `indexes: [{ unique: true, fields: ["user_id"] }]`.
        await addIndexIfMissing(queryInterface, TABLE, ["user_id"], {
            name: "uq_super_admins_user_id",
            unique: true,
        });

        // 4) From `indexes: [{ unique: true, fields: ["email"] }]`.
        await addIndexIfMissing(queryInterface, TABLE, ["email"], {
            name: "uq_super_admins_email",
            unique: true,
        });

        // ------------------- NON-UNIQUE INDEXES -------------------
        await addIndexIfMissing(queryInterface, TABLE, ["is_active"], {
            name: "idx_super_admins_is_active",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["can_manage_super_admins"], {
            name: "idx_super_admins_can_manage_super_admins",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["locked_until"], {
            name: "idx_super_admins_locked_until",
        });
    },

    async down(queryInterface, Sequelize) {
        if (await tableExists(queryInterface, TABLE)) {
            await queryInterface.dropTable(TABLE);
        }

        if (queryInterface.sequelize.getDialect() === "postgres") {
            await queryInterface.sequelize.query(
                'DROP TYPE IF EXISTS "enum_super_admins_role";'
            );
        }
    },
};