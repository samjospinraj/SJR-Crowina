
"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER AUTH ROUTES

   ROUTES
   ---------------------------------------------------------
   POST /register
   POST /login
   POST /login/verify-otp
   POST /login/resend-otp
   POST /logout

   FLOW
   ---------------------------------------------------------

   REGISTRATION
   POST /register
        ↓
   sellerRegisterValidator
        ↓
   validationMiddleware
        ↓
   registerSeller


   LOGIN
   POST /login
        ↓
   sellerLoginLimiter
        ↓
   sellerLoginValidator
        ↓
   validationMiddleware
        ↓
   loginSeller


   LOGIN OTP VERIFY
   POST /login/verify-otp
        ↓
   sellerOtpVerifyLimiter
        ↓
   sellerLoginOtpValidator
        ↓
   validationMiddleware
        ↓
   verifySellerLoginOtp


   LOGIN OTP RESEND
   POST /login/resend-otp
        ↓
   sellerOtpSendLimiter
        ↓
   sellerLoginResendValidator
        ↓
   validationMiddleware
        ↓
   resendSellerLoginOtp


   LOGOUT
   POST /logout
        ↓
   logoutSeller

========================================================= */


/* =========================================================
   EXPRESS
========================================================= */

const express = require("express");

const router = express.Router();


/* =========================================================
   CONTROLLER
========================================================= */

const {
    registerSeller,
    loginSeller,
    verifySellerLoginOtp,
    resendSellerLoginOtp,
    logoutSeller,
} = require("../../controllers/seller/sellerAuthController");


/* =========================================================
   VALIDATORS
========================================================= */

const sellerRegisterValidator =
    require("../../validators/seller/sellerRegisterValidator");

const sellerLoginValidator =
    require("../../validators/seller/sellerLoginValidator");

const sellerLoginOtpValidator =
    require("../../validators/seller/sellerLoginOtpValidator");

const sellerLoginResendValidator =
    require("../../validators/seller/sellerLoginResendValidator");


/* =========================================================
   VALIDATION MIDDLEWARE
========================================================= */

const validationMiddleware =
    require("../../middleware/validationMiddleware");


/* =========================================================
   RATE LIMITERS
========================================================= */

const {
    sellerLoginLimiter,
    sellerOtpVerifyLimiter,
    sellerOtpSendLimiter,
} = require("../../middleware/sellerAuthRateLimiter");


/* =========================================================
   REGISTRATION
=========================================================

   POST /register

   Body:
   {
       "registrationId": 1
   }

   IMPORTANT:
   The registration session must already contain
   the verified registration information.

========================================================= */

router.post(
    "/register",
    sellerRegisterValidator,
    validationMiddleware,
    registerSeller
);


/* =========================================================
   LOGIN - STEP 1
=========================================================

   POST /login

   Body:

   {
       "email": "seller@example.com",
       "password": "Password@123",
       "verificationMethod": "email"
   }

   verificationMethod:
   - email
   - telegram
   - sms

========================================================= */

router.post(
    "/login",
    sellerLoginLimiter,
    sellerLoginValidator,
    validationMiddleware,
    loginSeller
);


/* =========================================================
   LOGIN - STEP 2
=========================================================

   POST /login/verify-otp

   EMAIL / TELEGRAM:

   {
       "sellerId": 1,
       "email": "seller@example.com",
       "verificationMethod": "email",
       "otp": "123456"
   }


   SMS / FIREBASE:

   {
       "sellerId": 1,
       "email": "seller@example.com",
       "verificationMethod": "sms",
       "firebaseIdToken": "FIREBASE_ID_TOKEN"
   }

========================================================= */

router.post(
    "/login/verify-otp",
    sellerOtpVerifyLimiter,
    sellerLoginOtpValidator,
    validationMiddleware,
    verifySellerLoginOtp
);


/* =========================================================
   LOGIN OTP RESEND
=========================================================

   POST /login/resend-otp

   EMAIL / TELEGRAM:
   Backend sends a new OTP.


   SMS:
   Backend DOES NOT send SMS.

   Frontend must use Firebase Phone Authentication
   resend functionality.

   Body:
   {}

========================================================= */

router.post(
    "/login/resend-otp",
    sellerOtpSendLimiter,
    sellerLoginResendValidator,
    validationMiddleware,
    resendSellerLoginOtp
);


/* =========================================================
   LOGOUT
=========================================================

   POST /logout

   Body:
   {}

   The controller:
   - updates SellerLogin
   - destroys session
   - clears session cookie

========================================================= */

router.post(
    "/logout",
    logoutSeller
);


/* =========================================================
   EXPORT
========================================================= */

module.exports = router;