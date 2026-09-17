"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER TELEGRAM BOT

   FILE:
   src/services/seller/sellerTelegramBot.js

   PACKAGE:
   node-telegram-bot-api@2.1.0

   PURPOSE
   ---------------------------------------------------------
   Handle Telegram deep-link:

       /start <registration-token>

   FLOW:

   /api/seller/send-otp
            ↓
   Create SellerRegistration
            ↓
   Create Telegram deep-link token
            ↓
   Return Telegram link
            ↓
   Seller opens Telegram link
            ↓
   Seller presses START
            ↓
   Telegram sends:

       /start <token>

            ↓
   bot.on("message")
            ↓
   Read ctx.message.chat.id
            ↓
   Resolve Telegram token
            ↓
   Save telegramChatId
            ↓
   Burn token
            ↓
   Generate registration OTP
            ↓
   Send OTP to Telegram

   IMPORTANT
   ---------------------------------------------------------
   ❌ No req.body.telegramChatId
   ❌ No frontend telegramChatId
   ❌ No manually entered Chat ID

   ✅ Telegram provides chat.id
========================================================= */


/* =========================================================
   TELEGRAM BOT
========================================================= */

const {
    telegramBot,
} = require("../../config/telegram");


/* =========================================================
   TELEGRAM LINK SERVICE
========================================================= */

const {
    resolveRegistrationByToken,
    attachChatId,
} = require("./sellerTelegramLinkService");


/* =========================================================
   TELEGRAM OTP SERVICE
========================================================= */

const {
    sendTelegramOtpForLinkedRegistration,
} = require("./sellerOtpService");


/* =========================================================
   VALIDATE BOT
========================================================= */

if (!telegramBot) {

    throw new Error(
        "❌ SJR CROWNIA: Telegram bot is not configured."
    );
}


if (
    typeof telegramBot.on !== "function"
) {

    throw new Error(
        "❌ SJR CROWNIA: telegramBot.on() is unavailable."
    );
}


if (!telegramBot.api) {

    throw new Error(
        "❌ SJR CROWNIA: telegramBot.api is unavailable."
    );
}


if (
    typeof telegramBot.api.sendMessage !== "function"
) {

    throw new Error(
        "❌ SJR CROWNIA: telegramBot.api.sendMessage() is unavailable."
    );
}


/* =========================================================
   CONSTANTS
========================================================= */

const OTP_EXPIRY_MINUTES = 10;


/*
 * Telegram Bot API deep-link start parameter
 * must stay within Telegram's allowed length.
 *
 * Keep this validation here so a bad token
 * cannot silently reach Telegram.
 */

const TELEGRAM_START_PARAMETER_MAX_LENGTH = 64;


/* =========================================================
   EXTRACT TELEGRAM /START TOKEN
=========================================================

SUPPORTED:

    /start

    /start token

    /start@sjr_crownia_otp_bot

    /start@sjr_crownia_otp_bot token

Also handles extra whitespace.
========================================================= */

const extractStartToken = (text) => {

    const normalizedText =
        String(text || "")
            .trim();


    if (!normalizedText) {

        return null;
    }


    const parts =
        normalizedText
            .split(/\s+/)
            .filter(Boolean);


    if (!parts.length) {

        return null;
    }


    const command =
        String(parts[0])
            .trim()
            .toLowerCase();


    /*
     * Accept:
     *
     * /start
     * /start@bot
     */

    if (
        command !== "/start" &&
        !command.startsWith("/start@")
    ) {

        return null;
    }


    /*
     * No token.
     */

    if (!parts[1]) {

        return null;
    }


    const token =
        String(parts[1])
            .trim();


    if (!token) {

        return null;
    }


    /*
     * Telegram start parameter protection.
     */

    if (
        token.length >
        TELEGRAM_START_PARAMETER_MAX_LENGTH
    ) {

        console.error(
            "❌ Telegram start token exceeds Telegram maximum length."
        );

        console.error(
            "Token length:",
            token.length
        );

        console.error(
            "Maximum allowed:",
            TELEGRAM_START_PARAMETER_MAX_LENGTH
        );

        return null;
    }


    return token;
};


