"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER OTP SERVICE

   FILE:
   src/services/seller/sellerOtpService.js
========================================================= */

/* =========================================================
   PACKAGES
========================================================= */

const crypto = require("crypto");
const { Op } = require("sequelize");

/* =========================================================
   MODELS
========================================================= */

const { SellerRegistration, SellerOtp } = require("../../models");

/* =========================================================
   SERVICES & UTILS
========================================================= */

const { generateOtp } = require("../../utils/generateOtp");
const { hashPassword } = require("../../utils/hashPassword");
const { sendSellerEmailOtp } = require("./sellerEmailService");
const { sendSellerTelegramOtp } = require("./sellerTelegramService");
const { createTelegramLinkForRegistration } = require("./sellerTelegramLinkService");
const {
    verifyFirebaseIdToken,
    verifyFirebasePhoneMatch,
    verifyFirebasePhoneProvider,
} = require("./firebaseService");

const env = require("../../config/env");

/* =========================================================
   CONFIGURATION
========================================================= */

const otpCfg = env.otp || {};

const OTP_EXPIRY_MINUTES = otpCfg.expiryMinutes || 10;
const OTP_RESEND_SECONDS = otpCfg.resendSeconds || 60;
const OTP_MAX_ATTEMPTS = otpCfg.maxAttempts || 5;
const OTP_LOCK_MINUTES = otpCfg.lockMinutes || 5;
const OTP_LENGTH = otpCfg.length || 6;

const OTP_REGEX = new RegExp(`^\\d{${OTP_LENGTH}}$`);

/** Hard cap on email delivery so the HTTP request can't hang */
const EMAIL_DELIVERY_TIMEOUT_MS = 8000;

/** Hard cap on Telegram delivery so the HTTP request can't hang */
const TELEGRAM_DELIVERY_TIMEOUT_MS = 8000;

/* =========================================================
   DEBUG LOGGING
========================================================= */

const DEBUG_OTP =
    String(process.env.DEBUG_OTP || "").toLowerCase() === "true" ||
    String(process.env.DEBUG_OTP || "") === "1";

const LOG_PREFIX = "[sellerOtpService]";

function logStep(step, data) {
    if (!DEBUG_OTP) return;
    if (data === undefined) {
        console.log(`${LOG_PREFIX} ▶ ${step}`);
    } else {
        console.log(`${LOG_PREFIX} ▶ ${step}`, data);
    }
}

function logWarn(step, data) {
    console.warn(`${LOG_PREFIX} ⚠ ${step}`, data ?? "");
}

function logError(step, error) {
    console.error(`${LOG_PREFIX} ✖ ${step}`, {
        message: error?.message,
        code: error?.code,
        statusCode: error?.statusCode,
        telegramErrorCode: error?.telegramErrorCode,
        isTimeout: error?.isTimeout,
        stack: error?.stack,
    });
}

/* =========================================================
   SUPPORTED METHODS
========================================================= */

const SUPPORTED_VERIFICATION_METHODS = ["email", "sms", "telegram"];

/* =========================================================
   ERROR CREATOR
========================================================= */

const createOtpError = (code, message, extra = {}) => {
    const error = new Error(message);
    error.code = code;
    Object.assign(error, extra);
    return error;
};

/* =========================================================
   NORMALIZE
========================================================= */

const normalizeEmail = (email) => String(email || "").trim().toLowerCase();
const normalizePhone = (phone) => String(phone || "").trim().replace(/\D/g, "");

/* =========================================================
   VALIDATE INDIAN PHONE
========================================================= */

const validateIndianPhone = (phone) => {
    const normalized = normalizePhone(phone);
    if (!normalized) {
        throw createOtpError("PHONE_REQUIRED", "Phone number is required.", { statusCode: 400 });
    }

    let indianPhone = normalized;

    if (/^91[6-9]\d{9}$/.test(indianPhone)) indianPhone = indianPhone.substring(2);
    if (indianPhone.startsWith("0091")) indianPhone = indianPhone.substring(4);

    if (!/^[6-9]\d{9}$/.test(indianPhone)) {
        throw createOtpError("INVALID_PHONE", "Please enter a valid Indian mobile number.", { statusCode: 400 });
    }
    return indianPhone;
};

/* =========================================================
   FIREBASE PHONE FORMAT
========================================================= */

const toFirebasePhoneNumber = (phone) => {
    const normalized = validateIndianPhone(phone);
    return `+91${normalized}`;
};

/* =========================================================
   TELEGRAM CHAT ID
========================================================= */

const normalizeTelegramChatId = (chatId) => {
    if (chatId === undefined || chatId === null) return "";
    return String(chatId).trim();
};

const validateTelegramChatId = (chatId) => {
    const normalized = normalizeTelegramChatId(chatId);
    logStep("validateTelegramChatId", { raw: chatId, normalized });

    if (!normalized) {
        throw createOtpError(
            "TELEGRAM_CHAT_ID_REQUIRED",
            "Telegram is not connected. Please open the SJR CROWNIA Telegram bot and press START.",
            { statusCode: 400 }
        );
    }
    if (!/^-?\d+$/.test(normalized)) {
        throw createOtpError("INVALID_TELEGRAM_CHAT_ID", "Invalid Telegram chat ID.", { statusCode: 400 });
    }
    return normalized;
};

/* =========================================================
   REGISTRATION ID VALIDATION
========================================================= */

const validateRegistrationId = (registrationId) => {
    if (registrationId === undefined || registrationId === null || String(registrationId).trim() === "") {
        throw createOtpError("REGISTRATION_ID_REQUIRED", "Registration ID is required.", { statusCode: 400 });
    }
    const number = Number(registrationId);
    if (!Number.isSafeInteger(number) || number <= 0) {
        throw createOtpError("INVALID_REGISTRATION_ID", "Invalid registration ID.", { statusCode: 400 });
    }
    return number;
};

/* =========================================================
   VERIFICATION METHOD
========================================================= */

const normalizeVerificationMethod = (method) => String(method || "").trim().toLowerCase();

