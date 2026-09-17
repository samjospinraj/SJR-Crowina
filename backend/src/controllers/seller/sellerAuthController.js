"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER AUTH CONTROLLER

   FILE:
   src/controllers/seller/sellerAuthController.js

   AUTH FLOW
=========================================================

REGISTRATION

Seller Registration
        ↓
Create SellerRegistration
        ↓
Verify Email / Telegram / Firebase SMS
        ↓
sellerRegistration session = verified
        ↓
POST /api/seller/register
        ↓
Create Seller
        ↓
Login


LOGIN

POST /api/seller/login
        ↓
Email + Password
        ↓
Find Seller
        ↓
Seller.verificationMethod = SOURCE OF TRUTH
        ↓
Create SellerLogin
        ↓
Email / Telegram OTP
OR
Firebase SMS authentication
        ↓
sellerLogin SESSION
        ↓
STOP


POST /api/seller/login/verify-otp
        ↓
Email / Telegram
    → Backend OTP verification

SMS
    → Firebase ID Token
    → Firebase Admin verification
    → Phone provider verification
    → Firebase phone_number
    → Seller.phone match
        ↓
Update SellerLogin
        ↓
Regenerate session
        ↓
Create sellerAuth SESSION
        ↓
Generate JWT
        ↓
Seller Dashboard


RESEND

Email / Telegram
        ↓
Backend resend OTP

SMS
        ↓
Firebase frontend resend
        ↓
Backend DOES NOT send SMS


LOGOUT

Update SellerLogin
        ↓
Destroy session
        ↓
Clear cookie

=========================================================

IMPORTANT FIREBASE RULE
---------------------------------------------------------
Firebase Phone Auth verifies the SMS OTP on Firebase.

Backend does NOT receive or verify the SMS OTP.

Backend verifies:

1. Firebase ID token
2. Firebase UID
3. sign_in_provider === "phone"
4. decodedToken.phone_number
5. Firebase phone === Seller DB phone

Backend does NOT require:

decodedToken.phone_number_verified

========================================================= */


/* =========================================================
   MODELS
========================================================= */

const {
    Seller,
    SellerOtp,
    SellerRegistration,
    SellerLogin,
} = require("../../models");


/* =========================================================
   PACKAGES
========================================================= */

const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");


/* =========================================================
   LOGIN OTP SERVICE
========================================================= */

const {
    createLoginOtp,
    verifyLoginOtp,
    resendLoginOtp,
} = require("../../services/seller/sellerLoginOtpService");


/* =========================================================
   FIREBASE SERVICE
========================================================= */

const {
    verifyFirebasePhone,
} = require("../../services/seller/firebaseService");


/* =========================================================
   OTP CONFIGURATION
========================================================= */

const OTP_EXPIRY_MINUTES =
    Number(process.env.OTP_EXPIRY_MINUTES) || 10;

const OTP_RESEND_COOLDOWN_SECONDS =
    Number(process.env.OTP_RESEND_SECONDS) || 60;

const OTP_MAX_ATTEMPTS =
    Number(process.env.OTP_MAX_ATTEMPTS) || 5;

const OTP_LOCK_MINUTES =
    Number(process.env.OTP_LOCK_MINUTES) || 5;


/* =========================================================
   VALIDATION LIMITS
========================================================= */

const VALIDATION_LIMITS = {

    registrationId: {
        min: 1,
        max: Number.MAX_SAFE_INTEGER,
    },

    sellerId: {
        min: 1,
        max: Number.MAX_SAFE_INTEGER,
    },

    loginId: {
        min: 1,
        max: Number.MAX_SAFE_INTEGER,
    },

    firstName: {
        min: 1,
        max: 50,
    },

    lastName: {
        min: 1,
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
        min: 7,
        max: 15,
    },

    password: {
        min: 8,
        max: 128,
    },

    passwordHash: {
        min: 20,
        max: 255,
    },

    otp: {
        length: 6,
    },

    telegramChatId: {
        min: 1,
        max: 30,
    },

    verificationMethod: {
        min: 1,
        max: 20,
    },

    userAgent: {
        max: 1000,
    },

    ipAddress: {
        max: 100,
    },

};


/* =========================================================
   JWT CONFIGURATION
========================================================= */

const JWT_SECRET =
    process.env.JWT_SECRET;

const JWT_EXPIRES_IN =
    process.env.JWT_EXPIRES_IN || "7d";


if (!JWT_SECRET) {

    console.warn(
        "⚠️ JWT_SECRET is not configured in .env"
    );

}


/* =========================================================
   ALLOWED VERIFICATION METHODS
========================================================= */

const ALLOWED_VERIFICATION_METHODS = [
    "email",
    "sms",
    "telegram",
];


/* =========================================================
   REGEX
========================================================= */

const EMAIL_REGEX =
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const PHONE_REGEX =
    /^\d+$/;

const TELEGRAM_CHAT_ID_REGEX =
    /^-?\d+$/;

const OTP_REGEX =
    /^\d{6}$/;

