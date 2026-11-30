"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER AUTH RATE LIMITERS
   FILE: src/middleware/seller/sellerAuthRateLimiters.js
========================================================= */

const { rateLimit, ipKeyGenerator } = require("express-rate-limit");

/* =========================================================
   SHARED HELPERS
   ========================================================= */

function safeIp(req) {
    return ipKeyGenerator(req.ip || "unknown");
}

function readEmail(req) {
    const raw = req.body?.email;
    if (typeof raw !== "string") return "";
    return raw.trim().toLowerCase();
}

function readSellerId(req) {
    const fromReq = req.seller?.id;
    if (
        (typeof fromReq === "number" && Number.isSafeInteger(fromReq) && fromReq > 0) ||
        (typeof fromReq === "string" && fromReq.trim())
    ) return String(fromReq).trim();

    const fromSession = req.session?.sellerLogin?.sellerId;
    if (
        (typeof fromSession === "number" && Number.isSafeInteger(fromSession) && fromSession > 0) ||
        (typeof fromSession === "string" && fromSession.trim())
    ) return String(fromSession).trim();

    const fromBody = req.body?.sellerId;
    if (
        (typeof fromBody === "number" && Number.isSafeInteger(fromBody) && fromBody > 0) ||
        (typeof fromBody === "string" && fromBody.trim())
    ) return String(fromBody).trim();

    return "";
}

function buildHandler({ code, message }) {
    return function rateLimitHandler(req, res /*, next, options */) {
        const resetTime = req.rateLimit?.resetTime;
        let retryAfterSeconds = null;

        if (resetTime instanceof Date) {
            const ms = resetTime.getTime() - Date.now();
            retryAfterSeconds = Math.max(1, Math.ceil(ms / 1000));
        } else if (
            typeof req.rateLimit?.remaining === "number" &&
            typeof req.rateLimit?.limit === "number" &&
            req.rateLimit.limit > 0
        ) {
            retryAfterSeconds = Math.ceil(
                (req.rateLimit.windowMs || 0) / 1000
            ) || null;
        }

        if (retryAfterSeconds !== null) {
            res.set("Retry-After", String(retryAfterSeconds));
        }

        res.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
        res.set("Pragma", "no-cache");

        return res.status(429).json({
            success: false,
            code,
            message,
            ...(retryAfterSeconds !== null
                ? { retry_after_seconds: retryAfterSeconds }
                : {}),
        });
    };
}

const SHARED_VALIDATE = Object.freeze({
    xForwardedForHeader: false,
    keyGeneratorIpFallback: false,
});

const SHARED_OPTIONS = Object.freeze({
    standardHeaders: true,
    legacyHeaders: false,
    validate: SHARED_VALIDATE,
    passOnStoreError: true,
});

/* =========================================================
   LOGIN RATE LIMITER
========================================================= */

const sellerLoginLimiter = rateLimit({
    ...SHARED_OPTIONS,
    windowMs: 15 * 60 * 1000,
    limit: 10,
    // ✅ Legitimate: successful logins shouldn't count.
    skipSuccessfulRequests: true,
    keyGenerator: (req) => {
        const ip = safeIp(req);
        const email = readEmail(req);
        return email ? `${ip}:${email}` : ip;
    },
    handler: buildHandler({
        code: "TOO_MANY_LOGIN_ATTEMPTS",
        message: "Too many login attempts. Please try again later.",
    }),
});

/* =========================================================
   OTP VERIFY RATE LIMITER
========================================================= */

const sellerOtpVerifyLimiter = rateLimit({
    ...SHARED_OPTIONS,
    windowMs: 10 * 60 * 1000,
    limit: 20,
    // ✅ All attempts count — wrong OTP guesses must be penalized.
    skipSuccessfulRequests: false,
    keyGenerator: (req) => {
        const ip = safeIp(req);
        const sellerId = readSellerId(req);
        return sellerId ? `${ip}:seller:${sellerId}` : ip;
    },
    handler: buildHandler({
        code: "TOO_MANY_OTP_ATTEMPTS",
        message: "Too many OTP verification attempts. Please try again later.",
    }),
});

/* =========================================================
   OTP SEND / RESEND RATE LIMITER
   ---------------------------------------------------------
   ✅ FIX: Removed skipSuccessfulRequests.
   
   Previously this limiter counted ONLY failed sends, which
   meant an attacker could spam OTPs to a victim indefinitely
   as long as the delivery succeeded. That's the OPPOSITE of
   what an OTP bombing protection should do.
   
   Now every OTP send counts, and the OTP service's own
   per-account cooldown (OTP_RESEND_SECONDS) provides a
   second layer of protection.
========================================================= */

const sellerOtpSendLimiter = rateLimit({
    ...SHARED_OPTIONS,
    windowMs: 15 * 60 * 1000,
    limit: 8,
    // ✅ FIX: Every request counts.
    skipSuccessfulRequests: false,
    keyGenerator: (req) => {
        const ip = safeIp(req);
        const sellerId = readSellerId(req);
        return sellerId ? `${ip}:seller:${sellerId}` : ip;
    },
    handler: buildHandler({
        code: "TOO_MANY_OTP_REQUESTS",
        message: "Too many OTP requests. Please try again later.",
    }),
});

/* =========================================================
   TELEGRAM LINK STATUS RATE LIMITER
========================================================= */

const sellerTelegramStatusLimiter = rateLimit({
    ...SHARED_OPTIONS,
    windowMs: 60 * 1000,
    limit: 30,
    keyGenerator: (req) => {
        const ip = safeIp(req);
        const sellerId = readSellerId(req);
        return sellerId ? `${ip}:seller:${sellerId}` : ip;
    },
    handler: buildHandler({
        code: "TOO_MANY_TELEGRAM_STATUS_REQUESTS",
        message: "Too many Telegram status requests. Please try again later.",
    }),
});

/* =========================================================
   EXPORT
========================================================= */

module.exports = {
    sellerLoginLimiter,
    sellerOtpVerifyLimiter,
    sellerOtpSendLimiter,
    sellerTelegramStatusLimiter,
};