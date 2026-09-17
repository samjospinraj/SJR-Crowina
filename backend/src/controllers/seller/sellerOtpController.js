"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER OTP CONTROLLER

   FILE:
   src/controllers/seller/sellerOtpController.js

   SUPPORTED:
   ---------------------------------------------------------
   • Email OTP
   • Firebase Phone OTP
   • Telegram OTP

   IMPORTANT:
   ---------------------------------------------------------
   Firebase SMS OTP is handled ONLY by Firebase Phone Auth
   on the frontend.

   Backend receives ONLY:
   • Firebase ID Token

   Backend NEVER receives:
   • Firebase OTP
   • Firebase private key
   • Firebase service account JSON
   • telegramChatId from frontend

   FINAL FLOW:
   ---------------------------------------------------------

   EMAIL:
   send-otp
      ↓
   email OTP
      ↓
   verify-otp
      ↓
   otpVerified = true
      ↓
   seller/register

   TELEGRAM:
   send-otp
      ↓
   Telegram link
      ↓
   /start TOKEN
      ↓
   Telegram chat linked
      ↓
   Telegram OTP
      ↓
   verify-otp
      ↓
   otpVerified = true
      ↓
   seller/register

   FIREBASE SMS:
   send-otp
      ↓
   registration created
      ↓
   frontend Firebase Phone Auth
      ↓
   Firebase SMS OTP
      ↓
   frontend verifies OTP
      ↓
   Firebase ID Token
      ↓
   verify-firebase-phone
      ↓
   backend verifies Firebase token
      ↓
   backend verifies phone provider
      ↓
   backend compares phone
      ↓
   otpVerified = true
      ↓
   seller/register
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
} = require("../../services/seller/firebaseService");


/* =========================================================
   CONFIGURATION
========================================================= */

const OTP_EXPIRY_MINUTES =
    Number(process.env.OTP_EXPIRY_MINUTES) || 10;

const OTP_RESEND_SECONDS =
    Number(process.env.OTP_RESEND_SECONDS) || 60;

const OTP_MAX_ATTEMPTS =
    Number(process.env.OTP_MAX_ATTEMPTS) || 5;

const OTP_LOCK_MINUTES =
    Number(process.env.OTP_LOCK_MINUTES) || 5;


/* =========================================================
   SUPPORTED VERIFICATION METHODS
========================================================= */

const SUPPORTED_VERIFICATION_METHODS = [
    "email",
    "sms",
    "telegram",
];


/* =========================================================
   FIELD LIMITS
========================================================= */

const FIELD_LIMITS = {

    firstName: {
        min: 2,
        max: 50,
    },

    lastName: {
        min: 2,
        max: 50,
    },

    storeName: {
        min: 2,
        max: 100,
    },

    email: {
        min: 5,
        max: 254,
    },

    phone: {
        exact: 10,
    },

    password: {
        min: 8,
        max: 128,
    },

    confirmPassword: {
        min: 8,
        max: 128,
    },

    otp: {
        exact: 6,
    },

};


/* =========================================================
   SESSION SAVE
========================================================= */

const saveSession = async (req) => {

    return new Promise((resolve, reject) => {

        if (!req.session) {

            return reject(
                new Error(
                    "Session is not configured."
                )
            );

        }

        req.session.save((error) => {

            if (error) {
                return reject(error);
            }

            resolve();

        });

    });

};


/* =========================================================
   NORMALIZE STRING
========================================================= */

const normalizeString = (value) => {

    return String(value ?? "").trim();

};


/* =========================================================
   NORMALIZE EMAIL
========================================================= */

const normalizeEmail = (value) => {

    return normalizeString(value)
        .toLowerCase();

};


/* =========================================================
   NORMALIZE PHONE
========================================================= */

const normalizePhone = (value) => {

    return String(value ?? "")
        .replace(/\D/g, "");

};


/* =========================================================
   FIREBASE E.164 PHONE
=========================================================

   DB:
   9876543210

   Firebase:
   +919876543210
========================================================= */

const toFirebaseIndianPhone = (value) => {

    const phone =
        normalizePhone(value);

    if (
        !/^[6-9][0-9]{9}$/.test(phone)
    ) {

        return null;

    }

    return `+91${phone}`;

};


/* =========================================================
   NORMALIZE FIREBASE PHONE FOR COMPARISON
========================================================= */

const normalizeFirebasePhoneForComparison = (
    value
) => {

    const digits =
        normalizePhone(value);


    if (
        /^91[6-9][0-9]{9}$/.test(digits)
    ) {

        return digits.substring(2);

    }


    if (
        /^[6-9][0-9]{9}$/.test(digits)
    ) {

        return digits;

    }


    return "";

};


/* =========================================================
   NORMALIZE TELEGRAM CHAT ID
========================================================= */

const normalizeTelegramChatId = (value) => {

    if (
        value === null ||
        value === undefined
    ) {

        return null;

    }

    const normalized =
        String(value).trim();

    return normalized || null;

};


/* =========================================================
   VALID TELEGRAM CHAT ID
========================================================= */

const isValidTelegramChatId = (value) => {

    if (!value) {
        return false;
    }

    return /^-?[0-9]+$/.test(
        String(value)
    );

};


/* =========================================================
   VALID REGISTRATION ID
========================================================= */

const isValidRegistrationId = (value) => {

    const normalized =
        String(value ?? "").trim();


    if (!/^[0-9]+$/.test(normalized)) {

        return false;

    }


    const number =
        Number(normalized);


    return (
        Number.isSafeInteger(number) &&
        number > 0
    );

};


/* =========================================================
   VALID EMAIL
========================================================= */

const isValidEmail = (email) => {

    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
        email
    );

};


/* =========================================================
   VALID INDIAN PHONE
========================================================= */

const isValidIndianPhone = (phone) => {

    return /^[6-9][0-9]{9}$/.test(
        phone
    );

};


/* =========================================================
   VALID PASSWORD
========================================================= */

const validatePassword = (password) => {

    if (!password) {

        return {
            valid: false,
            code: "PASSWORD_REQUIRED",
            message: "Password is required.",
        };

    }


    if (
        password.length <
        FIELD_LIMITS.password.min
    ) {

        return {
            valid: false,
            code: "PASSWORD_TOO_SHORT",
            message:
                `Password must contain at least ${FIELD_LIMITS.password.min} characters.`,
        };

    }


    if (
        password.length >
        FIELD_LIMITS.password.max
    ) {

        return {
            valid: false,
            code: "PASSWORD_TOO_LONG",
            message:
                `Password cannot exceed ${FIELD_LIMITS.password.max} characters.`,
        };

    }


    if (!/[A-Z]/.test(password)) {

        return {
            valid: false,
            code: "PASSWORD_UPPERCASE_REQUIRED",
            message:
                "Password must contain at least one uppercase letter.",
        };

    }


    if (!/[a-z]/.test(password)) {

        return {
            valid: false,
            code: "PASSWORD_LOWERCASE_REQUIRED",
            message:
                "Password must contain at least one lowercase letter.",
        };

    }


    if (!/[0-9]/.test(password)) {

        return {
            valid: false,
            code: "PASSWORD_NUMBER_REQUIRED",
            message:
                "Password must contain at least one number.",
        };

    }


    if (!/[^A-Za-z0-9]/.test(password)) {

        return {
            valid: false,
            code: "PASSWORD_SPECIAL_REQUIRED",
            message:
                "Password must contain at least one special character.",
        };

    }


    return {
        valid: true,
    };

};


/* =========================================================
   REQUIRED TEXT VALIDATION
========================================================= */

const validateRequiredText = (
    value,
    field,
    label,
    min,
    max
) => {

    if (!value) {

        return {
            valid: false,
            code:
                `${field.toUpperCase()}_REQUIRED`,
            field,
            message:
                `${label} is required.`,
        };

    }


    if (value.length < min) {

        return {
            valid: false,
            code:
                `${field.toUpperCase()}_TOO_SHORT`,
            field,
            message:
                `${label} must contain at least ${min} characters.`,
        };

    }


    if (value.length > max) {

        return {
            valid: false,
            code:
                `${field.toUpperCase()}_TOO_LONG`,
            field,
            message:
                `${label} cannot exceed ${max} characters.`,
        };

    }


    return {
        valid: true,
    };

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

}) => {

    return {

        registrationId:
            Number(registrationId),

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

        maxAttempts:
            OTP_MAX_ATTEMPTS,

        lockMinutes:
            OTP_LOCK_MINUTES,

        firebasePhoneAuth,

        firebaseUid,

        firebasePhone,

        firebaseVerified,

    };

};


/* =========================================================
   SEND SELLER OTP
========================================================= */

