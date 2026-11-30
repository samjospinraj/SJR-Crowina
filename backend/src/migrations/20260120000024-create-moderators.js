"use strict";

/**
 * Migration: create-moderators  (IDEMPOTENT)
 * Table:     moderators   ✅ snake_case
 * Model:     src/models/admin/moderatorModel.js
 *
 * ⚠️ THIS TABLE MUST EXIST BEFORE moderator_audit_logs.
 *    `ModeratorAuditLog.moderator_id` has a real FK to `moderators.id`.
 *    If `20260120000025-create-moderator-audit-logs.js` was already run
 *    and succeeded, `moderators` was created by sync() — the idempotent
 *    wrapper below skips createTable and only adds missing indexes.
 *
 * ⚠️ FIVE FLAGS — read before editing:
 *
 * 1. SNAKE_CASE COLUMNS. `underscored: true` — columns are user_id,
 *    password_hash, is_active, assigned_category_ids,
 *    failed_login_attempts, locked_until, last_login_at,
 *    created_at, updated_at. NOT camelCase.
 *
 * 2. REAL FK TARGET (incoming, not declared here). This table is the
 *    parent of moderator_audit_logs.moderator_id. Must be created
 *    before that migration. No references here — no outgoing FKs.
 *
 * 3. DOUBLE UNIQUE ON userId AND email. Field-level `unique: true` on
 *    both + `indexes[]` entries for both → FOUR unique indexes total.
 *    Same bug as `admins`. Reproduced here.
 *
 * 4. `role` IS ENUM("moderator") — single value. Different from
 *    moderator_audit_logs.moderator_role (STRING(32)). Both hold
 *    "moderator", different types.
 *
 * 5. FOUR UNNAMED INDEXES in `indexes[]`. Migration assigns stable
 *    names (uq_moderators_*, idx_moderators_*).
 *
 * 6. NO `deletedAt` — model is NOT paranoid. `defaultScope` excludes
 *    passwordHash at runtime; that's app-layer, not schema.
 *
 * 7. `assignedCategoryIds` IS A JSON ARRAY, NOT A JOIN TABLE. Do not
 *    create a moderator_category_assignments table.
 *
 * Safe to re-run:
 *  - Skips createTable if the table already exists.
 *  - Skips addIndex if an index with that name already exists.
 *  - down() tolerates a missing table.
 *
 * Parity verified against the model:
 *  - UUID primary key.
 *  - 11 columns + created_at/updated_at, ALL snake_case.
 *  - 4 unique indexes on userId/email + 2 non-unique indexes.
 *  - JSON columns for permissions and assignedCategoryIds.
 *
 * ENUMs on PostgreSQL are dropped explicitly in down().
 */

const TABLE = "moderators";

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

                // Unique handled below via BOTH indexes (see flag 3).
                user_id: {
                    type: Sequelize.INTEGER,
                    allowNull: false,
                },

                // ⚠️ ENUM with a single value. Different from
                //    moderator_audit_logs.moderator_role (VARCHAR).
                role: {
                    type: Sequelize.ENUM("moderator"),
                    allowNull: false,
                    defaultValue: "moderator",
                },

                name: {
                    type: Sequelize.STRING(120),
                    allowNull: false,
                },

                // Unique handled below via BOTH indexes (see flag 3).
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

                // ⚠️ JSON array of permission strings.
                permissions: {
                    type: Sequelize.JSON,
                    allowNull: false,
                    defaultValue: Sequelize.literal("(JSON_ARRAY())"),
                },

                // ⚠️ JSON array of integers, nullable. NOT a join table.
                assigned_category_ids: {
                    type: Sequelize.JSON,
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

        // ------------------- UNIQUE INDEXES (four — see flag 3) -------------------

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
            name: "uq_moderators_user_id",
            unique: true,
        });

        // 4) From `indexes: [{ unique: true, fields: ["email"] }]`.
        await addIndexIfMissing(queryInterface, TABLE, ["email"], {
            name: "uq_moderators_email",
            unique: true,
        });

        // ------------------- NON-UNIQUE INDEXES -------------------
        await addIndexIfMissing(queryInterface, TABLE, ["is_active"], {
            name: "idx_moderators_is_active",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["locked_until"], {
            name: "idx_moderators_locked_until",
        });
    },

    async down(queryInterface, Sequelize) {
        if (await tableExists(queryInterface, TABLE)) {
            await queryInterface.dropTable(TABLE);
        }

        if (queryInterface.sequelize.getDialect() === "postgres") {
            await queryInterface.sequelize.query(
                'DROP TYPE IF EXISTS "enum_moderators_role";'
            );
        }
    },
};