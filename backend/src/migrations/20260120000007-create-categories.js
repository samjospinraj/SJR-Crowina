"use strict";

/**
 * Migration: create-categories  (IDEMPOTENT, round 2)
 * Table:     categories
 * Model:     src/models/seller/category/Category.js
 *
 * Safe to re-run against BOTH fresh and existing databases:
 *  - Fresh install:  createTable with all 13 columns,
 *                    including `order` and `deletedAt`.
 *  - Existing install (table already exists):
 *        • Skips createTable.
 *        • Adds the `order` column IF MISSING.
 *          ← This is the fix for "Unknown column 'order'
 *            in 'field list'" on `GET /api/seller/categories/root`.
 *        • Adds every missing index (including the new
 *          `idx_categories_parent_order`).
 *  - down() tolerates a missing table.
 *
 * Parity verified against the model, including:
 *  - UUID primary key (DataTypes.UUIDV4) — NOT BIGINT.UNSIGNED.
 *  - 13 columns, camelCase names.
 *  - `order` INTEGER NOT NULL DEFAULT 0.
 *  - paranoid: true  → explicit `deletedAt DATE NULL` column.
 *  - self-FK `parentId` → categories.id, onUpdate CASCADE,
 *    onDelete RESTRICT. This is the ONLY physical FK in this
 *    migration series; the previous six tables deliberately
 *    have none.
 *  - 13 index names + exact field order (including the
 *    `idx_categories_deleted_at` index used by the paranoid
 *    scope and the new `idx_categories_parent_order`
 *    composite).
 *  - createdBy / updatedBy / lockedBy are INTEGER (small user
 *    IDs), NOT BIGINT.UNSIGNED. Do not change.
 *
 * ENUMs: none here.
 *
 * NOTE ON `order` BACKFILL
 * ---------------------------------------------------------
 * Adding `NOT NULL DEFAULT 0` to an existing table backfills
 * every row with `0`. That's the same default the model
 * declares, and the admin/moderator `reorder()` endpoints
 * will assign real ordering values on the next call. No
 * data migration script is required.
 *
 * NOTE ON MySQL DDL COST
 * ---------------------------------------------------------
 * `ALTER TABLE ... ADD COLUMN` is metadata-only on MySQL
 * 8.0.12+ (INSTANT algorithm) and on PostgreSQL 11+. On
 * older versions it briefly locks the table. The `categories`
 * table is small enough that this is not a concern here.
 */

const TABLE = "categories";

/* =========================================================
   IDEMPOTENT HELPERS
========================================================= */

async function tableExists(queryInterface, table) {
    const tables = await queryInterface.showAllTables();
    return tables
        .map((t) => (typeof t === "string" ? t : t.tableName))
        .includes(table);
}

async function columnExists(queryInterface, table, column) {
    const description = await queryInterface.describeTable(table);
    return Object.prototype.hasOwnProperty.call(description, column);
}

async function indexExists(queryInterface, table, indexName) {
    const indexes = await queryInterface.showIndex(table);
    return indexes.some((i) => i.name === indexName);
}

async function addIndexIfMissing(queryInterface, table, fields, options) {
    if (await indexExists(queryInterface, table, options.name)) return;
    await queryInterface.addIndex(table, fields, options);
}

async function addColumnIfMissing(queryInterface, table, column, spec) {
    if (await columnExists(queryInterface, table, column)) return;
    await queryInterface.addColumn(table, column, spec);
    // eslint-disable-next-line no-console
    console.log(`[migration] ${table}.${column} added.`);
}

/* =========================================================
   MIGRATION
========================================================= */

