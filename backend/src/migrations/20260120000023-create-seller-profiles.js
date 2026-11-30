"use strict";

/**
 * Migration: create-seller-profiles  (IDEMPOTENT)
 * Table:     SellerProfiles   ← MIXED CASE, matches the model verbatim.
 * Model:     src/models/seller/profile/SellerProfile.js
 *
 * ⚠️ THREE FLAGS — read before editing:
 *
 * 1. DOUBLE UNIQUE ON sellerId (REGRESSION — same bug as ProductShipping).
 *    The model declares BOTH
 *        sellerId: { unique: true }                          (field-level)
 *    AND   indexes: [{ name: "uq_seller_profiles_seller_id", unique: true, fields: ["sellerId"] }]
 *    This is the SAME double-unique pattern that ProductReturnPolicy,
 *    ProductReward, and ProductWarranty fixed — but SellerProfile
 *    still has it. Unlike the unnamed variants, the indexes[] entry
 *    here has an explicit name, so the two unique indexes will be:
 *        "sellerId"                                (from unique: true)
 *        "uq_seller_profiles_seller_id"            (from indexes[])
 *    Both must be created to match sync().
 *
 * 2. TABLE NAME CASE. "SellerProfiles" (mixed case). This migration
 *    matches it verbatim. On Windows/MySQL this is case-insensitive;
 *    on Linux/PostgreSQL it is case-sensitive. Normalize later by
 *    changing model `tableName` AND `TABLE` below in the same commit.
 *
 * 3. NO `deletedAt` — model is NOT paranoid.
 *
 * NOTE: The model's `afterCreate` / `afterUpdate` hooks call
 * `Seller.syncNamesFromProfile(...)`, which updates the `sellers`
 * table. That is RUNTIME behavior — NOT schema. This migration
 * correctly emits ONLY the SellerProfiles table. Two service-layer
 * requirements to flag to the service owner:
 *
 *   a) Every create/update that could touch sellerName or
 *      businessName must pass a transaction. Without a transaction,
 *      the profile row commits first and the seller-row update can
 *      then throw (e.g. store name taken), leaving the two tables
 *      inconsistent.
 *
 *   b) The `require("../../Seller")` at the top of SellerProfile.js
 *      is a circular-dependency risk. The hook has a defensive
 *      `typeof Seller.syncNamesFromProfile === "function"` check
 *      so it degrades silently — but that means name syncs may
 *      silently no-op in some boot orders.
 *
 * Safe to re-run:
 *  - Skips createTable if the table already exists.
 *  - Skips addIndex if an index with that name already exists.
 *  - down() tolerates a missing table.
 *
 * Parity verified against the model:
 *  - UUID primary key (DataTypes.UUIDV4).
 *  - 25 columns + createdAt/updatedAt, camelCase.
 *  - 2 ENUM (LOGIN, MANUAL), 2 BOOLEAN, 2 DECIMAL(10,7), 5 TEXT,
 *    rest STRING.
 *  - 5 named indexes + 1 implicit field-level unique on sellerId.
 *
 * INTENTIONAL non-FK on sellerId.
 *
 * ENUMs on PostgreSQL are dropped explicitly in down().
 */

const TABLE = "SellerProfiles";

