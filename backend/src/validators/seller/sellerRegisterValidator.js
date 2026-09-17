
"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER REGISTER VALIDATOR

   FILE:
   src/validators/seller/SellerRegisterValidator.js

   PURPOSE:
   ---------------------------------------------------------
   Final Seller Creation

   FLOW:
   ---------------------------------------------------------
   Seller Registration
        ↓
   SellerRegistration
        ↓
   Send OTP
        ↓
   Verify OTP
        ↓
   POST /api/seller/register
        ↓
   registrationId only
        ↓
   Create Seller

   REQUEST BODY:
   ---------------------------------------------------------
   {
       "registrationId": 1
   }

   SECURITY:
   ---------------------------------------------------------
   ✔ Only registrationId is accepted
   ✔ registrationId must be a positive integer
   ❌ Do not accept password
   ❌ Do not accept passwordHash
   ❌ Do not accept OTP
   ❌ Do not accept email
   ❌ Do not accept seller details
   ❌ Do not accept telegramChatId
   ❌ Do not accept phone
   ❌ Do not accept verificationMethod
   ========================================================= */

const {
    body,
} = require("express-validator");


/* =========================================================
   SELLER REGISTRATION VALIDATION
========================================================= */

const sellerRegisterValidator = [

    /* =====================================================
       REGISTRATION ID *

       Must be a positive integer.

       Example:

       registrationId = 1
    ===================================================== */

    body("registrationId")

        .exists({
            checkFalsy: true,
        })

        .withMessage(
            "Registration ID is required."
        )

        .bail()

        .isInt({
            min: 1,
        })

        .withMessage(
            "Registration ID must be a valid positive integer."
        )

        .bail()

        .toInt(),

];


/* =========================================================
   EXPORT
========================================================= */

module.exports = sellerRegisterValidator;
