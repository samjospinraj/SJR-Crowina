
"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER LOGIN OTP MODEL

   FILE:
   src/models/SellerLoginOtp.js

   PURPOSE:
   ---------------------------------------------------------
   Stores temporary OTP information for Seller Login.

   LOGIN FLOW:

   Seller
      ↓
   Email + Password
      ↓
   Password Verified
      ↓
   Generate Login OTP
      ↓
   SellerLoginOtp
      ↓
   Send OTP
      ↓
   Verify OTP
      ↓
   Create Login Session
      ↓
   Seller Dashboard


   SUPPORTED CHANNELS
   ---------------------------------------------------------
   email
   telegram


   SECURITY
   ---------------------------------------------------------
   ❌ Never store plain OTP
   ❌ Never store password
   ❌ Never store passwordHash

   ✅ Store only OTP hash
   ✅ OTP belongs to an existing seller
   ✅ Store Telegram Chat ID when Telegram is used


   OTP LIFECYCLE DATA
   ---------------------------------------------------------
   • otpHash
   • sentAt
   • expiresAt
   • attempts
   • maxAttempts
   • lockedUntil
   • verified
   • verifiedAt

========================================================= */


const {
    DataTypes,
} = require("sequelize");


const {
    sequelize,
} = require("../config/db");


/* =========================================================
   ENVIRONMENT
========================================================= */

require("dotenv").config();


const OTP_MAX_ATTEMPTS =
    Number(process.env.OTP_MAX_ATTEMPTS) || 5;


/* =========================================================
   SELLER LOGIN OTP MODEL
========================================================= */

