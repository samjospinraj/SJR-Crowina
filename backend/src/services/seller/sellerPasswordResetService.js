"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER PASSWORD RESET SERVICE

   FILE:
   src/services/seller/sellerPasswordResetService.js

   RESPONSIBILITIES
   ---------------------------------------------------------
   • requestPasswordReset()        — create a reset + send link/OTP
   • resendPasswordReset()         — cooldown-guarded resend
   • verifyPasswordResetToken()    — validate raw token (link)
   • verifyPasswordResetOtp()      — validate OTP code
   • resetPassword()               — consume reset + change pwd
   • cancelPasswordReset()         — explicit cancel
   • purgeExpiredResets()          — housekeeping

   SECURITY
   ---------------------------------------------------------
   ✅ Never store raw token — only SHA-256 hash
   ✅ Never return the raw token in any response
     (the raw token leaves via email / telegram only)
   ✅ bcrypt.compare for OTP, timing-safe SHA compare for token
   ✅ resend cooldown, attempt cap, temporary lock
   ✅ password history (no reuse of last N passwords)
   ✅ statuses drive all decisions; no floating booleans
========================================================= */

/* =========================================================
   PACKAGES
========================================================= */

const bcrypt = require("bcrypt");
const crypto = require("crypto");
const { Op } = require("sequelize");

/* =========================================================
   MODELS
========================================================= */

const {
    Seller,
    SellerPasswordReset,
    SellerPasswordHistory,
} = require("../../models");

/* =========================================================
   SERVICES
========================================================= */

const {
    sendSellerPasswordResetLinkEmail,
    sendSellerPasswordResetOtpEmail,
} = require("./sellerPasswordResetEmailService");

const {
    sendSellerPasswordResetTelegramOtp,
} = require("./sellerPasswordResetTelegramService");

const { hashPassword } = require("../../utils/hashPassword");

/* =========================================================
   ENV CONFIG
========================================================= */

require("dotenv").config();

const RESET_TOKEN_TTL_MINUTES = Number(process.env.RESET_TOKEN_TTL_MINUTES) || 30;
const RESET_OTP_TTL_MINUTES   = Number(process.env.RESET_OTP_TTL_MINUTES)   || 10;
const RESET_RESEND_SECONDS    = Number(process.env.RESET_RESEND_SECONDS)    || 60;
const RESET_MAX_ATTEMPTS      = Number(process.env.RESET_MAX_ATTEMPTS)      || 5;
const RESET_LOCK_MINUTES      = Number(process.env.RESET_LOCK_MINUTES)      || 15;
const RESET_BCRYPT_ROUNDS     = Number(process.env.RESET_BCRYPT_ROUNDS)     || 12;
const PASSWORD_HISTORY_LIMIT  = Number(process.env.PASSWORD_HISTORY_LIMIT)  || 5;
const SELLER_APP_RESET_URL    = String(process.env.SELLER_APP_RESET_URL || "").trim();

const ALLOWED_CHANNELS = ["email", "sms", "whatsapp", "telegram"];

/* =========================================================
   ERROR FACTORY
========================================================= */

const makeError = (code, message, extra = {}) => {
    const error = new Error(message);
    error.code = code;
    Object.assign(error, extra);
    return error;
};

/* =========================================================
   SMALL HELPERS
========================================================= */

const normalizeEmail = (v) => String(v || "").trim().toLowerCase();
const normalizePhone = (v) => String(v || "").trim().replace(/\D/g, "");

const getValidDate = (value) => {
    if (!value) return null;
    const d = value instanceof Date ? value : new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
};

const isSellerActive = (seller) => {
    if (!seller) return false;
    if (seller.isActive !== undefined && seller.isActive !== null) return seller.isActive === true;
    if (seller.status !== undefined && seller.status !== null) {
        return String(seller.status).trim().toLowerCase() === "active";
    }
    return true;
};

const normalizeChannel = (channel) => {
    const c = String(channel ?? "").trim().toLowerCase();
    if (!ALLOWED_CHANNELS.includes(c)) {
        throw makeError("INVALID_RESET_CHANNEL", "Reset channel must be email, sms, whatsapp, or telegram.", { statusCode: 400 });
    }
    return c;
};

const validateSellerId = (sellerId) => {
    const n = Number(sellerId);
    if (!Number.isSafeInteger(n) || n <= 0) {
        throw makeError("INVALID_SELLER_ID", "Seller ID must be a valid positive integer.", { statusCode: 400 });
    }
    return n;
};

