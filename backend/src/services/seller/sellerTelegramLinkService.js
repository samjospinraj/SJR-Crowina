"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER TELEGRAM LINK SERVICE

   FILE:
   src/services/seller/sellerTelegramLinkService.js

   PURPOSE:
   ---------------------------------------------------------
   Secure Telegram deep-link registration flow.

   FLOW:
   ---------------------------------------------------------

   Seller Registration
          ↓
   Seller selects Telegram
          ↓
   SellerRegistration created
          ↓
   Generate secure short token
          ↓
   Save token + expiry
          ↓
   Return Telegram deep link
          ↓
   Seller opens Telegram
          ↓
   Seller presses START
          ↓
   Telegram Bot receives:

       /start <token>

          ↓
   Resolve token
          ↓
   Telegram provides:

       ctx.chat.id

          ↓
   Save telegramChatId
          ↓
   Burn token
          ↓
   Token cannot be reused
          ↓
   Send Telegram OTP


   IMPORTANT TELEGRAM RULE:
   ---------------------------------------------------------
   Telegram deep-link payload must stay within Telegram's
   supported payload length.

   DO NOT create:

       registration_5_<64 hex characters>

   because that becomes too long.

   This version uses:

       crypto.randomBytes(32).toString("base64url")

   which produces approximately 43 characters.

   The token contains NO registration ID.

   The registration ID is resolved only through the
   database token lookup.

   SECURITY:
   ---------------------------------------------------------

   ❌ Never accept telegramChatId from frontend
   ❌ Never accept telegramChatId from req.body
   ❌ Never allow frontend to choose chat ID
   ❌ Never trust manually entered Chat ID

   ✅ Telegram provides ctx.chat.id
   ✅ Backend validates the ID
   ✅ Token is cryptographically random
   ✅ Token has expiry
   ✅ Token is one-time-use
   ✅ Token is burned after linking
   ✅ Database verifies the write
   ✅ Atomic update protects against double /start
========================================================= */

const crypto = require("crypto");

const {
    Op,
} = require("sequelize");

const {
    SellerRegistration,
} = require("../../models");

const {
    createSellerTelegramLink,
} = require("./sellerTelegramService");


/* =========================================================
   CONFIGURATION
========================================================= */

const parsedExpiryMinutes =
    Number(
        process.env.TELEGRAM_LINK_TOKEN_EXPIRY_MINUTES
    );

const TELEGRAM_LINK_TOKEN_EXPIRY_MINUTES =
    Number.isFinite(parsedExpiryMinutes) &&
    parsedExpiryMinutes > 0
        ? Math.floor(parsedExpiryMinutes)
        : 10;


/*
 * Telegram deep-link payload safety limit.
 *
 * We deliberately generate a token much shorter than 64
 * characters.
 */
const TELEGRAM_MAX_PAYLOAD_LENGTH = 64;


/* =========================================================
   ERROR FACTORY
========================================================= */

const createLinkError = (
    code,
    message,
    extra = {}
) => {

    const error =
        new Error(message);

    error.code =
        code;

    Object.assign(
        error,
        extra
    );

    return error;
};


/* =========================================================
   VALIDATE REGISTRATION ID
========================================================= */

const validateRegistrationId = (
    registrationId
) => {

    if (
        registrationId === undefined ||
        registrationId === null
    ) {

        throw createLinkError(
            "REGISTRATION_ID_REQUIRED",
            "Registration ID is required.",
            {
                statusCode: 400,
            }
        );

    }

    const normalizedId =
        String(
            registrationId
        ).trim();

    if (
        !normalizedId
    ) {

        throw createLinkError(
            "REGISTRATION_ID_REQUIRED",
            "Registration ID is required.",
            {
                statusCode: 400,
            }
        );

    }

    /*
     * Only positive integer IDs.
     */
    if (
        !/^[1-9][0-9]*$/.test(
            normalizedId
        )
    ) {

        throw createLinkError(
            "INVALID_REGISTRATION_ID",
            "Invalid registration ID.",
            {
                statusCode: 400,
            }
        );

    }

    return normalizedId;
};


