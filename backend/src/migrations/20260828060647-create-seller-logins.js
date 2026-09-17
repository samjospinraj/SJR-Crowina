"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER LOGIN MIGRATION

   FILE:
   migrations/XXXXXXXXXXXXXX-create-seller-logins.js

   TABLE:
   seller_logins

   PURPOSE:
   ---------------------------------------------------------
   Stores seller login attempts and login history.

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
   ❌ No password
   ❌ No passwordHash
   ❌ No plain OTP
   ❌ No OTP hash

   Password belongs to:
       sellers.passwordHash

   Login OTP belongs to:
       seller_login_otps
========================================================= */

module.exports = {

    /* =====================================================
       UP
    ===================================================== */

    async up(queryInterface, Sequelize) {

        /* =================================================
           CREATE TABLE
        ================================================= */

        await queryInterface.createTable(

            "seller_logins",

            {

                /* =========================================
                   ID
                ========================================= */

                id: {

                    type:
                        Sequelize.BIGINT.UNSIGNED,

                    allowNull:
                        false,

                    autoIncrement:
                        true,

                    primaryKey:
                        true,

                },


                /* =========================================
                   SELLER ID
                =========================================

                   sellers.id
                        ↓
                   seller_logins.sellerId
                ========================================= */

                sellerId: {

                    type:
                        Sequelize.BIGINT.UNSIGNED,

                    allowNull:
                        false,

                    references: {

                        model:
                            "sellers",

                        key:
                            "id",

                    },

                    onUpdate:
                        "CASCADE",

                    onDelete:
                        "CASCADE",

                },


                /* =========================================
                   EMAIL
                ========================================= */

                email: {

                    type:
                        Sequelize.STRING(255),

                    allowNull:
                        false,

                },


                /* =========================================
                   VERIFICATION METHOD
                ========================================= */

                verificationMethod: {

                    type:
                        Sequelize.ENUM(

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


                /* =========================================
                   LOGIN STARTED AT
                ========================================= */

                loginStartedAt: {

                    type:
                        Sequelize.DATE,

                    allowNull:
                        false,

                },


                /* =========================================
                   OTP SENT AT
                ========================================= */

                otpSentAt: {

                    type:
                        Sequelize.DATE,

                    allowNull:
                        true,

                    defaultValue:
                        null,

                },


                /* =========================================
                   OTP VERIFIED AT
                ========================================= */

                otpVerifiedAt: {

                    type:
                        Sequelize.DATE,

                    allowNull:
                        true,

                    defaultValue:
                        null,

                },


                /* =========================================
                   LOGIN AT
                ========================================= */

                loginAt: {

                    type:
                        Sequelize.DATE,

                    allowNull:
                        true,

                    defaultValue:
                        null,

                },


                /* =========================================
                   LOGOUT AT
                ========================================= */

                logoutAt: {

                    type:
                        Sequelize.DATE,

                    allowNull:
                        true,

                    defaultValue:
                        null,

                },


                /* =========================================
                   LOGIN STATUS
                ========================================= */

                status: {

                    type:
                        Sequelize.ENUM(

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

                },


                /* =========================================
                   IP ADDRESS
                ========================================= */

                ipAddress: {

                    type:
                        Sequelize.STRING(100),

                    allowNull:
                        true,

                    defaultValue:
                        null,

                },


                /* =========================================
                   USER AGENT
                ========================================= */

                userAgent: {

                    type:
                        Sequelize.TEXT,

                    allowNull:
                        true,

                    defaultValue:
                        null,

                },


                /* =========================================
                   CREATED AT
                ========================================= */

                createdAt: {

                    type:
                        Sequelize.DATE,

                    allowNull:
                        false,

                    defaultValue:
                        Sequelize.literal(
                            "CURRENT_TIMESTAMP"
                        ),

                },


                /* =========================================
                   UPDATED AT
                ========================================= */

                updatedAt: {

                    type:
                        Sequelize.DATE,

                    allowNull:
                        false,

                    defaultValue:
                        Sequelize.literal(
                            "CURRENT_TIMESTAMP"
                        ),

                },

            }

        );


        /* =================================================
           INDEXES
        ================================================= */


        /* -------------------------------------------------
           Seller lookup
        ------------------------------------------------- */

        await queryInterface.addIndex(

            "seller_logins",

            [
                "sellerId",
            ],

            {

                name:
                    "seller_logins_seller_id_idx",

            }

        );


        /* -------------------------------------------------
           Email lookup
        ------------------------------------------------- */

        await queryInterface.addIndex(

            "seller_logins",

            [
                "email",
            ],

            {

                name:
                    "seller_logins_email_idx",

            }

        );


        /* -------------------------------------------------
           Status lookup
        ------------------------------------------------- */

        await queryInterface.addIndex(

            "seller_logins",

            [
                "status",
            ],

            {

                name:
                    "seller_logins_status_idx",

            }

        );


        /* -------------------------------------------------
           Verification method lookup
        ------------------------------------------------- */

        await queryInterface.addIndex(

            "seller_logins",

            [
                "verificationMethod",
            ],

            {

                name:
                    "seller_logins_verification_method_idx",

            }

        );


        /* -------------------------------------------------
           Login started lookup
        ------------------------------------------------- */

        await queryInterface.addIndex(

            "seller_logins",

            [
                "loginStartedAt",
            ],

            {

                name:
                    "seller_logins_login_started_at_idx",

            }

        );


        /* -------------------------------------------------
           Login time lookup
        ------------------------------------------------- */

        await queryInterface.addIndex(

            "seller_logins",

            [
                "loginAt",
            ],

            {

                name:
                    "seller_logins_login_at_idx",

            }

        );


        /* -------------------------------------------------
           OTP verified time lookup
        ------------------------------------------------- */

        await queryInterface.addIndex(

            "seller_logins",

            [
                "otpVerifiedAt",
            ],

            {

                name:
                    "seller_logins_otp_verified_at_idx",

            }

        );


        /* -------------------------------------------------
           Created time lookup
        ------------------------------------------------- */

        await queryInterface.addIndex(

            "seller_logins",

            [
                "createdAt",
            ],

            {

                name:
                    "seller_logins_created_at_idx",

            }

        );


        /* -------------------------------------------------
           Seller + createdAt

           Useful for:

               Latest seller login history
        ------------------------------------------------- */

        await queryInterface.addIndex(

            "seller_logins",

            [
                "sellerId",

                "createdAt",
            ],

            {

                name:
                    "seller_logins_seller_created_idx",

            }

        );


        /* -------------------------------------------------
           Seller + status

           Useful for finding:

               pending
               success
               failed
               expired
               locked
               logged_out
        ------------------------------------------------- */

        await queryInterface.addIndex(

            "seller_logins",

            [
                "sellerId",

                "status",
            ],

            {

                name:
                    "seller_logins_seller_status_idx",

            }

        );


        /* -------------------------------------------------
           Seller + verification method + status
        ------------------------------------------------- */

        await queryInterface.addIndex(

            "seller_logins",

            [
                "sellerId",

                "verificationMethod",

                "status",
            ],

            {

                name:
                    "seller_logins_seller_method_status_idx",

            }

        );

    },


    /* =====================================================
       DOWN
    ===================================================== */

    async down(queryInterface) {

        /*
         * Dropping the table automatically removes:
         *
         * ✅ indexes
         * ✅ foreign key
         * ✅ table data
         *
         * MySQL will also remove the table-level ENUM
         * definition along with the table.
         */

        await queryInterface.dropTable(
            "seller_logins"
        );

    },

};