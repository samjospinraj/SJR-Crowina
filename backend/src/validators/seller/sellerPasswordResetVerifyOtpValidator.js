"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER PASSWORD RESET — VERIFY OTP VALIDATOR
   FILE: src/validators/seller/sellerPasswordResetVerifyOtpValidator.js
========================================================= */

const { body } = require("express-validator");
const env = require("../../config/env");

/** ✅ Dynamic OTP length (matches sellerOtpValidator.js) */
const OTP_LENGTH = env.otp.length || 6;
const OTP_REGEX = new RegExp(`^[0-9]{${OTP_LENGTH}}$`);

const sellerPasswordResetVerifyOtpValidator = [
    body("resetId")
        .exists({ checkFalsy: true })
        .withMessage("Reset ID is required.")
        .bail()
        .trim()
        .isInt({ min: 1 })
        .withMessage("Reset ID must be a positive integer.")
        .bail()
        .toInt(),

    body("otp")
        .exists({ checkFalsy: true })
        .withMessage("OTP is required.")
        .bail()
        .isString()
        .withMessage("OTP must be a string.")
        .bail()
        .trim()
        .notEmpty()
        .withMessage("OTP is required.")
        .bail()
        .matches(OTP_REGEX)
        .withMessage(`OTP must contain exactly ${OTP_LENGTH} digits.`),
];

module.exports = sellerPasswordResetVerifyOtpValidator;
module.exports.OTP_LENGTH = OTP_LENGTH;