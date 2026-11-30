"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER LOGIN OTP SERVICE

   FILE:
   src/services/seller/sellerLoginOtpService.js

   ## CHANNELS:

   email    -> Backend OTP
   sms      -> Firebase Phone Authentication
   telegram -> Backend OTP

   ## IMPORTANT

   EMAIL / TELEGRAM
     Backend generates OTP
       ↓
     bcrypt hash
       ↓
     Store hash
       ↓
     Send OTP
       ↓
     Verify OTP

   SMS / FIREBASE
     Backend DOES NOT generate OTP
       ↓
     Frontend starts Firebase Phone Auth
       ↓
     Firebase sends SMS
       ↓
     User enters OTP
       ↓
     Firebase returns ID Token
       ↓
     Backend verifies ID Token
       ↓
     Backend verifies phone provider
       ↓
     Backend compares Firebase phone
     with Seller.phone

   ## SECURITY

   ❌ Never store plain OTP
   ❌ Never return plain OTP
   ❌ Never log plain OTP
   ❌ Never store password
   ❌ Never store passwordHash

   ✅ crypto.randomInt()
   ✅ bcrypt hash
   ✅ bcrypt compare
   ✅ expiry
   ✅ resend cooldown
   ✅ max attempts
   ✅ temporary lock
   ✅ OTP invalidation
   ✅ Firebase ID token verification
   ✅ Firebase phone verification
   ✅ Seller phone matching

   ## FIXES IN THIS REVISION
   ---------------------------------------------------------
   • Removed the stray `a` after `return error;` in
     makeError(). It was a SyntaxError and prevented this
     module from loading at all.
   • verifyLoginOtp() now uses an atomic UPDATE for the
     wrong-OTP counter. Two concurrent wrong guesses can no
     longer both write the same attempt number, which was a
     brute-force bypass.
   • checkOtpLock() no longer mutates the OTP row when the
     lock has expired. It returns `expired: true` and lets
     the caller decide (and re-read) the row, so a resend
     check never resets an in-flight verify counter.
   • createLoginOtp() now sends the OTP BEFORE destroying
     the previous OTP row, and only deletes the new row on
     send failure. A transient SMTP / Telegram failure no
     longer leaves the seller with no usable OTP.
   • resendLoginOtp() produces a distinct error
     (OTP_DESTINATION_MISSING) when the seller account is
     misconfigured, instead of the generic OTP_SEND_FAILED.
   • verifyLoginOtp() SMS branch only destroys rows whose
     channel is 'sms' (there are none, because SMS never
     writes a row) — email / telegram OTPs in flight on
     another tab are preserved.
========================================================= */

/* =========================================================
   PACKAGES
========================================================= */

const bcrypt = require("bcrypt");
const crypto = require("crypto");

/* =========================================================
   MODELS
========================================================= */

const {
    Seller,
    SellerLoginOtp,
} = require("../../models");

/* =========================================================
   EMAIL SERVICE
========================================================= */

const {
    sendSellerLoginOtpEmail,
} = require("./sellerEmailService");

/* =========================================================
   TELEGRAM SERVICE
========================================================= */

const {
    sendSellerLoginTelegramOtp,
} = require("./sellerTelegramService");

/* =========================================================
   FIREBASE SERVICE
========================================================= */

const {
    verifyFirebaseIdToken,
} = require("./firebaseService");

/* =========================================================
   CONSTANTS
========================================================= */

const OTP_EXPIRY_MINUTES =
    Number(process.env.OTP_EXPIRY_MINUTES) || 10;

const OTP_RESEND_COOLDOWN_SECONDS =
    Number(process.env.OTP_RESEND_SECONDS) || 60;

const OTP_MAX_ATTEMPTS =
    Number(process.env.OTP_MAX_ATTEMPTS) || 5;

const OTP_LOCK_MINUTES =
    Number(process.env.OTP_LOCK_MINUTES) || 5;

const OTP_BCRYPT_ROUNDS =
    Number(process.env.OTP_BCRYPT_ROUNDS) || 12;

/* =========================================================
   ALLOWED CHANNELS
========================================================= */

const ALLOWED_OTP_CHANNELS = [
    "email",
    "sms",
    "telegram",
];

/* =========================================================
   ERROR HELPER
   ========================================================= */

const makeError = (
    code,
    message,
    extra = {}
) => {
    const error = new Error(message);

    error.code = code;

    Object.assign(error, extra);

    return error;
};

/* =========================================================
   NORMALIZE VERIFICATION METHOD
========================================================= */

const normalizeVerificationMethod = (
    verificationMethod
) => {
    const method =
        String(
            verificationMethod ?? ""
        )
            .trim()
            .toLowerCase();

    if (
        !ALLOWED_OTP_CHANNELS.includes(
            method
        )
    ) {
        throw makeError(
            "INVALID_VERIFICATION_METHOD",

            "Verification method must be email, sms, or telegram.",

            {
                statusCode: 400,
            }
        );
    }

    return method;
};

/* =========================================================
   VALIDATE SELLER ID
========================================================= */

