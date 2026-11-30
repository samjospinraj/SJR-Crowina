"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER LOGIN RESEND OTP VALIDATOR
   FILE: src/validators/seller/sellerLoginResendValidator.js
========================================================= */

const { body } = require("express-validator");

/**
 * ✅ FIX: The validator was named "sellerIdValidator" but the
 * file is "sellerLoginResendValidator.js". Renamed the export
 * so routers expecting the resend validator don't get undefined.
 */
const sellerLoginResendValidator = [
    body("sellerId")
        .trim()
        .notEmpty()
        .withMessage("Seller ID is required.")
        .bail()
        .isInt({ min: 1 })
        .withMessage("Seller ID must be a positive integer.")
        .bail()
        .toInt(),
];

module.exports = sellerLoginResendValidator;

/* Backwards compat — keep the old name too */
module.exports.sellerIdValidator = sellerLoginResendValidator;