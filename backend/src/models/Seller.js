"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER MODEL

   FILE:
   src/models/Seller.js
========================================================= */

const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/db");

const SELLER_LIMITS = {
  FIRST_NAME: { MIN: 2, MAX: 50 },
  LAST_NAME: { MIN: 1, MAX: 50 },
  STORE_NAME: { MIN: 2, MAX: 100 },
  EMAIL: { MIN: 5, MAX: 255 },
  PHONE: { MIN: 7, MAX: 20 },
  PASSWORD_HASH: { MIN: 20, MAX: 255 },
  TELEGRAM_CHAT_ID: { MIN: 1, MAX: 100 },
  REASON: { MAX: 500 },
};

const normalizeText = (value) =>
  String(value ?? "").trim().replace(/\s+/g, " ");

const normalizeEmail = (value) =>
  String(value ?? "").trim().toLowerCase();

const normalizePhone = (value) =>
  String(value ?? "").replace(/\D/g, "");

const normalizeTelegramChatId = (value) => {
  if (value === null || value === undefined || value === "") return null;
  return String(value).trim();
};

const Seller = sequelize.define(
  "Seller",
  {
    id: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: false,
      autoIncrement: true,
      primaryKey: true,
    },

    firstName: {
      type: DataTypes.STRING(SELLER_LIMITS.FIRST_NAME.MAX),
      allowNull: false,
      validate: {
        notEmpty: { msg: "First name is required." },
        len: {
          args: [SELLER_LIMITS.FIRST_NAME.MIN, SELLER_LIMITS.FIRST_NAME.MAX],
          msg: `First name must contain between ${SELLER_LIMITS.FIRST_NAME.MIN} and ${SELLER_LIMITS.FIRST_NAME.MAX} characters.`,
        },
        is: {
          args: /^[A-Za-zÀ-ÖØ-öø-ÿ' -]+$/,
          msg: "First name contains invalid characters.",
        },
      },
      set(value) { this.setDataValue("firstName", normalizeText(value)); },
    },

    lastName: {
      type: DataTypes.STRING(SELLER_LIMITS.LAST_NAME.MAX),
      allowNull: false,
      validate: {
        notEmpty: { msg: "Last name is required." },
        len: {
          args: [SELLER_LIMITS.LAST_NAME.MIN, SELLER_LIMITS.LAST_NAME.MAX],
          msg: `Last name must contain between ${SELLER_LIMITS.LAST_NAME.MIN} and ${SELLER_LIMITS.LAST_NAME.MAX} characters.`,
        },
        is: {
          args: /^[A-Za-zÀ-ÖØ-öø-ÿ' -]+$/,
          msg: "Last name contains invalid characters.",
        },
      },
      set(value) { this.setDataValue("lastName", normalizeText(value)); },
    },

    storeName: {
      type: DataTypes.STRING(SELLER_LIMITS.STORE_NAME.MAX),
      allowNull: false,
      validate: {
        notEmpty: { msg: "Store name is required." },
        len: {
          args: [SELLER_LIMITS.STORE_NAME.MIN, SELLER_LIMITS.STORE_NAME.MAX],
          msg: `Store name must contain between ${SELLER_LIMITS.STORE_NAME.MIN} and ${SELLER_LIMITS.STORE_NAME.MAX} characters.`,
        },
        is: {
          args: /^[A-Za-z0-9À-ÖØ-öø-ÿ&'()., _-]+$/,
          msg: "Store name contains invalid characters.",
        },
      },
      set(value) { this.setDataValue("storeName", normalizeText(value)); },
    },

    email: {
      type: DataTypes.STRING(SELLER_LIMITS.EMAIL.MAX),
      allowNull: false,
      validate: {
        notEmpty: { msg: "Email is required." },
        len: {
          args: [SELLER_LIMITS.EMAIL.MIN, SELLER_LIMITS.EMAIL.MAX],
          msg: `Email must contain between ${SELLER_LIMITS.EMAIL.MIN} and ${SELLER_LIMITS.EMAIL.MAX} characters.`,
        },
        isEmail: { msg: "Please provide a valid email address." },
      },
      set(value) { this.setDataValue("email", normalizeEmail(value)); },
    },

    phone: {
      type: DataTypes.STRING(SELLER_LIMITS.PHONE.MAX),
      allowNull: false,
      validate: {
        notEmpty: { msg: "Phone number is required." },
        len: {
          args: [SELLER_LIMITS.PHONE.MIN, SELLER_LIMITS.PHONE.MAX],
          msg: `Phone number must contain between ${SELLER_LIMITS.PHONE.MIN} and ${SELLER_LIMITS.PHONE.MAX} digits.`,
        },
        is: {
          args: /^[0-9]+$/,
          msg: "Phone number must contain digits only.",
        },
      },
      set(value) { this.setDataValue("phone", normalizePhone(value)); },
    },

    passwordHash: {
      type: DataTypes.STRING(SELLER_LIMITS.PASSWORD_HASH.MAX),
      allowNull: false,
      validate: {
        notEmpty: { msg: "Password hash is required." },
        len: {
          args: [SELLER_LIMITS.PASSWORD_HASH.MIN, SELLER_LIMITS.PASSWORD_HASH.MAX],
          msg: `Password hash must contain between ${SELLER_LIMITS.PASSWORD_HASH.MIN} and ${SELLER_LIMITS.PASSWORD_HASH.MAX} characters.`,
        },
      },
    },

    role: {
      type: DataTypes.ENUM("seller"),
      allowNull: false,
      defaultValue: "seller",
      validate: {
        isIn: { args: [["seller"]], msg: "Invalid seller role." },
      },
    },

    emailVerified: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },

    phoneVerified: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },

    telegramChatId: {
      type: DataTypes.STRING(SELLER_LIMITS.TELEGRAM_CHAT_ID.MAX),
      allowNull: true,
      defaultValue: null,
      validate: {
        len: {
          args: [SELLER_LIMITS.TELEGRAM_CHAT_ID.MIN, SELLER_LIMITS.TELEGRAM_CHAT_ID.MAX],
          msg: `Telegram chat ID must contain between ${SELLER_LIMITS.TELEGRAM_CHAT_ID.MIN} and ${SELLER_LIMITS.TELEGRAM_CHAT_ID.MAX} characters.`,
        },
        is: {
          args: /^-?[0-9]+$/,
          msg: "Telegram chat ID must contain digits only and may start with '-'.",
        },
      },
      set(value) { this.setDataValue("telegramChatId", normalizeTelegramChatId(value)); },
    },

    telegramVerified: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },

    verificationMethod: {
      type: DataTypes.ENUM("email", "sms", "whatsapp", "telegram"),
      allowNull: false,
      defaultValue: "email",
      validate: {
        isIn: {
          args: [["email", "sms", "whatsapp", "telegram"]],
          msg: "Invalid verification method.",
        },
      },
    },

    status: {
      type: DataTypes.ENUM("active", "inactive", "blocked", "suspended"),
      allowNull: false,
      defaultValue: "active",
      validate: {
        isIn: {
          args: [["active", "inactive", "blocked", "suspended"]],
          msg: "Invalid seller account status.",
        },
      },
    },

    lastLoginAt: { type: DataTypes.DATE, allowNull: true, defaultValue: null },
    verifiedAt: { type: DataTypes.DATE, allowNull: true, defaultValue: null },

    approvedAt: { type: DataTypes.DATE, allowNull: true, defaultValue: null },
    approvedBy: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true, defaultValue: null },
    
    rejectedAt: { type: DataTypes.DATE, allowNull: true, defaultValue: null },
    rejectedBy: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true, defaultValue: null },
    rejectionReason: { type: DataTypes.STRING(SELLER_LIMITS.REASON.MAX), allowNull: true, defaultValue: null },
    
    suspendedAt: { type: DataTypes.DATE, allowNull: true, defaultValue: null },
    suspendedBy: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true, defaultValue: null },
    suspensionReason: { type: DataTypes.STRING(SELLER_LIMITS.REASON.MAX), allowNull: true, defaultValue: null },
    
    reactivatedAt: { type: DataTypes.DATE, allowNull: true, defaultValue: null },
    reactivatedBy: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true, defaultValue: null },
    
    updatedBy: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true, defaultValue: null },
  },
  {
    tableName: "sellers",
    timestamps: true,
    underscored: false,
    indexes: [
      { name: "uq_sellers_store_name", unique: true, fields: ["storeName"] },
      { name: "uq_sellers_email", unique: true, fields: ["email"] },
      { name: "uq_sellers_phone", unique: true, fields: ["phone"] },
      { name: "uq_sellers_telegram_chat_id", unique: true, fields: ["telegramChatId"] },
      { name: "idx_sellers_status", fields: ["status"] },
      { name: "idx_sellers_role", fields: ["role"] },
      { name: "idx_sellers_verification_method", fields: ["verificationMethod"] },
      { name: "idx_sellers_approved_at", fields: ["approvedAt"] },
      { name: "idx_sellers_rejected_at", fields: ["rejectedAt"] },
      { name: "idx_sellers_suspended_at", fields: ["suspendedAt"] },
      { name: "idx_sellers_status_approved_rejected", fields: ["status", "approvedAt", "rejectedAt"] },
    ],
  }
);

