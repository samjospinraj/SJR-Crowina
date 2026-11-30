"use strict";

const TABLE = "product_units";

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

module.exports = {
  async up(queryInterface, Sequelize) {
    if (!(await tableExists(queryInterface))) return;

    if (!(await columnExists(queryInterface, "createdByRole"))) {
      await queryInterface.addColumn(TABLE, "createdByRole", {
        type: Sequelize.STRING(20),
        allowNull: true,
      });
    }

    if (!(await columnExists(queryInterface, "createdById"))) {
      await queryInterface.addColumn(TABLE, "createdById", {
        type: Sequelize.STRING(64),
        allowNull: true,
      });
    }

    if (!(await indexExists(queryInterface, "idx_product_units_role_owner"))) {
      await queryInterface.addIndex(TABLE, ["createdByRole", "createdById"], {
        name: "idx_product_units_role_owner",
      });
    }
  },

  async down(queryInterface) {
    if (!(await tableExists(queryInterface))) return;

    if (await indexExists(queryInterface, "idx_product_units_role_owner")) {
      await queryInterface.removeIndex(TABLE, "idx_product_units_role_owner");
    }
    if (await columnExists(queryInterface, "createdById")) {
      await queryInterface.removeColumn(TABLE, "createdById");
    }
    if (await columnExists(queryInterface, "createdByRole")) {
      await queryInterface.removeColumn(TABLE, "createdByRole");
    }
  },
};
