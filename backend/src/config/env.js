"use strict";

/* =========================================================
   SJR CROWNIA
   ENVIRONMENT CONFIG LOADER
   FILE: src/config/env.js

   Reads .env from the project root regardless of CWD, then
   exposes a normalized object. This module is the SINGLE
   source of truth for env values used by application code.

   NOTE: `src/config/db.js` reads process.env directly because
   it must run BEFORE this module in some flows (e.g. server.js
   requires db.js before models, which require env.js). Both
   read from the same underlying process.env, so they stay
   consistent — but if you ever introduce an env value, put
   it here so callers of env.js can see it.
========================================================= */

const path = require("path");
const dotenv = require("dotenv");

/* Resolve .env from the project root regardless of CWD. */
dotenv.config({ path: path.resolve(__dirname, "..", "..", ".env") });

/* =========================================================
   HELPERS
========================================================= */

const toNumber = (value, fallback) => {
    if (value === undefined || value === null || value === "") return fallback;
    const number = Number(value);
    return Number.isFinite(number) ? number : fallback;
};

const toBoolean = (value, fallback = false) => {
    if (value === undefined || value === null || value === "") return fallback;
    const normalized = String(value).trim().toLowerCase();
    if (normalized === "true") return true;
    if (normalized === "false") return false;
    return fallback;
};

const toString = (value, fallback = "") => {
    if (value === undefined || value === null) return fallback;
    return String(value).trim();
};

const toSecret = (value) => {
    if (value === undefined || value === null) return "";
    return String(value).trim();
};

/* =========================================================
   ENVIRONMENT
========================================================= */

