
"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER OTP MODEL

   FILE:
   src/models/SellerOtp.js

   PURPOSE:
   ---------------------------------------------------------
   Stores temporary OTP information for Seller Registration.

   FLOW:

   SellerRegistration
          ↓
      Generate OTP
          ↓
       SellerOtp
          ↓
      Send OTP
          ↓
      Verify OTP
          ↓
   Registration Verified
          ↓
     Create Seller


   SECURITY:
   ---------------------------------------------------------
   ❌ NEVER store plain OTP
   ✅ Store only otpHash

   OTP RULES:
   ---------------------------------------------------------
   OTP expiry      = env.OTP_EXPIRY_MINUTES
   Max attempts    = env.OTP_MAX_ATTEMPTS
   Lock duration   = env.OTP_LOCK_MINUTES

   IMPORTANT:
   ---------------------------------------------------------
   OTP lifecycle data belongs in this table.

   Seller table must NOT store:
       • plain OTP
       • OTP hash
       • OTP attempts
       • OTP expiry
       • OTP lock time
========================================================= */

const { DataTypes } = require("sequelize");

const { sequelize } = require("../config/db");

require("dotenv").config();


/* =========================================================
   ENVIRONMENT VALUES
========================================================= */

const OTP_MAX_ATTEMPTS =
    Number(process.env.OTP_MAX_ATTEMPTS) || 5;


/* =========================================================
   SELLER OTP MODEL
========================================================= */

const SellerOtp = sequelize.define(

    "SellerOtp",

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
           REGISTRATION ID
        =====================================================

           Links this OTP to:

               SellerRegistration.id

           Example:

               registrationId = 5
        ===================================================== */

        registrationId: {

            type:
                DataTypes.BIGINT.UNSIGNED,

            allowNull:
                false,

        },


        /* =====================================================
           EMAIL
        =====================================================

           Email to which the OTP was sent.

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
                        "Email is required.",

                },

                isEmail: {

                    msg:
                        "Please provide a valid email address.",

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
           OTP HASH
        =====================================================

           IMPORTANT:

           NEVER store:

               110043

           Store:

               bcrypt hash

           Example:

               $2b$...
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
           SENT AT
        =====================================================

           Used for:

               • resend cooldown
               • latest OTP
               • OTP generation time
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

           Example:

               OTP generated:
               10:00

               expiresAt:
               10:10

           IMPORTANT:

           This field is REQUIRED.

           The OTP service/controller MUST always
           provide this value when creating SellerOtp.
        ===================================================== */

        expiresAt: {

            type:
                DataTypes.DATE,

            allowNull:
                false,

        },


        /* =====================================================
           ATTEMPTS
        =====================================================

           Number of incorrect OTP attempts.

           Example:

               0 = no wrong attempts
               1 = one wrong attempt
               2 = two wrong attempts
               ...
               5 = maximum reached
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

           Default comes from:

               OTP_MAX_ATTEMPTS

           .env:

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

               OTP verification is temporarily locked
               until this time.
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

               OTP is still pending.

           true:

               OTP was successfully verified.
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
            "seller_otps",

        timestamps:
            true,

        underscored:
            false,


        /* =====================================================
           INDEXES
        ===================================================== */

        indexes: [

            /* -------------------------------------------------
               Registration lookup
            ------------------------------------------------- */

            {

                name:
                    "idx_seller_otps_registration_id",

                fields: [
                    "registrationId",
                ],

            },


            /* -------------------------------------------------
               Email lookup
            ------------------------------------------------- */

            {

                name:
                    "idx_seller_otps_email",

                fields: [
                    "email",
                ],

            },


            /* -------------------------------------------------
               Expiration lookup
            ------------------------------------------------- */

            {

                name:
                    "idx_seller_otps_expires_at",

                fields: [
                    "expiresAt",
                ],

            },


            /* -------------------------------------------------
               Sent time lookup
            ------------------------------------------------- */

            {

                name:
                    "idx_seller_otps_sent_at",

                fields: [
                    "sentAt",
                ],

            },


            /* -------------------------------------------------
               Registration + verification status
            ------------------------------------------------- */

            {

                name:
                    "idx_seller_otps_registration_verified",

                fields: [

                    "registrationId",

                    "verified",

                ],

            },


            /* -------------------------------------------------
               Registration + email
            ------------------------------------------------- */

            {

                name:
                    "idx_seller_otps_registration_email",

                fields: [

                    "registrationId",

                    "email",

                ],

            },


            /* -------------------------------------------------
               Registration + createdAt
            -------------------------------------------------

               Useful for finding the newest OTP.
            ------------------------------------------------- */

            {

                name:
                    "idx_seller_otps_registration_created_at",

                fields: [

                    "registrationId",

                    "createdAt",

                ],

            },


            /* -------------------------------------------------
               Registration + method
            -------------------------------------------------

               Useful when the same registration supports
               multiple verification methods.
            ------------------------------------------------- */

            {

                name:
                    "idx_seller_otps_registration_method",

                fields: [

                    "registrationId",

                    "verificationMethod",

                ],

            },

        ],

    }

);


/* =========================================================
   EXPORT
========================================================= */

module.exports = SellerOtp;