const validateVerificationMethod = (method) => {
    if (!SUPPORTED_VERIFICATION_METHODS.includes(method)) {
        throw createOtpError(
            "INVALID_VERIFICATION_METHOD",
            "Verification method must be email, sms, or telegram.",
            { statusCode: 400 }
        );
    }
};

/* =========================================================
   DATE HELPERS
========================================================= */

const getOtpExpiry = (fromDate = new Date()) => {
    return new Date(fromDate.getTime() + OTP_EXPIRY_MINUTES * 60 * 1000);
};

const getLockTime = () => {
    return new Date(Date.now() + OTP_LOCK_MINUTES * 60 * 1000);
};

/* =========================================================
   HASH OTP
========================================================= */

const hashOtp = (otp) => {
    return crypto.createHash("sha256").update(String(otp)).digest("hex");
};

const compareOtpHash = (providedOtp, storedOtpHash) => {
    try {
        const providedHash = hashOtp(providedOtp);
        const storedHash = String(storedOtpHash || "").trim().toLowerCase();
        if (!/^[a-f0-9]{64}$/.test(storedHash)) return false;
        return crypto.timingSafeEqual(
            Buffer.from(providedHash, "hex"),
            Buffer.from(storedHash, "hex")
        );
    } catch {
        return false;
    }
};

/* =========================================================
   INVALIDATE OLD OTPs
========================================================= */

const invalidateOldOtps = async ({ registrationId, transaction }) => {
    const [affected] = await SellerOtp.update(
        { verified: true, verifiedAt: new Date() },
        { where: { registrationId, verified: false }, transaction }
    );
    logStep("invalidateOldOtps", { registrationId, affected });
};

/* =========================================================
   FIND CURRENT OTP
========================================================= */

const findCurrentOtp = async ({ registrationId, transaction }) => {
    return SellerOtp.findOne({
        where: { registrationId, verified: false },
        order: [["createdAt", "DESC"]],
        transaction,
        lock: transaction?.LOCK?.UPDATE,
    });
};

/* =========================================================
   COOLDOWN
========================================================= */

const checkOtpCooldown = (otpRecord) => {
    if (!otpRecord) return;

    const sentAt = otpRecord.sentAt ? new Date(otpRecord.sentAt).getTime() : NaN;
    if (!Number.isFinite(sentAt)) return;

    const elapsed = Math.floor((Date.now() - sentAt) / 1000);

    logStep("checkOtpCooldown", { sentAt: otpRecord.sentAt, elapsed, required: OTP_RESEND_SECONDS });

    if (elapsed < OTP_RESEND_SECONDS) {
        const remaining = OTP_RESEND_SECONDS - elapsed;
        throw createOtpError(
            "OTP_COOLDOWN",
            `Please wait ${remaining} seconds before requesting another OTP.`,
            { statusCode: 429, remainingSeconds: remaining }
        );
    }
};

/* =========================================================
   OTP LOCK
========================================================= */

const checkOtpLock = async ({ otpRecord, transaction }) => {
    if (!otpRecord?.lockedUntil) return;

    const lockedUntil = new Date(otpRecord.lockedUntil).getTime();

    if (Number.isFinite(lockedUntil) && Date.now() < lockedUntil) {
        const remainingSeconds = Math.ceil((lockedUntil - Date.now()) / 1000);
        throw createOtpError(
            "OTP_LOCKED",
            "OTP is temporarily locked.",
            { statusCode: 429, remainingSeconds, lockedUntil: new Date(lockedUntil).toISOString() }
        );
    }

    await otpRecord.update({ lockedUntil: null, attempts: 0 }, { transaction });
};

/* =========================================================
   REGISTRATION EXPIRY
========================================================= */

const checkRegistrationExpiry = (registration) => {
    if (!registration?.expiresAt) {
        throw createOtpError(
            "REGISTRATION_EXPIRED",
            "Seller registration expiry is missing. Please restart registration.",
            { statusCode: 400 }
        );
    }

    const expiry = new Date(registration.expiresAt).getTime();

    if (!Number.isFinite(expiry) || Date.now() >= expiry) {
        throw createOtpError(
            "REGISTRATION_EXPIRED",
            "Seller registration has expired. Please restart registration.",
            { statusCode: 400 }
        );
    }

    return expiry;
};

/* =========================================================
   CONTACT MATCH
========================================================= */

const checkRegistrationContactDetails = ({ registration, email, phone }) => {
    if (normalizeEmail(registration.email) !== email) {
        throw createOtpError("EMAIL_MISMATCH", "Email does not match the registration.", { statusCode: 400 });
    }
    if (normalizePhone(registration.phone) !== phone) {
        throw createOtpError("PHONE_MISMATCH", "Phone number does not match the registration.", { statusCode: 400 });
    }
};

const checkRegistrationMethod = ({ registration, verificationMethod }) => {
    if (normalizeVerificationMethod(registration.verificationMethod) !== verificationMethod) {
        throw createOtpError(
            "VERIFICATION_METHOD_MISMATCH",
            "Verification method does not match the registration.",
            { statusCode: 400 }
        );
    }
};

/* =========================================================
   DELIVERY ERROR CLASSIFIERS
========================================================= */

const classifyEmailDeliveryError = ({ sendError, action = "send" }) => {
    logError(`email delivery failed (${action})`, sendError);
    return createOtpError(
        "EMAIL_OTP_SEND_FAILED",
        action === "resend" ? "Unable to resend OTP through email." : "Unable to send OTP through email.",
        { statusCode: 502 }
    );
};

const classifyTelegramDeliveryError = ({ sendError, action = "send" }) => {
    logError(`telegram delivery failed (${action})`, sendError);

    if (
        sendError?.code === "TELEGRAM_CHAT_ID_REQUIRED" ||
        sendError?.code === "INVALID_TELEGRAM_CHAT_ID" ||
        sendError?.code === "TELEGRAM_BOT_NOT_CONFIGURED"
    ) {
        return sendError;
    }

    const telegramErrorCode =
        sendError?.telegramErrorCode ??
        sendError?.response?.error_code ??
        sendError?.response?.body?.error_code ??
        null;

    let message = action === "resend"
        ? "Unable to resend OTP through Telegram."
        : "Unable to send OTP through Telegram.";

    if (Number(telegramErrorCode) === 403) {
        message = "Telegram could not reach you. Please open the SJR CROWNIA bot and press START.";
    }
    if (Number(telegramErrorCode) === 400) {
        message = "Telegram rejected the chat ID. Please reconnect Telegram.";
    }

    return createOtpError("TELEGRAM_OTP_SEND_FAILED", message, { statusCode: 502, telegramErrorCode });
};

