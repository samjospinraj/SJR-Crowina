"use strict";

const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/db");

require("dotenv").config();

const OTP_MAX_ATTEMPTS = Number(process.env.OTP_MAX_ATTEMPTS) || 5;

const SellerOtp = sequelize.define(
    "SellerOtp",
    {
        id: {
            type: DataTypes.BIGINT.UNSIGNED,
            autoIncrement: true,
            primaryKey: true,
        },
        registrationId: {
            type: DataTypes.BIGINT.UNSIGNED,
            allowNull: false,
        },
        email: {
            type: DataTypes.STRING(255),
            allowNull: false,
            validate: {
                notEmpty: { msg: "Email is required." },
                isEmail: { msg: "Please provide a valid email address." },
            },
            set(value) {
                this.setDataValue("email", String(value || "").trim().toLowerCase());
            },
        },
        otpHash: {
            type: DataTypes.STRING(255),
            allowNull: false,
            validate: { notEmpty: { msg: "OTP hash is required." } },
        },
        verificationMethod: {
            type: DataTypes.ENUM("email", "sms", "whatsapp", "telegram"),
            allowNull: false,
            defaultValue: "email",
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
        tableName: "seller_otps",
        timestamps: true,
        underscored: false,
        indexes: [
            { name: "idx_seller_otps_registration_id", fields: ["registrationId"] },
            { name: "idx_seller_otps_email", fields: ["email"] },
            { name: "idx_seller_otps_expires_at", fields: ["expiresAt"] },
            { name: "idx_seller_otps_sent_at", fields: ["sentAt"] },
            { name: "idx_seller_otps_registration_verified", fields: ["registrationId", "verified"] },
            { name: "idx_seller_otps_registration_email", fields: ["registrationId", "email"] },
            { name: "idx_seller_otps_registration_created_at", fields: ["registrationId", "createdAt"] },
            { name: "idx_seller_otps_registration_method", fields: ["registrationId", "verificationMethod"] },
        ],
    }
);

module.exports = SellerOtp;