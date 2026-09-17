
"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER REGISTRATION MODEL

   FILE:
   src/models/SellerRegistration.js

   PURPOSE
   ---------------------------------------------------------
   Temporary seller registration data.

   FLOW:

   Register Form
        ↓
   SellerRegistration
        ↓
   Generate Telegram Link Token
        ↓
   Telegram /start <token>
        ↓
   Telegram chat.id saved
        ↓
   Send OTP
        ↓
   Verify OTP
        ↓
   Create Seller
        ↓
   Delete SellerRegistration


   IMPORTANT
   ---------------------------------------------------------

   This table contains TEMPORARY registration information.

   It must NOT become the permanent seller account.

   Permanent account:
       sellers

   Registration OTP:
       seller_otps

   Telegram information used during registration:
       telegramChatId
       telegramLinkToken
       telegramLinkTokenExpiresAt


   SECURITY
   ---------------------------------------------------------

   ❌ Never store plain password.

   passwordHash contains the bcrypt/argon2 hash.

   ❌ Never store OTP here.

   OTP belongs to SellerOtp.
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
   SELLER REGISTRATION MODEL
========================================================= */

const SellerRegistration = sequelize.define(

    "SellerRegistration",

    {

        /* =====================================================
           ID
        ===================================================== */

        id: {

            type:
                DataTypes.BIGINT.UNSIGNED,

            autoIncrement:
                true,

            primaryKey:
                true,

        },


        /* =====================================================
           FIRST NAME
        ===================================================== */

        firstName: {

            type:
                DataTypes.STRING(50),

            allowNull:
                false,

            validate: {

                notEmpty: {

                    msg:
                        "First name is required.",

                },

                len: {

                    args:
                        [2, 50],

                    msg:
                        "First name must contain between 2 and 50 characters.",

                },

            },

            set(value) {

                const normalizedValue =
                    String(value ?? "")
                        .trim()
                        .replace(/\s+/g, " ");

                this.setDataValue(
                    "firstName",
                    normalizedValue
                );

            },

        },


        /* =====================================================
           LAST NAME
        ===================================================== */

        lastName: {

            type:
                DataTypes.STRING(50),

            allowNull:
                false,

            validate: {

                notEmpty: {

                    msg:
                        "Last name is required.",

                },

                len: {

                    args:
                        [1, 50],

                    msg:
                        "Last name must contain between 1 and 50 characters.",

                },

            },

            set(value) {

                const normalizedValue =
                    String(value ?? "")
                        .trim()
                        .replace(/\s+/g, " ");

                this.setDataValue(
                    "lastName",
                    normalizedValue
                );

            },

        },


        /* =====================================================
           STORE NAME
        ===================================================== */

        storeName: {

            type:
                DataTypes.STRING(100),

            allowNull:
                false,

            validate: {

                notEmpty: {

                    msg:
                        "Store name is required.",

                },

                len: {

                    args:
                        [2, 100],

                    msg:
                        "Store name must contain between 2 and 100 characters.",

                },

            },

            set(value) {

                const normalizedValue =
                    String(value ?? "")
                        .trim()
                        .replace(/\s+/g, " ");

                this.setDataValue(
                    "storeName",
                    normalizedValue
                );

            },

        },


        /* =====================================================
           EMAIL
        =====================================================

           Always normalize to lowercase.

           Example:

               SELLER@GMAIL.COM

           becomes:

               seller@gmail.com
        ===================================================== */

        email: {

            type:
                DataTypes.STRING(255),

            allowNull:
                false,

            validate: {

                notEmpty: {

                    msg:
                        "Email is required.",

                },

                isEmail: {

                    msg:
                        "Please provide a valid email address.",

                },

            },

            set(value) {

                const normalizedValue =
                    String(value ?? "")
                        .trim()
                        .toLowerCase();

                this.setDataValue(
                    "email",
                    normalizedValue
                );

            },

        },


        /* =====================================================
           PHONE
        =====================================================

           Only digits are stored.

           Example:

               +91 98765 43210

           becomes:

               919876543210
        ===================================================== */

        phone: {

            type:
                DataTypes.STRING(20),

            allowNull:
                false,

            validate: {

                notEmpty: {

                    msg:
                        "Phone number is required.",

                },

                is: {

                    args:
                        /^[0-9]+$/,

                    msg:
                        "Phone number must contain digits only.",

                },

            },

            set(value) {

                const normalizedValue =
                    String(value ?? "")
                        .replace(/\D/g, "");

                this.setDataValue(
                    "phone",
                    normalizedValue
                );

            },

        },


        /* =====================================================
           PASSWORD HASH
        =====================================================

           IMPORTANT:

           Store ONLY the password hash.

           Example:

               $2b$12$....

           Never save:

               SecurePassword123!
        ===================================================== */

        passwordHash: {

            type:
                DataTypes.STRING(255),

            allowNull:
                false,

            validate: {

                notEmpty: {

                    msg:
                        "Password hash is required.",

                },

            },

        },


        /* =====================================================
           VERIFICATION METHOD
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

        },


        /* =====================================================
           OTP VERIFIED
        =====================================================

           false:
               OTP not verified.

           true:
               Registration OTP successfully verified.

           IMPORTANT:

           OTP itself is NOT stored here.
        ===================================================== */

        verified: {

            type:
                DataTypes.BOOLEAN,

            allowNull:
                false,

            defaultValue:
                false,

        },


        /* =====================================================
           TELEGRAM CHAT ID
        =====================================================

           This is the Telegram user's chat ID.

           Example:

               123456789

           IMPORTANT:

           ❌ Do NOT accept this from req.body.

           It must be obtained from Telegram itself.

           Expected flow:

               Seller clicks Telegram link
                       ↓
               Telegram opens bot
                       ↓
               Seller presses Start
                       ↓
               Bot receives:
                   /start <telegramLinkToken>
                       ↓
               Telegram provides:
                   msg.chat.id
                       ↓
               Save msg.chat.id here
        ===================================================== */

        telegramChatId: {

            type:
                DataTypes.STRING(100),

            allowNull:
                true,

            defaultValue:
                null,

        },


        /* =====================================================
           TELEGRAM LINK TOKEN
        =====================================================

           One-time registration link token.

           Example deep link:

               https://t.me/YourBot?start=<token>

           The token is generated by the backend.

           The Telegram bot receives it through:

               /start <token>

           and uses it to find the registration row.
        ===================================================== */

        telegramLinkToken: {

            type:
                DataTypes.STRING(120),

            allowNull:
                true,

            defaultValue:
                null,

        },


        /* =====================================================
           TELEGRAM LINK TOKEN EXPIRY
        =====================================================

           Prevents old Telegram links from being reused.

           Example:

               Token created:
                   10:00

               Token expires:
                   10:10
        ===================================================== */

        telegramLinkTokenExpiresAt: {

            type:
                DataTypes.DATE,

            allowNull:
                true,

            defaultValue:
                null,

        },


        /* =====================================================
           REGISTRATION EXPIRY
        =====================================================

           IMPORTANT:

           This MUST be populated when creating the
           SellerRegistration record.

           Example:

               Created:
                   10:00

               expiresAt:
                   10:30

           This field is NOT nullable because the registration
           cleanup/validation logic depends on it.
        ===================================================== */

        expiresAt: {

            type:
                DataTypes.DATE,

            allowNull:
                false,

            validate: {

                isDate: {

                    msg:
                        "Registration expiry must be a valid date.",

                },

            },

        },

    },


    /* =========================================================
       MODEL OPTIONS
    ========================================================= */

    {

        tableName:
            "seller_registrations",

        timestamps:
            true,

        underscored:
            false,


        /* =====================================================
           INDEXES
        ===================================================== */

        indexes: [

            /* -----------------------------------------------
               EMAIL
            ----------------------------------------------- */

            {

                name:
                    "uq_seller_registrations_email",

                unique:
                    true,

                fields: [
                    "email",
                ],

            },


            /* -----------------------------------------------
               PHONE
            ----------------------------------------------- */

            {

                name:
                    "uq_seller_registrations_phone",

                unique:
                    true,

                fields: [
                    "phone",
                ],

            },


            /* -----------------------------------------------
               TELEGRAM LINK TOKEN
            ----------------------------------------------- */

            {

                name:
                    "uq_seller_registrations_telegram_link_token",

                unique:
                    true,

                fields: [
                    "telegramLinkToken",
                ],

            },


            /* -----------------------------------------------
               REGISTRATION EXPIRY
            ----------------------------------------------- */

            {

                name:
                    "idx_seller_registrations_expires_at",

                fields: [
                    "expiresAt",
                ],

            },


            /* -----------------------------------------------
               TELEGRAM CHAT ID
            ----------------------------------------------- */

            {

                name:
                    "idx_seller_registrations_telegram_chat_id",

                fields: [
                    "telegramChatId",
                ],

            },


            /* -----------------------------------------------
               VERIFIED STATUS
            ----------------------------------------------- */

            {

                name:
                    "idx_seller_registrations_verified",

                fields: [
                    "verified",
                ],

            },

        ],

    }

);


/* =========================================================
   EXPORT
========================================================= */

module.exports =
    SellerRegistration;