/* =========================================================
   TIMED EMAIL DELIVERY
========================================================= */

const sendEmailOtpWithTimeout = async ({ email, firstName, otp }) => {
    let timer = null;

    const timeoutPromise = new Promise((_, reject) => {
        timer = setTimeout(() => {
            reject(createOtpError(
                "EMAIL_OTP_SEND_FAILED",
                "Email delivery timed out. Please try again or use a different verification method.",
                { statusCode: 504, isTimeout: true }
            ));
        }, EMAIL_DELIVERY_TIMEOUT_MS);
    });

    try {
        logStep("email delivery — start", { email: email.replace(/(.{2}).+(@.*)/, "$1***$2") });
        const result = await Promise.race([
            sendSellerEmailOtp({
                email,
                firstName,
                otp,
                expiresInMinutes: OTP_EXPIRY_MINUTES,
            }),
            timeoutPromise,
        ]);
        logStep("email delivery — ok", { messageId: result?.messageId || null });
        return result;
    } finally {
        if (timer) clearTimeout(timer);
    }
};

/* =========================================================
   ✅ NEW: TIMED TELEGRAM DELIVERY
========================================================= */

const sendTelegramOtpWithTimeout = async ({ chatId, otp, purpose }) => {
    let timer = null;

    const timeoutPromise = new Promise((_, reject) => {
        timer = setTimeout(() => {
            reject(createOtpError(
                "TELEGRAM_OTP_SEND_FAILED",
                "Telegram delivery timed out. Please try again.",
                { statusCode: 504, isTimeout: true }
            ));
        }, TELEGRAM_DELIVERY_TIMEOUT_MS);
    });

    try {
        logStep("telegram delivery — start", { chatId, purpose });
        const result = await Promise.race([
            sendSellerTelegramOtp({
                chatId,
                otp,
                expiresInMinutes: OTP_EXPIRY_MINUTES,
                purpose,
            }),
            timeoutPromise,
        ]);
        logStep("telegram delivery — ok", {
            messageId: result?.messageId || result?.result?.message_id || null,
        });
        return result;
    } finally {
        if (timer) clearTimeout(timer);
    }
};

/* =========================================================
   SEND EMAIL OTP
========================================================= */

const sendEmailOtp = async ({ email, firstName, otp }) => {
    try {
        await sendEmailOtpWithTimeout({ email, firstName, otp });
        return { method: "email", deliveryMethod: "email", otpSent: true };
    } catch (error) {
        if (error?.code === "EMAIL_OTP_SEND_FAILED" && error?.isTimeout) {
            throw error;
        }
        throw classifyEmailDeliveryError({ sendError: error, action: "send" });
    }
};

/* =========================================================
   SEND TELEGRAM OTP
========================================================= */

const sendTelegramOtp = async ({ telegramChatId, otp, action = "send" }) => {
    const chatId = validateTelegramChatId(telegramChatId);

    try {
        const result = await sendTelegramOtpWithTimeout({
            chatId,
            otp,
            purpose: "registration",
        });

        return {
            method: "telegram",
            deliveryMethod: "telegram",
            messageId: result?.messageId || result?.result?.message_id || null,
            otpSent: true,
        };
    } catch (error) {
        if (error?.code === "TELEGRAM_OTP_SEND_FAILED" && error?.isTimeout) {
            throw error;
        }
        throw classifyTelegramDeliveryError({ sendError: error, action });
    }
};

/* =========================================================
   SEND INITIAL OTP / CREATE REGISTRATION
========================================================= */

