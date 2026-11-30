"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER REGISTER VALIDATOR
   FILE: src/validators/seller/SellerRegisterValidator.js
========================================================= */

const { body } = require("express-validator");

const sellerRegisterValidator = [
    body("registrationId")
        .exists({ checkFalsy: true })
        .withMessage("Registration ID is required.")
        .bail()
        .isInt({ min: 1 })
        .withMessage("Registration ID must be a valid positive integer.")
        .bail()
        .toInt(),
];

module.exports = sellerRegisterValidator;