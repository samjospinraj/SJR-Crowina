"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER PASSWORD RESET TELEGRAM SERVICE

   FILE:
   src/services/seller/sellerPasswordResetTelegramService.js

   Delegates to the shared sellerTelegramService for the
   actual send, but wraps it with the reset-specific
   message layout and OTP validation.
========================================================= */

const env = require("../../config/env");
const { getTelegramBot } = require("../../config/telegram");

const EXPECTED_OTP_LENGTH = env.otp.length || 6;

/* =========================================================
   ERROR FACTORY
========================================================= */

const createError = (code, message, extra = {}) => {
    const error = new Error(message);
    error.code = code;
    Object.assign(error, extra);
    return error;
};

/* =========================================================
   VALIDATORS
========================================================= */

const validateChatId = (chatId) => {
    const normalized = String(chatId ?? "").trim();
    if (!normalized) {
        throw createError("TELEGRAM_CHAT_ID_REQUIRED", "Telegram chat ID is required.", { statusCode: 400 });
    }
    if (!/^-?\d+$/.test(normalized)) {
        throw createError("INVALID_TELEGRAM_CHAT_ID", "Invalid Telegram chat ID.", { statusCode: 400 });
    }
    return normalized;
};

const validateOtp = (otp) => {
    const normalized = String(otp ?? "").trim();
    const regex = new RegExp(`^\\d{${EXPECTED_OTP_LENGTH}}$`);
    if (!regex.test(normalized)) {
        throw createError("INVALID_OTP", `OTP must be a valid ${EXPECTED_OTP_LENGTH}-digit code.`, { statusCode: 400 });
    }
    return normalized;
};

/* =========================================================
   BOT
========================================================= */

const getBot = () => {
    let bot;
    try {
        bot = getTelegramBot();
    } catch (error) {
        throw createError("TELEGRAM_BOT_NOT_CONFIGURED", "Telegram bot instance is unavailable.", { statusCode: 500, originalError: error });
    }
    if (!bot) {
        throw createError("TELEGRAM_BOT_NOT_CONFIGURED", "Telegram bot instance is unavailable.", { statusCode: 500 });
    }
    if (!bot.api || typeof bot.api.sendMessage !== "function") {
        throw createError("TELEGRAM_API_UNAVAILABLE", "Telegram sendMessage() API is unavailable.", { statusCode: 500 });
    }
    return bot;
};

/* =========================================================
   MESSAGE BUILDER
========================================================= */

const buildResetOtpMessage = ({ otp, expiresInMinutes }) => [
    "👑 SJR CROWNIA",
    "",
    "🔐 Seller Password Reset",
    "",
    "Use this OTP to reset your seller password:",
    "",
    `🔢 ${otp}`,
    "",
    `⏱️ This OTP expires in ${expiresInMinutes} minutes.`,
    "",
    "⚠️ Never share this OTP with anyone.",
    "If you did not request this, ignore this message and secure your account.",
].join("\n");

/* =========================================================
   SEND RESET OTP
========================================================= */

const sendSellerPasswordResetTelegramOtp = async ({
    chatId,
    otp,
    expiresInMinutes = 10,
}) => {
    const bot = getBot();
    const normalizedChatId = validateChatId(chatId);
    const normalizedOtp = validateOtp(otp);
    const safeExpiry = Number(expiresInMinutes) > 0 ? Math.floor(Number(expiresInMinutes)) : 10;

    const message = buildResetOtpMessage({ otp: normalizedOtp, expiresInMinutes: safeExpiry });

    try {
        const result = await bot.api.sendMessage({
            chat_id: normalizedChatId,
            text: message,
            parse_mode: undefined, // never parse Markdown/HTML
        });

        if (!result || !result.message_id) {
            throw createError("TELEGRAM_INVALID_RESPONSE", "Telegram did not return a valid message ID.", { statusCode: 502 });
        }

        console.log("✅ Seller password reset Telegram OTP sent:", {
            chatId: result?.chat?.id ?? normalizedChatId,
            messageId: result.message_id,
        });

        return {
            success: true,
            messageId: result.message_id,
            chatId: result?.chat?.id ?? normalizedChatId,
            otpSent: true,
        };
    } catch (error) {
        if (error?.code && String(error.code).startsWith("TELEGRAM_")) {
            throw error;
        }
        const telegramErrorCode =
            error?.telegramErrorCode ??
            error?.response?.error_code ??
            error?.response?.body?.error_code ??
            null;
        const telegramDescription =
            error?.telegramDescription ??
            error?.response?.description ??
            error?.response?.body?.description ??
            error?.message ??
            "Telegram API request failed.";

        console.error("❌ Seller password reset Telegram OTP failed:", {
            code: telegramErrorCode,
            message: telegramDescription,
            chatId: normalizedChatId,
        });

        throw createError("TELEGRAM_OTP_SEND_FAILED", telegramDescription, {
            statusCode: 502,
            telegramErrorCode,
            telegramDescription,
            chatId: normalizedChatId,
            originalError: error,
        });
    }
};

/* =========================================================
   EXPORT
========================================================= */

module.exports = {
    sendSellerPasswordResetTelegramOtp,
};