const sendOtp = async ({
    firstName,
    lastName,
    storeName,
    email,
    phone,
    verificationMethod,
    password,
}) => {
    let transaction = null;

    try {
        const normalizedFirstName = String(firstName || "").trim();
        const normalizedLastName = String(lastName || "").trim();
        const normalizedStoreName = String(storeName || "").trim();
        const normalizedEmail = normalizeEmail(email);
        const normalizedPhone = validateIndianPhone(phone);
        const normalizedPassword = String(password || "");
        const normalizedMethod = normalizeVerificationMethod(verificationMethod);

        logStep("sendOtp — start", {
            email: normalizedEmail,
            phone: normalizedPhone,
            verificationMethod: normalizedMethod,
        });

        if (!normalizedFirstName) throw createOtpError("FIRST_NAME_REQUIRED", "First name is required.", { statusCode: 400 });
        if (!normalizedLastName) throw createOtpError("LAST_NAME_REQUIRED", "Last name is required.", { statusCode: 400 });
        if (!normalizedStoreName) throw createOtpError("STORE_NAME_REQUIRED", "Store name is required.", { statusCode: 400 });
        if (!normalizedEmail) throw createOtpError("EMAIL_REQUIRED", "Email is required.", { statusCode: 400 });
        if (!normalizedPassword) throw createOtpError("PASSWORD_REQUIRED", "Password is required.", { statusCode: 400 });

        validateVerificationMethod(normalizedMethod);

        transaction = await SellerRegistration.sequelize.transaction();

        let registration = await SellerRegistration.findOne({
            where: { email: normalizedEmail },
            order: [["createdAt", "DESC"]],
            transaction,
            lock: transaction.LOCK.UPDATE,
        });

        logStep("existing registration by email", registration ? {
            id: registration.id,
            verificationMethod: registration.verificationMethod,
            telegramChatId: registration.telegramChatId,
            expiresAt: registration.expiresAt,
            verified: registration.verified,
        } : null);

        if (registration) {
            const expiry = registration.expiresAt ? new Date(registration.expiresAt).getTime() : NaN;
            if (Number.isFinite(expiry) && Date.now() >= expiry) {
                await SellerOtp.update(
                    { verified: true, verifiedAt: new Date() },
                    { where: { registrationId: registration.id, verified: false }, transaction }
                );
                await registration.destroy({ transaction });
                registration = null;
                logStep("expired registration destroyed");
            }
        }

        if (registration && (normalizedMethod === "email" || normalizedMethod === "telegram")) {
            const recentOtp = await findCurrentOtp({ registrationId: registration.id, transaction });
            if (recentOtp) checkOtpCooldown(recentOtp);
        }

        const conflictingRegistration = await SellerRegistration.findOne({
            where: { phone: normalizedPhone, email: { [Op.ne]: normalizedEmail } },
            transaction,
            lock: transaction.LOCK.UPDATE,
        });

        if (conflictingRegistration) {
            const expiry = conflictingRegistration.expiresAt
                ? new Date(conflictingRegistration.expiresAt).getTime()
                : NaN;

            if (Number.isFinite(expiry) && expiry > Date.now()) {
                throw createOtpError(
                    "PHONE_ALREADY_PENDING",
                    "This phone number is already associated with another pending registration.",
                    { statusCode: 409 }
                );
            }
            await conflictingRegistration.destroy({ transaction });
        }

        const passwordHash = await hashPassword(normalizedPassword);
        const registrationExpiresAt = getOtpExpiry();

        if (!registration) {
            try {
                registration = await SellerRegistration.create(
                    {
                        firstName: normalizedFirstName,
                        lastName: normalizedLastName,
                        storeName: normalizedStoreName,
                        email: normalizedEmail,
                        phone: normalizedPhone,
                        passwordHash,
                        verificationMethod: normalizedMethod,
                        verified: false,
                        verifiedAt: null,
                        telegramChatId: null,
                        telegramLinkToken: null,
                        telegramLinkTokenExpiresAt: null,
                        expiresAt: registrationExpiresAt,
                    },
                    { transaction }
                );
                logStep("registration created", { id: registration.id });
            } catch (createError) {
                if (createError?.name === "SequelizeUniqueConstraintError") {
                    throw createOtpError(
                        "REGISTRATION_ALREADY_IN_PROGRESS",
                        "A registration attempt for this email or phone number is already in progress. Please try again in a few seconds.",
                        { statusCode: 409 }
                    );
                }
                throw createError;
            }
        } else {
            const updateData = {
                firstName: normalizedFirstName,
                lastName: normalizedLastName,
                storeName: normalizedStoreName,
                phone: normalizedPhone,
                passwordHash,
                verificationMethod: normalizedMethod,
                verified: false,
                verifiedAt: null,
                expiresAt: registrationExpiresAt,
            };

            if (normalizedMethod !== "telegram") {
                updateData.telegramChatId = null;
                updateData.telegramLinkToken = null;
                updateData.telegramLinkTokenExpiresAt = null;
            }

            await registration.update(updateData, { transaction });
            logStep("registration updated", {
                id: registration.id,
                verificationMethod: normalizedMethod,
                telegramChatId: registration.telegramChatId,
            });
        }

        /* ===================================================
           TELEGRAM
        =================================================== */

        if (normalizedMethod === "telegram") {
            logStep("telegram branch — check chat id", {
                registrationId: registration.id,
                hasTelegramChatId: Boolean(registration.telegramChatId),
                telegramChatId: registration.telegramChatId,
            });

            if (registration.telegramChatId) {
                const telegramChatId = validateTelegramChatId(registration.telegramChatId);
                const otp = generateOtp();
                const sentAt = new Date();
                const expiresAt = getOtpExpiry(sentAt);

                await invalidateOldOtps({ registrationId: registration.id, transaction });

                await SellerOtp.create(
                    {
                        registrationId: registration.id,
                        email: normalizedEmail,
                        phone: normalizedPhone,
                        otpHash: hashOtp(otp),
                        verificationMethod: "telegram",
                        sentAt,
                        expiresAt,
                        attempts: 0,
                        maxAttempts: OTP_MAX_ATTEMPTS,
                        lockedUntil: null,
                        verified: false,
                        verifiedAt: null,
                    },
                    { transaction }
                );

                await registration.update({ expiresAt }, { transaction });
                await transaction.commit();
                transaction = null;

                logStep("telegram OTP row created — sending now", {
                    registrationId: registration.id,
                    telegramChatId,
                });

                try {
                    const delivery = await sendTelegramOtp({
                        telegramChatId,
                        otp,
                        action: "send",
                    });

                    const resendAllowedAt = new Date(sentAt.getTime() + OTP_RESEND_SECONDS * 1000);

                    return {
                        success: true,
                        registrationId: registration.id,
                        verificationMethod: "telegram",
                        awaitingTelegramLink: false,
                        linked: true,
                        telegramAlreadyLinked: true,
                        otpSent: true,
                        deliveryMethod: "telegram",
                        messageId: delivery?.messageId || null,
                        sentAt: sentAt.toISOString(),
                        expiresAt: expiresAt.toISOString(),
                        otpExpiresAt: expiresAt.toISOString(),
                        expiresInMinutes: OTP_EXPIRY_MINUTES,
                        resendCooldownSeconds: OTP_RESEND_SECONDS,
                        resendAllowedAt: resendAllowedAt.toISOString(),
                        maxAttempts: OTP_MAX_ATTEMPTS,
                        lockMinutes: OTP_LOCK_MINUTES,
                        message: "OTP sent successfully to your linked Telegram account.",
                    };
                } catch (deliveryError) {
                    try {
                        await SellerOtp.update(
                            { verified: true, verifiedAt: new Date() },
                            { where: { registrationId: registration.id, verified: false } }
                        );
                    } catch (cleanupError) {
                        console.error("❌ Telegram OTP cleanup error:", cleanupError);
                    }
                    throw deliveryError;
                }
            }

            /* ---- No chat id yet → generate deep link ---- */
            await transaction.commit();
            transaction = null;

            logStep("telegram branch — no chat id, creating deep link", { registrationId: registration.id });

            const link = await createTelegramLinkForRegistration(registration.id);
            logStep("telegram link created", link);

            return {
                success: true,
                registrationId: registration.id,
                verificationMethod: "telegram",
                awaitingTelegramLink: true,
                linked: false,
                telegramAlreadyLinked: false,
                otpSent: false,
                telegramLink: link.telegramLink,
                botUsername: link.botUsername,
                telegramLinkExpiresAt: link.expiresAt,
                telegramLinkExpiresInMinutes: link.expiresInMinutes,
                message: "Open the Telegram link and press START to receive your OTP.",
            };
        }

        /* ===================================================
           FIREBASE SMS
        =================================================== */

        if (normalizedMethod === "sms") {
            await transaction.commit();
            transaction = null;

            return {
                success: true,
                registrationId: registration.id,
                verificationMethod: "sms",
                deliveryMethod: "firebase",
                firebasePhoneAuth: true,
                otpSent: false,
                firebasePhoneNumber: toFirebasePhoneNumber(normalizedPhone),
                registrationExpiresAt: registrationExpiresAt.toISOString(),
                registrationExpiresInMinutes: OTP_EXPIRY_MINUTES,
                message: "Registration created. Start Firebase Phone Authentication on the frontend to receive the SMS OTP.",
            };
        }

        /* ===================================================
           EMAIL
        =================================================== */

        const otp = generateOtp();
        const sentAt = new Date();
        const expiresAt = getOtpExpiry(sentAt);

        await invalidateOldOtps({ registrationId: registration.id, transaction });

        await SellerOtp.create(
            {
                registrationId: registration.id,
                email: normalizedEmail,
                phone: normalizedPhone,
                otpHash: hashOtp(otp),
                verificationMethod: "email",
                sentAt,
                expiresAt,
                attempts: 0,
                maxAttempts: OTP_MAX_ATTEMPTS,
                lockedUntil: null,
                verified: false,
                verifiedAt: null,
            },
            { transaction }
        );

        await registration.update({ expiresAt }, { transaction });
        await transaction.commit();
        transaction = null;

        try {
            await sendEmailOtp({
                email: normalizedEmail,
                firstName: normalizedFirstName,
                otp,
            });
        } catch (deliveryError) {
            try {
                await SellerOtp.update(
                    { verified: true, verifiedAt: new Date() },
                    { where: { registrationId: registration.id, verified: false } }
                );
            } catch (cleanupError) {
                console.error("❌ Email OTP cleanup error:", cleanupError);
            }
            throw deliveryError;
        }

        const resendAllowedAt = new Date(sentAt.getTime() + OTP_RESEND_SECONDS * 1000);

        return {
            success: true,
            registrationId: registration.id,
            verificationMethod: "email",
            deliveryMethod: "email",
            otpSent: true,
            sentAt: sentAt.toISOString(),
            expiresAt: expiresAt.toISOString(),
            otpExpiresAt: expiresAt.toISOString(),
            expiresInMinutes: OTP_EXPIRY_MINUTES,
            resendCooldownSeconds: OTP_RESEND_SECONDS,
            resendAllowedAt: resendAllowedAt.toISOString(),
            maxAttempts: OTP_MAX_ATTEMPTS,
            lockMinutes: OTP_LOCK_MINUTES,
            message: "OTP sent successfully through email.",
        };

    } catch (error) {
        if (transaction && !transaction.finished) {
            try {
                await transaction.rollback();
            } catch (rollbackError) {
                console.error("❌ OTP rollback error:", rollbackError);
            }
        }
        logError("sendOtp threw", error);
        throw error;
    }
};