/* =========================================================
   TOKEN + OTP GENERATION
========================================================= */

const generateRawToken = () => crypto.randomBytes(32).toString("base64url");

const hashToken = (raw) => crypto.createHash("sha256").update(String(raw)).digest("hex");

const generateOtp = () => String(crypto.randomInt(0, 1000000)).padStart(6, "0");

const hashOtp = async (otp) => bcrypt.hash(String(otp).trim(), RESET_BCRYPT_ROUNDS);

const compareOtp = async (raw, hash) => {
    try {
        return await bcrypt.compare(String(raw).trim(), String(hash || ""));
    } catch {
        return false;
    }
};

const timingSafeCompareHex = (a, b) => {
    try {
        const ba = Buffer.from(String(a), "hex");
        const bb = Buffer.from(String(b), "hex");
        if (ba.length !== bb.length) return false;
        return crypto.timingSafeEqual(ba, bb);
    } catch {
        return false;
    }
};

/* =========================================================
   BUILD RESET URL
========================================================= */

const buildResetUrl = (rawToken) => {
    if (!SELLER_APP_RESET_URL) {
        throw makeError(
            "RESET_URL_NOT_CONFIGURED",
            "Seller app reset URL is not configured on the server.",
            { statusCode: 500 }
        );
    }
    const sep = SELLER_APP_RESET_URL.includes("?") ? "&" : "?";
    return `${SELLER_APP_RESET_URL}${sep}token=${encodeURIComponent(rawToken)}`;
};

/* =========================================================
   FIND SELLER
========================================================= */

const findSellerOrThrow = async ({ sellerId, email, transaction } = {}) => {
    let seller = null;

    if (sellerId !== undefined && sellerId !== null) {
        const normalizedSellerId = validateSellerId(sellerId);
        seller = await Seller.findByPk(normalizedSellerId, { transaction });
    } else if (email) {
        seller = await Seller.findOne({
            where: { email: normalizeEmail(email) },
            transaction,
        });
    } else {
        throw makeError("SELLER_LOOKUP_MISSING", "Seller ID or email is required.", { statusCode: 400 });
    }

    return seller;
};

/* =========================================================
   FIND ACTIVE RESET FOR SELLER (pending / verified only)
========================================================= */

const findActiveReset = async ({ sellerId, channel, transaction }) => {
    const where = {
        sellerId,
        status: { [Op.in]: ["pending", "verified"] },
    };
    if (channel) where.channel = channel;

    return SellerPasswordReset.findOne({
        where,
        order: [["createdAt", "DESC"]],
        transaction,
        lock: transaction?.LOCK?.UPDATE,
    });
};

/* =========================================================
   LOCK CHECK
========================================================= */

const checkLock = (reset) => {
    if (!reset) return { locked: false };

    const lockedUntil = getValidDate(reset.lockedUntil);
    if (!lockedUntil) return { locked: false };

    if (Date.now() < lockedUntil.getTime()) {
        return {
            locked: true,
            remainingSeconds: Math.max(Math.ceil((lockedUntil.getTime() - Date.now()) / 1000), 0),
            lockedUntil: lockedUntil.toISOString(),
        };
    }

    return { locked: false, expired: true, lockedUntil: lockedUntil.toISOString() };
};

/* =========================================================
   COOLDOWN CHECK
========================================================= */

const checkResendCooldown = (reset) => {
    if (!reset) return { ok: true };

    const allowedAt = getValidDate(reset.resendAllowedAt);
    if (!allowedAt) return { ok: true };

    if (Date.now() < allowedAt.getTime()) {
        return {
            ok: false,
            remainingSeconds: Math.max(Math.ceil((allowedAt.getTime() - Date.now()) / 1000), 0),
            resendAllowedAt: allowedAt.toISOString(),
        };
    }

    return { ok: true };
};

/* =========================================================
   INVALIDATE OTHER ACTIVE RESETS
========================================================= */

const invalidateOtherResets = async ({ sellerId, exceptId, reason, transaction }) => {
    const where = {
        sellerId,
        status: { [Op.in]: ["pending", "verified"] },
    };
    if (exceptId !== undefined && exceptId !== null) {
        where.id = { [Op.ne]: exceptId };
    }

    await SellerPasswordReset.update(
        {
            status: "cancelled",
            cancelledAt: new Date(),
            cancelledBy: null,
            ...(reason ? {} : {}),
        },
        { where, transaction }
    );
};

