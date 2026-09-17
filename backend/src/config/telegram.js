"use strict";

/* =========================================================
   SJR CROWNIA
   TELEGRAM CONFIGURATION

   FILE:
   src/config/telegram.js

   PACKAGE:
   node-telegram-bot-api@2.1.0

   PURPOSE
   ---------------------------------------------------------
   • Load Telegram Bot
   • Create Telegram Bot
   • Verify Telegram connection
   • Send Telegram messages
   • Start polling
   • Stop polling
   • Restart polling
   • Get polling status

   IMPORTANT
   ---------------------------------------------------------
   node-telegram-bot-api v2.x uses:

       const { Bot } = require("node-telegram-bot-api");

       const bot = new Bot(token);

   API:

       bot.api.getMe()

       bot.api.sendMessage({
           chat_id,
           text
       });

   DO NOT USE:

       new TelegramBot(...)
       bot.getMe(...)
       bot.sendMessage(chatId, text)
========================================================= */


/* =========================================================
   LOAD ENVIRONMENT
========================================================= */

require("dotenv").config();


/* =========================================================
   LOAD TELEGRAM PACKAGE
========================================================= */

let TelegramPackage;

try {

    TelegramPackage =
        require("node-telegram-bot-api");

} catch (error) {

    console.error("");
    console.error("==============================================");
    console.error("❌ TELEGRAM PACKAGE LOAD FAILED");
    console.error("==============================================");

    console.error(
        error?.message || error
    );

    console.error(
        "Install:"
    );

    console.error(
        "npm install node-telegram-bot-api@2.1.0"
    );

    console.error("==============================================");

    throw error;
}


/* =========================================================
   RESOLVE BOT CLASS
========================================================= */

let Bot = null;


/* ---------------------------------------------------------
   Direct named export
--------------------------------------------------------- */

if (
    TelegramPackage &&
    typeof TelegramPackage.Bot === "function"
) {

    Bot =
        TelegramPackage.Bot;

}


/* ---------------------------------------------------------
   default.Bot
--------------------------------------------------------- */

else if (
    TelegramPackage &&
    TelegramPackage.default &&
    typeof TelegramPackage.default.Bot === "function"
) {

    Bot =
        TelegramPackage.default.Bot;

}


/* ---------------------------------------------------------
   default export
--------------------------------------------------------- */

else if (
    TelegramPackage &&
    typeof TelegramPackage.default === "function"
) {

    Bot =
        TelegramPackage.default;

}


/* =========================================================
   PACKAGE DEBUG
========================================================= */

console.log("");
console.log("==============================================");
console.log("🤖 TELEGRAM PACKAGE");
console.log("==============================================");

console.log(
    "Package type:",
    typeof TelegramPackage
);

console.log(
    "Resolved Bot:",
    typeof Bot
);

if (
    TelegramPackage &&
    typeof TelegramPackage === "object"
) {

    console.log(
        "Available exports:",
        Object.keys(TelegramPackage)
    );
}

console.log("==============================================");


/* =========================================================
   BOT CONSTRUCTOR VALIDATION
========================================================= */

if (
    typeof Bot !== "function"
) {

    console.error("");
    console.error("==============================================");
    console.error("❌ TELEGRAM BOT CLASS NOT FOUND");
    console.error("==============================================");

    console.error(
        "Expected:",
        "{ Bot } = require('node-telegram-bot-api')"
    );

    console.error(
        "Resolved Bot:",
        typeof Bot
    );

    if (
        TelegramPackage &&
        typeof TelegramPackage === "object"
    ) {

        console.error(
            "Available exports:",
            Object.keys(TelegramPackage)
        );
    }

    console.error("==============================================");

    throw new Error(
        "node-telegram-bot-api v2 Bot constructor is unavailable."
    );
}


/* =========================================================
   TELEGRAM BOT TOKEN
========================================================= */

const TELEGRAM_BOT_TOKEN =
    String(
        process.env.TELEGRAM_BOT_TOKEN || ""
    ).trim();


/* =========================================================
   VALIDATE TOKEN
========================================================= */

if (
    !TELEGRAM_BOT_TOKEN
) {

    throw new Error(
        "❌ TELEGRAM_BOT_TOKEN is not configured in .env"
    );
}


/* =========================================================
   TOKEN FORMAT
========================================================= */

if (
    !/^\d+:[A-Za-z0-9_-]+$/.test(
        TELEGRAM_BOT_TOKEN
    )
) {

    throw new Error(
        "❌ Invalid Telegram Bot token format."
    );
}