/* =========================================================
   TELEGRAM /START OTP
   =========================================================
   Call this from your bot's /start (deep-link) handler.
========================================================= */

const sendTelegramOtpForLinkedRegistration = async ({ registrationId }) => {
    let transaction = null;

    try {
        const safeRegistrationId = validateRegistrationId(registrationId);
        logStep("sendTelegramOtpForLinkedRegistration — start", { safeRegistrationId });

        transaction = await SellerRegistration.sequelize.transaction();

        const registration = await SellerRegistration.findByPk(safeRegistrationId, {
            transaction,
            lock: transaction.LOCK.UPDATE,
        });

        logStep("linked registration loaded", registration ? {
            id: registration.id,
            verified: registration.verified,
            verificationMethod: registration.verificationMethod,
            telegramChatId: registration.telegramChatId,
            expiresAt: registration.expiresAt,
        } : null);

        if (!registration) {
            throw createOtpError("REGISTRATION_NOT_FOUND", "Seller registration was not found.", { statusCode: 404 });
        }

        if (registration.verified === true) {
            await transaction.commit();
            transaction = null;
            logWarn("registration already verified — no OTP sent", { registrationId: registration.id });
            return {
                success: true,
                linked: true,
                alreadyVerified: true,
                otpSent: false,
                registrationId: registration.id,
                message: "Registration is already verified. No OTP needed.",
            };
        }

        checkRegistrationExpiry(registration);
        checkRegistrationMethod({ registration, verificationMethod: "telegram" });

        const telegramChatId = validateTelegramChatId(registration.telegramChatId);
        logStep("linked registration telegram chat id ok", telegramChatId);

        const currentOtp = await findCurrentOtp({ registrationId: registration.id, transaction });

        if (currentOtp) checkOtpCooldown(currentOtp);

        await invalidateOldOtps({ registrationId: registration.id, transaction });

        const otp = generateOtp();
        const sentAt = new Date();
        const expiresAt = getOtpExpiry(sentAt);

        await SellerOtp.create(
            {
                registrationId: registration.id,
                email: registration.email,
                phone: registration.phone,
                otpHash: hashOtp(otp),
                verificationMethod: "telegram",
                sentAt,
                expiresAt,
                attempts: 0,
                maxAttempts: OTP_MAX_ATTEMPTS,
                lockedUntil: null,
                verified: false,
                verifiedAt: null,
            },
            { transaction }
        );

        await registration.update({ expiresAt }, { transaction });
        await transaction.commit();
        transaction = null;

        try {
            const delivery = await sendTelegramOtp({
                telegramChatId,
                otp,
                action: "send",
            });

            const resendAllowedAt = new Date(sentAt.getTime() + OTP_RESEND_SECONDS * 1000);

            logStep("linked registration OTP sent", {
                registrationId: registration.id,
                messageId: delivery?.messageId || null,
            });

            return {
                success: true,
                linked: true,
                otpSent: true,
                registrationId: registration.id,
                messageId: delivery?.messageId || null,
                otpExpiresAt: expiresAt.toISOString(),
                expiresAt: expiresAt.toISOString(),
                expiresInMinutes: OTP_EXPIRY_MINUTES,
                resendCooldownSeconds: OTP_RESEND_SECONDS,
                resendAllowedAt: resendAllowedAt.toISOString(),
                message: "OTP sent successfully to your linked Telegram account.",
            };
        } catch (deliveryError) {
            try {
                await SellerOtp.update(
                    { verified: true, verifiedAt: new Date() },
                    { where: { registrationId: registration.id, verified: false } }
                );
            } catch (cleanupError) {
                console.error("❌ Telegram linked OTP cleanup error:", cleanupError);
            }
            throw deliveryError;
        }
    } catch (error) {
        if (transaction && !transaction.finished) {
            try {
                await transaction.rollback();
            } catch (rollbackError) {
                console.error("❌ Telegram rollback error:", rollbackError);
            }
        }
        logError("sendTelegramOtpForLinkedRegistration threw", error);
        throw error;
    }
};

