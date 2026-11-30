"use strict";

/* =========================================================
   SJR CROWNIA
   TELEGRAM PIPELINE DIAGNOSTIC
   
   FILE: src/scripts/diagnoseTelegram.js
   
   Run with: node src/scripts/diagnoseTelegram.js
   
   This tests every layer of the Telegram flow in isolation
   and prints exactly where it fails.
========================================================= */

require("dotenv").config();

const telegramConfig = require("../config/telegram");
const { sequelize, SellerRegistration, SellerOtp } = require("../models");
const { resolveRegistrationByToken, attachChatId } = require("../services/seller/sellerTelegramLinkService");

const log = (...args) => console.log(...args);
const logSection = (title) => {
    console.log("\n══════════════════════════════════════════════════════");
    console.log(title);
    console.log("══════════════════════════════════════════════════════");
};

async function diagnose() {
    logSection("1. ENVIRONMENT");

    const token = String(process.env.TELEGRAM_BOT_TOKEN || "").trim();
    log("TELEGRAM_BOT_TOKEN:", token ? `${token.slice(0, 10)}...` : "❌ MISSING");
    log("Token format valid:", /^\d+:[A-Za-z0-9_-]+$/.test(token) ? "✅" : "❌");
    log("Bot ID prefix:", token.split(":")[0] || "N/A");

    logSection("2. SEQUELIZE CONNECTION");

    try {
        await sequelize.authenticate();
        log("✅ Database connected");

        const [dbInfo] = await sequelize.query("SELECT DATABASE() AS db");
        log("Connected database:", dbInfo[0].db);
    } catch (err) {
        log("❌ Database connection failed:", err.message);
        return;
    }

    logSection("3. TELEGRAM BOT INSTANCE");

    const bot = telegramConfig.getTelegramBot ? telegramConfig.getTelegramBot() : null;
    log("Bot instance:", bot ? "✅ Created" : "❌ Not created");

    if (!bot) {
        log("Cannot proceed without bot instance.");
        return;
    }

    logSection("4. TELEGRAM API CONNECTION");

    try {
        const me = await bot.api.getMe();
        log("✅ Bot connected");
        log("  Username:", me.username ? `@${me.username}` : "(none)");
        log("  Name:", me.first_name || "(none)");
        log("  Can join groups:", me.can_join_groups);
        log("  Can read all group messages:", me.can_read_all_group_messages);
    } catch (err) {
        log("❌ Bot API failed:", err.message);
        return;
    }

    logSection("5. WEBHOOK STATUS");

    try {
        const info = await bot.getWebHookInfo();
        log("Webhook URL:", info.url || "(none — polling is OK)");
        log("Pending updates:", info.pending_update_count || 0);
        log("Last error:", info.last_error_message || "(none)");

        if (info.url) {
            log("\n⚠️  WEBHOOK IS SET! This steals /start messages from polling.");
            log("   Fix: bot.deleteWebHook()");
        }
    } catch (err) {
        log("❌ Could not check webhook:", err.message);
    }

    logSection("6. PENDING UPDATES QUEUE");

    try {
        // getUpdates with -1 offset returns pending queue without consuming
        const updates = await bot.getUpdates({ offset: -1, limit: 5 });
        log("Pending updates in queue:", updates.length);

        if (updates.length > 0) {
            log("\n⚠️  There are unprocessed updates. This usually means:");
            log("   • Polling is NOT running");
            log("   • Or a webhook is set and consuming them");

            updates.forEach((u, i) => {
                log(`  Update ${i + 1}:`, {
                    update_id: u.update_id,
                    has_message: Boolean(u.message),
                    text: u.message?.text || null,
                });
            });
        } else {
            log("✅ No pending updates — polling is consuming them");
        }
    } catch (err) {
        log("❌ Could not check updates:", err.message);
    }

    logSection("7. REGISTRATIONS IN DATABASE");

    try {
        const regs = await SellerRegistration.findAll({
            attributes: [
                "id",
                "email",
                "verificationMethod",
                "telegramChatId",
                "telegramLinkToken",
                "telegramLinkTokenExpiresAt",
                "verified",
                "expiresAt",
            ],
            order: [["createdAt", "DESC"]],
            limit: 5,
            raw: true,
        });

        log(`Found ${regs.length} recent registration(s):`);

        for (const reg of regs) {
            log(`\n  ─── Registration #${reg.id} ───`);
            log("  Email:", reg.email);
            log("  Method:", reg.verificationMethod);
            log("  Verified:", reg.verified ? "YES" : "NO");
            log("  telegramChatId:", reg.telegramChatId || "(empty)");
            log("  telegramLinkToken:", reg.telegramLinkToken || "(empty)");

            const tokenExpiry = reg.telegramLinkTokenExpiresAt
                ? new Date(reg.telegramLinkTokenExpiresAt).getTime()
                : NaN;

            if (Number.isFinite(tokenExpiry)) {
                const remaining = Math.floor((tokenExpiry - Date.now()) / 1000);
                log("  Token expiry:", new Date(tokenExpiry).toISOString());
                log("  Token remaining:", remaining > 0 ? `${remaining}s` : "EXPIRED");
            }

            const regExpiry = reg.expiresAt
                ? new Date(reg.expiresAt).getTime()
                : NaN;

            if (Number.isFinite(regExpiry)) {
                const remaining = Math.floor((regExpiry - Date.now()) / 1000);
                log("  Registration expiry:", new Date(regExpiry).toISOString());
                log("  Registration remaining:", remaining > 0 ? `${remaining}s` : "EXPIRED");
            }

            // If this registration has a token but no chat ID, test the resolution
            if (reg.telegramLinkToken && !reg.telegramChatId) {
                log("  ▶ Testing resolveRegistrationByToken()...");

                try {
                    const resolved = await resolveRegistrationByToken(reg.telegramLinkToken);
                    log("  ✅ resolveRegistrationByToken() SUCCEEDED");
                    log("     Resolved registration ID:", resolved.id);
                } catch (err) {
                    log("  ❌ resolveRegistrationByToken() FAILED:");
                    log("     Code:", err.code || "(none)");
                    log("     Message:", err.message);
                }
            }

            // If this registration is linked, check its OTPs
            if (reg.telegramChatId) {
                const otps = await SellerOtp.findAll({
                    where: { registrationId: reg.id },
                    order: [["createdAt", "DESC"]],
                    raw: true,
                });

                log(`  OTPs created: ${otps.length}`);
                for (const otp of otps.slice(0, 3)) {
                    log(`    • OTP #${otp.id}:`, {
                        method: otp.verificationMethod,
                        sentAt: otp.sentAt,
                        expiresAt: otp.expiresAt,
                        verified: otp.verified,
                    });
                }
            }
        }
    } catch (err) {
        log("❌ Could not query registrations:", err.message);
    }

    logSection("8. RECENT RAW UPDATES (last 10, non-consuming)");

    try {
        const updates = await bot.getUpdates({ limit: 10 });
        log(`Fetched ${updates.length} update(s):`);

        for (const u of updates) {
            log(`\n  Update ${u.update_id}:`);
            log("  Keys:", Object.keys(u).join(", "));

            if (u.message) {
                log("  text:", JSON.stringify(u.message.text));
                log("  chat.id:", u.message.chat?.id);
                log("  chat.type:", u.message.chat?.type);
                log("  from.username:", u.message.from?.username);
            }
        }
    } catch (err) {
        log("❌ Could not fetch updates:", err.message);
        log("   (This might mean the webhook is set — polling can't fetch)");
    }

    logSection("DIAGNOSTIC COMPLETE");
    log("\n📋 Summary of what to check:");
    log("  1. Is the webhook URL empty? If not → deleteWebHook()");
    log("  2. Are there pending updates? If yes → polling is dead");
    log("  3. Is there a registration with a token but no chatId?");
    log("     → User never pressed START with that token");
    log("  4. Is resolveRegistrationByToken() failing?");
    log("     → Token expired or was already consumed");
}

diagnose()
    .then(() => {
        console.log("\n✅ Diagnostic finished.\n");
        process.exit(0);
    })
    .catch((err) => {
        console.error("\n❌ Diagnostic crashed:", err);
        process.exit(1);
    });