/* =========================================================
   OPTIONAL TELEGRAM CHAT ID
========================================================= */

const TELEGRAM_CHAT_ID =
    String(
        process.env.TELEGRAM_CHAT_ID || ""
    ).trim();


/* =========================================================
   SINGLETON BOT INSTANCE
========================================================= */

let telegramBot = null;


/* =========================================================
   POLLING STATE
========================================================= */

let pollingStarted = false;

let startingPolling = false;

let stoppingPolling = false;


/* =========================================================
   POLLING ERROR HANDLER
========================================================= */

let pollingErrorHandlerAttached = false;


/* =========================================================
   CREATE TELEGRAM BOT
========================================================= */

const createTelegramBot = () => {

    if (
        telegramBot
    ) {

        return telegramBot;
    }


    try {

        /*
         * node-telegram-bot-api v2.x
         */

        telegramBot =
            new Bot(
                TELEGRAM_BOT_TOKEN
            );


        /* ---------------------------------------------
           Validate bot instance
        --------------------------------------------- */

        if (
            !telegramBot
        ) {

            throw new Error(
                "Telegram Bot instance could not be created."
            );
        }


        /* ---------------------------------------------
           Validate API
        --------------------------------------------- */

        if (
            !telegramBot.api
        ) {

            throw new Error(
                "Telegram Bot API client is unavailable."
            );
        }


        if (
            typeof telegramBot.api.getMe !==
            "function"
        ) {

            throw new Error(
                "Telegram api.getMe() is unavailable."
            );
        }


        if (
            typeof telegramBot.api.sendMessage !==
            "function"
        ) {

            throw new Error(
                "Telegram api.sendMessage() is unavailable."
            );
        }


        /* ---------------------------------------------
           Validate polling
        --------------------------------------------- */

        if (
            typeof telegramBot.startPolling !==
            "function"
        ) {

            throw new Error(
                "Telegram startPolling() is unavailable."
            );
        }


        if (
            typeof telegramBot.stop !==
            "function"
        ) {

            throw new Error(
                "Telegram stop() is unavailable."
            );
        }


        console.log("");
        console.log("==============================================");
        console.log("🤖 TELEGRAM BOT INSTANCE CREATED");
        console.log("==============================================");

        console.log(
            "📦 Package: node-telegram-bot-api@2.1.0"
        );

        console.log(
            "📡 API: bot.api"
        );

        console.log(
            "📡 Polling: Not started yet"
        );

        console.log("==============================================");


        return telegramBot;

    } catch (error) {

        telegramBot =
            null;

        console.error("");
        console.error("==============================================");
        console.error("❌ FAILED TO CREATE TELEGRAM BOT");
        console.error("==============================================");

        console.error(
            "Message:",
            error?.message || error
        );

        console.error("==============================================");

        throw error;
    }
};


/* =========================================================
   CREATE SINGLE BOT INSTANCE
========================================================= */

createTelegramBot();


/* =========================================================
   GET TELEGRAM BOT
========================================================= */

const getTelegramBot = () => {

    if (
        !telegramBot
    ) {

        throw new Error(
            "Telegram Bot instance is unavailable."
        );
    }

    return telegramBot;
};


/* =========================================================
   TELEGRAM ERROR NORMALIZER
========================================================= */

const getTelegramErrorDetails = (
    error
) => {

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


    return {

        errorCode,

        description

    };
};


/* =========================================================
   VERIFY TELEGRAM CONNECTION
========================================================= */

const verifyTelegramConnection =
    async () => {

        try {

            const bot =
                getTelegramBot();


            console.log("");
            console.log("==============================================");
            console.log("🔄 CONNECTING TO TELEGRAM");
            console.log("==============================================");


            /*
             * Telegram v2 API
             */

            const botInfo =
                await bot.api.getMe();


            if (
                !botInfo ||
                !botInfo.id
            ) {

                throw new Error(
                    "Telegram returned an invalid bot response."
                );
            }


            const username =
                botInfo.username
                    ? `@${botInfo.username}`
                    : "Unknown";


            console.log("");
            console.log("==============================================");
            console.log("✅ TELEGRAM BOT CONNECTION SUCCESSFUL");
            console.log("==============================================");

            console.log(
                "🤖 Bot Username:",
                username
            );

            console.log(
                "🆔 Bot ID:",
                botInfo.id
            );

            console.log(
                "👤 Bot Name:",
                botInfo.first_name ||
                "Unknown"
            );

            console.log("==============================================");


            return botInfo;

        } catch (error) {

            const {
                errorCode,
                description
            } =
                getTelegramErrorDetails(
                    error
                );


            const normalizedError =
                new Error(
                    description
                );


            normalizedError.code =
                errorCode ||
                "TELEGRAM_CONNECTION_FAILED";


            normalizedError.telegramErrorCode =
                errorCode;


            normalizedError.telegramDescription =
                description;


            normalizedError.originalError =
                error;


            console.error("");
            console.error("==============================================");
            console.error("❌ TELEGRAM BOT CONNECTION FAILED");
            console.error("==============================================");

            console.error(
                "Code:",
                errorCode
            );

            console.error(
                "Message:",
                description
            );

            console.error("==============================================");


            throw normalizedError;
        }
    };