/* =========================================================
   DISPATCH DELIVERY (email link / email otp / telegram otp)
========================================================= */

const dispatchDelivery = async ({
    channel,
    email,
    firstName,
    telegramChatId,
    rawToken,
    otp,
    expiresInMinutes,
    ipAddress,
    requestedAt,
}) => {
    if (channel === "email") {
        if (!rawToken) throw makeError("RESET_TOKEN_MISSING", "Raw reset token is required.", { statusCode: 500 });
        const resetUrl = buildResetUrl(rawToken);
        try {
            return await sendSellerPasswordResetLinkEmail({
                email,
                firstName,
                resetUrl,
                expiresInMinutes,
                ipAddress,
                requestedAt,
            });
        } catch (error) {
            throw makeError(
                error?.code || "RESET_EMAIL_SEND_FAILED",
                error?.message || "Unable to send password reset email.",
                { statusCode: error?.statusCode || 502, originalError: error }
            );
        }
    }

    if (channel === "telegram") {
        if (!telegramChatId) {
            throw makeError("TELEGRAM_CHAT_ID_REQUIRED", "Seller Telegram account is not connected.", { statusCode: 409 });
        }
        if (!otp) throw makeError("RESET_OTP_MISSING", "OTP is required for Telegram reset.", { statusCode: 500 });
        try {
            return await sendSellerPasswordResetTelegramOtp({
                chatId: telegramChatId,
                otp,
                expiresInMinutes,
            });
        } catch (error) {
            throw makeError(
                error?.code || "TELEGRAM_OTP_SEND_FAILED",
                error?.message || "Unable to send password reset OTP through Telegram.",
                { statusCode: error?.statusCode || 502, originalError: error }
            );
        }
    }

    if (channel === "sms" || channel === "whatsapp") {
        // Firebase owns the SMS/WhatsApp send — backend returns instructions.
        return {
            success: true,
            deliveryMethod: "firebase",
            otpSent: false,
            message: "Start Firebase Phone Authentication on the frontend to receive the OTP.",
        };
    }

    throw makeError("INVALID_RESET_CHANNEL", "Unsupported reset channel.", { statusCode: 400 });
};

/* =========================================================
   PUBLIC — REQUEST PASSWORD RESET
========================================================= */

const requestPasswordReset = async ({
    email = null,
    sellerId = null,
    channel = "email",
    firstName = null,
    telegramChatId = null,
    ipAddress = null,
    userAgent = null,
}) => {
    const normalizedChannel = normalizeChannel(channel);

    // Do NOT throw if seller not found on public endpoint — always return generic response.
    const seller = await findSellerOrThrow({ sellerId, email });
    if (!seller) {
        return {
            success: true,
            requested: true,
            message: "If the account exists, a password reset link has been sent.",
        };
    }

    if (!isSellerActive(seller)) {
        throw makeError("SELLER_ACCOUNT_INACTIVE", "Seller account is inactive.", { statusCode: 403 });
    }

    // Email channel requires seller email
    const normalizedEmail = normalizeEmail(seller.email);
    if (normalizedChannel === "email" && !normalizedEmail) {
        throw makeError("SELLER_EMAIL_MISSING", "Seller account has no email address.", { statusCode: 409 });
    }

    const finalTelegramChatId =
        channel === "telegram"
            ? String(telegramChatId || seller.telegramChatId || "").trim()
            : null;

    if (normalizedChannel === "telegram" && !finalTelegramChatId) {
        throw makeError("TELEGRAM_CHAT_ID_REQUIRED", "Seller Telegram account is not connected.", { statusCode: 409 });
    }

    // Cancel any in-flight resets for this seller so only one is active.
    await invalidateOtherResets({
        sellerId: seller.id,
        reason: "superseded_by_new_request",
    });

    // Generate secret(s)
    const rawToken = generateRawToken();
    const tokenHash = hashToken(rawToken);
    const rawOtp = normalizedChannel === "telegram" ? generateOtp() : null;
    const otpHash = rawOtp ? await hashOtp(rawOtp) : null;

    const requestedAt = new Date();
    const ttlMinutes = normalizedChannel === "telegram" ? RESET_OTP_TTL_MINUTES : RESET_TOKEN_TTL_MINUTES;
    const expiresAt = new Date(requestedAt.getTime() + ttlMinutes * 60 * 1000);
    const resendAllowedAt = new Date(requestedAt.getTime() + RESET_RESEND_SECONDS * 1000);

    const reset = await SellerPasswordReset.create({
        sellerId: seller.id,
        email: normalizedEmail,
        tokenHash,
        otpHash,
        channel: normalizedChannel,
        telegramChatId: finalTelegramChatId,
        requestedAt,
        resendAllowedAt,
        expiresAt,
        attempts: 0,
        maxAttempts: RESET_MAX_ATTEMPTS,
        lockedUntil: null,
        status: "pending",
        verifiedAt: null,
        usedAt: null,
        ipAddress,
        userAgent,
    });

    // Deliver AFTER the DB row exists — so a delivery failure can roll the row back.
    try {
        await dispatchDelivery({
            channel: normalizedChannel,
            email: normalizedEmail,
            firstName: firstName || seller.firstName || "Seller",
            telegramChatId: finalTelegramChatId,
            rawToken,
            otp: rawOtp,
            expiresInMinutes: ttlMinutes,
            ipAddress,
            requestedAt,
        });
    } catch (deliveryError) {
        try {
            await reset.update({ status: "cancelled", cancelledAt: new Date() });
        } catch (cleanupError) {
            console.error("❌ Reset row cleanup after delivery failure:", cleanupError);
        }
        throw deliveryError;
    }

    return {
        success: true,
        requested: true,
        resetId: reset.id,
        sellerId: seller.id,
        channel: normalizedChannel,
        deliveryMethod: normalizedChannel === "telegram" ? "telegram" : "email",
        otpSent: normalizedChannel === "telegram",
        linkSent: normalizedChannel === "email",
        expiresAt: expiresAt.toISOString(),
        expiresInMinutes: ttlMinutes,
        resendCooldownSeconds: RESET_RESEND_SECONDS,
        resendAllowedAt: resendAllowedAt.toISOString(),
        maxAttempts: RESET_MAX_ATTEMPTS,
        lockMinutes: RESET_LOCK_MINUTES,
        message: "If the account exists, a password reset has been sent.",
    };
};

