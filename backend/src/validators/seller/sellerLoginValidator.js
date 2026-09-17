"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER LOGIN VALIDATOR

   FILE:
   src/validators/seller/SellerLoginValidator.js

   PURPOSE:
   ---------------------------------------------------------
   Validate seller login credentials and the selected
   verification method.

   REQUIRED:
   ---------------------------------------------------------
   ✔ Email
   ✔ Password
   ✔ Verification Method

   ALLOWED VERIFICATION METHODS:
   ---------------------------------------------------------
   ✔ email
   ✔ sms       → Firebase Phone Authentication
   ✔ telegram  → Backend Telegram OTP

   SECURITY:
   ---------------------------------------------------------
   ❌ Do not validate/store passwordHash here
   ❌ Do not include OTP validation here
   ❌ Do not include Firebase ID token validation here
   ✔ OTP/Firebase verification is handled separately

   INPUT LIMITS:
   ---------------------------------------------------------
   Email    : 5 - 254 characters
   Password : 8 - 128 characters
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
   SELLER LOGIN VALIDATION
========================================================= */

const sellerLoginValidator = [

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
            "Please enter a valid email address."
        )

        .normalizeEmail(),


    /* =====================================================
       PASSWORD *
    ===================================================== */

    body("password")

        .notEmpty()

        .withMessage(
            "Password is required."
        )

        .bail()

        .isString()

        .withMessage(
            "Password must be a string."
        )

        .bail()

        .isLength({
            min: 8,
            max: 128,
        })

        .withMessage(
            "Password must contain 8 to 128 characters."
        ),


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

];


/* =========================================================
   EXPORT
========================================================= */

module.exports =
    sellerLoginValidator;