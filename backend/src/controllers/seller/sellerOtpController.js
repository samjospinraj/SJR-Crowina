"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER OTP CONTROLLER

   FILE:
   src/controllers/seller/sellerOtpController.js

   SUPPORTED:
   ---------------------------------------------------------
   • Email OTP
   • Firebase Phone OTP (frontend Firebase SDK, backend token verify)
   • Telegram OTP

   IMPORTANT:
   ---------------------------------------------------------
   Firebase SMS OTP is verified ONLY on the frontend by the
   Firebase Phone Auth SDK. The backend receives ONLY:
     • Firebase ID Token
   and verifies it, the sign_in_provider, and the phone match.
   The backend NEVER receives the SMS OTP itself.

   FINAL FLOW:
   ---------------------------------------------------------
   EMAIL:
     send-otp → email OTP → verify-otp → otpVerified → /register

   TELEGRAM:
     send-otp → telegramLink → /start TOKEN → chat linked
       → telegram OTP → verify-otp → otpVerified → /register

   FIREBASE SMS:
     send-otp → registration created
       → frontend Firebase Phone Auth
       → Firebase SMS OTP + verify on client
       → Firebase ID Token → verify-firebase-phone
       → backend verifies token + provider + phone
       → otpVerified → /register
========================================================= */

/* =========================================================
   MODELS
========================================================= */

const {
    Seller,
    SellerRegistration,
    SellerOtp,
} = require("../../models");

/* =========================================================
   OTP SERVICES
========================================================= */

const {
    sendOtp,
    verifyOtp,
    resendOtp,
} = require("../../services/seller/sellerOtpService");

/* =========================================================
   FIREBASE SERVICE
========================================================= */

const {
    verifyFirebaseIdToken,
    getFirebasePhoneNumber,
    verifyFirebasePhone,
} = require("../../services/seller/firebaseService");

/* =========================================================
   CONFIG
========================================================= */

const env = require("../../config/env");

const otpCfg = env.otp || {};

const OTP_EXPIRY_MINUTES =
    Number(otpCfg.expiryMinutes ?? process.env.OTP_EXPIRY_MINUTES) || 10;

const OTP_RESEND_SECONDS =
    Number(otpCfg.resendSeconds ?? process.env.OTP_RESEND_SECONDS) || 60;

const OTP_MAX_ATTEMPTS =
    Number(otpCfg.maxAttempts ?? process.env.OTP_MAX_ATTEMPTS) || 5;

const OTP_LOCK_MINUTES =
    Number(otpCfg.lockMinutes ?? process.env.OTP_LOCK_MINUTES) || 5;

const OTP_LENGTH =
    Number(otpCfg.length ?? process.env.OTP_LENGTH) || 6;

/** ✅ FIX: dynamic OTP regex (non-global so .test is stable) */
const OTP_REGEX = new RegExp(`^[0-9]{${OTP_LENGTH}}$`);

/* =========================================================
   DEBUG LOGGING
========================================================= */

const DEBUG_OTP =
    String(process.env.DEBUG_OTP || "").toLowerCase() === "true" ||
    String(process.env.DEBUG_OTP || "") === "1";

const LOG_PREFIX = "[sellerOtpController]";

function logStep(step, data) {
    if (!DEBUG_OTP) return;
    if (data === undefined) console.log(`${LOG_PREFIX} ▶ ${step}`);
    else console.log(`${LOG_PREFIX} ▶ ${step}`, data);
}

function logError(step, error) {
    console.error(`${LOG_PREFIX} ✖ ${step}`, {
        message: error?.message,
        code: error?.code,
        statusCode: error?.statusCode,
        stack: error?.stack,
    });
}

function maskEmail(email) {
    const v = String(email ?? "").trim();
    const at = v.indexOf("@");
    if (at <= 1) return v ? "***" : "";
    return `${v.slice(0, 2)}***${v.slice(at)}`;
}

function maskPhone(phone) {
    const d = String(phone ?? "").replace(/\D/g, "");
    if (d.length <= 4) return "***";
    return `***${d.slice(-4)}`;
}

/* =========================================================
   SUPPORTED VERIFICATION METHODS
========================================================= */

const SUPPORTED_VERIFICATION_METHODS = ["email", "sms", "telegram"];

/* =========================================================
   FIELD LIMITS
========================================================= */

const FIELD_LIMITS = {
    firstName: { min: 2, max: 50 },
    lastName: { min: 2, max: 50 },
    storeName: { min: 2, max: 100 },
    email: { min: 5, max: 254 },
    phone: { exact: 10 },
    password: { min: 8, max: 128 },
    confirmPassword: { min: 8, max: 128 },
    otp: { exact: OTP_LENGTH },
};

/* =========================================================
   SESSION SAVE
========================================================= */

const saveSession = async (req) =>
    new Promise((resolve, reject) => {
        if (!req.session) return reject(new Error("Session is not configured."));
        req.session.save((error) => (error ? reject(error) : resolve()));
    });

/* =========================================================
   NORMALIZERS
========================================================= */

const normalizeString = (value) => String(value ?? "").trim();
const normalizeEmail = (value) => normalizeString(value).toLowerCase();
const normalizePhone = (value) => String(value ?? "").replace(/\D/g, "");

/* =========================================================
   FIREBASE E.164 PHONE
========================================================= */

const toFirebaseIndianPhone = (value) => {
    const phone = normalizePhone(value);
    if (!/^[6-9][0-9]{9}$/.test(phone)) return null;
    return `+91${phone}`;
};

/* =========================================================
   NORMALIZE FIREBASE PHONE FOR COMPARISON
========================================================= */

const normalizeFirebasePhoneForComparison = (value) => {
    const digits = normalizePhone(value);
    if (/^91[6-9][0-9]{9}$/.test(digits)) return digits.substring(2);
    if (/^[6-9][0-9]{9}$/.test(digits)) return digits;
    return "";
};

/* =========================================================
   NORMALIZE TELEGRAM CHAT ID
========================================================= */

const normalizeTelegramChatId = (value) => {
    if (value === null || value === undefined) return null;
    const normalized = String(value).trim();
    return normalized || null;
};

const isValidTelegramChatId = (value) => {
    if (!value) return false;
    return /^-?[0-9]+$/.test(String(value));
};

/* =========================================================
   VALIDATORS
========================================================= */

const isValidRegistrationId = (value) => {
    const normalized = String(value ?? "").trim();
    if (!/^[0-9]+$/.test(normalized)) return false;
    const number = Number(normalized);
    return Number.isSafeInteger(number) && number > 0;
};

const isValidEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
const isValidIndianPhone = (phone) => /^[6-9][0-9]{9}$/.test(phone);

/* =========================================================
   VALID PASSWORD
========================================================= */

const validatePassword = (password) => {
    if (!password) {
        return { valid: false, code: "PASSWORD_REQUIRED", message: "Password is required." };
    }
    if (password.length < FIELD_LIMITS.password.min) {
        return {
            valid: false,
            code: "PASSWORD_TOO_SHORT",
            message: `Password must contain at least ${FIELD_LIMITS.password.min} characters.`,
        };
    }
    if (password.length > FIELD_LIMITS.password.max) {
        return {
            valid: false,
            code: "PASSWORD_TOO_LONG",
            message: `Password cannot exceed ${FIELD_LIMITS.password.max} characters.`,
        };
    }
    if (!/[A-Z]/.test(password)) {
        return {
            valid: false,
            code: "PASSWORD_UPPERCASE_REQUIRED",
            message: "Password must contain at least one uppercase letter.",
        };
    }
    if (!/[a-z]/.test(password)) {
        return {
            valid: false,
            code: "PASSWORD_LOWERCASE_REQUIRED",
            message: "Password must contain at least one lowercase letter.",
        };
    }
    if (!/[0-9]/.test(password)) {
        return {
            valid: false,
            code: "PASSWORD_NUMBER_REQUIRED",
            message: "Password must contain at least one number.",
        };
    }
    if (!/[^A-Za-z0-9]/.test(password)) {
        return {
            valid: false,
            code: "PASSWORD_SPECIAL_REQUIRED",
            message: "Password must contain at least one special character.",
        };
    }
    return { valid: true };
};

/* =========================================================
   REQUIRED TEXT VALIDATION
========================================================= */

const validateRequiredText = (value, field, label, min, max) => {
    if (!value) {
        return {
            valid: false,
            code: `${field.toUpperCase()}_REQUIRED`,
            field,
            message: `${label} is required.`,
        };
    }
    if (value.length < min) {
        return {
            valid: false,
            code: `${field.toUpperCase()}_TOO_SHORT`,
            field,
            message: `${label} must contain at least ${min} characters.`,
        };
    }
    if (value.length > max) {
        return {
            valid: false,
            code: `${field.toUpperCase()}_TOO_LONG`,
            field,
            message: `${label} cannot exceed ${max} characters.`,
        };
    }
    return { valid: true };
};

