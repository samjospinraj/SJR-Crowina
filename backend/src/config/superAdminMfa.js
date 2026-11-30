// src/config/superAdminMfa.js
"use strict";

/* =========================================================
   SJR CROWNIA
   SUPER ADMIN MFA — TOTP VERIFIER + AT-REST ENCRYPTION
   FILE: src/config/superAdminMfa.js

   FIXES IN THIS REVISION (round 5)
   ---------------------------------------------------------
   • 🔴 FIX: `verifyTotp()` no longer dispatches on
     `authenticator.verify.length`. Function arity is
     unreliable on wrapped/bundled builds and breaks silently
     on exotic otplib distributions. We now read
     `otplib/package.json`'s `version` at load and dispatch
     on major version (v12 positional vs v13+ object),
     falling back to `.length` only when the version cannot
     be determined.
   • 🔴 FIX: `_detectOtplibApi()` now returns a richer object
     `{ otplibVersion, hasCheck, hasVerify, verifyArity,
     preferred }` instead of a misleading `"check-positional"`
     string. Kept `_detectOtplibApiString()` for backward
     compatibility.
   • 🔴 FIX: `_resetKeyCache()` now zero-fills the cached key
     Buffer before dropping it, so test runs and hot-reload
     don't leave the material live in memory.
   • ✅ NOTE: `encryptMfaSecret()`'s minimum encoded length is
     exactly `MIN_CIPHERTEXT_B64 = 60` for the smallest valid
     plaintext (16-char base32 → 45-byte buffer → 60-char
     base64). The `< MIN` check is therefore correct at the
     boundary — commented inline so future changes don't
     break the invariant.
   • ✅ NOTE: `generateSecret(n)` documents that v12 ignores
     the argument and always yields a 160-bit secret, while
     v13 honours `n` bytes. Both are 160-bit when n = 20, so
     the output length matches across versions in practice.
   • 🆕 ADDED: `buildAad()` now validates non-null
     superAdminId as a UUID v4 to prevent AAD collision
     across unrelated records (e.g. 1 vs "1" vs [1]).
   • 🆕 ADDED: `encryptMfaSecret()` / `decryptMfaSecret()`
     reject AAD values that are not null or a UUID v4.
   • 🆕 ADDED: `verifyTotp()` catch block now checks
     otplib's own error names/codes instead of a loose
     regex, so a transport error mentioning "window" is no
     longer swallowed as "invalid token".
   • 🆕 ADDED: `_resetConfigured()` also resets otplib's
     global `authenticator.options`, so tests that set bad
     options cannot leak across suites.
   • 🆕 ADDED: `configureSuperAdminMfa()` validates that
     `superAdminAuthService.setTotpVerifier` exists before
     calling it, with a clear error code.
   • 🆕 ADDED: `_buildAad` exported for unit tests.
   • 🆕 ADDED: `assertKeyInvariants()` sanity check at
     configure-time — confirms MIN/MAX ciphertext bounds
     agree with the model's 32–512 byte limits.
   • ✅ NOTE: Known limitation — the AES key is not
     versioned in the ciphertext header. Rotating
     SUPER_ADMIN_MFA_KEY invalidates every stored
     ciphertext. A future format can add a key-id byte at
     position 1 (bumping VERSION to 0x02).
========================================================= */

const crypto = require("crypto");

/* =========================================================
   OTPLIB IMPORT — VERSION-TOLERANT
========================================================= */

let otplibPkg;
try {
    otplibPkg = require("otplib");
} catch (err) {
    const e = new Error(
        "otplib is not installed. Run:\n" +
        "  cd backend && npm install otplib --save-exact\n" +
        "(otplib v12 and v13+ are both supported.)\n" +
        "Original error: " + (err?.message || err)
    );
    e.code = "SUPER_ADMIN_OTPLIB_MISSING";
    throw e;
}

/* Read the installed version once; used for signature
   dispatch. Best-effort — some bundlers strip package.json
   from the require cache. */
let OTPLIB_VERSION = "unknown";
try {
    // eslint-disable-next-line global-require
    OTPLIB_VERSION = require("otplib/package.json").version || "unknown";
} catch {
    /* keep "unknown" */
}

const OTPLIB_MAJOR = (() => {
    const m = /^(\d+)/.exec(String(OTPLIB_VERSION));
    return m ? Number(m[1]) : null;
})();

const authenticator =
    otplibPkg?.authenticator ??
    otplibPkg?.default?.authenticator ??
    otplibPkg?.default?.default?.authenticator;