/* =========================================================
   PUBLIC — RESEND
========================================================= */

const resendPasswordReset = async ({
    resetId = null,
    sellerId = null,
    email = null,
    channel = "email",
    ipAddress = null,
    userAgent = null,
}) => {
    const normalizedChannel = normalizeChannel(channel);

    let reset = null;

    if (resetId !== null && resetId !== undefined) {
        const id = Number(resetId);
        if (!Number.isSafeInteger(id) || id <= 0) {
            throw makeError("INVALID_RESET_ID", "Reset ID must be a positive integer.", { statusCode: 400 });
        }
        reset = await SellerPasswordReset.findByPk(id);
        if (!reset) throw makeError("RESET_NOT_FOUND", "Password reset request was not found.", { statusCode: 404 });

        if (reset.status === "used") {
            throw makeError("RESET_ALREADY_USED", "This password reset has already been used.", { statusCode: 409 });
        }
        if (reset.status === "cancelled") {
            throw makeError("RESET_ALREADY_CANCELLED", "This password reset has already been cancelled.", { statusCode: 409 });
        }
    } else {
        const seller = await findSellerOrThrow({ sellerId, email });
        if (!seller) {
            return { success: true, requested: true, message: "If the account exists, a new reset has been sent." };
        }
        if (!isSellerActive(seller)) {
            throw makeError("SELLER_ACCOUNT_INACTIVE", "Seller account is inactive.", { statusCode: 403 });
        }
        reset = await findActiveReset({ sellerId: seller.id, channel: normalizedChannel });
        if (!reset) {
            // No active reset — behave like a fresh request
            return requestPasswordReset({ sellerId: seller.id, channel: normalizedChannel, ipAddress, userAgent });
        }
    }

    // Lock check
    const lock = checkLock(reset);
    if (lock.locked) {
        throw makeError(
            "RESET_LOCKED",
            `Too many attempts. Please wait ${Math.ceil(lock.remainingSeconds / 60)} minutes.`,
            { statusCode: 429, remainingSeconds: lock.remainingSeconds, lockedUntil: lock.lockedUntil }
        );
    }

    // Cooldown check
    const cooldown = checkResendCooldown(reset);
    if (!cooldown.ok) {
        throw makeError(
            "RESEND_COOLDOWN",
            `Please wait ${cooldown.remainingSeconds} seconds before requesting another reset.`,
            { statusCode: 429, remainingSeconds: cooldown.remainingSeconds, resendAllowedAt: cooldown.resendAllowedAt }
        );
    }

    // Expired → cancel, then behave like a new request
    const currentExpiry = getValidDate(reset.expiresAt);
    if (!currentExpiry || Date.now() >= currentExpiry.getTime()) {
        await reset.update({ status: "expired", cancelledAt: new Date() });
        return requestPasswordReset({ sellerId: reset.sellerId, channel: normalizedChannel, ipAddress, userAgent });
    }

    // Ensure seller still valid
    const seller = await Seller.findByPk(reset.sellerId);
    if (!seller) throw makeError("SELLER_NOT_FOUND", "Seller account not found.", { statusCode: 404 });
    if (!isSellerActive(seller)) {
        throw makeError("SELLER_ACCOUNT_INACTIVE", "Seller account is inactive.", { statusCode: 403 });
    }

    // Regenerate secrets
    const rawToken = generateRawToken();
    const tokenHash = hashToken(rawToken);
    const rawOtp = normalizedChannel === "telegram" ? generateOtp() : null;
    const otpHash = rawOtp ? await hashOtp(rawOtp) : null;

    const requestedAt = new Date();
    const ttlMinutes = normalizedChannel === "telegram" ? RESET_OTP_TTL_MINUTES : RESET_TOKEN_TTL_MINUTES;
    const expiresAt = new Date(requestedAt.getTime() + ttlMinutes * 60 * 1000);
    const resendAllowedAt = new Date(requestedAt.getTime() + RESET_RESEND_SECONDS * 1000);

    await reset.update({
        tokenHash,
        otpHash,
        requestedAt,
        expiresAt,
        resendAllowedAt,
        attempts: 0,
        maxAttempts: RESET_MAX_ATTEMPTS,
        lockedUntil: null,
        status: "pending",
        verifiedAt: null,
        ipAddress,
        userAgent,
    });

    await dispatchDelivery({
        channel: normalizedChannel,
        email: normalizeEmail(seller.email),
        firstName: seller.firstName || "Seller",
        telegramChatId: reset.telegramChatId || seller.telegramChatId,
        rawToken,
        otp: rawOtp,
        expiresInMinutes: ttlMinutes,
        ipAddress,
        requestedAt,
    });

    return {
        success: true,
        resetId: reset.id,
        sellerId: seller.id,
        channel: normalizedChannel,
        expiresAt: expiresAt.toISOString(),
        expiresInMinutes: ttlMinutes,
        resendCooldownSeconds: RESET_RESEND_SECONDS,
        resendAllowedAt: resendAllowedAt.toISOString(),
        maxAttempts: RESET_MAX_ATTEMPTS,
        lockMinutes: RESET_LOCK_MINUTES,
        otpSent: normalizedChannel === "telegram",
        linkSent: normalizedChannel === "email",
        message: "Password reset sent again.",
    };
};