/* =========================================================
   BUILD REGISTRATION SESSION
========================================================= */

const buildRegistrationSession = ({
    registrationId,
    firstName,
    lastName,
    storeName,
    email,
    phone,
    verificationMethod,
    telegramLinked = false,
    telegramChatId = null,
    otpVerified = false,
    otpVerifiedAt = null,
    otpAttempts = 0,
    otpLockedUntil = null,
    otpSentAt = null,
    otpExpiresAt = null,
    resendAllowedAt = null,
    firebasePhoneAuth = false,
    firebaseUid = null,
    firebasePhone = null,
    firebaseVerified = false,
}) => ({
    registrationId: Number(registrationId),
    firstName,
    lastName,
    storeName,
    email,
    phone,
    verificationMethod,
    telegramLinked,
    telegramChatId,
    otpVerified,
    otpVerifiedAt,
    otpAttempts,
    otpLockedUntil,
    otpSentAt,
    otpExpiresAt,
    resendAllowedAt,
    maxAttempts: OTP_MAX_ATTEMPTS,
    lockMinutes: OTP_LOCK_MINUTES,
    firebasePhoneAuth,
    firebaseUid,
    firebasePhone,
    firebaseVerified,
});

/* =========================================================
   SEND SELLER OTP
========================================================= */