/* =========================================================
   ATTACH POLLING ERROR HANDLER
========================================================= */

const attachPollingErrorHandler = (
    bot
) => {

    if (
        pollingErrorHandlerAttached
    ) {

        return;
    }


    /*
     * node-telegram-bot-api v2 event support
     */

    if (
        typeof bot.on !== "function"
    ) {

        console.warn(
            "⚠️ Telegram bot event API is unavailable."
        );

        return;
    }


    bot.on(
        "error",
        (error) => {

            const {
                errorCode,
                description
            } =
                getTelegramErrorDetails(
                    error
                );


            console.error("");
            console.error("==============================================");
            console.error("❌ TELEGRAM POLLING ERROR");
            console.error("==============================================");

            console.error(
                "Code:",
                errorCode
            );

            console.error(
                "Message:",
                description
            );

            console.error("==============================================");
        }
    );


    pollingErrorHandlerAttached =
        true;
};


/* =========================================================
   SEND TELEGRAM MESSAGE
========================================================= */

const sendTelegramMessage =
    async (
        chatId,
        text
    ) => {

        if (
            chatId === undefined ||
            chatId === null ||
            String(chatId).trim() === ""
        ) {

            throw new Error(
                "Telegram chat ID is required."
            );
        }


        if (
            text === undefined ||
            text === null ||
            String(text).trim() === ""
        ) {

            throw new Error(
                "Telegram message text is required."
            );
        }


        const bot =
            getTelegramBot();


        try {

            const result =
                await bot.api.sendMessage({

                    chat_id:
                        String(chatId),

                    text:
                        String(text)

                });


            return result;

        } catch (error) {

            const {
                errorCode,
                description
            } =
                getTelegramErrorDetails(
                    error
                );


            const normalizedError =
                new Error(
                    description
                );


            normalizedError.code =
                errorCode ||
                "TELEGRAM_SEND_MESSAGE_FAILED";


            normalizedError.telegramErrorCode =
                errorCode;


            normalizedError.telegramDescription =
                description;


            normalizedError.originalError =
                error;


            throw normalizedError;
        }
    };


/* =========================================================
   SEND MESSAGE TO CONFIGURED CHAT
========================================================= */

const sendTelegramConfiguredMessage =
    async (
        text
    ) => {

        if (
            !TELEGRAM_CHAT_ID
        ) {

            throw new Error(
                "TELEGRAM_CHAT_ID is not configured in .env"
            );
        }


        return sendTelegramMessage(
            TELEGRAM_CHAT_ID,
            text
        );
    };


/* =========================================================
   START TELEGRAM POLLING
========================================================= */