/* =========================================================
   VERIFY FIREBASE PHONE
========================================================= */

const verifyFirebasePhone = async ({ registration, firebaseIdToken }) => {
    if (!registration) {
        throw createOtpError("REGISTRATION_REQUIRED", "Seller registration is required.", { statusCode: 400 });
    }

    if (registration.verified === true) {
        throw createOtpError("REGISTRATION_ALREADY_VERIFIED", "Seller registration has already been verified.", { statusCode: 409 });
    }

    checkRegistrationExpiry(registration);

    if (normalizeVerificationMethod(registration.verificationMethod) !== "sms") {
        throw createOtpError(
            "VERIFICATION_METHOD_MISMATCH",
            "This registration was not created for Firebase SMS verification.",
            { statusCode: 400 }
        );
    }

    if (!firebaseIdToken || typeof firebaseIdToken !== "string" || !firebaseIdToken.trim()) {
        throw createOtpError("FIREBASE_ID_TOKEN_REQUIRED", "Firebase ID token is required after phone verification.", { statusCode: 400 });
    }

    let decodedToken;

    try {
        decodedToken = await verifyFirebaseIdToken(firebaseIdToken);
    } catch (error) {
        logError("Firebase ID token verification failed", error);
        throw createOtpError("FIREBASE_ID_TOKEN_INVALID", "Invalid or expired Firebase ID token.", { statusCode: 401 });
    }

    if (!decodedToken || !decodedToken.uid) {
        throw createOtpError("FIREBASE_ID_TOKEN_INVALID", "Firebase authentication information is invalid.", { statusCode: 401 });
    }

    verifyFirebasePhoneProvider(decodedToken);

    if (decodedToken?.firebase?.sign_in_provider !== "phone") {
        throw createOtpError("FIREBASE_PHONE_PROVIDER_REQUIRED", "Firebase phone authentication is required.", { statusCode: 401 });
    }

    const firebasePhone = decodedToken.phone_number;
    if (!firebasePhone) {
        throw createOtpError("FIREBASE_PHONE_NOT_FOUND", "Firebase did not provide a verified phone number.", { statusCode: 401 });
    }

    verifyFirebasePhoneMatch(decodedToken, registration.phone);

    return {
        verified: true,
        phone: firebasePhone,
        uid: decodedToken.uid,
        firebaseSignInProvider: decodedToken?.firebase?.sign_in_provider || "phone",
        firebasePhoneVerified: true,
    };
};

/* =========================================================
   VERIFY OTP
========================================================= */