const sendSellerOtp = async (req, res, next) => {
    try {
        logStep("sendSellerOtp — start", {
            email: maskEmail(req.body?.email),
            phone: maskPhone(req.body?.phone),
            verificationMethod: req.body?.verificationMethod,
        });

        if (!req.session) {
            return res.status(500).json({
                success: false,
                code: "SESSION_NOT_CONFIGURED",
                message: "Session is not configured.",
            });
        }

        const {
            firstName,
            lastName,
            storeName,
            email,
            phone,
            verificationMethod,
            password,
            confirmPassword,
        } = req.body || {};

        const normalizedFirstName = normalizeString(firstName);
        const normalizedLastName = normalizeString(lastName);
        const normalizedStoreName = normalizeString(storeName);
        const normalizedEmail = normalizeEmail(email);
        const normalizedPhone = normalizePhone(phone);
        const normalizedVerificationMethod = normalizeString(verificationMethod).toLowerCase();

        /* Password must NOT be trimmed. */
        const normalizedPassword = String(password ?? "");
        const normalizedConfirmPassword = String(confirmPassword ?? "");

        /* ---------------- BASIC VALIDATION ---------------- */

        let validation;

        validation = validateRequiredText(
            normalizedFirstName,
            "firstName",
            "First name",
            FIELD_LIMITS.firstName.min,
            FIELD_LIMITS.firstName.max
        );
        if (!validation.valid) return res.status(400).json({ success: false, ...validation });

        validation = validateRequiredText(
            normalizedLastName,
            "lastName",
            "Last name",
            FIELD_LIMITS.lastName.min,
            FIELD_LIMITS.lastName.max
        );
        if (!validation.valid) return res.status(400).json({ success: false, ...validation });

        validation = validateRequiredText(
            normalizedStoreName,
            "storeName",
            "Store name",
            FIELD_LIMITS.storeName.min,
            FIELD_LIMITS.storeName.max
        );
        if (!validation.valid) return res.status(400).json({ success: false, ...validation });

        /* ---------------- EMAIL ---------------- */

        if (!normalizedEmail) {
            return res.status(400).json({
                success: false,
                code: "EMAIL_REQUIRED",
                field: "email",
                message: "Email is required.",
            });
        }

        if (normalizedEmail.length < FIELD_LIMITS.email.min) {
            return res.status(400).json({
                success: false,
                code: "EMAIL_TOO_SHORT",
                field: "email",
                message: "Email address is too short.",
            });
        }

        if (normalizedEmail.length > FIELD_LIMITS.email.max) {
            return res.status(400).json({
                success: false,
                code: "EMAIL_TOO_LONG",
                field: "email",
                message: "Email address is too long.",
            });
        }

        if (!isValidEmail(normalizedEmail)) {
            return res.status(400).json({
                success: false,
                code: "INVALID_EMAIL",
                field: "email",
                message: "Invalid email address.",
            });
        }

        /* ---------------- PHONE ---------------- */

        if (!normalizedPhone) {
            return res.status(400).json({
                success: false,
                code: "PHONE_REQUIRED",
                field: "phone",
                message: "Phone number is required.",
            });
        }

        if (normalizedPhone.length !== FIELD_LIMITS.phone.exact) {
            return res.status(400).json({
                success: false,
                code: "INVALID_PHONE_LENGTH",
                field: "phone",
                message: "Phone number must contain exactly 10 digits.",
            });
        }

        if (!isValidIndianPhone(normalizedPhone)) {
            return res.status(400).json({
                success: false,
                code: "INVALID_PHONE",
                field: "phone",
                message: "Invalid Indian mobile number.",
            });
        }

        /* ---------------- VERIFICATION METHOD ---------------- */

        if (!SUPPORTED_VERIFICATION_METHODS.includes(normalizedVerificationMethod)) {
            return res.status(400).json({
                success: false,
                code: "INVALID_VERIFICATION_METHOD",
                field: "verificationMethod",
                message: "Only email, SMS, and Telegram verification are supported.",
                allowedMethods: SUPPORTED_VERIFICATION_METHODS,
            });
        }

        /* ---------------- PASSWORD ---------------- */

        const passwordValidation = validatePassword(normalizedPassword);
        if (!passwordValidation.valid) {
            return res.status(400).json({
                success: false,
                code: passwordValidation.code,
                field: "password",
                message: passwordValidation.message,
            });
        }

        /* ---------------- CONFIRM PASSWORD ---------------- */

        if (!normalizedConfirmPassword) {
            return res.status(400).json({
                success: false,
                code: "CONFIRM_PASSWORD_REQUIRED",
                field: "confirmPassword",
                message: "Confirm password is required.",
            });
        }

        if (normalizedConfirmPassword.length < FIELD_LIMITS.confirmPassword.min) {
            return res.status(400).json({
                success: false,
                code: "CONFIRM_PASSWORD_TOO_SHORT",
                field: "confirmPassword",
                message: "Confirm password is too short.",
            });
        }

        if (normalizedConfirmPassword.length > FIELD_LIMITS.confirmPassword.max) {
            return res.status(400).json({
                success: false,
                code: "CONFIRM_PASSWORD_TOO_LONG",
                field: "confirmPassword",
                message: "Confirm password is too long.",
            });
        }

        if (normalizedPassword !== normalizedConfirmPassword) {
            return res.status(400).json({
                success: false,
                code: "PASSWORD_MISMATCH",
                field: "confirmPassword",
                message: "Passwords do not match.",
            });
        }

        /* ---------------- EXISTING SELLER — EMAIL / PHONE / STORE ---------------- */

        logStep("checking existing sellers by email/phone/store");

        const existingSellerByEmail = await Seller.findOne({
            where: { email: normalizedEmail },
        });

        if (existingSellerByEmail) {
            return res.status(409).json({
                success: false,
                code: "SELLER_EMAIL_EXISTS",
                field: "email",
                message: "A seller account already exists with this email.",
            });
        }

        const existingSellerByPhone = await Seller.findOne({
            where: { phone: normalizedPhone },
        });

        if (existingSellerByPhone) {
            return res.status(409).json({
                success: false,
                code: "SELLER_PHONE_EXISTS",
                field: "phone",
                message: "A seller account already exists with this mobile number.",
            });
        }

        const existingSellerByStoreName = await Seller.findOne({
            where: { storeName: normalizedStoreName },
        });

        if (existingSellerByStoreName) {
            return res.status(409).json({
                success: false,
                code: "SELLER_STORE_EXISTS",
                field: "storeName",
                message: "A seller account already exists with this store name.",
            });
        }

        /* ---------------- SESSION COOLDOWN ---------------- */

        const currentRegistration = req.session.sellerRegistration;
        const isFirebaseSms = normalizedVerificationMethod === "sms";

        logStep("session cooldown check", {
            hasCurrentRegistration: Boolean(currentRegistration),
            isFirebaseSms,
            currentEmail: maskEmail(currentRegistration?.email),
            hasOtpSentAt: Boolean(currentRegistration?.otpSentAt),
        });

        if (
            !isFirebaseSms &&
            currentRegistration &&
            normalizeEmail(currentRegistration.email) === normalizedEmail &&
            currentRegistration.otpSentAt
        ) {
            const previousOtpSentAt = new Date(currentRegistration.otpSentAt).getTime();

            if (!Number.isNaN(previousOtpSentAt)) {
                const secondsPassed = Math.floor((Date.now() - previousOtpSentAt) / 1000);

                if (secondsPassed < OTP_RESEND_SECONDS) {
                    const remainingSeconds = OTP_RESEND_SECONDS - secondsPassed;
                    return res.status(429).json({
                        success: false,
                        code: "OTP_COOLDOWN",
                        message: `Please wait ${remainingSeconds} seconds before requesting another OTP.`,
                        cooldownSeconds: remainingSeconds,
                    });
                }
            }
        }

        /* ---------------- FIREBASE PHONE ---------------- */

        const firebasePhone = isFirebaseSms
            ? toFirebaseIndianPhone(normalizedPhone)
            : null;

        if (isFirebaseSms && !firebasePhone) {
            return res.status(400).json({
                success: false,
                code: "INVALID_FIREBASE_PHONE",
                message: "Unable to create a valid Firebase phone number.",
            });
        }

        /* ---------------- CALL OTP SERVICE ---------------- */

        logStep("calling sendOtp service", {
            email: maskEmail(normalizedEmail),
            phone: maskPhone(normalizedPhone),
            verificationMethod: normalizedVerificationMethod,
        });

        const t0 = Date.now();
        const result = await sendOtp({
            firstName: normalizedFirstName,
            lastName: normalizedLastName,
            storeName: normalizedStoreName,
            email: normalizedEmail,
            phone: normalizedPhone,
            verificationMethod: normalizedVerificationMethod,
            password: normalizedPassword,
        });
        const elapsedMs = Date.now() - t0;

        logStep(`sendOtp service returned in ${elapsedMs}ms`, {
            registrationId: result?.registrationId,
            awaitingTelegramLink: result?.awaitingTelegramLink,
            deliveryMethod: result?.deliveryMethod,
            otpSent: result?.otpSent,
        });

        if (!result || !result.registrationId) {
            const error = new Error("OTP service returned an invalid registration.");
            error.code = "OTP_SERVICE_INVALID_RESPONSE";
            throw error;
        }

        const registrationId = Number(result.registrationId);

        if (!Number.isSafeInteger(registrationId) || registrationId <= 0) {
            const error = new Error("Invalid registration ID returned by OTP service.");
            error.code = "INVALID_REGISTRATION_RESULT";
            throw error;
        }

        /* ---------------- FIREBASE SMS ---------------- */

        if (isFirebaseSms) {
            req.session.sellerRegistration = buildRegistrationSession({
                registrationId,
                firstName: normalizedFirstName,
                lastName: normalizedLastName,
                storeName: normalizedStoreName,
                email: normalizedEmail,
                phone: normalizedPhone,
                verificationMethod: "sms",
                telegramLinked: false,
                telegramChatId: null,
                otpVerified: false,
                otpVerifiedAt: null,
                otpAttempts: 0,
                otpLockedUntil: null,
                /* backend did not send SMS */
                otpSentAt: null,
                otpExpiresAt: null,
                resendAllowedAt: null,
                firebasePhoneAuth: true,
                firebaseUid: null,
                firebasePhone,
                firebaseVerified: false,
            });

            await saveSession(req);

            console.log("==============================================");
            console.log("🔥 FIREBASE PHONE REGISTRATION CREATED");
            console.log("Registration ID:", registrationId);
            console.log("Backend SMS sent:", false);
            console.log("==============================================");

            return res.status(200).json({
                success: true,
                code: "FIREBASE_PHONE_REGISTRATION_CREATED",
                message:
                    "Registration created. Start Firebase Phone Authentication on the frontend.",
                verificationMethod: "sms",
                deliveryMethod: "firebase",
                firebasePhoneAuth: true,
                firebasePhoneNumber: firebasePhone,
                registrationId,
                otpSent: false,
                otpExpiresAt: null,
                resendAllowedAt: null,
                nextStep: "firebase_phone_verification",
            });
        }

        /* ---------------- TELEGRAM AWAITING START ---------------- */

        if (
            normalizedVerificationMethod === "telegram" &&
            result.awaitingTelegramLink === true
        ) {
            logStep("telegram awaiting link", {
                registrationId,
                telegramLink: result.telegramLink,
            });

            req.session.sellerRegistration = buildRegistrationSession({
                registrationId,
                firstName: normalizedFirstName,
                lastName: normalizedLastName,
                storeName: normalizedStoreName,
                email: normalizedEmail,
                phone: normalizedPhone,
                verificationMethod: "telegram",
                telegramLinked: false,
                telegramChatId: null,
                otpVerified: false,
                otpVerifiedAt: null,
                otpAttempts: 0,
                otpLockedUntil: null,
                otpSentAt: null,
                otpExpiresAt: null,
                resendAllowedAt: null,
                firebasePhoneAuth: false,
            });

            await saveSession(req);

            return res.status(200).json({
                success: true,
                message: "Open the Telegram link and press START to receive your OTP.",
                verificationMethod: "telegram",
                deliveryMethod: "telegram",
                registrationId,
                awaitingTelegramLink: true,
                telegramLink: result.telegramLink || null,
                telegramLinkExpiresAt: result.telegramLinkExpiresAt || null,
                telegramLinkExpiresInMinutes: result.telegramLinkExpiresInMinutes || null,
            });
        }

        /* ---------------- EMAIL / TELEGRAM OTP TIMES ---------------- */

        const otpSentAt = result.sentAt ? new Date(result.sentAt) : new Date();
        if (Number.isNaN(otpSentAt.getTime())) {
            const error = new Error("OTP service returned an invalid sent time.");
            error.code = "OTP_INVALID_SENT_TIME";
            throw error;
        }

        const otpExpiresAt = result.expiresAt
            ? new Date(result.expiresAt)
            : new Date(otpSentAt.getTime() + OTP_EXPIRY_MINUTES * 60 * 1000);
        if (Number.isNaN(otpExpiresAt.getTime())) {
            const error = new Error("OTP service returned an invalid expiry time.");
            error.code = "OTP_INVALID_EXPIRY";
            throw error;
        }

        const resendAllowedAt = result.resendAllowedAt
            ? new Date(result.resendAllowedAt)
            : new Date(otpSentAt.getTime() + OTP_RESEND_SECONDS * 1000);
        if (Number.isNaN(resendAllowedAt.getTime())) {
            const error = new Error("OTP service returned an invalid resend time.");
            error.code = "OTP_INVALID_RESEND_TIME";
            throw error;
        }

        /* ---------------- SAVE EMAIL / TELEGRAM SESSION ---------------- */

        req.session.sellerRegistration = buildRegistrationSession({
            registrationId,
            firstName: normalizedFirstName,
            lastName: normalizedLastName,
            storeName: normalizedStoreName,
            email: normalizedEmail,
            phone: normalizedPhone,
            verificationMethod: normalizedVerificationMethod,
            telegramLinked: false,
            telegramChatId: null,
            otpVerified: false,
            otpVerifiedAt: null,
            otpAttempts: 0,
            otpLockedUntil: null,
            otpSentAt: otpSentAt.toISOString(),
            otpExpiresAt: otpExpiresAt.toISOString(),
            resendAllowedAt: resendAllowedAt.toISOString(),
            firebasePhoneAuth: false,
            firebaseUid: null,
            firebasePhone: null,
            firebaseVerified: false,
        });

        await saveSession(req);

        let message = "OTP sent successfully.";
        if (normalizedVerificationMethod === "email") message = "OTP sent successfully through email.";
        if (normalizedVerificationMethod === "telegram") message = "OTP sent successfully through Telegram.";

        return res.status(200).json({
            success: true,
            message,
            verificationMethod: normalizedVerificationMethod,
            deliveryMethod: result.deliveryMethod || normalizedVerificationMethod,
            registrationId,
            otpSent: result.otpSent !== false,
            expiresInMinutes: result.expiresInMinutes || OTP_EXPIRY_MINUTES,
            otpExpiresAt: otpExpiresAt.toISOString(),
            resendCooldownSeconds: result.resendCooldownSeconds || OTP_RESEND_SECONDS,
            resendAllowedAt: resendAllowedAt.toISOString(),
            maxAttempts: result.maxAttempts || OTP_MAX_ATTEMPTS,
            lockMinutes: result.lockMinutes || OTP_LOCK_MINUTES,
        });
    } catch (error) {
        logError("sendSellerOtp threw", error);

        /* Map known error codes to specific HTTP responses */

        if (
            [
                "SELLER_EMAIL_EXISTS",
                "SELLER_PHONE_EXISTS",
                "SELLER_STORE_EXISTS",
                "PHONE_ALREADY_PENDING",
                "REGISTRATION_ALREADY_IN_PROGRESS",
            ].includes(error?.code)
        ) {
            return res.status(409).json({
                success: false,
                code: error.code,
                message: error.message,
            });
        }

        if (error?.code === "OTP_COOLDOWN") {
            return res.status(429).json({
                success: false,
                code: error.code,
                message: error.message,
                remainingSeconds: error.remainingSeconds || null,
            });
        }

        if (["EMAIL_OTP_SEND_FAILED", "EMAIL_SEND_FAILED"].includes(error?.code)) {
            return res.status(502).json({
                success: false,
                code: error.code,
                message: error.message || "Unable to send OTP through email.",
            });
        }

        if (
            [
                "TELEGRAM_OTP_SEND_FAILED",
                "TELEGRAM_SEND_FAILED",
                "TELEGRAM_CHAT_ID_REQUIRED",
                "INVALID_TELEGRAM_CHAT_ID",
                "TELEGRAM_BOT_NOT_CONFIGURED",
            ].includes(error?.code)
        ) {
            return res.status(error.statusCode || 502).json({
                success: false,
                code: error.code,
                message: error.message || "Unable to send OTP through Telegram.",
            });
        }

        if (
            ["OTP_SERVICE_INVALID_RESPONSE", "INVALID_REGISTRATION_RESULT"].includes(
                error?.code
            )
        ) {
            return res.status(500).json({
                success: false,
                code: error.code,
                message: "OTP service returned an invalid response. Please try again.",
            });
        }

        if (error?.code === "FIREBASE_NOT_CONFIGURED") {
            return res.status(503).json({
                success: false,
                code: error.code,
                message: error.message || "Firebase is not configured.",
            });
        }

        return next(error);
    }
};