const sendSellerOtp = async (
    req,
    res,
    next
) => {

    try {

        /* =====================================================
           SESSION
        ===================================================== */

        if (!req.session) {

            return res.status(500).json({

                success: false,

                code:
                    "SESSION_NOT_CONFIGURED",

                message:
                    "Session is not configured.",

            });

        }


        /* =====================================================
           BODY
           
           telegramChatId intentionally ignored.
        ===================================================== */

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


        /* =====================================================
           NORMALIZE
        ===================================================== */

        const normalizedFirstName =
            normalizeString(firstName);

        const normalizedLastName =
            normalizeString(lastName);

        const normalizedStoreName =
            normalizeString(storeName);

        const normalizedEmail =
            normalizeEmail(email);

        const normalizedPhone =
            normalizePhone(phone);

        const normalizedVerificationMethod =
            normalizeString(
                verificationMethod
            ).toLowerCase();


        /*
         * Password must NOT be trimmed.
         */

        const normalizedPassword =
            String(password ?? "");

        const normalizedConfirmPassword =
            String(confirmPassword ?? "");


        /* =====================================================
           BASIC VALIDATION
        ===================================================== */

        let validation;


        validation =
            validateRequiredText(
                normalizedFirstName,
                "firstName",
                "First name",
                FIELD_LIMITS.firstName.min,
                FIELD_LIMITS.firstName.max
            );


        if (!validation.valid) {

            return res.status(400).json(
                validation
            );

        }


        validation =
            validateRequiredText(
                normalizedLastName,
                "lastName",
                "Last name",
                FIELD_LIMITS.lastName.min,
                FIELD_LIMITS.lastName.max
            );


        if (!validation.valid) {

            return res.status(400).json(
                validation
            );

        }


        validation =
            validateRequiredText(
                normalizedStoreName,
                "storeName",
                "Store name",
                FIELD_LIMITS.storeName.min,
                FIELD_LIMITS.storeName.max
            );


        if (!validation.valid) {

            return res.status(400).json(
                validation
            );

        }


        /* =====================================================
           EMAIL
        ===================================================== */

        if (!normalizedEmail) {

            return res.status(400).json({

                success: false,

                code:
                    "EMAIL_REQUIRED",

                field:
                    "email",

                message:
                    "Email is required.",

            });

        }


        if (
            normalizedEmail.length <
            FIELD_LIMITS.email.min
        ) {

            return res.status(400).json({

                success: false,

                code:
                    "EMAIL_TOO_SHORT",

                field:
                    "email",

                message:
                    "Email address is too short.",

            });

        }


        if (
            normalizedEmail.length >
            FIELD_LIMITS.email.max
        ) {

            return res.status(400).json({

                success: false,

                code:
                    "EMAIL_TOO_LONG",

                field:
                    "email",

                message:
                    "Email address is too long.",

            });

        }


        if (!isValidEmail(normalizedEmail)) {

            return res.status(400).json({

                success: false,

                code:
                    "INVALID_EMAIL",

                field:
                    "email",

                message:
                    "Invalid email address.",

            });

        }


        /* =====================================================
           PHONE
        ===================================================== */

        if (!normalizedPhone) {

            return res.status(400).json({

                success: false,

                code:
                    "PHONE_REQUIRED",

                field:
                    "phone",

                message:
                    "Phone number is required.",

            });

        }


        if (
            normalizedPhone.length !==
            FIELD_LIMITS.phone.exact
        ) {

            return res.status(400).json({

                success: false,

                code:
                    "INVALID_PHONE_LENGTH",

                field:
                    "phone",

                message:
                    "Phone number must contain exactly 10 digits.",

            });

        }


        if (!isValidIndianPhone(normalizedPhone)) {

            return res.status(400).json({

                success: false,

                code:
                    "INVALID_PHONE",

                field:
                    "phone",

                message:
                    "Invalid Indian mobile number.",

            });

        }


        /* =====================================================
           VERIFICATION METHOD
        ===================================================== */

        if (
            !SUPPORTED_VERIFICATION_METHODS.includes(
                normalizedVerificationMethod
            )
        ) {

            return res.status(400).json({

                success: false,

                code:
                    "INVALID_VERIFICATION_METHOD",

                field:
                    "verificationMethod",

                message:
                    "Only email, SMS, and Telegram verification are supported.",

                allowedMethods:
                    SUPPORTED_VERIFICATION_METHODS,

            });

        }


        /* =====================================================
           PASSWORD
        ===================================================== */

        const passwordValidation =
            validatePassword(
                normalizedPassword
            );


        if (!passwordValidation.valid) {

            return res.status(400).json({

                success: false,

                code:
                    passwordValidation.code,

                field:
                    "password",

                message:
                    passwordValidation.message,

            });

        }


        /* =====================================================
           CONFIRM PASSWORD
        ===================================================== */

        if (!normalizedConfirmPassword) {

            return res.status(400).json({

                success: false,

                code:
                    "CONFIRM_PASSWORD_REQUIRED",

                field:
                    "confirmPassword",

                message:
                    "Confirm password is required.",

            });

        }


        if (
            normalizedConfirmPassword.length <
            FIELD_LIMITS.confirmPassword.min
        ) {

            return res.status(400).json({

                success: false,

                code:
                    "CONFIRM_PASSWORD_TOO_SHORT",

                field:
                    "confirmPassword",

                message:
                    "Confirm password is too short.",

            });

        }


        if (
            normalizedConfirmPassword.length >
            FIELD_LIMITS.confirmPassword.max
        ) {

            return res.status(400).json({

                success: false,

                code:
                    "CONFIRM_PASSWORD_TOO_LONG",

                field:
                    "confirmPassword",

                message:
                    "Confirm password is too long.",

            });

        }


        if (
            normalizedPassword !==
            normalizedConfirmPassword
        ) {

            return res.status(400).json({

                success: false,

                code:
                    "PASSWORD_MISMATCH",

                field:
                    "confirmPassword",

                message:
                    "Passwords do not match.",

            });

        }


        /* =====================================================
           EXISTING SELLER - EMAIL
        ===================================================== */

        const existingSellerByEmail =
            await Seller.findOne({

                where: {
                    email:
                        normalizedEmail,
                },

            });


        if (existingSellerByEmail) {

            return res.status(409).json({

                success: false,

                code:
                    "SELLER_EMAIL_EXISTS",

                field:
                    "email",

                message:
                    "A seller account already exists with this email.",

            });

        }


        /* =====================================================
           EXISTING SELLER - PHONE
        ===================================================== */

        const existingSellerByPhone =
            await Seller.findOne({

                where: {
                    phone:
                        normalizedPhone,
                },

            });


        if (existingSellerByPhone) {

            return res.status(409).json({

                success: false,

                code:
                    "SELLER_PHONE_EXISTS",

                field:
                    "phone",

                message:
                    "A seller account already exists with this mobile number.",

            });

        }


        /* =====================================================
           EXISTING SELLER - STORE
        ===================================================== */

        const existingSellerByStoreName =
            await Seller.findOne({

                where: {
                    storeName:
                        normalizedStoreName,
                },

            });


        if (existingSellerByStoreName) {

            return res.status(409).json({

                success: false,

                code:
                    "SELLER_STORE_EXISTS",

                field:
                    "storeName",

                message:
                    "A seller account already exists with this store name.",

            });

        }


        /* =====================================================
           CURRENT SESSION
        ===================================================== */

        const currentRegistration =
            req.session.sellerRegistration;

        const isFirebaseSms =
            normalizedVerificationMethod ===
            "sms";


        /* =====================================================
           BACKEND OTP COOLDOWN
           
           Firebase SMS does NOT use this cooldown.
        ===================================================== */

        if (
            !isFirebaseSms &&
            currentRegistration &&
            normalizeEmail(
                currentRegistration.email
            ) === normalizedEmail &&
            currentRegistration.otpSentAt
        ) {

            const previousOtpSentAt =
                new Date(
                    currentRegistration.otpSentAt
                ).getTime();


            if (
                !Number.isNaN(
                    previousOtpSentAt
                )
            ) {

                const secondsPassed =
                    Math.floor(

                        (
                            Date.now() -
                            previousOtpSentAt
                        ) / 1000

                    );


                if (
                    secondsPassed <
                    OTP_RESEND_SECONDS
                ) {

                    const remainingSeconds =
                        OTP_RESEND_SECONDS -
                        secondsPassed;


                    return res.status(429).json({

                        success: false,

                        code:
                            "OTP_COOLDOWN",

                        message:
                            `Please wait ${remainingSeconds} seconds before requesting another OTP.`,

                        cooldownSeconds:
                            remainingSeconds,

                    });

                }

            }

        }


        /* =====================================================
           FIREBASE PHONE
        ===================================================== */

        const firebasePhone =
            isFirebaseSms
                ? toFirebaseIndianPhone(
                    normalizedPhone
                )
                : null;


        if (
            isFirebaseSms &&
            !firebasePhone
        ) {

            return res.status(400).json({

                success: false,

                code:
                    "INVALID_FIREBASE_PHONE",

                message:
                    "Unable to create a valid Firebase phone number.",

            });

        }


        /* =====================================================
           CREATE REGISTRATION
           
           IMPORTANT:
           
           For SMS:
           sellerOtpService MUST NOT send a normal SMS.
           
           It only creates SellerRegistration.
        ===================================================== */

        const result =
            await sendOtp({

                firstName:
                    normalizedFirstName,

                lastName:
                    normalizedLastName,

                storeName:
                    normalizedStoreName,

                email:
                    normalizedEmail,

                phone:
                    normalizedPhone,

                verificationMethod:
                    normalizedVerificationMethod,

                password:
                    normalizedPassword,

            });


        if (
            !result ||
            !result.registrationId
        ) {

            const error =
                new Error(
                    "OTP service returned an invalid registration."
                );

            error.code =
                "OTP_SERVICE_INVALID_RESPONSE";

            throw error;

        }


        const registrationId =
            Number(
                result.registrationId
            );


        if (
            !Number.isSafeInteger(
                registrationId
            ) ||
            registrationId <= 0
        ) {

            const error =
                new Error(
                    "Invalid registration ID returned by OTP service."
                );

            error.code =
                "INVALID_REGISTRATION_RESULT";

            throw error;

        }


        /* =====================================================
           FIREBASE SMS
        ===================================================== */

        if (isFirebaseSms) {

            req.session.sellerRegistration =
                buildRegistrationSession({

                    registrationId,

                    firstName:
                        normalizedFirstName,

                    lastName:
                        normalizedLastName,

                    storeName:
                        normalizedStoreName,

                    email:
                        normalizedEmail,

                    phone:
                        normalizedPhone,

                    verificationMethod:
                        "sms",

                    telegramLinked:
                        false,

                    telegramChatId:
                        null,

                    otpVerified:
                        false,

                    otpVerifiedAt:
                        null,

                    otpAttempts:
                        0,

                    otpLockedUntil:
                        null,

                    /*
                     * Backend did not send SMS.
                     */
                    otpSentAt:
                        null,

                    otpExpiresAt:
                        null,

                    resendAllowedAt:
                        null,

                    firebasePhoneAuth:
                        true,

                    firebaseUid:
                        null,

                    firebasePhone:
                        firebasePhone,

                    firebaseVerified:
                        false,

                });


            await saveSession(req);


            console.log(
                "=============================================="
            );

            console.log(
                "🔥 FIREBASE PHONE REGISTRATION CREATED"
            );

            console.log(
                "Registration ID:",
                registrationId
            );

            console.log(
                "Firebase Phone Auth:",
                true
            );

            console.log(
                "Backend SMS sent:",
                false
            );

            console.log(
                "=============================================="
            );


            return res.status(200).json({

                success:
                    true,

                code:
                    "FIREBASE_PHONE_REGISTRATION_CREATED",

                message:
                    "Registration created. Start Firebase Phone Authentication on the frontend.",

                verificationMethod:
                    "sms",

                deliveryMethod:
                    "firebase",

                firebasePhoneAuth:
                    true,

                firebasePhoneNumber:
                    firebasePhone,

                registrationId,

                otpSent:
                    false,

                otpExpiresAt:
                    null,

                resendAllowedAt:
                    null,

                nextStep:
                    "firebase_phone_verification",

            });

        }


        /* =====================================================
           TELEGRAM WAITING FOR START
        ===================================================== */

        if (
            normalizedVerificationMethod ===
            "telegram" &&
            result.awaitingTelegramLink === true
        ) {

            req.session.sellerRegistration =
                buildRegistrationSession({

                    registrationId,

                    firstName:
                        normalizedFirstName,

                    lastName:
                        normalizedLastName,

                    storeName:
                        normalizedStoreName,

                    email:
                        normalizedEmail,

                    phone:
                        normalizedPhone,

                    verificationMethod:
                        "telegram",

                    telegramLinked:
                        false,

                    telegramChatId:
                        null,

                    otpVerified:
                        false,

                    otpVerifiedAt:
                        null,

                    otpAttempts:
                        0,

                    otpLockedUntil:
                        null,

                    otpSentAt:
                        null,

                    otpExpiresAt:
                        null,

                    resendAllowedAt:
                        null,

                    firebasePhoneAuth:
                        false,

                });


            await saveSession(req);


            return res.status(200).json({

                success:
                    true,

                message:
                    "Open the Telegram link and press START to receive your OTP.",

                verificationMethod:
                    "telegram",

                deliveryMethod:
                    "telegram",

                registrationId,

                awaitingTelegramLink:
                    true,

                telegramLink:
                    result.telegramLink ||
                    null,

                telegramLinkExpiresAt:
                    result.telegramLinkExpiresAt ||
                    null,

                telegramLinkExpiresInMinutes:
                    result.telegramLinkExpiresInMinutes ||
                    null,

            });

        }


        /* =====================================================
           EMAIL / TELEGRAM OTP TIMES
        ===================================================== */

        const otpSentAt =
            result.sentAt
                ? new Date(result.sentAt)
                : new Date();


        if (
            Number.isNaN(
                otpSentAt.getTime()
            )
        ) {

            const error =
                new Error(
                    "OTP service returned an invalid sent time."
                );

            error.code =
                "OTP_INVALID_SENT_TIME";

            throw error;

        }


        const otpExpiresAt =
            result.expiresAt
                ? new Date(result.expiresAt)
                : new Date(

                    otpSentAt.getTime() +
                    OTP_EXPIRY_MINUTES *
                    60 *
                    1000

                );


        if (
            Number.isNaN(
                otpExpiresAt.getTime()
            )
        ) {

            const error =
                new Error(
                    "OTP service returned an invalid expiry time."
                );

            error.code =
                "OTP_INVALID_EXPIRY";

            throw error;

        }


        const resendAllowedAt =
            result.resendAllowedAt
                ? new Date(
                    result.resendAllowedAt
                )
                : new Date(

                    otpSentAt.getTime() +
                    OTP_RESEND_SECONDS *
                    1000

                );


        if (
            Number.isNaN(
                resendAllowedAt.getTime()
            )
        ) {

            const error =
                new Error(
                    "OTP service returned an invalid resend time."
                );

            error.code =
                "OTP_INVALID_RESEND_TIME";

            throw error;

        }


        /* =====================================================
           SAVE EMAIL / TELEGRAM SESSION
        ===================================================== */

        req.session.sellerRegistration =
            buildRegistrationSession({

                registrationId,

                firstName:
                    normalizedFirstName,

                lastName:
                    normalizedLastName,

                storeName:
                    normalizedStoreName,

                email:
                    normalizedEmail,

                phone:
                    normalizedPhone,

                verificationMethod:
                    normalizedVerificationMethod,

                telegramLinked:
                    false,

                telegramChatId:
                    null,

                otpVerified:
                    false,

                otpVerifiedAt:
                    null,

                otpAttempts:
                    0,

                otpLockedUntil:
                    null,

                otpSentAt:
                    otpSentAt.toISOString(),

                otpExpiresAt:
                    otpExpiresAt.toISOString(),

                resendAllowedAt:
                    resendAllowedAt.toISOString(),

                firebasePhoneAuth:
                    false,

                firebaseUid:
                    null,

                firebasePhone:
                    null,

                firebaseVerified:
                    false,

            });


        await saveSession(req);


        let message =
            "OTP sent successfully.";


        if (
            normalizedVerificationMethod ===
            "email"
        ) {

            message =
                "OTP sent successfully through email.";

        }


        if (
            normalizedVerificationMethod ===
            "telegram"
        ) {

            message =
                "OTP sent successfully through Telegram.";

        }


        return res.status(200).json({

            success:
                true,

            message,

            verificationMethod:
                normalizedVerificationMethod,

            deliveryMethod:
                result.deliveryMethod ||
                normalizedVerificationMethod,

            registrationId,

            otpSent:
                result.otpSent !== false,

            expiresInMinutes:
                result.expiresInMinutes ||
                OTP_EXPIRY_MINUTES,

            otpExpiresAt:
                otpExpiresAt.toISOString(),

            resendCooldownSeconds:
                result.resendCooldownSeconds ||
                OTP_RESEND_SECONDS,

            resendAllowedAt:
                resendAllowedAt.toISOString(),

            maxAttempts:
                result.maxAttempts ||
                OTP_MAX_ATTEMPTS,

            lockMinutes:
                result.lockMinutes ||
                OTP_LOCK_MINUTES,

        });

    } catch (error) {

        console.error(
            "❌ Send seller OTP error:",
            error
        );


        if (
            [
                "SELLER_EMAIL_EXISTS",
                "SELLER_PHONE_EXISTS",
                "SELLER_STORE_EXISTS",
                "PHONE_ALREADY_PENDING",
            ].includes(error?.code)
        ) {

            return res.status(409).json({

                success: false,

                code:
                    error.code,

                message:
                    error.message,

            });

        }


        if (
            error?.code ===
            "OTP_COOLDOWN"
        ) {

            return res.status(429).json({

                success: false,

                code:
                    error.code,

                message:
                    error.message,

                remainingSeconds:
                    error.remainingSeconds ||
                    null,

            });

        }


        if (
            [
                "EMAIL_OTP_SEND_FAILED",
                "EMAIL_SEND_FAILED",
            ].includes(error?.code)
        ) {

            return res.status(502).json({

                success: false,

                code:
                    error.code,

                message:
                    error.message ||
                    "Unable to send OTP through email.",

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

            return res.status(
                error.statusCode || 502
            ).json({

                success: false,

                code:
                    error.code,

                message:
                    error.message ||
                    "Unable to send OTP through Telegram.",

            });

        }


        return next(error);

    }

};


/* =========================================================
   VERIFY SELLER OTP
   ---------------------------------------------------------
   EMAIL + TELEGRAM ONLY

   Firebase SMS:
   /verify-firebase-phone
========================================================= */

const verifySellerOtp = async (
    req,
    res,
    next
) => {

    try {

        if (!req.session) {

            return res.status(500).json({

                success: false,

                code:
                    "SESSION_NOT_CONFIGURED",

                message:
                    "Session is not configured.",

            });

        }


        const {

            email,
            phone,
            otp,
            verificationMethod,

        } = req.body || {};


        const normalizedEmail =
            normalizeEmail(email);

        const normalizedPhone =
            normalizePhone(phone);

        const normalizedOtp =
            normalizeString(otp);

        const normalizedVerificationMethod =
            normalizeString(
                verificationMethod
            ).toLowerCase();


        /* =====================================================
           SMS MUST USE FIREBASE ENDPOINT
        ===================================================== */

        if (
            normalizedVerificationMethod ===
            "sms"
        ) {

            return res.status(400).json({

                success: false,

                code:
                    "USE_FIREBASE_PHONE_VERIFICATION",

                message:
                    "Firebase SMS verification must use /verify-firebase-phone.",

                nextStep:
                    "/api/seller/verify-firebase-phone",

            });

        }


        /* =====================================================
           SESSION
        ===================================================== */

        const sessionRegistration =
            req.session.sellerRegistration;


        if (!sessionRegistration) {

            return res.status(403).json({

                success: false,

                code:
                    "REGISTRATION_SESSION_EXPIRED",

                message:
                    "Registration session expired. Please register again.",

            });

        }


        /* =====================================================
           VALIDATION
        ===================================================== */

        if (!isValidEmail(normalizedEmail)) {

            return res.status(400).json({

                success: false,

                code:
                    "INVALID_EMAIL",

                message:
                    "Please enter a valid email address.",

            });

        }


        if (!isValidIndianPhone(normalizedPhone)) {

            return res.status(400).json({

                success: false,

                code:
                    "INVALID_PHONE",

                message:
                    "Please enter a valid 10-digit Indian mobile number.",

            });

        }


        if (
            ![
                "email",
                "telegram",
            ].includes(
                normalizedVerificationMethod
            )
        ) {

            return res.status(400).json({

                success: false,

                code:
                    "INVALID_VERIFICATION_METHOD",

                message:
                    "Only email or Telegram OTP can be verified through this endpoint.",

            });

        }


        if (
            !/^[0-9]{6}$/.test(
                normalizedOtp
            )
        ) {

            return res.status(400).json({

                success: false,

                code:
                    "INVALID_OTP_FORMAT",

                message:
                    "OTP must contain exactly 6 digits.",

            });

        }


        /* =====================================================
           SESSION MATCH
        ===================================================== */

        if (
            normalizeEmail(
                sessionRegistration.email
            ) !== normalizedEmail
        ) {

            return res.status(403).json({

                success: false,

                code:
                    "EMAIL_SESSION_MISMATCH",

                message:
                    "Email does not match the registration session.",

            });

        }


        if (
            normalizePhone(
                sessionRegistration.phone
            ) !== normalizedPhone
        ) {

            return res.status(403).json({

                success: false,

                code:
                    "PHONE_SESSION_MISMATCH",

                message:
                    "Phone number does not match the registration session.",

            });

        }


        if (
            normalizeString(
                sessionRegistration.verificationMethod
            ).toLowerCase() !==
            normalizedVerificationMethod
        ) {

            return res.status(403).json({

                success: false,

                code:
                    "VERIFICATION_METHOD_MISMATCH",

                message:
                    "Verification method does not match the registration session.",

            });

        }


        const registrationId =
            Number(
                sessionRegistration.registrationId
            );


        if (
            !Number.isSafeInteger(
                registrationId
            ) ||
            registrationId <= 0
        ) {

            return res.status(403).json({

                success: false,

                code:
                    "REGISTRATION_ID_MISSING",

                message:
                    "Registration ID is missing from session.",

            });

        }


        /* =====================================================
           DB REGISTRATION
        ===================================================== */

        const registration =
            await SellerRegistration.findByPk(
                registrationId
            );


        if (!registration) {

            return res.status(404).json({

                success: false,

                code:
                    "REGISTRATION_NOT_FOUND",

                message:
                    "Seller registration was not found.",

            });

        }


        /* =====================================================
           DB MATCH
        ===================================================== */

        if (
            normalizeEmail(
                registration.email
            ) !== normalizedEmail
        ) {

            return res.status(403).json({

                success: false,

                code:
                    "EMAIL_REGISTRATION_MISMATCH",

                message:
                    "Email does not match the seller registration.",

            });

        }


        if (
            normalizePhone(
                registration.phone
            ) !== normalizedPhone
        ) {

            return res.status(403).json({

                success: false,

                code:
                    "PHONE_REGISTRATION_MISMATCH",

                message:
                    "Phone number does not match the seller registration.",

            });

        }


        /* =====================================================
           TELEGRAM CHAT ID FROM DATABASE ONLY
        ===================================================== */

        let telegramChatId = null;


        if (
            normalizedVerificationMethod ===
            "telegram"
        ) {

            telegramChatId =
                normalizeTelegramChatId(
                    registration.telegramChatId
                );


            if (!telegramChatId) {

                return res.status(403).json({

                    success: false,

                    code:
                        "TELEGRAM_NOT_LINKED",

                    message:
                        "Telegram account has not been linked yet.",

                });

            }


            if (
                !isValidTelegramChatId(
                    telegramChatId
                )
            ) {

                return res.status(403).json({

                    success: false,

                    code:
                        "INVALID_TELEGRAM_CHAT_ID",

                    message:
                        "The linked Telegram chat ID is invalid.",

                });

            }

        }


        /* =====================================================
           LOCK
        ===================================================== */

        if (
            sessionRegistration.otpLockedUntil
        ) {

            const lockedUntil =
                new Date(
                    sessionRegistration.otpLockedUntil
                ).getTime();


            if (
                !Number.isNaN(lockedUntil) &&
                Date.now() < lockedUntil
            ) {

                const remainingSeconds =
                    Math.ceil(

                        (
                            lockedUntil -
                            Date.now()
                        ) / 1000

                    );


                return res.status(429).json({

                    success: false,

                    code:
                        "OTP_LOCKED",

                    message:
                        `Too many incorrect OTP attempts. Please wait ${Math.ceil(remainingSeconds / 60)} minutes.`,

                    remainingSeconds,

                });

            }

        }


        /* =====================================================
           EXPIRY
        ===================================================== */

        if (
            sessionRegistration.otpExpiresAt
        ) {

            const expiresAt =
                new Date(
                    sessionRegistration.otpExpiresAt
                ).getTime();


            if (
                !Number.isNaN(expiresAt) &&
                Date.now() >= expiresAt
            ) {

                return res.status(410).json({

                    success: false,

                    code:
                        "OTP_EXPIRED",

                    message:
                        "OTP has expired. Please request a new OTP.",

                    expired:
                        true,

                });

            }

        }


        /* =====================================================
           VERIFY BACKEND OTP
        ===================================================== */

        let result;


        try {

            result =
                await verifyOtp({

                    registrationId,

                    email:
                        normalizedEmail,

                    phone:
                        normalizedPhone,

                    otp:
                        normalizedOtp,

                    verificationMethod:
                        normalizedVerificationMethod,

                    telegramChatId:
                        telegramChatId,

                });

        } catch (error) {

            /* =================================================
               INVALID OTP
            ================================================= */

            if (
                error?.code ===
                "INVALID_OTP"
            ) {

                const currentAttempts =
                    Math.max(

                        Number(
                            error.attempts
                        ) ||

                        (
                            Number(
                                sessionRegistration.otpAttempts
                            ) || 0
                        ) + 1,

                        1

                    );


                if (
                    currentAttempts >=
                    OTP_MAX_ATTEMPTS
                ) {

                    const lockedUntil =
                        new Date(

                            Date.now() +
                            OTP_LOCK_MINUTES *
                            60 *
                            1000

                        );


                    req.session.sellerRegistration = {

                        ...req.session.sellerRegistration,

                        otpAttempts:
                            OTP_MAX_ATTEMPTS,

                        otpLockedUntil:
                            lockedUntil.toISOString(),

                    };


                    await saveSession(req);


                    return res.status(429).json({

                        success: false,

                        code:
                            "OTP_MAX_ATTEMPTS",

                        message:
                            `Maximum ${OTP_MAX_ATTEMPTS} OTP attempts reached. Please wait ${OTP_LOCK_MINUTES} minutes.`,

                        attempts:
                            OTP_MAX_ATTEMPTS,

                        maxAttempts:
                            OTP_MAX_ATTEMPTS,

                        remainingAttempts:
                            0,

                        lockedUntil:
                            lockedUntil.toISOString(),

                    });

                }


                const remainingAttempts =
                    Math.max(

                        OTP_MAX_ATTEMPTS -
                        currentAttempts,

                        0

                    );


                req.session.sellerRegistration = {

                    ...req.session.sellerRegistration,

                    otpAttempts:
                        currentAttempts,

                };


                await saveSession(req);


                return res.status(400).json({

                    success: false,

                    code:
                        "INVALID_OTP",

                    message:
                        `Invalid OTP. ${remainingAttempts} attempt(s) remaining.`,

                    attempts:
                        currentAttempts,

                    maxAttempts:
                        OTP_MAX_ATTEMPTS,

                    remainingAttempts,

                });

            }


            /* =================================================
               EXPIRED
            ================================================= */

            if (
                error?.code ===
                "OTP_EXPIRED"
            ) {

                return res.status(410).json({

                    success: false,

                    code:
                        "OTP_EXPIRED",

                    message:
                        "OTP has expired. Please request a new OTP.",

                    expired:
                        true,

                });

            }


            throw error;

        }


        /* =====================================================
           VERIFY RESULT
        ===================================================== */

        if (
            !result ||
            !result.registrationId
        ) {

            return res.status(400).json({

                success: false,

                code:
                    "OTP_VERIFICATION_FAILED",

                message:
                    "OTP verification failed.",

            });

        }


        if (
            Number(result.registrationId) !==
            registrationId
        ) {

            return res.status(403).json({

                success: false,

                code:
                    "REGISTRATION_ID_MISMATCH",

                message:
                    "Verified registration does not match the current session.",

            });

        }


        /* =====================================================
           MARK SESSION VERIFIED
        ===================================================== */

        req.session.sellerRegistration = {

            ...req.session.sellerRegistration,

            registrationId,

            email:
                normalizedEmail,

            phone:
                normalizedPhone,

            verificationMethod:
                normalizedVerificationMethod,

            telegramChatId:
                telegramChatId,

            telegramLinked:
                normalizedVerificationMethod ===
                "telegram",

            firebaseUid:
                null,

            firebasePhone:
                null,

            firebaseVerified:
                false,

            otpVerified:
                true,

            otpVerifiedAt:
                new Date().toISOString(),

            otpAttempts:
                0,

            otpLockedUntil:
                null,

        };


        await saveSession(req);


        let successMessage =
            "OTP verified successfully.";


        if (
            normalizedVerificationMethod ===
            "email"
        ) {

            successMessage =
                "Email OTP verified successfully.";

        }


        if (
            normalizedVerificationMethod ===
            "telegram"
        ) {

            successMessage =
                "Telegram OTP verified successfully.";

        }


        return res.status(200).json({

            success:
                true,

            message:
                successMessage,

            verificationMethod:
                normalizedVerificationMethod,

            registrationId,

            otpVerified:
                true,

            nextStep:
                "/seller/register",

        });

    } catch (error) {

        console.error(
            "❌ Verify seller OTP error:",
            error
        );

        return next(error);

    }

};


/* =========================================================
   VERIFY FIREBASE PHONE
========================================================= */

const verifySellerFirebasePhone = async (
    req,
    res,
    next
) => {

    try {

        /* =====================================================
           SESSION
        ===================================================== */

        if (!req.session) {

            return res.status(500).json({

                success: false,

                code:
                    "SESSION_NOT_CONFIGURED",

                message:
                    "Session is not configured.",

            });

        }


        /* =====================================================
           BODY
        ===================================================== */

        const {
            registrationId: rawRegistrationId,
            firebaseIdToken,
        } = req.body || {};


        const registrationIdString =
            String(
                rawRegistrationId ?? ""
            ).trim();


        const normalizedFirebaseIdToken =
            normalizeString(
                firebaseIdToken
            );


        /* =====================================================
           REGISTRATION ID
        ===================================================== */

        if (
            !isValidRegistrationId(
                registrationIdString
            )
        ) {

            return res.status(400).json({

                success: false,

                code:
                    "INVALID_REGISTRATION_ID",

                message:
                    "Invalid registration ID.",

            });

        }


        const registrationId =
            Number(
                registrationIdString
            );


        /* =====================================================
           FIREBASE TOKEN
        ===================================================== */

        if (
            !normalizedFirebaseIdToken
        ) {

            return res.status(400).json({

                success: false,

                code:
                    "FIREBASE_ID_TOKEN_REQUIRED",

                message:
                    "Firebase ID token is required.",

            });

        }


        /* =====================================================
           SESSION REGISTRATION
        ===================================================== */

        const sessionRegistration =
            req.session.sellerRegistration;


        if (!sessionRegistration) {

            return res.status(403).json({

                success: false,

                code:
                    "REGISTRATION_SESSION_EXPIRED",

                message:
                    "Registration session expired. Please register again.",

            });

        }


        /* =====================================================
           SESSION REGISTRATION ID MATCH
        ===================================================== */

        const sessionRegistrationId =
            Number(
                sessionRegistration.registrationId
            );


        if (
            !Number.isSafeInteger(
                sessionRegistrationId
            ) ||
            sessionRegistrationId !==
                registrationId
        ) {

            return res.status(403).json({

                success: false,

                code:
                    "REGISTRATION_SESSION_MISMATCH",

                message:
                    "Registration does not match the current session.",

            });

        }


        /* =====================================================
           SESSION METHOD MUST BE SMS
        ===================================================== */

        const sessionMethod =
            normalizeString(
                sessionRegistration.verificationMethod
            ).toLowerCase();


        if (
            sessionMethod !==
            "sms"
        ) {

            return res.status(403).json({

                success: false,

                code:
                    "VERIFICATION_METHOD_MISMATCH",

                message:
                    "This registration is not configured for Firebase SMS verification.",

            });

        }


        /* =====================================================
           DB REGISTRATION
        ===================================================== */

        const registration =
            await SellerRegistration.findByPk(
                registrationId
            );


        if (!registration) {

            return res.status(404).json({

                success: false,

                code:
                    "REGISTRATION_NOT_FOUND",

                message:
                    "Seller registration was not found.",

            });

        }


        /* =====================================================
           DB VERIFICATION METHOD
        ===================================================== */

        const dbVerificationMethod =
            normalizeString(
                registration.verificationMethod
            ).toLowerCase();


        if (
            dbVerificationMethod !==
            "sms"
        ) {

            return res.status(403).json({

                success: false,

                code:
                    "REGISTRATION_METHOD_MISMATCH",

                message:
                    "Database registration is not configured for Firebase SMS.",

            });

        }


        /* =====================================================
           SESSION PHONE
        ===================================================== */

        const sessionPhone =
            normalizePhone(
                sessionRegistration.phone
            );


        if (
            !isValidIndianPhone(
                sessionPhone
            )
        ) {

            return res.status(403).json({

                success: false,

                code:
                    "INVALID_SESSION_PHONE",

                message:
                    "The registration phone number is invalid.",

            });

        }


        /* =====================================================
           DB PHONE
        ===================================================== */

        const registrationPhone =
            normalizePhone(
                registration.phone
            );


        if (
            !isValidIndianPhone(
                registrationPhone
            )
        ) {

            return res.status(500).json({

                success: false,

                code:
                    "INVALID_REGISTRATION_PHONE",

                message:
                    "The registration contains an invalid phone number.",

            });

        }


        /* =====================================================
           SESSION PHONE = DB PHONE
        ===================================================== */

        if (
            sessionPhone !==
            registrationPhone
        ) {

            return res.status(403).json({

                success: false,

                code:
                    "PHONE_REGISTRATION_MISMATCH",

                message:
                    "Registration phone does not match the current session.",

            });

        }


        /* =====================================================
           EXPECTED FIREBASE PHONE
        ===================================================== */

        const expectedFirebasePhone =
            toFirebaseIndianPhone(
                registrationPhone
            );


        if (!expectedFirebasePhone) {

            return res.status(500).json({

                success: false,

                code:
                    "INVALID_FIREBASE_PHONE",

                message:
                    "Unable to construct the Firebase phone number.",

            });

        }


        /* =====================================================
           VERIFY FIREBASE ID TOKEN
        ===================================================== */

        let decodedFirebaseToken;


        try {

            decodedFirebaseToken =
                await verifyFirebaseIdToken(
                    normalizedFirebaseIdToken
                );

        } catch (error) {

            console.error(
                "❌ Firebase ID token verification failed:",
                {
                    code:
                        error?.code,

                    message:
                        error?.message,
                }
            );


            return res.status(
                error?.statusCode || 401
            ).json({

                success: false,

                code:
                    error?.code ||
                    "FIREBASE_ID_TOKEN_INVALID",

                message:
                    error?.message ||
                    "Invalid or expired Firebase ID token.",

            });

        }


        /* =====================================================
           FIREBASE UID
        ===================================================== */

        const firebaseUid =
            decodedFirebaseToken?.uid ||
            decodedFirebaseToken?.user_id ||
            null;


        if (!firebaseUid) {

            return res.status(401).json({

                success: false,

                code:
                    "FIREBASE_UID_MISSING",

                message:
                    "Firebase token does not contain a valid user ID.",

            });

        }


        /* =====================================================
           FIREBASE PROVIDER
        ===================================================== */

        const signInProvider =
            decodedFirebaseToken
                ?.firebase
                ?.sign_in_provider;


        if (
            signInProvider !==
            "phone"
        ) {

            return res.status(403).json({

                success: false,

                code:
                    "FIREBASE_PHONE_PROVIDER_REQUIRED",

                message:
                    "The Firebase token was not created through Phone Authentication.",

            });

        }


        /* =====================================================
           FIREBASE PHONE
        ===================================================== */

        const firebasePhone =
            getFirebasePhoneNumber(
                decodedFirebaseToken
            );


        if (!firebasePhone) {

            return res.status(403).json({

                success: false,

                code:
                    "FIREBASE_PHONE_MISSING",

                message:
                    "Firebase token does not contain a verified phone number.",

            });

        }


        /* =====================================================
           NORMALIZE FIREBASE PHONE
        ===================================================== */

        const normalizedFirebasePhone =
            normalizeFirebasePhoneForComparison(
                firebasePhone
            );


        if (
            !isValidIndianPhone(
                normalizedFirebasePhone
            )
        ) {

            return res.status(403).json({

                success: false,

                code:
                    "FIREBASE_PHONE_INVALID",

                message:
                    "Firebase returned an invalid Indian phone number.",

            });

        }


        /* =====================================================
           FIREBASE PHONE = DB PHONE
        ===================================================== */

        if (
            normalizedFirebasePhone !==
            registrationPhone
        ) {

            console.error(
                "❌ Firebase phone mismatch:",
                {
                    registrationId,

                    firebasePhoneNormalized:
                        normalizedFirebasePhone,

                    registrationPhone,
                }
            );


            return res.status(403).json({

                success: false,

                code:
                    "FIREBASE_PHONE_MISMATCH",

                message:
                    "The Firebase verified phone number does not match the registration phone number.",

            });

        }


        /* =====================================================
           FIREBASE PHONE = EXPECTED PHONE
        ===================================================== */

        if (
            firebasePhone !==
            expectedFirebasePhone
        ) {

            /*
             * This is mainly a second consistency check.
             *
             * Example:
             * DB  = 9876543210
             * Firebase = +919876543210
             */

            const normalizedExpected =
                normalizeFirebasePhoneForComparison(
                    expectedFirebasePhone
                );


            if (
                normalizedExpected !==
                normalizedFirebasePhone
            ) {

                return res.status(403).json({

                    success: false,

                    code:
                        "FIREBASE_PHONE_MISMATCH",

                    message:
                        "Firebase phone verification does not match the registered mobile number.",

                });

            }

        }


        /* =====================================================
           ALREADY VERIFIED
        ===================================================== */

        if (
            sessionRegistration.firebaseVerified ===
            true &&
            sessionRegistration.otpVerified ===
            true
        ) {

            return res.status(200).json({

                success:
                    true,

                code:
                    "FIREBASE_PHONE_ALREADY_VERIFIED",

                message:
                    "Mobile number is already verified.",

                verificationMethod:
                    "sms",

                deliveryMethod:
                    "firebase",

                firebasePhoneAuth:
                    true,

                firebaseVerified:
                    true,

                registrationId,

                otpVerified:
                    true,

                nextStep:
                    "/seller/register",

            });

        }


        /* =====================================================
           UPDATE DATABASE
           
           Only use verified field if it exists.
        ===================================================== */

        const registrationAttributes =
            registration.toJSON
                ? registration.toJSON()
                : registration;


        if (
            Object.prototype.hasOwnProperty.call(
                registrationAttributes,
                "verified"
            )
        ) {

            registration.verified =
                true;

        }


        /*
         * DO NOT create fields that do not exist
         * in the Sequelize model.
         *
         * If your model has:
         *
         * phoneVerified
         *
         * you may set it here.
         */


        await registration.save();


        /* =====================================================
           UPDATE SESSION
        ===================================================== */

        req.session.sellerRegistration = {

            ...sessionRegistration,

            registrationId,

            email:
                normalizeEmail(
                    registration.email
                ),

            phone:
                registrationPhone,

            verificationMethod:
                "sms",

            telegramLinked:
                false,

            telegramChatId:
                null,

            firebasePhoneAuth:
                true,

            firebaseUid:
                firebaseUid,

            firebasePhone:
                firebasePhone,

            firebaseVerified:
                true,

            otpVerified:
                true,

            otpVerifiedAt:
                new Date().toISOString(),

            otpAttempts:
                0,

            otpLockedUntil:
                null,

            /*
             * Firebase controls OTP.
             */
            otpSentAt:
                null,

            otpExpiresAt:
                null,

            resendAllowedAt:
                null,

        };


        await saveSession(req);


        /* =====================================================
           SUCCESS LOG
        ===================================================== */

        console.log(
            "=============================================="
        );

        console.log(
            "🔥 FIREBASE PHONE VERIFIED"
        );

        console.log(
            "Registration ID:",
            registrationId
        );

        console.log(
            "Firebase UID:",
            firebaseUid
        );

        console.log(
            "Provider:",
            signInProvider
        );

        console.log(
            "=============================================="
        );


        return res.status(200).json({

            success:
                true,

            code:
                "FIREBASE_PHONE_VERIFIED",

            message:
                "Mobile number verified successfully.",

            verificationMethod:
                "sms",

            deliveryMethod:
                "firebase",

            firebasePhoneAuth:
                true,

            firebaseVerified:
                true,

            registrationId,

            otpVerified:
                true,

            nextStep:
                "/seller/register",

        });

    } catch (error) {

        console.error(
            "❌ Firebase phone verification error:",
            error
        );

        return next(error);

    }

};


/* =========================================================
   RESEND SELLER OTP
   ---------------------------------------------------------
   EMAIL + TELEGRAM ONLY

   Firebase SMS resend:
   ---------------------------------------------------------
   MUST be done on frontend using Firebase.
========================================================= */

const resendSellerOtp = async (
    req,
    res,
    next
) => {

    try {

        if (!req.session) {

            return res.status(500).json({

                success: false,

                code:
                    "SESSION_NOT_CONFIGURED",

                message:
                    "Session is not configured.",

            });

        }


        const sessionRegistration =
            req.session.sellerRegistration;


        if (!sessionRegistration) {

            return res.status(403).json({

                success: false,

                code:
                    "REGISTRATION_SESSION_EXPIRED",

                message:
                    "Registration session expired. Please register again.",

            });

        }


        const verificationMethod =
            normalizeString(
                sessionRegistration.verificationMethod
            ).toLowerCase();


        /* =====================================================
           FIREBASE SMS
        ===================================================== */

        if (
            verificationMethod ===
            "sms"
        ) {

            const firebasePhone =
                sessionRegistration.firebasePhone ||
                toFirebaseIndianPhone(
                    sessionRegistration.phone
                );


            return res.status(400).json({

                success: false,

                code:
                    "USE_FIREBASE_PHONE_RESEND",

                message:
                    "Firebase SMS resend must be handled through Firebase Phone Authentication on the frontend.",

                verificationMethod:
                    "sms",

                deliveryMethod:
                    "firebase",

                firebasePhoneAuth:
                    true,

                firebasePhoneNumber:
                    firebasePhone,

            });

        }


        /* =====================================================
           ALREADY VERIFIED
        ===================================================== */

        if (
            sessionRegistration.otpVerified ===
            true
        ) {

            return res.status(400).json({

                success: false,

                code:
                    "OTP_ALREADY_VERIFIED",

                message:
                    "OTP has already been verified.",

            });

        }


        /* =====================================================
           REGISTRATION ID
        ===================================================== */

        const registrationId =
            Number(
                sessionRegistration.registrationId
            );


        if (
            !Number.isSafeInteger(
                registrationId
            ) ||
            registrationId <= 0
        ) {

            return res.status(403).json({

                success: false,

                code:
                    "REGISTRATION_ID_MISSING",

                message:
                    "Registration ID is missing from session.",

            });

        }


        const email =
            normalizeEmail(
                sessionRegistration.email
            );

        const phone =
            normalizePhone(
                sessionRegistration.phone
            );


        if (!isValidEmail(email)) {

            return res.status(400).json({

                success: false,

                code:
                    "INVALID_EMAIL",

                message:
                    "Registration email is invalid.",

            });

        }


        if (!isValidIndianPhone(phone)) {

            return res.status(400).json({

                success: false,

                code:
                    "INVALID_PHONE",

                message:
                    "Registration phone number is invalid.",

            });

        }


        if (
            ![
                "email",
                "telegram",
            ].includes(
                verificationMethod
            )
        ) {

            return res.status(400).json({

                success: false,

                code:
                    "INVALID_VERIFICATION_METHOD",

                message:
                    "Only email and Telegram OTP can be resent through this endpoint.",

            });

        }


        /* =====================================================
           TELEGRAM CHAT ID
           
           NEVER frontend.
        ===================================================== */

        let telegramChatId = null;


        if (
            verificationMethod ===
            "telegram"
        ) {

            const registration =
                await SellerRegistration.findByPk(

                    registrationId,

                    {
                        attributes: [
                            "id",
                            "telegramChatId",
                        ],

                        raw: true,
                    }

                );


            if (!registration) {

                return res.status(404).json({

                    success: false,

                    code:
                        "REGISTRATION_NOT_FOUND",

                    message:
                        "Seller registration was not found.",

                });

            }


            telegramChatId =
                normalizeTelegramChatId(
                    registration.telegramChatId
                );


            if (!telegramChatId) {

                return res.status(403).json({

                    success: false,

                    code:
                        "TELEGRAM_NOT_LINKED",

                    message:
                        "Telegram account has not been linked yet.",

                });

            }


            if (
                !isValidTelegramChatId(
                    telegramChatId
                )
            ) {

                return res.status(403).json({

                    success: false,

                    code:
                        "INVALID_TELEGRAM_CHAT_ID",

                    message:
                        "The linked Telegram chat ID is invalid.",

                });

            }

        }


        /* =====================================================
           LOCK
        ===================================================== */

        if (
            sessionRegistration.otpLockedUntil
        ) {

            const lockedUntil =
                new Date(
                    sessionRegistration.otpLockedUntil
                ).getTime();


            if (
                !Number.isNaN(lockedUntil) &&
                Date.now() < lockedUntil
            ) {

                const remainingSeconds =
                    Math.ceil(

                        (
                            lockedUntil -
                            Date.now()
                        ) / 1000

                    );


                return res.status(429).json({

                    success: false,

                    code:
                        "OTP_LOCKED",

                    message:
                        `Too many incorrect OTP attempts. Please wait ${Math.ceil(remainingSeconds / 60)} minutes.`,

                    remainingSeconds,

                    lockedUntil:
                        new Date(
                            lockedUntil
                        ).toISOString(),

                });

            }

        }


        /* =====================================================
           COOLDOWN
        ===================================================== */

        if (
            sessionRegistration.otpSentAt
        ) {

            const previousOtpSentAt =
                new Date(
                    sessionRegistration.otpSentAt
                ).getTime();


            if (
                !Number.isNaN(
                    previousOtpSentAt
                )
            ) {

                const secondsPassed =
                    Math.floor(

                        (
                            Date.now() -
                            previousOtpSentAt
                        ) / 1000

                    );


                if (
                    secondsPassed <
                    OTP_RESEND_SECONDS
                ) {

                    const remainingSeconds =
                        OTP_RESEND_SECONDS -
                        secondsPassed;


                    return res.status(429).json({

                        success: false,

                        code:
                            "OTP_COOLDOWN",

                        message:
                            `Please wait ${remainingSeconds} seconds before requesting another OTP.`,

                        cooldownSeconds:
                            remainingSeconds,

                    });

                }

            }

        }


        /* =====================================================
           RESEND SERVICE
        ===================================================== */

        const result =
            await resendOtp({

                registrationId,

                firstName:
                    sessionRegistration.firstName,

                lastName:
                    sessionRegistration.lastName,

                storeName:
                    sessionRegistration.storeName,

                email,

                phone,

                verificationMethod,

                telegramChatId,

            });


        if (!result) {

            const error =
                new Error(
                    "OTP resend service returned an invalid response."
                );

            error.code =
                "OTP_RESEND_INVALID_RESPONSE";

            throw error;

        }


        const newRegistrationId =
            Number(
                result.registrationId ||
                registrationId
            );


        if (
            !Number.isSafeInteger(
                newRegistrationId
            ) ||
            newRegistrationId <= 0
        ) {

            const error =
                new Error(
                    "OTP resend returned an invalid registration ID."
                );

            error.code =
                "INVALID_REGISTRATION_RESULT";

            throw error;

        }


        /* =====================================================
           NEW OTP TIMES
        ===================================================== */

        const otpSentAt =
            result.sentAt
                ? new Date(result.sentAt)
                : new Date();


        if (
            Number.isNaN(
                otpSentAt.getTime()
            )
        ) {

            const error =
                new Error(
                    "OTP resend returned an invalid sent time."
                );

            error.code =
                "OTP_INVALID_SENT_TIME";

            throw error;

        }


        const otpExpiresAt =
            result.expiresAt
                ? new Date(result.expiresAt)
                : new Date(

                    otpSentAt.getTime() +
                    OTP_EXPIRY_MINUTES *
                    60 *
                    1000

                );


        if (
            Number.isNaN(
                otpExpiresAt.getTime()
            )
        ) {

            const error =
                new Error(
                    "OTP service returned an invalid expiry time."
                );

            error.code =
                "OTP_INVALID_EXPIRY";

            throw error;

        }


        const resendAllowedAt =
            result.resendAllowedAt
                ? new Date(
                    result.resendAllowedAt
                )
                : new Date(

                    otpSentAt.getTime() +
                    OTP_RESEND_SECONDS *
                    1000

                );


        if (
            Number.isNaN(
                resendAllowedAt.getTime()
            )
        ) {

            const error =
                new Error(
                    "OTP service returned an invalid resend time."
                );

            error.code =
                "OTP_INVALID_RESEND_TIME";

            throw error;

        }


        /* =====================================================
           UPDATE SESSION
        ===================================================== */

        req.session.sellerRegistration = {

            ...sessionRegistration,

            registrationId:
                newRegistrationId,

            email,

            phone,

            verificationMethod,

            telegramChatId,

            telegramLinked:
                verificationMethod ===
                "telegram"
                    ? Boolean(
                        telegramChatId
                    )
                    : false,

            otpVerified:
                false,

            otpVerifiedAt:
                null,

            otpAttempts:
                0,

            otpLockedUntil:
                null,

            otpSentAt:
                otpSentAt.toISOString(),

            otpExpiresAt:
                otpExpiresAt.toISOString(),

            resendAllowedAt:
                resendAllowedAt.toISOString(),

            firebasePhoneAuth:
                false,

            firebaseUid:
                null,

            firebasePhone:
                null,

            firebaseVerified:
                false,

            maxAttempts:
                OTP_MAX_ATTEMPTS,

            lockMinutes:
                OTP_LOCK_MINUTES,

        };


        await saveSession(req);


        return res.status(200).json({

            success:
                true,

            message:
                verificationMethod ===
                "telegram"
                    ? "A new OTP has been sent successfully to your Telegram."
                    : "A new OTP has been sent successfully to your email.",

            verificationMethod,

            registrationId:
                newRegistrationId,

            expiresInMinutes:
                result.expiresInMinutes ||
                OTP_EXPIRY_MINUTES,

            otpExpiresAt:
                otpExpiresAt.toISOString(),

            resendCooldownSeconds:
                result.resendCooldownSeconds ||
                OTP_RESEND_SECONDS,

            resendAllowedAt:
                resendAllowedAt.toISOString(),

            attempts:
                0,

            maxAttempts:
                result.maxAttempts ||
                OTP_MAX_ATTEMPTS,

            attemptsReset:
                true,

            lockMinutes:
                result.lockMinutes ||
                OTP_LOCK_MINUTES,

        });

    } catch (error) {

        console.error(
            "❌ Resend seller OTP error:",
            error
        );


        if (
            [
                "TELEGRAM_OTP_SEND_FAILED",
                "TELEGRAM_SEND_FAILED",
                "EMAIL_OTP_SEND_FAILED",
                "EMAIL_SEND_FAILED",
            ].includes(
                error?.code
            )
        ) {

            return res.status(502).json({

                success: false,

                code:
                    error.code,

                message:
                    error.message ||
                    "Unable to send OTP. Please try again.",

            });

        }


        if (
            error?.code ===
            "REGISTRATION_NOT_FOUND"
        ) {

            return res.status(404).json({

                success: false,

                code:
                    "REGISTRATION_NOT_FOUND",

                message:
                    "Seller registration was not found. Please register again.",

            });

        }


        if (
            error?.code ===
            "OTP_RESEND_INVALID_RESPONSE"
        ) {

            return res.status(500).json({

                success: false,

                code:
                    "OTP_RESEND_INVALID_RESPONSE",

                message:
                    "OTP resend service returned an invalid response.",

            });

        }


        return next(error);

    }

};


/* =========================================================
   CHECK TELEGRAM LINK STATUS
========================================================= */

const checkSellerTelegramLinkStatus = async (
    req,
    res,
    next
) => {

    try {

        if (!req.session) {

            return res.status(500).json({

                success: false,

                code:
                    "SESSION_NOT_CONFIGURED",

                message:
                    "Session is not configured.",

            });

        }


        const sessionRegistration =
            req.session.sellerRegistration;


        if (!sessionRegistration) {

            return res.status(403).json({

                success: false,

                code:
                    "REGISTRATION_SESSION_EXPIRED",

                message:
                    "Registration session expired. Please register again.",

            });

        }


        /* =====================================================
           MUST BE TELEGRAM REGISTRATION
        ===================================================== */

        const sessionMethod =
            normalizeString(
                sessionRegistration.verificationMethod
            ).toLowerCase();


        if (
            sessionMethod !==
            "telegram"
        ) {

            return res.status(403).json({

                success: false,

                code:
                    "VERIFICATION_METHOD_MISMATCH",

                message:
                    "This registration is not configured for Telegram verification.",

            });

        }


        const sessionRegistrationId =
            String(
                sessionRegistration.registrationId ?? ""
            ).trim();


        if (
            !isValidRegistrationId(
                sessionRegistrationId
            )
        ) {

            return res.status(403).json({

                success: false,

                code:
                    "INVALID_REGISTRATION_ID",

                message:
                    "Invalid registration ID in session.",

            });

        }


        const queryRegistrationId =
            req.query?.registrationId
                ? String(
                    req.query.registrationId
                ).trim()
                : null;


        if (
            queryRegistrationId &&
            !isValidRegistrationId(
                queryRegistrationId
            )
        ) {

            return res.status(400).json({

                success: false,

                code:
                    "INVALID_REGISTRATION_ID",

                message:
                    "Invalid registration ID.",

            });

        }


        if (
            queryRegistrationId &&
            queryRegistrationId !==
                sessionRegistrationId
        ) {

            return res.status(403).json({

                success: false,

                code:
                    "REGISTRATION_SESSION_MISMATCH",

                message:
                    "The requested registration does not belong to the current session.",

            });

        }


        const registrationId =
            Number(
                sessionRegistrationId
            );


        const registration =
            await SellerRegistration.findByPk(
                registrationId,
                {
                    raw: true,
                }
            );


        if (!registration) {

            return res.status(404).json({

                success: false,

                code:
                    "REGISTRATION_NOT_FOUND",

                message:
                    "Seller registration was not found. Please register again.",

            });

        }


        /* =====================================================
           DB METHOD MUST ALSO BE TELEGRAM
        ===================================================== */

        const dbMethod =
            normalizeString(
                registration.verificationMethod
            ).toLowerCase();


        if (
            dbMethod !==
            "telegram"
        ) {

            return res.status(403).json({

                success: false,

                code:
                    "REGISTRATION_METHOD_MISMATCH",

                message:
                    "Database registration is not configured for Telegram verification.",

            });

        }


        /* =====================================================
           TELEGRAM CHAT ID
        ===================================================== */

        const telegramChatId =
            normalizeTelegramChatId(
                registration.telegramChatId
            );


        const telegramLinked =
            Boolean(
                telegramChatId
            );


        if (!telegramLinked) {

            return res.status(200).json({

                success:
                    true,

                linked:
                    false,

                otpSent:
                    false,

                registrationId:
                    registration.id,

                message:
                    "Telegram account has not been linked yet. Open the Telegram link and press START.",

            });

        }


        if (
            !isValidTelegramChatId(
                telegramChatId
            )
        ) {

            return res.status(500).json({

                success: false,

                code:
                    "INVALID_TELEGRAM_CHAT_ID",

                message:
                    "Invalid Telegram chat ID stored for this registration.",

            });

        }


        /* =====================================================
           LATEST TELEGRAM OTP
        ===================================================== */

        const latestOtp =
            await SellerOtp.findOne({

                where: {

                    registrationId:
                        registration.id,

                    verificationMethod:
                        "telegram",

                    verified:
                        false,

                },

                order: [
                    [
                        "createdAt",
                        "DESC",
                    ],
                ],

            });


        /* =====================================================
           UPDATE SESSION
        ===================================================== */

        req.session.sellerRegistration = {

            ...sessionRegistration,

            registrationId:
                registration.id,

            telegramLinked:
                true,

            telegramChatId:
                telegramChatId,

        };


        if (latestOtp) {

            req.session.sellerRegistration.otpSentAt =
                latestOtp.sentAt
                    ? new Date(
                        latestOtp.sentAt
                    ).toISOString()
                    : null;


            req.session.sellerRegistration.otpExpiresAt =
                latestOtp.expiresAt
                    ? new Date(
                        latestOtp.expiresAt
                    ).toISOString()
                    : null;


            req.session.sellerRegistration.resendAllowedAt =
                latestOtp.sentAt
                    ? new Date(

                        new Date(
                            latestOtp.sentAt
                        ).getTime() +
                        OTP_RESEND_SECONDS *
                        1000

                    ).toISOString()
                    : null;


            req.session.sellerRegistration.otpAttempts =
                Number(
                    latestOtp.attempts || 0
                );


            req.session.sellerRegistration.otpLockedUntil =
                latestOtp.lockedUntil
                    ? new Date(
                        latestOtp.lockedUntil
                    ).toISOString()
                    : null;

        }


        await saveSession(req);


        /* =====================================================
           LINKED BUT OTP NOT FOUND
        ===================================================== */

        if (!latestOtp) {

            return res.status(200).json({

                success:
                    true,

                linked:
                    true,

                otpSent:
                    false,

                registrationId:
                    registration.id,

                otpExpiresAt:
                    null,

                resendAllowedAt:
                    null,

                resendCooldownSeconds:
                    OTP_RESEND_SECONDS,

                message:
                    "Telegram account is linked, but OTP has not been created yet.",

            });

        }


        /* =====================================================
           SUCCESS
        ===================================================== */

        return res.status(200).json({

            success:
                true,

            linked:
                true,

            otpSent:
                true,

            registrationId:
                registration.id,

            otpExpiresAt:
                latestOtp.expiresAt
                    ? new Date(
                        latestOtp.expiresAt
                    ).toISOString()
                    : null,

            resendAllowedAt:
                latestOtp.sentAt
                    ? new Date(

                        new Date(
                            latestOtp.sentAt
                        ).getTime() +
                        OTP_RESEND_SECONDS *
                        1000

                    ).toISOString()
                    : null,

            resendCooldownSeconds:
                OTP_RESEND_SECONDS,

            attempts:
                Number(
                    latestOtp.attempts || 0
                ),

            maxAttempts:
                Number(
                    latestOtp.maxAttempts ||
                    OTP_MAX_ATTEMPTS
                ),

            lockedUntil:
                latestOtp.lockedUntil
                    ? new Date(
                        latestOtp.lockedUntil
                    ).toISOString()
                    : null,

            message:
                "Telegram account linked and OTP sent successfully.",

        });

    } catch (error) {

        console.error(
            "❌ Check seller Telegram link status error:",
            error
        );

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