Seller.syncNamesFromProfile = async function syncNamesFromProfile(
  sellerId,
  { sellerName, businessName, transaction } = {}
) {
  if (!sellerId) {
    const err = new Error("Seller.syncNamesFromProfile: sellerId is required.");
    err.code = "SELLER_SYNC_MISSING_SELLER_ID";
    err.status = 400;
    err.statusCode = 400;
    throw err;
  }

  const hasSellerName = typeof sellerName === "string" && sellerName.trim().length > 0;
  const hasBusinessName = typeof businessName === "string" && businessName.trim().length > 0;

  if (!hasSellerName && !hasBusinessName) return null;

  const seller = await Seller.findByPk(sellerId, { transaction });
  if (!seller) {
    const err = new Error(`Seller.syncNamesFromProfile: Seller ${sellerId} not found.`);
    err.code = "SELLER_NOT_FOUND";
    err.status = 404;
    err.statusCode = 404;
    throw err;
  }

  const updates = {};

  if (hasSellerName) {
    const normalized = sellerName.trim().replace(/\s+/g, " ");
    const parts = normalized.split(" ");
    const newFirst = parts[0] || "";
    const newLast = parts.slice(1).join(" ") || String(seller.lastName || "").trim();

    if (newFirst && (newFirst !== seller.firstName || newLast !== seller.lastName)) {
      updates.firstName = newFirst;
      if (newLast) updates.lastName = newLast;
    }
  }

  if (hasBusinessName) {
    const newStoreName = businessName.trim().replace(/\s+/g, " ");
    const currentStoreName = String(seller.storeName || "").trim();

    if (newStoreName.toLowerCase() !== currentStoreName.toLowerCase()) {
      const clash = await Seller.findOne({ where: { storeName: newStoreName }, transaction });
      if (clash && String(clash.id) !== String(sellerId)) {
        const err = new Error(`Store name "${newStoreName}" is already taken by another seller.`);
        err.code = "SELLER_STORE_NAME_TAKEN";
        err.status = 409;
        err.statusCode = 409;
        err.field = "businessName";
        throw err;
      }
      updates.storeName = newStoreName;
    }
  }

  if (Object.keys(updates).length === 0) return null;
  await seller.update(updates, { transaction });
  return seller;
};

module.exports = Seller;