const env = {
    nodeEnv: toString(process.env.NODE_ENV, "development"),
    port: toNumber(process.env.PORT, 5000),
    host: toString(process.env.HOST, "0.0.0.0"),
    frontendUrl: toString(process.env.FRONTEND_URL, "http://localhost:5173"),
    corsExtraOrigins: toString(process.env.CORS_EXTRA_ORIGINS, ""),
    trustProxy: toString(process.env.TRUST_PROXY, ""),

    sessionSecret: toSecret(process.env.SESSION_SECRET),
    jwtSecret: toSecret(process.env.JWT_SECRET),
    jwtExpiresIn: toString(process.env.JWT_EXPIRES_IN, "7d"),

    database: {
        host: toString(process.env.DB_HOST, "localhost"),
        port: toNumber(process.env.DB_PORT, 3306),
        name: toString(process.env.DB_NAME, "sjr_crownia"),
        username: toString(process.env.DB_USER, "root"),
        password: toSecret(process.env.DB_PASSWORD),
        timezone: toString(process.env.DB_TIMEZONE, "+05:30"),
        ssl: toBoolean(process.env.DB_SSL, false),
        logging: toBoolean(process.env.DB_LOGGING, false),
    },

    /* ── Admin tier ── */
    admin: {
        jwtSecret: toSecret(process.env.ADMIN_JWT_SECRET),
        jwtRefreshSecret: toSecret(process.env.ADMIN_JWT_REFRESH_SECRET),
        accessTtl: toString(process.env.ADMIN_ACCESS_TTL, "30m"),
        refreshTtl: toString(process.env.ADMIN_REFRESH_TTL, "7d"),
        refreshRotation: toBoolean(
            process.env.ADMIN_REFRESH_ROTATION,
            true
        ),
        maxFailedAttempts: toNumber(
            process.env.ADMIN_MAX_FAILED_ATTEMPTS,
            8
        ),
        lockDurationMs: toNumber(
            process.env.ADMIN_LOCK_DURATION_MS,
            900000
        ),
        seedEmail: toString(
            process.env.ADMIN_SEED_EMAIL,
            "admin@sjr-crownia.local"
        ),
        seedPassword: toSecret(process.env.ADMIN_SEED_PASSWORD),
    },

    /* ── Moderator tier ── */
    moderator: {
        jwtSecret: toSecret(process.env.MODERATOR_JWT_SECRET),
        jwtRefreshSecret: toSecret(process.env.MODERATOR_JWT_REFRESH_SECRET),
        accessTtl: toString(process.env.MODERATOR_ACCESS_TTL, "30m"),
        refreshTtl: toString(process.env.MODERATOR_REFRESH_TTL, "7d"),
        refreshRotation: toBoolean(
            process.env.MODERATOR_REFRESH_ROTATION,
            true
        ),
        maxFailedAttempts: toNumber(
            process.env.MODERATOR_MAX_FAILED_ATTEMPTS,
            8
        ),
        lockDurationMs: toNumber(
            process.env.MODERATOR_LOCK_DURATION_MS,
            900000
        ),
        seedEmail: toString(
            process.env.MODERATOR_SEED_EMAIL,
            "moderator@sjr-crownia.local"
        ),
        seedPassword: toSecret(process.env.MODERATOR_SEED_PASSWORD),
    },

    /* ── Super-admin tier ── */
    superAdmin: {
        jwtSecret: toSecret(process.env.SUPER_ADMIN_JWT_SECRET),
        jwtRefreshSecret: toSecret(process.env.SUPER_ADMIN_JWT_REFRESH_SECRET),
        accessTtl: toString(process.env.SUPER_ADMIN_ACCESS_TTL, "15m"),
        refreshTtl: toString(process.env.SUPER_ADMIN_REFRESH_TTL, "3d"),
        refreshRotation: toBoolean(
            process.env.SUPER_ADMIN_REFRESH_ROTATION,
            true
        ),
        maxFailedAttempts: toNumber(
            process.env.SUPER_ADMIN_MAX_FAILED_ATTEMPTS,
            5
        ),
        lockDurationMs: toNumber(
            process.env.SUPER_ADMIN_LOCK_DURATION_MS,
            1800000
        ),
        seedEmail: toString(
            process.env.SUPER_ADMIN_SEED_EMAIL,
            "superadmin@sjr-crownia.local"
        ),
        seedPassword: toSecret(process.env.SUPER_ADMIN_SEED_PASSWORD),
        mfaEncryptionKey: toSecret(process.env.MFA_ENCRYPTION_KEY),
        recoveryKeyBcryptRounds: toNumber(
            process.env.RECOVERY_KEY_BCRYPT_ROUNDS,
            12
        ),
    },

    /* ── Bcrypt (shared) ── */
    bcryptRounds: toNumber(process.env.BCRYPT_ROUNDS, 12),

    /* ── OTP ── */
    otp: {
        expiryMinutes: toNumber(process.env.OTP_EXPIRY_MINUTES, 10),
        maxAttempts: toNumber(process.env.OTP_MAX_ATTEMPTS, 5),
        resendSeconds: toNumber(process.env.OTP_RESEND_SECONDS, 60),
        lockMinutes: toNumber(process.env.OTP_LOCK_MINUTES, 5),
        length: toNumber(process.env.OTP_LENGTH, 6),
    },

    /* ── Mail ── */
    mail: {
        service: toString(process.env.SMTP_SERVICE, "gmail"),
        host: toString(process.env.SMTP_HOST, "smtp.gmail.com"),
        port: toNumber(process.env.SMTP_PORT, 587),
        secure: toBoolean(process.env.SMTP_SECURE, false),
        username: toString(process.env.SMTP_USER, ""),
        password: toSecret(process.env.SMTP_PASS),
        from: toString(
            process.env.SMTP_FROM,
            toString(process.env.SMTP_USER, "")
        ),
        fromName: toString(process.env.SMTP_FROM_NAME, "SJR CROWNIA"),
    },

    /* ── Telegram ── */
    telegram: {
        botToken: toString(process.env.TELEGRAM_BOT_TOKEN, ""),
        chatId: toString(process.env.TELEGRAM_CHAT_ID, ""),
        polling: toBoolean(process.env.TELEGRAM_POLLING, false),
        requestTimeout: toNumber(process.env.TELEGRAM_REQUEST_TIMEOUT, 30000),
    },
};

