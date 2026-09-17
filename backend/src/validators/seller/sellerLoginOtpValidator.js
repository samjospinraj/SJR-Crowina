"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER LOGIN OTP VALIDATOR

   FILE:
   src/validators/seller/SellerLoginOtpValidator.js

   PURPOSE:
   ---------------------------------------------------------
   Validate Seller Login OTP verification request.

   SUPPORTED VERIFICATION METHODS:
   ---------------------------------------------------------
   1. email
      → Backend generated OTP

   2. telegram
      → Backend generated OTP

   3. sms
      → Firebase Phone Authentication
      → Firebase ID Token is required

   OTP RULES:
   ---------------------------------------------------------
   Email / Telegram:
   ✔ OTP required
   ✔ Exactly 6 digits
   ✔ Numbers only

   SMS:
   ✔ Firebase ID token required
   ❌ Plain OTP is NOT sent to backend

   SECURITY:
   ---------------------------------------------------------
   ❌ Never accept password here
   ❌ Never accept passwordHash here
   ❌ Never accept otpHash from client
   ❌ Never verify Firebase OTP on backend
   ✔ Backend verifies Firebase ID token
   ✔ Backend gets trusted phone_number from Firebase
   ✔ OTP hash is handled by backend
========================================================= */


const {
    body,
} = require("express-validator");


/* =========================================================
   ALLOWED VERIFICATION METHODS
========================================================= */

const ALLOWED_VERIFICATION_METHODS = [
    "email",
    "sms",
    "telegram",
];


/* =========================================================
   VALIDATION RULES
========================================================= */

const sellerLoginOtpValidator = [

    /* =====================================================
       SELLER ID *
    ===================================================== */

    body("sellerId")

        .trim()

        .notEmpty()

        .withMessage(
            "Seller ID is required."
        )

        .bail()

        .isInt({
            min: 1,
        })

        .withMessage(
            "Seller ID must be a positive integer."
        )

        .bail()

        .toInt(),


    /* =====================================================
       EMAIL *
    ===================================================== */

    body("email")

        .trim()

        .notEmpty()

        .withMessage(
            "Email is required."
        )

        .bail()

        .isString()

        .withMessage(
            "Email must be a string."
        )

        .bail()

        .isLength({
            min: 5,
            max: 254,
        })

        .withMessage(
            "Email must be between 5 and 254 characters."
        )

        .bail()

        .isEmail()

        .withMessage(
            "Please provide a valid email address."
        )

        .normalizeEmail(),


    /* =====================================================
       VERIFICATION METHOD *
    ===================================================== */

    body("verificationMethod")

        .trim()

        .notEmpty()

        .withMessage(
            "Verification method is required."
        )

        .bail()

        .isString()

        .withMessage(
            "Verification method must be a string."
        )

        .bail()

        .toLowerCase()

        .isIn(
            ALLOWED_VERIFICATION_METHODS
        )

        .withMessage(
            "Verification method must be email, sms, or telegram."
        ),


    /* =====================================================
       OTP

       REQUIRED ONLY FOR:

       ✔ email
       ✔ telegram

       NOT REQUIRED FOR:

       ❌ sms

       SMS verification uses Firebase ID Token.
    ===================================================== */

    body("otp")

        .if((value, {
            req,
        }) =>
            String(
                req.body?.verificationMethod || ""
            )
                .trim()
                .toLowerCase() !== "sms"
        )

        .trim()

        .notEmpty()

        .withMessage(
            "OTP is required for email or telegram verification."
        )

        .bail()

        .matches(
            /^\d{6}$/
        )

        .withMessage(
            "OTP must be exactly 6 digits."
        ),


    /* =====================================================
       FIREBASE ID TOKEN

       REQUIRED ONLY FOR:

       ✔ sms

       NOT REQUIRED FOR:

       ❌ email
       ❌ telegram

       Firebase itself verifies the SMS OTP.
       Backend receives only the Firebase ID token.
    ===================================================== */

    body("firebaseIdToken")

        .if((value, {
            req,
        }) =>
            String(
                req.body?.verificationMethod || ""
            )
                .trim()
                .toLowerCase() === "sms"
        )

        .notEmpty()

        .withMessage(
            "Firebase ID token is required for SMS verification."
        )

        .bail()

        .isString()

        .withMessage(
            "Firebase ID token must be a string."
        )

        .bail()

        .trim()
        .notEmpty()
        .withMessage(
            "Firebase ID token cannot be empty."
        ),

];


/* =========================================================
   EXPORT
========================================================= */

module.exports =
    sellerLoginOtpValidator;