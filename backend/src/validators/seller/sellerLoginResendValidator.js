"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER ID VALIDATOR

   FILE:
   src/validators/seller/SellerIdValidator.js

   PURPOSE:
   ---------------------------------------------------------
   Validate Seller ID.

   RULES:
   ---------------------------------------------------------
   ✔ Seller ID is required
   ✔ Seller ID must be a positive integer
   ✔ Seller ID must not contain decimals
   ✔ Seller ID must not be zero
   ✔ Seller ID must not be negative
   ✔ Convert Seller ID to Number
========================================================= */

const {
    body,
} = require("express-validator");


/* =========================================================
   VALIDATION RULES
========================================================= */

const sellerIdValidator = [

    /* =====================================================
       SELLER ID *
    ===================================================== */

    body("sellerId")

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

];


/* =========================================================
   EXPORT
========================================================= */

module.exports =
    sellerIdValidator;