if (!authenticator) {
    const e = new Error(
        `otplib did not expose \`authenticator\` (installed version: ${OTPLIB_VERSION}). ` +
        `Fix: npm install otplib --save-exact`
    );
    e.code = "SUPER_ADMIN_OTPLIB_INCOMPATIBLE";
    throw e;
}

if (
    typeof authenticator.verify !== "function" &&
    typeof authenticator.check !== "function"
) {
    const e = new Error(
        "otplib authenticator has neither verify() nor check(). " +
        "The installed otplib build is unsupported. " +
        "Fix: npm install otplib --save-exact"
    );
    e.code = "SUPER_ADMIN_OTPLIB_INCOMPATIBLE";
    throw e;
}

const superAdminAuthService = require(
    "../services/super_admin/superAdminAuthService"
);

/* =========================================================
   CONSTANTS
========================================================= */

const VERSION = 0x01;
const IV_BYTES = 12;
const TAG_BYTES = 16;

/* Minimum encoded ciphertext length.
   Smallest valid plaintext = 16 base32 chars = 16 bytes.
   Total buffer = 1 (version) + 12 (iv) + 16 (tag) + 16 (ct)
                = 45 bytes → 60 base64 chars.
   So MIN_CIPHERTEXT_B64 = 60 is exactly the floor for any
   encryptMfaSecret() output. Do not lower the base32 min in
   isBase32Secret() below 16 without also adjusting this. */
const MIN_CIPHERTEXT_B64 = 60;

/* Upper bound. The model's mfaSecretCiphertext validator
   caps plaintext at 512 bytes, which after 1+12+16 header
   overhead is at most 541 bytes → 724 base64 chars. The
   4096 value below is a hard safety cap; the tighter
   check lives in the model. */
const MAX_CIPHERTEXT_B64 = 4096;

/* Model cross-check (must stay in sync with
   superAdminModel.js LIMITS.mfaCiphertext). */
const MODEL_CIPHERTEXT_MIN_BYTES = 32;
const MODEL_CIPHERTEXT_MAX_BYTES = 512;

const BASE32_REGEX = /^[A-Z2-7]+=*$/;
const BASE64_STRICT_REGEX = /^[A-Za-z0-9+/]+={0,2}$/;

const UUID_V4_REGEX =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const ISSUER = "SJR CROWNIA";

/* =========================================================
   AUTHENTICATOR OPTIONS
========================================================= */

const AUTHENTICATOR_OPTIONS = Object.freeze({
    window: 1,
    step: 30,
    digits: 6,
    algorithm: "sha1",
});

const ALGORITHM_UPPER = AUTHENTICATOR_OPTIONS.algorithm.toUpperCase();

function applyGlobalAuthenticatorOptions() {
    try {
        authenticator.options = { ...AUTHENTICATOR_OPTIONS };
    } catch (optsErr) {
        console.warn(
            "[superAdminMfa] Could not set authenticator.options globally; verifyTotp will pass per-call options.",
            optsErr?.message || optsErr
        );
    }
}

applyGlobalAuthenticatorOptions();

/* =========================================================
   KEY RESOLUTION
========================================================= */

let _key = null;

function getKey() {
    if (_key) return _key;

    const raw = process.env.SUPER_ADMIN_MFA_KEY;
    if (!raw || typeof raw !== "string") {
        const err = new Error(
            "SUPER_ADMIN_MFA_KEY is not configured (expected 64 hex chars = 32 bytes)."
        );
        err.code = "SUPER_ADMIN_MFA_KEY_MISSING";
        err.status = 500;
        throw err;
    }

    const trimmed = raw.trim();
    if (!/^[0-9a-fA-F]{64}$/.test(trimmed)) {
        const err = new Error(
            "SUPER_ADMIN_MFA_KEY must be exactly 64 hex characters (32 bytes)."
        );
        err.code = "SUPER_ADMIN_MFA_KEY_INVALID";
        err.status = 500;
        throw err;
    }

    _key = Buffer.from(trimmed, "hex");
    if (_key.length !== 32) {
        const err = new Error(
            "SUPER_ADMIN_MFA_KEY decoded to the wrong length."
        );
        err.code = "SUPER_ADMIN_MFA_KEY_INVALID";
        err.status = 500;
        throw err;
    }
    return _key;
}

