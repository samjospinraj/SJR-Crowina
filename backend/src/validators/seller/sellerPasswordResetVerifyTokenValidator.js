"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER PASSWORD RESET — VERIFY TOKEN VALIDATOR
   FILE: src/validators/seller/sellerPasswordResetVerifyTokenValidator.js
========================================================= */

const { query } = require("express-validator");

/**
 * Tokens are base64url (A-Z a-z 0-9 - _) and 43 chars for 32 bytes
 * of entropy. We accept 32–128 to stay flexible if we ever increase
 * entropy while keeping the DB column at 255 for the SHA-256 hash.
 */
const TOKEN_MIN_LENGTH = 32;
const TOKEN_MAX_LENGTH = 128;
const TOKEN_REGEX = /^[A-Za-z0-9_-]+$/;

const sellerPasswordResetVerifyTokenValidator = [
    query("token")
        .exists({ checkFalsy: true })
        .withMessage("Reset token is required.")
        .bail()
        .isString()
        .withMessage("Reset token must be a string.")
        .bail()
        .trim()
        .notEmpty()
        .withMessage("Reset token is required.")
        .bail()
        .isLength({ min: TOKEN_MIN_LENGTH, max: TOKEN_MAX_LENGTH })
        .withMessage(`Reset token must be between ${TOKEN_MIN_LENGTH} and ${TOKEN_MAX_LENGTH} characters.`)
        .bail()
        .matches(TOKEN_REGEX)
        .withMessage("Reset token contains invalid characters."),
];

module.exports = sellerPasswordResetVerifyTokenValidator;
module.exports.TOKEN_MIN_LENGTH = TOKEN_MIN_LENGTH;
module.exports.TOKEN_MAX_LENGTH = TOKEN_MAX_LENGTH;