const NAME_REGEX =
    /^[\p{L}][\p{L}\s'-]*$/u;

const STORE_NAME_REGEX =
    /^[\p{L}\p{N}\s&'().,_-]+$/u;


/* =========================================================
   SESSION SAVE
========================================================= */

const saveSession = (req) => {

    return new Promise((resolve, reject) => {

        if (!req.session) {

            return reject(
                new Error("Session is not configured.")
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
   SESSION DESTROY
========================================================= */

const destroySession = (req) => {

    return new Promise((resolve, reject) => {

        if (!req.session) {

            return resolve();

        }

        req.session.destroy((error) => {

            if (error) {

                return reject(error);

            }

            resolve();

        });

    });

};


/* =========================================================
   SESSION REGENERATE
========================================================= */

const regenerateSession = (req) => {

    return new Promise((resolve, reject) => {

        if (!req.session) {

            return reject(
                new Error("Session is not configured.")
            );

        }

        req.session.regenerate((error) => {

            if (error) {

                return reject(error);

            }

            resolve();

        });

    });

};


/* =========================================================
   NORMALIZERS
========================================================= */

const normalizeString = (value) => {

    return String(
        value ?? ""
    ).trim();

};


const normalizeEmail = (value) => {

    return String(
        value ?? ""
    )
        .trim()
        .toLowerCase();

};


const normalizePhone = (value) => {

    return String(
        value ?? ""
    )
        .replace(/\D/g, "");

};


/* =========================================================
   VALIDATION HELPERS
========================================================= */

const isLengthValid = (
    value,
    min,
    max
) => {

    const length =
        String(value).length;

    return (
        length >= min &&
        length <= max
    );

};


/* =========================================================
   POSITIVE INTEGER ID
========================================================= */

const validatePositiveIntegerId = (value) => {

    const normalized =
        Number(value);

    if (
        !Number.isSafeInteger(normalized)
    ) {

        return null;

    }

    if (
        normalized <
        VALIDATION_LIMITS.registrationId.min
    ) {

        return null;

    }

    if (
        normalized >
        VALIDATION_LIMITS.registrationId.max
    ) {

        return null;

    }

    return normalized;

};


/* =========================================================
   SELLER ID
========================================================= */

const validateSellerId = (value) => {

    const normalized =
        Number(value);

    if (
        !Number.isSafeInteger(normalized)
    ) {

        return null;

    }

    if (
        normalized <
        VALIDATION_LIMITS.sellerId.min
    ) {

        return null;

    }

    if (
        normalized >
        VALIDATION_LIMITS.sellerId.max
    ) {

        return null;

    }

    return normalized;

};


/* =========================================================
   LOGIN ID
========================================================= */

const validateLoginId = (value) => {

    const normalized =
        Number(value);

    if (
        !Number.isSafeInteger(normalized)
    ) {

        return null;

    }

    if (
        normalized <
        VALIDATION_LIMITS.loginId.min
    ) {

        return null;

    }

    if (
        normalized >
        VALIDATION_LIMITS.loginId.max
    ) {

        return null;

    }

    return normalized;

};


/* =========================================================
   EMAIL
========================================================= */

const validateEmail = (email) => {

    if (
        !isLengthValid(
            email,
            VALIDATION_LIMITS.email.min,
            VALIDATION_LIMITS.email.max
        )
    ) {

        return false;

    }

    return EMAIL_REGEX.test(email);

};


/* =========================================================
   PASSWORD
========================================================= */

const validatePassword = (password) => {

    return isLengthValid(
        password,
        VALIDATION_LIMITS.password.min,
        VALIDATION_LIMITS.password.max
    );

};


/* =========================================================
   OTP
========================================================= */

const validateOtp = (otp) => {

    return (
        typeof otp === "string" &&
        otp.length ===
            VALIDATION_LIMITS.otp.length &&
        OTP_REGEX.test(otp)
    );

};


/* =========================================================
   VERIFICATION METHOD
========================================================= */

const validateVerificationMethod = (method) => {

    if (
        !isLengthValid(
            method,
            VALIDATION_LIMITS.verificationMethod.min,
            VALIDATION_LIMITS.verificationMethod.max
        )
    ) {

        return false;

    }

    return ALLOWED_VERIFICATION_METHODS.includes(
        method
    );

};


/* =========================================================
   INDIAN MOBILE NORMALIZER
=========================================================

   Accepts:

   9791306300
   919791306300
   +919791306300
   00919791306300

   Returns:

   9791306300

========================================================= */

const normalizeIndianMobile = (value) => {

    let digits =
        normalizePhone(value);


    if (!digits) {

        return null;

    }


    /* -----------------------------------------------------
       0091XXXXXXXXXX
    ----------------------------------------------------- */

    if (
        digits.startsWith("0091")
    ) {

        digits =
            digits.substring(4);

    }


    /* -----------------------------------------------------
       91XXXXXXXXXX
    ----------------------------------------------------- */

    if (
        /^91[6-9]\d{9}$/.test(
            digits
        )
    ) {

        digits =
            digits.substring(2);

    }


    /* -----------------------------------------------------
       Final Indian mobile validation
    ----------------------------------------------------- */

    if (
        !/^[6-9]\d{9}$/.test(
            digits
        )
    ) {

        return null;

    }


    return digits;

};


/* =========================================================
   FIREBASE PHONE FORMAT
========================================================= */

const toFirebaseIndianPhone = (value) => {

    const mobile =
        normalizeIndianMobile(value);


    if (!mobile) {

        return null;

    }


    return `+91${mobile}`;

};


/* =========================================================
   REGISTRATION VERIFICATION METHOD
========================================================= */

const getRegistrationVerificationMethod = (
    registration,
    sessionRegistration
) => {

    const registrationMethod =
        normalizeString(
            registration?.verificationMethod
        ).toLowerCase();

    const sessionMethod =
        normalizeString(
            sessionRegistration?.verificationMethod
        ).toLowerCase();


    if (
        registrationMethod &&
        sessionMethod &&
        registrationMethod !==
            sessionMethod
    ) {

        return null;

    }


    return (
        registrationMethod ||
        sessionMethod ||
        ""
    );

};


/* =========================================================
   REGISTER SELLER
========================================================= */

const registerSeller = async (
    req,
    res,
    next
) => {

    let transaction = null;

    try {

        const {
            registrationId,
        } = req.body || {};


        /* =====================================================
           REGISTRATION ID
        ===================================================== */

        const normalizedRegistrationId =
            validatePositiveIntegerId(
                registrationId
            );


        if (
            normalizedRegistrationId === null
        ) {

            return res.status(400).json({

                success: false,

                code:
                    "INVALID_REGISTRATION_ID",

                field:
                    "registrationId",

                message:
                    "Registration ID must be a valid positive integer.",

            });

        }


        /* =====================================================
           SESSION
        ===================================================== */

        const sessionRegistration =
            req.session?.sellerRegistration;


        if (!sessionRegistration) {

            return res.status(403).json({

                success: false,

                code:
                    "REGISTRATION_SESSION_EXPIRED",

                message:
                    "Registration session expired. Please register again.",

            });

        }


        const sessionRegistrationId =
            validatePositiveIntegerId(
                sessionRegistration.registrationId
            );


        if (
            sessionRegistrationId === null ||
            sessionRegistrationId !==
                normalizedRegistrationId
        ) {

            return res.status(403).json({

                success: false,

                code:
                    "INVALID_REGISTRATION_SESSION",

                message:
                    "Invalid registration session.",

            });

        }


        /* =====================================================
           OTP VERIFIED
        ===================================================== */

        if (
            sessionRegistration.otpVerified !== true
        ) {

            return res.status(403).json({

                success: false,

                code:
                    "OTP_NOT_VERIFIED",

                message:
                    "Please verify your registration verification first.",

            });

        }


        /* =====================================================
           TRANSACTION
        ===================================================== */

        transaction =
            await Seller.sequelize.transaction();


        /* =====================================================
           FIND VERIFIED REGISTRATION
        ===================================================== */

        const registration =
            await SellerRegistration.findOne({

                where: {

                    id:
                        normalizedRegistrationId,

                    verified:
                        true,

                },

                transaction,

                lock:
                    transaction.LOCK.UPDATE,

            });


        if (!registration) {

            await transaction.rollback();

            transaction = null;

            return res.status(404).json({

                success: false,

                code:
                    "REGISTRATION_NOT_FOUND",

                message:
                    "Verified registration not found. Please register again.",

            });

        }


        /* =====================================================
           VERIFICATION METHOD
        ===================================================== */

        const registrationVerificationMethod =
            getRegistrationVerificationMethod(
                registration,
                sessionRegistration
            );


        if (
            !registrationVerificationMethod ||
            !validateVerificationMethod(
                registrationVerificationMethod
            )
        ) {

            await transaction.rollback();

            transaction = null;

            return res.status(400).json({

                success: false,

                code:
                    "INVALID_VERIFICATION_METHOD",

                field:
                    "verificationMethod",

                message:
                    "Registration verification method is invalid.",

            });

        }


        /* =====================================================
           EXPIRY
        ===================================================== */

        if (registration.expiresAt) {

            const expiresAt =
                new Date(
                    registration.expiresAt
                ).getTime();


            if (
                Number.isNaN(expiresAt)
            ) {

                await transaction.rollback();

                transaction = null;

                return res.status(400).json({

                    success: false,

                    code:
                        "INVALID_REGISTRATION_EXPIRY",

                    message:
                        "Registration expiry information is invalid.",

                });

            }


            if (
                Date.now() > expiresAt
            ) {

                await transaction.rollback();

                transaction = null;

                return res.status(410).json({

                    success: false,

                    code:
                        "REGISTRATION_EXPIRED",

                    message:
                        "Registration has expired. Please register again.",

                });

            }

        }


        /* =====================================================
           REGISTRATION DATA
        ===================================================== */

        const firstName =
            normalizeString(
                registration.firstName
            );

        const lastName =
            normalizeString(
                registration.lastName
            );

        const storeName =
            normalizeString(
                registration.storeName
            );

        const email =
            normalizeEmail(
                registration.email
            );

        const phone =
            normalizePhone(
                registration.phone
            );

        const passwordHash =
            normalizeString(
                registration.passwordHash
            );


        const rawTelegramChatId =
            registration.telegramChatId ??
            sessionRegistration.telegramChatId ??
            null;


        const telegramChatId =
            normalizeString(
                rawTelegramChatId
            );


        /* =====================================================
           FIELD VALIDATION
        ===================================================== */

        if (
            !isLengthValid(
                firstName,
                VALIDATION_LIMITS.firstName.min,
                VALIDATION_LIMITS.firstName.max
            ) ||
            !NAME_REGEX.test(firstName)
        ) {

            await transaction.rollback();

            transaction = null;

            return res.status(400).json({

                success: false,

                code:
                    "INVALID_FIRST_NAME",

                field:
                    "firstName",

                message:
                    "First name is invalid.",

            });

        }


        if (
            !isLengthValid(
                lastName,
                VALIDATION_LIMITS.lastName.min,
                VALIDATION_LIMITS.lastName.max
            ) ||
            !NAME_REGEX.test(lastName)
        ) {

            await transaction.rollback();

            transaction = null;

            return res.status(400).json({

                success: false,

                code:
                    "INVALID_LAST_NAME",

                field:
                    "lastName",

                message:
                    "Last name is invalid.",

            });

        }


        if (
            !isLengthValid(
                storeName,
                VALIDATION_LIMITS.storeName.min,
                VALIDATION_LIMITS.storeName.max
            ) ||
            !STORE_NAME_REGEX.test(storeName)
        ) {

            await transaction.rollback();

            transaction = null;

            return res.status(400).json({

                success: false,

                code:
                    "INVALID_STORE_NAME",

                field:
                    "storeName",

                message:
                    "Store name is invalid.",

            });

        }


        if (
            !validateEmail(email)
        ) {

            await transaction.rollback();

            transaction = null;

            return res.status(400).json({

                success: false,

                code:
                    "INVALID_EMAIL",

                field:
                    "email",

                message:
                    "Registration email is invalid.",

            });

        }


        if (
            !isLengthValid(
                phone,
                VALIDATION_LIMITS.phone.min,
                VALIDATION_LIMITS.phone.max
            ) ||
            !PHONE_REGEX.test(phone)
        ) {

            await transaction.rollback();

            transaction = null;

            return res.status(400).json({

                success: false,

                code:
                    "INVALID_PHONE",

                field:
                    "phone",

                message:
                    "Registration phone number is invalid.",

            });

        }


        /* =====================================================
           PASSWORD HASH VALIDATION
        ===================================================== */

        if (
            !isLengthValid(
                passwordHash,
                VALIDATION_LIMITS.passwordHash.min,
                VALIDATION_LIMITS.passwordHash.max
            )
        ) {

            await transaction.rollback();

            transaction = null;

            return res.status(400).json({

                success: false,

                code:
                    "INVALID_PASSWORD_HASH",

                message:
                    "Stored password information is invalid. Please register again.",

            });

        }


        if (
            !/^\$2[aby]\$\d{2}\$/.test(
                passwordHash
            )
        ) {

            await transaction.rollback();

            transaction = null;

            return res.status(400).json({

                success: false,

                code:
                    "INVALID_PASSWORD_HASH",

                message:
                    "Stored password information is invalid. Please register again.",

            });

        }


        /* =====================================================
           SMS PHONE VALIDATION
        ===================================================== */

        if (
            registrationVerificationMethod ===
            "sms"
        ) {

            const firebasePhone =
                toFirebaseIndianPhone(
                    phone
                );


            if (!firebasePhone) {

                await transaction.rollback();

                transaction = null;

                return res.status(400).json({

                    success: false,

                    code:
                        "INVALID_PHONE",

                    field:
                        "phone",

                    message:
                        "SMS verification requires a valid Indian mobile number.",

                });

            }

        }


        /* =====================================================
           TELEGRAM VALIDATION
        ===================================================== */

        if (
            registrationVerificationMethod ===
            "telegram"
        ) {

            if (
                !telegramChatId ||
                !isLengthValid(
                    telegramChatId,
                    VALIDATION_LIMITS.telegramChatId.min,
                    VALIDATION_LIMITS.telegramChatId.max
                ) ||
                !TELEGRAM_CHAT_ID_REGEX.test(
                    telegramChatId
                )
            ) {

                await transaction.rollback();

                transaction = null;

                return res.status(400).json({

                    success: false,

                    code:
                        "INVALID_TELEGRAM_CHAT_ID",

                    field:
                        "telegramChatId",

                    message:
                        "Telegram Chat ID is invalid.",

                });

            }

        }


        /* =====================================================
           VERIFIED FLAGS
        ===================================================== */

        const emailVerified =
            registrationVerificationMethod ===
            "email";

        const phoneVerified =
            registrationVerificationMethod ===
            "sms";


        /* =====================================================
           EXISTING EMAIL
        ===================================================== */

        const existingEmail =
            await Seller.findOne({

                where: {
                    email,
                },

                transaction,

                lock:
                    transaction.LOCK.UPDATE,

            });


        if (existingEmail) {

            await transaction.rollback();

            transaction = null;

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
           EXISTING PHONE
        ===================================================== */

        const existingPhone =
            await Seller.findOne({

                where: {
                    phone,
                },

                transaction,

                lock:
                    transaction.LOCK.UPDATE,

            });


        if (existingPhone) {

            await transaction.rollback();

            transaction = null;

            return res.status(409).json({

                success: false,

                code:
                    "SELLER_PHONE_EXISTS",

                field:
                    "phone",

                message:
                    "A seller account already exists with this phone number.",

            });

        }


        /* =====================================================
           EXISTING STORE
        ===================================================== */

        const existingStore =
            await Seller.findOne({

                where: {
                    storeName,
                },

                transaction,

                lock:
                    transaction.LOCK.UPDATE,

            });


        if (existingStore) {

            await transaction.rollback();

            transaction = null;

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
           TELEGRAM DUPLICATE
        ===================================================== */

        if (
            registrationVerificationMethod ===
            "telegram"
        ) {

            const existingTelegram =
                await Seller.findOne({

                    where: {
                        telegramChatId,
                    },

                    transaction,

                    lock:
                        transaction.LOCK.UPDATE,

                });


            if (existingTelegram) {

                await transaction.rollback();

                transaction = null;

                return res.status(409).json({

                    success: false,

                    code:
                        "SELLER_TELEGRAM_CHAT_ID_EXISTS",

                    field:
                        "telegramChatId",

                    message:
                        "This Telegram account is already connected to a seller account.",

                });

            }

        }


        /* =====================================================
           CREATE SELLER
        ===================================================== */

        const seller =
            await Seller.create({

                firstName,

                lastName,

                storeName,

                email,

                phone,

                passwordHash,

                telegramChatId:
                    registrationVerificationMethod ===
                    "telegram"
                        ? telegramChatId
                        : null,

                role:
                    "seller",

                emailVerified,

                phoneVerified,

                verificationMethod:
                    registrationVerificationMethod,

                status:
                    "active",

            }, {

                transaction,

            });


        /* =====================================================
           DELETE REGISTRATION OTP
        ===================================================== */

        await SellerOtp.destroy({

            where: {

                registrationId:
                    normalizedRegistrationId,

            },

            transaction,

        });


        /* =====================================================
           DELETE REGISTRATION
        ===================================================== */

        await SellerRegistration.destroy({

            where: {

                id:
                    normalizedRegistrationId,

            },

            transaction,

        });


        /* =====================================================
           COMMIT
        ===================================================== */

        await transaction.commit();

        transaction = null;


        /* =====================================================
           CLEAR REGISTRATION SESSION
        ===================================================== */

        if (req.session) {

            delete req.session.sellerRegistration;

            await saveSession(req);

        }


        /* =====================================================
           RESPONSE
        ===================================================== */

        return res.status(201).json({

            success: true,

            message:
                "Seller account created successfully. Please login.",

            redirectTo:
                "/seller/login",

            seller: {

                id:
                    seller.id,

                firstName:
                    seller.firstName,

                lastName:
                    seller.lastName,

                storeName:
                    seller.storeName,

                email:
                    seller.email,

                phone:
                    seller.phone,

                role:
                    seller.role,

                status:
                    seller.status,

                emailVerified:
                    seller.emailVerified,

                phoneVerified:
                    seller.phoneVerified,

                verificationMethod:
                    seller.verificationMethod,

                telegramChatId:
                    registrationVerificationMethod ===
                    "telegram"
                        ? seller.telegramChatId
                        : undefined,

            },

        });

    } catch (error) {

        if (
            transaction &&
            !transaction.finished
        ) {

            try {

                await transaction.rollback();

            } catch (rollbackError) {

                console.error(
                    "❌ Registration rollback error:",
                    rollbackError
                );

            }

        }


        if (
            error?.name ===
            "SequelizeUniqueConstraintError"
        ) {

            const fields =
                error?.fields || {};


            let code =
                "SELLER_ALREADY_EXISTS";

            let field;


            if (
                fields.email !== undefined
            ) {

                code =
                    "SELLER_EMAIL_EXISTS";

                field =
                    "email";

            } else if (
                fields.phone !== undefined
            ) {

                code =
                    "SELLER_PHONE_EXISTS";

                field =
                    "phone";

            } else if (
                fields.storeName !== undefined
            ) {

                code =
                    "SELLER_STORE_EXISTS";

                field =
                    "storeName";

            } else if (
                fields.telegramChatId !== undefined
            ) {

                code =
                    "SELLER_TELEGRAM_CHAT_ID_EXISTS";

                field =
                    "telegramChatId";

            }


            return res.status(409).json({

                success: false,

                code,

                ...(field
                    ? { field }
                    : {}),

                message:
                    "Seller account already exists with the supplied information.",

            });

        }


        if (
            error?.name ===
            "SequelizeValidationError"
        ) {

            return res.status(400).json({

                success: false,

                code:
                    "SELLER_VALIDATION_ERROR",

                message:
                    error.errors?.[0]?.message ||
                    "Invalid seller data.",

                errors:
                    error.errors?.map(
                        item => ({

                            field:
                                item.path,

                            message:
                                item.message,

                        })
                    ) || [],

            });

        }


        console.error(
            "❌ Seller registration error:",
            error
        );


        return next(error);

    }

};


/* =========================================================
   LOGIN SELLER - STEP 1
========================================================= */

const loginSeller = async (
    req,
    res,
    next
) => {

    let sellerLogin = null;

    try {

        const {
            email,
            password,
            verificationMethod:
                requestedVerificationMethod,
        } = req.body || {};


        /* =====================================================
           EMAIL
        ===================================================== */

        const normalizedEmail =
            normalizeEmail(email);


        if (
            !validateEmail(
                normalizedEmail
            )
        ) {

            return res.status(400).json({

                success: false,

                code:
                    "INVALID_EMAIL",

                field:
                    "email",

                message:
                    "Please provide a valid email address.",

            });

        }


        /* =====================================================
           PASSWORD
        ===================================================== */

        if (
            typeof password !== "string" ||
            !validatePassword(password)
        ) {

            return res.status(400).json({

                success: false,

                code:
                    "INVALID_PASSWORD_LENGTH",

                field:
                    "password",

                message:
                    `Password must be between ${VALIDATION_LIMITS.password.min} and ${VALIDATION_LIMITS.password.max} characters.`,

            });

        }


        /* =====================================================
           FIND SELLER
        ===================================================== */

        const seller =
            await Seller.findOne({

                where: {

                    email:
                        normalizedEmail,

                },

            });


        if (!seller) {

            return res.status(401).json({

                success: false,

                code:
                    "INVALID_LOGIN",

                message:
                    "Invalid email or password.",

            });

        }


        /* =====================================================
           STATUS
        ===================================================== */

        if (
            String(
                seller.status || ""
            )
                .trim()
                .toLowerCase() !==
            "active"
        ) {

            return res.status(403).json({

                success: false,

                code:
                    "SELLER_ACCOUNT_INACTIVE",

                message:
                    "Your seller account is not active. Please contact support.",

                status:
                    seller.status,

            });

        }


        /* =====================================================
           PASSWORD HASH
        ===================================================== */

        if (
            !seller.passwordHash
        ) {

            return res.status(500).json({

                success: false,

                code:
                    "PASSWORD_HASH_MISSING",

                message:
                    "Unable to login. Please contact support.",

            });

        }


        /* =====================================================
           PASSWORD VERIFY
        ===================================================== */

        let passwordValid =
            false;


        try {

            passwordValid =
                await bcrypt.compare(
                    password,
                    seller.passwordHash
                );

        } catch (error) {

            console.error(
                "❌ bcrypt comparison failed:",
                error
            );

            return res.status(500).json({

                success: false,

                code:
                    "PASSWORD_VERIFICATION_FAILED",

                message:
                    "Unable to verify password.",

            });

        }


        if (!passwordValid) {

            return res.status(401).json({

                success: false,

                code:
                    "INVALID_LOGIN",

                message:
                    "Invalid email or password.",

            });

        }


        /* =====================================================
           VERIFICATION METHOD
           
           Seller DB is source of truth.
        ===================================================== */

        const loginVerificationMethod =
            normalizeString(
                seller.verificationMethod || ""
            ).toLowerCase();


        if (
            !validateVerificationMethod(
                loginVerificationMethod
            )
        ) {

            return res.status(500).json({

                success: false,

                code:
                    "SELLER_VERIFICATION_METHOD_INVALID",

                message:
                    "Seller verification method is invalid or not configured.",

            });

        }


        /* =====================================================
           OPTIONAL CLIENT METHOD CHECK
        ===================================================== */

        const clientVerificationMethod =
            normalizeString(
                requestedVerificationMethod
            ).toLowerCase();


        if (
            clientVerificationMethod &&
            !validateVerificationMethod(
                clientVerificationMethod
            )
        ) {

            return res.status(400).json({

                success: false,

                code:
                    "INVALID_VERIFICATION_METHOD",

                field:
                    "verificationMethod",

                message:
                    "Invalid verification method.",

            });

        }


        if (
            clientVerificationMethod &&
            clientVerificationMethod !==
                loginVerificationMethod
        ) {

            return res.status(403).json({

                success: false,

                code:
                    "VERIFICATION_METHOD_MISMATCH",

                field:
                    "verificationMethod",

                message:
                    "Verification method does not match the seller account.",

            });

        }


        /* =====================================================
           TELEGRAM VALIDATION
        ===================================================== */

        if (
            loginVerificationMethod ===
            "telegram"
        ) {

            const telegramChatId =
                normalizeString(
                    seller.telegramChatId
                );


            if (
                !telegramChatId
            ) {

                return res.status(400).json({

                    success: false,

                    code:
                        "TELEGRAM_CHAT_ID_MISSING",

                    field:
                        "telegramChatId",

                    message:
                        "Telegram Chat ID is not configured for this seller.",

                });

            }


            if (
                !isLengthValid(
                    telegramChatId,
                    VALIDATION_LIMITS.telegramChatId.min,
                    VALIDATION_LIMITS.telegramChatId.max
                ) ||
                !TELEGRAM_CHAT_ID_REGEX.test(
                    telegramChatId
                )
            ) {

                return res.status(400).json({

                    success: false,

                    code:
                        "INVALID_TELEGRAM_CHAT_ID",

                    field:
                        "telegramChatId",

                    message:
                        "Seller Telegram Chat ID is invalid.",

                });

            }

        }


        /* =====================================================
           FIREBASE SMS
        ===================================================== */

        let firebasePhoneNumber = null;


        if (
            loginVerificationMethod ===
            "sms"
        ) {

            firebasePhoneNumber =
                toFirebaseIndianPhone(
                    seller.phone
                );


            if (!firebasePhoneNumber) {

                return res.status(400).json({

                    success: false,

                    code:
                        "INVALID_PHONE",

                    field:
                        "phone",

                    message:
                        "Seller phone number is not a valid Indian mobile number.",

                });

            }

        }


        /* =====================================================
           REMOVE OLD TEMP SESSION
        ===================================================== */

        if (req.session) {

            delete req.session.sellerLogin;

            delete req.session.sellerAuth;

            await saveSession(req);

        }


        /* =====================================================
           CREATE LOGIN RECORD
        ===================================================== */

        sellerLogin =
            await SellerLogin.create({

                sellerId:
                    seller.id,

                email:
                    seller.email,

                verificationMethod:
                    loginVerificationMethod,

                loginStartedAt:
                    new Date(),

                otpSentAt:
                    null,

                otpVerifiedAt:
                    null,

                loginAt:
                    null,

                logoutAt:
                    null,

                status:
                    "pending",

                ipAddress:
                    String(
                        req.ip || ""
                    ).slice(
                        0,
                        VALIDATION_LIMITS.ipAddress.max
                    ) || null,

                userAgent:
                    String(
                        req.get("user-agent") || ""
                    ).slice(
                        0,
                        VALIDATION_LIMITS.userAgent.max
                    ) || null,

            });


        /* =====================================================
           CREATE BACKEND OTP
           
           SMS DOES NOT USE BACKEND OTP.
        ===================================================== */

        let otpResult = null;


        if (
            loginVerificationMethod !==
            "sms"
        ) {

            try {

                otpResult =
                    await createLoginOtp({

                        sellerId:
                            seller.id,

                        email:
                            seller.email,

                        telegramChatId:
                            seller.telegramChatId ||
                            null,

                        phone:
                            seller.phone ||
                            null,

                        firstName:
                            seller.firstName ||
                            "Seller",

                        verificationMethod:
                            loginVerificationMethod,

                    });


                await sellerLogin.update({

                    otpSentAt:
                        otpResult?.otpSentAt ||
                        new Date(),

                });

            } catch (error) {

                console.error(
                    "❌ Login OTP creation failed:",
                    error
                );


                try {

                    await sellerLogin.update({

                        status:
                            "failed",

                    });

                } catch (updateError) {

                    console.error(
                        "❌ Failed to update SellerLogin:",
                        updateError
                    );

                }


                throw error;

            }

        }


        /* =====================================================
           TEMP LOGIN SESSION
        ===================================================== */

        const otpSentAt =
            loginVerificationMethod === "sms"
                ? null
                : (
                    otpResult?.otpSentAt ||
                    new Date().toISOString()
                );


        req.session.sellerLogin = {

            loginId:
                sellerLogin.id,

            sellerId:
                seller.id,

            email:
                seller.email,

            verificationMethod:
                loginVerificationMethod,

            otpVerified:
                false,

            otpAttempts:
                0,

            otpLockedUntil:
                null,

            otpSentAt,

            otpExpiresAt:
                loginVerificationMethod === "sms"
                    ? null
                    : otpResult?.otpExpiresAt,

            resendAllowedAt:
                loginVerificationMethod === "sms"
                    ? null
                    : otpResult?.resendAllowedAt,

            firebasePhoneNumber,

        };


        await saveSession(req);


        /* =====================================================
           RESPONSE
        ===================================================== */

        return res.status(200).json({

            success: true,

            message:
                loginVerificationMethod === "sms"
                    ? "Password verified. Continue with Firebase SMS verification."
                    : "Password verified. Login OTP has been sent.",

            nextStep:
                "/api/seller/login/verify-otp",

            loginId:
                sellerLogin.id,

            sellerId:
                seller.id,

            email:
                seller.email,

            verificationMethod:
                loginVerificationMethod,

            ...(loginVerificationMethod !== "sms"
                ? {

                    otpExpiresIn:
                        OTP_EXPIRY_MINUTES * 60,

                    otpExpiresAt:
                        otpResult?.otpExpiresAt,

                    resendCooldown:
                        OTP_RESEND_COOLDOWN_SECONDS,

                    resendAllowedAt:
                        otpResult?.resendAllowedAt,

                }
                : {

                    firebasePhoneAuth:
                        true,

                    firebasePhoneNumber,

                }),

            maxAttempts:
                OTP_MAX_ATTEMPTS,

            lockMinutes:
                OTP_LOCK_MINUTES,

        });

    } catch (error) {

        console.error(
            "❌ Seller login error:",
            error
        );


        if (
            error?.code ===
            "TELEGRAM_CHAT_ID_REQUIRED"
        ) {

            return res.status(400).json({

                success: false,

                code:
                    error.code,

                message:
                    error.message,

            });

        }


        if (
            error?.code ===
            "INVALID_TELEGRAM_CHAT_ID"
        ) {

            return res.status(400).json({

                success: false,

                code:
                    error.code,

                message:
                    error.message,

            });

        }


        if (
            error?.code ===
            "TELEGRAM_SERVICE_UNAVAILABLE"
        ) {

            return res.status(500).json({

                success: false,

                code:
                    error.code,

                message:
                    error.message,

            });

        }


        if (
            error?.code ===
            "TELEGRAM_OTP_SEND_FAILED"
        ) {

            return res.status(502).json({

                success: false,

                code:
                    error.code,

                message:
                    "Unable to send login OTP through Telegram. Please try again.",

            });

        }


        if (
            error?.code ===
            "OTP_SEND_FAILED"
        ) {

            return res.status(500).json({

                success: false,

                code:
                    error.code,

                message:
                    "Unable to send login OTP. Please try again.",

            });

        }


        return next(error);

    }

};


/* =========================================================
   VERIFY SELLER LOGIN OTP
========================================================= */

const verifySellerLoginOtp = async (
    req,
    res,
    next
) => {

    try {

        const {
            sellerId: requestedSellerId,

            email: requestedEmail,

            otp,

            verificationMethod:
                requestedVerificationMethod,

            firebaseIdToken,

        } = req.body || {};


        /* =====================================================
           TEMP LOGIN SESSION
        ===================================================== */

        const sellerLoginSession =
            req.session?.sellerLogin;


        if (!sellerLoginSession) {

            return res.status(403).json({

                success: false,

                code:
                    "LOGIN_SESSION_EXPIRED",

                message:
                    "Login session expired. Please login again.",

            });

        }


        /* =====================================================
           SESSION SELLER ID
        ===================================================== */

        const normalizedSellerId =
            validateSellerId(
                sellerLoginSession.sellerId
            );


        if (
            normalizedSellerId === null
        ) {

            return res.status(403).json({

                success: false,

                code:
                    "INVALID_LOGIN_SESSION",

                message:
                    "Invalid seller login session.",

            });

        }


        /* =====================================================
           SESSION LOGIN ID
        ===================================================== */

        const normalizedLoginId =
            validateLoginId(
                sellerLoginSession.loginId
            );


        if (
            normalizedLoginId === null
        ) {

            return res.status(403).json({

                success: false,

                code:
                    "INVALID_LOGIN_SESSION",

                message:
                    "Invalid seller login session.",

            });

        }


        /* =====================================================
           SESSION EMAIL
        ===================================================== */

        const normalizedEmail =
            normalizeEmail(
                sellerLoginSession.email
            );


        if (
            !validateEmail(
                normalizedEmail
            )
        ) {

            return res.status(403).json({

                success: false,

                code:
                    "INVALID_LOGIN_SESSION",

                message:
                    "Invalid seller login session.",

            });

        }


        /* =====================================================
           SESSION VERIFICATION METHOD
        ===================================================== */

        const normalizedVerificationMethod =
            normalizeString(
                sellerLoginSession.verificationMethod
            ).toLowerCase();


        if (
            !validateVerificationMethod(
                normalizedVerificationMethod
            )
        ) {

            return res.status(403).json({

                success: false,

                code:
                    "INVALID_LOGIN_SESSION",

                message:
                    "Invalid verification method in login session.",

            });

        }


        /* =====================================================
           OPTIONAL CLIENT SELLER ID CHECK
        ===================================================== */

        const clientSellerId =
            validateSellerId(
                requestedSellerId
            );


        if (
            requestedSellerId !== undefined &&
            requestedSellerId !== null &&
            requestedSellerId !== "" &&
            clientSellerId !== normalizedSellerId
        ) {

            return res.status(403).json({

                success: false,

                code:
                    "SELLER_SESSION_MISMATCH",

                message:
                    "Seller ID does not match the login session.",

            });

        }


        /* =====================================================
           OPTIONAL CLIENT EMAIL CHECK
        ===================================================== */

        const clientEmail =
            normalizeEmail(
                requestedEmail
            );


        if (
            requestedEmail !== undefined &&
            requestedEmail !== null &&
            requestedEmail !== "" &&
            clientEmail !== normalizedEmail
        ) {

            return res.status(403).json({

                success: false,

                code:
                    "EMAIL_SESSION_MISMATCH",

                message:
                    "Email does not match the login session.",

            });

        }


        /* =====================================================
           OPTIONAL CLIENT METHOD CHECK
        ===================================================== */

        const clientMethod =
            normalizeString(
                requestedVerificationMethod
            ).toLowerCase();


        if (
            requestedVerificationMethod !== undefined &&
            requestedVerificationMethod !== null &&
            requestedVerificationMethod !== "" &&
            clientMethod !== normalizedVerificationMethod
        ) {

            return res.status(403).json({

                success: false,

                code:
                    "VERIFICATION_METHOD_MISMATCH",

                message:
                    "Verification method does not match the login session.",

            });

        }


        /* =====================================================
           ALREADY VERIFIED
        ===================================================== */

        if (
            sellerLoginSession.otpVerified === true
        ) {

            return res.status(400).json({

                success: false,

                code:
                    "OTP_ALREADY_VERIFIED",

                message:
                    "Login verification has already been completed.",

            });

        }


        /* =====================================================
           INPUT
        ===================================================== */

        const normalizedOtp =
            normalizeString(
                otp
            );


        const normalizedFirebaseIdToken =
            normalizeString(
                firebaseIdToken
            );


        /* =====================================================
           SMS TOKEN REQUIRED
        ===================================================== */

        if (
            normalizedVerificationMethod ===
            "sms"
        ) {

            if (
                !normalizedFirebaseIdToken
            ) {

                return res.status(400).json({

                    success: false,

                    code:
                        "FIREBASE_ID_TOKEN_REQUIRED",

                    field:
                        "firebaseIdToken",

                    message:
                        "Firebase verification token is required.",

                });

            }

        } else {

            /* =================================================
               EMAIL / TELEGRAM OTP
            ================================================= */

            if (
                !validateOtp(
                    normalizedOtp
                )
            ) {

                return res.status(400).json({

                    success: false,

                    code:
                        "INVALID_OTP_FORMAT",

                    field:
                        "otp",

                    message:
                        "OTP must be exactly 6 digits.",

                });

            }

        }


        /* =====================================================
           FIND SELLER
           
           IMPORTANT:
           Seller comes from session + database.
           
           Never trust phone from request body.
        ===================================================== */

        const seller =
            await Seller.findOne({

                where: {

                    id:
                        normalizedSellerId,

                    email:
                        normalizedEmail,

                },

            });


        if (!seller) {

            return res.status(404).json({

                success: false,

                code:
                    "SELLER_NOT_FOUND",

                message:
                    "Seller account not found.",

            });

        }


        /* =====================================================
           SELLER STATUS
        ===================================================== */

        if (
            String(
                seller.status || ""
            )
                .trim()
                .toLowerCase() !==
            "active"
        ) {

            return res.status(403).json({

                success: false,

                code:
                    "SELLER_ACCOUNT_INACTIVE",

                message:
                    "Seller account is not active.",

                status:
                    seller.status,

            });

        }


        /* =====================================================
           SELLER DB METHOD MUST MATCH SESSION
        ===================================================== */

        const sellerDatabaseMethod =
            normalizeString(
                seller.verificationMethod
            ).toLowerCase();


        if (
            sellerDatabaseMethod !==
            normalizedVerificationMethod
        ) {

            return res.status(403).json({

                success: false,

                code:
                    "VERIFICATION_METHOD_MISMATCH",

                message:
                    "Seller verification method does not match the login session.",

            });

        }


        /* =====================================================
           FIND ACTIVE LOGIN RECORD
        ===================================================== */

        const activeLogin =
            await SellerLogin.findOne({

                where: {

                    id:
                        normalizedLoginId,

                    sellerId:
                        normalizedSellerId,

                    email:
                        seller.email,

                    verificationMethod:
                        normalizedVerificationMethod,

                    status:
                        "pending",

                },

            });


        if (!activeLogin) {

            return res.status(403).json({

                success: false,

                code:
                    "INVALID_LOGIN_SESSION",

                message:
                    "Invalid or expired seller login session.",

            });

        }


        /* =====================================================
           OTP VERIFICATION RESULT
        ===================================================== */

        let otpVerification = null;


        /* =====================================================
           FIREBASE SMS
        ===================================================== */

        if (
            normalizedVerificationMethod ===
            "sms"
        ) {

            /* =================================================
               SELLER DB PHONE
            ================================================= */

            const sellerMobile =
                normalizeIndianMobile(
                    seller.phone
                );


            if (!sellerMobile) {

                return res.status(400).json({

                    success: false,

                    code:
                        "INVALID_PHONE",

                    field:
                        "phone",

                    message:
                        "Seller phone number is invalid.",

                });

            }


            /* =================================================
               CANONICAL SELLER FIREBASE PHONE
            ================================================= */

            const sellerFirebasePhone =
                `+91${sellerMobile}`;


            /* =================================================
               SESSION FIREBASE PHONE CHECK

               IMPORTANT:

               Do NOT compare raw strings.

               Both are converted to canonical
               +91XXXXXXXXXX format.
            ================================================= */

            if (
                sellerLoginSession.firebasePhoneNumber
            ) {

                const sessionFirebasePhone =
                    toFirebaseIndianPhone(
                        sellerLoginSession.firebasePhoneNumber
                    );


                if (
                    !sessionFirebasePhone
                ) {

                    return res.status(403).json({

                        success: false,

                        code:
                            "INVALID_FIREBASE_PHONE_SESSION",

                        message:
                            "Invalid Firebase phone information in login session.",

                    });

                }


                if (
                    sessionFirebasePhone !==
                    sellerFirebasePhone
                ) {

                    console.error(
                        "❌ Firebase session phone mismatch:",
                        {
                            sessionFirebasePhone,

                            sellerFirebasePhone,
                        }
                    );


                    return res.status(403).json({

                        success: false,

                        code:
                            "FIREBASE_PHONE_SESSION_MISMATCH",

                        message:
                            "Firebase phone number does not match the login session.",

                    });

                }

            }


            /* =================================================
               VERIFY FIREBASE ID TOKEN
               
               Firebase service performs:

               1. ID token verification
               2. UID verification
               3. Phone provider verification
               4. Firebase phone extraction
               5. Seller DB phone comparison

               NO phone_number_verified claim required.
            ================================================= */

            try {

                const firebaseVerification =
                    await verifyFirebasePhone({

                        firebaseIdToken:
                            normalizedFirebaseIdToken,

                        registrationPhone:
                            seller.phone,

                    });


                /* =================================================
                   DEFENSE
                ================================================= */

                if (
                    !firebaseVerification ||
                    firebaseVerification.verified !== true
                ) {

                    const error =
                        new Error(
                            "Firebase phone verification failed."
                        );

                    error.code =
                        "FIREBASE_PHONE_VERIFICATION_FAILED";

                    throw error;

                }


                /* =================================================
                   TRUSTED FIREBASE UID
                ================================================= */

                const firebaseUid =
                    normalizeString(
                        firebaseVerification.uid
                    );


                if (!firebaseUid) {

                    const error =
                        new Error(
                            "Firebase UID was not returned."
                        );

                    error.code =
                        "FIREBASE_UID_MISSING";

                    throw error;

                }


                /* =================================================
                   TRUSTED FIREBASE PHONE
                   
                   Service returns:
                   
                   phone:
                   9791306300

                   firebasePhone:
                   +919791306300
                ================================================= */

                const firebasePhone =
                    toFirebaseIndianPhone(
                        firebaseVerification.phone ||
                        firebaseVerification.firebasePhone ||
                        firebaseVerification.phoneNumber
                    );


                if (!firebasePhone) {

                    const error =
                        new Error(
                            "Firebase phone number was not returned."
                        );

                    error.code =
                        "FIREBASE_PHONE_NOT_FOUND";

                    throw error;

                }


                /* =================================================
                   FINAL DEFENSE MATCH
                   
                   Compare canonical E.164 values.

                   +919791306300
                   ===
                   +919791306300
                ================================================= */

                if (
                    firebasePhone !==
                    sellerFirebasePhone
                ) {

                    console.error(
                        "❌ FINAL FIREBASE PHONE MISMATCH:",
                        {
                            firebasePhone,

                            sellerFirebasePhone,
                        }
                    );


                    const error =
                        new Error(
                            "Firebase phone number does not match seller phone."
                        );

                    error.code =
                        "FIREBASE_PHONE_MISMATCH";

                    throw error;

                }


                /* =================================================
                   SUCCESS
                ================================================= */

                otpVerification = {

                    success:
                        true,

                    verificationMethod:
                        "sms",

                    firebaseVerified:
                        true,

                    firebaseUid,

                    firebasePhone,

                    phoneVerified:
                        true,

                };


                console.log(
                    "✅ Firebase seller login verification successful:",
                    {
                        sellerId:
                            seller.id,

                        firebaseUid,

                        firebasePhone,

                        sellerPhone:
                            sellerMobile,

                    }
                );

            } catch (error) {

                console.error(
                    "❌ Firebase phone verification failed:",
                    {
                        code:
                            error?.code,

                        message:
                            error?.message,
                    }
                );


                /* =================================================
                   FIREBASE TOKEN REQUIRED
                ================================================= */

                if (
                    error?.code ===
                    "FIREBASE_ID_TOKEN_REQUIRED"
                ) {

                    return res.status(400).json({

                        success: false,

                        code:
                            error.code,

                        field:
                            "firebaseIdToken",

                        message:
                            error.message,

                    });

                }


                /* =================================================
                   INVALID FIREBASE TOKEN
                ================================================= */

                if (
                    error?.code ===
                    "FIREBASE_ID_TOKEN_INVALID"
                ) {

                    return res.status(401).json({

                        success: false,

                        code:
                            error.code,

                        field:
                            "firebaseIdToken",

                        message:
                            error.message,

                    });

                }


                /* =================================================
                   FIREBASE UID
                ================================================= */

                if (
                    error?.code ===
                    "FIREBASE_UID_MISSING"
                ) {

                    return res.status(401).json({

                        success: false,

                        code:
                            error.code,

                        message:
                            error.message,

                    });

                }


                /* =================================================
                   PHONE PROVIDER
                ================================================= */

                if (
                    error?.code ===
                    "FIREBASE_PHONE_PROVIDER_REQUIRED"
                ) {

                    return res.status(403).json({

                        success: false,

                        code:
                            error.code,

                        message:
                            error.message,

                    });

                }


                /* =================================================
                   FIREBASE PHONE NOT FOUND
                ================================================= */

                if (
                    error?.code ===
                    "FIREBASE_PHONE_NOT_FOUND"
                ) {

                    return res.status(401).json({

                        success: false,

                        code:
                            error.code,

                        message:
                            error.message,

                    });

                }


                /* =================================================
                   FIREBASE PHONE INVALID
                ================================================= */

                if (
                    error?.code ===
                    "FIREBASE_PHONE_INVALID"
                ) {

                    return res.status(401).json({

                        success: false,

                        code:
                            error.code,

                        message:
                            error.message,

                    });

                }


                /* =================================================
                   SELLER PHONE REQUIRED
                ================================================= */

                if (
                    error?.code ===
                    "SELLER_PHONE_REQUIRED"
                ) {

                    return res.status(400).json({

                        success: false,

                        code:
                            error.code,

                        field:
                            "phone",

                        message:
                            error.message,

                    });

                }


                /* =================================================
                   SELLER PHONE INVALID
                ================================================= */

                if (
                    error?.code ===
                    "SELLER_PHONE_INVALID"
                ) {

                    return res.status(400).json({

                        success: false,

                        code:
                            error.code,

                        field:
                            "phone",

                        message:
                            error.message,

                    });

                }


                /* =================================================
                   PHONE MISMATCH
                ================================================= */

                if (
                    error?.code ===
                    "FIREBASE_PHONE_MISMATCH"
                ) {

                    return res.status(403).json({

                        success: false,

                        code:
                            error.code,

                        message:
                            error.message,

                    });

                }


                /* =================================================
                   VERIFICATION FAILED
                ================================================= */

                if (
                    error?.code ===
                    "FIREBASE_PHONE_VERIFICATION_FAILED"
                ) {

                    return res.status(403).json({

                        success: false,

                        code:
                            error.code,

                        message:
                            error.message,

                    });

                }


                return next(error);

            }

        }


        /* =====================================================
           EMAIL / TELEGRAM BACKEND OTP
        ===================================================== */

        else {

            try {

                otpVerification =
                    await verifyLoginOtp({

                        sellerId:
                            normalizedSellerId,

                        otp:
                            normalizedOtp,

                        verificationMethod:
                            normalizedVerificationMethod,

                    });

            } catch (error) {

                /* =============================================
                   OTP LOCK
                ============================================= */

                if (
                    error.code ===
                    "OTP_LOCKED"
                ) {

                    req.session.sellerLogin = {

                        ...sellerLoginSession,

                        otpAttempts:
                            error.attempts ||
                            OTP_MAX_ATTEMPTS,

                        otpLockedUntil:
                            error.lockedUntil,

                    };


                    await saveSession(req);


                    return res.status(429).json({

                        success: false,

                        code:
                            "OTP_LOCKED",

                        message:
                            error.message,

                        attempts:
                            error.attempts,

                        maxAttempts:
                            error.maxAttempts ||
                            OTP_MAX_ATTEMPTS,

                        remainingSeconds:
                            error.remainingSeconds,

                        lockedUntil:
                            error.lockedUntil,

                    });

                }


                /* =============================================
                   MAX ATTEMPTS
                ============================================= */

                if (
                    error.code ===
                    "OTP_MAX_ATTEMPTS"
                ) {

                    req.session.sellerLogin = {

                        ...sellerLoginSession,

                        otpAttempts:
                            OTP_MAX_ATTEMPTS,

                        otpLockedUntil:
                            error.lockedUntil,

                    };


                    await saveSession(req);


                    return res.status(429).json({

                        success: false,

                        code:
                            "OTP_MAX_ATTEMPTS",

                        message:
                            error.message,

                        attempts:
                            OTP_MAX_ATTEMPTS,

                        maxAttempts:
                            OTP_MAX_ATTEMPTS,

                        remainingAttempts:
                            0,

                        lockMinutes:
                            OTP_LOCK_MINUTES,

                        lockedUntil:
                            error.lockedUntil,

                    });

                }


                /* =============================================
                   INVALID OTP
                ============================================= */

                if (
                    error.code ===
                    "INVALID_OTP"
                ) {

                    req.session.sellerLogin = {

                        ...sellerLoginSession,

                        otpAttempts:
                            error.attempts ||
                            0,

                    };


                    await saveSession(req);


                    return res.status(400).json({

                        success: false,

                        code:
                            "INVALID_OTP",

                        message:
                            error.message,

                        attempts:
                            error.attempts,

                        maxAttempts:
                            error.maxAttempts ||
                            OTP_MAX_ATTEMPTS,

                        remainingAttempts:
                            error.remainingAttempts,

                    });

                }


                /* =============================================
                   EXPIRED
                ============================================= */

                if (
                    error.code ===
                    "OTP_EXPIRED"
                ) {

                    return res.status(410).json({

                        success: false,

                        code:
                            "OTP_EXPIRED",

                        message:
                            "Login OTP has expired. Please request a new OTP.",

                        expired:
                            true,

                    });

                }


                /* =============================================
                   OTP NOT FOUND
                ============================================= */

                if (
                    error.code ===
                    "LOGIN_OTP_NOT_FOUND"
                ) {

                    return res.status(404).json({

                        success: false,

                        code:
                            "LOGIN_OTP_NOT_FOUND",

                        message:
                            error.message,

                    });

                }


                /* =============================================
                   ALREADY VERIFIED
                ============================================= */

                if (
                    error.code ===
                    "OTP_ALREADY_VERIFIED"
                ) {

                    return res.status(400).json({

                        success: false,

                        code:
                            "OTP_ALREADY_VERIFIED",

                        message:
                            error.message,

                    });

                }


                throw error;

            }

        }


        /* =====================================================
           VERIFICATION DEFENSE
        ===================================================== */

        if (
            !otpVerification ||
            otpVerification.success !== true
        ) {

            console.error(
                "❌ Login verification did not return success=true."
            );


            return res.status(400).json({

                success: false,

                code:
                    "OTP_VERIFICATION_FAILED",

                message:
                    "Login verification failed.",

            });

        }


        /* =====================================================
           JWT SECRET
        ===================================================== */

        if (!JWT_SECRET) {

            return res.status(500).json({

                success: false,

                code:
                    "JWT_SECRET_MISSING",

                message:
                    "Authentication configuration is missing.",

            });

        }


        /* =====================================================
           UPDATE LOGIN RECORD
        ===================================================== */

        const [updatedRows] =
            await SellerLogin.update(

                {

                    otpVerifiedAt:
                        new Date(),

                    loginAt:
                        new Date(),

                    status:
                        "success",

                },

                {

                    where: {

                        id:
                            activeLogin.id,

                        sellerId:
                            normalizedSellerId,

                        email:
                            seller.email,

                        verificationMethod:
                            normalizedVerificationMethod,

                        status:
                            "pending",

                    },

                }

            );


        if (
            updatedRows !== 1
        ) {

            return res.status(500).json({

                success: false,

                code:
                    "LOGIN_RECORD_UPDATE_FAILED",

                message:
                    "Unable to complete login.",

            });

        }


        /* =====================================================
           JWT
        ===================================================== */

        const token =
            jwt.sign(

                {

                    sellerId:
                        seller.id,

                    role:
                        seller.role,

                    email:
                        seller.email,

                },

                JWT_SECRET,

                {

                    expiresIn:
                        JWT_EXPIRES_IN,

                    audience:
                        "sjr-crownia-seller",

                    issuer:
                        "sjr-crownia",

                    subject:
                        String(
                            seller.id
                        ),

                }

            );


        /* =====================================================
           SESSION FIXATION PROTECTION
        ===================================================== */

        await regenerateSession(req);


        /* =====================================================
           AUTHENTICATED SESSION
        ===================================================== */

        req.session.sellerAuth = {

            sellerId:
                seller.id,

            role:
                seller.role,

            email:
                seller.email,

            authenticated:
                true,

            loginId:
                activeLogin.id,

            loginAt:
                new Date().toISOString(),

        };


        await saveSession(req);


        console.log(
            "✅ Seller authenticated successfully."
        );


        /* =====================================================
           RESPONSE
        ===================================================== */

        return res.status(200).json({

            success: true,

            message:
                "Login successful.",

            token,

            tokenType:
                "Bearer",

            expiresIn:
                JWT_EXPIRES_IN,

            redirectTo:
                "/seller/dashboard",

            seller: {

                id:
                    seller.id,

                firstName:
                    seller.firstName,

                lastName:
                    seller.lastName,

                storeName:
                    seller.storeName,

                email:
                    seller.email,

                phone:
                    seller.phone,

                role:
                    seller.role,

                status:
                    seller.status,

                emailVerified:
                    seller.emailVerified,

                phoneVerified:
                    seller.phoneVerified,

                verificationMethod:
                    seller.verificationMethod,

                telegramChatId:
                    normalizedVerificationMethod ===
                    "telegram"
                        ? seller.telegramChatId
                        : undefined,

            },

        });

    } catch (error) {

        console.error(
            "❌ Verify seller login error:",
            error
        );


        return next(error);

    }

};


/* =========================================================
   RESEND SELLER LOGIN OTP
========================================================= */

const resendSellerLoginOtp = async (
    req,
    res,
    next
) => {

    try {

        const sellerLogin =
            req.session?.sellerLogin;


        if (!sellerLogin) {

            return res.status(403).json({

                success: false,

                code:
                    "LOGIN_SESSION_EXPIRED",

                message:
                    "Login session expired. Please login again.",

            });

        }


        /* =====================================================
           ALREADY AUTHENTICATED
        ===================================================== */

        if (
            req.session?.sellerAuth?.authenticated === true
        ) {

            return res.status(400).json({

                success: false,

                code:
                    "ALREADY_AUTHENTICATED",

                message:
                    "Seller is already logged in.",

            });

        }


        /* =====================================================
           SELLER ID
        ===================================================== */

        const sellerId =
            validateSellerId(
                sellerLogin.sellerId
            );


        if (
            sellerId === null
        ) {

            return res.status(403).json({

                success: false,

                code:
                    "INVALID_LOGIN_SESSION",

                message:
                    "Invalid seller login session.",

            });

        }


        /* =====================================================
           EMAIL
        ===================================================== */

        const sessionEmail =
            normalizeEmail(
                sellerLogin.email
            );


        if (
            !validateEmail(
                sessionEmail
            )
        ) {

            return res.status(403).json({

                success: false,

                code:
                    "INVALID_LOGIN_SESSION",

                message:
                    "Invalid seller login session.",

            });

        }


        /* =====================================================
           VERIFICATION METHOD
        ===================================================== */

        const sessionVerificationMethod =
            normalizeString(
                sellerLogin.verificationMethod
            ).toLowerCase();


        if (
            !validateVerificationMethod(
                sessionVerificationMethod
            )
        ) {

            return res.status(403).json({

                success: false,

                code:
                    "INVALID_LOGIN_SESSION",

                message:
                    "Invalid verification method in login session.",

            });

        }


        /* =====================================================
           LOGIN ID
        ===================================================== */

        const loginId =
            validateLoginId(
                sellerLogin.loginId
            );


        if (
            loginId === null
        ) {

            return res.status(403).json({

                success: false,

                code:
                    "INVALID_LOGIN_SESSION",

                message:
                    "Invalid seller login session.",

            });

        }


        /* =====================================================
           FIND SELLER
        ===================================================== */

        const seller =
            await Seller.findOne({

                where: {

                    id:
                        sellerId,

                    email:
                        sessionEmail,

                },

            });


        if (!seller) {

            return res.status(404).json({

                success: false,

                code:
                    "SELLER_NOT_FOUND",

                message:
                    "Seller account not found.",

            });

        }


        /* =====================================================
           DB METHOD MUST MATCH SESSION
        ===================================================== */

        const sellerDatabaseMethod =
            normalizeString(
                seller.verificationMethod
            ).toLowerCase();


        if (
            sellerDatabaseMethod !==
            sessionVerificationMethod
        ) {

            return res.status(403).json({

                success: false,

                code:
                    "VERIFICATION_METHOD_MISMATCH",

                message:
                    "Seller verification method does not match the login session.",

            });

        }


        /* =====================================================
           ACTIVE LOGIN RECORD
        ===================================================== */

        const activeLogin =
            await SellerLogin.findOne({

                where: {

                    id:
                        loginId,

                    sellerId,

                    email:
                        sessionEmail,

                    verificationMethod:
                        sessionVerificationMethod,

                    status:
                        "pending",

                },

            });


        if (!activeLogin) {

            return res.status(403).json({

                success: false,

                code:
                    "INVALID_LOGIN_SESSION",

                message:
                    "Invalid or expired seller login session.",

            });

        }


        /* =====================================================
           SMS
           
           Backend NEVER sends Firebase SMS.
        ===================================================== */

        if (
            sessionVerificationMethod ===
            "sms"
        ) {

            const firebasePhoneNumber =
                toFirebaseIndianPhone(
                    seller.phone
                );


            if (!firebasePhoneNumber) {

                return res.status(400).json({

                    success: false,

                    code:
                        "INVALID_PHONE",

                    field:
                        "phone",

                    message:
                        "Seller phone number is invalid.",

                });

            }


            /* =================================================
               UPDATE TEMP SESSION
            ================================================= */

            req.session.sellerLogin = {

                ...sellerLogin,

                sellerId,

                email:
                    sessionEmail,

                verificationMethod:
                    "sms",

                loginId:
                    activeLogin.id,

                otpVerified:
                    false,

                otpAttempts:
                    0,

                otpLockedUntil:
                    null,

                firebasePhoneNumber,

            };


            await saveSession(req);


            return res.status(200).json({

                success: true,

                firebasePhoneAuth:
                    true,

                firebaseResendOnClient:
                    true,

                firebasePhoneNumber,

                loginId:
                    activeLogin.id,

                sellerId,

                email:
                    sessionEmail,

                verificationMethod:
                    "sms",

                message:
                    "Firebase SMS resend must be performed on the frontend.",

            });

        }


        /* =====================================================
           EMAIL / TELEGRAM BACKEND RESEND
        ===================================================== */

        let result;


        try {

            result =
                await resendLoginOtp({

                    sellerId,

                    verificationMethod:
                        sessionVerificationMethod,

                });

        } catch (error) {

            if (
                error.code ===
                "OTP_RESEND_COOLDOWN"
            ) {

                return res.status(429).json({

                    success: false,

                    code:
                        error.code,

                    message:
                        error.message,

                    remainingSeconds:
                        error.remainingSeconds,

                    resendAllowedAt:
                        error.resendAllowedAt,

                });

            }


            if (
                error.code ===
                "OTP_LOCKED"
            ) {

                return res.status(429).json({

                    success: false,

                    code:
                        error.code,

                    message:
                        error.message,

                    remainingSeconds:
                        error.remainingSeconds,

                    lockedUntil:
                        error.lockedUntil,

                });

            }


            throw error;

        }


        /* =====================================================
           UPDATE LOGIN RECORD
        ===================================================== */

        const [updatedRows] =
            await SellerLogin.update(

                {

                    otpSentAt:
                        result.otpSentAt ||
                        new Date(),

                    otpVerifiedAt:
                        null,

                    status:
                        "pending",

                },

                {

                    where: {

                        id:
                            activeLogin.id,

                        sellerId,

                        email:
                            sessionEmail,

                        verificationMethod:
                            sessionVerificationMethod,

                        status:
                            "pending",

                    },

                }

            );


        if (
            updatedRows !== 1
        ) {

            return res.status(500).json({

                success: false,

                code:
                    "LOGIN_RECORD_UPDATE_FAILED",

                message:
                    "Unable to update login verification.",

            });

        }


        /* =====================================================
           UPDATE SESSION
        ===================================================== */

        req.session.sellerLogin = {

            ...sellerLogin,

            sellerId,

            email:
                sessionEmail,

            verificationMethod:
                sessionVerificationMethod,

            loginId:
                activeLogin.id,

            otpVerified:
                false,

            otpAttempts:
                0,

            otpLockedUntil:
                null,

            otpSentAt:
                result.otpSentAt ||
                new Date().toISOString(),

            otpExpiresAt:
                result.otpExpiresAt,

            resendAllowedAt:
                result.resendAllowedAt,

        };


        await saveSession(req);


        /* =====================================================
           RESPONSE
        ===================================================== */

        return res.status(200).json({

            success: true,

            message:
                "A new login OTP has been sent.",

            loginId:
                activeLogin.id,

            sellerId:
                result.sellerId ||
                sellerId,

            email:
                sessionEmail,

            verificationMethod:
                sessionVerificationMethod,

            otpExpiresIn:
                result.otpExpiresIn ||
                OTP_EXPIRY_MINUTES * 60,

            otpExpiresAt:
                result.otpExpiresAt,

            resendCooldown:
                result.resendCooldown ||
                OTP_RESEND_COOLDOWN_SECONDS,

            resendAllowedAt:
                result.resendAllowedAt,

            attempts:
                0,

            maxAttempts:
                OTP_MAX_ATTEMPTS,

        });

    } catch (error) {

        console.error(
            "❌ Resend seller login OTP error:",
            error
        );


        if (
            error?.code ===
            "SELLER_NOT_FOUND"
        ) {

            return res.status(404).json({

                success: false,

                code:
                    "SELLER_NOT_FOUND",

                message:
                    "Seller account not found.",

            });

        }


        if (
            error?.code ===
            "OTP_SEND_FAILED"
        ) {

            return res.status(500).json({

                success: false,

                code:
                    "OTP_SEND_FAILED",

                message:
                    "Unable to send login OTP. Please try again.",

            });

        }


        if (
            error?.code ===
                "PHONE_REQUIRED" ||
            error?.code ===
                "INVALID_PHONE"
        ) {

            return res.status(400).json({

                success: false,

                code:
                    error.code,

                field:
                    "phone",

                message:
                    error.message,

            });

        }


        if (
            error?.code ===
            "TELEGRAM_CHAT_ID_REQUIRED"
        ) {

            return res.status(400).json({

                success: false,

                code:
                    error.code,

                message:
                    error.message,

            });

        }


        if (
            error?.code ===
            "INVALID_TELEGRAM_CHAT_ID"
        ) {

            return res.status(400).json({

                success: false,

                code:
                    error.code,

                message:
                    error.message,

            });

        }


        if (
            error?.code ===
            "TELEGRAM_OTP_SEND_FAILED"
        ) {

            return res.status(502).json({

                success: false,

                code:
                    error.code,

                message:
                    "Unable to send login OTP through Telegram. Please try again.",

            });

        }


        return next(error);

    }

};


/* =========================================================
   LOGOUT SELLER
========================================================= */

const logoutSeller = async (
    req,
    res,
    next
) => {

    try {

        const sessionCookieName =
            process.env.SESSION_COOKIE_NAME ||
            "connect.sid";


        const sellerAuth =
            req.session?.sellerAuth;


        /* =====================================================
           UPDATE LOGIN RECORD
        ===================================================== */

        if (
            sellerAuth?.loginId &&
            sellerAuth?.sellerId
        ) {

            try {

                await SellerLogin.update(

                    {

                        logoutAt:
                            new Date(),

                        status:
                            "logged_out",

                    },

                    {

                        where: {

                            id:
                                sellerAuth.loginId,

                            sellerId:
                                sellerAuth.sellerId,

                        },

                    }

                );

            } catch (error) {

                console.error(
                    "❌ Failed to update SellerLogin during logout:",
                    error
                );

            }

        }


        /* =====================================================
           DESTROY SESSION
        ===================================================== */

        await destroySession(req);


        /* =====================================================
           CLEAR COOKIE
        ===================================================== */

        res.clearCookie(
            sessionCookieName
        );


        /* =====================================================
           RESPONSE
        ===================================================== */

        return res.status(200).json({

            success: true,

            message:
                "Seller logged out successfully.",

            redirectTo:
                "/seller/login",

        });

    } catch (error) {

        console.error(
            "❌ Seller logout error:",
            error
        );


        return next(error);

    }

};


/* =========================================================
   EXPORT
========================================================= */

module.exports = {

    registerSeller,

    loginSeller,

    verifySellerLoginOtp,

    resendSellerLoginOtp,

    logoutSeller,

};