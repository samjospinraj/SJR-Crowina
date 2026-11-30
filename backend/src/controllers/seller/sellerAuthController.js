"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER AUTH CONTROLLER

   FILE:
   src/controllers/seller/sellerAuthController.js

   REGISTRATION FLOW
   ---------------------------------------------------------
   /api/seller/register
       → consumes SellerRegistration + OTPs
       → creates Seller
       → clears sellerRegistration session

   LOGIN FLOW (step 1)
   ---------------------------------------------------------
   /api/seller/login
       → email + password
       → Seller.verificationMethod is SOURCE OF TRUTH
       → creates SellerLogin row + OTP
       → sellerLogin session

   LOGIN FLOW (step 2)
   ---------------------------------------------------------
   /api/seller/login/verify-otp
       → email/telegram  → backend OTP verify
       → sms             → Firebase ID token → seller.phone match
       → SellerLogin.status = success
       → regenerate session
       → sellerAuth session
       → JWT

   RESEND
   ---------------------------------------------------------
   /api/seller/login/resend-otp
       → email/telegram  → backend resend
       → sms             → frontend must trigger Firebase resend

   LOGOUT
   ---------------------------------------------------------
   /api/seller/logout
       → SellerLogin.logoutAt = now
       → destroy session
       → clearCookie with SAME options used to set it

   FIREBASE PHONE AUTH RULES
   ---------------------------------------------------------
   - Backend does NOT receive or verify the SMS OTP.
   - Backend verifies:
       1. Firebase ID token
       2. Firebase UID
       3. sign_in_provider === "phone"
       4. decodedToken.phone_number
       5. Firebase phone === Seller.phone
   - Backend does NOT require decodedToken.phone_number_verified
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
   SERVICES
========================================================= */

const {
    createLoginOtp,
    verifyLoginOtp,
    resendLoginOtp,
} = require("../../services/seller/sellerLoginOtpService");

const {
    verifyFirebasePhone,
} = require("../../services/seller/firebaseService");

/* =========================================================
   CONFIG
========================================================= */

const env = require("../../config/env");

const OTP_EXPIRY_MINUTES =
    Number(env.otp?.expiryMinutes ?? process.env.OTP_EXPIRY_MINUTES) || 10;

const OTP_RESEND_COOLDOWN_SECONDS =
    Number(env.otp?.resendSeconds ?? process.env.OTP_RESEND_SECONDS) || 60;

const OTP_MAX_ATTEMPTS =
    Number(env.otp?.maxAttempts ?? process.env.OTP_MAX_ATTEMPTS) || 5;

const OTP_LOCK_MINUTES =
    Number(env.otp?.lockMinutes ?? process.env.OTP_LOCK_MINUTES) || 5;

const OTP_LENGTH =
    Number(env.otp?.length ?? process.env.OTP_LENGTH) || 6;

/* =========================================================
   DEBUG LOGGING
========================================================= */

const DEBUG_AUTH =
    String(process.env.DEBUG_AUTH || "").toLowerCase() === "true" ||
    String(process.env.DEBUG_AUTH || "") === "1";

const LOG_PREFIX = "[sellerAuth]";

function logStep(step, data) {
    if (!DEBUG_AUTH) return;
    if (data === undefined) console.log(`${LOG_PREFIX} ▶ ${step}`);
    else console.log(`${LOG_PREFIX} ▶ ${step}`, data);
}

function logWarn(step, data) {
    console.warn(`${LOG_PREFIX} ⚠ ${step}`, data ?? "");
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
    const value = String(email ?? "").trim();
    const at = value.indexOf("@");
    if (at <= 1) return value ? "***" : "";
    return `${value.slice(0, 2)}***${value.slice(at)}`;
}

function maskPhone(phone) {
    const digits = String(phone ?? "").replace(/\D/g, "");
    if (digits.length <= 4) return "***";
    return `***${digits.slice(-4)}`;
}

/* =========================================================
   VALIDATION LIMITS
========================================================= */

const VALIDATION_LIMITS = {
    registrationId: { min: 1, max: Number.MAX_SAFE_INTEGER },
    sellerId: { min: 1, max: Number.MAX_SAFE_INTEGER },
    loginId: { min: 1, max: Number.MAX_SAFE_INTEGER },

    firstName: { min: 1, max: 50 },
    lastName: { min: 1, max: 50 },
    storeName: { min: 2, max: 100 },

    email: { min: 5, max: 254 },
    phone: { min: 7, max: 15 },

    password: { min: 8, max: 128 },
    passwordHash: { min: 20, max: 255 },

    otp: { length: OTP_LENGTH },

    telegramChatId: { min: 1, max: 30 },
    verificationMethod: { min: 1, max: 20 },

    userAgent: { max: 1000 },
    ipAddress: { max: 100 },
};

/* =========================================================
   JWT
========================================================= */

const JWT_SECRET = process.env.JWT_SECRET;
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || "7d";

if (!JWT_SECRET) {
    console.warn("⚠️ JWT_SECRET is not configured in .env");
}

/* =========================================================
   VERIFICATION METHODS
========================================================= */

const ALLOWED_VERIFICATION_METHODS = ["email", "sms", "telegram"];