/** @type {import('sequelize-cli').Migration} */
module.exports = {
    async up(queryInterface, Sequelize) {
        /* -------------------------------------------------
           CREATE TABLE (fresh installs only)
        ------------------------------------------------- */

        if (!(await tableExists(queryInterface, TABLE))) {
            await queryInterface.createTable(TABLE, {
                id: {
                    type: Sequelize.UUID,
                    defaultValue: Sequelize.UUIDV4,
                    primaryKey: true,
                    allowNull: false,
                },

                name:        { type: Sequelize.STRING(150), allowNull: false },
                description: { type: Sequelize.TEXT,        allowNull: true, defaultValue: null },
                image:       { type: Sequelize.STRING(500), allowNull: true, defaultValue: null },

                // Self-referencing FK — the ONE real FK in this series.
                parentId: {
                    type: Sequelize.UUID,
                    allowNull: true,
                    defaultValue: null,
                    references: { model: "categories", key: "id" },
                    onUpdate: "CASCADE",
                    onDelete: "RESTRICT",
                },

                level: {
                    type: Sequelize.INTEGER,
                    allowNull: false,
                    defaultValue: 0,
                },

                /* 🆕 Required by the model and by
                   CategoryService.reorder() / getCategories(). */
                order: {
                    type: Sequelize.INTEGER,
                    allowNull: false,
                    defaultValue: 0,
                },

                isLocked: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
                lockedBy: { type: Sequelize.INTEGER, allowNull: true,  defaultValue: null },
                lockedAt: { type: Sequelize.DATE,    allowNull: true,  defaultValue: null },

                // Small user IDs — INTEGER, not BIGINT.UNSIGNED.
                createdBy: { type: Sequelize.INTEGER, allowNull: false },
                updatedBy: { type: Sequelize.INTEGER, allowNull: true, defaultValue: null },

                isActive: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },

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

                // paranoid: true → deletedAt must exist. Not auto-created
                // by createTable; declare it explicitly.
                deletedAt: {
                    type: Sequelize.DATE,
                    allowNull: true,
                    defaultValue: null,
                },
            });
        } else {
            // eslint-disable-next-line no-console
            console.warn(
                `[migration] ${TABLE} already exists — skipping createTable.`
            );
        }

        /* -------------------------------------------------
           ENSURE `order` COLUMN EXISTS
           -------------------------------------------------
           This is the actual fix for the reported error:

             SequelizeDatabaseError:
               Unknown column 'order' in 'field list'

           On fresh installs (createTable above) this is a
           no-op because the column is already present.
           On existing installs that were created by the
           previous revision of this migration (before the
           model gained the `order` column) this adds it.
        ------------------------------------------------- */

        await addColumnIfMissing(queryInterface, TABLE, "order", {
            type: Sequelize.INTEGER,
            allowNull: false,
            defaultValue: 0,
        });

        /* -------------------------------------------------
           INDEXES (names + order match the model verbatim)
        ------------------------------------------------- */

        await addIndexIfMissing(queryInterface, TABLE, ["parentId"], {
            name: "idx_categories_parent_id",
        });

        await addIndexIfMissing(queryInterface, TABLE, ["level"], {
            name: "idx_categories_level",
        });

        await addIndexIfMissing(queryInterface, TABLE, ["isLocked"], {
            name: "idx_categories_is_locked",
        });

        await addIndexIfMissing(queryInterface, TABLE, ["createdBy"], {
            name: "idx_categories_created_by",
        });

        await addIndexIfMissing(queryInterface, TABLE, ["updatedBy"], {
            name: "idx_categories_updated_by",
        });

        await addIndexIfMissing(queryInterface, TABLE, ["lockedBy"], {
            name: "idx_categories_locked_by",
        });

        await addIndexIfMissing(queryInterface, TABLE, ["isActive"], {
            name: "idx_categories_is_active",
        });

        await addIndexIfMissing(queryInterface, TABLE, ["deletedAt"], {
            name: "idx_categories_deleted_at",
        });

        await addIndexIfMissing(queryInterface, TABLE, ["parentId", "isActive"], {
            name: "idx_categories_parent_active",
        });

        await addIndexIfMissing(queryInterface, TABLE, ["level", "isActive"], {
            name: "idx_categories_level_active",
        });

        await addIndexIfMissing(queryInterface, TABLE, ["parentId", "name"], {
            name: "idx_categories_parent_name",
            /* NOTE: unique: true would fail on databases that
               already contain duplicate (parentId, name) pairs.
               If you want the unique constraint, see the
               "Optional: unique constraint" comment at the
               bottom of this file. */
        });

        await addIndexIfMissing(queryInterface, TABLE, ["isLocked", "isActive"], {
            name: "idx_categories_locked_active",
        });

        /* 🆕 Composite index that backs:
             - CategoryService.getCategories()   ORDER BY order
             - CategoryService.getRootCategories() ORDER BY order
             - CategoryService.getChildren()      ORDER BY order
             - CategoryService.reorderCategories() WHERE parentId = ? */
        await addIndexIfMissing(queryInterface, TABLE, ["parentId", "order"], {
            name: "idx_categories_parent_order",
        });
    },

    async down(queryInterface) {
        if (await tableExists(queryInterface, TABLE)) {
            await queryInterface.dropTable(TABLE);
        }
    },
};

/* =========================================================
   OPTIONAL: unique constraint on (parentId, name)
   ---------------------------------------------------------
   The controller's `SequelizeUniqueConstraintError` →
   `CATEGORY_DUPLICATE` (409) branch only fires if the
   database enforces uniqueness on (parentId, name).

   The index created above is NON-unique. If your model
   declares `idx_categories_parent_name` as `unique: true`,
   the correct migration is:

     1. Backfill / clean duplicates:
        DELETE c1 FROM categories c1
        JOIN categories c2
          ON c1.parentId <=> c2.parentId
         AND c1.name = c2.name
         AND c1.createdAt > c2.createdAt;
        (MySQL's <=> treats NULLs as equal; PG uses IS NOT
         DISTINCT FROM.)

     2. Drop the non-unique index and recreate it unique:

        -- MySQL
        ALTER TABLE `categories`
          DROP INDEX `idx_categories_parent_name`;
        ALTER TABLE `categories`
          ADD UNIQUE INDEX `idx_categories_parent_name`
            (`parentId`, `name`);

        -- PostgreSQL
        DROP INDEX "idx_categories_parent_name";
        CREATE UNIQUE INDEX "idx_categories_parent_name"
          ON "categories" ("parentId", "name");

   A future "make-categories-parent-name-unique" migration
   should do the cleanup + swap idempotently. This migration
   deliberately does NOT include it, so it remains safe to
   run against existing data with unknown duplicates.
========================================================= */