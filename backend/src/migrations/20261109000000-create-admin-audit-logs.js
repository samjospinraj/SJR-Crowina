"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable("admin_audit_logs", {
      id: {
        type: Sequelize.UUID,
        allowNull: false,
        primaryKey: true,
      },
      admin_id: {
        type: Sequelize.UUID,
        allowNull: true, // nullable — an unauthenticated request may still be logged
      },
      admin_email: {
        type: Sequelize.STRING(255),
        allowNull: true,
      },
      admin_role: {
        type: Sequelize.STRING(64),
        allowNull: true,
      },
      action: {
        type: Sequelize.STRING(64),
        allowNull: false,
      },
      target_type: {
        type: Sequelize.STRING(64),
        allowNull: true,
      },
      target_id: {
        type: Sequelize.STRING(64),
        allowNull: true,
      },
      method: {
        type: Sequelize.STRING(10),
        allowNull: true,
      },
      path: {
        type: Sequelize.STRING(512),
        allowNull: true,
      },
      status_code: {
        type: Sequelize.INTEGER,
        allowNull: true,
      },
      ip: {
        type: Sequelize.STRING(64),
        allowNull: true,
      },
      user_agent: {
        type: Sequelize.STRING(512),
        allowNull: true,
      },
      success: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: true,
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
    });

    // Indexes that the audit UI almost certainly needs:
    await queryInterface.addIndex("admin_audit_logs", ["created_at"], {
      name: "admin_audit_logs_created_at_idx",
    });
    await queryInterface.addIndex("admin_audit_logs", ["admin_id"], {
      name: "admin_audit_logs_admin_id_idx",
    });
    await queryInterface.addIndex("admin_audit_logs", ["action"], {
      name: "admin_audit_logs_action_idx",
    });
    await queryInterface.addIndex("admin_audit_logs", ["target_type", "target_id"], {
      name: "admin_audit_logs_target_idx",
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable("admin_audit_logs");
  },
};