/* =========================================================
   CHECK /START COMMAND
========================================================= */

const isStartCommand = (text) => {

    const normalizedText =
        String(text || "")
            .trim();


    if (!normalizedText) {

        return false;
    }


    /*
     * Supported:
     *
     * /start
     * /start token
     * /start@bot
     * /start@bot token
     */

    return /^\/start(?:@\w+)?(?:\s|$)/i.test(
        normalizedText
    );
};


/* =========================================================
   SEND TELEGRAM MESSAGE
========================================================= */

const sendBotMessage = async (
    chatId,
    text
) => {

    if (
        chatId === undefined ||
        chatId === null
    ) {

        console.error(
            "❌ Telegram chat ID missing."
        );

        return false;
    }


    if (!text) {

        console.error(
            "❌ Telegram message text missing."
        );

        return false;
    }


    try {

        const result =
            await telegramBot.api.sendMessage({

                chat_id:
                    chatId,

                text:
                    String(text),

            });


        return Boolean(result);

    } catch (error) {

        console.error("");
        console.error(
            "=============================================="
        );

        console.error(
            "❌ TELEGRAM SEND MESSAGE FAILED"
        );

        console.error(
            "=============================================="
        );

        console.error(
            "Chat ID:",
            chatId
        );

        console.error(
            "Code:",
            error?.code || null
        );

        console.error(
            "Message:",
            error?.message || error
        );

        console.error(
            "=============================================="
        );


        return false;
    }
};


/* =========================================================
   ERROR MESSAGE
========================================================= */

const getErrorMessage = (error) => {

    const code =
        error?.code || "";


    switch (code) {

        case "TELEGRAM_LINK_EXPIRED":

            return [
                "⏰ SJR CROWNIA",
                "",
                "This Telegram registration link has expired.",
                "",
                "Please return to seller registration and request a new Telegram link.",
            ].join("\n");


        case "TELEGRAM_LINK_INVALID":

            return [
                "❌ SJR CROWNIA",
                "",
                "This Telegram registration link is invalid or has already been used.",
                "",
                "Please open the latest Telegram link.",
            ].join("\n");


        case "REGISTRATION_NOT_FOUND":

            return [
                "❌ SJR CROWNIA",
                "",
                "Seller registration was not found.",
                "",
                "Please restart seller registration.",
            ].join("\n");


        case "REGISTRATION_ALREADY_VERIFIED":

            return [
                "✅ SJR CROWNIA",
                "",
                "This seller registration has already been verified.",
                "",
                "Please continue with Seller Login.",
            ].join("\n");


        case "TELEGRAM_CHAT_LINK_FAILED":

            return [
                "❌ SJR CROWNIA",
                "",
                "Telegram account could not be linked.",
                "",
                "Please try again.",
            ].join("\n");


        case "OTP_SEND_FAILED":

        case "TELEGRAM_OTP_SEND_FAILED":

        case "OTP_SERVICE_UNAVAILABLE":

            return [
                "⚠️ SJR CROWNIA",
                "",
                "Telegram was connected successfully.",
                "",
                "However, the OTP could not be sent.",
                "",
                "Please return to registration and use Resend OTP.",
            ].join("\n");


        default:

            return [
                "❌ SJR CROWNIA",
                "",
                "Something went wrong.",
                "",
                "Please open the latest Telegram link from SJR CROWNIA.",
            ].join("\n");
    }
};


/* =========================================================
   LINKED MESSAGE
========================================================= */

const buildLinkedMessage = () => {

    return [
        "👑 SJR CROWNIA",
        "",
        "✅ Telegram connected successfully.",
        "",
        "Your Telegram account is now linked.",
        "",
        "🔐 Generating your verification code...",
    ].join("\n");
};


/* =========================================================
   OTP SENT MESSAGE
========================================================= */

const buildOtpSentMessage = () => {

    return [
        "🔐 SJR CROWNIA",
        "",
        "✅ Verification code sent successfully.",
        "",
        "Please check this Telegram chat for your 6-digit OTP.",
        "",
        "Enter the OTP on the SJR CROWNIA registration page.",
        "",
        `⏱️ OTP valid for ${OTP_EXPIRY_MINUTES} minutes.`,
        "",
        "⚠️ Never share your OTP with anyone.",
    ].join("\n");
};


