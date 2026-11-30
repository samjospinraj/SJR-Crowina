"use strict";

/* =========================================================
   SJR CROWNIA
   TELEGRAM CONFIGURATION

   FILE:
   src/config/telegram.js

   PACKAGE:
   node-telegram-bot-api@2.1.0
========================================================= */

const env = require("./env");

/* =========================================================
   LOAD TELEGRAM PACKAGE
========================================================= */

let TelegramPackage;

try {
    TelegramPackage = require("node-telegram-bot-api");
} catch (error) {
    console.error("\n==============================================");
    console.error("❌ TELEGRAM PACKAGE LOAD FAILED");
    console.error("==============================================");
    console.error(error?.message || error);
    console.error("Install: npm install node-telegram-bot-api@2.1.0");
    console.error("==============================================\n");
    throw error;
}

/* =========================================================
   RESOLVE BOT CLASS
========================================================= */

let Bot = null;

if (TelegramPackage && typeof TelegramPackage.Bot === "function") {
    Bot = TelegramPackage.Bot;
} else if (TelegramPackage && TelegramPackage.default && typeof TelegramPackage.default.Bot === "function") {
    Bot = TelegramPackage.default.Bot;
} else if (TelegramPackage && typeof TelegramPackage.default === "function") {
    Bot = TelegramPackage.default;
}

if (typeof Bot !== "function") {
    console.error("\n==============================================");
    console.error("❌ TELEGRAM BOT CLASS NOT FOUND");
    console.error("==============================================");
    console.error("Expected: { Bot } = require('node-telegram-bot-api')");
    console.error("==============================================\n");
    throw new Error("node-telegram-bot-api v2 Bot constructor is unavailable.");
}

/* =========================================================
   TELEGRAM CONFIGURATION
========================================================= */

const TELEGRAM_BOT_TOKEN = String(env.telegram.botToken || "").trim();
const TELEGRAM_CHAT_ID = String(env.telegram.chatId || "").trim();

const IS_TELEGRAM_CONFIGURED = Boolean(TELEGRAM_BOT_TOKEN);

/* =========================================================
   SINGLETON BOT INSTANCE
========================================================= */

let telegramBot = null;
let pollingStarted = false;
let startingPolling = false;
let stoppingPolling = false;
let pollingErrorHandlerAttached = false;

/* =========================================================
   CREATE TELEGRAM BOT
========================================================= */

const createTelegramBot = () => {
    if (telegramBot) return telegramBot;

    if (!IS_TELEGRAM_CONFIGURED) {
        console.warn("\n⚠️ TELEGRAM BOT TOKEN NOT CONFIGURED.");
        console.warn("   Telegram features will be disabled.");
        console.warn("   Set TELEGRAM_BOT_TOKEN in .env to enable it.\n");
        return null;
    }

    if (!/^\d+:[A-Za-z0-9_-]+$/.test(TELEGRAM_BOT_TOKEN)) {
        console.error("\n❌ Invalid Telegram Bot token format.");
        console.error("   Expected format: 123456789:ABCdefGhIJKlmNoPQRsTUVwxyZ\n");
        return null;
    }

    try {
        telegramBot = new Bot(TELEGRAM_BOT_TOKEN, { polling: false });

        if (!telegramBot) throw new Error("Telegram Bot instance could not be created.");
        if (!telegramBot.api) throw new Error("Telegram Bot API client is unavailable.");
        if (typeof telegramBot.api.getMe !== "function") throw new Error("Telegram api.getMe() is unavailable.");
        if (typeof telegramBot.api.sendMessage !== "function") throw new Error("Telegram api.sendMessage() is unavailable.");
        if (typeof telegramBot.startPolling !== "function") throw new Error("Telegram startPolling() is unavailable.");
        if (typeof telegramBot.stop !== "function") throw new Error("Telegram stop() is unavailable.");

        console.log("\n==============================================");
        console.log("🤖 TELEGRAM BOT INSTANCE CREATED");
        console.log("==============================================");
        console.log("📦 Package: node-telegram-bot-api@2.1.0");
        console.log("📡 API: bot.api");
        console.log("📡 Polling: Not started yet (waiting for server.js)");
        console.log("==============================================\n");

        return telegramBot;

    } catch (error) {
        telegramBot = null;
        console.error("\n==============================================");
        console.error("❌ FAILED TO CREATE TELEGRAM BOT");
        console.error("==============================================");
        console.error("Message:", error?.message || error);
        console.error("==============================================\n");
        return null;
    }
};

createTelegramBot();

/* =========================================================
   GET TELEGRAM BOT
========================================================= */

const getTelegramBot = () => {
    if (!telegramBot) {
        throw new Error("Telegram Bot instance is unavailable.");
    }
    return telegramBot;
};

/* =========================================================
   TELEGRAM ERROR NORMALIZER
========================================================= */

