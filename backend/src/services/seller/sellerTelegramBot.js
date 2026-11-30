"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER TELEGRAM BOT

   FILE:
   src/services/seller/sellerTelegramBot.js
========================================================= */

/* =========================================================
   DEPENDENCIES
========================================================= */

const telegramConfig = require("../../config/telegram");
const { resolveRegistrationByToken, attachChatId } = require("./sellerTelegramLinkService");
const { sendTelegramOtpForLinkedRegistration } = require("./sellerOtpService");
const env = require("../../config/env");

/* =========================================================
   RESOLVE BOT INSTANCE
========================================================= */

const getTelegramBot = () => {
    if (typeof telegramConfig.getTelegramBot === "function") {
        return telegramConfig.getTelegramBot();
    }
    if (telegramConfig.telegramBot) {
        return telegramConfig.telegramBot;
    }
    return null;
};

/* =========================================================
   ATTACH HANDLER
========================================================= */

let handlerAttached = false;

const attachMessageHandler = () => {
    if (handlerAttached) return true;

    const bot = getTelegramBot();

    if (!bot) {
        console.warn("\n⚠️ TELEGRAM BOT NOT AVAILABLE — handler will not attach.\n");
        return false;
    }

    if (typeof bot.on !== "function") {
        console.error("❌ telegramBot.on() is unavailable.");
        return false;
    }

    if (!bot.api || typeof bot.api.sendMessage !== "function") {
        console.error("❌ telegramBot.api.sendMessage() is unavailable.");
        return false;
    }

    /* =========================================================
       CONSTANTS
    ========================================================= */

    const OTP_EXPIRY_MINUTES = env.otp?.expiryMinutes || 10;
    const TELEGRAM_START_PARAMETER_MAX_LENGTH = 64;

    /* =========================================================
       HELPERS
    ========================================================= */

    const extractStartToken = (text) => {
        const normalizedText = String(text || "").trim();
        if (!normalizedText) return null;

        const parts = normalizedText.split(/\s+/).filter(Boolean);
        if (!parts.length) return null;

        const command = String(parts[0]).trim().toLowerCase();
        if (command !== "/start" && !command.startsWith("/start@")) return null;
        if (!parts[1]) return null;

        const token = String(parts[1]).trim();
        if (!token) return null;

        if (token.length > TELEGRAM_START_PARAMETER_MAX_LENGTH) {
            console.error("❌ Telegram start token exceeds maximum length:", token.length);
            return null;
        }
        return token;
    };

    const isStartCommand = (text) => {
        const normalizedText = String(text || "").trim();
        if (!normalizedText) return false;
        return /^\/start(?:@\w+)?(?:\s|$)/i.test(normalizedText);
    };

    const sendBotMessage = async (chatId, text) => {
        if (chatId === undefined || chatId === null) {
            console.error("❌ Telegram chat ID missing.");
            return false;
        }
        if (!text) {
            console.error("❌ Telegram message text missing.");
            return false;
        }

        try {
            const result = await bot.api.sendMessage({
                chat_id: chatId,
                text: String(text),
                parse_mode: undefined,
            });
            return Boolean(result);
        } catch (error) {
            console.error("\n==============================================");
            console.error("❌ TELEGRAM SEND MESSAGE FAILED");
            console.error("==============================================");
            console.error("Chat ID:", chatId);
            console.error("Code:", error?.code || null);
            console.error("Message:", error?.message || error);
            console.error("==============================================\n");
            return false;
        }
    };

    const getErrorMessage = (error) => {
        switch (error?.code || "") {
            case "TELEGRAM_LINK_EXPIRED":
                return ["⏰ SJR CROWNIA", "", "This Telegram registration link has expired.", "", "Please return to seller registration and request a new Telegram link."].join("\n");
            case "TELEGRAM_LINK_INVALID":
                return ["❌ SJR CROWNIA", "", "This Telegram registration link is invalid or has already been used.", "", "Please open the latest Telegram link."].join("\n");
            case "REGISTRATION_NOT_FOUND":
                return ["❌ SJR CROWNIA", "", "Seller registration was not found.", "", "Please restart seller registration."].join("\n");
            case "REGISTRATION_ALREADY_VERIFIED":
                return ["✅ SJR CROWNIA", "", "This seller registration has already been verified.", "", "Please continue with Seller Login."].join("\n");
            case "TELEGRAM_CHAT_LINK_FAILED":
                return ["❌ SJR CROWNIA", "", "Telegram account could not be linked.", "", "Please try again."].join("\n");
            case "OTP_SEND_FAILED":
            case "TELEGRAM_OTP_SEND_FAILED":
            case "OTP_SERVICE_UNAVAILABLE":
                return ["⚠️ SJR CROWNIA", "", "Telegram was connected successfully.", "", "However, the OTP could not be sent.", "", "Please return to registration and use Resend OTP."].join("\n");
            default:
                return ["❌ SJR CROWNIA", "", "Something went wrong.", "", "Please open the latest Telegram link from SJR CROWNIA."].join("\n");
        }
    };

    const buildLinkedMessage = () =>
        ["👑 SJR CROWNIA", "", "✅ Telegram connected successfully.", "", "Your Telegram account is now linked.", "", "🔐 Generating your verification code..."].join("\n");

    const buildOtpSentMessage = () =>
        ["🔐 SJR CROWNIA", "", "✅ Verification code sent successfully.", "", "Please check this Telegram chat for your OTP.", "", "Enter the OTP on the SJR CROWNIA registration page.", "", `⏱️ OTP valid for ${OTP_EXPIRY_MINUTES} minutes.`, "", "⚠️ Never share your OTP with anyone."].join("\n");

    const buildOtpFailedMessage = () =>
        ["⚠️ SJR CROWNIA", "", "Telegram was connected successfully.", "", "However, the OTP could not be sent.", "", "Please return to the registration page and use Resend OTP."].join("\n");

    const safeSendTelegramOtp = async (registrationId) => {
        try {
            if (typeof sendTelegramOtpForLinkedRegistration !== "function") {
                throw Object.assign(new Error("OTP service not implemented."), { code: "OTP_SERVICE_UNAVAILABLE" });
            }
            return await sendTelegramOtpForLinkedRegistration({ registrationId });
        } catch (error) {
            console.error("❌ OTP Service Error:", {
                code: error?.code || null,
                message: error?.message || error,
                stack: error?.stack || null,
            });
            return {
                success: false,
                code: error?.code || "OTP_SERVICE_UNAVAILABLE",
                error: error?.message || String(error),
            };
        }
    };

    /* =========================================================
       ✅ FIXED MESSAGE HANDLER
       ---------------------------------------------------------
       CRITICAL FIX
       ---------------------------------------------------------
       The previous handler used:
           bot.on("message", async (message) => { ... })
       In telegraf, the argument is a CONTEXT, not a message.
       So `message.text` was always `undefined`, and the
       `/start <token>` payload was silently ignored.

       Correct patterns:
           bot.on("message", async (ctx) => {
               const msg = ctx.message;      // real Telegram message
               const text = msg?.text || "";
           });
         or:
           bot.on("text", async (ctx) => {
               const text = ctx.message.text;
           });

       We also add a raw-ctx log so you can verify the shape.
    ========================================================= */

    bot.on("message", async (ctx) => {
        /* ═══════════════════════════════════════════════════════
           🔎 DIAGNOSTIC — shows the true shape of ctx
        ═══════════════════════════════════════════════════════ */
        console.log("\n═══════════════════════════════════════════");
        console.log("📩 RAW CONTEXT FROM TELEGRAM");
        console.log("═══════════════════════════════════════════");
        console.log("updateType:", ctx.updateType);
        console.log("ctx keys:", Object.keys(ctx));
        console.log("update keys:", ctx.update ? Object.keys(ctx.update) : null);
        console.log("ctx.message keys:", ctx.message ? Object.keys(ctx.message) : null);
        console.log("Chat:", JSON.stringify(ctx.chat, null, 2));
        console.log("From:", JSON.stringify(ctx.from, null, 2));
        console.log("text:", JSON.stringify(ctx.message?.text));
        console.log("entities:", JSON.stringify(ctx.message?.entities));
        console.log("═══════════════════════════════════════════");

        try {
            /* ✅ FIX: pull real message off ctx */
            const message = ctx.message;

            if (!message) {
                console.error("❌ ctx.message is missing (updateType:", ctx.updateType + "). Ignoring.");
                return;
            }

            const chat = ctx.chat || message.chat;
            if (!chat) {
                console.error("❌ Telegram chat is missing.");
                return;
            }

            const chatId = chat.id;
            if (chatId === undefined || chatId === null) {
                console.error("❌ Telegram chat.id missing.");
                return;
            }

            /* ✅ FIX: text lives on ctx.message.text, not ctx.text */
            const text = String(message.text || "").trim();
            if (!text) {
                if (env.nodeEnv !== "production") {
                    console.log("ℹ️ Telegram message has no text (chat.type:", chat.type + "). Ignoring. updateType:", ctx.updateType);
                }
                return;
            }

            console.log("\n==============================================");
            console.log("📩 TELEGRAM MESSAGE RECEIVED");
            console.log("==============================================");
            console.log("Chat ID:", chatId);
            console.log("Chat Type:", chat.type);
            console.log("User ID:", ctx.from?.id || message.from?.id || null);
            console.log("Username:", ctx.from?.username ? `@${ctx.from.username}` : null);
            console.log("Message:", text);
            console.log("==============================================");

            if (!isStartCommand(text)) {
                console.log("ℹ️ Not a /start command. Ignoring.");
                return;
            }

            const token = extractStartToken(text);

            if (!token) {
                console.warn("⚠️ /start received without registration token.");
                console.warn("   Raw text:", JSON.stringify(text));
                await sendBotMessage(
                    chatId,
                    ["👑 SJR CROWNIA", "", "⚠️ Registration link data is missing.", "", "Please DO NOT manually type /start.", "", "Return to the SJR CROWNIA seller registration page.", "", "Open the latest Telegram link shown there.", "", "Then press START."].join("\n")
                );
                return;
            }

            console.log("🔑 Token extracted:", token);
            console.log("🔎 Resolving Telegram registration token...");

            const registration = await resolveRegistrationByToken(token);

            if (!registration) {
                throw Object.assign(new Error("Seller registration was not found."), { code: "REGISTRATION_NOT_FOUND", statusCode: 404 });
            }

            console.log("\n==============================================");
            console.log("✅ TELEGRAM TOKEN RESOLVED");
            console.log("==============================================");
            console.log("Registration ID:", registration.id);
            console.log("Email:", registration.email);
            console.log("Verified:", registration.verified);
            console.log("Existing Chat ID:", registration.telegramChatId || null);
            console.log("==============================================");

            if (registration.verified === true) {
                await sendBotMessage(chatId, ["✅ SJR CROWNIA", "", "This registration has already been verified.", "", "Please continue with Seller Login."].join("\n"));
                return;
            }

            /* Already linked to this same chat — just resend OTP */
            if (registration.telegramChatId && String(registration.telegramChatId) === String(chatId)) {
                console.log("ℹ️ Chat ID already attached to this registration — resending OTP.");
                const otpResult = await safeSendTelegramOtp(registration.id);
                if (otpResult?.success === true) {
                    await sendBotMessage(chatId, buildOtpSentMessage());
                } else {
                    await sendBotMessage(chatId, buildOtpFailedMessage());
                }
                return;
            }

            console.log("\n==============================================");
            console.log("🔗 SAVING TELEGRAM CHAT ID");
            console.log("==============================================");
            console.log("Registration ID:", registration.id);
            console.log("Chat ID from Telegram:", chatId);

            const updatedRegistration = await attachChatId(registration, chatId);

            if (!updatedRegistration) {
                throw Object.assign(new Error("Unable to attach Telegram account."), { code: "TELEGRAM_CHAT_LINK_FAILED", statusCode: 500 });
            }

            console.log("\n==============================================");
            console.log("✅ TELEGRAM ACCOUNT LINKED");
            console.log("==============================================");
            console.log("Registration ID:", updatedRegistration.id);
            console.log("Telegram Chat ID:", updatedRegistration.telegramChatId);
            console.log("==============================================");

            await sendBotMessage(chatId, buildLinkedMessage());

            console.log("\n==============================================");
            console.log("🔐 STARTING TELEGRAM REGISTRATION OTP");
            console.log("==============================================");
            console.log("Registration ID:", updatedRegistration.id);
            console.log("Telegram Chat ID:", chatId);

            const otpResult = await safeSendTelegramOtp(updatedRegistration.id);

            if (!otpResult || otpResult.success !== true) {
                console.error("\n==============================================");
                console.error("❌ TELEGRAM REGISTRATION OTP FAILED");
                console.error("==============================================");
                console.error("Registration ID:", updatedRegistration.id);
                console.error("OTP Result:", otpResult);
                console.error("==============================================\n");

                await sendBotMessage(chatId, buildOtpFailedMessage());
                return;
            }

            await sendBotMessage(chatId, buildOtpSentMessage());

            console.log("\n==============================================");
            console.log("✅ TELEGRAM REGISTRATION OTP SENT");
            console.log("==============================================");
            console.log("Registration ID:", updatedRegistration.id);
            console.log("Telegram Chat ID:", chatId);
            console.log("==============================================\n");

        } catch (error) {
            console.error("\n==============================================");
            console.error("❌ SJR CROWNIA TELEGRAM /START ERROR");
            console.error("==============================================");
            console.error("Code:", error?.code || null);
            console.error("Message:", error?.message || error);
            console.error("Stack:", error?.stack || null);
            console.error("==============================================\n");

            const chatId = ctx.chat?.id ?? ctx.message?.chat?.id;
            if (chatId !== undefined && chatId !== null) {
                await sendBotMessage(chatId, getErrorMessage(error));
            }
        }
    });

    handlerAttached = true;

    console.log("\n==============================================");
    console.log("🤖 SJR CROWNIA SELLER TELEGRAM BOT HANDLER LOADED");
    console.log("📩 Listening for /start <token>");
    console.log("🔐 Chat ID source: ctx.chat.id");
    console.log("==============================================\n");

    return true;
};

/* =========================================================
   ATTEMPT TO ATTACH IMMEDIATELY
========================================================= */

attachMessageHandler();

/* =========================================================
   EXPORT
========================================================= */

module.exports = {
    attachMessageHandler,
    get isAttached() {
        return handlerAttached;
    },
};