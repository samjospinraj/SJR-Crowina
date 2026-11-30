"use strict";

const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/db");

const SellerLogin = sequelize.define(
    "SellerLogin",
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
                if (value !== null && value !== undefined) {
                    this.setDataValue("email", String(value).trim().toLowerCase());
                }
            },
        },
        verificationMethod: {
            type: DataTypes.ENUM("email", "sms", "whatsapp", "telegram"),
            allowNull: false,
            defaultValue: "email",
            validate: {
                notNull: { msg: "Verification method is required." },
                isIn: {
                    args: [["email", "sms", "whatsapp", "telegram"]],
                    msg: "Invalid verification method.",
                },
            },
        },
        loginStartedAt: {
            type: DataTypes.DATE,
            allowNull: false,
            defaultValue: DataTypes.NOW,
            validate: {
                notNull: { msg: "Login started time is required." },
                isDate: { msg: "Login started time must be a valid date." },
            },
        },
        otpSentAt: {
            type: DataTypes.DATE,
            allowNull: true,
            defaultValue: null,
            validate: { isDate: { msg: "OTP sent time must be a valid date." } },
        },
        otpVerifiedAt: {
            type: DataTypes.DATE,
            allowNull: true,
            defaultValue: null,
            validate: { isDate: { msg: "OTP verified time must be a valid date." } },
        },
        loginAt: {
            type: DataTypes.DATE,
            allowNull: true,
            defaultValue: null,
            validate: { isDate: { msg: "Login time must be a valid date." } },
        },
        logoutAt: {
            type: DataTypes.DATE,
            allowNull: true,
            defaultValue: null,
            validate: { isDate: { msg: "Logout time must be a valid date." } },
        },
        status: {
            type: DataTypes.ENUM("pending", "success", "failed", "expired", "locked", "logged_out"),
            allowNull: false,
            defaultValue: "pending",
            validate: {
                notNull: { msg: "Login status is required." },
                isIn: {
                    args: [["pending", "success", "failed", "expired", "locked", "logged_out"]],
                    msg: "Invalid login status.",
                },
            },
        },
        ipAddress: {
            type: DataTypes.STRING(100),
            allowNull: true,
            defaultValue: null,
            set(value) {
                if (value !== null && value !== undefined) {
                    this.setDataValue("ipAddress", String(value).trim());
                }
            },
            validate: { len: { args: [1, 100], msg: "IP address cannot exceed 100 characters." } },
        },
        userAgent: {
            type: DataTypes.STRING(2000),
            allowNull: true,
            defaultValue: null,
            set(value) {
                if (value !== null && value !== undefined) {
                    this.setDataValue("userAgent", String(value).trim());
                }
            },
            validate: { len: { args: [1, 2000], msg: "User agent cannot exceed 2000 characters." } },
        },
    },
    {
        tableName: "seller_logins",
        timestamps: true,
        underscored: false,
        indexes: [
            { name: "seller_logins_seller_id_idx", fields: ["sellerId"] },
            { name: "seller_logins_seller_created_idx", fields: ["sellerId", "createdAt"] },
            { name: "seller_logins_email_idx", fields: ["email"] },
            { name: "seller_logins_status_idx", fields: ["status"] },
            { name: "seller_logins_verification_method_idx", fields: ["verificationMethod"] },
            { name: "seller_logins_login_at_idx", fields: ["loginAt"] },
            { name: "seller_logins_login_started_at_idx", fields: ["loginStartedAt"] },
            { name: "seller_logins_otp_verified_at_idx", fields: ["otpVerifiedAt"] },
            { name: "seller_logins_seller_status_idx", fields: ["sellerId", "status"] },
            { name: "seller_logins_seller_method_status_idx", fields: ["sellerId", "verificationMethod", "status"] },
        ],
    }
);

module.exports = SellerLogin;