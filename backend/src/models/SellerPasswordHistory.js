"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER PASSWORD HISTORY MODEL

   FILE:
   src/models/SellerPasswordHistory.js

   ✅ FIX IN THIS REVISION
   ---------------------------------------------------------
   `resetId` now declares `references: null`.

   WHY
   ---------------------------------------------------------
   SellerPasswordReset and SellerPasswordHistory reference
   EACH OTHER:
     • SellerPasswordHistory.resetId → SellerPasswordReset.id
     • SellerPasswordReset.passwordHistoryId → SellerPasswordHistory.id

   A mutual FK between two tables cannot be created by
   per-table `Model.sync()` — whichever table Sequelize
   syncs first throws:

     ER_CANT_CREATE_TABLE: Failed to open the referenced
     table 'seller_password_<other>'

   `constraints: false` on the *association* is not enough:
   Sequelize's `createTable` path still emits a
   `FOREIGN KEY ... REFERENCES` clause unless the attribute
   itself declares `references: null`.

   The relationship stays LOGICAL — services join through
   `reset` / `consumedByReset` aliases in src/models/index.js.
   No physical FK is needed:
     • the audit data is append-only
     • nothing joins these two tables in a hot path
     • resetId / passwordHistoryId are nullable audit pointers
========================================================= */

const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/db");

const SellerPasswordHistory = sequelize.define(
  "SellerPasswordHistory",
  {
    id: {
      type: DataTypes.BIGINT.UNSIGNED,
      autoIncrement: true,
      primaryKey: true,
    },

    sellerId: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: false,
      validate: {
        notNull: { msg: "Seller ID is required." },
        isInt: { msg: "Seller ID must be a valid integer." },
        min: { args: [1], msg: "Seller ID must be greater than 0." },
      },
    },

    passwordHash: {
      type: DataTypes.STRING(255),
      allowNull: false,
      validate: {
        notEmpty: { msg: "Password hash is required." },
        len: {
          args: [20, 255],
          msg: "Password hash must contain between 20 and 255 characters.",
        },
      },
    },

    changedBy: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: true,
      defaultValue: null,
    },

    reason: {
      type: DataTypes.ENUM(
        "forgot_password",
        "manual_change",
        "admin_reset",
        "security"
      ),
      allowNull: false,
      defaultValue: "forgot_password",
      validate: {
        isIn: {
          args: [["forgot_password", "manual_change", "admin_reset", "security"]],
          msg: "Invalid password change reason.",
        },
      },
    },

    resetId: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: true,
      defaultValue: null,
      /* ✅ FIX — never emit a physical FK to seller_password_resets.
         Keeps the logical association; breaks the circular
         FK that blocked sync(). */
      references: null,
    },

    ipAddress: {
      type: DataTypes.STRING(100),
      allowNull: true,
      defaultValue: null,
      set(value) {
        if (value === null || value === undefined || value === "") {
          this.setDataValue("ipAddress", null);
          return;
        }
        this.setDataValue("ipAddress", String(value).trim());
      },
    },
  },
  {
    tableName: "seller_password_histories",
    timestamps: true,
    underscored: false,
    indexes: [
      { name: "idx_seller_password_histories_seller_id", fields: ["sellerId"] },
      { name: "idx_seller_password_histories_seller_created_at", fields: ["sellerId", "createdAt"] },
      { name: "idx_seller_password_histories_reset_id", fields: ["resetId"] },
      { name: "idx_seller_password_histories_reason", fields: ["reason"] },
    ],
  }
);

module.exports = SellerPasswordHistory;