function _resetKeyCache() {
    /* 🔴 FIX: zero-fill before dropping so the material is
       not left live in memory after a reset (tests,
       hot-reload). */
    if (Buffer.isBuffer(_key)) {
        try { _key.fill(0); } catch { /* ignore */ }
    }
    _key = null;
}

/* =========================================================
   BASE32 VALIDATION
========================================================= */

function isBase32Secret(value) {
    if (typeof value !== "string") return false;
    const s = value.replace(/\s+/g, "").toUpperCase();
    if (!s) return false;
    if (!BASE32_REGEX.test(s)) return false;
    const unpadded = s.replace(/=+$/, "");
    return unpadded.length >= 16 && unpadded.length <= 64;
}

function normalizeSecret(value) {
    if (typeof value !== "string") return "";
    return value.replace(/\s+/g, "").toUpperCase().replace(/=+$/, "");
}

/* =========================================================
   SECRET GENERATION
========================================================= */

/* ✅ NOTE: v12 ignores the length argument and always
   generates 160 bits (32 base32 chars). v13 honours
   `length` bytes. Both produce a 32-char base32 string when
   called with 20 — matching behaviour across versions. */
function generateSecret(length = 20) {
    const len = Number(length);
    const safeLen = Number.isInteger(len) && len >= 16 && len <= 64
        ? len
        : 20;
    if (typeof authenticator.generateSecret === "function") {
        return normalizeSecret(authenticator.generateSecret(safeLen));
    }
    const err = new Error(
        "otplib authenticator does not expose generateSecret()."
    );
    err.code = "SUPER_ADMIN_OTPLIB_INCOMPATIBLE";
    err.status = 500;
    throw err;
}

/* =========================================================
   OTPAUTH URL
========================================================= */

function sanitizeLabelComponent(value, fallback) {
    if (typeof value !== "string") return fallback;
    // eslint-disable-next-line no-control-regex
    const clean = value.replace(/[\u0000-\u001F\u007F\r\n]/g, "").trim();
    return clean || fallback;
}

function generateOtpAuthUrl(secret, accountName = "SuperAdmin", issuer = ISSUER) {
    if (!isBase32Secret(secret)) {
        const err = new Error("Cannot generate QR code for invalid secret.");
        err.code = "SUPER_ADMIN_MFA_SECRET_INVALID";
        err.status = 500;
        throw err;
    }

    const normalizedSecret = normalizeSecret(secret);
    const safeIssuer = sanitizeLabelComponent(issuer, ISSUER);
    const safeAccount = sanitizeLabelComponent(accountName, "SuperAdmin");

    const label =
        encodeURIComponent(safeIssuer) + ":" + encodeURIComponent(safeAccount);
    const issuerParam = encodeURIComponent(safeIssuer);

    return (
        `otpauth://totp/${label}` +
        `?secret=${encodeURIComponent(normalizedSecret)}` +
        `&issuer=${issuerParam}` +
        `&algorithm=${ALGORITHM_UPPER}` +
        `&digits=${AUTHENTICATOR_OPTIONS.digits}` +
        `&period=${AUTHENTICATOR_OPTIONS.step}`
    );
}

/* =========================================================
   ENCRYPT / DECRYPT
========================================================= */

/* 🆕 buildAad now validates non-null IDs as UUID v4 to
   prevent accidental AAD collisions like "1" vs 1 vs [1]. */
function buildAad(superAdminId) {
    if (superAdminId == null) return Buffer.alloc(0);
    if (typeof superAdminId !== "string" || !UUID_V4_REGEX.test(superAdminId)) {
        const err = new Error(
            "superAdminId for AAD must be null or a valid UUID v4 string."
        );
        err.code = "SUPER_ADMIN_MFA_AAD_INVALID";
        err.status = 500;
        throw err;
    }
    return Buffer.from(`super_admin:${superAdminId}`, "utf8");
}

function encryptMfaSecret(plaintextBase32, superAdminId = null) {
    if (!isBase32Secret(plaintextBase32)) {
        const err = new Error(
            "MFA secret must be a valid base32 string of 16–64 chars."
        );
        err.code = "SUPER_ADMIN_MFA_SECRET_INVALID";
        err.status = 400;
        throw err;
    }

    const normalized = normalizeSecret(plaintextBase32);
    const key = getKey();
    const iv = crypto.randomBytes(IV_BYTES);

    const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
    cipher.setAAD(buildAad(superAdminId));

    const ct = Buffer.concat([
        cipher.update(normalized, "utf8"),
        cipher.final(),
    ]);
    const tag = cipher.getAuthTag();

    const out = Buffer.concat([
        Buffer.from([VERSION]),
        iv,
        tag,
        ct,
    ]);

    const b64 = out.toString("base64");
    if (b64.length < MIN_CIPHERTEXT_B64 || b64.length > MAX_CIPHERTEXT_B64) {
        const err = new Error("Encoded MFA ciphertext has unexpected length.");
        err.code = "SUPER_ADMIN_MFA_CIPHERTEXT_INVALID";
        err.status = 500;
        throw err;
    }
    return b64;
}

