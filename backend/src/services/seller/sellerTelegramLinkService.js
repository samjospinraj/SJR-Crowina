"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER TELEGRAM LINK SERVICE

   FILE:
   src/services/seller/sellerTelegramLinkService.js

   RESPONSIBILITY
   ---------------------------------------------------------
   • Generate secure Telegram deep-link tokens
   • Create Telegram deep links for registration
   • Resolve registrations from `/start <token>` payloads
   • Attach the chat ID to the registration (ATOMIC)
   • NOT send OTP — the bot handler calls
     sendTelegramOtpForLinkedRegistration() after linking.

   SEPARATION OF CONCERNS
   ---------------------------------------------------------
   This file must NEVER generate or send OTPs.
   That is the sole responsibility of:
     src/services/seller/sellerOtpService.js
     → sendTelegramOtpForLinkedRegistration()
   ========================================================= */

const crypto = require("crypto");
const { Op } = require("sequelize");
const { SellerRegistration } = require("../../models");
const { createSellerTelegramLink } = require("./sellerTelegramService");

/* =========================================================
   CONFIGURATION
   ========================================================= */

const parsedExpiryMinutes = Number(process.env.TELEGRAM_LINK_TOKEN_EXPIRY_MINUTES);
const TELEGRAM_LINK_TOKEN_EXPIRY_MINUTES =
    Number.isFinite(parsedExpiryMinutes) && parsedExpiryMinutes > 0
        ? Math.floor(parsedExpiryMinutes)
        : 10;

const TELEGRAM_MAX_PAYLOAD_LENGTH = 64;

/* =========================================================
   ERROR FACTORY
   ========================================================= */

const createLinkError = (code, message, extra = {}) => {
    const error = new Error(message);
    error.code = code;
    Object.assign(error, extra);
    return error;
};

/* =========================================================
   VALIDATORS
   ========================================================= */

const validateRegistrationId = (registrationId) => {
    if (registrationId === undefined || registrationId === null) {
        throw createLinkError("REGISTRATION_ID_REQUIRED", "Registration ID is required.", { statusCode: 400 });
    }
    const normalizedId = String(registrationId).trim();
    if (!normalizedId) {
        throw createLinkError("REGISTRATION_ID_REQUIRED", "Registration ID is required.", { statusCode: 400 });
    }
    if (!/^[1-9][0-9]*$/.test(normalizedId)) {
        throw createLinkError("INVALID_REGISTRATION_ID", "Invalid registration ID.", { statusCode: 400 });
    }
    return normalizedId;
};

const validateTelegramChatId = (chatId) => {
    if (chatId === undefined || chatId === null) {
        throw createLinkError("TELEGRAM_CHAT_ID_REQUIRED", "Telegram chat ID is required.", { statusCode: 400 });
    }
    const normalizedChatId = String(chatId).trim();
    if (!normalizedChatId) {
        throw createLinkError("TELEGRAM_CHAT_ID_REQUIRED", "Telegram chat ID is required.", { statusCode: 400 });
    }
    if (!/^-?[0-9]+$/.test(normalizedChatId)) {
        throw createLinkError("INVALID_TELEGRAM_CHAT_ID", "Invalid Telegram chat ID.", { statusCode: 400 });
    }
    return normalizedChatId;
};

const validateTelegramLinkToken = (token) => {
    const normalizedToken = String(token || "").trim();
    if (!normalizedToken) {
        throw createLinkError("TELEGRAM_LINK_TOKEN_REQUIRED", "Telegram link token is required.", { statusCode: 400 });
    }
    if (normalizedToken.length > TELEGRAM_MAX_PAYLOAD_LENGTH) {
        throw createLinkError("TELEGRAM_LINK_TOKEN_INVALID", "Invalid Telegram link token.", { statusCode: 400 });
    }
    if (!/^[A-Za-z0-9_-]+$/.test(normalizedToken)) {
        throw createLinkError("TELEGRAM_LINK_TOKEN_INVALID", "Invalid Telegram link token.", { statusCode: 400 });
    }
    return normalizedToken;
};

