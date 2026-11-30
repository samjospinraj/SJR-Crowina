"use strict";

/**
 * Migration: create-product-specifications  (IDEMPOTENT)
 * Table:     ProductSpecifications   ← MIXED CASE, matches the model verbatim.
 * Model:     src/models/seller/product/ProductSpecification.js
 *
 * ✅ productId is INTENTIONALLY NOT unique here — a product has many
 *    specifications. Uniqueness is on the composite
 *    (productId, group, key) via the named unique index. DO NOT add a
 *    single-column unique index on productId.
 *
 * ⚠️ THREE FLAGS — read before editing:
 *
 * 1. MIXED NAMING IN THE MODEL.
 *    Three of the four `indexes` entries lack `name:`:
 *        { fields: ["productId"] }                       (unnamed)
 *        { fields: ["productId", "group"] }              (unnamed)
 *        { fields: ["productId", "sortOrder"] }          (unnamed)
 *    Sequelize's sync() will auto-generate names that differ by
 *    dialect/version. This migration uses STABLE names:
 *        idx_product_specifications_product_id
 *        idx_product_specifications_product_group
 *        idx_product_specifications_product_sort_order
 *    If `sync()` is still in the boot path, `sync({ alter: true })`
 *    will add DUPLICATES under auto-generated names.
 *
 * 2. UNIQUE INDEX INCLUDES A NULLABLE COLUMN (BEHAVIORAL TRAP).
 *    The unique index `uq_product_specifications_product_group_key`
 *    is on (productId, group, key), and `group` is allowNull: true.
 *    MySQL and PostgreSQL treat NULL values as DISTINCT in unique
 *    indexes, so:
 *        (product_A, NULL, "Color")
 *        (product_A, NULL, "Color")
 *    are BOTH allowed. The unique index does NOT protect the no-group
 *    case. Duplicate no-group specs can only be prevented by
 *    service-layer validation.
 *
 *    This migration reproduces the model exactly (nullable group +
 *    plain composite unique). If you want true "one spec per
 *    (product, group, key) including NULL group", you must change the
 *    model so `group` is NOT NULL with a sentinel default — a
 *    breaking model change. Flag for the service owner.
 *
 * 3. TABLE NAME CASE. "ProductSpecifications" (mixed case). This
 *    migration matches it verbatim. On Windows/MySQL this is
 *    case-insensitive; on Linux/PostgreSQL it is case-sensitive.
 *    Normalize later by changing model `tableName` AND `TABLE` below
 *    in the same commit, plus a rename migration for existing data.
 *
 * 4. NO `deletedAt` — model is NOT paranoid.
 *
 * Safe to re-run:
 *  - Skips createTable if the table already exists.
 *  - Skips addIndex if an index with that name already exists.
 *  - down() tolerates a missing table.
 *
 * Parity verified against the model:
 *  - UUID primary key (DataTypes.UUIDV4).
 *  - 5 columns + createdAt/updatedAt, camelCase.
 *  - 1 STRING(100) nullable, 1 STRING(120) NOT NULL, 1 TEXT NOT NULL,
 *    1 INTEGER NOT NULL.
 *  - 4 indexes: 3 non-unique (stable-named here) + 1 named unique on
 *    (productId, group, key).
 *
 * INTENTIONAL non-FK on productId.
 *
 * ENUMs: none here.
 */

const TABLE = "ProductSpecifications";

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

                // NO physical FK, NO single-column unique.
                // Composite uniqueness is enforced below.
                productId: { type: Sequelize.UUID, allowNull: false },

                group: {
                    type: Sequelize.STRING(100),
                    allowNull: true,
                    defaultValue: null,
                },

                key: {
                    type: Sequelize.STRING(120),
                    allowNull: false,
                },

                value: {
                    type: Sequelize.TEXT,
                    allowNull: false,
                },

                sortOrder: {
                    type: Sequelize.INTEGER,
                    allowNull: false,
                    defaultValue: 0,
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

                // NO deletedAt — model is not paranoid.
            });
        } else {
            // eslint-disable-next-line no-console
            console.warn(`[migration] ${TABLE} already exists — skipping createTable.`);
        }

        // ------------------- NON-UNIQUE INDEXES (stable names — flag 1) -------------------
        await addIndexIfMissing(queryInterface, TABLE, ["productId"], {
            name: "idx_product_specifications_product_id",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["productId", "group"], {
            name: "idx_product_specifications_product_group",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["productId", "sortOrder"], {
            name: "idx_product_specifications_product_sort_order",
        });

        // ------------------- UNIQUE INDEX (named in the model) -------------------
        // ⚠️ `group` is nullable — this index does NOT block duplicate
        //    no-group specs. See flag 2 in the header. Reproduces the
        //    model exactly so sync() and db:migrate agree.
        await addIndexIfMissing(
            queryInterface,
            TABLE,
            ["productId", "group", "key"],
            {
                name: "uq_product_specifications_product_group_key",
                unique: true,
            }
        );
    },

    async down(queryInterface, Sequelize) {
        if (await tableExists(queryInterface, TABLE)) {
            await queryInterface.dropTable(TABLE);
        }
        // No ENUMs to drop.
    },
};