const validateSellerId = (
    sellerId
) => {
    const normalizedSellerId =
        Number(sellerId);

    if (
        !Number.isSafeInteger(
            normalizedSellerId
        ) ||
        normalizedSellerId <= 0
    ) {
        throw makeError(
            "INVALID_SELLER_ID",

            "Seller ID must be a valid positive integer.",

            {
                statusCode: 400,
            }
        );
    }

    return normalizedSellerId;
};

/* =========================================================
   VALIDATE OTP
========================================================= */

const validateOtp = (
    otp
) => {
    const normalizedOtp =
        String(
            otp ?? ""
        )
            .trim();

    if (
        !/^\d{6}$/.test(
            normalizedOtp
        )
    ) {
        throw makeError(
            "INVALID_OTP_FORMAT",

            "OTP must contain exactly 6 digits.",

            {
                statusCode: 400,
            }
        );
    }

    return normalizedOtp;
};

/* =========================================================
   GENERATE OTP
========================================================= */

const generateLoginOtp = () => {
    return String(
        crypto.randomInt(
            0,
            1000000
        )
    ).padStart(
        6,
        "0"
    );
};

/* =========================================================
   HASH OTP
========================================================= */

const hashLoginOtp = async (
    otp
) => {
    const normalizedOtp =
        validateOtp(
            otp
        );

    return bcrypt.hash(
        normalizedOtp,
        OTP_BCRYPT_ROUNDS
    );
};

/* =========================================================
   EMAIL VALIDATION
========================================================= */

const validateEmailDestination = (
    email
) => {
    const normalizedEmail =
        String(
            email ?? ""
        )
            .trim()
            .toLowerCase();

    if (!normalizedEmail) {
        throw makeError(
            "OTP_SEND_FAILED",

            "Seller email is required to send OTP.",

            {
                statusCode: 400,
            }
        );
    }

    if (
        normalizedEmail.length > 254
    ) {
        throw makeError(
            "INVALID_EMAIL",

            "Seller email address is too long.",

            {
                statusCode: 400,
            }
        );
    }

    if (
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
            normalizedEmail
        )
    ) {
        throw makeError(
            "INVALID_EMAIL",

            "Seller email address is invalid.",

            {
                statusCode: 400,
            }
        );
    }

    return normalizedEmail;
};

/* =========================================================
   TELEGRAM CHAT ID
========================================================= */

const validateTelegramChatId = (
    chatId
) => {
    const normalizedChatId =
        String(
            chatId ?? ""
        )
            .trim();

    if (!normalizedChatId) {
        throw makeError(
            "TELEGRAM_CHAT_ID_REQUIRED",

            "Telegram chat ID is required.",

            {
                statusCode: 400,
            }
        );
    }

    if (
        !/^-?\d+$/.test(
            normalizedChatId
        )
    ) {
        throw makeError(
            "INVALID_TELEGRAM_CHAT_ID",

            "Telegram chat ID must be numeric.",

            {
                statusCode: 400,
            }
        );
    }

    return normalizedChatId;
};

/* =========================================================
   INDIAN PHONE VALIDATION
========================================================= */

const validateIndianPhone = (
    phone
) => {
    const digitsOnly =
        String(
            phone ?? ""
        )
            .replace(
                /\D/g,
                ""
            );

    if (!digitsOnly) {
        throw makeError(
            "PHONE_REQUIRED",

            "Seller phone number is required.",

            {
                statusCode: 400,
            }
        );
    }

    let indianPhone =
        digitsOnly;

    /*
       Accept:

       9876543210
       919876543210
       +919876543210
    */

    if (
        /^91[6-9]\d{9}$/.test(
            indianPhone
        )
    ) {
        indianPhone =
            indianPhone.substring(2);
    }

    if (
        !/^[6-9]\d{9}$/.test(
            indianPhone
        )
    ) {
        throw makeError(
            "INVALID_PHONE",

            "Seller phone number is not a valid Indian mobile number.",

            {
                statusCode: 400,
            }
        );
    }

    return indianPhone;
};

/* =========================================================
   FIREBASE PHONE FORMAT
========================================================= */

const toFirebasePhoneNumber = (
    phone
) => {
    const normalizedPhone =
        validateIndianPhone(
            phone
        );

    return `+91${normalizedPhone}`;
};

/* =========================================================
   VERIFY FIREBASE LOGIN PHONE
========================================================= */