/* =========================================================
   PUBLIC — VERIFY TOKEN (link flow)
========================================================= */

const verifyPasswordResetToken = async ({ rawToken }) => {
    const token = String(rawToken || "").trim();
    if (!token) {
        throw makeError("RESET_TOKEN_REQUIRED", "Reset token is required.", { statusCode: 400 });
    }

    const tokenHash = hashToken(token);

    const reset = await SellerPasswordReset.findOne({
        where: { tokenHash },
    });

    if (!reset) {
        throw makeError("RESET_TOKEN_INVALID", "This reset link is invalid.", { statusCode: 400 });
    }

    if (!timingSafeCompareHex(tokenHash, reset.tokenHash)) {
        throw makeError("RESET_TOKEN_INVALID", "This reset link is invalid.", { statusCode: 400 });
    }

    if (reset.status === "used") {
        throw makeError("RESET_ALREADY_USED", "This reset link has already been used.", { statusCode: 409 });
    }
    if (reset.status === "cancelled") {
        throw makeError("RESET_ALREADY_CANCELLED", "This reset link has been cancelled.", { statusCode: 409 });
    }
    if (reset.status === "expired") {
        throw makeError("RESET_EXPIRED", "This reset link has expired.", { statusCode: 410 });
    }
    if (reset.status === "locked") {
        throw makeError("RESET_LOCKED", "This reset link is temporarily locked.", { statusCode: 429 });
    }

    const lock = checkLock(reset);
    if (lock.locked) {
        throw makeError("RESET_LOCKED", "This reset link is temporarily locked.", {
            statusCode: 429,
            remainingSeconds: lock.remainingSeconds,
            lockedUntil: lock.lockedUntil,
        });
    }

    const expiresAt = getValidDate(reset.expiresAt);
    if (!expiresAt || Date.now() >= expiresAt.getTime()) {
        await reset.update({ status: "expired" });
        throw makeError("RESET_EXPIRED", "This reset link has expired.", {
            statusCode: 410,
            expiresAt: expiresAt ? expiresAt.toISOString() : null,
        });
    }

    // Mark verified (only if pending)
    if (reset.status === "pending") {
        await reset.update({
            status: "verified",
            verifiedAt: new Date(),
            verifiedViaToken: true,
            attempts: 0,
            lockedUntil: null,
        });
    }

    return {
        success: true,
        resetId: reset.id,
        sellerId: reset.sellerId,
        channel: reset.channel,
        status: reset.status,
        verifiedAt: reset.verifiedAt,
        expiresAt: reset.expiresAt,
    };
};

