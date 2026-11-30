"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER OTP VALIDATORS
   FILE: src/validators/seller/sellerOtpValidator.js
========================================================= */

const { body } = require("express-validator");
const env = require("../../config/env");

const allowedVerificationMethods = ["email", "telegram", "sms"];

/** ✅ FIX: Dynamic OTP length */
const OTP_LENGTH = env.otp.length || 6;
const OTP_REGEX = new RegExp(`^[0-9]{${OTP_LENGTH}}$`);

/**
 * ✅ FIX: Normalize Indian phone accepting +91 / 91 / 0091.
 * Strips the country code BEFORE validating against the 10-digit pattern.
 */
const normalizeIndianPhone = (value) => {
    let digits = String(value || "").replace(/\D/g, "");
    if (digits.startsWith("0091")) digits = digits.substring(4);
    if (digits.length === 12 && digits.startsWith("91")) {
        const mobile = digits.substring(2);
        if (/^[6-9]\d{9}$/.test(mobile)) digits = mobile;
    }
    return digits;
};

const sellerSendOtpValidator = [
    body("firstName")
        .exists().withMessage("First name is required.").bail()
        .isString().withMessage("First name must be a string.").bail()
        .trim().notEmpty().withMessage("First name is required.").bail()
        .isLength({ min: 2, max: 50 }).withMessage("First name must be between 2 and 50 characters.").bail()
        .matches(/^[A-Za-z\s]+$/).withMessage("First name can contain only letters and spaces."),

    body("lastName")
        .exists().withMessage("Last name is required.").bail()
        .isString().withMessage("Last name must be a string.").bail()
        .trim().notEmpty().withMessage("Last name is required.").bail()
        .isLength({ min: 2, max: 50 }).withMessage("Last name must be between 2 and 50 characters.").bail()
        .matches(/^[A-Za-z\s]+$/).withMessage("Last name can contain only letters and spaces."),

    body("storeName")
        .exists().withMessage("Store name is required.").bail()
        .isString().withMessage("Store name must be a string.").bail()
        .trim().notEmpty().withMessage("Store name is required.").bail()
        .isLength({ min: 2, max: 100 }).withMessage("Store name must be between 2 and 100 characters.").bail()
        .customSanitizer((value) => String(value).trim().replace(/\s+/g, " ")),

    body("email")
        .exists().withMessage("Email is required.").bail()
        .isString().withMessage("Email must be a string.").bail()
        .trim().notEmpty().withMessage("Email is required.").bail()
        .isLength({ min: 5, max: 254 }).withMessage("Email must be between 5 and 254 characters.").bail()
        .isEmail().withMessage("Please enter a valid email address.")
        .normalizeEmail(),

    body("phone")
        .exists().withMessage("Phone number is required.").bail()
        .isString().withMessage("Phone number must be a string.").bail()
        .trim().notEmpty().withMessage("Phone number is required.").bail()
        /* ✅ FIX: Normalize country code BEFORE validating */
        .customSanitizer(normalizeIndianPhone)
        .matches(/^[6-9][0-9]{9}$/).withMessage("Please enter a valid Indian mobile number."),

    body("verificationMethod")
        .exists().withMessage("Verification method is required.").bail()
        .isString().withMessage("Verification method must be a string.").bail()
        .trim().notEmpty().withMessage("Verification method is required.").bail()
        .toLowerCase()
        .isIn(allowedVerificationMethods)
        .withMessage("Verification method must be email, sms, or telegram."),

    body("telegramChatId")
        .optional({ nullable: true, checkFalsy: true })
        .isString().withMessage("Telegram chat ID must be a string.").bail()
        .trim()
        .custom((value, { req }) => {
            const method = String(req.body.verificationMethod || "").trim().toLowerCase();
            if (method === "email" || method === "sms") return true;
            if (method === "telegram") {
                if (!value) throw new Error("Telegram chat ID is required for Telegram verification.");
                if (!/^-?[0-9]+$/.test(value)) throw new Error("Invalid Telegram chat ID.");
                return true;
            }
            return true;
        }),

    body("password")
        .exists().withMessage("Password is required.").bail()
        .isString().withMessage("Password must be a string.").bail()
        .notEmpty().withMessage("Password is required.").bail()
        .isLength({ min: 8, max: 128 }).withMessage("Password must be between 8 and 128 characters.").bail()
        .matches(/[A-Z]/).withMessage("Password must contain at least one uppercase letter.").bail()
        .matches(/[a-z]/).withMessage("Password must contain at least one lowercase letter.").bail()
        .matches(/[0-9]/).withMessage("Password must contain at least one number.").bail()
        .matches(/[^A-Za-z0-9]/).withMessage("Password must contain at least one special character."),

    body("confirmPassword")
        .exists().withMessage("Confirm password is required.").bail()
        .isString().withMessage("Confirm password must be a string.").bail()
        .notEmpty().withMessage("Confirm password is required.").bail()
        .custom((value, { req }) => {
            if (value !== req.body.password) throw new Error("Passwords do not match.");
            return true;
        }),
];

