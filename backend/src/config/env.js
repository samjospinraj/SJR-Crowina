
"use strict";

/* =========================================================
   SJR CROWNIA
   ENVIRONMENT CONFIGURATION

   FILE:
   src/config/env.js

   RESPONSIBILITY
   ---------------------------------------------------------
   ✅ Load .env
   ✅ Convert environment values
   ✅ Validate application configuration
   ✅ Centralize configuration
   ✅ Provide database configuration
   ✅ Provide session configuration
   ✅ Provide JWT configuration
   ✅ Provide OTP configuration
   ✅ Provide SMTP configuration
   ✅ Provide Telegram configuration

   IMPORTANT
   ---------------------------------------------------------
   Other config files should preferably import this file
   instead of reading process.env repeatedly.
========================================================= */


/* =========================================================
   LOAD DOTENV
========================================================= */

const dotenv =
    require("dotenv");


dotenv.config();


/* =========================================================
   HELPER FUNCTIONS
========================================================= */


/* ---------------------------------------------------------
   Convert value to number
--------------------------------------------------------- */

const toNumber =
    (value, fallback) => {

        if (
            value === undefined ||
            value === null ||
            value === ""
        ) {

            return fallback;

        }


        const number =
            Number(value);


        return Number.isFinite(number)
            ? number
            : fallback;

    };


/* ---------------------------------------------------------
   Convert value to boolean
--------------------------------------------------------- */

const toBoolean =
    (value, fallback = false) => {

        if (
            value === undefined ||
            value === null ||
            value === ""
        ) {

            return fallback;

        }


        const normalized =
            String(value)
                .trim()
                .toLowerCase();


        if (normalized === "true") {

            return true;

        }


        if (normalized === "false") {

            return false;

        }


        return fallback;

    };


/* ---------------------------------------------------------
   Trim string
--------------------------------------------------------- */

const toString =
    (value, fallback = "") => {

        if (
            value === undefined ||
            value === null
        ) {

            return fallback;

        }


        return String(value).trim();

    };


/* =========================================================
   ENVIRONMENT
========================================================= */

const env = {


    /* =====================================================
       APPLICATION
    ===================================================== */

    nodeEnv:
        toString(
            process.env.NODE_ENV,
            "development"
        ),


    port:
        toNumber(
            process.env.PORT,
            5000
        ),


    frontendUrl:
        toString(
            process.env.FRONTEND_URL,
            "http://localhost:5173"
        ),


    /* =====================================================
       SESSION
    ===================================================== */

    sessionSecret:
        toString(
            process.env.SESSION_SECRET,
            "change-this-session-secret"
        ),


    /* =====================================================
       JWT
    ===================================================== */

    jwtSecret:
        toString(
            process.env.JWT_SECRET,
            "change-this-jwt-secret"
        ),


    jwtExpiresIn:
        toString(
            process.env.JWT_EXPIRES_IN,
            "7d"
        ),


    /* =====================================================
       DATABASE
    ===================================================== */

    database: {

        host:
            toString(
                process.env.DB_HOST,
                "localhost"
            ),

        port:
            toNumber(
                process.env.DB_PORT,
                3306
            ),

        name:
            toString(
                process.env.DB_NAME,
                "sjr_crownia"
            ),

        username:
            toString(
                process.env.DB_USER,
                "root"
            ),

        password:
            process.env.DB_PASSWORD || "",

    },


    /* =====================================================
       OTP
       -----------------------------------------------------
       SJR CROWNIA OTP RULES

       Expiry:
       10 minutes

       Resend cooldown:
       60 seconds

       Maximum attempts:
       5

       Lock duration:
       5 minutes
    ===================================================== */

    otp: {

        expiryMinutes:
            toNumber(
                process.env.OTP_EXPIRY_MINUTES,
                10
            ),

        maxAttempts:
            toNumber(
                process.env.OTP_MAX_ATTEMPTS,
                5
            ),

        resendSeconds:
            toNumber(
                process.env.OTP_RESEND_SECONDS,
                60
            ),

        lockMinutes:
            toNumber(
                process.env.OTP_LOCK_MINUTES,
                5
            ),

        length:
            toNumber(
                process.env.OTP_LENGTH,
                6
            ),

    },


    /* =====================================================
       EMAIL / SMTP
    ===================================================== */

    mail: {

        service:
            toString(
                process.env.SMTP_SERVICE,
                "gmail"
            ),

        host:
            toString(
                process.env.SMTP_HOST,
                "smtp.gmail.com"
            ),

        port:
            toNumber(
                process.env.SMTP_PORT,
                587
            ),

        /*
           false = STARTTLS / port 587
           true  = SSL / port 465
        */

        secure:
            toBoolean(
                process.env.SMTP_SECURE,
                false
            ),

        username:
            toString(
                process.env.SMTP_USER,
                ""
            ),

        password:
            process.env.SMTP_PASS || "",

        from:
            toString(
                process.env.SMTP_FROM,
                process.env.SMTP_USER || ""
            ),

        fromName:
            toString(
                process.env.SMTP_FROM_NAME,
                "SJR CROWNIA"
            ),

    },


    /* =====================================================
       TELEGRAM
    ===================================================== */

    telegram: {

        botToken:
            toString(
                process.env.TELEGRAM_BOT_TOKEN,
                ""
            ),

        chatId:
            toString(
                process.env.TELEGRAM_CHAT_ID,
                ""
            ),

        /*
           Polling is disabled by default.

           Your current Telegram architecture should use
           the configured bot connection without starting
           multiple polling instances.
        */

        polling:
            toBoolean(
                process.env.TELEGRAM_POLLING,
                false
            ),

        /*
           Optional timeout for Telegram API requests.
        */

        requestTimeout:
            toNumber(
                process.env.TELEGRAM_REQUEST_TIMEOUT,
                30000
            ),

    },


};


