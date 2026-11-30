"use strict";

/* =========================================================
   SJR CROWNIA — MFA BOOTSTRAP
   FILE: src/bootstrap/mfa.js

   Wires the superAdminAuthService's TOTP verifier.
   MUST run before `initializeSocketIO()` — or at minimum
   before the first `/super-admin/auth/login` request.
========================================================= */

const crypto = require("crypto");
const superAdminAuthService = require("../services/super_admin/superAdminAuthService");

/* ── STEP 1: Load the encryption key ── */
const MFA_KEY_HEX = String(process.env.MFA_ENCRYPTION_KEY || "").trim();
if (MFA_KEY_HEX.length !== 64) {
    throw new Error(
        "[MFA_BOOTSTRAP] MFA_ENCRYPTION_KEY must be exactly 64 hex chars (32 bytes). " +
        `Got ${MFA_KEY_HEX.length} chars.`
    );
}
const MFA_KEY = Buffer.from(MFA_KEY_HEX, "hex");

/* ── STEP 2: AES-256-GCM decrypt ── */
function decryptMfaSecret(ciphertextB64) {
    if (typeof ciphertextB64 !== "string" || ciphertextB64.length === 0) {
        throw new Error("[MFA_BOOTSTRAP] Empty MFA ciphertext.");
    }
    const raw = Buffer.from(ciphertextB64, "base64");
    /* Layout: [12-byte IV][16-byte auth tag][ciphertext] */
    if (raw.length < 12 + 16 + 1) {
        throw new Error("[MFA_BOOTSTRAP] MFA ciphertext is malformed.");
    }
    const iv = raw.subarray(0, 12);
    const tag = raw.subarray(12, 28);
    const body = raw.subarray(28);
    const decipher = crypto.createDecipheriv("aes-256-gcm", MFA_KEY, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(body), decipher.final()]).toString("utf8");
}

/* ── STEP 3: TOTP verification ── */
let verifyTotp;
try {
    // If you have `otplib` installed:
    const { authenticator } = require("otplib");
    verifyTotp = async (secret, code) => {
        try {
            return authenticator.verify({ token: String(code), secret: String(secret) });
        } catch {
            return false;
        }
    };
} catch {
    // Fallback: a minimal RFC 6238 TOTP implementation (SHA-1, 30s, 6 digits).
    // In production, install `otplib` and remove this fallback.
    const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
    const decodeBase32 = (str) => {
        const clean = String(str).toUpperCase().replace(/[^A-Z2-7]/g, "");
        let bits = 0, value = 0;
        const out = [];
        for (const ch of clean) {
            const idx = BASE32.indexOf(ch);
            if (idx < 0) continue;
            value = (value << 5) | idx;
            bits += 5;
            if (bits >= 8) {
                bits -= 8;
                out.push((value >>> bits) & 0xff);
            }
        }
        return Buffer.from(out);
    };
    const hotp = (key, counter) => {
        const buf = Buffer.alloc(8);
        buf.writeUInt32BE(Math.floor(counter / 2 ** 32), 0);
        buf.writeUInt32BE(counter >>> 0, 4);
        const h = crypto.createHmac("sha1", key).update(buf).digest();
        const offset = h[h.length - 1] & 0x0f;
        const bin =
            ((h[offset] & 0x7f) << 24) |
            ((h[offset + 1] & 0xff) << 16) |
            ((h[offset + 2] & 0xff) << 8) |
            (h[offset + 3] & 0xff);
        return String(bin % 1_000_000).padStart(6, "0");
    };
    verifyTotp = async (secret, code) => {
        const key = decodeBase32(secret);
        if (key.length === 0) return false;
        const now = Math.floor(Date.now() / 1000);
        const counter = Math.floor(now / 30);
        for (const drift of [-1, 0, 1]) {
            if (hotp(key, counter + drift) === String(code)) return true;
        }
        return false;
    };
}

/* ── STEP 4: Register with the service ── */
superAdminAuthService.setTotpVerifier({
    verifyTotp,
    decryptMfaSecret,
});

console.log("✅ [MFA_BOOTSTRAP] TOTP verifier registered.");

module.exports = { verifyTotp, decryptMfaSecret };