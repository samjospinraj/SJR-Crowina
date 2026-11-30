"use strict";

const TABLE = "categories";

async function columnExists(queryInterface, table, column) {
  const description = await queryInterface.describeTable(table);
  return Object.prototype.hasOwnProperty.call(description, column);
}

module.exports = {
  async up(queryInterface, Sequelize) {
    if (!(await columnExists(queryInterface, TABLE, "order"))) {
      await queryInterface.addColumn(TABLE, "order", {
        type: Sequelize.INTEGER,
        allowNull: false,
        defaultValue: 0,
      });
      console.log("[migration] categories.order added.");
    } else {
      console.warn("[migration] categories.order already exists — skipping.");
    }

    const indexes = await queryInterface.showIndex(TABLE);
    if (!indexes.some((i) => i.name === "idx_categories_parent_order")) {
      await queryInterface.addIndex(TABLE, ["parentId", "order"], {
        name: "idx_categories_parent_order",
      });
      console.log("[migration] idx_categories_parent_order added.");
    }
  },

  async down(queryInterface) {
    const indexes = await queryInterface.showIndex(TABLE);
    if (indexes.some((i) => i.name === "idx_categories_parent_order")) {
      await queryInterface.removeIndex(TABLE, "idx_categories_parent_order");
    }
    if (await columnExists(queryInterface, TABLE, "order")) {
      await queryInterface.removeColumn(TABLE, "order");
    }
  },
};