function decryptMfaSecret(ciphertextB64, superAdminId = null) {
    if (typeof ciphertextB64 !== "string" || !ciphertextB64) {
        const err = new Error("MFA ciphertext is empty.");
        err.code = "SUPER_ADMIN_MFA_CIPHERTEXT_INVALID";
        err.status = 500;
        throw err;
    }
    if (ciphertextB64.length > MAX_CIPHERTEXT_B64) {
        const err = new Error("MFA ciphertext is too long.");
        err.code = "SUPER_ADMIN_MFA_CIPHERTEXT_INVALID";
        err.status = 500;
        throw err;
    }
    if (ciphertextB64.length < MIN_CIPHERTEXT_B64) {
        const err = new Error("MFA ciphertext is too short.");
        err.code = "SUPER_ADMIN_MFA_CIPHERTEXT_INVALID";
        err.status = 500;
        throw err;
    }
    if (
        ciphertextB64.length % 4 !== 0 ||
        !BASE64_STRICT_REGEX.test(ciphertextB64)
    ) {
        const err = new Error("MFA ciphertext is not valid base64.");
        err.code = "SUPER_ADMIN_MFA_CIPHERTEXT_INVALID";
        err.status = 500;
        throw err;
    }

    const buf = Buffer.from(ciphertextB64, "base64");
    if (buf.length < 1 + IV_BYTES + TAG_BYTES + 1) {
        const err = new Error("MFA ciphertext is truncated.");
        err.code = "SUPER_ADMIN_MFA_CIPHERTEXT_INVALID";
        err.status = 500;
        throw err;
    }

    const version = buf[0];
    if (version !== VERSION) {
        const err = new Error(
            `Unsupported MFA ciphertext version: 0x${version.toString(16)}.`
        );
        err.code = "SUPER_ADMIN_MFA_CIPHERTEXT_VERSION_UNSUPPORTED";
        err.status = 500;
        throw err;
    }

    const iv = buf.subarray(1, 1 + IV_BYTES);
    const tag = buf.subarray(1 + IV_BYTES, 1 + IV_BYTES + TAG_BYTES);
    const ct = buf.subarray(1 + IV_BYTES + TAG_BYTES);

    const key = getKey();
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAAD(buildAad(superAdminId));
    decipher.setAuthTag(tag);

    let plaintext;
    try {
        plaintext = Buffer.concat([decipher.update(ct), decipher.final()]);
    } catch (err) {
        const wrapped = new Error(
            "Failed to decrypt MFA secret (wrong key, tampered ciphertext, or AAD mismatch)."
        );
        wrapped.code = "SUPER_ADMIN_MFA_DECRYPT_FAILED";
        wrapped.status = 500;
        wrapped.cause = err;
        throw wrapped;
    }

    const secret = plaintext.toString("utf8").trim();
    /* Zero the decrypted buffer as defense-in-depth. */
    try { plaintext.fill(0); } catch { /* ignore */ }

    if (!isBase32Secret(secret)) {
        const err = new Error(
            "Decrypted MFA secret is not valid base32 — refusing to use it."
        );
        err.code = "SUPER_ADMIN_MFA_SECRET_INVALID";
        err.status = 500;
        throw err;
    }
    return normalizeSecret(secret);
}

function isCiphertextFormatValid(b64) {
    if (typeof b64 !== "string" || !b64) return false;
    if (b64.length < MIN_CIPHERTEXT_B64 || b64.length > MAX_CIPHERTEXT_B64) {
        return false;
    }
    if (b64.length % 4 !== 0) return false;
    if (!BASE64_STRICT_REGEX.test(b64)) return false;
    try {
        const buf = Buffer.from(b64, "base64");
        if (buf.length < 1 + IV_BYTES + TAG_BYTES + 1) return false;
        if (buf[0] !== VERSION) return false;
    } catch {
        return false;
    }
    return true;
}

/* =========================================================
   KEY / LIMIT INVARIANTS (run at configure time)
========================================================= */