/* =========================================================
   VERIFY SELLER OTP — EMAIL / TELEGRAM ONLY
   Firebase SMS uses /verify-firebase-phone
========================================================= */

const verifySellerOtp = async (req, res, next) => {
    try {
        logStep("verifySellerOtp — start", {
            email: maskEmail(req.body?.email),
            phone: maskPhone(req.body?.phone),
            verificationMethod: req.body?.verificationMethod,
            otpLength: req.body?.otp ? String(req.body.otp).length : 0,
        });

        if (!req.session) {
            return res.status(500).json({
                success: false,
                code: "SESSION_NOT_CONFIGURED",
                message: "Session is not configured.",
            });
        }

        const { email, phone, otp, verificationMethod } = req.body || {};

        const normalizedEmail = normalizeEmail(email);
        const normalizedPhone = normalizePhone(phone);
        const normalizedOtp = normalizeString(otp);
        const normalizedVerificationMethod = normalizeString(verificationMethod).toLowerCase();

        /* ---------------- SMS MUST USE FIREBASE ENDPOINT ---------------- */

        if (normalizedVerificationMethod === "sms") {
            return res.status(400).json({
                success: false,
                code: "USE_FIREBASE_PHONE_VERIFICATION",
                message: "Firebase SMS verification must use /verify-firebase-phone.",
                nextStep: "/api/seller/verify-firebase-phone",
            });
        }

        /* ---------------- SESSION ---------------- */

        const sessionRegistration = req.session.sellerRegistration;

        logStep("verifySellerOtp — session", {
            hasSession: Boolean(sessionRegistration),
            registrationId: sessionRegistration?.registrationId,
            verificationMethod: sessionRegistration?.verificationMethod,
            otpVerified: sessionRegistration?.otpVerified,
        });

        if (!sessionRegistration) {
            return res.status(403).json({
                success: false,
                code: "REGISTRATION_SESSION_EXPIRED",
                message: "Registration session expired. Please register again.",
            });
        }

        /* ✅ FIX: idempotent — if already verified, return success */
        if (sessionRegistration.otpVerified === true) {
            return res.status(200).json({
                success: true,
                message: "OTP has already been verified.",
                verificationMethod: normalizeString(
                    sessionRegistration.verificationMethod
                ).toLowerCase(),
                registrationId: Number(sessionRegistration.registrationId),
                otpVerified: true,
                alreadyVerified: true,
                nextStep: "/seller/register",
            });
        }

        /* ---------------- VALIDATION ---------------- */

        if (!isValidEmail(normalizedEmail)) {
            return res.status(400).json({
                success: false,
                code: "INVALID_EMAIL",
                message: "Please enter a valid email address.",
            });
        }

        if (!isValidIndianPhone(normalizedPhone)) {
            return res.status(400).json({
                success: false,
                code: "INVALID_PHONE",
                message: "Please enter a valid 10-digit Indian mobile number.",
            });
        }

        if (!["email", "telegram"].includes(normalizedVerificationMethod)) {
            return res.status(400).json({
                success: false,
                code: "INVALID_VERIFICATION_METHOD",
                message: "Only email or Telegram OTP can be verified through this endpoint.",
            });
        }

        /* ✅ FIX: use dynamic OTP_REGEX + message */
        if (!OTP_REGEX.test(normalizedOtp)) {
            return res.status(400).json({
                success: false,
                code: "INVALID_OTP_FORMAT",
                message: `OTP must contain exactly ${OTP_LENGTH} digits.`,
            });
        }

        /* ---------------- SESSION MATCH ---------------- */

        if (normalizeEmail(sessionRegistration.email) !== normalizedEmail) {
            return res.status(403).json({
                success: false,
                code: "EMAIL_SESSION_MISMATCH",
                message: "Email does not match the registration session.",
            });
        }

        if (normalizePhone(sessionRegistration.phone) !== normalizedPhone) {
            return res.status(403).json({
                success: false,
                code: "PHONE_SESSION_MISMATCH",
                message: "Phone number does not match the registration session.",
            });
        }

        if (
            normalizeString(sessionRegistration.verificationMethod).toLowerCase() !==
            normalizedVerificationMethod
        ) {
            return res.status(403).json({
                success: false,
                code: "VERIFICATION_METHOD_MISMATCH",
                message: "Verification method does not match the registration session.",
            });
        }

        const registrationId = Number(sessionRegistration.registrationId);

        if (!Number.isSafeInteger(registrationId) || registrationId <= 0) {
            return res.status(403).json({
                success: false,
                code: "REGISTRATION_ID_MISSING",
                message: "Registration ID is missing from session.",
            });
        }

        /* ---------------- DB REGISTRATION ---------------- */

        const registration = await SellerRegistration.findByPk(registrationId);

        if (!registration) {
            return res.status(404).json({
                success: false,
                code: "REGISTRATION_NOT_FOUND",
                message: "Seller registration was not found.",
            });
        }

        /* ✅ FIX: idempotent — DB row may already be verified */
        if (registration.verified === true) {
            req.session.sellerRegistration = {
                ...sessionRegistration,
                otpVerified: true,
                otpVerifiedAt:
                    sessionRegistration.otpVerifiedAt || new Date().toISOString(),
            };
            await saveSession(req);

            return res.status(200).json({
                success: true,
                message: "Registration has already been verified.",
                verificationMethod: normalizedVerificationMethod,
                registrationId,
                otpVerified: true,
                alreadyVerified: true,
                nextStep: "/seller/register",
            });
        }

        /* ---------------- DB MATCH ---------------- */

        if (normalizeEmail(registration.email) !== normalizedEmail) {
            return res.status(403).json({
                success: false,
                code: "EMAIL_REGISTRATION_MISMATCH",
                message: "Email does not match the seller registration.",
            });
        }

        if (normalizePhone(registration.phone) !== normalizedPhone) {
            return res.status(403).json({
                success: false,
                code: "PHONE_REGISTRATION_MISMATCH",
                message: "Phone number does not match the seller registration.",
            });
        }

        /* ---------------- TELEGRAM CHAT ID (DB ONLY) ---------------- */

        let telegramChatId = null;

        if (normalizedVerificationMethod === "telegram") {
            telegramChatId = normalizeTelegramChatId(registration.telegramChatId);

            if (!telegramChatId) {
                return res.status(403).json({
                    success: false,
                    code: "TELEGRAM_NOT_LINKED",
                    message: "Telegram account has not been linked yet.",
                });
            }

            if (!isValidTelegramChatId(telegramChatId)) {
                return res.status(403).json({
                    success: false,
                    code: "INVALID_TELEGRAM_CHAT_ID",
                    message: "The linked Telegram chat ID is invalid.",
                });
            }
        }

        /* ---------------- LOCK ---------------- */

        if (sessionRegistration.otpLockedUntil) {
            const lockedUntil = new Date(sessionRegistration.otpLockedUntil).getTime();

            if (!Number.isNaN(lockedUntil) && Date.now() < lockedUntil) {
                const remainingSeconds = Math.ceil((lockedUntil - Date.now()) / 1000);
                return res.status(429).json({
                    success: false,
                    code: "OTP_LOCKED",
                    message: `Too many incorrect OTP attempts. Please wait ${Math.ceil(
                        remainingSeconds / 60
                    )} minutes.`,
                    remainingSeconds,
                });
            }
        }

        /* ---------------- EXPIRY (SESSION) ---------------- */

        if (sessionRegistration.otpExpiresAt) {
            const expiresAt = new Date(sessionRegistration.otpExpiresAt).getTime();

            if (!Number.isNaN(expiresAt) && Date.now() >= expiresAt) {
                return res.status(410).json({
                    success: false,
                    code: "OTP_EXPIRED",
                    message: "OTP has expired. Please request a new OTP.",
                    expired: true,
                });
            }
        }

        /* ---------------- CALL OTP SERVICE ---------------- */

        let result;

        try {
            logStep("calling verifyOtp service", {
                registrationId,
                verificationMethod: normalizedVerificationMethod,
            });

            /* NOTE: service reads registration.telegramChatId from DB;
               we do not pass it here. */
            result = await verifyOtp({
                registrationId,
                email: normalizedEmail,
                phone: normalizedPhone,
                otp: normalizedOtp,
                verificationMethod: normalizedVerificationMethod,
            });

            logStep("verifyOtp service returned", {
                registrationId: result?.registrationId,
                otpVerified: result?.otpVerified,
            });
        } catch (error) {
            logError("verifyOtp service threw", error);

            /* ---- INVALID OTP: manage session counters ---- */
            if (error?.code === "INVALID_OTP") {
                const currentAttempts = Math.max(
                    Number(error.attempts) ||
                        (Number(sessionRegistration.otpAttempts) || 0) + 1,
                    1
                );

                if (currentAttempts >= OTP_MAX_ATTEMPTS) {
                    const lockedUntil = new Date(
                        Date.now() + OTP_LOCK_MINUTES * 60 * 1000
                    );

                    req.session.sellerRegistration = {
                        ...req.session.sellerRegistration,
                        otpAttempts: OTP_MAX_ATTEMPTS,
                        otpLockedUntil: lockedUntil.toISOString(),
                    };

                    await saveSession(req);

                    return res.status(429).json({
                        success: false,
                        code: "OTP_MAX_ATTEMPTS",
                        message: `Maximum ${OTP_MAX_ATTEMPTS} OTP attempts reached. Please wait ${OTP_LOCK_MINUTES} minutes.`,
                        attempts: OTP_MAX_ATTEMPTS,
                        maxAttempts: OTP_MAX_ATTEMPTS,
                        remainingAttempts: 0,
                        lockedUntil: lockedUntil.toISOString(),
                    });
                }

                const remainingAttempts = Math.max(
                    OTP_MAX_ATTEMPTS - currentAttempts,
                    0
                );

                req.session.sellerRegistration = {
                    ...req.session.sellerRegistration,
                    otpAttempts: currentAttempts,
                };

                await saveSession(req);

                return res.status(400).json({
                    success: false,
                    code: "INVALID_OTP",
                    message: `Invalid OTP. ${remainingAttempts} attempt(s) remaining.`,
                    attempts: currentAttempts,
                    maxAttempts: OTP_MAX_ATTEMPTS,
                    remainingAttempts,
                });
            }

            /* ✅ FIX: handle OTP_MAX_ATTEMPTS thrown by the service */
            if (error?.code === "OTP_MAX_ATTEMPTS") {
                req.session.sellerRegistration = {
                    ...req.session.sellerRegistration,
                    otpAttempts: OTP_MAX_ATTEMPTS,
                    otpLockedUntil: error.lockedUntil || null,
                };
                await saveSession(req);

                return res.status(429).json({
                    success: false,
                    code: "OTP_MAX_ATTEMPTS",
                    message:
                        error.message ||
                        `Maximum ${OTP_MAX_ATTEMPTS} OTP attempts reached. Please wait ${OTP_LOCK_MINUTES} minutes.`,
                    attempts: OTP_MAX_ATTEMPTS,
                    maxAttempts: OTP_MAX_ATTEMPTS,
                    remainingAttempts: 0,
                    lockMinutes: OTP_LOCK_MINUTES,
                    lockedUntil: error.lockedUntil || null,
                });
            }

            /* ✅ FIX: handle OTP_LOCKED thrown by the service */
            if (error?.code === "OTP_LOCKED") {
                return res.status(429).json({
                    success: false,
                    code: "OTP_LOCKED",
                    message: error.message,
                    remainingSeconds: error.remainingSeconds || null,
                    lockedUntil: error.lockedUntil || null,
                });
            }

            /* ✅ FIX: unify OTP_EXPIRED to 410 (session pre-check uses 410) */
            if (error?.code === "OTP_EXPIRED") {
                return res.status(410).json({
                    success: false,
                    code: "OTP_EXPIRED",
                    message: "OTP has expired. Please request a new OTP.",
                    expired: true,
                });
            }

            /* ✅ FIX: handle OTP_NOT_FOUND from the service */
            if (error?.code === "OTP_NOT_FOUND") {
                return res.status(404).json({
                    success: false,
                    code: "OTP_NOT_FOUND",
                    message:
                        error.message ||
                        "OTP not found. Please request a new OTP.",
                });
            }

            /* ✅ FIX: handle OTP_METHOD_MISMATCH from the service */
            if (error?.code === "OTP_METHOD_MISMATCH") {
                return res.status(400).json({
                    success: false,
                    code: "OTP_METHOD_MISMATCH",
                    message:
                        error.message ||
                        "OTP verification method does not match the registration.",
                });
            }

            throw error;
        }

        if (!result || !result.registrationId) {
            return res.status(400).json({
                success: false,
                code: "OTP_VERIFICATION_FAILED",
                message: "OTP verification failed.",
            });
        }

        if (Number(result.registrationId) !== registrationId) {
            return res.status(403).json({
                success: false,
                code: "REGISTRATION_ID_MISMATCH",
                message: "Verified registration does not match the current session.",
            });
        }

        /* ---------------- MARK SESSION VERIFIED ---------------- */

        req.session.sellerRegistration = {
            ...req.session.sellerRegistration,
            registrationId,
            email: normalizedEmail,
            phone: normalizedPhone,
            verificationMethod: normalizedVerificationMethod,
            telegramChatId,
            telegramLinked: normalizedVerificationMethod === "telegram",
            firebaseUid: null,
            firebasePhone: null,
            firebaseVerified: false,
            otpVerified: true,
            otpVerifiedAt: new Date().toISOString(),
            otpAttempts: 0,
            otpLockedUntil: null,
        };

        try {
            await saveSession(req);
        } catch (saveError) {
            logError("verifySellerOtp — session save failed", saveError);

            /* The OTP row is already marked verified in DB.
               Tell the client to retry — the idempotent branches
               above will short-circuit to success. */
            return res.status(500).json({
                success: false,
                code: "SESSION_SAVE_FAILED",
                message:
                    "OTP was verified but the session could not be saved. Please retry the verification.",
                retryable: true,
            });
        }

        let successMessage = "OTP verified successfully.";
        if (normalizedVerificationMethod === "email")
            successMessage = "Email OTP verified successfully.";
        if (normalizedVerificationMethod === "telegram")
            successMessage = "Telegram OTP verified successfully.";

        return res.status(200).json({
            success: true,
            message: successMessage,
            verificationMethod: normalizedVerificationMethod,
            registrationId,
            otpVerified: true,
            nextStep: "/seller/register",
        });
    } catch (error) {
        logError("verifySellerOtp threw", error);
        return next(error);
    }
};

