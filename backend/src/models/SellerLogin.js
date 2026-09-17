"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER LOGIN MODEL

   FILE:
   src/models/SellerLogin.js

   TABLE:
   seller_logins

   PURPOSE:
   ---------------------------------------------------------
   Stores seller login attempts and successful login history.

   LOGIN FLOW
   ---------------------------------------------------------

   Seller
      ↓
   Email + Password
      ↓
   Password Verified
      ↓
   Login OTP Sent
      ↓
   OTP Verified
      ↓
   Login Successful
      ↓
   Seller Dashboard

   IMPORTANT
   ---------------------------------------------------------
   This table stores LOGIN HISTORY only.

   NEVER store:
       ❌ Plain password
       ❌ Password hash
       ❌ Plain OTP
       ❌ OTP hash

   Password hash belongs to:
       sellers.passwordHash

   OTP hash belongs to:
       seller_login_otps.otpHash
========================================================= */


const { DataTypes } = require("sequelize");

const { sequelize } = require("../config/db");


/* =========================================================
   SELLER LOGIN MODEL
========================================================= */

const SellerLogin = sequelize.define(

    "SellerLogin",

    {

        /* =====================================================
           PRIMARY KEY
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

           Relationship:

               sellers.id
                    ↓
               seller_logins.sellerId
        ===================================================== */

        sellerId: {

            type:
                DataTypes.BIGINT.UNSIGNED,

            allowNull:
                false,

            validate: {

                notNull: {

                    msg:
                        "Seller ID is required.",

                },

                isInt: {

                    msg:
                        "Seller ID must be a valid integer.",

                },

                min: {

                    args:
                        [1],

                    msg:
                        "Seller ID must be greater than 0.",

                },

            },

        },


        /* =====================================================
           EMAIL

           Email used during login.

           Stored lowercase.
        ===================================================== */

        email: {

            type:
                DataTypes.STRING(255),

            allowNull:
                false,

            validate: {

                notNull: {

                    msg:
                        "Email is required.",

                },

                notEmpty: {

                    msg:
                        "Email cannot be empty.",

                },

                isEmail: {

                    msg:
                        "Please provide a valid email address.",

                },

                len: {

                    args:
                        [5, 255],

                    msg:
                        "Email must be between 5 and 255 characters.",

                },

            },

            set(value) {

                if (
                    value !== null &&
                    value !== undefined
                ) {

                    this.setDataValue(

                        "email",

                        String(value)
                            .trim()
                            .toLowerCase()

                    );

                }

            },

        },


        /* =====================================================
           VERIFICATION METHOD

           Supported:

               email
               sms
               whatsapp
               telegram

           IMPORTANT:

           Login OTP model currently supports:

               email
               telegram

           Keep this field consistent with the
           verification method selected by the login flow.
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

                notNull: {

                    msg:
                        "Verification method is required.",

                },

                isIn: {

                    args: [[

                        "email",

                        "sms",

                        "whatsapp",

                        "telegram",

                    ]],

                    msg:
                        "Invalid verification method.",

                },

            },

        },


        /* =====================================================
           LOGIN STARTED AT

           Time when:

               Email + Password

           login request was started.
        ===================================================== */

        loginStartedAt: {

            type:
                DataTypes.DATE,

            allowNull:
                false,

            defaultValue:
                DataTypes.NOW,

            validate: {

                notNull: {

                    msg:
                        "Login started time is required.",

                },

                isDate: {

                    msg:
                        "Login started time must be a valid date.",

                },

            },

        },


        /* =====================================================
           OTP SENT AT

           Filled after login OTP is successfully sent.
        ===================================================== */

        otpSentAt: {

            type:
                DataTypes.DATE,

            allowNull:
                true,

            defaultValue:
                null,

            validate: {

                isDate: {

                    msg:
                        "OTP sent time must be a valid date.",

                },

            },

        },


        /* =====================================================
           OTP VERIFIED AT

           Filled only after successful OTP verification.
        ===================================================== */

        otpVerifiedAt: {

            type:
                DataTypes.DATE,

            allowNull:
                true,

            defaultValue:
                null,

            validate: {

                isDate: {

                    msg:
                        "OTP verified time must be a valid date.",

                },

            },

        },


        /* =====================================================
           LOGIN AT

           Filled only after:

               Password verified
                       +
               OTP verified
        ===================================================== */

        loginAt: {

            type:
                DataTypes.DATE,

            allowNull:
                true,

            defaultValue:
                null,

            validate: {

                isDate: {

                    msg:
                        "Login time must be a valid date.",

                },

            },

        },


        /* =====================================================
           LOGOUT AT

           Filled when seller logs out.

           NULL means:

               Seller has not logged out
               or login was unsuccessful.
        ===================================================== */

        logoutAt: {

            type:
                DataTypes.DATE,

            allowNull:
                true,

            defaultValue:
                null,

            validate: {

                isDate: {

                    msg:
                        "Logout time must be a valid date.",

                },

            },

        },


        /* =====================================================
           LOGIN STATUS

           pending:
               Login process started.

           success:
               Password + OTP verified.

           failed:
               Login failed.

           expired:
               Login OTP/process expired.

           locked:
               Login temporarily locked.

           logged_out:
               Successful login was logged out.
        ===================================================== */

        status: {

            type:
                DataTypes.ENUM(

                    "pending",

                    "success",

                    "failed",

                    "expired",

                    "locked",

                    "logged_out"

                ),

            allowNull:
                false,

            defaultValue:
                "pending",

            validate: {

                notNull: {

                    msg:
                        "Login status is required.",

                },

                isIn: {

                    args: [[

                        "pending",

                        "success",

                        "failed",

                        "expired",

                        "locked",

                        "logged_out",

                    ]],

                    msg:
                        "Invalid login status.",

                },

            },

        },


        /* =====================================================
           IP ADDRESS

           Example:

               192.168.1.10

           Supports IPv4 / IPv6.
        ===================================================== */

        ipAddress: {

            type:
                DataTypes.STRING(100),

            allowNull:
                true,

            defaultValue:
                null,

            set(value) {

                if (
                    value !== null &&
                    value !== undefined
                ) {

                    this.setDataValue(

                        "ipAddress",

                        String(value).trim()

                    );

                }

            },

            validate: {

                len: {

                    args:
                        [1, 100],

                    msg:
                        "IP address cannot exceed 100 characters.",

                },

            },

        },


        /* =====================================================
           USER AGENT

           Stores browser/device information.
        ===================================================== */

        userAgent: {

            type:
                DataTypes.STRING(2000),

            allowNull:
                true,

            defaultValue:
                null,

            set(value) {

                if (
                    value !== null &&
                    value !== undefined
                ) {

                    this.setDataValue(

                        "userAgent",

                        String(value).trim()

                    );

                }

            },

            validate: {

                len: {

                    args:
                        [1, 2000],

                    msg:
                        "User agent cannot exceed 2000 characters.",

                },

            },

        },

    },


    /* =========================================================
       MODEL OPTIONS
    ========================================================= */

    {

        tableName:
            "seller_logins",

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
                    "seller_logins_seller_id_idx",

                fields: [

                    "sellerId",

                ],

            },


            /* -------------------------------------------------
               Seller + createdAt

               Useful for:

               Latest login history
            ------------------------------------------------- */

            {

                name:
                    "seller_logins_seller_created_idx",

                fields: [

                    "sellerId",

                    "createdAt",

                ],

            },


            /* -------------------------------------------------
               Email lookup
            ------------------------------------------------- */

            {

                name:
                    "seller_logins_email_idx",

                fields: [

                    "email",

                ],

            },


            /* -------------------------------------------------
               Status lookup
            ------------------------------------------------- */

            {

                name:
                    "seller_logins_status_idx",

                fields: [

                    "status",

                ],

            },


            /* -------------------------------------------------
               Verification method lookup
            ------------------------------------------------- */

            {

                name:
                    "seller_logins_verification_method_idx",

                fields: [

                    "verificationMethod",

                ],

            },


            /* -------------------------------------------------
               Login time lookup
            ------------------------------------------------- */

            {

                name:
                    "seller_logins_login_at_idx",

                fields: [

                    "loginAt",

                ],

            },


            /* -------------------------------------------------
               Login started time lookup
            ------------------------------------------------- */

            {

                name:
                    "seller_logins_login_started_at_idx",

                fields: [

                    "loginStartedAt",

                ],

            },


            /* -------------------------------------------------
               OTP verification lookup
            ------------------------------------------------- */

            {

                name:
                    "seller_logins_otp_verified_at_idx",

                fields: [

                    "otpVerifiedAt",

                ],

            },


            /* -------------------------------------------------
               Active / pending login lookup

               Useful for finding unfinished login flows.
            ------------------------------------------------- */

            {

                name:
                    "seller_logins_seller_status_idx",

                fields: [

                    "sellerId",

                    "status",

                ],

            },


            /* -------------------------------------------------
               Seller + verification method + status

               Useful for login flow queries.
            ------------------------------------------------- */

            {

                name:
                    "seller_logins_seller_method_status_idx",

                fields: [

                    "sellerId",

                    "verificationMethod",

                    "status",

                ],

            },

        ],

    }

);


/* =========================================================
   EXPORT
========================================================= */

module.exports = SellerLogin;