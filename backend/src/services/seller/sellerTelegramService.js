"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER TELEGRAM OTP SERVICE

   FILE:
   src/services/seller/sellerTelegramService.js

   PURPOSE:
   ---------------------------------------------------------
   • Use Telegram bot from src/config/telegram.js
   • Verify Telegram bot
   • Get Telegram bot information
   • Create Telegram deep links
   • Send Telegram link messages
   • Send seller registration OTP
   • Send seller login OTP
========================================================= */

const {
    getTelegramBot,
} = require("../../config/telegram");


/* =========================================================
   CONSTANTS
========================================================= */

const DEFAULT_OTP_EXPIRY_MINUTES = 10;


/* =========================================================
   ERROR FACTORY
========================================================= */

const createTelegramError = (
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
   TELEGRAM ERROR DETAILS
========================================================= */

const getTelegramErrorDetails = (error) => {

    const telegramErrorCode =
        error?.telegramErrorCode ??
        error?.errorCode ??
        error?.response?.body?.error_code ??
        error?.response?.data?.error_code ??
        error?.response?.error_code ??
        error?.error_code ??
        null;

    const telegramDescription =
        error?.telegramDescription ??
        error?.description ??
        error?.response?.body?.description ??
        error?.response?.data?.description ??
        error?.response?.body?.error ??
        error?.response?.data?.error ??
        error?.message ??
        "Telegram API request failed.";

    return {
        telegramErrorCode,
        telegramDescription,
    };
};


/* =========================================================
   GET BOT
========================================================= */

const getBot = () => {

    let bot;

    try {

        bot = getTelegramBot();

    } catch (error) {

        throw createTelegramError(
            "TELEGRAM_BOT_NOT_CONFIGURED",
            "Telegram bot instance is unavailable.",
            {
                statusCode: 500,
                originalError: error,
            }
        );
    }

    if (!bot) {

        throw createTelegramError(
            "TELEGRAM_BOT_NOT_CONFIGURED",
            "Telegram bot instance is unavailable.",
            {
                statusCode: 500,
            }
        );
    }

    return bot;
};


/* =========================================================
   VALIDATE TELEGRAM BOT
========================================================= */

const validateTelegramBot = () => {

    const bot = getBot();

    if (!bot.api) {

        throw createTelegramError(
            "TELEGRAM_API_UNAVAILABLE",
            "Telegram Bot API client is unavailable.",
            {
                statusCode: 500,
            }
        );
    }

    if (
        typeof bot.api.getMe !== "function"
    ) {

        throw createTelegramError(
            "TELEGRAM_GET_ME_UNAVAILABLE",
            "Telegram getMe() API is unavailable.",
            {
                statusCode: 500,
            }
        );
    }

    if (
        typeof bot.api.sendMessage !== "function"
    ) {

        throw createTelegramError(
            "TELEGRAM_SEND_MESSAGE_UNAVAILABLE",
            "Telegram sendMessage() API is unavailable.",
            {
                statusCode: 500,
            }
        );
    }

    return bot;
};


/* =========================================================
   VALIDATE CHAT ID
========================================================= */

const validateChatId = (chatId) => {

    if (
        chatId === undefined ||
        chatId === null
    ) {

        throw createTelegramError(
            "TELEGRAM_CHAT_ID_REQUIRED",
            "Telegram chat ID is required.",
            {
                statusCode: 400,
            }
        );
    }

    const normalizedChatId =
        String(chatId).trim();

    if (!normalizedChatId) {

        throw createTelegramError(
            "TELEGRAM_CHAT_ID_REQUIRED",
            "Telegram chat ID is required.",
            {
                statusCode: 400,
            }
        );
    }

    if (!/^-?\d+$/.test(normalizedChatId)) {

        throw createTelegramError(
            "INVALID_TELEGRAM_CHAT_ID",
            "Invalid Telegram chat ID.",
            {
                statusCode: 400,
            }
        );
    }

    return normalizedChatId;
};


/* =========================================================
   VALIDATE OTP
========================================================= */

const validateOtp = (otp) => {

    const normalizedOtp =
        String(otp ?? "").trim();

    if (!normalizedOtp) {

        throw createTelegramError(
            "OTP_REQUIRED",
            "OTP is required.",
            {
                statusCode: 400,
            }
        );
    }

    if (!/^\d{6}$/.test(normalizedOtp)) {

        throw createTelegramError(
            "INVALID_OTP",
            "OTP must be a valid 6-digit code.",
            {
                statusCode: 400,
            }
        );
    }

    return normalizedOtp;
};


/* =========================================================
   VALIDATE EXPIRY
========================================================= */

const validateExpiry = (expiresInMinutes) => {

    const minutes =
        Number(expiresInMinutes);

    if (
        !Number.isFinite(minutes) ||
        minutes <= 0
    ) {

        return DEFAULT_OTP_EXPIRY_MINUTES;
    }

    return Math.floor(minutes);
};


/* =========================================================
   VALIDATE PURPOSE
========================================================= */

const validatePurpose = (purpose) => {

    const normalizedPurpose =
        String(
            purpose || "verification"
        )
            .trim()
            .toLowerCase();

    const allowedPurposes = [
        "registration",
        "login",
        "verification",
    ];

    if (
        !allowedPurposes.includes(
            normalizedPurpose
        )
    ) {

        throw createTelegramError(
            "INVALID_OTP_PURPOSE",
            "Invalid Telegram OTP purpose.",
            {
                statusCode: 400,
            }
        );
    }

    return normalizedPurpose;
};


/* =========================================================
   BUILD OTP MESSAGE
========================================================= */

const buildOtpMessage = ({
    otp,
    expiresInMinutes,
    purpose = "verification",
}) => {

    const normalizedPurpose =
        validatePurpose(purpose);

    const normalizedOtp =
        validateOtp(otp);

    const validExpiryMinutes =
        validateExpiry(expiresInMinutes);

    let title =
        "🔐 Verification";

    if (
        normalizedPurpose === "registration"
    ) {

        title =
            "📝 Seller Registration Verification";
    }

    if (
        normalizedPurpose === "login"
    ) {

        title =
            "🔐 Seller Login Verification";
    }

    return [
        "👑 SJR CROWNIA",
        "",
        title,
        "",
        "Your verification code is:",
        "",
        `🔢 ${normalizedOtp}`,
        "",
        `⏱️ This code will expire in ${validExpiryMinutes} minutes.`,
        "",
        "⚠️ Security Notice",
        "Never share this OTP with anyone.",
        "",
        "If you did not request this code, please ignore this message.",
    ].join("\n");
};


/* =========================================================
   BUILD TELEGRAM DEEP LINK
========================================================= */

const buildTelegramLink = ({
    botUsername,
    token,
}) => {

    const normalizedUsername =
        String(botUsername || "")
            .trim()
            .replace(/^@/, "");

    const normalizedToken =
        String(token || "").trim();

    if (!normalizedUsername) {

        throw createTelegramError(
            "TELEGRAM_BOT_USERNAME_REQUIRED",
            "Telegram bot username is required.",
            {
                statusCode: 500,
            }
        );
    }

    if (!normalizedToken) {

        throw createTelegramError(
            "TELEGRAM_LINK_TOKEN_REQUIRED",
            "Telegram link token is required.",
            {
                statusCode: 400,
            }
        );
    }

    /*
     * Telegram deep-link payload must not exceed 64 characters.
     */

    if (
        normalizedToken.length > 64
    ) {

        throw createTelegramError(
            "TELEGRAM_LINK_TOKEN_TOO_LONG",
            "Telegram deep-link token cannot exceed 64 characters.",
            {
                statusCode: 400,
            }
        );
    }

    return (
        `https://t.me/${normalizedUsername}` +
        `?start=${encodeURIComponent(normalizedToken)}`
    );
};


/* =========================================================
   GET TELEGRAM BOT INFO
========================================================= */

const getTelegramBotInfo = async () => {

    const bot =
        validateTelegramBot();

    try {

        const botInfo =
            await bot.api.getMe();

        if (
            !botInfo ||
            !botInfo.id
        ) {

            throw createTelegramError(
                "TELEGRAM_INVALID_BOT_RESPONSE",
                "Telegram returned an invalid bot response.",
                {
                    statusCode: 502,
                }
            );
        }

        return botInfo;

    } catch (error) {

        const {
            telegramErrorCode,
            telegramDescription,
        } =
            getTelegramErrorDetails(error);

        if (
            error?.code &&
            String(error.code).startsWith("TELEGRAM_")
        ) {

            throw error;
        }

        throw createTelegramError(
            "TELEGRAM_BOT_INFO_FAILED",
            telegramDescription,
            {
                statusCode: 502,
                telegramErrorCode,
                telegramDescription,
                originalError: error,
            }
        );
    }
};


/* =========================================================
   VERIFY SELLER TELEGRAM BOT
========================================================= */

const verifySellerTelegramBot = async () => {

    const botInfo =
        await getTelegramBotInfo();

    console.log("");
    console.log("==============================================");
    console.log("✅ TELEGRAM BOT CONNECTION SUCCESSFUL");
    console.log("==============================================");
    console.log("Bot ID:", botInfo.id);
    console.log(
        "Bot Username:",
        botInfo.username
            ? `@${botInfo.username}`
            : null
    );
    console.log(
        "Bot Name:",
        botInfo.first_name || null
    );
    console.log("==============================================");

    return {
        success: true,
        id: botInfo.id,
        username:
            botInfo.username
                ? `@${botInfo.username}`
                : null,
        firstName:
            botInfo.first_name || null,
    };
};


/* =========================================================
   CREATE SELLER TELEGRAM LINK
========================================================= */

const createSellerTelegramLink = async ({
    token,
}) => {

    const botInfo =
        await getTelegramBotInfo();

    if (!botInfo.username) {

        throw createTelegramError(
            "TELEGRAM_BOT_USERNAME_UNAVAILABLE",
            "Telegram bot username is unavailable.",
            {
                statusCode: 500,
            }
        );
    }

    const telegramLink =
        buildTelegramLink({
            botUsername:
                botInfo.username,
            token,
        });

    return {
        success: true,
        telegramLink,
        botUsername:
            `@${botInfo.username}`,
    };
};


/* =========================================================
   BUILD TELEGRAM LINK MESSAGE
========================================================= */

const buildTelegramLinkMessage = ({
    telegramLink,
}) => {

    if (!telegramLink) {

        throw createTelegramError(
            "TELEGRAM_LINK_REQUIRED",
            "Telegram link is required.",
            {
                statusCode: 400,
            }
        );
    }

    return [
        "👑 SJR CROWNIA",
        "",
        "📱 Connect Telegram",
        "",
        "Click the link below to connect your Telegram account.",
        "",
        telegramLink,
        "",
        "1. Open the Telegram link.",
        "2. Press START.",
        "3. Your Telegram account will be linked automatically.",
        "",
        "You do not need to enter a Telegram Chat ID.",
    ].join("\n");
};


/* =========================================================
   SEND TELEGRAM LINK MESSAGE
========================================================= */

const sendTelegramLinkMessage = async ({
    chatId,
    telegramLink,
}) => {

    const bot =
        validateTelegramBot();

    const normalizedChatId =
        validateChatId(chatId);

    const message =
        buildTelegramLinkMessage({
            telegramLink,
        });

    try {

        const result =
            await bot.api.sendMessage({
                chat_id:
                    normalizedChatId,
                text:
                    message,
            });

        if (
            !result ||
            !result.message_id
        ) {

            throw createTelegramError(
                "TELEGRAM_INVALID_RESPONSE",
                "Telegram did not return a valid message ID.",
                {
                    statusCode: 502,
                }
            );
        }

        return {
            success: true,
            messageId:
                result.message_id,
            chatId:
                result?.chat?.id ??
                normalizedChatId,
        };

    } catch (error) {

        const {
            telegramErrorCode,
            telegramDescription,
        } =
            getTelegramErrorDetails(error);

        console.error(
            "❌ TELEGRAM LINK MESSAGE FAILED"
        );

        console.error({
            code:
                telegramErrorCode ||
                error?.code ||
                null,
            message:
                telegramDescription,
        });

        if (
            error?.code &&
            String(error.code).startsWith("TELEGRAM_")
        ) {

            throw error;
        }

        throw createTelegramError(
            "TELEGRAM_LINK_MESSAGE_FAILED",
            telegramDescription,
            {
                statusCode: 502,
                telegramErrorCode,
                telegramDescription,
                originalError: error,
            }
        );
    }
};


/* =========================================================
   SEND SELLER TELEGRAM OTP
========================================================= */

const sendSellerTelegramOtp = async ({
    chatId,
    otp,
    expiresInMinutes =
        DEFAULT_OTP_EXPIRY_MINUTES,
    purpose =
        "verification",
}) => {

    const bot =
        validateTelegramBot();

    const normalizedChatId =
        validateChatId(chatId);

    const normalizedOtp =
        validateOtp(otp);

    const validExpiryMinutes =
        validateExpiry(expiresInMinutes);

    const normalizedPurpose =
        validatePurpose(purpose);

    const message =
        buildOtpMessage({
            otp:
                normalizedOtp,
            expiresInMinutes:
                validExpiryMinutes,
            purpose:
                normalizedPurpose,
        });

    console.log("");
    console.log("==============================================");
    console.log("📤 SENDING SELLER TELEGRAM OTP");
    console.log("==============================================");
    console.log("Purpose:", normalizedPurpose);
    console.log("Chat ID:", normalizedChatId);
    console.log("==============================================");

    try {

        const result =
            await bot.api.sendMessage({
                chat_id:
                    normalizedChatId,
                text:
                    message,
            });

        /*
         * Telegram Bot API returns a Message object.
         */

        if (
            !result ||
            !result.message_id
        ) {

            throw createTelegramError(
                "TELEGRAM_INVALID_RESPONSE",
                "Telegram did not return a valid message ID.",
                {
                    statusCode: 502,
                }
            );
        }

        const responseChatId =
            result?.chat?.id ??
            normalizedChatId;

        console.log("");
        console.log("==============================================");
        console.log("✅ TELEGRAM SELLER OTP SENT");
        console.log("==============================================");
        console.log("Purpose:", normalizedPurpose);
        console.log("Chat ID:", responseChatId);
        console.log("Message ID:", result.message_id);
        console.log("==============================================");

        return {
            success: true,
            messageId:
                result.message_id,
            chatId:
                responseChatId,
            otpSent: true,
            purpose:
                normalizedPurpose,
        };

    } catch (error) {

        const {
            telegramErrorCode,
            telegramDescription,
        } =
            getTelegramErrorDetails(error);

        console.error("");
        console.error(
            "=============================================="
        );
        console.error(
            "❌ TELEGRAM OTP SEND FAILED"
        );
        console.error(
            "=============================================="
        );
        console.error({
            code:
                telegramErrorCode ||
                error?.code ||
                null,
            message:
                telegramDescription,
            chatId:
                normalizedChatId,
            purpose:
                normalizedPurpose,
        });
        console.error(
            "=============================================="
        );

        if (
            error?.code &&
            String(error.code).startsWith("TELEGRAM_")
        ) {

            throw error;
        }

        throw createTelegramError(
            "TELEGRAM_OTP_SEND_FAILED",
            telegramDescription,
            {
                statusCode: 502,
                telegramErrorCode,
                telegramDescription,
                purpose:
                    normalizedPurpose,
                chatId:
                    normalizedChatId,
                originalError:
                    error,
            }
        );
    }
};


/* =========================================================
   SELLER REGISTRATION TELEGRAM OTP
========================================================= */

const sendSellerRegistrationTelegramOtp = async ({
    chatId,
    otp,
    expiresInMinutes =
        DEFAULT_OTP_EXPIRY_MINUTES,
}) => {

    return sendSellerTelegramOtp({
        chatId,
        otp,
        expiresInMinutes,
        purpose: "registration",
    });
};


/* =========================================================
   SELLER LOGIN TELEGRAM OTP
========================================================= */

const sendSellerLoginTelegramOtp = async ({
    chatId,
    otp,
    expiresInMinutes =
        DEFAULT_OTP_EXPIRY_MINUTES,
}) => {

    return sendSellerTelegramOtp({
        chatId,
        otp,
        expiresInMinutes,
        purpose: "login",
    });
};


/* =========================================================
   EXPORT
========================================================= */

module.exports = {

    sendSellerTelegramOtp,

    sendSellerRegistrationTelegramOtp,

    sendSellerLoginTelegramOtp,

    verifySellerTelegramBot,

    getTelegramBotInfo,

    createSellerTelegramLink,

    buildTelegramLink,

    buildTelegramLinkMessage,

    sendTelegramLinkMessage,

};