/* =========================================================
   VERIFY FIREBASE PHONE
========================================================= */

const verifySellerFirebasePhone = async (req, res, next) => {
    try {
        logStep("verifySellerFirebasePhone — start", {
            registrationId: req.body?.registrationId,
            hasFirebaseIdToken: Boolean(req.body?.firebaseIdToken),
        });

        if (!req.session) {
            return res.status(500).json({
                success: false,
                code: "SESSION_NOT_CONFIGURED",
                message: "Session is not configured.",
            });
        }

        const { registrationId: rawRegistrationId, firebaseIdToken } = req.body || {};

        const registrationIdString = String(rawRegistrationId ?? "").trim();
        const normalizedFirebaseIdToken = normalizeString(firebaseIdToken);

        if (!isValidRegistrationId(registrationIdString)) {
            return res.status(400).json({
                success: false,
                code: "INVALID_REGISTRATION_ID",
                message: "Invalid registration ID.",
            });
        }

        const registrationId = Number(registrationIdString);

        if (!normalizedFirebaseIdToken) {
            return res.status(400).json({
                success: false,
                code: "FIREBASE_ID_TOKEN_REQUIRED",
                message: "Firebase ID token is required.",
            });
        }

        const sessionRegistration = req.session.sellerRegistration;

        if (!sessionRegistration) {
            return res.status(403).json({
                success: false,
                code: "REGISTRATION_SESSION_EXPIRED",
                message: "Registration session expired. Please register again.",
            });
        }

        const sessionRegistrationId = Number(sessionRegistration.registrationId);

        if (
            !Number.isSafeInteger(sessionRegistrationId) ||
            sessionRegistrationId !== registrationId
        ) {
            return res.status(403).json({
                success: false,
                code: "REGISTRATION_SESSION_MISMATCH",
                message: "Registration does not match the current session.",
            });
        }

        const sessionMethod = normalizeString(
            sessionRegistration.verificationMethod
        ).toLowerCase();

        if (sessionMethod !== "sms") {
            return res.status(403).json({
                success: false,
                code: "VERIFICATION_METHOD_MISMATCH",
                message:
                    "This registration is not configured for Firebase SMS verification.",
            });
        }

        const registration = await SellerRegistration.findByPk(registrationId);

        if (!registration) {
            return res.status(404).json({
                success: false,
                code: "REGISTRATION_NOT_FOUND",
                message: "Seller registration was not found.",
            });
        }

        const dbVerificationMethod = normalizeString(
            registration.verificationMethod
        ).toLowerCase();

        if (dbVerificationMethod !== "sms") {
            return res.status(403).json({
                success: false,
                code: "REGISTRATION_METHOD_MISMATCH",
                message: "Database registration is not configured for Firebase SMS.",
            });
        }

        const sessionPhone = normalizePhone(sessionRegistration.phone);

        if (!isValidIndianPhone(sessionPhone)) {
            return res.status(403).json({
                success: false,
                code: "INVALID_SESSION_PHONE",
                message: "The registration phone number is invalid.",
            });
        }

        const registrationPhone = normalizePhone(registration.phone);

        if (!isValidIndianPhone(registrationPhone)) {
            return res.status(500).json({
                success: false,
                code: "INVALID_REGISTRATION_PHONE",
                message: "The registration contains an invalid phone number.",
            });
        }

        if (sessionPhone !== registrationPhone) {
            return res.status(403).json({
                success: false,
                code: "PHONE_REGISTRATION_MISMATCH",
                message: "Registration phone does not match the current session.",
            });
        }

        const expectedFirebasePhone = toFirebaseIndianPhone(registrationPhone);

        if (!expectedFirebasePhone) {
            return res.status(500).json({
                success: false,
                code: "INVALID_FIREBASE_PHONE",
                message: "Unable to construct the Firebase phone number.",
            });
        }

        /* ---------------- VERIFY FIREBASE ID TOKEN ---------------- */

        let decodedFirebaseToken;

        try {
            logStep("verifying Firebase ID token");
            decodedFirebaseToken = await verifyFirebaseIdToken(
                normalizedFirebaseIdToken
            );
            logStep("Firebase token decoded", {
                uid: decodedFirebaseToken?.uid,
                provider: decodedFirebaseToken?.firebase?.sign_in_provider,
            });
        } catch (error) {
            logError("Firebase ID token verification failed", error);
            return res.status(error?.statusCode || 401).json({
                success: false,
                code: error?.code || "FIREBASE_ID_TOKEN_INVALID",
                message: error?.message || "Invalid or expired Firebase ID token.",
            });
        }

        const firebaseUid =
            decodedFirebaseToken?.uid || decodedFirebaseToken?.user_id || null;

        if (!firebaseUid) {
            return res.status(401).json({
                success: false,
                code: "FIREBASE_UID_MISSING",
                message: "Firebase token does not contain a valid user ID.",
            });
        }

        const signInProvider = decodedFirebaseToken?.firebase?.sign_in_provider;

        if (signInProvider !== "phone") {
            return res.status(403).json({
                success: false,
                code: "FIREBASE_PHONE_PROVIDER_REQUIRED",
                message:
                    "The Firebase token was not created through Phone Authentication.",
            });
        }

        const firebasePhone = getFirebasePhoneNumber(decodedFirebaseToken);

        if (!firebasePhone) {
            return res.status(403).json({
                success: false,
                code: "FIREBASE_PHONE_MISSING",
                message: "Firebase token does not contain a verified phone number.",
            });
        }

        const normalizedFirebasePhone =
            normalizeFirebasePhoneForComparison(firebasePhone);

        if (!isValidIndianPhone(normalizedFirebasePhone)) {
            return res.status(403).json({
                success: false,
                code: "FIREBASE_PHONE_INVALID",
                message: "Firebase returned an invalid Indian phone number.",
            });
        }

        if (normalizedFirebasePhone !== registrationPhone) {
            logError("Firebase phone mismatch", {
                registrationId,
                firebasePhoneNormalized: normalizedFirebasePhone,
                registrationPhone,
            });
            return res.status(403).json({
                success: false,
                code: "FIREBASE_PHONE_MISMATCH",
                message:
                    "The Firebase verified phone number does not match the registration phone number.",
            });
        }

        if (firebasePhone !== expectedFirebasePhone) {
            const normalizedExpected =
                normalizeFirebasePhoneForComparison(expectedFirebasePhone);

            if (normalizedExpected !== normalizedFirebasePhone) {
                return res.status(403).json({
                    success: false,
                    code: "FIREBASE_PHONE_MISMATCH",
                    message:
                        "Firebase phone verification does not match the registered mobile number.",
                });
            }
        }

        /* ---------------- IDEMPOTENT ALREADY-VERIFIED PATH ---------------- */

        if (
            sessionRegistration.firebaseVerified === true &&
            sessionRegistration.otpVerified === true
        ) {
            /* ✅ FIX: repair session drift by re-saving */
            req.session.sellerRegistration = {
                ...sessionRegistration,
                registrationId,
                firebasePhoneAuth: true,
                firebaseUid,
                firebasePhone,
                firebaseVerified: true,
                otpVerified: true,
                otpVerifiedAt:
                    sessionRegistration.otpVerifiedAt || new Date().toISOString(),
            };
            try {
                await saveSession(req);
            } catch (e) {
                logError(
                    "verifySellerFirebasePhone — session save failed on already-verified path",
                    e
                );
            }

            return res.status(200).json({
                success: true,
                code: "FIREBASE_PHONE_ALREADY_VERIFIED",
                message: "Mobile number is already verified.",
                verificationMethod: "sms",
                deliveryMethod: "firebase",
                firebasePhoneAuth: true,
                firebaseVerified: true,
                registrationId,
                otpVerified: true,
                nextStep: "/seller/register",
            });
        }

        /* ---------------- UPDATE DB ---------------- */

        const registrationAttributes = registration.toJSON
            ? registration.toJSON()
            : registration;

        if (
            Object.prototype.hasOwnProperty.call(registrationAttributes, "verified")
        ) {
            registration.verified = true;
        }

        await registration.save();

        /* ---------------- UPDATE SESSION ---------------- */

        req.session.sellerRegistration = {
            ...sessionRegistration,
            registrationId,
            email: normalizeEmail(registration.email),
            phone: registrationPhone,
            verificationMethod: "sms",
            telegramLinked: false,
            telegramChatId: null,
            firebasePhoneAuth: true,
            firebaseUid,
            firebasePhone,
            firebaseVerified: true,
            otpVerified: true,
            otpVerifiedAt: new Date().toISOString(),
            otpAttempts: 0,
            otpLockedUntil: null,
            otpSentAt: null,
            otpExpiresAt: null,
            resendAllowedAt: null,
        };

        try {
            await saveSession(req);
        } catch (saveError) {
            logError(
                "verifySellerFirebasePhone — session save failed",
                saveError
            );
            return res.status(500).json({
                success: false,
                code: "SESSION_SAVE_FAILED",
                message:
                    "Phone was verified but the session could not be saved. Please retry.",
                retryable: true,
            });
        }

        console.log("==============================================");
        console.log("🔥 FIREBASE PHONE VERIFIED");
        console.log("Registration ID:", registrationId);
        console.log("Firebase UID:", firebaseUid);
        console.log("Provider:", signInProvider);
        console.log("==============================================");

        return res.status(200).json({
            success: true,
            code: "FIREBASE_PHONE_VERIFIED",
            message: "Mobile number verified successfully.",
            verificationMethod: "sms",
            deliveryMethod: "firebase",
            firebasePhoneAuth: true,
            firebaseVerified: true,
            registrationId,
            otpVerified: true,
            nextStep: "/seller/register",
        });
    } catch (error) {
        logError("verifySellerFirebasePhone threw", error);
        return next(error);
    }
};