/* =========================================================
   REGEX
========================================================= */

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^\d+$/;
const TELEGRAM_CHAT_ID_REGEX = /^-?\d+$/;
const OTP_REGEX = new RegExp(`^\\d{${OTP_LENGTH}}$`);
const NAME_REGEX = /^[\p{L}][\p{L}\s'-]*$/u;
const STORE_NAME_REGEX = /^[\p{L}\p{N}\s&'().,_-]+$/u;

/* =========================================================
   SESSION COOKIE
========================================================= */

const SESSION_COOKIE_NAME =
    process.env.SESSION_COOKIE_NAME || "connect.sid";

const SESSION_COOKIE_PATH =
    process.env.SESSION_COOKIE_PATH || "/";

const SESSION_COOKIE_OPTIONS = Object.freeze({
    path: SESSION_COOKIE_PATH,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: process.env.SESSION_COOKIE_SAMESITE || "lax",
});

/* =========================================================
   SESSION HELPERS
========================================================= */

const saveSession = (req) =>
    new Promise((resolve, reject) => {
        if (!req.session) return reject(new Error("Session is not configured."));
        req.session.save((error) => (error ? reject(error) : resolve()));
    });

const destroySession = (req) =>
    new Promise((resolve, reject) => {
        if (!req.session) return resolve();
        req.session.destroy((error) => (error ? reject(error) : resolve()));
    });

const regenerateSession = (req) =>
    new Promise((resolve, reject) => {
        if (!req.session) return reject(new Error("Session is not configured."));
        req.session.regenerate((error) => (error ? reject(error) : resolve()));
    });

/* =========================================================
   NORMALIZERS
========================================================= */

const normalizeString = (value) => String(value ?? "").trim();
const normalizeEmail = (value) => String(value ?? "").trim().toLowerCase();
const normalizePhone = (value) => String(value ?? "").replace(/\D/g, "");

/* =========================================================
   VALIDATION
========================================================= */

const isLengthValid = (value, min, max) => {
    const length = String(value ?? "").length;
    return length >= min && length <= max;
};

const validatePositiveIntegerId = (value) => {
    const normalized = Number(value);
    if (!Number.isSafeInteger(normalized)) return null;
    if (normalized < VALIDATION_LIMITS.registrationId.min) return null;
    if (normalized > VALIDATION_LIMITS.registrationId.max) return null;
    return normalized;
};

const validateSellerId = (value) => {
    const normalized = Number(value);
    if (!Number.isSafeInteger(normalized)) return null;
    if (normalized < VALIDATION_LIMITS.sellerId.min) return null;
    if (normalized > VALIDATION_LIMITS.sellerId.max) return null;
    return normalized;
};

const validateLoginId = (value) => {
    const normalized = Number(value);
    if (!Number.isSafeInteger(normalized)) return null;
    if (normalized < VALIDATION_LIMITS.loginId.min) return null;
    if (normalized > VALIDATION_LIMITS.loginId.max) return null;
    return normalized;
};

const validateEmail = (email) => {
    if (!isLengthValid(email, VALIDATION_LIMITS.email.min, VALIDATION_LIMITS.email.max)) {
        return false;
    }
    return EMAIL_REGEX.test(email);
};

const validatePassword = (password) =>
    isLengthValid(
        password,
        VALIDATION_LIMITS.password.min,
        VALIDATION_LIMITS.password.max
    );

const validateOtp = (otp) =>
    typeof otp === "string" &&
    otp.length === VALIDATION_LIMITS.otp.length &&
    OTP_REGEX.test(otp);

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
    return ALLOWED_VERIFICATION_METHODS.includes(method);
};

/* =========================================================
   PHONE HELPERS
========================================================= */

const normalizeIndianMobile = (value) => {
    let digits = normalizePhone(value);
    if (!digits) return null;

    if (digits.startsWith("0091")) digits = digits.substring(4);
    if (/^91[6-9]\d{9}$/.test(digits)) digits = digits.substring(2);
    if (!/^[6-9]\d{9}$/.test(digits)) return null;

    return digits;
};

const toFirebaseIndianPhone = (value) => {
    const mobile = normalizeIndianMobile(value);
    if (!mobile) return null;
    return `+91${mobile}`;
};

/* =========================================================
   VERIFICATION METHOD RESOLUTION
========================================================= */

const getRegistrationVerificationMethod = (
    registration,
    sessionRegistration
) => {
    const registrationMethod = normalizeString(
        registration?.verificationMethod
    ).toLowerCase();

    const sessionMethod = normalizeString(
        sessionRegistration?.verificationMethod
    ).toLowerCase();

    if (registrationMethod && sessionMethod && registrationMethod !== sessionMethod) {
        return null;
    }

    return registrationMethod || sessionMethod || "";
};

/* =========================================================
   SELLER REGISTER
========================================================= */

const registerSeller = async (req, res, next) => {
    let transaction = null;

    try {
        logStep("registerSeller — start", {
            registrationId: req.body?.registrationId,
        });

        const { registrationId } = req.body || {};

        const normalizedRegistrationId =
            validatePositiveIntegerId(registrationId);

        if (normalizedRegistrationId === null) {
            return res.status(400).json({
                success: false,
                code: "INVALID_REGISTRATION_ID",
                field: "registrationId",
                message: "Registration ID must be a valid positive integer.",
            });
        }

        const sessionRegistration = req.session?.sellerRegistration;

        if (!sessionRegistration) {
            return res.status(403).json({
                success: false,
                code: "REGISTRATION_SESSION_EXPIRED",
                message: "Registration session expired. Please register again.",
            });
        }

        const sessionRegistrationId = validatePositiveIntegerId(
            sessionRegistration.registrationId
        );

        if (
            sessionRegistrationId === null ||
            sessionRegistrationId !== normalizedRegistrationId
        ) {
            return res.status(403).json({
                success: false,
                code: "INVALID_REGISTRATION_SESSION",
                message: "Invalid registration session.",
            });
        }

        if (sessionRegistration.otpVerified !== true) {
            return res.status(403).json({
                success: false,
                code: "OTP_NOT_VERIFIED",
                message: "Please verify your registration verification first.",
            });
        }

        transaction = await Seller.sequelize.transaction();

        const registration = await SellerRegistration.findOne({
            where: {
                id: normalizedRegistrationId,
                verified: true,
            },
            transaction,
            lock: transaction.LOCK.UPDATE,
        });

        if (!registration) {
            await transaction.rollback();
            transaction = null;
            return res.status(404).json({
                success: false,
                code: "REGISTRATION_NOT_FOUND",
                message: "Verified registration not found. Please register again.",
            });
        }

        const registrationVerificationMethod =
            getRegistrationVerificationMethod(registration, sessionRegistration);

        if (
            !registrationVerificationMethod ||
            !validateVerificationMethod(registrationVerificationMethod)
        ) {
            await transaction.rollback();
            transaction = null;
            return res.status(400).json({
                success: false,
                code: "INVALID_VERIFICATION_METHOD",
                field: "verificationMethod",
                message: "Registration verification method is invalid.",
            });
        }

        if (registration.expiresAt) {
            const expiresAt = new Date(registration.expiresAt).getTime();

            if (Number.isNaN(expiresAt)) {
                await transaction.rollback();
                transaction = null;
                return res.status(400).json({
                    success: false,
                    code: "INVALID_REGISTRATION_EXPIRY",
                    message: "Registration expiry information is invalid.",
                });
            }

            if (Date.now() > expiresAt) {
                await transaction.rollback();
                transaction = null;
                return res.status(410).json({
                    success: false,
                    code: "REGISTRATION_EXPIRED",
                    message: "Registration has expired. Please register again.",
                });
            }
        }

        const firstName = normalizeString(registration.firstName);
        const lastName = normalizeString(registration.lastName);
        const storeName = normalizeString(registration.storeName);
        const email = normalizeEmail(registration.email);
        const phone = normalizePhone(registration.phone);
        const passwordHash = normalizeString(registration.passwordHash);

        const rawTelegramChatId =
            registration.telegramChatId ??
            sessionRegistration.telegramChatId ??
            null;

        const telegramChatId = normalizeString(rawTelegramChatId);

        logStep("registerSeller — registration loaded", {
            registrationId: registration.id,
            verificationMethod: registrationVerificationMethod,
            email: maskEmail(email),
            phone: maskPhone(phone),
        });

        /* ---------------- FIELD VALIDATION ---------------- */

        if (
            !isLengthValid(firstName, VALIDATION_LIMITS.firstName.min, VALIDATION_LIMITS.firstName.max) ||
            !NAME_REGEX.test(firstName)
        ) {
            await transaction.rollback();
            transaction = null;
            return res.status(400).json({
                success: false,
                code: "INVALID_FIRST_NAME",
                field: "firstName",
                message: "First name is invalid.",
            });
        }

        if (
            !isLengthValid(lastName, VALIDATION_LIMITS.lastName.min, VALIDATION_LIMITS.lastName.max) ||
            !NAME_REGEX.test(lastName)
        ) {
            await transaction.rollback();
            transaction = null;
            return res.status(400).json({
                success: false,
                code: "INVALID_LAST_NAME",
                field: "lastName",
                message: "Last name is invalid.",
            });
        }

        if (
            !isLengthValid(storeName, VALIDATION_LIMITS.storeName.min, VALIDATION_LIMITS.storeName.max) ||
            !STORE_NAME_REGEX.test(storeName)
        ) {
            await transaction.rollback();
            transaction = null;
            return res.status(400).json({
                success: false,
                code: "INVALID_STORE_NAME",
                field: "storeName",
                message: "Store name is invalid.",
            });
        }

        if (!validateEmail(email)) {
            await transaction.rollback();
            transaction = null;
            return res.status(400).json({
                success: false,
                code: "INVALID_EMAIL",
                field: "email",
                message: "Registration email is invalid.",
            });
        }

        if (
            !isLengthValid(phone, VALIDATION_LIMITS.phone.min, VALIDATION_LIMITS.phone.max) ||
            !PHONE_REGEX.test(phone)
        ) {
            await transaction.rollback();
            transaction = null;
            return res.status(400).json({
                success: false,
                code: "INVALID_PHONE",
                field: "phone",
                message: "Registration phone number is invalid.",
            });
        }

        if (
            !isLengthValid(
                passwordHash,
                VALIDATION_LIMITS.passwordHash.min,
                VALIDATION_LIMITS.passwordHash.max
            ) ||
            !/^\$2[aby]\$\d{2}\$/.test(passwordHash)
        ) {
            await transaction.rollback();
            transaction = null;
            return res.status(400).json({
                success: false,
                code: "INVALID_PASSWORD_HASH",
                message: "Stored password information is invalid. Please register again.",
            });
        }

        if (registrationVerificationMethod === "sms") {
            const firebasePhone = toFirebaseIndianPhone(phone);
            if (!firebasePhone) {
                await transaction.rollback();
                transaction = null;
                return res.status(400).json({
                    success: false,
                    code: "INVALID_PHONE",
                    field: "phone",
                    message: "SMS verification requires a valid Indian mobile number.",
                });
            }
        }

        if (registrationVerificationMethod === "telegram") {
            if (
                !telegramChatId ||
                !isLengthValid(
                    telegramChatId,
                    VALIDATION_LIMITS.telegramChatId.min,
                    VALIDATION_LIMITS.telegramChatId.max
                ) ||
                !TELEGRAM_CHAT_ID_REGEX.test(telegramChatId)
            ) {
                await transaction.rollback();
                transaction = null;
                return res.status(400).json({
                    success: false,
                    code: "INVALID_TELEGRAM_CHAT_ID",
                    field: "telegramChatId",
                    message: "Telegram Chat ID is invalid.",
                });
            }
        }

        const emailVerified = registrationVerificationMethod === "email";
        const phoneVerified = registrationVerificationMethod === "sms";

        /* ---------------- UNIQUENESS ---------------- */

        const existingEmail = await Seller.findOne({
            where: { email },
            transaction,
            lock: transaction.LOCK.UPDATE,
        });

        if (existingEmail) {
            await transaction.rollback();
            transaction = null;
            return res.status(409).json({
                success: false,
                code: "SELLER_EMAIL_EXISTS",
                field: "email",
                message: "A seller account already exists with this email.",
            });
        }

        const existingPhone = await Seller.findOne({
            where: { phone },
            transaction,
            lock: transaction.LOCK.UPDATE,
        });

        if (existingPhone) {
            await transaction.rollback();
            transaction = null;
            return res.status(409).json({
                success: false,
                code: "SELLER_PHONE_EXISTS",
                field: "phone",
                message: "A seller account already exists with this phone number.",
            });
        }

        const existingStore = await Seller.findOne({
            where: { storeName },
            transaction,
            lock: transaction.LOCK.UPDATE,
        });

        if (existingStore) {
            await transaction.rollback();
            transaction = null;
            return res.status(409).json({
                success: false,
                code: "SELLER_STORE_EXISTS",
                field: "storeName",
                message: "A seller account already exists with this store name.",
            });
        }

        if (registrationVerificationMethod === "telegram") {
            const existingTelegram = await Seller.findOne({
                where: { telegramChatId },
                transaction,
                lock: transaction.LOCK.UPDATE,
            });

            if (existingTelegram) {
                await transaction.rollback();
                transaction = null;
                return res.status(409).json({
                    success: false,
                    code: "SELLER_TELEGRAM_CHAT_ID_EXISTS",
                    field: "telegramChatId",
                    message: "This Telegram account is already connected to a seller account.",
                });
            }
        }

        /* ---------------- CREATE SELLER ---------------- */

        const seller = await Seller.create(
            {
                firstName,
                lastName,
                storeName,
                email,
                phone,
                passwordHash,
                telegramChatId:
                    registrationVerificationMethod === "telegram"
                        ? telegramChatId
                        : null,
                role: "seller",
                emailVerified,
                phoneVerified,
                verificationMethod: registrationVerificationMethod,
                status: "active",
            },
            { transaction }
        );

        /* ---------------- CLEANUP ---------------- */

        await SellerOtp.destroy({
            where: { registrationId: normalizedRegistrationId },
            transaction,
        });

        await SellerRegistration.destroy({
            where: { id: normalizedRegistrationId },
            transaction,
        });

        await transaction.commit();
        transaction = null;

        if (req.session) {
            delete req.session.sellerRegistration;
            await saveSession(req);
        }

        console.log("✅ Seller account created:", {
            sellerId: seller.id,
            email: maskEmail(seller.email),
            verificationMethod: seller.verificationMethod,
        });

        return res.status(201).json({
            success: true,
            message: "Seller account created successfully. Please login.",
            redirectTo: "/seller/login",
            seller: {
                id: seller.id,
                firstName: seller.firstName,
                lastName: seller.lastName,
                storeName: seller.storeName,
                email: seller.email,
                phone: seller.phone,
                role: seller.role,
                status: seller.status,
                emailVerified: seller.emailVerified,
                phoneVerified: seller.phoneVerified,
                verificationMethod: seller.verificationMethod,
                telegramChatId:
                    registrationVerificationMethod === "telegram"
                        ? seller.telegramChatId
                        : undefined,
            },
        });
    } catch (error) {
        if (transaction && !transaction.finished) {
            try {
                await transaction.rollback();
            } catch (rollbackError) {
                console.error("❌ Registration rollback error:", rollbackError);
            }
        }

        logError("registerSeller threw", error);

        if (error?.name === "SequelizeUniqueConstraintError") {
            const fields = error?.fields || {};

            let code = "SELLER_ALREADY_EXISTS";
            let field;

            if (fields.email !== undefined) {
                code = "SELLER_EMAIL_EXISTS";
                field = "email";
            } else if (fields.phone !== undefined) {
                code = "SELLER_PHONE_EXISTS";
                field = "phone";
            } else if (fields.storeName !== undefined) {
                code = "SELLER_STORE_EXISTS";
                field = "storeName";
            } else if (fields.telegramChatId !== undefined) {
                code = "SELLER_TELEGRAM_CHAT_ID_EXISTS";
                field = "telegramChatId";
            }

            return res.status(409).json({
                success: false,
                code,
                ...(field ? { field } : {}),
                message:
                    "Seller account already exists with the supplied information.",
            });
        }

        if (error?.name === "SequelizeValidationError") {
            return res.status(400).json({
                success: false,
                code: "SELLER_VALIDATION_ERROR",
                message: error.errors?.[0]?.message || "Invalid seller data.",
                errors:
                    error.errors?.map((item) => ({
                        field: item.path,
                        message: item.message,
                    })) || [],
            });
        }

        return next(error);
    }
};

/* =========================================================
   LOGIN SELLER — STEP 1
========================================================= */

const loginSeller = async (req, res, next) => {
    let sellerLogin = null;

    try {
        logStep("loginSeller — start", {
            email: maskEmail(req.body?.email),
            requestedMethod: req.body?.verificationMethod,
        });

        const {
            email,
            password,
            verificationMethod: requestedVerificationMethod,
        } = req.body || {};

        const normalizedEmail = normalizeEmail(email);

        if (!validateEmail(normalizedEmail)) {
            return res.status(400).json({
                success: false,
                code: "INVALID_EMAIL",
                field: "email",
                message: "Please provide a valid email address.",
            });
        }

        if (typeof password !== "string" || !validatePassword(password)) {
            return res.status(400).json({
                success: false,
                code: "INVALID_PASSWORD_LENGTH",
                field: "password",
                message: `Password must be between ${VALIDATION_LIMITS.password.min} and ${VALIDATION_LIMITS.password.max} characters.`,
            });
        }

        const seller = await Seller.findOne({ where: { email: normalizedEmail } });

        if (!seller) {
            return res.status(401).json({
                success: false,
                code: "INVALID_LOGIN",
                message: "Invalid email or password.",
            });
        }

        if (String(seller.status || "").trim().toLowerCase() !== "active") {
            return res.status(403).json({
                success: false,
                code: "SELLER_ACCOUNT_INACTIVE",
                message: "Your seller account is not active. Please contact support.",
                status: seller.status,
            });
        }

        if (!seller.passwordHash) {
            logError("loginSeller — passwordHash missing", new Error("passwordHash missing"));
            return res.status(500).json({
                success: false,
                code: "PASSWORD_HASH_MISSING",
                message: "Unable to login. Please contact support.",
            });
        }

        if (
            !isLengthValid(
                seller.passwordHash,
                VALIDATION_LIMITS.passwordHash.min,
                VALIDATION_LIMITS.passwordHash.max
            )
        ) {
            logError("loginSeller — passwordHash invalid length", new Error("passwordHash length"));
            return res.status(500).json({
                success: false,
                code: "PASSWORD_HASH_INVALID",
                message: "Unable to login. Please contact support.",
            });
        }

        let passwordValid = false;

        try {
            passwordValid = await bcrypt.compare(password, seller.passwordHash);
        } catch (error) {
            logError("loginSeller — bcrypt.compare failed", error);
            return res.status(500).json({
                success: false,
                code: "PASSWORD_VERIFICATION_FAILED",
                message: "Unable to verify password.",
            });
        }

        if (!passwordValid) {
            return res.status(401).json({
                success: false,
                code: "INVALID_LOGIN",
                message: "Invalid email or password.",
            });
        }

        const loginVerificationMethod = normalizeString(
            seller.verificationMethod || ""
        ).toLowerCase();

        if (!validateVerificationMethod(loginVerificationMethod)) {
            logError("loginSeller — invalid seller verificationMethod", new Error(loginVerificationMethod));
            return res.status(500).json({
                success: false,
                code: "SELLER_VERIFICATION_METHOD_INVALID",
                message: "Seller verification method is invalid or not configured.",
            });
        }

        const clientVerificationMethod = normalizeString(
            requestedVerificationMethod
        ).toLowerCase();

        if (clientVerificationMethod && !validateVerificationMethod(clientVerificationMethod)) {
            return res.status(400).json({
                success: false,
                code: "INVALID_VERIFICATION_METHOD",
                field: "verificationMethod",
                message: "Invalid verification method.",
            });
        }

        if (
            clientVerificationMethod &&
            clientVerificationMethod !== loginVerificationMethod
        ) {
            return res.status(403).json({
                success: false,
                code: "VERIFICATION_METHOD_MISMATCH",
                field: "verificationMethod",
                message: "Verification method does not match the seller account.",
            });
        }

        if (loginVerificationMethod === "telegram") {
            const telegramChatId = normalizeString(seller.telegramChatId);

            if (!telegramChatId) {
                return res.status(400).json({
                    success: false,
                    code: "TELEGRAM_CHAT_ID_MISSING",
                    field: "telegramChatId",
                    message: "Telegram Chat ID is not configured for this seller.",
                });
            }

            if (
                !isLengthValid(
                    telegramChatId,
                    VALIDATION_LIMITS.telegramChatId.min,
                    VALIDATION_LIMITS.telegramChatId.max
                ) ||
                !TELEGRAM_CHAT_ID_REGEX.test(telegramChatId)
            ) {
                return res.status(400).json({
                    success: false,
                    code: "INVALID_TELEGRAM_CHAT_ID",
                    field: "telegramChatId",
                    message: "Seller Telegram Chat ID is invalid.",
                });
            }
        }

        let firebasePhoneNumber = null;

        if (loginVerificationMethod === "sms") {
            firebasePhoneNumber = toFirebaseIndianPhone(seller.phone);

            if (!firebasePhoneNumber) {
                return res.status(400).json({
                    success: false,
                    code: "INVALID_PHONE",
                    field: "phone",
                    message: "Seller phone number is not a valid Indian mobile number.",
                });
            }
        }

        if (req.session) {
            delete req.session.sellerLogin;
            delete req.session.sellerAuth;
            await saveSession(req);
        }

        sellerLogin = await SellerLogin.create({
            sellerId: seller.id,
            email: seller.email,
            verificationMethod: loginVerificationMethod,
            loginStartedAt: new Date(),
            otpSentAt: null,
            otpVerifiedAt: null,
            loginAt: null,
            logoutAt: null,
            status: "pending",
            ipAddress:
                String(req.ip || "").slice(0, VALIDATION_LIMITS.ipAddress.max) ||
                null,
            userAgent:
                String(req.get("user-agent") || "").slice(
                    0,
                    VALIDATION_LIMITS.userAgent.max
                ) || null,
        });

        logStep("loginSeller — SellerLogin created", {
            loginId: sellerLogin.id,
            sellerId: seller.id,
            verificationMethod: loginVerificationMethod,
        });

        let otpResult = null;

        if (loginVerificationMethod !== "sms") {
            try {
                otpResult = await createLoginOtp({
                    sellerId: seller.id,
                    email: seller.email,
                    telegramChatId: seller.telegramChatId || null,
                    phone: seller.phone || null,
                    firstName: seller.firstName || "Seller",
                    verificationMethod: loginVerificationMethod,
                });

                await sellerLogin.update({
                    otpSentAt: otpResult?.otpSentAt || new Date(),
                });

                logStep("loginSeller — login OTP created", {
                    otpSentAt: otpResult?.otpSentAt,
                    otpExpiresAt: otpResult?.otpExpiresAt,
                    resendAllowedAt: otpResult?.resendAllowedAt,
                });
            } catch (error) {
                logError("loginSeller — createLoginOtp failed", error);

                try {
                    await sellerLogin.update({ status: "failed" });
                } catch (updateError) {
                    console.error("❌ Failed to update SellerLogin:", updateError);
                }

                throw error;
            }
        }

        const otpSentAt =
            loginVerificationMethod === "sms"
                ? null
                : otpResult?.otpSentAt || new Date().toISOString();

        req.session.sellerLogin = {
            loginId: sellerLogin.id,
            sellerId: seller.id,
            email: seller.email,
            verificationMethod: loginVerificationMethod,
            otpVerified: false,
            otpAttempts: 0,
            otpLockedUntil: null,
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

        return res.status(200).json({
            success: true,
            message:
                loginVerificationMethod === "sms"
                    ? "Password verified. Continue with Firebase SMS verification."
                    : "Password verified. Login OTP has been sent.",
            nextStep: "/api/seller/login/verify-otp",
            loginId: sellerLogin.id,
            sellerId: seller.id,
            email: seller.email,
            verificationMethod: loginVerificationMethod,
            ...(loginVerificationMethod !== "sms"
                ? {
                    otpExpiresIn: OTP_EXPIRY_MINUTES * 60,
                    otpExpiresAt: otpResult?.otpExpiresAt,
                    resendCooldown: OTP_RESEND_COOLDOWN_SECONDS,
                    resendAllowedAt: otpResult?.resendAllowedAt,
                }
                : {
                    firebasePhoneAuth: true,
                    firebasePhoneNumber,
                }),
            maxAttempts: OTP_MAX_ATTEMPTS,
            lockMinutes: OTP_LOCK_MINUTES,
        });
    } catch (error) {
        logError("loginSeller threw", error);

        /* Mark the login as failed if we created it and then failed */
        if (sellerLogin && sellerLogin.id) {
            try {
                await sellerLogin.update({ status: "failed" });
            } catch (updateError) {
                console.error("❌ Failed to mark SellerLogin failed:", updateError);
            }
        }

        if (error?.code === "TELEGRAM_CHAT_ID_REQUIRED") {
            return res.status(400).json({
                success: false,
                code: error.code,
                message: error.message,
            });
        }

        if (error?.code === "INVALID_TELEGRAM_CHAT_ID") {
            return res.status(400).json({
                success: false,
                code: error.code,
                message: error.message,
            });
        }

        if (error?.code === "TELEGRAM_SERVICE_UNAVAILABLE") {
            return res.status(500).json({
                success: false,
                code: error.code,
                message: error.message,
            });
        }

        if (error?.code === "TELEGRAM_OTP_SEND_FAILED") {
            return res.status(502).json({
                success: false,
                code: error.code,
                message:
                    "Unable to send login OTP through Telegram. Please try again.",
            });
        }

        if (error?.code === "OTP_SEND_FAILED") {
            return res.status(500).json({
                success: false,
                code: error.code,
                message: "Unable to send login OTP. Please try again.",
            });
        }

        /* ✅ NEW: surface OTP cooldown as 429 (not generic 500) */
        if (
            error?.code === "OTP_COOLDOWN" ||
            error?.code === "OTP_RESEND_COOLDOWN"
        ) {
            return res.status(429).json({
                success: false,
                code: error.code,
                message: error.message,
                remainingSeconds: error.remainingSeconds || null,
            });
        }

        return next(error);
    }
};

/* =========================================================
   VERIFY SELLER LOGIN OTP
========================================================= */

const verifySellerLoginOtp = async (req, res, next) => {
    let verificationTransaction = null;
    let loginRecordForFailure = null;

    try {
        logStep("verifySellerLoginOtp — start", {
            email: maskEmail(req.body?.email),
            requestedMethod: req.body?.verificationMethod,
            hasOtp: Boolean(req.body?.otp),
            hasFirebaseToken: Boolean(req.body?.firebaseIdToken),
        });

        const {
            sellerId: requestedSellerId,
            email: requestedEmail,
            otp,
            verificationMethod: requestedVerificationMethod,
            firebaseIdToken,
        } = req.body || {};

        const sellerLoginSession = req.session?.sellerLogin;

        if (!sellerLoginSession) {
            return res.status(403).json({
                success: false,
                code: "LOGIN_SESSION_EXPIRED",
                message: "Login session expired. Please login again.",
            });
        }

        const normalizedSellerId = validateSellerId(sellerLoginSession.sellerId);

        if (normalizedSellerId === null) {
            return res.status(403).json({
                success: false,
                code: "INVALID_LOGIN_SESSION",
                message: "Invalid seller login session.",
            });
        }

        const normalizedLoginId = validateLoginId(sellerLoginSession.loginId);

        if (normalizedLoginId === null) {
            return res.status(403).json({
                success: false,
                code: "INVALID_LOGIN_SESSION",
                message: "Invalid seller login session.",
            });
        }

        const normalizedEmail = normalizeEmail(sellerLoginSession.email);

        if (!validateEmail(normalizedEmail)) {
            return res.status(403).json({
                success: false,
                code: "INVALID_LOGIN_SESSION",
                message: "Invalid seller login session.",
            });
        }

        const normalizedVerificationMethod = normalizeString(
            sellerLoginSession.verificationMethod
        ).toLowerCase();

        if (!validateVerificationMethod(normalizedVerificationMethod)) {
            return res.status(403).json({
                success: false,
                code: "INVALID_LOGIN_SESSION",
                message: "Invalid verification method in login session.",
            });
        }

        const clientSellerId = validateSellerId(requestedSellerId);

        if (
            requestedSellerId !== undefined &&
            requestedSellerId !== null &&
            requestedSellerId !== "" &&
            clientSellerId !== normalizedSellerId
        ) {
            return res.status(403).json({
                success: false,
                code: "SELLER_SESSION_MISMATCH",
                message: "Seller ID does not match the login session.",
            });
        }

        const clientEmail = normalizeEmail(requestedEmail);

        if (
            requestedEmail !== undefined &&
            requestedEmail !== null &&
            requestedEmail !== "" &&
            clientEmail !== normalizedEmail
        ) {
            return res.status(403).json({
                success: false,
                code: "EMAIL_SESSION_MISMATCH",
                message: "Email does not match the login session.",
            });
        }

        const clientMethod = normalizeString(requestedVerificationMethod).toLowerCase();

        if (
            requestedVerificationMethod !== undefined &&
            requestedVerificationMethod !== null &&
            requestedVerificationMethod !== "" &&
            clientMethod !== normalizedVerificationMethod
        ) {
            return res.status(403).json({
                success: false,
                code: "VERIFICATION_METHOD_MISMATCH",
                message: "Verification method does not match the login session.",
            });
        }

        if (sellerLoginSession.otpVerified === true) {
            return res.status(400).json({
                success: false,
                code: "OTP_ALREADY_VERIFIED",
                message: "Login verification has already been completed.",
            });
        }

        const normalizedOtp = normalizeString(otp);
        const normalizedFirebaseIdToken = normalizeString(firebaseIdToken);

        if (normalizedVerificationMethod === "sms") {
            if (!normalizedFirebaseIdToken) {
                return res.status(400).json({
                    success: false,
                    code: "FIREBASE_ID_TOKEN_REQUIRED",
                    field: "firebaseIdToken",
                    message: "Firebase verification token is required.",
                });
            }
        } else {
            if (!validateOtp(normalizedOtp)) {
                return res.status(400).json({
                    success: false,
                    code: "INVALID_OTP_FORMAT",
                    field: "otp",
                    message: `OTP must be exactly ${OTP_LENGTH} digits.`,
                });
            }
        }

        const seller = await Seller.findOne({
            where: {
                id: normalizedSellerId,
                email: normalizedEmail,
            },
        });

        if (!seller) {
            return res.status(404).json({
                success: false,
                code: "SELLER_NOT_FOUND",
                message: "Seller account not found.",
            });
        }

        if (String(seller.status || "").trim().toLowerCase() !== "active") {
            return res.status(403).json({
                success: false,
                code: "SELLER_ACCOUNT_INACTIVE",
                message: "Seller account is not active.",
                status: seller.status,
            });
        }

        const sellerDatabaseMethod = normalizeString(seller.verificationMethod).toLowerCase();

        if (sellerDatabaseMethod !== normalizedVerificationMethod) {
            return res.status(403).json({
                success: false,
                code: "VERIFICATION_METHOD_MISMATCH",
                message: "Seller verification method does not match the login session.",
            });
        }

        const activeLogin = await SellerLogin.findOne({
            where: {
                id: normalizedLoginId,
                sellerId: normalizedSellerId,
                email: seller.email,
                verificationMethod: normalizedVerificationMethod,
                status: "pending",
            },
        });

        if (!activeLogin) {
            return res.status(403).json({
                success: false,
                code: "INVALID_LOGIN_SESSION",
                message: "Invalid or expired seller login session.",
            });
        }

        loginRecordForFailure = activeLogin;

        let otpVerification = null;

        /* ---------------- SMS VIA FIREBASE ---------------- */

        if (normalizedVerificationMethod === "sms") {
            const sellerMobile = normalizeIndianMobile(seller.phone);

            if (!sellerMobile) {
                return res.status(400).json({
                    success: false,
                    code: "INVALID_PHONE",
                    field: "phone",
                    message: "Seller phone number is invalid.",
                });
            }

            const sellerFirebasePhone = `+91${sellerMobile}`;

            if (sellerLoginSession.firebasePhoneNumber) {
                const sessionFirebasePhone = toFirebaseIndianPhone(
                    sellerLoginSession.firebasePhoneNumber
                );

                if (!sessionFirebasePhone) {
                    return res.status(403).json({
                        success: false,
                        code: "INVALID_FIREBASE_PHONE_SESSION",
                        message:
                            "Invalid Firebase phone information in login session.",
                    });
                }

                if (sessionFirebasePhone !== sellerFirebasePhone) {
                    logError("verifySellerLoginOtp — session Firebase phone mismatch", {
                        sessionFirebasePhone,
                        sellerFirebasePhone,
                    });
                    return res.status(403).json({
                        success: false,
                        code: "FIREBASE_PHONE_SESSION_MISMATCH",
                        message:
                            "Firebase phone number does not match the login session.",
                    });
                }
            }

            try {
                const firebaseVerification = await verifyFirebasePhone({
                    firebaseIdToken: normalizedFirebaseIdToken,
                    registrationPhone: seller.phone,
                });

                if (
                    !firebaseVerification ||
                    firebaseVerification.verified !== true
                ) {
                    const error = new Error("Firebase phone verification failed.");
                    error.code = "FIREBASE_PHONE_VERIFICATION_FAILED";
                    throw error;
                }

                const firebaseUid = normalizeString(firebaseVerification.uid);

                if (!firebaseUid) {
                    const error = new Error("Firebase UID was not returned.");
                    error.code = "FIREBASE_UID_MISSING";
                    throw error;
                }

                const firebasePhone = toFirebaseIndianPhone(
                    firebaseVerification.phone ||
                    firebaseVerification.firebasePhone ||
                    firebaseVerification.phoneNumber
                );

                if (!firebasePhone) {
                    const error = new Error("Firebase phone number was not returned.");
                    error.code = "FIREBASE_PHONE_NOT_FOUND";
                    throw error;
                }

                if (firebasePhone !== sellerFirebasePhone) {
                    logError("verifySellerLoginOtp — FINAL FIREBASE PHONE MISMATCH", {
                        firebasePhone,
                        sellerFirebasePhone,
                    });
                    const error = new Error(
                        "Firebase phone number does not match seller phone."
                    );
                    error.code = "FIREBASE_PHONE_MISMATCH";
                    throw error;
                }

                otpVerification = {
                    success: true,
                    verificationMethod: "sms",
                    firebaseVerified: true,
                    firebaseUid,
                    firebasePhone,
                    phoneVerified: true,
                };

                logStep("verifySellerLoginOtp — Firebase SMS verified", {
                    sellerId: seller.id,
                    firebaseUid,
                    firebasePhone,
                    sellerPhone: maskPhone(sellerMobile),
                });
            } catch (error) {
                logError("verifySellerLoginOtp — Firebase phone verification failed", error);

                if (error?.code === "FIREBASE_ID_TOKEN_REQUIRED") {
                    return res.status(400).json({
                        success: false,
                        code: error.code,
                        field: "firebaseIdToken",
                        message: error.message,
                    });
                }

                if (error?.code === "FIREBASE_ID_TOKEN_INVALID") {
                    return res.status(401).json({
                        success: false,
                        code: error.code,
                        field: "firebaseIdToken",
                        message: error.message,
                    });
                }

                if (error?.code === "FIREBASE_UID_MISSING") {
                    return res.status(401).json({
                        success: false,
                        code: error.code,
                        message: error.message,
                    });
                }

                if (error?.code === "FIREBASE_PHONE_PROVIDER_REQUIRED") {
                    return res.status(403).json({
                        success: false,
                        code: error.code,
                        message: error.message,
                    });
                }

                if (error?.code === "FIREBASE_PHONE_NOT_FOUND") {
                    return res.status(401).json({
                        success: false,
                        code: error.code,
                        message: error.message,
                    });
                }

                if (error?.code === "FIREBASE_PHONE_INVALID") {
                    return res.status(401).json({
                        success: false,
                        code: error.code,
                        message: error.message,
                    });
                }

                if (error?.code === "SELLER_PHONE_REQUIRED") {
                    return res.status(400).json({
                        success: false,
                        code: error.code,
                        field: "phone",
                        message: error.message,
                    });
                }

                if (error?.code === "SELLER_PHONE_INVALID") {
                    return res.status(400).json({
                        success: false,
                        code: error.code,
                        field: "phone",
                        message: error.message,
                    });
                }

                if (error?.code === "FIREBASE_PHONE_MISMATCH") {
                    return res.status(403).json({
                        success: false,
                        code: error.code,
                        message: error.message,
                    });
                }

                if (error?.code === "FIREBASE_PHONE_VERIFICATION_FAILED") {
                    return res.status(403).json({
                        success: false,
                        code: error.code,
                        message: error.message,
                    });
                }

                return next(error);
            }
        } else {
            /* ---------------- EMAIL / TELEGRAM ---------------- */

            try {
                otpVerification = await verifyLoginOtp({
                    sellerId: normalizedSellerId,
                    otp: normalizedOtp,
                    verificationMethod: normalizedVerificationMethod,
                });

                logStep("verifySellerLoginOtp — OTP verified", {
                    verificationMethod: normalizedVerificationMethod,
                });
            } catch (error) {
                logError("verifySellerLoginOtp — verifyLoginOtp failed", error);

                if (error.code === "OTP_LOCKED") {
                    req.session.sellerLogin = {
                        ...sellerLoginSession,
                        otpAttempts: error.attempts || OTP_MAX_ATTEMPTS,
                        otpLockedUntil: error.lockedUntil,
                    };
                    await saveSession(req);

                    return res.status(429).json({
                        success: false,
                        code: "OTP_LOCKED",
                        message: error.message,
                        attempts: error.attempts,
                        maxAttempts: error.maxAttempts || OTP_MAX_ATTEMPTS,
                        remainingSeconds: error.remainingSeconds,
                        lockedUntil: error.lockedUntil,
                    });
                }

                if (error.code === "OTP_MAX_ATTEMPTS") {
                    req.session.sellerLogin = {
                        ...sellerLoginSession,
                        otpAttempts: OTP_MAX_ATTEMPTS,
                        otpLockedUntil: error.lockedUntil,
                    };
                    await saveSession(req);

                    return res.status(429).json({
                        success: false,
                        code: "OTP_MAX_ATTEMPTS",
                        message: error.message,
                        attempts: OTP_MAX_ATTEMPTS,
                        maxAttempts: OTP_MAX_ATTEMPTS,
                        remainingAttempts: 0,
                        lockMinutes: OTP_LOCK_MINUTES,
                        lockedUntil: error.lockedUntil,
                    });
                }

                if (error.code === "INVALID_OTP") {
                    req.session.sellerLogin = {
                        ...sellerLoginSession,
                        otpAttempts: error.attempts || 0,
                    };
                    await saveSession(req);

                    return res.status(400).json({
                        success: false,
                        code: "INVALID_OTP",
                        message: error.message,
                        attempts: error.attempts,
                        maxAttempts: error.maxAttempts || OTP_MAX_ATTEMPTS,
                        remainingAttempts: error.remainingAttempts,
                    });
                }

                if (error.code === "OTP_EXPIRED") {
                    return res.status(410).json({
                        success: false,
                        code: "OTP_EXPIRED",
                        message:
                            "Login OTP has expired. Please request a new OTP.",
                        expired: true,
                    });
                }

                if (error.code === "LOGIN_OTP_NOT_FOUND") {
                    return res.status(404).json({
                        success: false,
                        code: "LOGIN_OTP_NOT_FOUND",
                        message: error.message,
                    });
                }

                if (error.code === "OTP_ALREADY_VERIFIED") {
                    return res.status(400).json({
                        success: false,
                        code: "OTP_ALREADY_VERIFIED",
                        message: error.message,
                    });
                }

                throw error;
            }
        }

        if (!otpVerification || otpVerification.success !== true) {
            logError(
                "verifySellerLoginOtp — verification did not return success",
                new Error("OTP verification returned no success flag")
            );
            return res.status(400).json({
                success: false,
                code: "OTP_VERIFICATION_FAILED",
                message: "Login verification failed.",
            });
        }

        if (!JWT_SECRET) {
            return res.status(500).json({
                success: false,
                code: "JWT_SECRET_MISSING",
                message: "Authentication configuration is missing.",
            });
        }

        /* ---------------- COMMIT LOGIN + FLAGS ---------------- */

        verificationTransaction = await Seller.sequelize.transaction();

        const [updatedRows] = await SellerLogin.update(
            {
                otpVerifiedAt: new Date(),
                loginAt: new Date(),
                status: "success",
            },
            {
                where: {
                    id: activeLogin.id,
                    sellerId: normalizedSellerId,
                    email: seller.email,
                    verificationMethod: normalizedVerificationMethod,
                    status: "pending",
                },
                transaction: verificationTransaction,
            }
        );

        if (updatedRows !== 1) {
            await verificationTransaction.rollback();
            verificationTransaction = null;
            return res.status(500).json({
                success: false,
                code: "LOGIN_RECORD_UPDATE_FAILED",
                message: "Unable to complete login.",
            });
        }

        const sellerUpdateData = {};

        if (
            normalizedVerificationMethod === "email" &&
            seller.emailVerified !== true
        ) {
            sellerUpdateData.emailVerified = true;
        }

        if (
            normalizedVerificationMethod === "sms" &&
            seller.phoneVerified !== true
        ) {
            sellerUpdateData.phoneVerified = true;
        }

        if (Object.keys(sellerUpdateData).length > 0) {
            await Seller.update(sellerUpdateData, {
                where: { id: seller.id },
                transaction: verificationTransaction,
            });
        }

        await verificationTransaction.commit();
        verificationTransaction = null;

        /* ---------------- JWT ---------------- */

        const normalizedJwtEmail =
            seller.email !== null &&
            seller.email !== undefined &&
            String(seller.email).trim().length > 0
                ? String(seller.email).trim().toLowerCase()
                : null;

        const normalizedJwtPhone =
            seller.phone !== null &&
            seller.phone !== undefined &&
            String(seller.phone).trim().length > 0
                ? String(seller.phone).replace(/[\s\-().]/g, "").trim() || null
                : null;

        const jwtPayload = {
            sellerId: seller.id,
            role: "seller",
            email: normalizedJwtEmail,
            phone: normalizedJwtPhone,
        };

        let token;

        try {
            token = jwt.sign(jwtPayload, JWT_SECRET, {
                expiresIn: JWT_EXPIRES_IN,
                audience: "sjr-crownia-seller",
                issuer: "sjr-crownia",
                subject: String(seller.id),
            });
        } catch (error) {
            logError("verifySellerLoginOtp — jwt.sign failed", error);
            return res.status(500).json({
                success: false,
                code: "JWT_SIGN_FAILED",
                message: "Unable to complete login. Please try again.",
            });
        }

        /* ---------------- SESSION ---------------- */

        let sessionRegenerated = true;
        let sessionWarning = null;

        try {
            await regenerateSession(req);
        } catch (error) {
            logError("verifySellerLoginOtp — regenerateSession failed", error);
            sessionRegenerated = false;
            sessionWarning = "SESSION_REGENERATION_FAILED";
        }

        try {
            req.session.sellerAuth = {
                sellerId: seller.id,
                role: seller.role,
                email: seller.email,
                phone: seller.phone,
                authenticated: true,
                loginId: activeLogin.id,
                loginAt: new Date().toISOString(),
            };

            await saveSession(req);
        } catch (error) {
            logError("verifySellerLoginOtp — session save failed", error);
            sessionWarning = sessionWarning || "SESSION_SAVE_FAILED";
        }

        console.log("✅ Seller authenticated successfully.", {
            sellerId: seller.id,
            verificationMethod: normalizedVerificationMethod,
            sessionRegenerated,
            sessionWarning,
        });

        return res.status(200).json({
            success: true,
            message: "Login successful.",
            token,
            tokenType: "Bearer",
            expiresIn: JWT_EXPIRES_IN,
            redirectTo: "/seller/dashboard",
            ...(sessionWarning ? { sessionWarning } : {}),
            seller: {
                id: seller.id,
                firstName: seller.firstName,
                lastName: seller.lastName,
                storeName: seller.storeName,
                email: seller.email,
                phone: seller.phone,
                role: seller.role,
                status: seller.status,
                emailVerified: seller.emailVerified,
                phoneVerified: seller.phoneVerified,
                verificationMethod: seller.verificationMethod,
                telegramChatId:
                    normalizedVerificationMethod === "telegram"
                        ? seller.telegramChatId
                        : undefined,
            },
        });
    } catch (error) {
        if (verificationTransaction && !verificationTransaction.finished) {
            try {
                await verificationTransaction.rollback();
            } catch (rollbackError) {
                console.error("❌ Verification rollback error:", rollbackError);
            }
        }

        /* ✅ NEW: don't leave the SellerLogin stuck in 'pending' */
        if (loginRecordForFailure && loginRecordForFailure.status === "pending") {
            try {
                await loginRecordForFailure.update({ status: "failed" });
                logWarn("verifySellerLoginOtp — marked SellerLogin failed", {
                    loginId: loginRecordForFailure.id,
                    code: error?.code,
                });
            } catch (updateError) {
                console.error(
                    "❌ Failed to mark SellerLogin as failed:",
                    updateError
                );
            }
        }

        logError("verifySellerLoginOtp threw", error);
        return next(error);
    }
};

/* =========================================================
   RESEND SELLER LOGIN OTP
========================================================= */

const resendSellerLoginOtp = async (req, res, next) => {
    try {
        logStep("resendSellerLoginOtp — start");

        const sellerLogin = req.session?.sellerLogin;

        if (!sellerLogin) {
            return res.status(403).json({
                success: false,
                code: "LOGIN_SESSION_EXPIRED",
                message: "Login session expired. Please login again.",
            });
        }

        if (req.session?.sellerAuth?.authenticated === true) {
            return res.status(400).json({
                success: false,
                code: "ALREADY_AUTHENTICATED",
                message: "Seller is already logged in.",
            });
        }

        const sellerId = validateSellerId(sellerLogin.sellerId);

        if (sellerId === null) {
            return res.status(403).json({
                success: false,
                code: "INVALID_LOGIN_SESSION",
                message: "Invalid seller login session.",
            });
        }

        const sessionEmail = normalizeEmail(sellerLogin.email);

        if (!validateEmail(sessionEmail)) {
            return res.status(403).json({
                success: false,
                code: "INVALID_LOGIN_SESSION",
                message: "Invalid seller login session.",
            });
        }

        const sessionVerificationMethod = normalizeString(
            sellerLogin.verificationMethod
        ).toLowerCase();

        if (!validateVerificationMethod(sessionVerificationMethod)) {
            return res.status(403).json({
                success: false,
                code: "INVALID_LOGIN_SESSION",
                message: "Invalid verification method in login session.",
            });
        }

        const loginId = validateLoginId(sellerLogin.loginId);

        if (loginId === null) {
            return res.status(403).json({
                success: false,
                code: "INVALID_LOGIN_SESSION",
                message: "Invalid seller login session.",
            });
        }

        const seller = await Seller.findOne({
            where: {
                id: sellerId,
                email: sessionEmail,
            },
        });

        if (!seller) {
            return res.status(404).json({
                success: false,
                code: "SELLER_NOT_FOUND",
                message: "Seller account not found.",
            });
        }

        const sellerDatabaseMethod = normalizeString(
            seller.verificationMethod
        ).toLowerCase();

        if (sellerDatabaseMethod !== sessionVerificationMethod) {
            return res.status(403).json({
                success: false,
                code: "VERIFICATION_METHOD_MISMATCH",
                message:
                    "Seller verification method does not match the login session.",
            });
        }

        const activeLogin = await SellerLogin.findOne({
            where: {
                id: loginId,
                sellerId,
                email: sessionEmail,
                verificationMethod: sessionVerificationMethod,
                status: "pending",
            },
        });

        if (!activeLogin) {
            return res.status(403).json({
                success: false,
                code: "INVALID_LOGIN_SESSION",
                message: "Invalid or expired seller login session.",
            });
        }

        /* ---------------- SMS RESEND IS CLIENT-SIDE ---------------- */

        if (sessionVerificationMethod === "sms") {
            const firebasePhoneNumber = toFirebaseIndianPhone(seller.phone);

            if (!firebasePhoneNumber) {
                return res.status(400).json({
                    success: false,
                    code: "INVALID_PHONE",
                    field: "phone",
                    message: "Seller phone number is invalid.",
                });
            }

            req.session.sellerLogin = {
                ...sellerLogin,
                sellerId,
                email: sessionEmail,
                verificationMethod: "sms",
                loginId: activeLogin.id,
                otpVerified: false,
                otpAttempts: 0,
                otpLockedUntil: null,
                firebasePhoneNumber,
            };

            await saveSession(req);

            return res.status(200).json({
                success: true,
                firebasePhoneAuth: true,
                firebaseResendOnClient: true,
                firebasePhoneNumber,
                loginId: activeLogin.id,
                sellerId,
                email: sessionEmail,
                verificationMethod: "sms",
                message: "Firebase SMS resend must be performed on the frontend.",
            });
        }

        /* ---------------- EMAIL / TELEGRAM RESEND ---------------- */

        let result;

        try {
            result = await resendLoginOtp({
                sellerId,
                verificationMethod: sessionVerificationMethod,
            });

            logStep("resendSellerLoginOtp — service returned", {
                otpSentAt: result?.otpSentAt,
                otpExpiresAt: result?.otpExpiresAt,
                resendAllowedAt: result?.resendAllowedAt,
            });
        } catch (error) {
            logError("resendSellerLoginOtp — resendLoginOtp failed", error);

            if (
                error.code === "OTP_RESEND_COOLDOWN" ||
                error.code === "OTP_COOLDOWN"
            ) {
                return res.status(429).json({
                    success: false,
                    code: error.code,
                    message: error.message,
                    remainingSeconds: error.remainingSeconds,
                    resendAllowedAt: error.resendAllowedAt,
                });
            }

            if (error.code === "OTP_LOCKED") {
                return res.status(429).json({
                    success: false,
                    code: error.code,
                    message: error.message,
                    remainingSeconds: error.remainingSeconds,
                    lockedUntil: error.lockedUntil,
                });
            }

            if (error.code === "OTP_ALREADY_VERIFIED") {
                return res.status(400).json({
                    success: false,
                    code: "OTP_ALREADY_VERIFIED",
                    message: error.message,
                });
            }

            if (error.code === "OTP_SEND_FAILED") {
                return res.status(500).json({
                    success: false,
                    code: "OTP_SEND_FAILED",
                    message: "Unable to send login OTP. Please try again.",
                });
            }

            throw error;
        }

        const [updatedRows] = await SellerLogin.update(
            {
                otpSentAt: result.otpSentAt || new Date(),
                otpVerifiedAt: null,
                status: "pending",
            },
            {
                where: {
                    id: activeLogin.id,
                    sellerId,
                    email: sessionEmail,
                    verificationMethod: sessionVerificationMethod,
                    status: "pending",
                },
            }
        );

        const recordUpdateWarning =
            updatedRows !== 1 ? "LOGIN_RECORD_UPDATE_FAILED" : null;

        if (recordUpdateWarning) {
            logWarn(
                "resendSellerLoginOtp — SellerLogin row not updated",
                { loginId: activeLogin.id, updatedRows }
            );
        }

        req.session.sellerLogin = {
            ...sellerLogin,
            sellerId,
            email: sessionEmail,
            verificationMethod: sessionVerificationMethod,
            loginId: activeLogin.id,
            otpVerified: false,
            otpAttempts: 0,
            otpLockedUntil: null,
            otpSentAt: result.otpSentAt || new Date().toISOString(),
            otpExpiresAt: result.otpExpiresAt,
            resendAllowedAt: result.resendAllowedAt,
        };

        await saveSession(req);

        return res.status(200).json({
            success: true,
            message: "A new login OTP has been sent.",
            loginId: activeLogin.id,
            sellerId: result.sellerId || sellerId,
            email: sessionEmail,
            verificationMethod: sessionVerificationMethod,
            otpExpiresIn: result.otpExpiresIn || OTP_EXPIRY_MINUTES * 60,
            otpExpiresAt: result.otpExpiresAt,
            resendCooldown:
                result.resendCooldown || OTP_RESEND_COOLDOWN_SECONDS,
            resendAllowedAt: result.resendAllowedAt,
            attempts: 0,
            maxAttempts: OTP_MAX_ATTEMPTS,
            ...(recordUpdateWarning ? { recordUpdateWarning } : {}),
        });
    } catch (error) {
        logError("resendSellerLoginOtp threw", error);

        if (error?.code === "SELLER_NOT_FOUND") {
            return res.status(404).json({
                success: false,
                code: "SELLER_NOT_FOUND",
                message: "Seller account not found.",
            });
        }

        if (error?.code === "OTP_SEND_FAILED") {
            return res.status(500).json({
                success: false,
                code: "OTP_SEND_FAILED",
                message: "Unable to send login OTP. Please try again.",
            });
        }

        if (
            error?.code === "PHONE_REQUIRED" ||
            error?.code === "INVALID_PHONE"
        ) {
            return res.status(400).json({
                success: false,
                code: error.code,
                field: "phone",
                message: error.message,
            });
        }

        if (error?.code === "TELEGRAM_CHAT_ID_REQUIRED") {
            return res.status(400).json({
                success: false,
                code: error.code,
                message: error.message,
            });
        }

        if (error?.code === "INVALID_TELEGRAM_CHAT_ID") {
            return res.status(400).json({
                success: false,
                code: error.code,
                message: error.message,
            });
        }

        if (error?.code === "TELEGRAM_OTP_SEND_FAILED") {
            return res.status(502).json({
                success: false,
                code: error.code,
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

const logoutSeller = async (req, res, next) => {
    try {
        const sellerAuth = req.session?.sellerAuth;

        logStep("logoutSeller — start", {
            hasSellerAuth: Boolean(sellerAuth),
            loginId: sellerAuth?.loginId,
            sellerId: sellerAuth?.sellerId,
        });

        if (sellerAuth?.loginId && sellerAuth?.sellerId) {
            try {
                await SellerLogin.update(
                    {
                        logoutAt: new Date(),
                        status: "logged_out",
                    },
                    {
                        where: {
                            id: sellerAuth.loginId,
                            sellerId: sellerAuth.sellerId,
                        },
                    }
                );
            } catch (error) {
                /* Some enums do not include "logged_out" */
                try {
                    await SellerLogin.update(
                        {
                            logoutAt: new Date(),
                            status: "success",
                        },
                        {
                            where: {
                                id: sellerAuth.loginId,
                                sellerId: sellerAuth.sellerId,
                            },
                        }
                    );
                } catch (fallbackError) {
                    console.error(
                        "❌ Failed to update SellerLogin during logout:",
                        fallbackError
                    );
                }
            }
        }

        let destroyWarning = null;

        try {
            await destroySession(req);
        } catch (error) {
            logError("logoutSeller — destroySession failed", error);
            destroyWarning = "SESSION_DESTROY_FAILED";
        }

        /* ✅ Clear cookie with the SAME options used when setting it */
        res.clearCookie(SESSION_COOKIE_NAME, SESSION_COOKIE_OPTIONS);

        return res.status(200).json({
            success: true,
            message: "Seller logged out successfully.",
            redirectTo: "/seller/login",
            ...(destroyWarning ? { warning: destroyWarning } : {}),
        });
    } catch (error) {
        logError("logoutSeller threw", error);

        /* Best-effort cookie clear even on unexpected error */
        try {
            res.clearCookie(SESSION_COOKIE_NAME, SESSION_COOKIE_OPTIONS);
        } catch {
            /* ignore */
        }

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