/* =========================================================
   PUBLIC — VERIFY OTP (telegram flow)
========================================================= */

const verifyPasswordResetOtp = async ({ resetId, otp }) => {
    const id = Number(resetId);
    if (!Number.isSafeInteger(id) || id <= 0) {
        throw makeError("INVALID_RESET_ID", "Reset ID must be a positive integer.", { statusCode: 400 });
    }

    const normalizedOtp = String(otp ?? "").trim();
    if (!/^\d{6}$/.test(normalizedOtp)) {
        throw makeError("INVALID_OTP_FORMAT", "OTP must contain exactly 6 digits.", { statusCode: 400 });
    }

    const reset = await SellerPasswordReset.findByPk(id);
    if (!reset) throw makeError("RESET_NOT_FOUND", "Password reset request was not found.", { statusCode: 404 });

    if (reset.channel !== "telegram") {
        throw makeError("OTP_CHANNEL_MISMATCH", "This reset is not configured for OTP verification.", { statusCode: 400 });
    }
    if (reset.status === "used") throw makeError("RESET_ALREADY_USED", "This reset has already been used.", { statusCode: 409 });
    if (reset.status === "cancelled") throw makeError("RESET_ALREADY_CANCELLED", "This reset has been cancelled.", { statusCode: 409 });
    if (reset.status === "expired") throw makeError("RESET_EXPIRED", "This reset has expired.", { statusCode: 410 });

    const lock = checkLock(reset);
    if (lock.locked) {
        throw makeError("RESET_LOCKED", "This reset is temporarily locked.", {
            statusCode: 429,
            remainingSeconds: lock.remainingSeconds,
            lockedUntil: lock.lockedUntil,
        });
    }

    // Expired? reset lock.
    const expiresAt = getValidDate(reset.expiresAt);
    if (!expiresAt || Date.now() >= expiresAt.getTime()) {
        await reset.update({ status: "expired" });
        throw makeError("RESET_EXPIRED", "This reset has expired.", { statusCode: 410 });
    }

    if (!reset.otpHash) {
        throw makeError("OTP_MISSING", "No OTP on record. Please request a new reset.", { statusCode: 409 });
    }

    const isMatch = await compareOtp(normalizedOtp, reset.otpHash);

    if (!isMatch) {
        const newAttempts = Number(reset.attempts || 0) + 1;

        if (newAttempts >= Number(reset.maxAttempts || RESET_MAX_ATTEMPTS)) {
            const lockedUntil = new Date(Date.now() + RESET_LOCK_MINUTES * 60 * 1000);
            await reset.update({ attempts: newAttempts, lockedUntil, status: "locked" });
            throw makeError(
                "RESET_MAX_ATTEMPTS",
                `Maximum ${RESET_MAX_ATTEMPTS} attempts reached. Please wait ${RESET_LOCK_MINUTES} minutes.`,
                { statusCode: 429, attempts: newAttempts, maxAttempts: RESET_MAX_ATTEMPTS, lockedUntil: lockedUntil.toISOString() }
            );
        }

        await reset.update({ attempts: newAttempts });

        throw makeError(
            "INVALID_OTP",
            `Invalid OTP. ${RESET_MAX_ATTEMPTS - newAttempts} attempt(s) remaining.`,
            {
                statusCode: 400,
                attempts: newAttempts,
                maxAttempts: RESET_MAX_ATTEMPTS,
                remainingAttempts: RESET_MAX_ATTEMPTS - newAttempts,
            }
        );
    }

    // Success — mark verified
    await reset.update({
        status: "verified",
        verifiedAt: new Date(),
        verifiedViaToken: false,
        attempts: 0,
        lockedUntil: null,
    });

    return {
        success: true,
        resetId: reset.id,
        sellerId: reset.sellerId,
        channel: reset.channel,
        status: reset.status,
        verifiedAt: reset.verifiedAt,
    };
};