/* =========================================================
   VALIDATE TELEGRAM CHAT ID
=========================================================

   IMPORTANT:

   This value MUST come from Telegram:

       ctx.chat.id

   Example:

       const chatId = ctx.chat.id;

   Private Telegram user chat IDs are normally positive.

   Telegram group/supergroup IDs can be negative.

   We store the value as STRING.
========================================================= */

const validateTelegramChatId = (
    chatId
) => {

    if (
        chatId === undefined ||
        chatId === null
    ) {

        throw createLinkError(
            "TELEGRAM_CHAT_ID_REQUIRED",
            "Telegram chat ID is required.",
            {
                statusCode: 400,
            }
        );

    }

    const normalizedChatId =
        String(
            chatId
        ).trim();

    if (
        !normalizedChatId
    ) {

        throw createLinkError(
            "TELEGRAM_CHAT_ID_REQUIRED",
            "Telegram chat ID is required.",
            {
                statusCode: 400,
            }
        );

    }

    /*
     * Telegram chat IDs are integer-like values.
     *
     * Examples:
     *
     * 123456789
     * -100123456789
     */
    if (
        !/^-?[0-9]+$/.test(
            normalizedChatId
        )
    ) {

        throw createLinkError(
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
   GENERATE SECURE TELEGRAM LINK TOKEN
=========================================================

   IMPORTANT FIX:
   ---------------------------------------------------------
   The old implementation generated:

       registration_5_<64 hex characters>

   which is too long for Telegram deep-link payloads.

   This implementation generates:

       32 random bytes
       ↓
       base64url
       ↓
       approximately 43 characters

   Example:

       Xp9mT4kQ6vP0b2YxR7sN3aBcDeFgHiJkLmNoPqRsTuV

   No registration ID is placed inside the token.
========================================================= */

const generateTelegramLinkToken = () => {

    const token =
        crypto
            .randomBytes(32)
            .toString("base64url");

    if (
        !token ||
        token.length > TELEGRAM_MAX_PAYLOAD_LENGTH
    ) {

        throw createLinkError(
            "TELEGRAM_TOKEN_GENERATION_FAILED",
            "Unable to generate a valid Telegram link token.",
            {
                statusCode: 500,
            }
        );

    }

    return token;
};


/* =========================================================
   VALIDATE TELEGRAM LINK TOKEN
========================================================= */

const validateTelegramLinkToken = (
    token
) => {

    const normalizedToken =
        String(
            token || ""
        ).trim();

    if (
        !normalizedToken
    ) {

        throw createLinkError(
            "TELEGRAM_LINK_TOKEN_REQUIRED",
            "Telegram link token is required.",
            {
                statusCode: 400,
            }
        );

    }

    /*
     * Telegram payload must remain short.
     */
    if (
        normalizedToken.length >
        TELEGRAM_MAX_PAYLOAD_LENGTH
    ) {

        throw createLinkError(
            "TELEGRAM_LINK_TOKEN_INVALID",
            "Invalid Telegram link token.",
            {
                statusCode: 400,
            }
        );

    }

    /*
     * base64url characters only.
     *
     * Generated token uses:
     *
     * A-Z
     * a-z
     * 0-9
     * -
     * _
     */
    if (
        !/^[A-Za-z0-9_-]+$/.test(
            normalizedToken
        )
    ) {

        throw createLinkError(
            "TELEGRAM_LINK_TOKEN_INVALID",
            "Invalid Telegram link token.",
            {
                statusCode: 400,
            }
        );

    }

    return normalizedToken;
};


/* =========================================================
   CREATE TELEGRAM LINK FOR REGISTRATION
=========================================================

   Creates or reuses a valid Telegram link.

   Reusing the existing token prevents:

       React StrictMode
       double-click
       frontend retry
       page refresh

   from generating unnecessary new tokens.
========================================================= */

const createTelegramLinkForRegistration =
async (
    registrationId
) => {

    const normalizedRegistrationId =
        validateRegistrationId(
            registrationId
        );


    /* -----------------------------------------------------
       FIND REGISTRATION
    ----------------------------------------------------- */

    const registration =
        await SellerRegistration.findByPk(
            normalizedRegistrationId
        );


    if (
        !registration
    ) {

        throw createLinkError(
            "REGISTRATION_NOT_FOUND",
            "Seller registration was not found.",
            {
                statusCode: 404,
            }
        );

    }


    /* -----------------------------------------------------
       CHECK SELLER REGISTRATION EXPIRY
    ----------------------------------------------------- */

    if (
        registration.expiresAt
    ) {

        const registrationExpiry =
            new Date(
                registration.expiresAt
            ).getTime();


        if (
            Number.isFinite(
                registrationExpiry
            ) &&
            registrationExpiry <= Date.now()
        ) {

            /*
             * Clean expired Telegram information too.
             */
            await registration.update({

                telegramLinkToken:
                    null,

                telegramLinkTokenExpiresAt:
                    null,

                telegramChatId:
                    null,

            });


            throw createLinkError(
                "REGISTRATION_EXPIRED",
                "Seller registration has expired. Please start registration again.",
                {
                    statusCode: 400,
                }
            );

        }

    }


    /* -----------------------------------------------------
       ALREADY LINKED
    ----------------------------------------------------- */

    if (
        registration.telegramChatId
    ) {

        return {

            success:
                true,

            alreadyLinked:
                true,

            registrationId:
                registration.id,

            telegramChatId:
                String(
                    registration.telegramChatId
                ),

            telegramLink:
                null,

            botUsername:
                null,

            expiresAt:
                null,

            expiresInMinutes:
                TELEGRAM_LINK_TOKEN_EXPIRY_MINUTES,

        };

    }


    /* -----------------------------------------------------
       CHECK EXISTING TOKEN
    ----------------------------------------------------- */

    const existingToken =
        registration.telegramLinkToken;

    const existingExpiresAt =
        registration.telegramLinkTokenExpiresAt;


    const existingExpiryTime =
        existingExpiresAt
            ? new Date(
                existingExpiresAt
            ).getTime()
            : NaN;


    const existingTokenIsValid =
        Boolean(
            existingToken
        ) &&
        Number.isFinite(
            existingExpiryTime
        ) &&
        existingExpiryTime > Date.now();


    let token;
    let expiresAt;


    /* -----------------------------------------------------
       REUSE EXISTING VALID TOKEN
    ----------------------------------------------------- */

    if (
        existingTokenIsValid
    ) {

        token =
            String(
                existingToken
            ).trim();

        expiresAt =
            new Date(
                existingExpiryTime
            );


        /*
         * Safety check for old tokens generated by the
         * previous implementation.
         *
         * If an old token is too long, do NOT reuse it.
         */
        if (
            token.length >
            TELEGRAM_MAX_PAYLOAD_LENGTH
        ) {

            token =
                null;

            expiresAt =
                null;

        }

    }


    /* -----------------------------------------------------
       CREATE NEW TOKEN
    ----------------------------------------------------- */

    if (
        !token
    ) {

        token =
            generateTelegramLinkToken();


        expiresAt =
            new Date(

                Date.now() +

                TELEGRAM_LINK_TOKEN_EXPIRY_MINUTES *
                60 *
                1000

            );


        await registration.update({

            telegramLinkToken:
                token,

            telegramLinkTokenExpiresAt:
                expiresAt,

            telegramChatId:
                null,

        });


        console.log(
            "=============================================="
        );

        console.log(
            "🆕 TELEGRAM LINK TOKEN CREATED"
        );

        console.log(
            "Registration ID:",
            registration.id
        );

        console.log(
            "Token:",
            token
        );

        console.log(
            "Token Length:",
            token.length
        );

        console.log(
            "Expires At:",
            expiresAt.toISOString()
        );

        console.log(
            "=============================================="
        );

    }


    /* -----------------------------------------------------
       CREATE TELEGRAM DEEP LINK
    ----------------------------------------------------- */

    let telegramResult;

    try {

        telegramResult =
            await createSellerTelegramLink({

                token,

            });

    } catch (
        error
    ) {

        console.error(
            "❌ Telegram deep-link creation failed:",
            error
        );

        throw createLinkError(
            "TELEGRAM_LINK_CREATION_FAILED",
            "Unable to create Telegram registration link.",
            {
                statusCode: 502,
                cause: error,
            }
        );

    }


    if (
        !telegramResult ||
        !telegramResult.telegramLink
    ) {

        throw createLinkError(
            "TELEGRAM_LINK_CREATION_FAILED",
            "Unable to create Telegram registration link.",
            {
                statusCode: 502,
            }
        );

    }


    /* -----------------------------------------------------
       RETURN
    ----------------------------------------------------- */

    return {

        success:
            true,

        alreadyLinked:
            false,

        registrationId:
            registration.id,

        telegramLink:
            telegramResult.telegramLink,

        botUsername:
            telegramResult.botUsername || null,

        expiresAt,

        expiresInMinutes:
            TELEGRAM_LINK_TOKEN_EXPIRY_MINUTES,

        tokenLength:
            token.length,

    };

};


/* =========================================================
   RESOLVE REGISTRATION BY TELEGRAM TOKEN
=========================================================

   Called by sellerTelegramBot.js.

   Telegram sends:

       /start <token>

   Bot must extract the token and call:

       resolveRegistrationByToken(token)
========================================================= */

const resolveRegistrationByToken =
async (
    token
) => {

    const normalizedToken =
        validateTelegramLinkToken(
            token
        );


    /* -----------------------------------------------------
       FIND REGISTRATION BY TOKEN
    ----------------------------------------------------- */

    const registration =
        await SellerRegistration.findOne({

            where: {

                telegramLinkToken:
                    normalizedToken,

            },

        });


    /* -----------------------------------------------------
       TOKEN NOT FOUND
    ----------------------------------------------------- */

    if (
        !registration
    ) {

        console.error(
            "=============================================="
        );

        console.error(
            "❌ TELEGRAM LINK TOKEN NOT FOUND"
        );

        console.error(
            "Token:",
            normalizedToken
        );

        console.error(
            "=============================================="
        );


        throw createLinkError(
            "TELEGRAM_LINK_INVALID",
            "This Telegram link is invalid or has already been used.",
            {
                statusCode: 400,
            }
        );

    }


    /* -----------------------------------------------------
       SELLER REGISTRATION EXPIRY
    ----------------------------------------------------- */

    if (
        registration.expiresAt
    ) {

        const registrationExpiry =
            new Date(
                registration.expiresAt
            ).getTime();


        if (
            Number.isFinite(
                registrationExpiry
            ) &&
            registrationExpiry <= Date.now()
        ) {

            await registration.update({

                telegramLinkToken:
                    null,

                telegramLinkTokenExpiresAt:
                    null,

            });


            throw createLinkError(
                "REGISTRATION_EXPIRED",
                "Seller registration has expired. Please start registration again.",
                {
                    statusCode: 400,
                }
            );

        }

    }


    /* -----------------------------------------------------
       TELEGRAM TOKEN MUST HAVE EXPIRY
    ----------------------------------------------------- */

    const expiresAt =
        registration.telegramLinkTokenExpiresAt;


    if (
        !expiresAt
    ) {

        await registration.update({

            telegramLinkToken:
                null,

        });


        throw createLinkError(
            "TELEGRAM_LINK_EXPIRED",
            "This Telegram link has expired. Please restart registration.",
            {
                statusCode: 400,
            }
        );

    }


    const expiryTime =
        new Date(
            expiresAt
        ).getTime();


    if (
        !Number.isFinite(
            expiryTime
        )
    ) {

        await registration.update({

            telegramLinkToken:
                null,

            telegramLinkTokenExpiresAt:
                null,

        });


        throw createLinkError(
            "TELEGRAM_LINK_EXPIRED",
            "This Telegram link is invalid. Please restart registration.",
            {
                statusCode: 400,
            }
        );

    }


    if (
        expiryTime <= Date.now()
    ) {

        await registration.update({

            telegramLinkToken:
                null,

            telegramLinkTokenExpiresAt:
                null,

        });


        throw createLinkError(
            "TELEGRAM_LINK_EXPIRED",
            "This Telegram link has expired. Please restart registration.",
            {
                statusCode: 400,
            }
        );

    }


    /* -----------------------------------------------------
       ALREADY LINKED
    ----------------------------------------------------- */

    if (
        registration.telegramChatId
    ) {

        throw createLinkError(
            "TELEGRAM_LINK_ALREADY_USED",
            "This Telegram registration link has already been used.",
            {
                statusCode: 400,
            }
        );

    }


    /* -----------------------------------------------------
       RETURN REGISTRATION
    ----------------------------------------------------- */

    return registration;

};


/* =========================================================
   ATTACH TELEGRAM CHAT ID
=========================================================

   IMPORTANT:

   chatId MUST come directly from Telegram:

       ctx.chat.id

   Correct:

       const registration =
           await resolveRegistrationByToken(token);

       await attachChatId(
           registration,
           ctx.chat.id
       );

   WRONG:

       req.body.telegramChatId

   WRONG:

       frontend supplied chat ID
========================================================= */

const attachChatId =
async (
    registration,
    chatId
) => {

    /* -----------------------------------------------------
       VALIDATE REGISTRATION
    ----------------------------------------------------- */

    if (
        !registration ||
        !registration.id
    ) {

        throw createLinkError(
            "REGISTRATION_REQUIRED",
            "Valid seller registration is required.",
            {
                statusCode: 400,
            }
        );

    }


    /* -----------------------------------------------------
       VALIDATE CHAT ID
    ----------------------------------------------------- */

    const normalizedChatId =
        validateTelegramChatId(
            chatId
        );


    /* -----------------------------------------------------
       FRESH DATABASE READ
    ----------------------------------------------------- */

    const currentRegistration =
        await SellerRegistration.findByPk(
            registration.id
        );


    if (
        !currentRegistration
    ) {

        throw createLinkError(
            "REGISTRATION_NOT_FOUND",
            "Seller registration was not found.",
            {
                statusCode: 404,
            }
        );

    }


    /* -----------------------------------------------------
       REGISTRATION EXPIRY
    ----------------------------------------------------- */

    if (
        currentRegistration.expiresAt
    ) {

        const registrationExpiry =
            new Date(
                currentRegistration.expiresAt
            ).getTime();


        if (
            Number.isFinite(
                registrationExpiry
            ) &&
            registrationExpiry <= Date.now()
        ) {

            await currentRegistration.update({

                telegramLinkToken:
                    null,

                telegramLinkTokenExpiresAt:
                    null,

            });


            throw createLinkError(
                "REGISTRATION_EXPIRED",
                "Seller registration has expired. Please start registration again.",
                {
                    statusCode: 400,
                }
            );

        }

    }


    /* -----------------------------------------------------
       ALREADY LINKED
    ----------------------------------------------------- */

    if (
        currentRegistration.telegramChatId
    ) {

        const existingChatId =
            String(
                currentRegistration.telegramChatId
            ).trim();


        /*
         * Same Telegram account sent /start again.
         */
        if (
            existingChatId ===
            normalizedChatId
        ) {

            return currentRegistration;

        }


        /*
         * Different Telegram account.
         */
        throw createLinkError(
            "TELEGRAM_ALREADY_LINKED",
            "A different Telegram account is already linked to this registration.",
            {
                statusCode: 409,
            }
        );

    }


    /* -----------------------------------------------------
       TOKEN MUST EXIST
    ----------------------------------------------------- */

    const currentToken =
        currentRegistration.telegramLinkToken;


    if (
        !currentToken
    ) {

        throw createLinkError(
            "TELEGRAM_LINK_ALREADY_USED",
            "This Telegram registration link has already been used or is no longer valid.",
            {
                statusCode: 400,
            }
        );

    }


    /* -----------------------------------------------------
       TOKEN EXPIRY
    ----------------------------------------------------- */

    const expiresAt =
        currentRegistration.telegramLinkTokenExpiresAt;


    if (
        !expiresAt
    ) {

        throw createLinkError(
            "TELEGRAM_LINK_EXPIRED",
            "This Telegram registration link has expired.",
            {
                statusCode: 400,
            }
        );

    }


    const expiryTime =
        new Date(
            expiresAt
        ).getTime();


    if (
        !Number.isFinite(
            expiryTime
        ) ||
        expiryTime <= Date.now()
    ) {

        await currentRegistration.update({

            telegramLinkToken:
                null,

            telegramLinkTokenExpiresAt:
                null,

        });


        throw createLinkError(
            "TELEGRAM_LINK_EXPIRED",
            "This Telegram registration link has expired. Please restart registration.",
            {
                statusCode: 400,
            }
        );

    }


    /* -----------------------------------------------------
       OPTIONAL CHAT ID DUPLICATE PROTECTION
    -----------------------------------------------------

       Prevent the same Telegram account from being linked
       to a different pending registration.

       This is intentionally done before the atomic update.
    ----------------------------------------------------- */

    const existingChatRegistration =
        await SellerRegistration.findOne({

            where: {

                telegramChatId:
                    normalizedChatId,

                id: {
                    [Op.ne]:
                        currentRegistration.id,
                },

                /*
                 * IMPORTANT FIX:
                 *
                 * Do NOT let an old, abandoned, or expired
                 * registration permanently block this Telegram
                 * account from ever registering again.
                 *
                 * Only treat it as a real conflict if the other
                 * registration is still "alive":
                 *
                 *   - already verified (a real seller account), OR
                 *   - still pending and not yet expired.
                 */
                [Op.or]: [

                    {
                        verified:
                            true,
                    },

                    {
                        expiresAt: {
                            [Op.gt]:
                                new Date(),
                        },
                    },

                ],

            },

            attributes: [
                "id",
                "telegramChatId",
            ],

            raw: true,

        });


    if (
        existingChatRegistration
    ) {

        throw createLinkError(
            "TELEGRAM_CHAT_ALREADY_LINKED",
            "This Telegram account is already linked to another seller registration.",
            {
                statusCode: 409,
            }
        );

    }


    /* -----------------------------------------------------
       ATOMIC TOKEN CONSUMPTION
    -----------------------------------------------------

       The update succeeds only if:

       1. registration ID matches
       2. token still matches
       3. token has not expired
       4. telegramChatId is still NULL

       Therefore two simultaneous /start requests cannot
       both consume the same token.
    ----------------------------------------------------- */

    const now =
        new Date();


    const [
        affectedRows
    ] =
        await SellerRegistration.update(

            {

                telegramChatId:
                    normalizedChatId,

                /*
                 * Burn one-time token.
                 */
                telegramLinkToken:
                    null,

                telegramLinkTokenExpiresAt:
                    null,

            },

            {

                where: {

                    id:
                        currentRegistration.id,

                    telegramLinkToken:
                        currentToken,

                    telegramLinkTokenExpiresAt: {

                        [Op.gt]:
                            now,

                    },

                    telegramChatId:
                        null,

                },

            }

        );


    /* -----------------------------------------------------
       ATOMIC UPDATE FAILED
    ----------------------------------------------------- */

    if (
        affectedRows !== 1
    ) {

        const latestRegistration =
            await SellerRegistration.findByPk(

                currentRegistration.id,

                {
                    raw:
                        true,
                }

            );


        if (
            latestRegistration &&
            latestRegistration.telegramChatId
        ) {

            const latestChatId =
                String(
                    latestRegistration.telegramChatId
                ).trim();


            if (
                latestChatId ===
                normalizedChatId
            ) {

                return latestRegistration;

            }


            throw createLinkError(
                "TELEGRAM_ALREADY_LINKED",
                "A different Telegram account is already linked to this registration.",
                {
                    statusCode: 409,
                }
            );

        }


        throw createLinkError(
            "TELEGRAM_LINK_ALREADY_USED",
            "This Telegram registration link has already been used or is no longer valid.",
            {
                statusCode: 400,
            }
        );

    }


    /* -----------------------------------------------------
       READ BACK FROM DATABASE
    ----------------------------------------------------- */

    const verifiedRow =
        await SellerRegistration.findByPk(

            currentRegistration.id,

            {
                raw:
                    true,
            }

        );


    /* -----------------------------------------------------
       DATABASE CONFIG DEBUG
    ----------------------------------------------------- */

    const dbConfig =
        SellerRegistration.sequelize?.config ||
        {};


    console.log(
        "=============================================="
    );

    console.log(
        "🔎 TELEGRAM LINK — DB WRITE CHECK"
    );

    console.log(
        "DB host:",
        dbConfig.host ||
        "(unknown)"
    );

    console.log(
        "DB port:",
        dbConfig.port ||
        "(unknown)"
    );

    console.log(
        "DB name:",
        dbConfig.database ||
        "(unknown)"
    );

    console.log(
        "Registration ID:",
        currentRegistration.id
    );

    console.log(
        "telegramChatId written:",
        normalizedChatId
    );

    console.log(
        "telegramChatId read:",
        verifiedRow
            ? verifiedRow.telegramChatId
            : "(ROW NOT FOUND)"
    );

    console.log(
        "=============================================="
    );


    /* -----------------------------------------------------
       WRITE VERIFICATION
    ----------------------------------------------------- */

    if (
        !verifiedRow
    ) {

        throw createLinkError(
            "TELEGRAM_LINK_WRITE_FAILED",
            "Telegram account was linked but the registration could not be read back from the database.",
            {
                statusCode: 500,
            }
        );

    }


    if (
        String(
            verifiedRow.telegramChatId
        ) !== normalizedChatId
    ) {

        throw createLinkError(
            "TELEGRAM_LINK_WRITE_FAILED",
            "Telegram chat ID was not persisted correctly.",
            {
                statusCode: 500,
            }
        );

    }


    /* -----------------------------------------------------
       RETURN FRESH DATABASE ROW
    ----------------------------------------------------- */

    return verifiedRow;

};


/* =========================================================
   CHECK WHETHER TELEGRAM IS LINKED
========================================================= */

const isTelegramLinked =
(
    registration
) => {

    if (
        !registration
    ) {

        return false;

    }

    return Boolean(
        registration.telegramChatId
    );

};


/* =========================================================
   GET TELEGRAM CHAT ID
=========================================================

   Backend use only.

   Do NOT expose this directly to frontend.
========================================================= */

const getTelegramChatId =
(
    registration
) => {

    if (
        !registration ||
        !registration.telegramChatId
    ) {

        return null;

    }

    return String(
        registration.telegramChatId
    ).trim();

};


/* =========================================================
   GET TOKEN EXPIRY
========================================================= */

const getTelegramLinkTokenExpiryMinutes =
() => {

    return TELEGRAM_LINK_TOKEN_EXPIRY_MINUTES;

};


/* =========================================================
   EXPORT
========================================================= */

module.exports = {

    createTelegramLinkForRegistration,

    resolveRegistrationByToken,

    attachChatId,

    isTelegramLinked,

    getTelegramChatId,

    generateTelegramLinkToken,

    getTelegramLinkTokenExpiryMinutes,

};