const verifyOtp = async ({
    registrationId,
    email,
    phone,
    otp,
    verificationMethod,
    firebaseIdToken,
}) => {
    let transaction = null;

    try {
        const normalizedEmail = normalizeEmail(email);
        const normalizedPhone = validateIndianPhone(phone);
        const normalizedMethod = normalizeVerificationMethod(verificationMethod);

        logStep("verifyOtp — start", {
            registrationId,
            email: normalizedEmail,
            phone: normalizedPhone,
            verificationMethod: normalizedMethod,
        });

        if (!normalizedEmail) {
            throw createOtpError("EMAIL_REQUIRED", "Email is required.", { statusCode: 400 });
        }

        validateVerificationMethod(normalizedMethod);

        if (normalizedMethod !== "sms") {
            const normalizedOtp = String(otp || "").trim();
            if (!OTP_REGEX.test(normalizedOtp)) {
                throw createOtpError(
                    "INVALID_OTP_FORMAT",
                    `OTP must contain exactly ${OTP_LENGTH} digits.`,
                    { statusCode: 400 }
                );
            }
        }

        transaction = await SellerRegistration.sequelize.transaction();

        let registration;

        if (registrationId !== undefined && registrationId !== null && String(registrationId).trim() !== "") {
            const safeRegistrationId = validateRegistrationId(registrationId);
            registration = await SellerRegistration.findOne({
                where: { id: safeRegistrationId, email: normalizedEmail, verified: false },
                transaction,
                lock: transaction.LOCK.UPDATE,
            });
        } else {
            registration = await SellerRegistration.findOne({
                where: { email: normalizedEmail, verified: false },
                order: [["createdAt", "DESC"]],
                transaction,
                lock: transaction.LOCK.UPDATE,
            });
        }

        if (!registration) {
            throw createOtpError("REGISTRATION_NOT_FOUND", "Seller registration not found.", { statusCode: 404 });
        }

        checkRegistrationExpiry(registration);
        checkRegistrationContactDetails({ registration, email: normalizedEmail, phone: normalizedPhone });
        checkRegistrationMethod({ registration, verificationMethod: normalizedMethod });

        if (normalizedMethod === "sms") {
            const firebaseResult = await verifyFirebasePhone({ registration, firebaseIdToken });
            const verificationTime = new Date();

            await registration.update({ verified: true, verifiedAt: verificationTime }, { transaction });
            await transaction.commit();
            transaction = null;

            return {
                success: true,
                registrationId: registration.id,
                verificationMethod: "sms",
                deliveryMethod: "firebase",
                firebasePhoneVerified: true,
                firebaseUid: firebaseResult.uid,
                firebasePhone: firebaseResult.phone,
                otpVerified: true,
                verifiedAt: verificationTime.toISOString(),
                message: "Phone number verified successfully through Firebase.",
            };
        }

        if (normalizedMethod === "telegram") {
            validateTelegramChatId(registration.telegramChatId);
        }

        const otpRecord = await findCurrentOtp({ registrationId: registration.id, transaction });

        logStep("verifyOtp — current otp record", otpRecord ? {
            id: otpRecord.id,
            verificationMethod: otpRecord.verificationMethod,
            attempts: otpRecord.attempts,
            expiresAt: otpRecord.expiresAt,
            lockedUntil: otpRecord.lockedUntil,
        } : null);

        if (!otpRecord) {
            throw createOtpError("OTP_NOT_FOUND", "OTP not found. Please request a new OTP.", { statusCode: 400 });
        }

        if (normalizeVerificationMethod(otpRecord.verificationMethod) !== normalizedMethod) {
            throw createOtpError("OTP_METHOD_MISMATCH", "OTP verification method does not match.", { statusCode: 400 });
        }

        await checkOtpLock({ otpRecord, transaction });

        const otpExpiresAt = otpRecord.expiresAt ? new Date(otpRecord.expiresAt).getTime() : NaN;
        if (!Number.isFinite(otpExpiresAt) || Date.now() >= otpExpiresAt) {
            throw createOtpError("OTP_EXPIRED", "OTP has expired. Please request a new OTP.", { statusCode: 400 });
        }

        const attempts = Number(otpRecord.attempts || 0);
        const maxAttempts = Number(otpRecord.maxAttempts || OTP_MAX_ATTEMPTS);

        if (attempts >= maxAttempts) {
            const lockedUntil = getLockTime();
            await otpRecord.update({ lockedUntil }, { transaction });
            await transaction.commit();
            transaction = null;

            throw createOtpError("OTP_MAX_ATTEMPTS", "Too many incorrect OTP attempts.", {
                statusCode: 429,
                attempts,
                maxAttempts,
                lockedUntil: lockedUntil.toISOString(),
            });
        }

        const normalizedOtp = String(otp || "").trim();
        const matches = compareOtpHash(normalizedOtp, otpRecord.otpHash);

        if (!matches) {
            const newAttempts = attempts + 1;

            if (newAttempts >= maxAttempts) {
                const lockedUntil = getLockTime();
                await otpRecord.update({ attempts: newAttempts, lockedUntil }, { transaction });
                await transaction.commit();
                transaction = null;

                throw createOtpError("OTP_MAX_ATTEMPTS", "Too many incorrect OTP attempts.", {
                    statusCode: 429,
                    attempts: newAttempts,
                    maxAttempts,
                    lockedUntil: lockedUntil.toISOString(),
                });
            }

            await otpRecord.update({ attempts: newAttempts }, { transaction });
            await transaction.commit();
            transaction = null;

            throw createOtpError("INVALID_OTP", "Invalid OTP.", {
                statusCode: 400,
                attempts: newAttempts,
                maxAttempts,
                remainingAttempts: maxAttempts - newAttempts,
            });
        }

        const verificationTime = new Date();

        await otpRecord.update(
            { verified: true, verifiedAt: verificationTime, lockedUntil: null },
            { transaction }
        );

        await registration.update(
            { verified: true, verifiedAt: verificationTime },
            { transaction }
        );

        await transaction.commit();
        transaction = null;

        return {
            success: true,
            registrationId: registration.id,
            verificationMethod: normalizedMethod,
            otpVerified: true,
            verifiedAt: verificationTime.toISOString(),
            message: "OTP verified successfully.",
        };

    } catch (error) {
        if (transaction && !transaction.finished) {
            try {
                await transaction.rollback();
            } catch (rollbackError) {
                console.error("❌ OTP verification rollback error:", rollbackError);
            }
        }
        logError("verifyOtp threw", error);
        throw error;
    }
};

/* =========================================================
   RESEND OTP
========================================================= */