const startTelegramPolling =
    async () => {

        if (
            pollingStarted
        ) {

            console.log(
                "ℹ️ Telegram polling is already running."
            );

            return true;
        }


        if (
            startingPolling
        ) {

            console.log(
                "ℹ️ Telegram polling is already starting."
            );

            return false;
        }


        if (
            stoppingPolling
        ) {

            throw new Error(
                "Telegram polling is currently stopping."
            );
        }


        startingPolling =
            true;


        try {

            const bot =
                getTelegramBot();


            /*
             * IMPORTANT
             * -----------------------------------------
             * Do NOT verify again here.
             *
             * server.js already verifies Telegram.
             *
             * This prevents duplicate getMe() calls.
             */


            /* -----------------------------------------
               Attach polling error listener
            ----------------------------------------- */

            attachPollingErrorHandler(
                bot
            );


            console.log("");
            console.log("==============================================");
            console.log("🔄 STARTING TELEGRAM POLLING");
            console.log("==============================================");


            /*
             * IMPORTANT
             * -----------------------------------------
             * Do NOT await startPolling().
             *
             * Polling is a long-running process.
             *
             * Starting it in the background allows
             * Express server to continue to app.listen().
             */

            const pollingResult =
                bot.startPolling();


            /*
             * If the package returns a Promise,
             * handle rejection without blocking startup.
             */

            if (
                pollingResult &&
                typeof pollingResult.catch ===
                "function"
            ) {

                pollingResult.catch(
                    (error) => {

                        pollingStarted =
                            false;

                        const {
                            errorCode,
                            description
                        } =
                            getTelegramErrorDetails(
                                error
                            );


                        console.error("");
                        console.error("==============================================");
                        console.error("❌ TELEGRAM POLLING ERROR");
                        console.error("==============================================");

                        console.error(
                            "Code:",
                            errorCode
                        );

                        console.error(
                            "Message:",
                            description
                        );

                        console.error("==============================================");
                    }
                );
            }


            /*
             * Mark polling as started immediately.
             *
             * startPolling() is non-blocking.
             */

            pollingStarted =
                true;


            console.log("");
            console.log("==============================================");
            console.log("✅ TELEGRAM POLLING STARTED");
            console.log("==============================================");

            console.log(
                "🤖 Waiting for Telegram /start <token> messages..."
            );

            console.log("==============================================");


            return true;

        } catch (error) {

            pollingStarted =
                false;


            console.error("");
            console.error("==============================================");
            console.error("❌ TELEGRAM POLLING START FAILED");
            console.error("==============================================");

            console.error(
                error?.message || error
            );

            console.error("==============================================");


            throw error;

        } finally {

            startingPolling =
                false;
        }
    };


/* =========================================================
   STOP TELEGRAM POLLING
========================================================= */

const stopTelegramPolling =
    async () => {

        if (
            stoppingPolling
        ) {

            return true;
        }


        if (
            !pollingStarted
        ) {

            console.log(
                "ℹ️ Telegram polling is not running."
            );

            return true;
        }


        const bot =
            getTelegramBot();


        stoppingPolling =
            true;


        try {

            console.log("");
            console.log("==============================================");
            console.log("🛑 STOPPING TELEGRAM POLLING");
            console.log("==============================================");


            const stopResult =
                bot.stop();


            /*
             * Support both:
             * Promise
             * non-Promise
             */

            if (
                stopResult &&
                typeof stopResult.then ===
                "function"
            ) {

                await stopResult;
            }


            pollingStarted =
                false;


            console.log(
                "✅ TELEGRAM POLLING STOPPED"
            );

            console.log("==============================================");


            return true;

        } catch (error) {

            pollingStarted =
                false;


            console.error("");
            console.error("==============================================");
            console.error("❌ FAILED TO STOP TELEGRAM POLLING");
            console.error("==============================================");

            console.error(
                error?.message || error
            );

            console.error("==============================================");


            throw error;

        } finally {

            pollingStarted =
                false;

            stoppingPolling =
                false;
        }
    };


/* =========================================================
   RESTART TELEGRAM POLLING
========================================================= */

const restartTelegramPolling =
    async () => {

        try {

            if (
                pollingStarted
            ) {

                await stopTelegramPolling();
            }


            await new Promise(
                resolve =>
                    setTimeout(
                        resolve,
                        1000
                    )
            );


            return startTelegramPolling();

        } catch (error) {

            console.error(
                "❌ Telegram polling restart failed:",
                error?.message || error
            );

            throw error;
        }
    };


/* =========================================================
   GET TELEGRAM POLLING STATUS
========================================================= */

const getTelegramPollingStatus =
    () => {

        return {

            configured:
                Boolean(
                    TELEGRAM_BOT_TOKEN
                ),

            chatConfigured:
                Boolean(
                    TELEGRAM_CHAT_ID
                ),

            pollingStarted:
                pollingStarted,

            running:
                pollingStarted,

            startingPolling:
                startingPolling,

            stoppingPolling:
                stoppingPolling,

            botAvailable:
                Boolean(
                    telegramBot
                )

        };
    };


/* =========================================================
   EXPORT
========================================================= */

module.exports = {

    telegramBot,

    getTelegramBot,

    verifyTelegramConnection,

    sendTelegramMessage,

    sendTelegramConfiguredMessage,

    startTelegramPolling,

    stopTelegramPolling,

    restartTelegramPolling,

    getTelegramPollingStatus,

    isTelegramConfigured:
        Boolean(
            TELEGRAM_BOT_TOKEN
        )

};