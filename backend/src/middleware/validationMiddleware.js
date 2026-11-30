/* =========================================================
   SJR CROWNIA
   VALIDATION MIDDLEWARE

   FILE:
   src/middleware/validationMiddleware.js

   Flow:
   Request
      ↓
   express-validator
      ↓
   validationMiddleware
      ↓
   Valid → next()
   Invalid → 400 response

   CHANGES (this revision)
   ---------------------------------------------------------
   • Adds a stable `code` field ("VALIDATION_ERROR") so
     clients can switch on it the same way they do for
     SELLER_* / ADMIN_* / DASHBOARD_* / AUDIT_* codes.
   • Masks sensitive field values (password, otp,
     firebaseIdToken, token, ...) in the echoed `value` so
     a 400 response cannot leak a credential into browser
     devtools, proxy logs, or error reporting tools.
   • Sets Cache-Control: no-store + Pragma: no-cache so a
     400 response derived from the request body is never
     cached.
   • Adds `_meta.request_id` (matching every controller).
   • Falls back to `error.path` then `error.param` then
     `"body"` — `@6` and `@7` compatible.
   • `value` is sanitized: primitives are echoed, objects are
     omitted (avoids res.json throwing on circular refs).
   • Safe to mount multiple times — each invalid request
     still returns exactly one 400.
========================================================= */

const { validationResult } = require("express-validator");

/* =========================================================
   CONSTANTS
========================================================= */

/* Field names whose values must NEVER be echoed back to the
   client. Compared case-insensitively. */
const SENSITIVE_FIELD_NAMES = Object.freeze([
    "password",
    "currentpassword",
    "newpassword",
    "confirmpassword",
    "passwordhash",
    "otp",
    "otpcode",
    "code",
    "token",
    "accesstoken",
    "refreshtoken",
    "firebaseidtoken",
    "idtoken",
    "authorization",
    "cookie",
    "secret",
    "apikey",
    "api_key",
]);

const MASKED_VALUE = "***";

const ERROR_CODE = "VALIDATION_ERROR";

/* =========================================================
   HELPERS
========================================================= */

function setNoStore(res) {
    if (typeof res?.set !== "function") return;
    res.set(
        "Cache-Control",
        "no-store, no-cache, must-revalidate, private"
    );
    res.set("Pragma", "no-cache");
}

function buildMeta(req) {
    return {
        request_id: req?.id || req?.requestId || null,
    };
}

/**
 * Return the field name for an express-validator error,
 * compatible with @6 (`error.param`) and @7 (`error.path`).
 */
function getFieldName(error) {
    if (typeof error?.path === "string" && error.path) {
        return error.path;
    }
    if (typeof error?.param === "string" && error.param) {
        return error.param;
    }
    return "body";
}

/**
 * Normalize the field name for the sensitivity check:
 * strips array indexes and lowercases.
 *   "items[0].password" → "password"
 *   "Password"          → "password"
 */
function normalizeFieldNameForMask(field) {
    const raw = String(field || "");
    const withoutIndex = raw.replace(/\[\d+\]/g, "");
    const lastSegment = withoutIndex.split(".").pop() || withoutIndex;
    return String(lastSegment).trim().toLowerCase();
}

function isSensitiveField(field) {
    const normalized = normalizeFieldNameForMask(field);
    if (!normalized) return false;
    return SENSITIVE_FIELD_NAMES.includes(normalized);
}

/**
 * Make `value` safe to echo:
 *   - sensitive field      → "***"
 *   - primitive            → as-is
 *   - object / array       → undefined (omit entirely)
 *   - function / symbol    → undefined
 *
 * Objects are omitted because they can carry circular
 * references and make res.json() throw. Omitting is the
 * safest and does not lose any information the client
 * needs (the client already has what it sent).
 */
function sanitizeEchoedValue(field, value) {
    if (value === undefined) return undefined;

    if (isSensitiveField(field)) return MASKED_VALUE;

    const t = typeof value;

    if (
        t === "string" ||
        t === "number" ||
        t === "boolean" ||
        value === null
    ) {
        /* Bound string length so a malicious 1 MB body can't
           blow up the 400 response. */
        if (t === "string" && value.length > 200) {
            return value.slice(0, 200) + "…";
        }
        return value;
    }

    /* Objects, arrays, functions, symbols, bigint, etc.
       Omit to keep res.json() safe. */
    return undefined;
}

/* =========================================================
   VALIDATION MIDDLEWARE
========================================================= */

const validationMiddleware = (req, res, next) => {
    const errors = validationResult(req);

    /* -------------------------------------------------------
       NO VALIDATION ERRORS
    ------------------------------------------------------- */

    if (errors.isEmpty()) {
        return next();
    }

    /* -------------------------------------------------------
       FORMAT VALIDATION ERRORS

       Each entry is:
         { field, message, value? }
       `value` is omitted entirely when it would be unsafe
       to echo (objects) and masked when the field is
       sensitive.
    ------------------------------------------------------- */

    const formattedErrors = errors.array().map((error) => {
        const field = getFieldName(error);
        const message =
            typeof error?.msg === "string" && error.msg
                ? error.msg
                : "Invalid value.";

        const safeValue = sanitizeEchoedValue(field, error.value);

        const entry = { field, message };

        if (safeValue !== undefined) {
            entry.value = safeValue;
        }

        return entry;
    });

    const firstError = formattedErrors[0];

    /* -------------------------------------------------------
       RESPONSE
    ------------------------------------------------------- */

    setNoStore(res);

    return res.status(400).json({
        success: false,
        code: ERROR_CODE,
        message:
            (firstError && firstError.message) ||
            "Validation failed.",
        errors: formattedErrors,
        _meta: buildMeta(req),
    });
};

/* =========================================================
   EXPORT
========================================================= */

module.exports = validationMiddleware;

/* Exposed for tests / composition. */
module.exports.SENSITIVE_FIELD_NAMES = SENSITIVE_FIELD_NAMES;
module.exports.MASKED_VALUE = MASKED_VALUE;
module.exports.ERROR_CODE = ERROR_CODE;
module.exports.getFieldName = getFieldName;
module.exports.isSensitiveField = isSensitiveField;
module.exports.sanitizeEchoedValue = sanitizeEchoedValue;