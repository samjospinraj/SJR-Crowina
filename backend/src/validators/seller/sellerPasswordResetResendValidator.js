"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER PASSWORD RESET — RESEND VALIDATOR
   FILE: src/validators/seller/sellerPasswordResetResendValidator.js
========================================================= */

const { body } = require("express-validator");

const ALLOWED_RESET_CHANNELS = ["email", "telegram"];

/**
 * Resend accepts EITHER resetId OR email — never both required.
 * If channel omitted, the service keeps the original row's channel.
 */
const sellerPasswordResetResendValidator = [
    body("resetId")
        .optional({ nullable: true, checkFalsy: true })
        .trim()
        .isInt({ min: 1 })
        .withMessage("Reset ID must be a positive integer.")
        .bail()
        .toInt(),

    body("email")
        .if((value, { req }) => {
            const resetId = req.body?.resetId;
            return resetId === undefined || resetId === null || String(resetId).trim() === "";
        })
        .exists({ checkFalsy: true })
        .withMessage("Reset ID or email is required.")
        .bail()
        .isString()
        .withMessage("Email must be a string.")
        .bail()
        .trim()
        .notEmpty()
        .withMessage("Reset ID or email is required.")
        .bail()
        .isLength({ min: 5, max: 254 })
        .withMessage("Email must be between 5 and 254 characters.")
        .bail()
        .isEmail()
        .withMessage("Please enter a valid email address.")
        .normalizeEmail(),

    body("channel")
        .optional({ nullable: true, checkFalsy: true })
        .isString()
        .withMessage("Channel must be a string.")
        .bail()
        .trim()
        .toLowerCase()
        .isIn(ALLOWED_RESET_CHANNELS)
        .withMessage("Channel must be email or telegram."),
];

module.exports = sellerPasswordResetResendValidator;
module.exports.ALLOWED_RESET_CHANNELS = ALLOWED_RESET_CHANNELS;