/* =========================================================
   TOKEN GENERATOR
   ========================================================= */

const generateTelegramLinkToken = () => {
    const token = crypto.randomBytes(32).toString("base64url");
    if (!token || token.length > TELEGRAM_MAX_PAYLOAD_LENGTH) {
        throw createLinkError("TELEGRAM_TOKEN_GENERATION_FAILED", "Unable to generate a valid Telegram link token.", { statusCode: 500 });
    }
    return token;
};

/* =========================================================
   CREATE TELEGRAM LINK FOR REGISTRATION
   ========================================================= */

const createTelegramLinkForRegistration = async (registrationId) => {
    const normalizedRegistrationId = validateRegistrationId(registrationId);
    const registration = await SellerRegistration.findByPk(normalizedRegistrationId);

    if (!registration) {
        throw createLinkError("REGISTRATION_NOT_FOUND", "Seller registration was not found.", { statusCode: 404 });
    }

    /* Check registration expiry */
    if (registration.expiresAt) {
        const registrationExpiry = new Date(registration.expiresAt).getTime();
        if (Number.isFinite(registrationExpiry) && registrationExpiry <= Date.now()) {
            await registration.update({ telegramLinkToken: null, telegramLinkTokenExpiresAt: null, telegramChatId: null });
            throw createLinkError("REGISTRATION_EXPIRED", "Seller registration has expired. Please start registration again.", { statusCode: 400 });
        }
    }

    /* Already linked */
    if (registration.telegramChatId) {
        return {
            success: true,
            alreadyLinked: true,
            registrationId: registration.id,
            telegramChatId: String(registration.telegramChatId),
            telegramLink: null,
            botUsername: null,
            expiresAt: null,
            expiresInMinutes: TELEGRAM_LINK_TOKEN_EXPIRY_MINUTES,
        };
    }

    /* Reuse existing token if still valid */
    const existingToken = registration.telegramLinkToken;
    const existingExpiresAt = registration.telegramLinkTokenExpiresAt;
    const existingExpiryTime = existingExpiresAt ? new Date(existingExpiresAt).getTime() : NaN;
    const existingTokenIsValid = Boolean(existingToken) && Number.isFinite(existingExpiryTime) && existingExpiryTime > Date.now();

    let token;
    let expiresAt;

    if (existingTokenIsValid) {
        token = String(existingToken).trim();
        expiresAt = new Date(existingExpiryTime);
        if (token.length > TELEGRAM_MAX_PAYLOAD_LENGTH) {
            token = null;
            expiresAt = null;
        }
    }

    if (!token) {
        token = generateTelegramLinkToken();
        expiresAt = new Date(Date.now() + TELEGRAM_LINK_TOKEN_EXPIRY_MINUTES * 60 * 1000);
        await registration.update({ telegramLinkToken: token, telegramLinkTokenExpiresAt: expiresAt, telegramChatId: null });
        console.log("\n🆕 TELEGRAM LINK TOKEN CREATED");
        console.log("Registration ID:", registration.id);
        console.log("Token:", token);
        console.log("Expires At:", expiresAt.toISOString(), "\n");
    }

    let telegramResult;
    try {
        telegramResult = await createSellerTelegramLink({ token });
    } catch (error) {
        console.error("❌ Telegram deep-link creation failed:", error);
        throw createLinkError("TELEGRAM_LINK_CREATION_FAILED", "Unable to create Telegram registration link.", { statusCode: 502, cause: error });
    }

    if (!telegramResult || !telegramResult.telegramLink) {
        throw createLinkError("TELEGRAM_LINK_CREATION_FAILED", "Unable to create Telegram registration link.", { statusCode: 502 });
    }

    return {
        success: true,
        alreadyLinked: false,
        registrationId: registration.id,
        telegramLink: telegramResult.telegramLink,
        botUsername: telegramResult.botUsername || null,
        expiresAt,
        expiresInMinutes: TELEGRAM_LINK_TOKEN_EXPIRY_MINUTES,
        tokenLength: token.length,
    };
};