function assertKeyInvariants() {
    /* Smallest valid base32 secret (16 chars) encrypts to
       1 + 12 + 16 + 16 = 45 bytes → 60 base64 chars. */
    const smallestPlaintextBytes = 16;
    const smallestCipherBytes =
        1 + IV_BYTES + TAG_BYTES + smallestPlaintextBytes;
    const smallestB64Len = Math.ceil(smallestCipherBytes / 3) * 4;
    if (smallestB64Len !== MIN_CIPHERTEXT_B64) {
        const err = new Error(
            `MIN_CIPHERTEXT_B64 invariant broken: expected ${smallestB64Len}, got ${MIN_CIPHERTEXT_B64}.`
        );
        err.code = "SUPER_ADMIN_MFA_INVARIANT_BROKEN";
        throw err;
    }

    /* Ciphertext base64 is always ≤ 4/3 of byte length. */
    const maxCipherBytes =
        1 + IV_BYTES + TAG_BYTES + MODEL_CIPHERTEXT_MAX_BYTES;
    const maxB64Len = Math.ceil(maxCipherBytes / 3) * 4;
    if (maxB64Len > MAX_CIPHERTEXT_B64) {
        const err = new Error(
            `MAX_CIPHERTEXT_B64 too small: model permits up to ${maxB64Len} b64 chars, cap is ${MAX_CIPHERTEXT_B64}.`
        );
        err.code = "SUPER_ADMIN_MFA_INVARIANT_BROKEN";
        throw err;
    }
}

/* =========================================================
   OTPLIB API DETECTION
   ---------------------------------------------------------
   v12: authenticator.check(token, secret[, options])  → boolean
        authenticator.verify(token, secret[, options]) → boolean
   v13: authenticator.check(token, secret[, options])  → boolean
        authenticator.verify({ token, secret, ...opts }) → Promise<boolean>

   `check()` is preferred on both versions because it uses
   the positional signature everywhere.
========================================================= */

function _detectOtplibApi() {
    const hasCheck = typeof authenticator.check === "function";
    const hasVerify = typeof authenticator.verify === "function";
    const verifyArity = hasVerify ? authenticator.verify.length : null;

    /* Preferred dispatch (positional check() works on both). */
    const preferred = hasCheck
        ? "check"
        : hasVerify
        ? (OTPLIB_MAJOR === 13 || (OTPLIB_MAJOR !== null && OTPLIB_MAJOR >= 13))
            ? "verify-object"
            : "verify-positional"
        : "none";

    return {
        otplibVersion: OTPLIB_VERSION,
        otplibMajor: OTPLIB_MAJOR,
        hasCheck,
        hasVerify,
        verifyArity,
        preferred,
    };
}

/* Kept for older tests that asserted on the string form. */
function _detectOtplibApiString() {
    const info = _detectOtplibApi();
    if (info.hasCheck) return "check-positional";
    if (info.hasVerify) return "verify-object";
    return "unknown";
}

/* =========================================================
   TOTP VERIFICATION
========================================================= */

const OTPLIB_INPUT_ERROR_NAMES = new Set([
    "TokenError",
    "InvalidTokenError",
    "InvalidSecretError",
    "InvalidOptionsError",
]);

function isOtplibInputError(err) {
    if (!err) return false;
    if (typeof err.name === "string" && OTPLIB_INPUT_ERROR_NAMES.has(err.name)) {
        return true;
    }
    if (typeof err.code === "string" && /^OTPLIB_/.test(err.code)) {
        return true;
    }
    /* Last-resort heuristic: message mentions token/secret
       shape, not transport. */
    const msg = String(err.message || "").toLowerCase();
    return (
        /(?:invalid|malformed)\s+(?:token|secret|options)/.test(msg) ||
        /token\s+(?:is\s+)?(?:invalid|malformed|expired)/.test(msg)
    );
}

