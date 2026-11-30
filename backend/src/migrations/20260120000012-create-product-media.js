"use strict";

/**
 * Migration: create-product-media  (IDEMPOTENT)
 * Table:     ProductMedia   ← MIXED CASE, matches the model verbatim.
 * Model:     src/models/seller/product/ProductMedia.js
 *
 * ⚠️ TWO FLAGS — read before editing:
 *
 * 1. MYSQL-ONLY PREFIX LENGTHS.
 *    The model declares two composite unique indexes with
 *    `length: 191` on the string columns:
 *        uq_product_media_product_url       (productId, url[191])
 *        uq_product_media_product_thumbnail (productId, thumbnailUrl[191])
 *    `length: 191` is MySQL/InnoDB-specific (utf8mb4 767-byte key cap).
 *    PostgreSQL REJECTS prefix-length index syntax. This migration
 *    detects the dialect and emits `length: 191` ONLY on
 *    mysql/mariadb, and a plain composite index on postgres/sqlite.
 *
 * 2. TABLE NAME CASE.
 *    The model says "ProductMedia" (mixed case). This migration
 *    matches. Normalize later by changing model `tableName` AND
 *    `TABLE` below in the same commit.
 *
 * Safe to re-run:
 *  - Skips createTable if the table already exists.
 *  - Skips addIndex if an index with that name already exists.
 *  - down() tolerates a missing table.
 *
 * Parity verified against the model:
 *  - UUID primary key.
 *  - 9 columns + createdAt/updatedAt, camelCase.
 *  - deletedAt is NOT emitted (model is not paranoid).
 *  - productId is NOT unique on its own — uniqueness is composite
 *    per (productId, url) and (productId, thumbnailUrl).
 *  - type ENUM has 4 values.
 *  - url / thumbnailUrl are STRING(1000); contentHash is STRING(128).
 *
 * INTENTIONAL non-FK:
 *  - productId has NO physical FK. Service code enforces the
 *    relationship. Do NOT add a real FK.
 *
 * ENUMs on PostgreSQL are dropped explicitly in down().
 */

const TABLE = "ProductMedia";

const MEDIA_TYPES = [
    "MAIN_IMAGE",
    "GALLERY_IMAGE",
    "VIDEO",
    "VIDEO_THUMBNAIL",
];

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

function isMySqlFamily(queryInterface) {
    const dialect = queryInterface.sequelize.getDialect();
    return dialect === "mysql" || dialect === "mariadb";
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

                // NO physical FK — logical pointer only.
                // NOT unique on its own: uniqueness is composite.
                productId: { type: Sequelize.UUID, allowNull: false },

                type: {
                    type: Sequelize.ENUM(...MEDIA_TYPES),
                    allowNull: false,
                },

                url: {
                    type: Sequelize.STRING(1000),
                    allowNull: false,
                },

                thumbnailUrl: {
                    type: Sequelize.STRING(1000),
                    allowNull: true,
                    defaultValue: null,
                },

                title: {
                    type: Sequelize.STRING(180),
                    allowNull: true,
                    defaultValue: null,
                },

                altText: {
                    type: Sequelize.STRING(180),
                    allowNull: true,
                    defaultValue: null,
                },

                contentHash: {
                    type: Sequelize.STRING(128),
                    allowNull: true,
                    defaultValue: null,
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

        // ------------------- NON-UNIQUE INDEXES (match the model) -------------------
        await addIndexIfMissing(queryInterface, TABLE, ["productId"], {
            name: "idx_product_media_product_id",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["productId", "type"], {
            name: "idx_product_media_product_type",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["productId", "sortOrder"], {
            name: "idx_product_media_sort_order",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["productId", "contentHash"], {
            name: "idx_product_media_content_hash",
        });

        // ------------------- UNIQUE COMPOSITE INDEXES -------------------
        // ⚠️ `length: 191` is MySQL/MariaDB ONLY. PostgreSQL and
        //    SQLite do not support prefix-length index syntax and will
        //    fail with a syntax error if you emit it unconditionally.
        const usePrefix = isMySqlFamily(queryInterface);

        const urlFields = usePrefix
            ? [{ name: "productId" }, { name: "url", length: 191 }]
            : ["productId", "url"];

        const thumbFields = usePrefix
            ? [{ name: "productId" }, { name: "thumbnailUrl", length: 191 }]
            : ["productId", "thumbnailUrl"];

        await addIndexIfMissing(queryInterface, TABLE, urlFields, {
            name: "uq_product_media_product_url",
            unique: true,
        });

        await addIndexIfMissing(queryInterface, TABLE, thumbFields, {
            name: "uq_product_media_product_thumbnail",
            unique: true,
        });
    },

    async down(queryInterface, Sequelize) {
        if (await tableExists(queryInterface, TABLE)) {
            await queryInterface.dropTable(TABLE);
        }

        if (queryInterface.sequelize.getDialect() === "postgres") {
            await queryInterface.sequelize.query(
                'DROP TYPE IF EXISTS "enum_ProductMedia_type";'
            );
        }
    },
};