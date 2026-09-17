"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER AUTH RATE LIMITERS

   Protects:
   ---------------------------------------------------------
   • Seller password login
   • Seller OTP verification
   • Seller OTP send
   • Seller OTP resend
   • Telegram link-status polling
   • Brute-force attacks
   • Credential stuffing
   • OTP bombing

   Package:
   ---------------------------------------------------------
   express-rate-limit
========================================================= */


/* =========================================================
   PACKAGE
========================================================= */

const {
    rateLimit,
    ipKeyGenerator,
} = require("express-rate-limit");


/* =========================================================
   LOGIN RATE LIMITER
========================================================= */

const sellerLoginLimiter =
    rateLimit({

        /* -------------------------------------------------
           15 minutes
        ------------------------------------------------- */

        windowMs:
            15 * 60 * 1000,


        /* -------------------------------------------------
           Maximum 10 attempts
        ------------------------------------------------- */

        limit: 10,


        /* -------------------------------------------------
           RESPONSE HEADERS
        ------------------------------------------------- */

        standardHeaders: true,

        legacyHeaders: false,


        /* -------------------------------------------------
           IPv6-SAFE KEY

           IP + EMAIL

           This prevents one IP from being able to
           continuously attack different accounts while
           still avoiding IPv6 validation problems.
        ------------------------------------------------- */

        keyGenerator: (req) => {

            const email =
                String(
                    req.body?.email || ""
                )
                    .trim()
                    .toLowerCase();


            const ip =
                ipKeyGenerator(
                    req.ip || "unknown"
                );


            return `${ip}:${email}`;

        },


        /* -------------------------------------------------
           ERROR RESPONSE
        ------------------------------------------------- */

        message: {

            success: false,

            code:
                "TOO_MANY_LOGIN_ATTEMPTS",

            message:
                "Too many login attempts. Please try again later.",

        },

    });


/* =========================================================
   OTP VERIFY RATE LIMITER

   POST /api/seller/verify-otp
========================================================= */

const sellerOtpVerifyLimiter =
    rateLimit({

        /* -------------------------------------------------
           10 minutes
        ------------------------------------------------- */

        windowMs:
            10 * 60 * 1000,


        /* -------------------------------------------------
           Maximum 20 verification requests
        ------------------------------------------------- */

        limit: 20,


        /* -------------------------------------------------
           RESPONSE HEADERS
        ------------------------------------------------- */

        standardHeaders: true,

        legacyHeaders: false,


        /* -------------------------------------------------
           DEFAULT IP KEY

           express-rate-limit handles IPv6 safely.
        ------------------------------------------------- */


        /* -------------------------------------------------
           ERROR RESPONSE
        ------------------------------------------------- */

        message: {

            success: false,

            code:
                "TOO_MANY_OTP_ATTEMPTS",

            message:
                "Too many OTP verification attempts. Please try again later.",

        },

    });


/* =========================================================
   OTP SEND / RESEND RATE LIMITER

   Used for:

   POST /api/seller/send-otp
   POST /api/seller/resend-otp
========================================================= */

const sellerOtpSendLimiter =
    rateLimit({

        /* -------------------------------------------------
           15 minutes
        ------------------------------------------------- */

        windowMs:
            15 * 60 * 1000,


        /* -------------------------------------------------
           Maximum 8 requests
        ------------------------------------------------- */

        limit: 8,


        /* -------------------------------------------------
           RESPONSE HEADERS
        ------------------------------------------------- */

        standardHeaders: true,

        legacyHeaders: false,


        /* -------------------------------------------------
           DEFAULT IP KEY

           express-rate-limit handles IPv6 safely.
        ------------------------------------------------- */


        /* -------------------------------------------------
           ERROR RESPONSE
        ------------------------------------------------- */

        message: {

            success: false,

            code:
                "TOO_MANY_OTP_REQUESTS",

            message:
                "Too many OTP requests. Please try again later.",

        },

    });


/* =========================================================
   TELEGRAM LINK STATUS RATE LIMITER

   Used ONLY for:

   GET /api/seller/telegram-link-status

   IMPORTANT:
   ---------------------------------------------------------
   This endpoint is polled by the frontend every few
   seconds while waiting for the Telegram bot to be
   started.

   Therefore DO NOT use sellerOtpSendLimiter here.

   Otherwise normal polling will consume the OTP-send
   limit and produce:

   TOO_MANY_OTP_REQUESTS
========================================================= */

const sellerTelegramStatusLimiter =
    rateLimit({

        /* -------------------------------------------------
           1 minute
        ------------------------------------------------- */

        windowMs:
            60 * 1000,


        /* -------------------------------------------------
           Maximum 30 status requests per minute

           Example:

           Frontend polling every 3 seconds:

           60 / 3 = 20 requests per minute

           Therefore 30 gives reasonable room.
        ------------------------------------------------- */

        limit: 30,


        /* -------------------------------------------------
           RESPONSE HEADERS
        ------------------------------------------------- */

        standardHeaders: true,

        legacyHeaders: false,


        /* -------------------------------------------------
           DEFAULT IP KEY

           express-rate-limit handles IPv6 safely.
        ------------------------------------------------- */


        /* -------------------------------------------------
           ERROR RESPONSE
        ------------------------------------------------- */

        message: {

            success: false,

            code:
                "TOO_MANY_TELEGRAM_STATUS_REQUESTS",

            message:
                "Too many Telegram status requests. Please try again later.",

        },

    });


/* =========================================================
   EXPORT
========================================================= */

module.exports = {

    sellerLoginLimiter,

    sellerOtpVerifyLimiter,

    sellerOtpSendLimiter,

    sellerTelegramStatusLimiter,

};