/* =========================================================
   RESOLVE REGISTRATION BY TELEGRAM TOKEN
   ========================================================= */

const resolveRegistrationByToken = async (token) => {
    const normalizedToken = validateTelegramLinkToken(token);

    const registration = await SellerRegistration.findOne({
        where: { telegramLinkToken: normalizedToken },
    });

    if (!registration) {
        console.error("❌ TELEGRAM LINK TOKEN NOT FOUND:", normalizedToken);
        throw createLinkError("TELEGRAM_LINK_INVALID", "This Telegram link is invalid or has already been used.", { statusCode: 400 });
    }

    if (registration.expiresAt) {
        const registrationExpiry = new Date(registration.expiresAt).getTime();
        if (Number.isFinite(registrationExpiry) && registrationExpiry <= Date.now()) {
            await registration.update({ telegramLinkToken: null, telegramLinkTokenExpiresAt: null });
            throw createLinkError("REGISTRATION_EXPIRED", "Seller registration has expired. Please start registration again.", { statusCode: 400 });
        }
    }

    const expiresAt = registration.telegramLinkTokenExpiresAt;
    if (!expiresAt) {
        await registration.update({ telegramLinkToken: null });
        throw createLinkError("TELEGRAM_LINK_EXPIRED", "This Telegram link has expired. Please restart registration.", { statusCode: 400 });
    }

    const expiryTime = new Date(expiresAt).getTime();
    if (!Number.isFinite(expiryTime)) {
        await registration.update({ telegramLinkToken: null, telegramLinkTokenExpiresAt: null });
        throw createLinkError("TELEGRAM_LINK_EXPIRED", "This Telegram link is invalid. Please restart registration.", { statusCode: 400 });
    }

    if (expiryTime <= Date.now()) {
        await registration.update({ telegramLinkToken: null, telegramLinkTokenExpiresAt: null });
        throw createLinkError("TELEGRAM_LINK_EXPIRED", "This Telegram link has expired. Please restart registration.", { statusCode: 400 });
    }

    if (registration.telegramChatId) {
        throw createLinkError("TELEGRAM_LINK_ALREADY_USED", "This Telegram registration link has already been used.", { statusCode: 400 });
    }

    return registration;
};

/* =========================================================
   ATTACH TELEGRAM CHAT ID
   ---------------------------------------------------------
   ✅ FIX: This function ONLY saves the chat ID. It does
   NOT generate or send an OTP. The bot handler MUST call
   sendTelegramOtpForLinkedRegistration() afterwards.

   If we tried to send OTP here, we'd generate an OTP that
   is never stored in SellerOtp, and verifySellerOtp would
   always fail with OTP_NOT_FOUND.

   The whole operation is atomic — either the chat ID is
   saved (and no other registration can claim it), or
   nothing changes.
========================================================= */