const getTelegramErrorDetails = (error) => {
    const errorCode =
        error?.errorCode ??
        error?.response?.body?.error_code ??
        error?.response?.error_code ??
        error?.code ??
        error?.response?.status ??
        null;

    const description =
        error?.description ??
        error?.response?.body?.description ??
        error?.response?.description ??
        error?.message ??
        "Telegram API request failed.";

    return { errorCode, description };
};

/* =========================================================
   VERIFY TELEGRAM CONNECTION
========================================================= */

const verifyTelegramConnection = async () => {
    if (!IS_TELEGRAM_CONFIGURED) {
        return null;
    }

    try {
        const bot = getTelegramBot();

        console.log("\n==============================================");
        console.log("🔄 CONNECTING TO TELEGRAM");
        console.log("==============================================");

        const botInfo = await bot.api.getMe();

        if (!botInfo || !botInfo.id) {
            throw new Error("Telegram returned an invalid bot response.");
        }

        const username = botInfo.username ? `@${botInfo.username}` : "Unknown";

        console.log("\n==============================================");
        console.log("✅ TELEGRAM BOT CONNECTION SUCCESSFUL");
        console.log("==============================================");
        console.log("🤖 Bot Username:", username);
        console.log("🆔 Bot ID:", botInfo.id);
        console.log("👤 Bot Name:", botInfo.first_name || "Unknown");
        console.log("==============================================\n");

        return botInfo;

    } catch (error) {
        const { errorCode, description } = getTelegramErrorDetails(error);

        const normalizedError = new Error(description);
        normalizedError.code = errorCode || "TELEGRAM_CONNECTION_FAILED";
        normalizedError.telegramErrorCode = errorCode;
        normalizedError.telegramDescription = description;
        normalizedError.originalError = error;

        console.error("\n==============================================");
        console.error("❌ TELEGRAM BOT CONNECTION FAILED");
        console.error("==============================================");
        console.error("Code:", errorCode);
        console.error("Message:", description);
        console.error("==============================================\n");

        throw normalizedError;
    }
};

/* =========================================================
   ATTACH POLLING ERROR HANDLER
========================================================= */

const attachPollingErrorHandler = (bot) => {
    if (pollingErrorHandlerAttached) return;
    if (typeof bot.on !== "function") {
        console.warn("⚠️ Telegram bot event API is unavailable.");
        return;
    }

    bot.on("error", (error) => {
        const { errorCode, description } = getTelegramErrorDetails(error);
        console.error("\n==============================================");
        console.error("❌ TELEGRAM POLLING ERROR");
        console.error("==============================================");
        console.error("Code:", errorCode);
        console.error("Message:", description);
        console.error("==============================================\n");
    });

    pollingErrorHandlerAttached = true;
};

/* =========================================================
   SEND TELEGRAM MESSAGE
========================================================= */

const sendTelegramMessage = async (chatId, text) => {
    if (chatId === undefined || chatId === null || String(chatId).trim() === "") {
        throw new Error("Telegram chat ID is required.");
    }
    if (text === undefined || text === null || String(text).trim() === "") {
        throw new Error("Telegram message text is required.");
    }

    const bot = getTelegramBot();

    try {
        const result = await bot.api.sendMessage({
            chat_id: String(chatId),
            text: String(text)
        });
        return result;
    } catch (error) {
        const { errorCode, description } = getTelegramErrorDetails(error);
        const normalizedError = new Error(description);
        normalizedError.code = errorCode || "TELEGRAM_SEND_MESSAGE_FAILED";
        normalizedError.telegramErrorCode = errorCode;
        normalizedError.telegramDescription = description;
        normalizedError.originalError = error;
        throw normalizedError;
    }
};

/* =========================================================
   SEND MESSAGE TO CONFIGURED CHAT
========================================================= */

const sendTelegramConfiguredMessage = async (text) => {
    if (!TELEGRAM_CHAT_ID) {
        throw new Error("TELEGRAM_CHAT_ID is not configured in .env");
    }
    return sendTelegramMessage(TELEGRAM_CHAT_ID, text);
};

/* =========================================================
   CLEAR ANY EXISTING WEBHOOK
   ---------------------------------------------------------
   ✅ NEW: A webhook set on the same bot token takes
   precedence over polling — Telegram will deliver updates
   to the webhook URL and NEVER to getUpdates (which is
   what polling uses). This silently breaks `/start` in
   polling mode. We explicitly delete any webhook before
   starting to poll.

   This is the #1 cause of "polling started but no
   messages arrive" in dev setups where a webhook was
   accidentally set once.
========================================================= */

const clearTelegramWebhook = async () => {
    if (!IS_TELEGRAM_CONFIGURED) return false;

    try {
        const bot = getTelegramBot();
        const result = await bot.deleteWebHook();

        console.log("\n==============================================");
        console.log("🧹 TELEGRAM WEBHOOK CLEARED");
        console.log("==============================================");
        console.log("Result:", result);
        console.log("==============================================\n");

        return true;
    } catch (error) {
        const { errorCode, description } = getTelegramErrorDetails(error);
        // Don't throw — webhook clearing failing is not fatal
        console.warn("\n⚠️ Could not delete existing Telegram webhook.");
        console.warn("   Code:", errorCode);
        console.warn("   Message:", description);
        console.warn("   Polling will proceed anyway.\n");
        return false;
    }
};