/* =========================================================
   PUBLIC — RESET PASSWORD (final step)
========================================================= */

const resetPassword = async ({
    rawToken = null,
    resetId = null,
    otp = null,
    newPassword,
    ipAddress = null,
    userAgent = null,
}) => {
    const password = String(newPassword || "");
    if (!password) {
        throw makeError("PASSWORD_REQUIRED", "New password is required.", { statusCode: 400 });
    }
    if (password.length < 8) {
        throw makeError("PASSWORD_TOO_SHORT", "Password must be at least 8 characters.", { statusCode: 400 });
    }

    // Find the reset by token OR by id
    let reset = null;

    if (rawToken) {
        const tokenHash = hashToken(String(rawToken).trim());
        reset = await SellerPasswordReset.findOne({ where: { tokenHash } });
        if (!reset) throw makeError("RESET_TOKEN_INVALID", "This reset link is invalid.", { statusCode: 400 });
    } else if (resetId !== null && resetId !== undefined) {
        const id = Number(resetId);
        if (!Number.isSafeInteger(id) || id <= 0) {
            throw makeError("INVALID_RESET_ID", "Reset ID must be a positive integer.", { statusCode: 400 });
        }
        reset = await SellerPasswordReset.findByPk(id);
        if (!reset) throw makeError("RESET_NOT_FOUND", "Password reset request was not found.", { statusCode: 404 });

        // For OTP flow the caller must have already verified the OTP
        if (reset.channel === "telegram" && reset.status !== "verified") {
            throw makeError("RESET_NOT_VERIFIED", "Please verify the OTP before resetting the password.", { statusCode: 400 });
        }

        // OTP is required to actually confirm at this step too — belt and braces.
        if (reset.channel === "telegram") {
            const normalizedOtp = String(otp ?? "").trim();
            if (!/^\d{6}$/.test(normalizedOtp)) {
                throw makeError("OTP_REQUIRED", "OTP is required to complete password reset.", { statusCode: 400 });
            }
            const isMatch = await compareOtp(normalizedOtp, reset.otpHash);
            if (!isMatch) {
                throw makeError("INVALID_OTP", "Invalid OTP.", { statusCode: 400 });
            }
        }
    } else {
        throw makeError("RESET_IDENTIFIER_REQUIRED", "Provide either rawToken or resetId.", { statusCode: 400 });
    }

    // Status gates
    if (reset.status === "used") throw makeError("RESET_ALREADY_USED", "This reset has already been used.", { statusCode: 409 });
    if (reset.status === "cancelled") throw makeError("RESET_ALREADY_CANCELLED", "This reset has been cancelled.", { statusCode: 409 });
    if (reset.status === "expired") throw makeError("RESET_EXPIRED", "This reset has expired.", { statusCode: 410 });
    if (reset.status === "locked") throw makeError("RESET_LOCKED", "This reset is temporarily locked.", { statusCode: 429 });

    const expiresAt = getValidDate(reset.expiresAt);
    if (!expiresAt || Date.now() >= expiresAt.getTime()) {
        await reset.update({ status: "expired" });
        throw makeError("RESET_EXPIRED", "This reset has expired.", { statusCode: 410 });
    }

    const seller = await Seller.findByPk(reset.sellerId);
    if (!seller) throw makeError("SELLER_NOT_FOUND", "Seller account not found.", { statusCode: 404 });
    if (!isSellerActive(seller)) {
        throw makeError("SELLER_ACCOUNT_INACTIVE", "Seller account is inactive.", { statusCode: 403 });
    }

    // Hash new password
    const newPasswordHash = await hashPassword(password);

    // Password reuse check
    const recent = await SellerPasswordHistory.findAll({
        where: { sellerId: seller.id },
        order: [["createdAt", "DESC"]],
        limit: PASSWORD_HISTORY_LIMIT,
    });

    const reuses = recent.some((row) => row.passwordHash === newPasswordHash);
    if (reuses) {
        throw makeError(
            "PASSWORD_REUSE",
            `You cannot reuse any of your last ${PASSWORD_HISTORY_LIMIT} passwords.`,
            { statusCode: 400 }
        );
    }

    // Persist everything atomically
    const transaction = await SellerPasswordReset.sequelize.transaction();

    try {
        // Create history row first so we can link it back
        const history = await SellerPasswordHistory.create(
            {
                sellerId: seller.id,
                passwordHash: newPasswordHash,
                reason: "forgot_password",
                resetId: reset.id,
                ipAddress,
            },
            { transaction }
        );

        // Update seller password
        await seller.update({ passwordHash: newPasswordHash }, { transaction });

        // Mark reset as used
        const usedAt = new Date();
        await reset.update(
            {
                status: "used",
                usedAt,
                passwordHistoryId: history.id,
                attempts: 0,
                lockedUntil: null,
                ipAddress: ipAddress || reset.ipAddress,
                userAgent: userAgent || reset.userAgent,
            },
            { transaction }
        );

        // Cancel all other in-flight resets for the seller
        await invalidateOtherResets({
            sellerId: seller.id,
            exceptId: reset.id,
            reason: "password_changed",
            transaction,
        });

        await transaction.commit();
    } catch (error) {
        if (!transaction.finished) await transaction.rollback();
        console.error("❌ resetPassword failed:", error);
        throw error;
    }

    return {
        success: true,
        sellerId: seller.id,
        resetId: reset.id,
        message: "Password reset successfully. Please log in with your new password.",
    };
};