const sellerVerifyOtpValidator = [
    body("email")
        .exists().withMessage("Email is required.").bail()
        .isString().withMessage("Email must be a string.").bail()
        .trim().notEmpty().withMessage("Email is required.").bail()
        .isLength({ min: 5, max: 254 }).withMessage("Email must be between 5 and 254 characters.").bail()
        .isEmail().withMessage("Please enter a valid email address.")
        .normalizeEmail(),

    body("phone")
        .exists().withMessage("Phone number is required.").bail()
        .isString().withMessage("Phone number must be a string.").bail()
        .trim().notEmpty().withMessage("Phone number is required.").bail()
        /* ✅ FIX: Normalize country code BEFORE validating */
        .customSanitizer(normalizeIndianPhone)
        .matches(/^[6-9][0-9]{9}$/).withMessage("Please enter a valid Indian mobile number."),

    /* ✅ FIX: Dynamic OTP length */
    body("otp")
        .exists().withMessage("OTP is required.").bail()
        .isString().withMessage("OTP must be a string.").bail()
        .trim().notEmpty().withMessage("OTP is required.").bail()
        .matches(OTP_REGEX)
        .withMessage(`OTP must contain exactly ${OTP_LENGTH} digits.`),

    body("verificationMethod")
        .exists().withMessage("Verification method is required.").bail()
        .isString().withMessage("Verification method must be a string.").bail()
        .trim().notEmpty().withMessage("Verification method is required.").bail()
        .toLowerCase()
        .isIn(allowedVerificationMethods)
        .withMessage("Verification method must be email, sms, or telegram."),

    body("telegramChatId")
        .optional({ nullable: true, checkFalsy: true })
        .isString().withMessage("Telegram chat ID must be a string.").bail()
        .trim()
        .custom((value, { req }) => {
            const method = String(req.body.verificationMethod || "").trim().toLowerCase();
            if (method === "email" || method === "sms") return true;
            if (method === "telegram") {
                if (!value) throw new Error("Telegram chat ID is required for Telegram verification.");
                if (!/^-?[0-9]+$/.test(value)) throw new Error("Invalid Telegram chat ID.");
                return true;
            }
            return true;
        }),
];

const sellerFirebasePhoneVerifyValidator = [
    body("registrationId")
        .exists().withMessage("Registration ID is required.").bail()
        .isString().withMessage("Registration ID must be a string.").bail()
        .trim().notEmpty().withMessage("Registration ID is required.").bail()
        .isLength({ min: 1, max: 100 }).withMessage("Invalid registration ID."),

    body("firebaseIdToken")
        .exists().withMessage("Firebase ID token is required.").bail()
        .isString().withMessage("Firebase ID token must be a string.").bail()
        .trim().notEmpty().withMessage("Firebase ID token is required.").bail()
        .isLength({ min: 100, max: 10000 }).withMessage("Invalid Firebase ID token."),
];

module.exports = {
    sellerSendOtpValidator,
    sellerVerifyOtpValidator,
    sellerFirebasePhoneVerifyValidator,
    allowedVerificationMethods,
};