const resendOtp = async ({
    registrationId,
    firstName,
    email,
    phone,
    verificationMethod,
}) => {
    let transaction = null;

    try {
        const safeRegistrationId = validateRegistrationId(registrationId);
        const normalizedEmail = normalizeEmail(email);
        const normalizedPhone = validateIndianPhone(phone);
        const normalizedMethod = normalizeVerificationMethod(verificationMethod);

        logStep("resendOtp — start", {
            safeRegistrationId,
            email: normalizedEmail,
            phone: normalizedPhone,
            verificationMethod: normalizedMethod,
        });

        if (!normalizedEmail) {
            throw createOtpError("EMAIL_REQUIRED", "Email is required.", { statusCode: 400 });
        }

        validateVerificationMethod(normalizedMethod);

        transaction = await SellerRegistration.sequelize.transaction();

        const registration = await SellerRegistration.findOne({
            where: { id: safeRegistrationId, email: normalizedEmail, verified: false },
            transaction,
            lock: transaction.LOCK.UPDATE,
        });

        if (!registration) {
            throw createOtpError("REGISTRATION_NOT_FOUND", "Seller registration not found.", { statusCode: 404 });
        }

        checkRegistrationExpiry(registration);

        if (normalizePhone(registration.phone) !== normalizedPhone) {
            throw createOtpError("PHONE_MISMATCH", "Phone number does not match the registration.", { statusCode: 400 });
        }

        checkRegistrationMethod({ registration, verificationMethod: normalizedMethod });

        if (normalizedMethod === "sms") {
            await transaction.commit();
            transaction = null;

            return {
                success: true,
                registrationId: registration.id,
                verificationMethod: "sms",
                deliveryMethod: "firebase",
                firebasePhoneAuth: true,
                otpSent: false,
                firebasePhoneNumber: toFirebasePhoneNumber(registration.phone),
                message: "Request a new SMS OTP through Firebase Phone Authentication on the frontend.",
            };
        }

        let telegramChatId = null;
        if (normalizedMethod === "telegram") {
            telegramChatId = validateTelegramChatId(registration.telegramChatId);
            logStep("resendOtp — telegram chat id", telegramChatId);
        }

        const currentOtp = await findCurrentOtp({ registrationId: registration.id, transaction });
        await checkOtpLock({ otpRecord: currentOtp, transaction });
        if (currentOtp) checkOtpCooldown(currentOtp);

        const otp = generateOtp();
        const sentAt = new Date();
        const expiresAt = getOtpExpiry(sentAt);

        await invalidateOldOtps({ registrationId: registration.id, transaction });

        await SellerOtp.create(
            {
                registrationId: registration.id,
                email: registration.email,
                phone: registration.phone,
                otpHash: hashOtp(otp),
                verificationMethod: normalizedMethod,
                sentAt,
                expiresAt,
                attempts: 0,
                maxAttempts: OTP_MAX_ATTEMPTS,
                lockedUntil: null,
                verified: false,
                verifiedAt: null,
            },
            { transaction }
        );

        await registration.update({ expiresAt }, { transaction });
        await transaction.commit();
        transaction = null;

        let delivery;

        try {
            if (normalizedMethod === "email") {
                delivery = await sendEmailOtp({
                    email: registration.email,
                    firstName: firstName || registration.firstName,
                    otp,
                });
            } else {
                delivery = await sendTelegramOtp({
                    telegramChatId,
                    otp,
                    action: "resend",
                });
            }
        } catch (deliveryError) {
            try {
                await SellerOtp.update(
                    { verified: true, verifiedAt: new Date() },
                    { where: { registrationId: registration.id, verified: false } }
                );
            } catch (cleanupError) {
                console.error("❌ Resend OTP cleanup error:", cleanupError);
            }
            throw deliveryError;
        }

        const resendAllowedAt = new Date(sentAt.getTime() + OTP_RESEND_SECONDS * 1000);

        return {
            success: true,
            registrationId: registration.id,
            verificationMethod: normalizedMethod,
            deliveryMethod: delivery?.deliveryMethod || normalizedMethod,
            otpSent: true,
            sentAt: sentAt.toISOString(),
            expiresAt: expiresAt.toISOString(),
            otpExpiresAt: expiresAt.toISOString(),
            expiresInMinutes: OTP_EXPIRY_MINUTES,
            attempts: 0,
            maxAttempts: OTP_MAX_ATTEMPTS,
            resendCooldownSeconds: OTP_RESEND_SECONDS,
            resendAllowedAt: resendAllowedAt.toISOString(),
            lockMinutes: OTP_LOCK_MINUTES,
            messageId: delivery?.messageId || null,
            message: "OTP resent successfully.",
        };

    } catch (error) {
        if (transaction && !transaction.finished) {
            try {
                await transaction.rollback();
            } catch (rollbackError) {
                console.error("❌ OTP resend rollback error:", rollbackError);
            }
        }
        logError("resendOtp threw", error);
        throw error;
    }
};

/* =========================================================
   ✅ NEW: DIAGNOSTIC HELPER FOR BOT /START
   ---------------------------------------------------------
   Call this from your bot handler to see EXACTLY why the
   Telegram OTP is not being sent. It does not throw.
========================================================= */

const debugTelegramOtp = async ({ registrationId }) => {
    const out = { registrationId, steps: [], ok: false, reason: null, error: null };
    try {
        const safeRegistrationId = validateRegistrationId(registrationId);
        out.steps.push({ step: "validateRegistrationId", ok: true, safeRegistrationId });

        const registration = await SellerRegistration.findByPk(safeRegistrationId);
        if (!registration) {
            out.steps.push({ step: "findByPk", ok: false, reason: "NOT_FOUND" });
            out.reason = "NOT_FOUND";
            return out;
        }
        out.steps.push({
            step: "findByPk",
            ok: true,
            verified: registration.verified,
            verificationMethod: registration.verificationMethod,
            telegramChatId: registration.telegramChatId,
            expiresAt: registration.expiresAt,
        });

        if (registration.verified === true) {
            out.steps.push({ step: "alreadyVerified", ok: false });
            out.reason = "ALREADY_VERIFIED";
            return out;
        }

        try {
            checkRegistrationExpiry(registration);
            out.steps.push({ step: "checkRegistrationExpiry", ok: true });
        } catch (e) {
            out.steps.push({ step: "checkRegistrationExpiry", ok: false, error: e.code });
            out.reason = e.code;
            out.error = e.message;
            return out;
        }

        try {
            checkRegistrationMethod({ registration, verificationMethod: "telegram" });
            out.steps.push({ step: "checkRegistrationMethod", ok: true });
        } catch (e) {
            out.steps.push({ step: "checkRegistrationMethod", ok: false, error: e.code });
            out.reason = e.code;
            out.error = e.message;
            return out;
        }

        if (!registration.telegramChatId) {
            out.steps.push({ step: "telegramChatId", ok: false, reason: "MISSING" });
            out.reason = "TELEGRAM_CHAT_ID_REQUIRED";
            return out;
        }
        out.steps.push({ step: "telegramChatId", ok: true, chatId: registration.telegramChatId });

        const currentOtp = await findCurrentOtp({ registrationId: registration.id });
        if (currentOtp) {
            try {
                checkOtpCooldown(currentOtp);
                out.steps.push({ step: "checkOtpCooldown", ok: true });
            } catch (e) {
                out.steps.push({ step: "checkOtpCooldown", ok: false, error: e.code, remainingSeconds: e.remainingSeconds });
                out.reason = e.code;
                out.error = e.message;
                return out;
            }
        }

        out.steps.push({ step: "ready", ok: true });
        out.ok = true;
        return out;
    } catch (e) {
        out.steps.push({ step: "unexpected", ok: false, error: e.code || e.name });
        out.reason = e.code || e.name;
        out.error = e.message;
        return out;
    }
};

/* =========================================================
   EXPORT
========================================================= */

module.exports = {
    sendOtp,
    verifyOtp,
    resendOtp,
    sendTelegramOtpForLinkedRegistration,
    verifyFirebasePhone,
    debugTelegramOtp,
};