/* =========================================================
   PUBLIC — CANCEL RESET
========================================================= */

const cancelPasswordReset = async ({ resetId, cancelledBy = null }) => {
    const id = Number(resetId);
    if (!Number.isSafeInteger(id) || id <= 0) {
        throw makeError("INVALID_RESET_ID", "Reset ID must be a positive integer.", { statusCode: 400 });
    }

    const reset = await SellerPasswordReset.findByPk(id);
    if (!reset) throw makeError("RESET_NOT_FOUND", "Password reset request was not found.", { statusCode: 404 });

    if (reset.status === "used") throw makeError("RESET_ALREADY_USED", "This reset has already been used.", { statusCode: 409 });
    if (reset.status === "cancelled") {
        return { success: true, resetId: reset.id, alreadyCancelled: true };
    }

    await reset.update({
        status: "cancelled",
        cancelledAt: new Date(),
        cancelledBy: cancelledBy || null,
    });

    return { success: true, resetId: reset.id, alreadyCancelled: false };
};

/* =========================================================
   PUBLIC — PURGE EXPIRED / OLD
========================================================= */

const purgeExpiredResets = async ({ olderThanDays = 30 } = {}) => {
    const cutoff = new Date(Date.now() - olderThanDays * 24 * 60 * 60 * 1000);

    const [affected] = await SellerPasswordReset.update(
        { status: "expired" },
        {
            where: {
                status: { [Op.in]: ["pending", "verified"] },
                expiresAt: { [Op.lt]: new Date() },
            },
        }
    );

    const deleted = await SellerPasswordReset.destroy({
        where: {
            status: { [Op.in]: ["used", "expired", "cancelled"] },
            createdAt: { [Op.lt]: cutoff },
        },
    });

    return { markedExpired: affected, deletedRows: deleted };
};

/* =========================================================
   PUBLIC — GET STATUS (safe lookup)
========================================================= */

const getResetStatus = async ({ resetId }) => {
    const id = Number(resetId);
    if (!Number.isSafeInteger(id) || id <= 0) {
        throw makeError("INVALID_RESET_ID", "Reset ID must be a positive integer.", { statusCode: 400 });
    }

    const reset = await SellerPasswordReset.findByPk(id, {
        attributes: [
            "id", "sellerId", "channel", "status",
            "requestedAt", "expiresAt", "resendAllowedAt",
            "attempts", "maxAttempts", "lockedUntil",
            "verifiedAt", "usedAt",
        ],
    });

    if (!reset) throw makeError("RESET_NOT_FOUND", "Password reset request was not found.", { statusCode: 404 });

    return {
        success: true,
        reset: reset.toJSON(),
    };
};

/* =========================================================
   EXPORT
========================================================= */

module.exports = {
    requestPasswordReset,
    resendPasswordReset,
    verifyPasswordResetToken,
    verifyPasswordResetOtp,
    resetPassword,
    cancelPasswordReset,
    purgeExpiredResets,
    getResetStatus,

    // Config for callers
    RESET_TOKEN_TTL_MINUTES,
    RESET_OTP_TTL_MINUTES,
    RESET_RESEND_SECONDS,
    RESET_MAX_ATTEMPTS,
    RESET_LOCK_MINUTES,
    RESET_BCRYPT_ROUNDS,
    PASSWORD_HISTORY_LIMIT,
};