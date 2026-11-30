"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER PASSWORD RESET — REQUEST VALIDATOR
   FILE: src/validators/seller/sellerPasswordResetRequestValidator.js
========================================================= */

const { body } = require("express-validator");

const ALLOWED_RESET_CHANNELS = ["email", "telegram"];

/**
 * Request is identified by EITHER email (public) OR sellerId (auth'd).
 * For the public flow we only require email + channel.
 * Never leak which identifier is wrong — controller returns a generic 200.
 */
const sellerPasswordResetRequestValidator = [
    body("email")
        .if((value, { req }) => {
            // If sellerId is not supplied, email is required.
            const sellerId = req.body?.sellerId;
            return sellerId === undefined || sellerId === null || String(sellerId).trim() === "";
        })
        .exists({ checkFalsy: true })
        .withMessage("Email is required.")
        .bail()
        .isString()
        .withMessage("Email must be a string.")
        .bail()
        .trim()
        .notEmpty()
        .withMessage("Email is required.")
        .bail()
        .isLength({ min: 5, max: 254 })
        .withMessage("Email must be between 5 and 254 characters.")
        .bail()
        .isEmail()
        .withMessage("Please enter a valid email address.")
        .normalizeEmail(),

    body("sellerId")
        .optional({ nullable: true, checkFalsy: true })
        .trim()
        .isInt({ min: 1 })
        .withMessage("Seller ID must be a positive integer.")
        .bail()
        .toInt(),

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

module.exports = sellerPasswordResetRequestValidator;
module.exports.ALLOWED_RESET_CHANNELS = ALLOWED_RESET_CHANNELS;