/* =========================================================
   START TELEGRAM POLLING
========================================================= */

const startTelegramPolling = async () => {
    if (!IS_TELEGRAM_CONFIGURED) {
        return false;
    }

    if (pollingStarted) {
        console.log("ℹ️ Telegram polling is already running.");
        return true;
    }

    if (startingPolling) {
        console.log("ℹ️ Telegram polling is already starting.");
        return false;
    }

    if (stoppingPolling) {
        throw new Error("Telegram polling is currently stopping.");
    }

    startingPolling = true;

    try {
        const bot = getTelegramBot();
        attachPollingErrorHandler(bot);

        /* ✅ Clear any webhook BEFORE polling. Otherwise
           Telegram silently delivers to the webhook and
           polling gets nothing. */
        await clearTelegramWebhook();

        console.log("\n==============================================");
        console.log("🔄 STARTING TELEGRAM POLLING");
        console.log("==============================================");

        const pollingResult = bot.startPolling();

        if (pollingResult && typeof pollingResult.catch === "function") {
            pollingResult.catch((error) => {
                pollingStarted = false;
                const { errorCode, description } = getTelegramErrorDetails(error);
                console.error("\n==============================================");
                console.error("❌ TELEGRAM POLLING ERROR");
                console.error("==============================================");
                console.error("Code:", errorCode);
                console.error("Message:", description);
                console.error("==============================================\n");
            });
        }

        pollingStarted = true;

        console.log("\n==============================================");
        console.log("✅ TELEGRAM POLLING STARTED");
        console.log("==============================================");
        console.log("🤖 Waiting for Telegram /start <token> messages...");
        console.log("==============================================\n");

        return true;

    } catch (error) {
        pollingStarted = false;
        console.error("\n==============================================");
        console.error("❌ TELEGRAM POLLING START FAILED");
        console.error("==============================================");
        console.error(error?.message || error);
        console.error("==============================================\n");
        throw error;
    } finally {
        startingPolling = false;
    }
};

/* =========================================================
   STOP TELEGRAM POLLING
========================================================= */

const stopTelegramPolling = async () => {
    if (stoppingPolling) return true;
    if (!pollingStarted) {
        console.log("ℹ️ Telegram polling is not running.");
        return true;
    }

    const bot = getTelegramBot();
    stoppingPolling = true;

    try {
        console.log("\n==============================================");
        console.log("🛑 STOPPING TELEGRAM POLLING");
        console.log("==============================================");

        const stopResult = bot.stop();

        if (stopResult && typeof stopResult.then === "function") {
            await stopResult;
        }

        pollingStarted = false;

        console.log("✅ TELEGRAM POLLING STOPPED");
        console.log("==============================================\n");
        return true;

    } catch (error) {
        pollingStarted = false;
        console.error("\n==============================================");
        console.error("❌ FAILED TO STOP TELEGRAM POLLING");
        console.error("==============================================");
        console.error(error?.message || error);
        console.error("==============================================\n");
        throw error;
    } finally {
        pollingStarted = false;
        stoppingPolling = false;
    }
};

/* =========================================================
   RESTART TELEGRAM POLLING
========================================================= */

const restartTelegramPolling = async () => {
    try {
        if (pollingStarted) {
            await stopTelegramPolling();
        }
        await new Promise(resolve => setTimeout(resolve, 1000));
        return startTelegramPolling();
    } catch (error) {
        console.error("❌ Telegram polling restart failed:", error?.message || error);
        throw error;
    }
};

/* =========================================================
   GET TELEGRAM POLLING STATUS
========================================================= */

const getTelegramPollingStatus = () => {
    return {
        configured: IS_TELEGRAM_CONFIGURED,
        chatConfigured: Boolean(TELEGRAM_CHAT_ID),
        pollingStarted: pollingStarted,
        running: pollingStarted,
        startingPolling: startingPolling,
        stoppingPolling: stoppingPolling,
        botAvailable: Boolean(telegramBot)
    };
};

/* =========================================================
   EXPORT
   ---------------------------------------------------------
   ✅ FIX: Export a getter for `telegramBot` so consumers
   always see the CURRENT instance, not a stale `null`
   captured at module load time.
========================================================= */

module.exports = {
    /* Function exports */
    getTelegramBot,
    verifyTelegramConnection,
    sendTelegramMessage,
    sendTelegramConfiguredMessage,
    clearTelegramWebhook,     // ✅ NEW
    startTelegramPolling,
    stopTelegramPolling,
    restartTelegramPolling,
    getTelegramPollingStatus,

    /* Boolean exports */
    isTelegramConfigured: IS_TELEGRAM_CONFIGURED,

    /* Live bot getter — safe to destructure */
    get telegramBot() {
        return telegramBot;
    },
};