/* =========================================================
   RESEND SELLER OTP — EMAIL / TELEGRAM ONLY
   Firebase SMS resend must happen on the frontend
========================================================= */

const resendSellerOtp = async (req, res, next) => {
    try {
        logStep("resendSellerOtp — start");

        if (!req.session) {
            return res.status(500).json({
                success: false,
                code: "SESSION_NOT_CONFIGURED",
                message: "Session is not configured.",
            });
        }

        const sessionRegistration = req.session.sellerRegistration;

        if (!sessionRegistration) {
            return res.status(403).json({
                success: false,
                code: "REGISTRATION_SESSION_EXPIRED",
                message: "Registration session expired. Please register again.",
            });
        }

        const verificationMethod = normalizeString(
            sessionRegistration.verificationMethod
        ).toLowerCase();

        /* ---------------- FIREBASE SMS ---------------- */

        if (verificationMethod === "sms") {
            const firebasePhone =
                sessionRegistration.firebasePhone ||
                toFirebaseIndianPhone(sessionRegistration.phone);

            return res.status(400).json({
                success: false,
                code: "USE_FIREBASE_PHONE_RESEND",
                message:
                    "Firebase SMS resend must be handled through Firebase Phone Authentication on the frontend.",
                verificationMethod: "sms",
                deliveryMethod: "firebase",
                firebasePhoneAuth: true,
                firebasePhoneNumber: firebasePhone,
            });
        }

        /* ---------------- ALREADY VERIFIED ---------------- */

        if (sessionRegistration.otpVerified === true) {
            return res.status(400).json({
                success: false,
                code: "OTP_ALREADY_VERIFIED",
                message: "OTP has already been verified.",
            });
        }

        const registrationId = Number(sessionRegistration.registrationId);

        if (!Number.isSafeInteger(registrationId) || registrationId <= 0) {
            return res.status(403).json({
                success: false,
                code: "REGISTRATION_ID_MISSING",
                message: "Registration ID is missing from session.",
            });
        }

        const email = normalizeEmail(sessionRegistration.email);
        const phone = normalizePhone(sessionRegistration.phone);

        if (!isValidEmail(email)) {
            return res.status(400).json({
                success: false,
                code: "INVALID_EMAIL",
                message: "Registration email is invalid.",
            });
        }

        if (!isValidIndianPhone(phone)) {
            return res.status(400).json({
                success: false,
                code: "INVALID_PHONE",
                message: "Registration phone number is invalid.",
            });
        }

        if (!["email", "telegram"].includes(verificationMethod)) {
            return res.status(400).json({
                success: false,
                code: "INVALID_VERIFICATION_METHOD",
                message:
                    "Only email and Telegram OTP can be resent through this endpoint.",
            });
        }

        /* ---------------- TELEGRAM CHAT ID (DB ONLY) ---------------- */

        let telegramChatId = null;

        if (verificationMethod === "telegram") {
            const registration = await SellerRegistration.findByPk(registrationId, {
                attributes: ["id", "telegramChatId"],
                raw: true,
            });

            if (!registration) {
                return res.status(404).json({
                    success: false,
                    code: "REGISTRATION_NOT_FOUND",
                    message: "Seller registration was not found.",
                });
            }

            telegramChatId = normalizeTelegramChatId(registration.telegramChatId);

            if (!telegramChatId) {
                return res.status(403).json({
                    success: false,
                    code: "TELEGRAM_NOT_LINKED",
                    message: "Telegram account has not been linked yet.",
                });
            }

            if (!isValidTelegramChatId(telegramChatId)) {
                return res.status(403).json({
                    success: false,
                    code: "INVALID_TELEGRAM_CHAT_ID",
                    message: "The linked Telegram chat ID is invalid.",
                });
            }
        }

        /* ---------------- LOCK ---------------- */

        if (sessionRegistration.otpLockedUntil) {
            const lockedUntil = new Date(sessionRegistration.otpLockedUntil).getTime();

            if (!Number.isNaN(lockedUntil) && Date.now() < lockedUntil) {
                const remainingSeconds = Math.ceil((lockedUntil - Date.now()) / 1000);
                return res.status(429).json({
                    success: false,
                    code: "OTP_LOCKED",
                    message: `Too many incorrect OTP attempts. Please wait ${Math.ceil(
                        remainingSeconds / 60
                    )} minutes.`,
                    remainingSeconds,
                    lockedUntil: new Date(lockedUntil).toISOString(),
                });
            }
        }

        /* ---------------- COOLDOWN ---------------- */

        if (sessionRegistration.otpSentAt) {
            const previousOtpSentAt = new Date(
                sessionRegistration.otpSentAt
            ).getTime();

            if (!Number.isNaN(previousOtpSentAt)) {
                const secondsPassed = Math.floor((Date.now() - previousOtpSentAt) / 1000);

                if (secondsPassed < OTP_RESEND_SECONDS) {
                    const remainingSeconds = OTP_RESEND_SECONDS - secondsPassed;
                    return res.status(429).json({
                        success: false,
                        code: "OTP_COOLDOWN",
                        message: `Please wait ${remainingSeconds} seconds before requesting another OTP.`,
                        cooldownSeconds: remainingSeconds,
                    });
                }
            }
        }

        /* ---------------- RESEND SERVICE ---------------- */

        let result;

        try {
            logStep("calling resendOtp service", {
                registrationId,
                verificationMethod,
                telegramChatId,
            });

            result = await resendOtp({
                registrationId,
                firstName: sessionRegistration.firstName,
                lastName: sessionRegistration.lastName,
                storeName: sessionRegistration.storeName,
                email,
                phone,
                verificationMethod,
                telegramChatId,
            });

            logStep("resendOtp service returned", {
                registrationId: result?.registrationId,
                otpSent: result?.otpSent,
                sentAt: result?.sentAt,
            });
        } catch (error) {
            logError("resendOtp service threw", error);

            if (error?.code === "OTP_COOLDOWN") {
                return res.status(429).json({
                    success: false,
                    code: "OTP_COOLDOWN",
                    message: error.message,
                    cooldownSeconds: error.remainingSeconds || null,
                });
            }

            if (error?.code === "OTP_LOCKED") {
                return res.status(429).json({
                    success: false,
                    code: "OTP_LOCKED",
                    message: error.message,
                    remainingSeconds: error.remainingSeconds || null,
                    lockedUntil: error.lockedUntil || null,
                });
            }

            if (error?.code === "OTP_ALREADY_VERIFIED") {
                return res.status(400).json({
                    success: false,
                    code: "OTP_ALREADY_VERIFIED",
                    message: error.message,
                });
            }

            if (error?.code === "OTP_MAX_ATTEMPTS") {
                return res.status(429).json({
                    success: false,
                    code: "OTP_MAX_ATTEMPTS",
                    message: error.message,
                    lockedUntil: error.lockedUntil || null,
                    lockMinutes: OTP_LOCK_MINUTES,
                });
            }

            if (
                [
                    "TELEGRAM_OTP_SEND_FAILED",
                    "TELEGRAM_SEND_FAILED",
                    "EMAIL_OTP_SEND_FAILED",
                    "EMAIL_SEND_FAILED",
                ].includes(error?.code)
            ) {
                return res.status(502).json({
                    success: false,
                    code: error.code,
                    message: error.message || "Unable to send OTP. Please try again.",
                });
            }

            if (error?.code === "REGISTRATION_NOT_FOUND") {
                return res.status(404).json({
                    success: false,
                    code: "REGISTRATION_NOT_FOUND",
                    message:
                        "Seller registration was not found. Please register again.",
                });
            }

            throw error;
        }

        if (!result) {
            const error = new Error(
                "OTP resend service returned an invalid response."
            );
            error.code = "OTP_RESEND_INVALID_RESPONSE";
            throw error;
        }

        const newRegistrationId = Number(result.registrationId || registrationId);

        if (!Number.isSafeInteger(newRegistrationId) || newRegistrationId <= 0) {
            const error = new Error(
                "OTP resend returned an invalid registration ID."
            );
            error.code = "INVALID_REGISTRATION_RESULT";
            throw error;
        }

        /* ---------------- NEW OTP TIMES ---------------- */

        const otpSentAt = result.sentAt ? new Date(result.sentAt) : new Date();
        if (Number.isNaN(otpSentAt.getTime())) {
            const error = new Error("OTP resend returned an invalid sent time.");
            error.code = "OTP_INVALID_SENT_TIME";
            throw error;
        }

        const otpExpiresAt = result.expiresAt
            ? new Date(result.expiresAt)
            : new Date(otpSentAt.getTime() + OTP_EXPIRY_MINUTES * 60 * 1000);
        if (Number.isNaN(otpExpiresAt.getTime())) {
            const error = new Error("OTP service returned an invalid expiry time.");
            error.code = "OTP_INVALID_EXPIRY";
            throw error;
        }

        const resendAllowedAt = result.resendAllowedAt
            ? new Date(result.resendAllowedAt)
            : new Date(otpSentAt.getTime() + OTP_RESEND_SECONDS * 1000);
        if (Number.isNaN(resendAllowedAt.getTime())) {
            const error = new Error("OTP service returned an invalid resend time.");
            error.code = "OTP_INVALID_RESEND_TIME";
            throw error;
        }

        /* ---------------- UPDATE SESSION ---------------- */

        req.session.sellerRegistration = {
            ...sessionRegistration,
            registrationId: newRegistrationId,
            email,
            phone,
            verificationMethod,
            telegramChatId,
            telegramLinked:
                verificationMethod === "telegram"
                    ? Boolean(telegramChatId)
                    : false,
            otpVerified: false,
            otpVerifiedAt: null,
            otpAttempts: 0,
            otpLockedUntil: null,
            otpSentAt: otpSentAt.toISOString(),
            otpExpiresAt: otpExpiresAt.toISOString(),
            resendAllowedAt: resendAllowedAt.toISOString(),
            firebasePhoneAuth: false,
            firebaseUid: null,
            firebasePhone: null,
            firebaseVerified: false,
            maxAttempts: OTP_MAX_ATTEMPTS,
            lockMinutes: OTP_LOCK_MINUTES,
        };

        try {
            await saveSession(req);
        } catch (saveError) {
            logError("resendSellerOtp — session save failed", saveError);
            return res.status(500).json({
                success: false,
                code: "SESSION_SAVE_FAILED",
                message:
                    "OTP was sent but the session could not be saved. Please retry.",
                retryable: true,
            });
        }

        return res.status(200).json({
            success: true,
            message:
                verificationMethod === "telegram"
                    ? "A new OTP has been sent successfully to your Telegram."
                    : "A new OTP has been sent successfully to your email.",
            verificationMethod,
            registrationId: newRegistrationId,
            expiresInMinutes: result.expiresInMinutes || OTP_EXPIRY_MINUTES,
            otpExpiresAt: otpExpiresAt.toISOString(),
            resendCooldownSeconds:
                result.resendCooldownSeconds || OTP_RESEND_SECONDS,
            resendAllowedAt: resendAllowedAt.toISOString(),
            attempts: 0,
            maxAttempts: result.maxAttempts || OTP_MAX_ATTEMPTS,
            attemptsReset: true,
            lockMinutes: result.lockMinutes || OTP_LOCK_MINUTES,
        });
    } catch (error) {
        logError("resendSellerOtp threw", error);

        if (
            [
                "TELEGRAM_OTP_SEND_FAILED",
                "TELEGRAM_SEND_FAILED",
                "EMAIL_OTP_SEND_FAILED",
                "EMAIL_SEND_FAILED",
            ].includes(error?.code)
        ) {
            return res.status(502).json({
                success: false,
                code: error.code,
                message: error.message || "Unable to send OTP. Please try again.",
            });
        }

        if (error?.code === "REGISTRATION_NOT_FOUND") {
            return res.status(404).json({
                success: false,
                code: "REGISTRATION_NOT_FOUND",
                message: "Seller registration was not found. Please register again.",
            });
        }

        if (error?.code === "OTP_RESEND_INVALID_RESPONSE") {
            return res.status(500).json({
                success: false,
                code: "OTP_RESEND_INVALID_RESPONSE",
                message: "OTP resend service returned an invalid response.",
            });
        }

        return next(error);
    }
};

