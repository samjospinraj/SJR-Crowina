"use strict";

const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/db");

require("dotenv").config();

const OTP_MAX_ATTEMPTS = Number(process.env.OTP_MAX_ATTEMPTS) || 5;

const SellerLoginOtp = sequelize.define(
    "SellerLoginOtp",
    {
        id: {
            type: DataTypes.BIGINT.UNSIGNED,
            autoIncrement: true,
            primaryKey: true,
        },
        sellerId: {
            type: DataTypes.BIGINT.UNSIGNED,
            allowNull: false,
            validate: { notEmpty: { msg: "Seller ID is required." } },
        },
        email: {
            type: DataTypes.STRING(255),
            allowNull: false,
            validate: {
                notEmpty: { msg: "Seller email is required." },
                isEmail: { msg: "Invalid seller email address." },
            },
            set(value) {
                this.setDataValue("email", String(value || "").trim().toLowerCase());
            },
        },
        telegramChatId: {
            type: DataTypes.STRING(100),
            allowNull: true,
            defaultValue: null,
        },
        channel: {
            type: DataTypes.ENUM("email", "telegram"),
            allowNull: false,
        },
        otpHash: {
            type: DataTypes.STRING(255),
            allowNull: false,
            validate: { notEmpty: { msg: "OTP hash is required." } },
        },
        sentAt: {
            type: DataTypes.DATE,
            allowNull: false,
            defaultValue: DataTypes.NOW,
        },
        expiresAt: {
            type: DataTypes.DATE,
            allowNull: false,
            validate: {
                isDate: { msg: "OTP expiry time must be a valid date." },
            },
        },
        attempts: {
            type: DataTypes.INTEGER.UNSIGNED,
            allowNull: false,
            defaultValue: 0,
            validate: { min: { args: [0], msg: "OTP attempts cannot be negative." } },
        },
        maxAttempts: {
            type: DataTypes.INTEGER.UNSIGNED,
            allowNull: false,
            defaultValue: OTP_MAX_ATTEMPTS,
            validate: { min: { args: [1], msg: "Maximum OTP attempts must be at least 1." } },
        },
        lockedUntil: {
            type: DataTypes.DATE,
            allowNull: true,
            defaultValue: null,
        },
        verified: {
            type: DataTypes.BOOLEAN,
            allowNull: false,
            defaultValue: false,
        },
        verifiedAt: {
            type: DataTypes.DATE,
            allowNull: true,
            defaultValue: null,
        },
    },
    {
        tableName: "seller_login_otps",
        timestamps: true,
        underscored: false,
        indexes: [
            { name: "idx_seller_login_otps_seller_id", fields: ["sellerId"] },
            { name: "idx_seller_login_otps_email", fields: ["email"] },
            { name: "idx_seller_login_otps_telegram_chat_id", fields: ["telegramChatId"] },
            { name: "idx_seller_login_otps_channel", fields: ["channel"] },
            { name: "idx_seller_login_otps_expires_at", fields: ["expiresAt"] },
            { name: "idx_seller_login_otps_sent_at", fields: ["sentAt"] },
            { name: "idx_seller_login_otps_seller_channel_verified", fields: ["sellerId", "channel", "verified"] },
            { name: "idx_seller_login_otps_seller_created_at", fields: ["sellerId", "createdAt"] },
            { name: "idx_seller_login_otps_email_channel_verified", fields: ["email", "channel", "verified"] },
            { name: "idx_seller_login_otps_seller_expires_at", fields: ["sellerId", "expiresAt"] },
        ],
    }
);

module.exports = SellerLoginOtp;