async function verifyTotp(plaintextBase32, code) {
    if (typeof plaintextBase32 !== "string" || !plaintextBase32) {
        const err = new Error("MFA secret is missing.");
        err.code = "SUPER_ADMIN_MFA_SECRET_INVALID";
        err.status = 500;
        throw err;
    }
    if (!isBase32Secret(plaintextBase32)) {
        const err = new Error("MFA secret is not valid base32.");
        err.code = "SUPER_ADMIN_MFA_SECRET_INVALID";
        err.status = 500;
        throw err;
    }

    /* Tolerate spaces users paste ("123 456"). */
    const token = String(code ?? "").replace(/\s+/g, "");
    if (!/^\d{6,8}$/.test(token)) {
        return false;
    }

    const secret = normalizeSecret(plaintextBase32);

    const checkOptions = {
        window: AUTHENTICATOR_OPTIONS.window,
        step: AUTHENTICATOR_OPTIONS.step,
        digits: AUTHENTICATOR_OPTIONS.digits,
        algorithm: AUTHENTICATOR_OPTIONS.algorithm,
    };

    /* Prefer check() — same positional signature on v12 and
       v13. Per-call options are honoured on v13; on v12 they
       are ignored but the global `authenticator.options` was
       already set above. */
    try {
        if (typeof authenticator.check === "function") {
            const result = authenticator.check(token, secret, checkOptions);
            return Boolean(
                result && typeof result.then === "function"
                    ? await result
                    : result
            );
        }

        if (typeof authenticator.verify === "function") {
            /* 🔴 FIX: dispatch on the *installed version*, not
               on `verify.length`. Arity is unreliable on wrapped
               builds. Fall back to arity only when the version
               cannot be determined. */
            const useObjectSignature =
                OTPLIB_MAJOR !== null
                    ? OTPLIB_MAJOR >= 13
                    : authenticator.verify.length <= 1;

            if (useObjectSignature) {
                const result = await authenticator.verify({
                    token,
                    secret,
                    ...checkOptions,
                });
                return Boolean(result);
            }
            const result = authenticator.verify(token, secret, checkOptions);
            return Boolean(
                result && typeof result.then === "function"
                    ? await result
                    : result
            );
        }
    } catch (err) {
        /* 🆕 Only swallow *input* errors. Transport/other
           errors propagate so the caller can 500. */
        if (isOtplibInputError(err)) {
            return false;
        }
        throw err;
    }

    const err = new Error(
        "otplib authenticator has neither verify() nor check()."
    );
    err.code = "SUPER_ADMIN_MFA_NOT_CONFIGURED";
    err.status = 500;
    throw err;
}

/* =========================================================
   BOOTSTRAP
========================================================= */

let _configured = false;

function configureSuperAdminMfa() {
    if (_configured) return superAdminAuthService;

    getKey();
    assertKeyInvariants();
    applyGlobalAuthenticatorOptions();

    /* 🆕 Guard: verify the service exposes the hook we need. */
    if (
        !superAdminAuthService ||
        typeof superAdminAuthService.setTotpVerifier !== "function"
    ) {
        const err = new Error(
            "superAdminAuthService.setTotpVerifier is not a function. " +
            "The auth service is missing the MFA wiring or was not imported correctly."
        );
        err.code = "SUPER_ADMIN_MFA_SERVICE_INCOMPATIBLE";
        err.status = 500;
        throw err;
    }

    superAdminAuthService.setTotpVerifier({
        verifyTotp,
        decryptMfaSecret,
        encryptMfaSecret,
        generateOtpAuthUrl,
        generateSecret,
        isBase32Secret,
        normalizeSecret,
    });

    _configured = true;
    return superAdminAuthService;
}

function _resetConfigured() {
    _configured = false;
    /* 🆕 Restore global options so tests that mutated them
       cannot leak. */
    applyGlobalAuthenticatorOptions();
}

/* =========================================================
   EXPORTS
========================================================= */

module.exports = {
    configureSuperAdminMfa,
    verifyTotp,
    encryptMfaSecret,
    decryptMfaSecret,
    isBase32Secret,
    normalizeSecret,
    generateSecret,
    generateOtpAuthUrl,
    isCiphertextFormatValid,
    getMfaIssuer: () => ISSUER,
    ISSUER,
    /* tests */
    _resetKeyCache,
    _resetConfigured,
    _detectOtplibApi,
    _detectOtplibApiString,
    _buildAad: buildAad,
    assertKeyInvariants,
    VERSION,
    IV_BYTES,
    TAG_BYTES,
    MIN_CIPHERTEXT_B64,
    MAX_CIPHERTEXT_B64,
    OTPLIB_VERSION,
};

if (process.env.SUPER_ADMIN_MFA_AUTOCONFIGURE === "1") {
    try {
        configureSuperAdminMfa();
    } catch (err) {
        // eslint-disable-next-line no-console
        console.error(
            "[superAdminMfa] AUTOCONFIGURE failed:",
            err?.code || err?.message || err
        );
        throw err;
    }
}