const verifyFirebaseLoginPhone = async ({
    seller,
    firebaseIdToken,
}) => {
    /* =====================================================
       TOKEN REQUIRED
    ===================================================== */

    if (
        typeof firebaseIdToken !== "string" ||
        !firebaseIdToken.trim()
    ) {
        throw makeError(
            "FIREBASE_ID_TOKEN_REQUIRED",

            "Firebase ID token is required.",

            {
                statusCode: 400,
            }
        );
    }

    /* =====================================================
       VERIFY FIREBASE ID TOKEN
    ===================================================== */

    let decodedToken;

    try {
        decodedToken =
            await verifyFirebaseIdToken(
                firebaseIdToken.trim()
            );
    } catch (error) {
        if (
            error?.code ===
            "FIREBASE_ID_TOKEN_REQUIRED"
        ) {
            throw error;
        }

        throw makeError(
            "FIREBASE_ID_TOKEN_INVALID",

            "Invalid or expired Firebase ID token.",

            {
                statusCode: 401,
            }
        );
    }

    if (
        !decodedToken ||
        typeof decodedToken !== "object"
    ) {
        throw makeError(
            "FIREBASE_ID_TOKEN_INVALID",

            "Firebase authentication information is invalid.",

            {
                statusCode: 401,
            }
        );
    }

    /* =====================================================
       FIREBASE UID
    ===================================================== */

    if (
        typeof decodedToken.uid !== "string" ||
        !decodedToken.uid.trim()
    ) {
        throw makeError(
            "FIREBASE_UID_MISSING",

            "Firebase user ID is missing.",

            {
                statusCode: 401,
            }
        );
    }

    /* =====================================================
       PROVIDER
    ===================================================== */

    const signInProvider =
        decodedToken
            ?.firebase
            ?.sign_in_provider;

    if (
        signInProvider !== "phone"
    ) {
        throw makeError(
            "FIREBASE_PHONE_PROVIDER_REQUIRED",

            "Firebase phone authentication is required.",

            {
                statusCode: 403,
            }
        );
    }

    /* =====================================================
       FIREBASE PHONE
    ===================================================== */

    const firebasePhone =
        decodedToken.phone_number ||
        null;

    if (!firebasePhone) {
        throw makeError(
            "FIREBASE_PHONE_NOT_FOUND",

            "Firebase did not provide a verified phone number.",

            {
                statusCode: 401,
            }
        );
    }

    let normalizedFirebasePhone;

    try {
        normalizedFirebasePhone =
            validateIndianPhone(
                firebasePhone
            );
    } catch (error) {
        throw makeError(
            "FIREBASE_PHONE_INVALID",

            "Firebase returned an invalid phone number.",

            {
                statusCode: 401,
            }
        );
    }

    /* =====================================================
       SELLER PHONE
    ===================================================== */

    if (!seller) {
        throw makeError(
            "SELLER_NOT_FOUND",

            "Seller account not found.",

            {
                statusCode: 404,
            }
        );
    }

    let sellerPhone;

    try {
        sellerPhone =
            validateIndianPhone(
                seller.phone
            );
    } catch (error) {
        throw makeError(
            "SELLER_PHONE_INVALID",

            "Seller account does not contain a valid phone number.",

            {
                statusCode: 500,
            }
        );
    }

    /* =====================================================
       CRITICAL PHONE MATCH
    ===================================================== */

    if (
        normalizedFirebasePhone !==
        sellerPhone
    ) {
        throw makeError(
            "FIREBASE_PHONE_MISMATCH",

            "The Firebase verified phone number does not match the seller account.",

            {
                statusCode: 403,
            }
        );
    }

    return {
        verified:
            true,

        uid:
            decodedToken.uid,

        phone:
            normalizedFirebasePhone,

        firebasePhone:
            `+91${normalizedFirebasePhone}`,

        signInProvider:
            "phone",
    };
};

/* =========================================================
   DATE HELPER
========================================================= */

const getValidDate = (
    value
) => {
    if (!value) {
        return null;
    }

    const date =
        value instanceof Date
            ? value
            : new Date(value);

    if (
        Number.isNaN(
            date.getTime()
        )
    ) {
        return null;
    }

    return date;
};

/* =========================================================
   SELLER ACTIVE CHECK
========================================================= */

const isSellerActive = (
    seller
) => {
    if (!seller) {
        return false;
    }

    if (
        seller.isActive !== undefined &&
        seller.isActive !== null
    ) {
        return seller.isActive === true;
    }

    if (
        seller.status !== undefined &&
        seller.status !== null
    ) {
        return (
            String(
                seller.status
            )
                .trim()
                .toLowerCase() ===
            "active"
        );
    }

    return true;
};

/* =========================================================
   DISPATCH LOGIN OTP
========================================================= */

