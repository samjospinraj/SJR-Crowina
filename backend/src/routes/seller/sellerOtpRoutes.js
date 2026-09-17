"use strict";

const express = require("express");

const router = express.Router();


/* =========================================================
   CONTROLLER
========================================================= */

const {
    sendSellerOtp,
    verifySellerOtp,
    resendSellerOtp,
    checkSellerTelegramLinkStatus,

    // Firebase SMS
    verifySellerFirebasePhone,

} = require("../../controllers/seller/sellerOtpController");


/* =========================================================
   VALIDATORS
========================================================= */

const {
    sellerSendOtpValidator,
    sellerVerifyOtpValidator,

    // Firebase SMS
    sellerFirebasePhoneVerifyValidator,

} = require("../../validators/seller/sellerOtpValidator");


/* =========================================================
   VALIDATION MIDDLEWARE
========================================================= */

const validationMiddleware =
    require("../../middleware/validationMiddleware");


/* =========================================================
   RATE LIMITERS
========================================================= */

const {
    sellerOtpVerifyLimiter,
    sellerOtpSendLimiter,
    sellerTelegramStatusLimiter,

} = require("../../middleware/sellerAuthRateLimiter");


/* =========================================================
   SEND OTP

   POST /api/seller/send-otp

   EMAIL
   TELEGRAM
   SMS → creates pending registration
          but Firebase sends the SMS
========================================================= */

router.post(
    "/send-otp",

    sellerOtpSendLimiter,

    sellerSendOtpValidator,

    validationMiddleware,

    sendSellerOtp
);


/* =========================================================
   TELEGRAM LINK STATUS

   GET /api/seller/telegram-link-status
========================================================= */

router.get(
    "/telegram-link-status",

    sellerTelegramStatusLimiter,

    checkSellerTelegramLinkStatus
);


/* =========================================================
   RESEND OTP

   POST /api/seller/resend-otp

   EMAIL / TELEGRAM ONLY

   Firebase SMS uses Firebase resend instead.
========================================================= */

router.post(
    "/resend-otp",

    sellerOtpSendLimiter,

    resendSellerOtp
);


/* =========================================================
   VERIFY EMAIL / TELEGRAM OTP

   POST /api/seller/verify-otp
========================================================= */

router.post(
    "/verify-otp",

    sellerOtpVerifyLimiter,

    sellerVerifyOtpValidator,

    validationMiddleware,

    verifySellerOtp
);


/* =========================================================
   VERIFY FIREBASE PHONE

   POST /api/seller/verify-firebase-phone

   FRONTEND SENDS:

   {
       registrationId,
       firebaseIdToken
   }

   IMPORTANT:

   ❌ OTP is NOT sent to backend
   ❌ Firebase private key is NOT sent
   ❌ Firebase service-account JSON is NOT sent

   Backend verifies Firebase ID token using
   Firebase Admin SDK.
========================================================= */

router.post(
    "/verify-firebase-phone",

    sellerOtpVerifyLimiter,

    sellerFirebasePhoneVerifyValidator,

    validationMiddleware,

    verifySellerFirebasePhone
);



module.exports = router;