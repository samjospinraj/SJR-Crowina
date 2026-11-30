"use strict";

const TABLE = "products";

const ADDED_COLUMNS = [
  "metaKeywords",
  "metaDescription",
  "metaTitle",
  "soldCount",
  "viewCount",
  "publishedAt",
  "rejectionReason",
  "isFeatured",
  "images",
  "thumbnail",
  "isReturnable",
  "warrantyPeriodDays",
  "heightCm",
  "widthCm",
  "lengthCm",
  "weightGrams",
  "hsnCode",
  "slug",
];

const MODEL_INDEXES = [
  {
    name: "uq_products_seller_sku",
    fields: ["sellerId", "sku"],
    unique: true,
  },
  {
    name: "uq_products_seller_slug",
    fields: ["sellerId", "slug"],
    unique: true,
  },
  { name: "idx_products_hsn_code", fields: ["hsnCode"] },
  { name: "idx_products_is_featured", fields: ["isFeatured"] },
  { name: "idx_products_published_at", fields: ["publishedAt"] },
  { name: "idx_products_seller_status", fields: ["sellerId", "status"] },
  {
    name: "idx_products_status_published_at",
    fields: ["status", "publishedAt"],
  },
];

async function tableExists(queryInterface) {
  const tables = await queryInterface.showAllTables();
  return tables
    .map((table) => (typeof table === "string" ? table : table.tableName))
    .includes(TABLE);
}

async function columnExists(queryInterface, column) {
  const columns = await queryInterface.describeTable(TABLE);
  return Object.prototype.hasOwnProperty.call(columns, column);
}

async function indexExists(queryInterface, indexName) {
  const indexes = await queryInterface.showIndex(TABLE);
  return indexes.some((index) => index.name === indexName);
}

async function addIndexIfMissing(queryInterface, index) {
  if (await indexExists(queryInterface, index.name)) return;
  await queryInterface.addIndex(TABLE, index.fields, {
    name: index.name,
    unique: Boolean(index.unique),
  });
}

module.exports = {
  async up(queryInterface, Sequelize) {
    if (!(await tableExists(queryInterface))) {
      throw new Error(
        `Cannot align product schema: table "${TABLE}" does not exist.`
      );
    }

    const columns = {
      slug: {
        type: Sequelize.STRING(220),
        allowNull: true,
        defaultValue: null,
      },
      hsnCode: {
        type: Sequelize.STRING(20),
        allowNull: true,
        defaultValue: null,
      },
      weightGrams: {
        type: Sequelize.DECIMAL(10, 3),
        allowNull: true,
        defaultValue: null,
      },
      lengthCm: {
        type: Sequelize.DECIMAL(8, 2),
        allowNull: true,
        defaultValue: null,
      },
      widthCm: {
        type: Sequelize.DECIMAL(8, 2),
        allowNull: true,
        defaultValue: null,
      },
      heightCm: {
        type: Sequelize.DECIMAL(8, 2),
        allowNull: true,
        defaultValue: null,
      },
      warrantyPeriodDays: {
        type: Sequelize.INTEGER,
        allowNull: true,
        defaultValue: null,
      },
      isReturnable: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: true,
      },
      thumbnail: {
        type: Sequelize.STRING(500),
        allowNull: true,
        defaultValue: null,
      },
      images: {
        type: Sequelize.JSON,
        allowNull: true,
        defaultValue: null,
      },
      isFeatured: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      rejectionReason: {
        type: Sequelize.TEXT,
        allowNull: true,
        defaultValue: null,
      },
      publishedAt: {
        type: Sequelize.DATE,
        allowNull: true,
        defaultValue: null,
      },
      viewCount: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: false,
        defaultValue: 0,
      },
      soldCount: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: false,
        defaultValue: 0,
      },
      metaTitle: {
        type: Sequelize.STRING(180),
        allowNull: true,
        defaultValue: null,
      },
      metaDescription: {
        type: Sequelize.STRING(320),
        allowNull: true,
        defaultValue: null,
      },
      metaKeywords: {
        type: Sequelize.JSON,
        allowNull: true,
        defaultValue: null,
      },
    };

    for (const column of ADDED_COLUMNS.slice().reverse()) {
      if (!(await columnExists(queryInterface, column))) {
        await queryInterface.addColumn(TABLE, column, columns[column]);
      }
    }

    await queryInterface.changeColumn(TABLE, "description", {
      type: Sequelize.TEXT,
      allowNull: true,
      defaultValue: null,
    });

    if (await indexExists(queryInterface, "uq_products_sku")) {
      await queryInterface.removeIndex(TABLE, "uq_products_sku");
    }

    for (const index of MODEL_INDEXES) {
      await addIndexIfMissing(queryInterface, index);
    }
  },

  async down(queryInterface, Sequelize) {
    if (!(await tableExists(queryInterface))) return;

    const [rows] = await queryInterface.sequelize.query(
      `SELECT COUNT(*) AS count FROM ${TABLE} WHERE description IS NULL`
    );
    if (Number(rows?.[0]?.count) > 0) {
      throw new Error(
        "Cannot restore products.description to NOT NULL while drafts without descriptions exist."
      );
    }

    for (const index of MODEL_INDEXES.slice().reverse()) {
      if (await indexExists(queryInterface, index.name)) {
        await queryInterface.removeIndex(TABLE, index.name);
      }
    }

    await queryInterface.changeColumn(TABLE, "description", {
      type: Sequelize.TEXT,
      allowNull: false,
    });

    for (const column of ADDED_COLUMNS) {
      if (await columnExists(queryInterface, column)) {
        await queryInterface.removeColumn(TABLE, column);
      }
    }

    if (!(await indexExists(queryInterface, "uq_products_sku"))) {
      await queryInterface.addIndex(TABLE, ["sku"], {
        name: "uq_products_sku",
        unique: true,
      });
    }
  },
};