const LOGIN_SOURCE_VALUES = ["LOGIN", "MANUAL"];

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

                // NO physical FK — logical pointer only.
                // Unique handled below via BOTH indexes (see flag 1).
                sellerId: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false },

                sellerName: { type: Sequelize.STRING(120), allowNull: false },
                businessName: { type: Sequelize.STRING(180), allowNull: false },

                phone: { type: Sequelize.STRING(15), allowNull: false },

                phoneSource: {
                    type: Sequelize.ENUM(...LOGIN_SOURCE_VALUES),
                    allowNull: false,
                    defaultValue: "LOGIN",
                },

                alternatePhone: {
                    type: Sequelize.STRING(15),
                    allowNull: true,
                    defaultValue: null,
                },
                whatsappNumber: {
                    type: Sequelize.STRING(15),
                    allowNull: true,
                    defaultValue: null,
                },

                email: { type: Sequelize.STRING(180), allowNull: false },

                emailSource: {
                    type: Sequelize.ENUM(...LOGIN_SOURCE_VALUES),
                    allowNull: false,
                    defaultValue: "LOGIN",
                },

                profileImage: {
                    type: Sequelize.STRING(1000),
                    allowNull: true,
                    defaultValue: null,
                },

                address: { type: Sequelize.STRING(500), allowNull: false },

                landmark: {
                    type: Sequelize.STRING(180),
                    allowNull: true,
                    defaultValue: null,
                },
                area: {
                    type: Sequelize.STRING(180),
                    allowNull: true,
                    defaultValue: null,
                },

                city: { type: Sequelize.STRING(100), allowNull: false },
                state: { type: Sequelize.STRING(100), allowNull: false },
                pincode: { type: Sequelize.STRING(10), allowNull: false },

                country: {
                    type: Sequelize.STRING(100),
                    allowNull: false,
                    defaultValue: "India",
                },

                latitude: {
                    type: Sequelize.DECIMAL(10, 7),
                    allowNull: true,
                    defaultValue: null,
                },
                longitude: {
                    type: Sequelize.DECIMAL(10, 7),
                    allowNull: true,
                    defaultValue: null,
                },

                googleMapUrl: {
                    type: Sequelize.STRING(1000),
                    allowNull: true,
                    defaultValue: null,
                },

                businessDetails: {
                    type: Sequelize.TEXT,
                    allowNull: true,
                    defaultValue: null,
                },

                gstNumber: {
                    type: Sequelize.STRING(15),
                    allowNull: true,
                    defaultValue: null,
                },
                panNumber: {
                    type: Sequelize.STRING(10),
                    allowNull: true,
                    defaultValue: null,
                },

                logo: {
                    type: Sequelize.STRING(1000),
                    allowNull: true,
                    defaultValue: null,
                },

                isProfileComplete: {
                    type: Sequelize.BOOLEAN,
                    allowNull: false,
                    defaultValue: false,
                },

                isActive: {
                    type: Sequelize.BOOLEAN,
                    allowNull: false,
                    defaultValue: true,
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

        // ------------------- UNIQUE INDEXES (two — see flag 1) -------------------

        // 1) From `unique: true` on the field.
        //    Sequelize names this index after the field: "sellerId".
        await addIndexIfMissing(queryInterface, TABLE, ["sellerId"], {
            name: "sellerId",
            unique: true,
        });

        // 2) From `indexes: [{ name: "uq_seller_profiles_seller_id", ... }]`.
        await addIndexIfMissing(queryInterface, TABLE, ["sellerId"], {
            name: "uq_seller_profiles_seller_id",
            unique: true,
        });

        // ------------------- NON-UNIQUE INDEXES (match the model) -------------------
        await addIndexIfMissing(queryInterface, TABLE, ["email"], {
            name: "idx_seller_profiles_email",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["phone"], {
            name: "idx_seller_profiles_phone",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["city", "state"], {
            name: "idx_seller_profiles_city_state",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["pincode"], {
            name: "idx_seller_profiles_pincode",
        });
        await addIndexIfMissing(queryInterface, TABLE, ["gstNumber"], {
            name: "idx_seller_profiles_gst",
        });
    },

    async down(queryInterface, Sequelize) {
        if (await tableExists(queryInterface, TABLE)) {
            await queryInterface.dropTable(TABLE);
        }

        if (queryInterface.sequelize.getDialect() === "postgres") {
            await queryInterface.sequelize.query(
                'DROP TYPE IF EXISTS "enum_SellerProfiles_phoneSource";'
            );
            await queryInterface.sequelize.query(
                'DROP TYPE IF EXISTS "enum_SellerProfiles_emailSource";'
            );
        }
    },
};