/* =========================================================
   CHECK TELEGRAM LINK STATUS
========================================================= */

const checkSellerTelegramLinkStatus = async (req, res, next) => {
    try {
        logStep("checkSellerTelegramLinkStatus — start", {
            queryRegistrationId: req.query?.registrationId,
        });

        if (!req.session) {
            return res.status(500).json({
                success: false,
                code: "SESSION_NOT_CONFIGURED",
                message: "Session is not configured.",
            });
        }

        const sessionRegistration = req.session.sellerRegistration;

        if (!sessionRegistration) {
            return res.status(403).json({
                success: false,
                code: "REGISTRATION_SESSION_EXPIRED",
                message: "Registration session expired. Please register again.",
            });
        }

        const sessionMethod = normalizeString(
            sessionRegistration.verificationMethod
        ).toLowerCase();

        if (sessionMethod !== "telegram") {
            return res.status(403).json({
                success: false,
                code: "VERIFICATION_METHOD_MISMATCH",
                message:
                    "This registration is not configured for Telegram verification.",
            });
        }

        const sessionRegistrationId = String(
            sessionRegistration.registrationId ?? ""
        ).trim();

        if (!isValidRegistrationId(sessionRegistrationId)) {
            return res.status(403).json({
                success: false,
                code: "INVALID_REGISTRATION_ID",
                message: "Invalid registration ID in session.",
            });
        }

        const queryRegistrationId = req.query?.registrationId
            ? String(req.query.registrationId).trim()
            : null;

        if (queryRegistrationId && !isValidRegistrationId(queryRegistrationId)) {
            return res.status(400).json({
                success: false,
                code: "INVALID_REGISTRATION_ID",
                message: "Invalid registration ID.",
            });
        }

        if (
            queryRegistrationId &&
            queryRegistrationId !== sessionRegistrationId
        ) {
            return res.status(403).json({
                success: false,
                code: "REGISTRATION_SESSION_MISMATCH",
                message:
                    "The requested registration does not belong to the current session.",
            });
        }

        const registrationId = Number(sessionRegistrationId);

        const registration = await SellerRegistration.findByPk(registrationId, {
            raw: true,
        });

        if (!registration) {
            return res.status(404).json({
                success: false,
                code: "REGISTRATION_NOT_FOUND",
                message:
                    "Seller registration was not found. Please register again.",
            });
        }

        const dbMethod = normalizeString(
            registration.verificationMethod
        ).toLowerCase();

        if (dbMethod !== "telegram") {
            return res.status(403).json({
                success: false,
                code: "REGISTRATION_METHOD_MISMATCH",
                message:
                    "Database registration is not configured for Telegram verification.",
            });
        }

        const telegramChatId = normalizeTelegramChatId(
            registration.telegramChatId
        );

        const telegramLinked = Boolean(telegramChatId);

        logStep("telegram link state", {
            registrationId: registration.id,
            telegramLinked,
        });

        if (!telegramLinked) {
            return res.status(200).json({
                success: true,
                linked: false,
                otpSent: false,
                registrationId: registration.id,
                message:
                    "Telegram account has not been linked yet. Open the Telegram link and press START.",
            });
        }

        if (!isValidTelegramChatId(telegramChatId)) {
            return res.status(500).json({
                success: false,
                code: "INVALID_TELEGRAM_CHAT_ID",
                message: "Invalid Telegram chat ID stored for this registration.",
            });
        }

        const latestOtp = await SellerOtp.findOne({
            where: {
                registrationId: registration.id,
                verificationMethod: "telegram",
                verified: false,
            },
            order: [["createdAt", "DESC"]],
        });

        logStep("latest telegram OTP", latestOtp ? {
            id: latestOtp.id,
            sentAt: latestOtp.sentAt,
            expiresAt: latestOtp.expiresAt,
            attempts: latestOtp.attempts,
            lockedUntil: latestOtp.lockedUntil,
        } : null);

        req.session.sellerRegistration = {
            ...sessionRegistration,
            registrationId: registration.id,
            telegramLinked: true,
            telegramChatId,
        };

        if (latestOtp) {
            req.session.sellerRegistration.otpSentAt = latestOtp.sentAt
                ? new Date(latestOtp.sentAt).toISOString()
                : null;
            req.session.sellerRegistration.otpExpiresAt = latestOtp.expiresAt
                ? new Date(latestOtp.expiresAt).toISOString()
                : null;
            req.session.sellerRegistration.resendAllowedAt = latestOtp.sentAt
                ? new Date(
                    new Date(latestOtp.sentAt).getTime() + OTP_RESEND_SECONDS * 1000
                ).toISOString()
                : null;
            req.session.sellerRegistration.otpAttempts = Number(
                latestOtp.attempts || 0
            );
            req.session.sellerRegistration.otpLockedUntil = latestOtp.lockedUntil
                ? new Date(latestOtp.lockedUntil).toISOString()
                : null;
        }

        try {
            await saveSession(req);
        } catch (saveError) {
            logError(
                "checkSellerTelegramLinkStatus — session save failed",
                saveError
            );
        }

        if (!latestOtp) {
            return res.status(200).json({
                success: true,
                linked: true,
                otpSent: false,
                registrationId: registration.id,
                otpExpiresAt: null,
                resendAllowedAt: null,
                resendCooldownSeconds: OTP_RESEND_SECONDS,
                message:
                    "Telegram account is linked, but OTP has not been created yet.",
            });
        }

        return res.status(200).json({
            success: true,
            linked: true,
            otpSent: true,
            registrationId: registration.id,
            otpExpiresAt: latestOtp.expiresAt
                ? new Date(latestOtp.expiresAt).toISOString()
                : null,
            resendAllowedAt: latestOtp.sentAt
                ? new Date(
                    new Date(latestOtp.sentAt).getTime() + OTP_RESEND_SECONDS * 1000
                ).toISOString()
                : null,
            resendCooldownSeconds: OTP_RESEND_SECONDS,
            attempts: Number(latestOtp.attempts || 0),
            maxAttempts: Number(latestOtp.maxAttempts || OTP_MAX_ATTEMPTS),
            lockedUntil: latestOtp.lockedUntil
                ? new Date(latestOtp.lockedUntil).toISOString()
                : null,
            message: "Telegram account linked and OTP sent successfully.",
        });
    } catch (error) {
        logError("checkSellerTelegramLinkStatus threw", error);
        return next(error);
    }
};

/* =========================================================
   EXPORT
========================================================= */

module.exports = {
    sendSellerOtp,
    verifySellerOtp,
    resendSellerOtp,
    checkSellerTelegramLinkStatus,
    verifySellerFirebasePhone,
};