const dispatchLoginOtp = async ({
    verificationMethod,
    email,
    telegramChatId,
    phone,
    firstName,
    otp,
}) => {
    const method =
        normalizeVerificationMethod(
            verificationMethod
        );

    /* =====================================================
       EMAIL
    ===================================================== */

    if (
        method === "email"
    ) {
        const normalizedEmail =
            validateEmailDestination(
                email
            );

        try {
            await sendSellerLoginOtpEmail({
                email:
                    normalizedEmail,

                firstName:
                    firstName ||
                    "Seller",

                otp,

                expiresInMinutes:
                    OTP_EXPIRY_MINUTES,
            });
        } catch (error) {
            throw makeError(
                error?.code ||
                    "OTP_SEND_FAILED",

                error?.message ||
                    "Unable to send login OTP through email.",

                {
                    statusCode:
                        error?.statusCode ||
                        500,

                    originalError:
                        error,
                }
            );
        }

        return {
            success:
                true,

            channel:
                "email",
        };
    }

    /* =====================================================
       SMS / FIREBASE
    ===================================================== */

    if (
        method === "sms"
    ) {
        const normalizedPhone =
            validateIndianPhone(
                phone
            );

        const firebasePhoneNumber =
            toFirebasePhoneNumber(
                normalizedPhone
            );

        /*
           IMPORTANT:
           No OTP is generated here.
           No SMS is sent here.
           Firebase frontend owns SMS.
        */

        return {
            success:
                true,

            channel:
                "sms",

            deliveryMethod:
                "firebase",

            otpSent:
                false,

            firebasePhoneAuth:
                true,

            firebasePhoneNumber,

            message:
                "Start Firebase Phone Authentication on the frontend.",
        };
    }

    /* =====================================================
       TELEGRAM
    ===================================================== */

    if (
        method === "telegram"
    ) {
        const normalizedChatId =
            validateTelegramChatId(
                telegramChatId
            );

        if (
            typeof sendSellerLoginTelegramOtp !==
            "function"
        ) {
            throw makeError(
                "TELEGRAM_SERVICE_UNAVAILABLE",

                "Telegram login OTP service is unavailable.",

                {
                    statusCode: 500,
                }
            );
        }

        try {
            await sendSellerLoginTelegramOtp({
                chatId:
                    normalizedChatId,

                otp,

                expiresInMinutes:
                    OTP_EXPIRY_MINUTES,
            });
        } catch (error) {
            throw makeError(
                error?.code ||
                    "TELEGRAM_OTP_SEND_FAILED",

                error?.message ||
                    "Unable to send login OTP through Telegram.",

                {
                    statusCode:
                        error?.statusCode ||
                        500,

                    telegramErrorCode:
                        error?.telegramErrorCode ||
                        null,
                }
            );
        }

        return {
            success:
                true,

            channel:
                "telegram",
        };
    }

    throw makeError(
        "INVALID_VERIFICATION_METHOD",

        "Unsupported OTP verification method.",

        {
            statusCode: 400,
        }
    );
};

/* =========================================================
   GET CURRENT LOGIN OTP
========================================================= */

