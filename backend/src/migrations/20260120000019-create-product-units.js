"use strict";

/**
 * Migration: create-product-units  (IDEMPOTENT)
 * Table:     product_units   ✅ snake_case (cross-platform safe)
 * Model:     src/models/seller/product/ProductUnit.js
 *
 * ✅ This model gets the recurring issues RIGHT:
 *    - snake_case tableName (not mixed case)
 *    - every index has an explicit `name:`
 *    - `underscored: false` is explicit in the model
 *    - uniqueness on `name` is declared ONLY via `indexes[]` —
 *      NOT via `unique: true` on the field — so there is NO
 *      double-unique bug.
 *
 * ⚠️ TWO FLAGS — read before editing:
 *
 * 1. NO `deletedAt`. The model has `// paranoid: true,` COMMENTED
 *    OUT. Do NOT emit a deletedAt column here. If soft deletes are
 *    enabled later, add deletedAt + backfill + uncomment in the
 *    model, all in one commit.
 *
 * 2. `createdBySellerId` is BIGINT.UNSIGNED. On MySQL/MariaDB
 *    UNSIGNED is real; on PostgreSQL Sequelize drops UNSIGNED
 *    silently (column becomes plain BIGINT). This is consistent
 *    with the model and with the rest of the project's seller IDs
 *    (sellers.id is also BIGINT.UNSIGNED). No action needed.
 *
 * ✅ NO double unique — `name` uniqueness comes ONLY from
 *    `uq_product_units_name` in indexes[]. Do NOT add a
 *    field-level `unique: true` on `name` in this migration;
 *    that would create a second unique index named "name" and
 *    reintroduce the bug the model avoided.
 *
 * ✅ NO single-column unique on createdBySellerId (correctly
 *    many units per seller).
 *
 * Safe to re-run:
 *  - Skips createTable if the table already exists.
 *  - Skips addIndex if an index with that name already exists.
 *  - down() tolerates a missing table.
 *
 * Parity verified against the model:
 *  - UUID primary key (DataTypes.UUIDV4).
 *  - 6 columns + createdAt/updatedAt, camelCase.
 *  - 1 BOOLEAN default true, 2 BOOLEAN default false, 1 BIGINT.UNSIGNED.
 *  - 6 indexes, all explicitly named.
 *
 * INTENTIONAL non-FK on createdBySellerId.
 *
 * ENUMs: none here.
 */

const TABLE = "product_units";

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

                // NO field-level `unique: true`. Uniqueness comes
                // ONLY from uq_product_units_name below.
                name: {
                    type: Sequelize.STRING(40),
                    allowNull: false,
                },

                label: {
                    type: Sequelize.STRING(100),
                    allowNull: true,
                    defaultValue: null,
                },

                isDefault: {
                    type: Sequelize.BOOLEAN,
                    allowNull: false,
                    defaultValue: false,
                },

                // NO physical FK — logical pointer only.
                createdBySellerId: {
                    type: Sequelize.BIGINT.UNSIGNED,
                    allowNull: true,
                    defaultValue: null,
                },

                isActive: {
                    type: Sequelize.BOOLEAN,
                    allowNull: false,
                    defaultValue: true,
                },

                isLocked: {
                    type: Sequelize.BOOLEAN,
                    allowNull: false,
                    defaultValue: false,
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

                // ⚠️ NO deletedAt — model is NOT paranoid
                //    (the paranoid option is commented out).
            });
        } else {
            // eslint-disable-next-line no-console
            console.warn(`[migration] ${TABLE} already exists — skipping createTable.`);
        }

        // ------------------- UNIQUE INDEX (one, from indexes[] only) -------------------
        // ⚠️ DO NOT add a field-level `unique: true` on `name` in
        //    createTable. The model declares uniqueness ONLY via
        //    indexes[] under this name. Adding field-level unique
        //    would create a second index named "name" and reintroduce
        //    the double-unique bug.
        await addIndexIfMissing(queryInterface, TABLE, ["name"], {
            name: "uq_product_units_name",
            unique: true,
        });

        // ------------------- NON-UNIQUE INDEXES (all named in the model) -------------------
        await addIndexIfMissing(queryInterface, TABLE, ["isActive"], {
            name: "idx_product_units_active",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["isDefault"], {
            name: "idx_product_units_default",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["createdBySellerId"], {
            name: "idx_product_units_creator",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["isLocked"], {
            name: "idx_product_units_locked",
        });
        await addIndexIfMissing(
            queryInterface,
            TABLE,
            ["createdBySellerId", "isActive"],
            { name: "idx_product_units_owner_active" }
        );
    },

    async down(queryInterface, Sequelize) {
        if (await tableExists(queryInterface, TABLE)) {
            await queryInterface.dropTable(TABLE);
        }
        // No ENUMs to drop.
    },
};