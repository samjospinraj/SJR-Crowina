"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER PASSWORD RESET — CONFIRM (SET NEW PASSWORD) VALIDATOR
   FILE: src/validators/seller/sellerPasswordResetConfirmValidator.js
========================================================= */

const { body } = require("express-validator");
const env = require("../../config/env");

/** ✅ Dynamic OTP length (matches sellerOtpValidator.js) */
const OTP_LENGTH = env.otp.length || 6;
const OTP_REGEX = new RegExp(`^[0-9]{${OTP_LENGTH}}$`);

const TOKEN_MIN_LENGTH = 32;
const TOKEN_MAX_LENGTH = 128;
const TOKEN_REGEX = /^[A-Za-z0-9_-]+$/;

/**
 * Two authentication paths are permitted:
 *   1. Link flow     → token           + newPassword (+ confirmPassword)
 *   2. Telegram flow → resetId + otp   + newPassword (+ confirmPassword)
 *
 * We require at least one of {token} or {resetId + otp} to be present.
 * We deliberately DO NOT reject when BOTH are present — the service
 * prefers token, and if token fails but resetId+otp succeed it falls
 * through. That mirrors the browser behaviour when a user pastes a
 * link into a tab that already has the OTP form open.
 */
const sellerPasswordResetConfirmValidator = [
    /* ── Path 1: token ── */
    body("token")
        .optional({ nullable: true, checkFalsy: true })
        .isString()
        .withMessage("Reset token must be a string.")
        .bail()
        .trim()
        .isLength({ min: TOKEN_MIN_LENGTH, max: TOKEN_MAX_LENGTH })
        .withMessage(`Reset token must be between ${TOKEN_MIN_LENGTH} and ${TOKEN_MAX_LENGTH} characters.`)
        .bail()
        .matches(TOKEN_REGEX)
        .withMessage("Reset token contains invalid characters."),

    /* ── Path 2: resetId ── */
    body("resetId")
        .optional({ nullable: true, checkFalsy: true })
        .trim()
        .isInt({ min: 1 })
        .withMessage("Reset ID must be a positive integer.")
        .bail()
        .toInt(),

    /* ── Path 2: otp ── */
    body("otp")
        .optional({ nullable: true, checkFalsy: true })
        .isString()
        .withMessage("OTP must be a string.")
        .bail()
        .trim()
        .matches(OTP_REGEX)
        .withMessage(`OTP must contain exactly ${OTP_LENGTH} digits.`),

    /* ── At least one path must be complete ── */
    body("token")
        .custom((value, { req }) => {
            const token = String(value || "").trim();
            const resetId = req.body?.resetId;
            const otp = String(req.body?.otp || "").trim();

            const hasToken = Boolean(token);
            const hasResetIdOtp = Boolean(resetId) && Boolean(otp);

            if (!hasToken && !hasResetIdOtp) {
                throw new Error(
                    "Provide either a reset token, or resetId + OTP to reset the password."
                );
            }
            return true;
        }),

    /* ── newPassword: mirrors sellerOtpValidator password rules ── */
    body("newPassword")
        .exists({ checkFalsy: true })
        .withMessage("New password is required.")
        .bail()
        .isString()
        .withMessage("New password must be a string.")
        .bail()
        .isLength({ min: 8, max: 128 })
        .withMessage("New password must be between 8 and 128 characters.")
        .bail()
        .matches(/[A-Z]/)
        .withMessage("New password must contain at least one uppercase letter.")
        .bail()
        .matches(/[a-z]/)
        .withMessage("New password must contain at least one lowercase letter.")
        .bail()
        .matches(/[0-9]/)
        .withMessage("New password must contain at least one number.")
        .bail()
        .matches(/[^A-Za-z0-9]/)
        .withMessage("New password must contain at least one special character."),

    /* ── confirmPassword (optional but enforced when present) ── */
    body("confirmPassword")
        .optional({ nullable: true, checkFalsy: true })
        .isString()
        .withMessage("Confirm password must be a string.")
        .bail()
        .custom((value, { req }) => {
            if (value !== undefined && value !== null && String(value) !== "") {
                if (String(value) !== String(req.body?.newPassword || "")) {
                    throw new Error("Passwords do not match.");
                }
            }
            return true;
        }),
];

module.exports = sellerPasswordResetConfirmValidator;
module.exports.OTP_LENGTH = OTP_LENGTH;
module.exports.TOKEN_MIN_LENGTH = TOKEN_MIN_LENGTH;
module.exports.TOKEN_MAX_LENGTH = TOKEN_MAX_LENGTH;