/* =========================================================
   ENVIRONMENT VALIDATION
========================================================= */

const validateEnv =
    () => {

        const errors = [];

        const warnings = [];


        /* =================================================
           APPLICATION
        ================================================= */

        if (
            !Number.isInteger(env.port) ||
            env.port <= 0 ||
            env.port > 65535
        ) {

            errors.push(
                "PORT must be a valid number between 1 and 65535."
            );

        }


        /* =================================================
           FRONTEND URL
        ================================================= */

        if (!env.frontendUrl) {

            errors.push(
                "FRONTEND_URL is required."
            );

        }


        /* =================================================
           DATABASE
        ================================================= */

        if (!env.database.name) {

            errors.push(
                "DB_NAME is required."
            );

        }


        if (!env.database.username) {

            errors.push(
                "DB_USER is required."
            );

        }


        if (
            !Number.isInteger(env.database.port) ||
            env.database.port <= 0 ||
            env.database.port > 65535
        ) {

            errors.push(
                "DB_PORT must be a valid number between 1 and 65535."
            );

        }


        /* =================================================
           SESSION
        ================================================= */

        if (
            env.nodeEnv === "production" &&
            (
                !process.env.SESSION_SECRET ||
                env.sessionSecret ===
                    "change-this-session-secret"
            )
        ) {

            errors.push(
                "A strong SESSION_SECRET is required in production."
            );

        }


        /* =================================================
           JWT
        ================================================= */

        if (
            env.nodeEnv === "production" &&
            (
                !process.env.JWT_SECRET ||
                env.jwtSecret ===
                    "change-this-jwt-secret"
            )
        ) {

            errors.push(
                "A strong JWT_SECRET is required in production."
            );

        }


        /* =================================================
           OTP
        ================================================= */

        if (
            !Number.isInteger(env.otp.expiryMinutes) ||
            env.otp.expiryMinutes <= 0
        ) {

            errors.push(
                "OTP_EXPIRY_MINUTES must be greater than 0."
            );

        }


        if (
            !Number.isInteger(env.otp.maxAttempts) ||
            env.otp.maxAttempts <= 0
        ) {

            errors.push(
                "OTP_MAX_ATTEMPTS must be greater than 0."
            );

        }


        if (
            !Number.isInteger(env.otp.resendSeconds) ||
            env.otp.resendSeconds < 0
        ) {

            errors.push(
                "OTP_RESEND_SECONDS must be 0 or greater."
            );

        }


        if (
            !Number.isInteger(env.otp.lockMinutes) ||
            env.otp.lockMinutes <= 0
        ) {

            errors.push(
                "OTP_LOCK_MINUTES must be greater than 0."
            );

        }


        if (
            !Number.isInteger(env.otp.length) ||
            env.otp.length < 4 ||
            env.otp.length > 10
        ) {

            errors.push(
                "OTP_LENGTH must be between 4 and 10."
            );

        }


        /* =================================================
           SMTP
        ================================================= */

        if (!env.mail.username) {

            warnings.push(
                "SMTP_USER is not configured. Email OTP will not work."
            );

        }


        if (!env.mail.password) {

            warnings.push(
                "SMTP_PASS is not configured. Email OTP will not work."
            );

        }


        if (
            !Number.isInteger(env.mail.port) ||
            env.mail.port <= 0 ||
            env.mail.port > 65535
        ) {

            errors.push(
                "SMTP_PORT must be a valid number between 1 and 65535."
            );

        }


        /* =================================================
           TELEGRAM
        ================================================= */

        if (!env.telegram.botToken) {

            warnings.push(
                "TELEGRAM_BOT_TOKEN is not configured. Telegram OTP will not work."
            );

        }


        if (!env.telegram.chatId) {

            warnings.push(
                "TELEGRAM_CHAT_ID is not configured. Telegram OTP delivery may not work."
            );

        }


        /* =================================================
           DISPLAY WARNINGS
        ================================================= */

        if (warnings.length > 0) {

            console.log("");

            console.log(
                "⚠️ SJR CROWNIA CONFIGURATION WARNINGS"
            );

            warnings.forEach(
                (warning) => {

                    console.log(
                        `   • ${warning}`
                    );

                }
            );

            console.log("");

        }


        /* =================================================
           THROW CONFIGURATION ERRORS
        ================================================= */

        if (errors.length > 0) {

            throw new Error(
                [
                    "",
                    "❌ SJR CROWNIA ENVIRONMENT CONFIGURATION ERROR",
                    "",
                    ...errors.map(
                        (error) => `• ${error}`
                    ),
                ].join("\n")
            );

        }

    };


/* =========================================================
   RUN VALIDATION
========================================================= */

validateEnv();


/* =========================================================
   EXPORT
========================================================= */

module.exports =
    env;
