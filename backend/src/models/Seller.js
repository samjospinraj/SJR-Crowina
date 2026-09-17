"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER MODEL

   FILE:
   src/models/Seller.js

   PURPOSE
   ---------------------------------------------------------
   Permanent seller account.

   Registration data belongs to:
       seller_registrations

   Registration OTP belongs to:
       seller_otps

   Login OTP belongs to:
       seller_login_otps

   Permanent account belongs to:
       sellers

   SECURITY
   ---------------------------------------------------------
   ❌ Never store plain password
   ❌ Never store plain OTP
   ❌ Never store OTP attempts
   ❌ Never store OTP expiry
   ❌ Never store OTP lock information

   Password:
       passwordHash

   Telegram:
       telegramChatId
       telegramVerified
========================================================= */


/* =========================================================
   PACKAGES
========================================================= */

const {
    DataTypes,
} = require("sequelize");


/* =========================================================
   DATABASE
========================================================= */

const {
    sequelize,
} = require("../config/db");


/* =========================================================
   CONSTANTS
========================================================= */

const SELLER_LIMITS = {

    FIRST_NAME: {
        MIN: 2,
        MAX: 50,
    },

    LAST_NAME: {
        MIN: 1,
        MAX: 50,
    },

    STORE_NAME: {
        MIN: 2,
        MAX: 100,
    },

    EMAIL: {
        MIN: 5,
        MAX: 255,
    },

    PHONE: {
        MIN: 7,
        MAX: 20,
    },

    PASSWORD_HASH: {
        MIN: 20,
        MAX: 255,
    },

    TELEGRAM_CHAT_ID: {
        MIN: 1,
        MAX: 100,
    },

};


/* =========================================================
   NORMALIZATION HELPERS
========================================================= */


/* ---------------------------------------------------------
   Normalize normal text
--------------------------------------------------------- */

const normalizeText = (value) => {

    return String(value ?? "")
        .trim()
        .replace(/\s+/g, " ");

};


/* ---------------------------------------------------------
   Normalize email
--------------------------------------------------------- */

const normalizeEmail = (value) => {

    return String(value ?? "")
        .trim()
        .toLowerCase();

};


/* ---------------------------------------------------------
   Normalize phone
---------------------------------------------------------

   Example:

       +91 98765 43210

   becomes:

       919876543210
--------------------------------------------------------- */

const normalizePhone = (value) => {

    return String(value ?? "")
        .replace(/\D/g, "");

};


/* ---------------------------------------------------------
   Normalize Telegram chat ID
--------------------------------------------------------- */

const normalizeTelegramChatId = (value) => {

    if (
        value === null ||
        value === undefined ||
        value === ""
    ) {

        return null;

    }

    return String(value).trim();

};


/* =========================================================
   SELLER MODEL
========================================================= */