const SellerLoginOtp = sequelize.define(

    "SellerLoginOtp",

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
           SELLER ID
        =====================================================

           OTP must belong to an existing seller.

           Relationship:

               Seller
                  ↓
               SellerLoginOtp
        ===================================================== */

        sellerId: {

            type:
                DataTypes.BIGINT.UNSIGNED,

            allowNull:
                false,

            validate: {

                notEmpty: {

                    msg:
                        "Seller ID is required.",

                },

            },

        },


        /* =====================================================
           EMAIL
        =====================================================

           Seller email.

           Always normalize to lowercase.
        ===================================================== */

        email: {

            type:
                DataTypes.STRING(255),

            allowNull:
                false,

            validate: {

                notEmpty: {

                    msg:
                        "Seller email is required.",

                },

                isEmail: {

                    msg:
                        "Invalid seller email address.",

                },

            },

            set(value) {

                const normalizedEmail =
                    String(value || "")
                        .trim()
                        .toLowerCase();

                this.setDataValue(
                    "email",
                    normalizedEmail
                );

            },

        },


        /* =====================================================
           TELEGRAM CHAT ID
        =====================================================

           Required when:

               channel = telegram

           Example:

               123456789

           IMPORTANT:

           This is Telegram user's chat ID.

           It is NOT:

               TELEGRAM_BOT_TOKEN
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
           OTP CHANNEL
        =====================================================

           Supported:

               email
               telegram
        ===================================================== */

        channel: {

            type:
                DataTypes.ENUM(

                    "email",

                    "telegram"

                ),

            allowNull:
                false,

        },


        /* =====================================================
           OTP HASH
        =====================================================

           NEVER store plain OTP.

           Plain:

               123456

           Database:

               bcrypt hash
        ===================================================== */

        otpHash: {

            type:
                DataTypes.STRING(255),

            allowNull:
                false,

            validate: {

                notEmpty: {

                    msg:
                        "OTP hash is required.",

                },

            },

        },


        /* =====================================================
           SENT AT
        =====================================================

           Used for:

               • resend cooldown
               • OTP generation time
               • latest OTP lookup
        ===================================================== */

        sentAt: {

            type:
                DataTypes.DATE,

            allowNull:
                false,

            defaultValue:
                DataTypes.NOW,

        },


        /* =====================================================
           EXPIRES AT
        =====================================================

           IMPORTANT:

           This MUST be supplied by the OTP service.

           Example:

               generated:
               10:00

               expires:
               10:10
        ===================================================== */

        expiresAt: {

            type:
                DataTypes.DATE,

            allowNull:
                false,

            validate: {

                isDate: {

                    msg:
                        "OTP expiry time must be a valid date.",

                },

            },

        },


        /* =====================================================
           ATTEMPTS
        =====================================================

           Number of incorrect OTP attempts.
        ===================================================== */

        attempts: {

            type:
                DataTypes.INTEGER.UNSIGNED,

            allowNull:
                false,

            defaultValue:
                0,

            validate: {

                min: {

                    args:
                        [0],

                    msg:
                        "OTP attempts cannot be negative.",

                },

            },

        },


        /* =====================================================
           MAX ATTEMPTS
        =====================================================

           Default:

               OTP_MAX_ATTEMPTS=5
        ===================================================== */

        maxAttempts: {

            type:
                DataTypes.INTEGER.UNSIGNED,

            allowNull:
                false,

            defaultValue:
                OTP_MAX_ATTEMPTS,

            validate: {

                min: {

                    args:
                        [1],

                    msg:
                        "Maximum OTP attempts must be at least 1.",

                },

            },

        },


        /* =====================================================
           LOCKED UNTIL
        =====================================================

           NULL:

               OTP is not locked.

           DATE:

               OTP verification is temporarily locked.
        ===================================================== */

        lockedUntil: {

            type:
                DataTypes.DATE,

            allowNull:
                true,

            defaultValue:
                null,

        },


        /* =====================================================
           VERIFIED
        =====================================================

           false:

               OTP pending.

           true:

               OTP successfully verified.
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
            "seller_login_otps",

        timestamps:
            true,

        underscored:
            false,


        /* =====================================================
           INDEXES
        ===================================================== */

        indexes: [

            /* -------------------------------------------------
               Seller lookup
            ------------------------------------------------- */

            {

                name:
                    "idx_seller_login_otps_seller_id",

                fields: [

                    "sellerId",

                ],

            },


            /* -------------------------------------------------
               Email lookup
            ------------------------------------------------- */

            {

                name:
                    "idx_seller_login_otps_email",

                fields: [

                    "email",

                ],

            },


            /* -------------------------------------------------
               Telegram chat lookup
            ------------------------------------------------- */

            {

                name:
                    "idx_seller_login_otps_telegram_chat_id",

                fields: [

                    "telegramChatId",

                ],

            },


            /* -------------------------------------------------
               Channel lookup
            ------------------------------------------------- */

            {

                name:
                    "idx_seller_login_otps_channel",

                fields: [

                    "channel",

                ],

            },


            /* -------------------------------------------------
               Expiration lookup
            ------------------------------------------------- */

            {

                name:
                    "idx_seller_login_otps_expires_at",

                fields: [

                    "expiresAt",

                ],

            },


            /* -------------------------------------------------
               Sent time lookup
            ------------------------------------------------- */

            {

                name:
                    "idx_seller_login_otps_sent_at",

                fields: [

                    "sentAt",

                ],

            },


            /* -------------------------------------------------
               Seller + channel + verification
            -------------------------------------------------

               Useful for finding the active OTP:

                   sellerId
                   +
                   channel
                   +
                   verified = false
            ------------------------------------------------- */

            {

                name:
                    "idx_seller_login_otps_seller_channel_verified",

                fields: [

                    "sellerId",

                    "channel",

                    "verified",

                ],

            },


            /* -------------------------------------------------
               Seller + createdAt
            -------------------------------------------------

               Useful for latest OTP lookup.
            ------------------------------------------------- */

            {

                name:
                    "idx_seller_login_otps_seller_created_at",

                fields: [

                    "sellerId",

                    "createdAt",

                ],

            },


            /* -------------------------------------------------
               Email + channel + verified
            ------------------------------------------------- */

            {

                name:
                    "idx_seller_login_otps_email_channel_verified",

                fields: [

                    "email",

                    "channel",

                    "verified",

                ],

            },


            /* -------------------------------------------------
               Seller + expiry
            -------------------------------------------------

               Useful for cleanup / expiration checks.
            ------------------------------------------------- */

            {

                name:
                    "idx_seller_login_otps_seller_expires_at",

                fields: [

                    "sellerId",

                    "expiresAt",

                ],

            },

        ],

    }

);


/* =========================================================
   EXPORT
========================================================= */

module.exports =
    SellerLoginOtp;