/* =========================================================
   VALIDATION
========================================================= */

const isProd = env.nodeEnv === "production";

const validateEnv = () => {
    const errors = [];
    const warnings = [];

    if (!Number.isInteger(env.port) || env.port <= 0 || env.port > 65535) {
        errors.push("PORT must be a valid number between 1 and 65535.");
    }
    if (!env.frontendUrl) {
        errors.push("FRONTEND_URL is required.");
    }
    if (!env.database.name) {
        errors.push("DB_NAME is required.");
    }
    if (!env.database.username) {
        errors.push("DB_USER is required.");
    }
    if (
        !Number.isInteger(env.database.port) ||
        env.database.port <= 0 ||
        env.database.port > 65535
    ) {
        errors.push("DB_PORT must be a valid number between 1 and 65535.");
    }

    /* Production-only hardening. */
    if (isProd) {
        if (!env.sessionSecret || env.sessionSecret.length < 32) {
            errors.push(
                "SESSION_SECRET must be at least 32 characters in production."
            );
        }
        if (!env.jwtSecret || env.jwtSecret.length < 32) {
            errors.push(
                "JWT_SECRET must be at least 32 characters in production."
            );
        }
        if (!env.database.password) {
            errors.push("DB_PASSWORD is required in production.");
        }
        if (!env.admin.jwtSecret || env.admin.jwtSecret.length < 16) {
            errors.push(
                "ADMIN_JWT_SECRET must be at least 16 characters in production."
            );
        }
        if (!env.moderator.jwtSecret || env.moderator.jwtSecret.length < 16) {
            errors.push(
                "MODERATOR_JWT_SECRET must be at least 16 characters in production."
            );
        }
        if (
            !env.superAdmin.jwtSecret ||
            env.superAdmin.jwtSecret.length < 32
        ) {
            errors.push(
                "SUPER_ADMIN_JWT_SECRET must be at least 32 characters in production."
            );
        }
        if (
            !env.superAdmin.mfaEncryptionKey ||
            env.superAdmin.mfaEncryptionKey.length !== 64
        ) {
            errors.push(
                "MFA_ENCRYPTION_KEY must be exactly 64 hex chars (32 bytes) in production."
            );
        }
    }

    /* Fallback warnings in dev. */
    if (!isProd) {
        if (!env.sessionSecret) {
            warnings.push("SESSION_SECRET is missing — using fallback (dev only).");
        }
        if (!env.jwtSecret) {
            warnings.push("JWT_SECRET is missing — using fallback (dev only).");
        }
        if (!env.admin.jwtSecret) {
            warnings.push(
                "ADMIN_JWT_SECRET is missing — falls back to JWT_SECRET (dev only)."
            );
        }
        if (!env.moderator.jwtSecret) {
            warnings.push(
                "MODERATOR_JWT_SECRET is missing — falls back to JWT_SECRET (dev only)."
            );
        }
        if (!env.superAdmin.jwtSecret) {
            warnings.push(
                "SUPER_ADMIN_JWT_SECRET is missing — falls back to JWT_SECRET (dev only)."
            );
        }
    }

    if (warnings.length > 0) {
        console.log("\n⚠️ SJR CROWNIA CONFIGURATION WARNINGS");
        warnings.forEach((w) => console.log(`   • ${w}`));
        console.log("");
    }

    if (errors.length > 0) {
        throw new Error(
            [
                "",
                "❌ SJR CROWNIA ENVIRONMENT CONFIGURATION ERROR",
                "",
                ...errors.map((e) => `• ${e}`),
            ].join("\n")
        );
    }
};

validateEnv();
module.exports = env;