"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER LOGIN VALIDATOR
   FILE: src/validators/seller/SellerLoginValidator.js
========================================================= */

const { body } = require("express-validator");

const ALLOWED_VERIFICATION_METHODS = ["email", "sms", "telegram"];

const sellerLoginValidator = [
    body("email")
        .trim()
        .notEmpty()
        .withMessage("Email is required.")
        .bail()
        .isString()
        .withMessage("Email must be a string.")
        .bail()
        .isLength({ min: 5, max: 254 })
        .withMessage("Email must be between 5 and 254 characters.")
        .bail()
        .isEmail()
        .withMessage("Please enter a valid email address.")
        .normalizeEmail(),

    body("password")
        .notEmpty()
        .withMessage("Password is required.")
        .bail()
        .isString()
        .withMessage("Password must be a string.")
        .bail()
        .isLength({ min: 8, max: 128 })
        .withMessage("Password must contain 8 to 128 characters."),

    body("verificationMethod")
        .trim()
        .notEmpty()
        .withMessage("Verification method is required.")
        .bail()
        .isString()
        .withMessage("Verification method must be a string.")
        .bail()
        .toLowerCase()
        .isIn(ALLOWED_VERIFICATION_METHODS)
        .withMessage("Verification method must be email, sms, or telegram."),
];

module.exports = sellerLoginValidator;