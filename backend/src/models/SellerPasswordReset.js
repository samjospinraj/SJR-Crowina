"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER PASSWORD RESET MODEL

   FILE:
   src/models/SellerPasswordReset.js

   ✅ FIX IN THIS REVISION
   ---------------------------------------------------------
   `passwordHistoryId` now declares `references: null`.

   WHY
   ---------------------------------------------------------
   SellerPasswordReset and SellerPasswordHistory reference
   EACH OTHER:
     • SellerPasswordReset.passwordHistoryId → SellerPasswordHistory.id
     • SellerPasswordHistory.resetId         → SellerPasswordReset.id

   A mutual FK between two tables cannot be created by
   per-table `Model.sync()` — whichever table Sequelize
   syncs first throws:

     ER_CANT_CREATE_TABLE: Failed to open the referenced
     table 'seller_password_<other>'

   `constraints: false` on the association is not enough:
   Sequelize's `createTable` path still emits a
   `FOREIGN KEY ... REFERENCES` clause unless the attribute
   itself declares `references: null`.

   The relationship stays LOGICAL — services join through
   `passwordHistoryRecord` / `consumedByReset` aliases in
   src/models/index.js. No physical FK is needed:
     • the audit data is append-only
     • nothing joins these two tables in a hot path
     • passwordHistoryId is a nullable audit pointer
========================================================= */

const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/db");

require("dotenv").config();

const RESET_MAX_ATTEMPTS = Number(process.env.RESET_MAX_ATTEMPTS) || 5;

const SellerPasswordReset = sequelize.define(
  "SellerPasswordReset",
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

    email: {
      type: DataTypes.STRING(255),
      allowNull: false,
      validate: {
        notNull: { msg: "Email is required." },
        notEmpty: { msg: "Email cannot be empty." },
        isEmail: { msg: "Please provide a valid email address." },
        len: { args: [5, 255], msg: "Email must be between 5 and 255 characters." },
      },
      set(value) {
        this.setDataValue("email", String(value ?? "").trim().toLowerCase());
      },
    },

    // Store only a HASH of the reset token — never the raw token.
    tokenHash: {
      type: DataTypes.STRING(255),
      allowNull: false,
      validate: {
        notEmpty: { msg: "Reset token hash is required." },
        len: { args: [20, 255], msg: "Reset token hash must contain between 20 and 255 characters." },
      },
    },

    // Optional short OTP hash if you verify via OTP alongside the link token.
    otpHash: {
      type: DataTypes.STRING(255),
      allowNull: true,
      defaultValue: null,
    },

    channel: {
      type: DataTypes.ENUM("email", "sms", "whatsapp", "telegram"),
      allowNull: false,
      defaultValue: "email",
      validate: {
        notNull: { msg: "Reset channel is required." },
        isIn: {
          args: [["email", "sms", "whatsapp", "telegram"]],
          msg: "Invalid reset channel.",
        },
      },
    },

    telegramChatId: {
      type: DataTypes.STRING(100),
      allowNull: true,
      defaultValue: null,
      set(value) {
        if (value === null || value === undefined || value === "") {
          this.setDataValue("telegramChatId", null);
          return;
        }
        this.setDataValue("telegramChatId", String(value).trim());
      },
    },

    requestedAt: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
      validate: { isDate: { msg: "Request time must be a valid date." } },
    },

    // ✅ NEW — drives the "Resend" button countdown
    resendAllowedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      defaultValue: null,
      validate: { isDate: { msg: "Resend allowed time must be a valid date." } },
    },

    expiresAt: {
      type: DataTypes.DATE,
      allowNull: false,
      validate: { isDate: { msg: "Expiry time must be a valid date." } },
    },

    attempts: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      defaultValue: 0,
      validate: { min: { args: [0], msg: "Attempts cannot be negative." } },
    },

    maxAttempts: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      defaultValue: RESET_MAX_ATTEMPTS,
      validate: { min: { args: [1], msg: "Maximum attempts must be at least 1." } },
    },

    lockedUntil: {
      type: DataTypes.DATE,
      allowNull: true,
      defaultValue: null,
      validate: { isDate: { msg: "Lock time must be a valid date." } },
    },

    // ✅ NEW — records whether the reset was confirmed via link-token or OTP
    verifiedViaToken: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },

    status: {
      type: DataTypes.ENUM(
        "pending",
        "verified",
        "used",
        "expired",
        "cancelled",
        "locked"
      ),
      allowNull: false,
      defaultValue: "pending",
      validate: {
        notNull: { msg: "Reset status is required." },
        isIn: {
          args: [["pending", "verified", "used", "expired", "cancelled", "locked"]],
          msg: "Invalid reset status.",
        },
      },
    },

    verifiedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      defaultValue: null,
      validate: { isDate: { msg: "Verified time must be a valid date." } },
    },

    usedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      defaultValue: null,
      validate: { isDate: { msg: "Used time must be a valid date." } },
    },

    // ✅ NEW — audit for cancellation
    cancelledAt: {
      type: DataTypes.DATE,
      allowNull: true,
      defaultValue: null,
      validate: { isDate: { msg: "Cancelled time must be a valid date." } },
    },
    cancelledBy: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: true,
      defaultValue: null,
    },

    // ✅ NEW — the exact SellerPasswordHistory row that consumed this reset.
    //     LOGICAL pointer only — no physical FK (see header).
    passwordHistoryId: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: true,
      defaultValue: null,
      /* ✅ FIX — never emit a physical FK to seller_password_histories.
         Prevents the mutual-FK sync failure:
           "Failed to open the referenced table 'seller_password_histories'". */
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
      validate: { len: { args: [1, 100], msg: "IP address cannot exceed 100 characters." } },
    },

    userAgent: {
      type: DataTypes.STRING(2000),
      allowNull: true,
      defaultValue: null,
      set(value) {
        if (value === null || value === undefined || value === "") {
          this.setDataValue("userAgent", null);
          return;
        }
        this.setDataValue("userAgent", String(value).trim());
      },
      validate: { len: { args: [1, 2000], msg: "User agent cannot exceed 2000 characters." } },
    },
  },
  {
    tableName: "seller_password_resets",
    timestamps: true,
    underscored: false,
    indexes: [
      { name: "idx_seller_password_resets_seller_id", fields: ["sellerId"] },
      { name: "idx_seller_password_resets_email", fields: ["email"] },
      { name: "idx_seller_password_resets_token_hash", fields: ["tokenHash"] },
      { name: "idx_seller_password_resets_status", fields: ["status"] },
      { name: "idx_seller_password_resets_expires_at", fields: ["expiresAt"] },
      { name: "idx_seller_password_resets_requested_at", fields: ["requestedAt"] },
      { name: "idx_seller_password_resets_resend_allowed_at", fields: ["resendAllowedAt"] },
      { name: "idx_seller_password_resets_seller_status", fields: ["sellerId", "status"] },
      { name: "idx_seller_password_resets_seller_channel_status", fields: ["sellerId", "channel", "status"] },
      { name: "idx_seller_password_resets_seller_created_at", fields: ["sellerId", "createdAt"] },
      { name: "idx_seller_password_resets_email_status", fields: ["email", "status"] },
    ],
  }
);

module.exports = SellerPasswordReset;