/* =========================================================
   OTP FAILED MESSAGE
========================================================= */

const buildOtpFailedMessage = () => {

    return [
        "⚠️ SJR CROWNIA",
        "",
        "Telegram was connected successfully.",
        "",
        "However, the OTP could not be sent.",
        "",
        "Please return to the registration page and use Resend OTP.",
    ].join("\n");
};


/* =========================================================
   TELEGRAM MESSAGE HANDLER
=========================================================

node-telegram-bot-api v2.x:

    bot.on("message", callback)

NOT:

    bot.on("message:text", callback)
========================================================= */

telegramBot.on(
    "message",
    async (ctx) => {

        try {

            /* =================================================
               MESSAGE RECEIVED
            ================================================= */

            console.log("");
            console.log(
                "=============================================="
            );

            console.log(
                "📩 TELEGRAM MESSAGE RECEIVED"
            );

            console.log(
                "=============================================="
            );


            /* =================================================
               VALIDATE CONTEXT
            ================================================= */

            if (!ctx) {

                console.error(
                    "❌ Telegram context is missing."
                );

                return;
            }


            /* =================================================
               MESSAGE
            ================================================= */

            const message =
                ctx?.message;


            if (!message) {

                console.log(
                    "ℹ️ Telegram update does not contain message."
                );

                return;
            }


            /* =================================================
               CHAT
            ================================================= */

            const chat =
                message.chat;


            if (!chat) {

                console.error(
                    "❌ Telegram message.chat is missing."
                );

                return;
            }


            /* =================================================
               CHAT ID
            ================================================= */

            const chatId =
                chat.id;


            if (
                chatId === undefined ||
                chatId === null
            ) {

                console.error(
                    "❌ Telegram chat.id missing."
                );

                return;
            }


            /* =================================================
               TEXT
            ================================================= */

            const text =
                String(
                    message.text || ""
                ).trim();


            console.log(
                "Telegram Chat ID:",
                chatId
            );

            console.log(
                "Telegram User ID:",
                ctx?.from?.id || null
            );

            console.log(
                "Telegram Username:",
                ctx?.from?.username
                    ? `@${ctx.from.username}`
                    : null
            );

            console.log(
                "Telegram First Name:",
                ctx?.from?.first_name || null
            );

            console.log(
                "Telegram Message:",
                text
            );

            console.log(
                "=============================================="
            );


            /* =================================================
               IGNORE EMPTY MESSAGE
            ================================================= */

            if (!text) {

                console.log(
                    "ℹ️ Telegram message has no text."
                );

                return;
            }


            /* =================================================
               ONLY /START
            ================================================= */

            if (
                !isStartCommand(text)
            ) {

                console.log(
                    "ℹ️ Not a /start command. Ignoring."
                );

                return;
            }


            /* =================================================
               /START RECEIVED
            ================================================= */

            console.log("");
            console.log(
                "=============================================="
            );

            console.log(
                "📩 SJR CROWNIA TELEGRAM /START RECEIVED"
            );

            console.log(
                "=============================================="
            );

            console.log(
                "Telegram Chat ID:",
                chatId
            );

            console.log(
                "Telegram User ID:",
                ctx?.from?.id || null
            );

            console.log(
                "Message:",
                text
            );

            console.log(
                "=============================================="
            );


            /* =================================================
               EXTRACT TOKEN
            ================================================= */

            const token =
                extractStartToken(
                    text
                );


            /* =================================================
               NO TOKEN
            ================================================= */

            if (!token) {

                console.warn(
                    "⚠️ Telegram /start received without registration token."
                );


                await sendBotMessage(

                    chatId,

                    [
                        "👑 SJR CROWNIA",
                        "",
                        "⚠️ Registration link data is missing.",
                        "",
                        "Please DO NOT manually type /start.",
                        "",
                        "Return to the SJR CROWNIA seller registration page.",
                        "",
                        "Open the latest Telegram link shown there.",
                        "",
                        "Then press START.",
                    ].join("\n")

                );


                return;
            }


            /* =================================================
               TOKEN RECEIVED
            ================================================= */

            console.log(
                "🔑 Telegram token received: YES"
            );

            console.log(
                "🔑 Token length:",
                token.length
            );

            console.log(
                "🔑 Token prefix:",
                token.substring(
                    0,
                    Math.min(
                        token.length,
                        25
                    )
                ) + "..."
            );


            /* =================================================
               RESOLVE REGISTRATION
            ================================================= */

            console.log(
                "🔎 Resolving Telegram registration token..."
            );


            const registration =
                await resolveRegistrationByToken(
                    token
                );


            if (!registration) {

                throw Object.assign(

                    new Error(
                        "Seller registration was not found."
                    ),

                    {
                        code:
                            "REGISTRATION_NOT_FOUND",

                        statusCode:
                            404,
                    }

                );
            }


            /* =================================================
               REGISTRATION LOG
            ================================================= */

            console.log(
                "=============================================="
            );

            console.log(
                "✅ TELEGRAM TOKEN RESOLVED"
            );

            console.log(
                "=============================================="
            );

            console.log(
                "Registration ID:",
                registration.id
            );

            console.log(
                "Email:",
                registration.email
            );

            console.log(
                "Verified:",
                registration.verified
            );

            console.log(
                "Existing Chat ID:",
                registration.telegramChatId || null
            );

            console.log(
                "=============================================="
            );


            /* =================================================
               ALREADY VERIFIED
            ================================================= */

            if (
                registration.verified === true
            ) {

                await sendBotMessage(

                    chatId,

                    [
                        "✅ SJR CROWNIA",
                        "",
                        "This registration has already been verified.",
                        "",
                        "Please continue with Seller Login.",
                    ].join("\n")

                );


                return;
            }


            /* =================================================
               SAVE TELEGRAM CHAT ID
            ================================================= */

            console.log("");
            console.log(
                "=============================================="
            );

            console.log(
                "🔗 SAVING TELEGRAM CHAT ID"
            );

            console.log(
                "=============================================="
            );

            console.log(
                "Registration ID:",
                registration.id
            );

            console.log(
                "Chat ID from Telegram:",
                chatId
            );


            const updatedRegistration =
                await attachChatId(

                    registration,

                    chatId

                );


            if (!updatedRegistration) {

                throw Object.assign(

                    new Error(
                        "Unable to attach Telegram account."
                    ),

                    {
                        code:
                            "TELEGRAM_CHAT_LINK_FAILED",

                        statusCode:
                            500,
                    }

                );
            }


            /* =================================================
               LINK SUCCESS
            ================================================= */

            console.log("");
            console.log(
                "=============================================="
            );

            console.log(
                "✅ TELEGRAM ACCOUNT LINKED"
            );

            console.log(
                "=============================================="
            );

            console.log(
                "Registration ID:",
                updatedRegistration.id
            );

            console.log(
                "Telegram Chat ID:",
                updatedRegistration.telegramChatId
            );

            console.log(
                "Telegram Token:",
                updatedRegistration.telegramLinkToken
                    ? "STILL PRESENT"
                    : "BURNED"
            );

            console.log(
                "Telegram Token Expiry:",
                updatedRegistration.telegramLinkExpiresAt
                    || null
            );

            console.log(
                "=============================================="
            );


            /* =================================================
               LINK SUCCESS MESSAGE
            ================================================= */

            const linkedMessageSent =
                await sendBotMessage(

                    chatId,

                    buildLinkedMessage()

                );


            if (!linkedMessageSent) {

                console.warn(
                    "⚠️ Linked confirmation message could not be sent."
                );
            }


            /* =================================================
               VALIDATE OTP SERVICE
            ================================================= */

            if (
                typeof sendTelegramOtpForLinkedRegistration !==
                "function"
            ) {

                throw Object.assign(

                    new Error(
                        "Telegram OTP service unavailable."
                    ),

                    {
                        code:
                            "OTP_SERVICE_UNAVAILABLE",

                        statusCode:
                            500,
                    }

                );
            }


            /* =================================================
               GENERATE + SEND OTP
            ================================================= */

            console.log("");
            console.log(
                "=============================================="
            );

            console.log(
                "🔐 STARTING TELEGRAM REGISTRATION OTP"
            );

            console.log(
                "=============================================="
            );

            console.log(
                "Registration ID:",
                updatedRegistration.id
            );

            console.log(
                "Telegram Chat ID:",
                chatId
            );


            const otpResult =
                await sendTelegramOtpForLinkedRegistration({

                    registrationId:
                        updatedRegistration.id,

                });


            /* =================================================
               OTP RESULT
            ================================================= */

            if (
                !otpResult ||
                otpResult.success !== true
            ) {

                console.error("");
                console.error(
                    "=============================================="
                );

                console.error(
                    "❌ TELEGRAM REGISTRATION OTP FAILED"
                );

                console.error(
                    "=============================================="
                );

                console.error(
                    "Registration ID:",
                    updatedRegistration.id
                );

                console.error(
                    "OTP Result:",
                    otpResult
                );

                console.error(
                    "=============================================="
                );


                await sendBotMessage(

                    chatId,

                    buildOtpFailedMessage()

                );


                return;
            }


            /* =================================================
               OTP SUCCESS MESSAGE
            ================================================= */

            const otpMessageSent =
                await sendBotMessage(

                    chatId,

                    buildOtpSentMessage()

                );


            if (!otpMessageSent) {

                console.warn(
                    "⚠️ OTP success message could not be sent."
                );
            }


            /* =================================================
               FINAL SUCCESS
            ================================================= */

            console.log("");
            console.log(
                "=============================================="
            );

            console.log(
                "✅ TELEGRAM REGISTRATION OTP SENT"
            );

            console.log(
                "=============================================="
            );

            console.log(
                "Registration ID:",
                updatedRegistration.id
            );

            console.log(
                "Telegram Chat ID:",
                chatId
            );

            console.log(
                "OTP Result:",
                {
                    success:
                        otpResult.success,

                    otpSent:
                        otpResult.otpSent,

                    purpose:
                        otpResult.purpose ||
                        "registration",

                    messageId:
                        otpResult.messageId ||
                        null,
                }
            );

            console.log(
                "=============================================="
            );


        } catch (error) {

            console.error("");
            console.error(
                "=============================================="
            );

            console.error(
                "❌ SJR CROWNIA TELEGRAM /START ERROR"
            );

            console.error(
                "=============================================="
            );

            console.error(
                "Code:",
                error?.code || null
            );

            console.error(
                "Message:",
                error?.message || error
            );

            console.error(
                "Status:",
                error?.statusCode || null
            );

            console.error(
                "Stack:",
                error?.stack || null
            );

            console.error(
                "=============================================="
            );


            /* =================================================
               ERROR MESSAGE TO TELEGRAM
            ================================================= */

            const chatId =
                ctx?.message?.chat?.id;


            if (
                chatId !== undefined &&
                chatId !== null
            ) {

                try {

                    await sendBotMessage(

                        chatId,

                        getErrorMessage(
                            error
                        )

                    );

                } catch (telegramError) {

                    console.error(
                        "❌ Failed to send Telegram error message:",
                        telegramError?.message ||
                        telegramError
                    );
                }
            }
        }
    }
);


/* =========================================================
   BOT HANDLER LOADED
========================================================= */

console.log("");

console.log(
    "=============================================="
);

console.log(
    "🤖 SJR CROWNIA SELLER TELEGRAM BOT HANDLER LOADED"
);

console.log(
    "📩 Listening for /start <token>"
);

console.log(
    "🔐 Chat ID source: Telegram ctx.message.chat.id"
);

console.log(
    "📡 Telegram API: bot.api"
);

console.log(
    "📡 Handler: bot.on('message', ...)"
);

console.log(
    "🚀 Polling startup: server.js"
);

console.log(
    "=============================================="
);


/* =========================================================
   EXPORT
========================================================= */

module.exports = telegramBot;