const Seller = sequelize.define(

    "Seller",

    {

        /* =====================================================
           ID
        ===================================================== */

        id: {

            type:
                DataTypes.BIGINT.UNSIGNED,

            allowNull:
                false,

            autoIncrement:
                true,

            primaryKey:
                true,

        },


        /* =====================================================
           FIRST NAME *
        ===================================================== */

        firstName: {

            type:
                DataTypes.STRING(
                    SELLER_LIMITS.FIRST_NAME.MAX
                ),

            allowNull:
                false,

            validate: {

                notEmpty: {

                    msg:
                        "First name is required.",

                },

                len: {

                    args: [
                        SELLER_LIMITS.FIRST_NAME.MIN,
                        SELLER_LIMITS.FIRST_NAME.MAX,
                    ],

                    msg:
                        `First name must contain between ${SELLER_LIMITS.FIRST_NAME.MIN} and ${SELLER_LIMITS.FIRST_NAME.MAX} characters.`,

                },

                is: {

                    args:
                        /^[A-Za-zÀ-ÖØ-öø-ÿ' -]+$/,

                    msg:
                        "First name contains invalid characters.",

                },

            },

            set(value) {

                this.setDataValue(
                    "firstName",
                    normalizeText(value)
                );

            },

        },


        /* =====================================================
           LAST NAME *
        ===================================================== */

        lastName: {

            type:
                DataTypes.STRING(
                    SELLER_LIMITS.LAST_NAME.MAX
                ),

            allowNull:
                false,

            validate: {

                notEmpty: {

                    msg:
                        "Last name is required.",

                },

                len: {

                    args: [
                        SELLER_LIMITS.LAST_NAME.MIN,
                        SELLER_LIMITS.LAST_NAME.MAX,
                    ],

                    msg:
                        `Last name must contain between ${SELLER_LIMITS.LAST_NAME.MIN} and ${SELLER_LIMITS.LAST_NAME.MAX} characters.`,

                },

                is: {

                    args:
                        /^[A-Za-zÀ-ÖØ-öø-ÿ' -]+$/,

                    msg:
                        "Last name contains invalid characters.",

                },

            },

            set(value) {

                this.setDataValue(
                    "lastName",
                    normalizeText(value)
                );

            },

        },


        /* =====================================================
           STORE NAME *
        ===================================================== */

        storeName: {

            type:
                DataTypes.STRING(
                    SELLER_LIMITS.STORE_NAME.MAX
                ),

            allowNull:
                false,

            validate: {

                notEmpty: {

                    msg:
                        "Store name is required.",

                },

                len: {

                    args: [
                        SELLER_LIMITS.STORE_NAME.MIN,
                        SELLER_LIMITS.STORE_NAME.MAX,
                    ],

                    msg:
                        `Store name must contain between ${SELLER_LIMITS.STORE_NAME.MIN} and ${SELLER_LIMITS.STORE_NAME.MAX} characters.`,

                },

                is: {

                    args:
                        /^[A-Za-z0-9À-ÖØ-öø-ÿ&'()., _-]+$/,

                    msg:
                        "Store name contains invalid characters.",

                },

            },

            set(value) {

                this.setDataValue(
                    "storeName",
                    normalizeText(value)
                );

            },

        },


        /* =====================================================
           EMAIL *
        ===================================================== */

        email: {

            type:
                DataTypes.STRING(
                    SELLER_LIMITS.EMAIL.MAX
                ),

            allowNull:
                false,

            validate: {

                notEmpty: {

                    msg:
                        "Email is required.",

                },

                len: {

                    args: [
                        SELLER_LIMITS.EMAIL.MIN,
                        SELLER_LIMITS.EMAIL.MAX,
                    ],

                    msg:
                        `Email must contain between ${SELLER_LIMITS.EMAIL.MIN} and ${SELLER_LIMITS.EMAIL.MAX} characters.`,

                },

                isEmail: {

                    msg:
                        "Please provide a valid email address.",

                },

            },

            set(value) {

                this.setDataValue(
                    "email",
                    normalizeEmail(value)
                );

            },

        },


        /* =====================================================
           PHONE *
        ===================================================== */

        phone: {

            type:
                DataTypes.STRING(
                    SELLER_LIMITS.PHONE.MAX
                ),

            allowNull:
                false,

            validate: {

                notEmpty: {

                    msg:
                        "Phone number is required.",

                },

                len: {

                    args: [
                        SELLER_LIMITS.PHONE.MIN,
                        SELLER_LIMITS.PHONE.MAX,
                    ],

                    msg:
                        `Phone number must contain between ${SELLER_LIMITS.PHONE.MIN} and ${SELLER_LIMITS.PHONE.MAX} digits.`,

                },

                is: {

                    args:
                        /^[0-9]+$/,

                    msg:
                        "Phone number must contain digits only.",

                },

            },

            set(value) {

                this.setDataValue(
                    "phone",
                    normalizePhone(value)
                );

            },

        },


        /* =====================================================
           PASSWORD HASH *
        =====================================================

           IMPORTANT:

           This field contains ONLY the bcrypt/argon2 hash.

           Plain password should NEVER reach the database.
        ===================================================== */

        passwordHash: {

            type:
                DataTypes.STRING(
                    SELLER_LIMITS.PASSWORD_HASH.MAX
                ),

            allowNull:
                false,

            validate: {

                notEmpty: {

                    msg:
                        "Password hash is required.",

                },

                len: {

                    args: [
                        SELLER_LIMITS.PASSWORD_HASH.MIN,
                        SELLER_LIMITS.PASSWORD_HASH.MAX,
                    ],

                    msg:
                        `Password hash must contain between ${SELLER_LIMITS.PASSWORD_HASH.MIN} and ${SELLER_LIMITS.PASSWORD_HASH.MAX} characters.`,

                },

            },

        },


        /* =====================================================
           ROLE *
        ===================================================== */

        role: {

            type:
                DataTypes.ENUM(
                    "seller"
                ),

            allowNull:
                false,

            defaultValue:
                "seller",

            validate: {

                isIn: {

                    args: [
                        ["seller"],
                    ],

                    msg:
                        "Invalid seller role.",

                },

            },

        },


        /* =====================================================
           EMAIL VERIFIED *
        ===================================================== */

        emailVerified: {

            type:
                DataTypes.BOOLEAN,

            allowNull:
                false,

            defaultValue:
                false,

        },


        /* =====================================================
           PHONE VERIFIED *
        ===================================================== */

        phoneVerified: {

            type:
                DataTypes.BOOLEAN,

            allowNull:
                false,

            defaultValue:
                false,

        },


        /* =====================================================
           TELEGRAM CHAT ID
        ===================================================== */

        telegramChatId: {

            type:
                DataTypes.STRING(
                    SELLER_LIMITS.TELEGRAM_CHAT_ID.MAX
                ),

            allowNull:
                true,

            defaultValue:
                null,

            validate: {

                len: {

                    args: [
                        SELLER_LIMITS.TELEGRAM_CHAT_ID.MIN,
                        SELLER_LIMITS.TELEGRAM_CHAT_ID.MAX,
                    ],

                    msg:
                        `Telegram chat ID must contain between ${SELLER_LIMITS.TELEGRAM_CHAT_ID.MIN} and ${SELLER_LIMITS.TELEGRAM_CHAT_ID.MAX} characters.`,

                },

                is: {

                    args:
                        /^-?[0-9]+$/,

                    msg:
                        "Telegram chat ID must contain digits only and may start with '-'.",

                },

            },

            set(value) {

                this.setDataValue(
                    "telegramChatId",
                    normalizeTelegramChatId(value)
                );

            },

        },


        /* =====================================================
           TELEGRAM VERIFIED
        ===================================================== */

        telegramVerified: {

            type:
                DataTypes.BOOLEAN,

            allowNull:
                false,

            defaultValue:
                false,

        },


        /* =====================================================
           VERIFICATION METHOD *
        ===================================================== */

        verificationMethod: {

            type:
                DataTypes.ENUM(

                    "email",

                    "sms",

                    "whatsapp",

                    "telegram"

                ),

            allowNull:
                false,

            defaultValue:
                "email",

            validate: {

                isIn: {

                    args: [
                        [
                            "email",
                            "sms",
                            "whatsapp",
                            "telegram",
                        ],
                    ],

                    msg:
                        "Invalid verification method.",

                },

            },

        },


        /* =====================================================
           ACCOUNT STATUS *
        ===================================================== */

        status: {

            type:
                DataTypes.ENUM(

                    "active",

                    "inactive",

                    "blocked",

                    "suspended"

                ),

            allowNull:
                false,

            defaultValue:
                "active",

            validate: {

                isIn: {

                    args: [
                        [
                            "active",
                            "inactive",
                            "blocked",
                            "suspended",
                        ],
                    ],

                    msg:
                        "Invalid seller account status.",

                },

            },

        },


        /* =====================================================
           LAST LOGIN
        ===================================================== */

        lastLoginAt: {

            type:
                DataTypes.DATE,

            allowNull:
                true,

            defaultValue:
                null,

        },


        /* =====================================================
           VERIFIED AT
        ===================================================== */

        verifiedAt: {

            type:
                DataTypes.DATE,

            allowNull:
                true,

            defaultValue:
                null,

        },

    },


    /* =========================================================
       MODEL OPTIONS
    ========================================================= */

    {

        tableName:
            "sellers",

        timestamps:
            true,

        underscored:
            false,


        /* =====================================================
           INDEXES
        ===================================================== */

        indexes: [

            /* -----------------------------------------------
               UNIQUE STORE NAME
            ----------------------------------------------- */

            {

                name:
                    "uq_sellers_store_name",

                unique:
                    true,

                fields: [
                    "storeName",
                ],

            },


            /* -----------------------------------------------
               UNIQUE EMAIL
            ----------------------------------------------- */

            {

                name:
                    "uq_sellers_email",

                unique:
                    true,

                fields: [
                    "email",
                ],

            },


            /* -----------------------------------------------
               UNIQUE PHONE
            ----------------------------------------------- */

            {

                name:
                    "uq_sellers_phone",

                unique:
                    true,

                fields: [
                    "phone",
                ],

            },


            /* -----------------------------------------------
               UNIQUE TELEGRAM CHAT ID
            ----------------------------------------------- */

            {

                name:
                    "uq_sellers_telegram_chat_id",

                unique:
                    true,

                fields: [
                    "telegramChatId",
                ],

            },


            /* -----------------------------------------------
               STATUS INDEX
            ----------------------------------------------- */

            {

                name:
                    "idx_sellers_status",

                fields: [
                    "status",
                ],

            },


            /* -----------------------------------------------
               ROLE INDEX
            ----------------------------------------------- */

            {

                name:
                    "idx_sellers_role",

                fields: [
                    "role",
                ],

            },


            /* -----------------------------------------------
               VERIFICATION METHOD INDEX
            ----------------------------------------------- */

            {

                name:
                    "idx_sellers_verification_method",

                fields: [
                    "verificationMethod",
                ],

            },

        ],

    }

);


/* =========================================================
   EXPORT
========================================================= */

module.exports = Seller;