const attachChatId = async (registration, chatId) => {
    if (!registration || !registration.id) {
        throw createLinkError("REGISTRATION_REQUIRED", "Valid seller registration is required.", { statusCode: 400 });
    }

    const normalizedChatId = validateTelegramChatId(chatId);

    const transaction = await SellerRegistration.sequelize.transaction();

    try {
        const currentRegistration = await SellerRegistration.findByPk(registration.id, { transaction });
        if (!currentRegistration) {
            throw createLinkError("REGISTRATION_NOT_FOUND", "Seller registration was not found.", { statusCode: 404 });
        }

        /* Expiry check */
        if (currentRegistration.expiresAt) {
            const registrationExpiry = new Date(currentRegistration.expiresAt).getTime();
            if (Number.isFinite(registrationExpiry) && registrationExpiry <= Date.now()) {
                await currentRegistration.update({ telegramLinkToken: null, telegramLinkTokenExpiresAt: null }, { transaction });
                throw createLinkError("REGISTRATION_EXPIRED", "Seller registration has expired.", { statusCode: 400 });
            }
        }

        /* Already linked to same chat — idempotent no-op */
        if (currentRegistration.telegramChatId) {
            const existingChatId = String(currentRegistration.telegramChatId).trim();
            if (existingChatId === normalizedChatId) {
                await transaction.commit();
                return currentRegistration;
            }
            throw createLinkError("TELEGRAM_ALREADY_LINKED", "A different Telegram account is already linked to this registration.", { statusCode: 409 });
        }

        /* Token still present? */
        const currentToken = currentRegistration.telegramLinkToken;
        if (!currentToken) {
            throw createLinkError("TELEGRAM_LINK_ALREADY_USED", "This Telegram registration link has already been used.", { statusCode: 400 });
        }

        const expiresAt = currentRegistration.telegramLinkTokenExpiresAt;
        if (!expiresAt) {
            throw createLinkError("TELEGRAM_LINK_EXPIRED", "This Telegram registration link has expired.", { statusCode: 400 });
        }

        const expiryTime = new Date(expiresAt).getTime();
        if (!Number.isFinite(expiryTime) || expiryTime <= Date.now()) {
            await currentRegistration.update({ telegramLinkToken: null, telegramLinkTokenExpiresAt: null }, { transaction });
            throw createLinkError("TELEGRAM_LINK_EXPIRED", "This Telegram registration link has expired.", { statusCode: 400 });
        }

        /* Chat ID collision with another live registration */
        const existingChatRegistration = await SellerRegistration.findOne({
            where: {
                telegramChatId: normalizedChatId,
                id: { [Op.ne]: currentRegistration.id },
                [Op.or]: [
                    { verified: true },
                    { expiresAt: { [Op.gt]: new Date() } },
                ],
            },
            attributes: ["id", "telegramChatId"],
            raw: true,
            transaction,
        });

        if (existingChatRegistration) {
            throw createLinkError("TELEGRAM_CHAT_ALREADY_LINKED", "This Telegram account is already linked to another seller registration.", { statusCode: 409 });
        }

        /* Atomic token consumption + chat ID persistence */
        const now = new Date();
        const [affectedRows] = await SellerRegistration.update(
            {
                telegramChatId: normalizedChatId,
                telegramLinkToken: null,
                telegramLinkTokenExpiresAt: null,
            },
            {
                where: {
                    id: currentRegistration.id,
                    telegramLinkToken: currentToken,
                    telegramLinkTokenExpiresAt: { [Op.gt]: now },
                    telegramChatId: null,
                },
                transaction,
            }
        );

        if (affectedRows !== 1) {
            await transaction.rollback();
            throw createLinkError("TELEGRAM_LINK_ALREADY_USED", "This Telegram registration link has already been used.", { statusCode: 400 });
        }

        /* Read-back verification */
        const verifiedRow = await SellerRegistration.findByPk(currentRegistration.id, { raw: true, transaction });

        if (!verifiedRow || String(verifiedRow.telegramChatId) !== normalizedChatId) {
            await transaction.rollback();
            throw createLinkError("TELEGRAM_LINK_WRITE_FAILED", "Telegram chat ID was not persisted correctly.", { statusCode: 500 });
        }

        await transaction.commit();

        /* ✅ FIX: NO OTP generation here. Return the fresh row. */
        return verifiedRow;

    } catch (error) {
        if (!transaction.finished) await transaction.rollback();
        throw error;
    }
};

/* =========================================================
   CHECK WHETHER TELEGRAM IS LINKED
   ========================================================= */

const isTelegramLinked = (registration) => Boolean(registration && registration.telegramChatId);

/* =========================================================
   GET TELEGRAM CHAT ID
   ========================================================= */

const getTelegramChatId = (registration) => {
    if (!registration || !registration.telegramChatId) return null;
    return String(registration.telegramChatId).trim();
};

/* =========================================================
   GET TOKEN EXPIRY
   ========================================================= */

const getTelegramLinkTokenExpiryMinutes = () => TELEGRAM_LINK_TOKEN_EXPIRY_MINUTES;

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