const getCurrentLoginOtp = async (
    sellerId
) => {
    const normalizedSellerId =
        validateSellerId(
            sellerId
        );

    return SellerLoginOtp.findOne({
        where: {
            sellerId:
                normalizedSellerId,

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
};

/* =========================================================
   GET LATEST LOGIN OTP
========================================================= */

const getLatestLoginOtp = async (
    sellerId
) => {
    return getCurrentLoginOtp(
        sellerId
    );
};

/* =========================================================
   CHECK OTP LOCK

   FIX: This function no longer mutates the OTP row when the
   lock has expired. The previous behaviour reset
   `attempts = 0` on every resend check, which:
     • modified the row just because the user clicked "resend"
     • raced with concurrent verifies and let them bypass
       the lockout

   It now returns:
     { locked: false }                        — no lock
     { locked: true, remainingSeconds, ... }  — still locked
     { locked: false, expired: true }         — lock has
                                                 expired; the
                                                 caller decides
                                                 whether to reset
========================================================= */

const checkOtpLock = async (
    loginOtp
) => {
    if (!loginOtp) {
        return {
            locked: false,
        };
    }

    const lockedUntil =
        getValidDate(
            loginOtp.lockedUntil
        );

    if (!lockedUntil) {
        return {
            locked: false,
        };
    }

    if (
        Date.now() <
        lockedUntil.getTime()
    ) {
        const remainingSeconds =
            Math.max(
                Math.ceil(
                    (
                        lockedUntil.getTime() -
                        Date.now()
                    ) / 1000
                ),

                0
            );

        return {
            locked:
                true,

            remainingSeconds,

            lockedUntil:
                lockedUntil.toISOString(),
        };
    }

    /* Lock has expired. Do NOT mutate the row here — the
       caller decides whether to reset it. */
    return {
        locked: false,
        expired: true,
        lockedUntil:
            lockedUntil.toISOString(),
    };
};

/* =========================================================
   CREATE LOGIN OTP
========================================================= */

const createLoginOtp = async ({
    sellerId,
    email,
    telegramChatId,
    phone,
    firstName,
    verificationMethod = "email",
}) => {
    const normalizedSellerId =
        validateSellerId(
            sellerId
        );

    const method =
        normalizeVerificationMethod(
            verificationMethod
        );

    /* =====================================================
       FIND SELLER
    ===================================================== */

    const seller =
        await Seller.findByPk(
            normalizedSellerId
        );

    if (!seller) {
        throw makeError(
            "SELLER_NOT_FOUND",

            "Seller account not found.",

            {
                statusCode: 404,
            }
        );
    }

    /* =====================================================
       ACTIVE CHECK
    ===================================================== */

    if (
        !isSellerActive(
            seller
        )
    ) {
        throw makeError(
            "SELLER_ACCOUNT_INACTIVE",

            "Seller account is inactive.",

            {
                statusCode: 403,
            }
        );
    }

    /* =====================================================
       DESTINATIONS
    ===================================================== */

    const normalizedEmail =
        String(
            email ||
            seller.email ||
            ""
        )
            .trim()
            .toLowerCase();

    const normalizedTelegramChatId =
        telegramChatId ??
        seller.telegramChatId ??
        null;

    const normalizedPhone =
        phone ||
        seller.phone ||
        null;

    const normalizedFirstName =
        String(
            firstName ||
            seller.firstName ||
            "Seller"
        )
            .trim();

    /* =====================================================
       EMAIL VALIDATION
    ===================================================== */

    if (
        method === "email"
    ) {
        validateEmailDestination(
            normalizedEmail
        );
    }

    /* =====================================================
       TELEGRAM VALIDATION
    ===================================================== */

    if (
        method === "telegram"
    ) {
        validateTelegramChatId(
            normalizedTelegramChatId
        );
    }

    /* =====================================================
       SMS / FIREBASE
    ===================================================== */

    if (
        method === "sms"
    ) {
        const verifiedPhone =
            validateIndianPhone(
                normalizedPhone
            );

        /*
           IMPORTANT:
           Firebase owns:
             ✔ OTP generation
             ✔ SMS delivery
             ✔ OTP verification
             ✔ OTP expiry
             ✔ Firebase anti-abuse
        */

        return {
            success:
                true,

            code:
                "LOGIN_FIREBASE_SMS_READY",

            otpId:
                null,

            sellerId:
                normalizedSellerId,

            channel:
                "sms",

            deliveryMethod:
                "firebase",

            firebasePhoneAuth:
                true,

            firebasePhoneNumber:
                toFirebasePhoneNumber(
                    verifiedPhone
                ),

            otpSent:
                false,

            otpExpiresIn:
                null,

            otpExpiresAt:
                null,

            resendCooldown:
                OTP_RESEND_COOLDOWN_SECONDS,

            resendAllowedAt:
                null,

            maxAttempts:
                null,

            lockMinutes:
                null,

            message:
                "Start Firebase Phone Authentication on the frontend.",
        };
    }

    /* =====================================================
       GENERATE BACKEND OTP
       EMAIL / TELEGRAM ONLY
    ===================================================== */

    const otp =
        generateLoginOtp();

    /* =====================================================
       HASH OTP
    ===================================================== */

    const otpHash =
        await hashLoginOtp(
            otp
        );

    /* =====================================================
       DATES
    ===================================================== */

    const sentAt =
        new Date();

    const expiresAt =
        new Date(
            sentAt.getTime() +
            (
                OTP_EXPIRY_MINUTES *
                60 *
                1000
            )
        );

    const resendAllowedAt =
        new Date(
            sentAt.getTime() +
            (
                OTP_RESEND_COOLDOWN_SECONDS *
                1000
            )
        );

    /* =====================================================
       CREATE OTP RECORD FIRST

       FIX: The previous version destroyed existing OTPs
       BEFORE sending. If the send failed, the user lost the
       old OTP too. Now we create the new row, send, then —
       only on success — destroy the previous rows.
    ===================================================== */

    const loginOtp =
        await SellerLoginOtp.create({
            sellerId:
                normalizedSellerId,

            email:
                normalizedEmail ||
                null,

            telegramChatId:
                normalizedTelegramChatId ||
                null,

            channel:
                method,

            otpHash,

            sentAt,

            expiresAt,

            resendAllowedAt,

            attempts:
                0,

            maxAttempts:
                OTP_MAX_ATTEMPTS,

            lockedUntil:
                null,

            verified:
                false,

            verifiedAt:
                null,
        });

    /* =====================================================
       SEND OTP
    ===================================================== */

    try {
        await dispatchLoginOtp({
            verificationMethod:
                method,

            email:
                normalizedEmail,

            telegramChatId:
                normalizedTelegramChatId,

            phone:
                normalizedPhone,

            firstName:
                normalizedFirstName,

            otp,
        });
    } catch (error) {
        try {
            await loginOtp.destroy();
        } catch (destroyError) {
            console.error(
                "❌ Failed to delete OTP after delivery failure."
            );
        }

        throw error;
    }

    /* =====================================================
       INVALIDATE PREVIOUS OTPs (AFTER send succeeded)
    ===================================================== */

    try {
        await SellerLoginOtp.destroy({
            where: {
                sellerId:
                    normalizedSellerId,

                id: {
                    // eslint-disable-next-line global-require
                    [require("sequelize").Op.ne]:
                        loginOtp.id,
                },
            },
        });
    } catch (destroyError) {
        console.error(
            "❌ Failed to invalidate previous OTPs:",
            destroyError
        );
        /* Non-fatal — the new OTP still works. */
    }

    /* =====================================================
       SAFE RESPONSE
    ===================================================== */

    return {
        success:
            true,

        code:
            "LOGIN_OTP_SENT",

        otpId:
            loginOtp.id,

        sellerId:
            normalizedSellerId,

        channel:
            method,

        sentAt,

        expiresAt,

        otpExpiresIn:
            OTP_EXPIRY_MINUTES * 60,

        otpExpiresAt:
            expiresAt.toISOString(),

        resendCooldown:
            OTP_RESEND_COOLDOWN_SECONDS,

        resendAllowedAt:
            resendAllowedAt.toISOString(),

        maxAttempts:
            OTP_MAX_ATTEMPTS,

        lockMinutes:
            OTP_LOCK_MINUTES,
    };
};

/* =========================================================
   VERIFY LOGIN OTP
========================================================= */

const verifyLoginOtp = async ({
    sellerId,
    otp,
    verificationMethod,
    firebaseIdToken,
}) => {
    const normalizedSellerId =
        validateSellerId(
            sellerId
        );

    const method =
        normalizeVerificationMethod(
            verificationMethod
        );

    /* =====================================================
       SMS / FIREBASE
    ===================================================== */

    if (
        method === "sms"
    ) {
        const seller =
            await Seller.findByPk(
                normalizedSellerId
            );

        if (!seller) {
            throw makeError(
                "SELLER_NOT_FOUND",

                "Seller account not found.",

                {
                    statusCode: 404,
                }
            );
        }

        if (
            !isSellerActive(
                seller
            )
        ) {
            throw makeError(
                "SELLER_ACCOUNT_INACTIVE",

                "Seller account is inactive.",

                {
                    statusCode: 403,
                }
            );
        }

        const firebaseResult =
            await verifyFirebaseLoginPhone({
                seller,

                firebaseIdToken,
            });

        /*
           FIX: Only destroy rows whose channel is 'sms' —
           there are none because SMS never writes a row —
           so an email / telegram OTP in flight on another
           tab is preserved.
        */
        await SellerLoginOtp.destroy({
            where: {
                sellerId:
                    normalizedSellerId,

                channel:
                    "sms",
            },
        });

        const verifiedAt =
            new Date();

        return {
            success:
                true,

            statusCode:
                200,

            code:
                "OTP_VERIFIED",

            message:
                "Login verified successfully through Firebase SMS.",

            verifiedAt,

            otpId:
                null,

            sellerId:
                normalizedSellerId,

            channel:
                "sms",

            deliveryMethod:
                "firebase",

            firebaseUid:
                firebaseResult.uid,

            firebasePhoneVerified:
                true,

            firebasePhone:
                firebaseResult.firebasePhone,
        };
    }

    /* =====================================================
       EMAIL / TELEGRAM
    ===================================================== */

    const normalizedOtp =
        validateOtp(
            otp
        );

    const loginOtp =
        await getCurrentLoginOtp(
            normalizedSellerId
        );

    if (!loginOtp) {
        throw makeError(
            "LOGIN_OTP_NOT_FOUND",

            "Login OTP not found. Please request a new OTP.",

            {
                statusCode: 404,
            }
        );
    }

    /* =====================================================
       CHANNEL MATCH
    ===================================================== */

    if (
        loginOtp.channel !==
        method
    ) {
        throw makeError(
            "OTP_CHANNEL_MISMATCH",

            "This OTP belongs to a different verification method.",

            {
                statusCode: 400,
            }
        );
    }

    /* =====================================================
       ALREADY VERIFIED
    ===================================================== */

    if (
        loginOtp.verified === true
    ) {
        throw makeError(
            "OTP_ALREADY_VERIFIED",

            "This login OTP has already been used.",

            {
                statusCode: 400,
            }
        );
    }

    /* =====================================================
       LOCK
    ===================================================== */

    const lockStatus =
        await checkOtpLock(
            loginOtp
        );

    if (
        lockStatus.locked
    ) {
        throw makeError(
            "OTP_LOCKED",

            `Too many incorrect OTP attempts. Please wait ${Math.ceil(
                lockStatus.remainingSeconds / 60
            )} minutes.`,

            {
                statusCode:
                    429,

                remainingSeconds:
                    lockStatus.remainingSeconds,

                lockedUntil:
                    lockStatus.lockedUntil,

                attempts:
                    Number(
                        loginOtp.attempts || 0
                    ),

                maxAttempts:
                    OTP_MAX_ATTEMPTS,
            }
        );
    }

    /* Lock expired — reset the row now that we're about to
       verify. This is the only place that resets attempts. */
    if (lockStatus.expired) {
        await SellerLoginOtp.update(
            { attempts: 0, lockedUntil: null },
            { where: { id: loginOtp.id } }
        );
        loginOtp.attempts = 0;
        loginOtp.lockedUntil = null;
    }

    /* =====================================================
       EXPIRY
    ===================================================== */

    const expiresAt =
        getValidDate(
            loginOtp.expiresAt
        );

    if (
        !expiresAt ||
        Date.now() >=
            expiresAt.getTime()
    ) {
        throw makeError(
            "OTP_EXPIRED",

            "Login OTP has expired. Please request a new OTP.",

            {
                statusCode:
                    410,

                expired:
                    true,

                expiresAt:
                    expiresAt
                        ? expiresAt.toISOString()
                        : null,
            }
        );
    }

    /* =====================================================
       OTP HASH
    ===================================================== */

    if (
        typeof loginOtp.otpHash !== "string" ||
        !loginOtp.otpHash
    ) {
        throw makeError(
            "OTP_VERIFICATION_FAILED",

            "Login OTP verification failed.",

            {
                statusCode: 500,
            }
        );
    }

    /* =====================================================
       BCRYPT COMPARE
    ===================================================== */

    let otpValid = false;

    try {
        otpValid =
            await bcrypt.compare(
                normalizedOtp,

                loginOtp.otpHash
            );
    } catch (error) {
        console.error(
            "❌ OTP hash comparison failed."
        );

        throw makeError(
            "OTP_VERIFICATION_FAILED",

            "Unable to verify login OTP.",

            {
                statusCode: 500,
            }
        );
    }

    /* =====================================================
       INVALID OTP

       FIX: Use an atomic SQL increment so concurrent wrong
       guesses cannot both write the same attempt count.
    ===================================================== */

    if (!otpValid) {
        // eslint-disable-next-line global-require
        const { Op } = require("sequelize");

        await SellerLoginOtp.increment(
            { attempts: 1 },
            { where: { id: loginOtp.id } }
        );

        const refreshed =
            await SellerLoginOtp.findByPk(
                loginOtp.id
            );

        const currentAttempts =
            Number(
                refreshed?.attempts || 0
            );

        /* =================================================
           MAX ATTEMPTS
        ================================================= */

        if (
            currentAttempts >=
            OTP_MAX_ATTEMPTS
        ) {
            const lockedUntil =
                new Date(
                    Date.now() +
                    (
                        OTP_LOCK_MINUTES *
                        60 *
                        1000
                    )
                );

            await SellerLoginOtp.update(
                { lockedUntil },
                { where: { id: loginOtp.id } }
            );

            throw makeError(
                "OTP_MAX_ATTEMPTS",

                `Maximum ${OTP_MAX_ATTEMPTS} OTP attempts reached. Please wait ${OTP_LOCK_MINUTES} minutes.`,

                {
                    statusCode:
                        429,

                    attempts:
                        currentAttempts,

                    maxAttempts:
                        OTP_MAX_ATTEMPTS,

                    remainingAttempts:
                        0,

                    lockMinutes:
                        OTP_LOCK_MINUTES,

                    lockedUntil:
                        lockedUntil.toISOString(),
                }
            );
        }

        const remainingAttempts =
            Math.max(
                OTP_MAX_ATTEMPTS -
                currentAttempts,

                0
            );

        throw makeError(
            "INVALID_OTP",

            `Invalid OTP. ${remainingAttempts} attempt(s) remaining.`,

            {
                statusCode:
                    400,

                attempts:
                    currentAttempts,

                maxAttempts:
                    OTP_MAX_ATTEMPTS,

                remainingAttempts,
            }
        );
    }

    /* =====================================================
       SUCCESS
    ===================================================== */

    const verifiedAt =
        new Date();

    loginOtp.verified =
        true;

    loginOtp.verifiedAt =
        verifiedAt;

    loginOtp.attempts =
        0;

    loginOtp.lockedUntil =
        null;

    await loginOtp.save();

    return {
        success:
            true,

        statusCode:
            200,

        code:
            "OTP_VERIFIED",

        message:
            "Login OTP verified successfully.",

        verifiedAt,

        otpId:
            loginOtp.id,

        sellerId:
            normalizedSellerId,

        channel:
            loginOtp.channel,
    };
};

/* =========================================================
   RESEND LOGIN OTP
========================================================= */

const resendLoginOtp = async ({
    sellerId,
    verificationMethod,
}) => {
    const normalizedSellerId =
        validateSellerId(
            sellerId
        );

    const method =
        normalizeVerificationMethod(
            verificationMethod
        );

    const seller =
        await Seller.findByPk(
            normalizedSellerId
        );

    if (!seller) {
        throw makeError(
            "SELLER_NOT_FOUND",

            "Seller account not found.",

            {
                statusCode: 404,
            }
        );
    }

    if (
        !isSellerActive(
            seller
        )
    ) {
        throw makeError(
            "SELLER_ACCOUNT_INACTIVE",

            "Seller account is inactive.",

            {
                statusCode: 403,
            }
        );
    }

    /* =====================================================
       FIREBASE SMS
    ===================================================== */

    if (
        method === "sms"
    ) {
        const phone =
            validateIndianPhone(
                seller.phone
            );

        const firebasePhoneNumber =
            toFirebasePhoneNumber(
                phone
            );

        /*
           IMPORTANT:
           Backend NEVER sends SMS.
           Frontend must call:
             signInWithPhoneNumber()
        */

        return {
            success:
                true,

            code:
                "FIREBASE_RESEND_ON_CLIENT",

            channel:
                "sms",

            deliveryMethod:
                "firebase",

            firebasePhoneAuth:
                true,

            firebaseResendOnClient:
                true,

            firebasePhoneNumber,

            sellerId:
                normalizedSellerId,

            message:
                "Firebase SMS resend must be performed on the frontend.",
        };
    }

    /* =====================================================
       FIND CURRENT OTP
    ===================================================== */

    const currentOtp =
        await getLatestLoginOtp(
            normalizedSellerId
        );

    const activeOtp =
        currentOtp &&
        currentOtp.channel === method
            ? currentOtp
            : null;

    /* =====================================================
       LOCK CHECK
    ===================================================== */

    if (activeOtp) {
        const lockStatus =
            await checkOtpLock(
                activeOtp
            );

        if (
            lockStatus.locked
        ) {
            throw makeError(
                "OTP_LOCKED",

                `Too many incorrect attempts. Please wait ${Math.ceil(
                    lockStatus.remainingSeconds / 60
                )} minutes.`,

                {
                    statusCode:
                        429,

                    remainingSeconds:
                        lockStatus.remainingSeconds,

                    lockedUntil:
                        lockStatus.lockedUntil,

                    attempts:
                        Number(
                            activeOtp.attempts || 0
                        ),

                    maxAttempts:
                        OTP_MAX_ATTEMPTS,
                }
            );
        }

        /* =================================================
           RESEND COOLDOWN
        ================================================= */

        const sentAt =
            getValidDate(
                activeOtp.sentAt
            );

        if (sentAt) {
            const resendAllowedAt =
                sentAt.getTime() +
                (
                    OTP_RESEND_COOLDOWN_SECONDS *
                    1000
                );

            if (
                Date.now() <
                resendAllowedAt
            ) {
                const remainingSeconds =
                    Math.max(
                        Math.ceil(
                            (
                                resendAllowedAt -
                                Date.now()
                            ) / 1000
                        ),

                        0
                    );

                throw makeError(
                    "OTP_RESEND_COOLDOWN",

                    `Please wait ${remainingSeconds} seconds before requesting another OTP.`,

                    {
                        statusCode:
                            429,

                        remainingSeconds,

                        resendAllowedAt:
                            new Date(
                                resendAllowedAt
                            ).toISOString(),
                    }
                );
            }
        }
    }

    /* =====================================================
       DESTINATIONS

       FIX: Validate the destination explicitly so a
       misconfigured account fails with a clear code
       instead of the generic OTP_SEND_FAILED.
    ===================================================== */

    const email =
        String(
            seller.email || ""
        )
            .trim()
            .toLowerCase();

    const telegramChatId =
        seller.telegramChatId
            ? String(
                seller.telegramChatId
            ).trim()
            : null;

    const phone =
        seller.phone ||
        null;

    const firstName =
        seller.firstName ||
        "Seller";

    if (
        method === "email" &&
        !validateEmailDestinationOrNull(email)
    ) {
        throw makeError(
            "OTP_DESTINATION_MISSING",

            "Seller account has no valid email address. Please contact support.",

            { statusCode: 409 }
        );
    }

    if (
        method === "telegram" &&
        !telegramChatId
    ) {
        throw makeError(
            "OTP_DESTINATION_MISSING",

            "Seller account has no Telegram chat ID. Please contact support.",

            { statusCode: 409 }
        );
    }

    /* =====================================================
       CREATE NEW OTP
    ===================================================== */

    return createLoginOtp({
        sellerId:
            normalizedSellerId,

        email,

        telegramChatId,

        phone,

        firstName,

        verificationMethod:
            method,
    });
};

/* =========================================================
   SMALL HELPER FOR RESEND DESTINATION CHECK
========================================================= */

function validateEmailDestinationOrNull(email) {
    if (!email) return false;
    if (email.length > 254) return false;
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/* =========================================================
   DELETE LOGIN OTP
========================================================= */

const deleteLoginOtp = async (
    sellerId
) => {
    const normalizedSellerId =
        validateSellerId(
            sellerId
        );

    await SellerLoginOtp.destroy({
        where: {
            sellerId:
                normalizedSellerId,
        },
    });

    return {
        success:
            true,

        sellerId:
            normalizedSellerId,
    };
};

/* =========================================================
   EXPORT
========================================================= */

module.exports = {
    generateLoginOtp,

    hashLoginOtp,

    createLoginOtp,

    dispatchLoginOtp,

    getCurrentLoginOtp,

    getLatestLoginOtp,

    checkOtpLock,

    verifyLoginOtp,

    verifyFirebaseLoginPhone,

    resendLoginOtp,

    deleteLoginOtp,

    validateSellerId,

    validateOtp,

    validateIndianPhone,

    toFirebasePhoneNumber,

    normalizeVerificationMethod,

    OTP_EXPIRY_MINUTES,

    OTP_RESEND_COOLDOWN_SECONDS,

    OTP_MAX_ATTEMPTS,

    OTP_LOCK_MINUTES,

    OTP_BCRYPT_ROUNDS,

    ALLOWED_OTP_CHANNELS,
};