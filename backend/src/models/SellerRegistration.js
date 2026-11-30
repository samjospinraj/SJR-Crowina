"use strict";

const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/db");

const SellerRegistration = sequelize.define(
    "SellerRegistration",
    {
        id: {
            type: DataTypes.BIGINT.UNSIGNED,
            autoIncrement: true,
            primaryKey: true,
        },
        firstName: {
            type: DataTypes.STRING(50),
            allowNull: false,
            validate: {
                notEmpty: { msg: "First name is required." },
                len: { args: [2, 50], msg: "First name must contain between 2 and 50 characters." },
            },
            set(value) {
                this.setDataValue("firstName", String(value ?? "").trim().replace(/\s+/g, " "));
            },
        },
        lastName: {
            type: DataTypes.STRING(50),
            allowNull: false,
            validate: {
                notEmpty: { msg: "Last name is required." },
                len: { args: [1, 50], msg: "Last name must contain between 1 and 50 characters." },
            },
            set(value) {
                this.setDataValue("lastName", String(value ?? "").trim().replace(/\s+/g, " "));
            },
        },
        storeName: {
            type: DataTypes.STRING(100),
            allowNull: false,
            validate: {
                notEmpty: { msg: "Store name is required." },
                len: { args: [2, 100], msg: "Store name must contain between 2 and 100 characters." },
            },
            set(value) {
                this.setDataValue("storeName", String(value ?? "").trim().replace(/\s+/g, " "));
            },
        },
        email: {
            type: DataTypes.STRING(255),
            allowNull: false,
            validate: {
                notEmpty: { msg: "Email is required." },
                isEmail: { msg: "Please provide a valid email address." },
            },
            set(value) {
                this.setDataValue("email", String(value ?? "").trim().toLowerCase());
            },
        },
        phone: {
            type: DataTypes.STRING(20),
            allowNull: false,
            validate: {
                notEmpty: { msg: "Phone number is required." },
                is: { args: /^[0-9]+$/, msg: "Phone number must contain digits only." },
            },
            set(value) {
                this.setDataValue("phone", String(value ?? "").replace(/\D/g, ""));
            },
        },
        passwordHash: {
            type: DataTypes.STRING(255),
            allowNull: false,
            validate: { notEmpty: { msg: "Password hash is required." } },
        },
        verificationMethod: {
            type: DataTypes.ENUM("email", "sms", "whatsapp", "telegram"),
            allowNull: false,
            defaultValue: "email",
        },
        verified: {
            type: DataTypes.BOOLEAN,
            allowNull: false,
            defaultValue: false,
        },
        telegramChatId: {
            type: DataTypes.STRING(100),
            allowNull: true,
            defaultValue: null,
        },
        telegramLinkToken: {
            type: DataTypes.STRING(120),
            allowNull: true,
            defaultValue: null,
        },
        telegramLinkTokenExpiresAt: {
            type: DataTypes.DATE,
            allowNull: true,
            defaultValue: null,
        },
        expiresAt: {
            type: DataTypes.DATE,
            allowNull: false,
            validate: {
                isDate: { msg: "Registration expiry must be a valid date." },
            },
        },
    },
    {
        tableName: "seller_registrations",
        timestamps: true,
        underscored: false,
        indexes: [
            { name: "uq_seller_registrations_email", unique: true, fields: ["email"] },
            { name: "uq_seller_registrations_phone", unique: true, fields: ["phone"] },
            { name: "uq_seller_registrations_telegram_link_token", unique: true, fields: ["telegramLinkToken"] },
            { name: "idx_seller_registrations_expires_at", fields: ["expiresAt"] },
            { name: "idx_seller_registrations_telegram_chat_id", fields: ["telegramChatId"] },
            { name: "idx_seller_registrations_verified", fields: ["verified"] },
        ],
    }
);

module.exports = SellerRegistration;