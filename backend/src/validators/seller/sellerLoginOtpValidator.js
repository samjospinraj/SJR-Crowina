"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER LOGIN OTP VALIDATOR
   FILE: src/validators/seller/SellerLoginOtpValidator.js
========================================================= */

const { body } = require("express-validator");
const env = require("../../config/env");

const ALLOWED_VERIFICATION_METHODS = ["email", "sms", "telegram"];

/** ✅ FIX: Dynamic OTP length */
const OTP_LENGTH = env.otp.length || 6;
const OTP_REGEX = new RegExp(`^\\d{${OTP_LENGTH}}$`);

const sellerLoginOtpValidator = [
    body("sellerId")
        .trim()
        .notEmpty()
        .withMessage("Seller ID is required.")
        .bail()
        .isInt({ min: 1 })
        .withMessage("Seller ID must be a positive integer.")
        .bail()
        .toInt(),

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
        .withMessage("Please provide a valid email address.")
        .normalizeEmail(),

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

    body("otp")
        .if((value, { req }) =>
            String(req.body?.verificationMethod || "").trim().toLowerCase() !== "sms"
        )
        .trim()
        .notEmpty()
        .withMessage("OTP is required for email or telegram verification.")
        .bail()
        /* ✅ FIX: Dynamic OTP length */
        .matches(OTP_REGEX)
        .withMessage(`OTP must be exactly ${OTP_LENGTH} digits.`),

    body("firebaseIdToken")
        .if((value, { req }) =>
            String(req.body?.verificationMethod || "").trim().toLowerCase() === "sms"
        )
        .notEmpty()
        .withMessage("Firebase ID token is required for SMS verification.")
        .bail()
        .isString()
        .withMessage("Firebase ID token must be a string.")
        .bail()
        .trim()
        .notEmpty()
        .withMessage("Firebase ID token cannot be empty."),
];

module.exports = sellerLoginOtpValidator;