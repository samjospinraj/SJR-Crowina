"use strict";

/* =========================================================
   SJR CROWNIA
   SUPER ADMIN — SELLER INPUT VALIDATION + RATE LIMIT

   FILE:
   src/middleware/super_admin/validateSuperAdminSellerInput.js

   PURPOSE
   ---------------------------------------------------------
   Request-level validation for /api/super-admin/sellers/*.

   Mirrors validateAdminSellerInput.js (so shared helpers
   behave identically) but adds super-admin concerns:

     • resolveSuperAdminBucketKey() buckets rate limits by
       the super-admin identity first, IP second — never
       colliding with the plain-admin limiter.
     • Rejection / suspension REQUIRES a reason (super-admin
       governance action — the audit row is meaningless
       without it).
     • Approve / reinstate / activate / deactivate validators.
     • Bulk-action validator for POST /super-admin/sellers/bulk.
     • attachAuditContext() so handlers can pipe straight
       into SuperAdminAuditLog.append({...}).

   FIXES IN THIS REVISION (round 4)
   ---------------------------------------------------------
   • 🔴 CRITICAL: `validateSeedSellerBody` now accepts and
     REQUIRES `password`. The controller's `_seed` (round 4)
     requires a real password to hash with bcrypt, but the
     validator's allowlist was still
     `["name", "email", "phone"]` — every seed request with a
     password was rejected with `"Unexpected fields: password."`
     before the controller could run.

   • 🔴 FIX: `validateSeedSellerBody` now validates `password`
     length (8–72 chars) and returns a `field: "password"`
     error on failure. 72 is bcrypt's hard limit — anything
     longer is silently truncated by bcrypt, which would
     allow two different passwords to authenticate the same
     account.

   • ✅ KEPT: round-3 fixes — `validateSeedSellerBody`
     accepts `phone` and normalizes it to the 10-digit
     national form; requires all fields (`name`, `email`,
     `phone`); returns `field` in every validation error;
     `attachAuditContext` validates against ACTION_REGEX;
     bulk `ids` replaced with `{ kind, value }` objects.
========================================================= */

const LIMITS = Object.freeze({
    reason: { min: 3, max: 500 },
    name:   { min: 1, max: 120 },
    email:  { min: 5, max: 180 },

    /* Seed phone: 10-digit Indian mobile, first digit 6–9. */
    phone: {
        digits: 10,
        national: /^[6-9]\d{9}$/,
    },

    /* Seed password: 8–72 chars (bcrypt limit). */
    password: {
        min: 8,
        max: 72,
    },

    list: {
        page:  { min: 1, max: 100000 },
        limit: { min: 1, max: 100 },
        q:     { min: 1, max: 200 },
    },

    bulk: {
        max_ids: 100,
    },
});

const UUID_V4 =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const NUMERIC_ID = /^[1-9]\d{0,14}$/;
const NUMERIC_ID_WITH_LEADING_ZEROS = /^\d+$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/* Same pattern as SuperAdminAuditLog's ACTION_REGEX. */
const ACTION_REGEX = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)*$/;

const ALLOWED_LIST_STATUSES = Object.freeze([
    "pending",
    "approved",
    "rejected",
    "suspended",
    "active",
    "inactive",
    "blocked",
]);

const ALLOWED_SORT_VALUES = Object.freeze([
    "newest",
    "oldest",
    "name_asc",
    "name_desc",
    "store_asc",
    "store_desc",
    "status_asc",
]);

const DEFAULT_SORT = "newest";

const ALLOWED_BULK_ACTIONS = Object.freeze([
    "approve",
    "reject",
    "suspend",
    "reinstate",
    "activate",
    "deactivate",
]);

const CONTROL_CHARACTER_REGEX =
    /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

/* =========================================================
   LOGGER
========================================================= */

const LOG_SILENT =
    String(process.env.ADMIN_SELLER_LOG_SILENT || "false")
        .toLowerCase() === "true";

const LOG_LEVELS = Object.freeze({
    error: 0,
    warn: 1,
    info: 2,
    debug: 3,
});

const LOG_LEVEL = (() => {
    const raw = String(process.env.LOG_LEVEL || "info").toLowerCase();
    return LOG_LEVELS[raw] !== undefined ? LOG_LEVELS[raw] : LOG_LEVELS.info;
})();

const LOGGER_PREFIX = "[SUPER_ADMIN_SELLER_MW]";

function logAt(level, event, payload) {
    if (LOG_SILENT) return;
    if (LOG_LEVELS[level] > LOG_LEVEL) return;

    const line = {
        ts: new Date().toISOString(),
        level,
        event,
        ...(payload && typeof payload === "object" ? payload : {}),
    };

    const method =
        level === "error" ? "error" : level === "warn" ? "warn" : "log";

    // eslint-disable-next-line no-console
    console[method](LOGGER_PREFIX, JSON.stringify(line));
}

const logger = {
    error: (event, payload) => logAt("error", event, payload),
    warn: (event, payload) => logAt("warn", event, payload),
    info: (event, payload) => logAt("info", event, payload),
    debug: (event, payload) => logAt("debug", event, payload),
};

/* =========================================================
   SMALL HELPERS
========================================================= */

function isPlainString(value) {
    return typeof value === "string";
}

function setNoStore(res) {
    if (typeof res?.set !== "function") return;
    res.set(
        "Cache-Control",
        "no-store, no-cache, must-revalidate, private"
    );
    res.set("Pragma", "no-cache");
}

function parseContentType(headerValue) {
    if (typeof headerValue !== "string") return "";
    return headerValue.split(";")[0].trim().toLowerCase();
}

function badRequest(res, code, message, extra) {
    setNoStore(res);
    return res.status(400).json({
        success: false,
        code,
        message,
        ...(extra && typeof extra === "object" ? extra : {}),
    });
}

function unsupportedMediaType(res, message) {
    setNoStore(res);
    return res.status(415).json({
        success: false,
        code: "ADMIN_UNSUPPORTED_MEDIA_TYPE",
        message,
    });
}

function forbidden(res, code, message) {
    setNoStore(res);
    return res.status(403).json({ success: false, code, message });
}

/* =========================================================
   SELLER ID — PURE HELPERS
========================================================= */

function parseSellerIdParam(value) {
    if (!isPlainString(value)) return null;

    const raw = value.trim();
    if (!raw) return null;

    const lowered = raw.toLowerCase();
    if (UUID_V4.test(lowered)) {
        return { kind: "uuid", value: lowered };
    }

    if (!NUMERIC_ID_WITH_LEADING_ZEROS.test(raw)) return null;

    const stripped = raw.replace(/^0+/, "");
    if (!stripped) return null;

    if (!NUMERIC_ID.test(stripped)) return null;

    const n = Number(stripped);
    if (!Number.isSafeInteger(n) || n <= 0) return null;

    return { kind: "numeric", value: String(n) };
}

function isValidSellerId(value) {
    return parseSellerIdParam(value) !== null;
}

/* =========================================================
   JSON BODY GUARD
========================================================= */

function requireJsonBody(req, res, next) {
    const mediaType = parseContentType(req.headers["content-type"]);

    if (!mediaType) {
        if (req.body === undefined || req.body === null) req.body = {};
        return next();
    }

    if (mediaType !== "application/json") {
        return unsupportedMediaType(
            res,
            "Content-Type must be application/json."
        );
    }

    if (req.body === undefined || req.body === null) {
        req.body = {};
    }

    if (
        typeof req.body !== "object" ||
        Array.isArray(req.body) ||
        req.body === null
    ) {
        return badRequest(
            res,
            "SELLER_INVALID_INPUT",
            "Request body must be a JSON object."
        );
    }

    setNoStore(res);

    return next();
}

/* =========================================================
   PARAM VALIDATION  (integer PK OR UUID v4)
========================================================= */

function validateSellerIdParam(req, res, next) {
    const raw = req.params?.id;
    const parsed = parseSellerIdParam(raw);

    if (!parsed) {
        return badRequest(
            res,
            "SELLER_INVALID_ID",
            "Seller id must be a positive integer or a UUID v4."
        );
    }

    req.params.id = parsed.value;
    req.sellerId = parsed;

    return next();
}

/* =========================================================
   EMPTY BODY VALIDATOR
========================================================= */

function validateEmptyBody(req, res, next) {
    const body = req.body || {};
    const extra = Object.keys(body);

    if (extra.length > 0) {
        return badRequest(
            res,
            "SELLER_INVALID_INPUT",
            `Unexpected fields: ${extra.join(", ")}.`
        );
    }

    return next();
}

/* =========================================================
   REASON-REQUIRED BODY VALIDATOR (shared by reject/suspend)
========================================================= */

function validateReasonRequired(body, res) {
    const allowed = new Set(["reason"]);
    const extra = Object.keys(body).filter((k) => !allowed.has(k));

    if (extra.length > 0) {
        return badRequest(
            res,
            "SELLER_INVALID_INPUT",
            `Unexpected fields: ${extra.join(", ")}.`
        );
    }

    if (body.reason === undefined || body.reason === null) {
        return badRequest(
            res,
            "SELLER_INVALID_INPUT",
            "reason is required for this action."
        );
    }

    if (!isPlainString(body.reason)) {
        return badRequest(
            res,
            "SELLER_INVALID_INPUT",
            "reason must be a string."
        );
    }

    const clean = body.reason.trim();

    if (clean.length < LIMITS.reason.min) {
        return badRequest(
            res,
            "SELLER_INVALID_INPUT",
            `reason must be at least ${LIMITS.reason.min} characters.`
        );
    }

    if (clean.length > LIMITS.reason.max) {
        return badRequest(
            res,
            "SELLER_INVALID_INPUT",
            `reason must be at most ${LIMITS.reason.max} characters.`
        );
    }

    if (CONTROL_CHARACTER_REGEX.test(clean)) {
        return badRequest(
            res,
            "SELLER_INVALID_INPUT",
            "reason contains invalid control characters."
        );
    }

    body.reason = clean;
    return null;
}

function validateRejectSellerBody(req, res, next) {
    const err = validateReasonRequired(req.body || {}, res);
    if (err) return err;
    return next();
}

const validateSuspendSellerBody = validateRejectSellerBody;

/* =========================================================
   APPROVE / REINSTATE / ACTIVATE / DEACTIVATE
   (empty body — but tolerate an optional note)
========================================================= */

function validateApproveSellerBody(req, res, next) {
    const body = req.body || {};
    const allowed = new Set(["note"]);
    const extra = Object.keys(body).filter((k) => !allowed.has(k));

    if (extra.length > 0) {
        return badRequest(
            res,
            "SELLER_INVALID_INPUT",
            `Unexpected fields: ${extra.join(", ")}.`
        );
    }

    if (body.note === undefined || body.note === null) {
        req.body.note = null;
        return next();
    }

    if (!isPlainString(body.note)) {
        return badRequest(
            res,
            "SELLER_INVALID_INPUT",
            "note must be a string."
        );
    }

    const clean = body.note.trim();

    if (clean.length > LIMITS.reason.max) {
        return badRequest(
            res,
            "SELLER_INVALID_INPUT",
            `note must be at most ${LIMITS.reason.max} characters.`
        );
    }

    if (CONTROL_CHARACTER_REGEX.test(clean)) {
        return badRequest(
            res,
            "SELLER_INVALID_INPUT",
            "note contains invalid control characters."
        );
    }

    req.body.note = clean.length === 0 ? null : clean;
    return next();
}

const validateReinstateSellerBody = validateApproveSellerBody;

/* =========================================================
   SEED PHONE NORMALIZER
   ---------------------------------------------------------
   Accepts E.164 ("+919791306300"), raw national
   ("9791306300"), spaced, or dashed forms. Returns the
   10-digit national number, or null.
========================================================= */

function normalizeSeedPhone(raw) {
    if (!isPlainString(raw)) return null;
    const digits = raw.replace(/\D/g, "");
    if (!digits) return null;

    const national =
        digits.startsWith("91") && digits.length > LIMITS.phone.digits
            ? digits.slice(2)
            : digits;

    if (national.length !== LIMITS.phone.digits) return null;
    if (!LIMITS.phone.national.test(national)) return null;

    return national;
}

/* =========================================================
   SEED BODY VALIDATOR
   ---------------------------------------------------------
   🔴 REQUIRES name, email, phone, and password. Each field
   is validated individually and returns a field-specific
   `field: "name" | "email" | "phone" | "password"` on
   failure, matching the controller's `_seed` contract.
========================================================= */

function validateSeedSellerBody(req, res, next) {
    const body = req.body || {};

    /* ---- Allowlist: name, email, phone, password ---- */
    const allowed = new Set(["name", "email", "phone", "password"]);
    const extra = Object.keys(body).filter((k) => !allowed.has(k));

    if (extra.length > 0) {
        return badRequest(
            res,
            "SELLER_INVALID_INPUT",
            `Unexpected fields: ${extra.join(", ")}.`
        );
    }

    /* ---- Name (required) ---- */
    if (body.name === undefined || body.name === null) {
        return badRequest(
            res,
            "SELLER_INVALID_INPUT",
            "name is required.",
            { field: "name" }
        );
    }
    if (!isPlainString(body.name)) {
        return badRequest(
            res,
            "SELLER_INVALID_INPUT",
            "name must be a string.",
            { field: "name" }
        );
    }
    const cleanName = body.name.trim();
    if (cleanName.length === 0) {
        return badRequest(
            res,
            "SELLER_INVALID_INPUT",
            "name is required.",
            { field: "name" }
        );
    }
    if (CONTROL_CHARACTER_REGEX.test(cleanName)) {
        return badRequest(
            res,
            "SELLER_INVALID_INPUT",
            "name contains invalid control characters.",
            { field: "name" }
        );
    }
    if (
        cleanName.length < LIMITS.name.min ||
        cleanName.length > LIMITS.name.max
    ) {
        return badRequest(
            res,
            "SELLER_INVALID_INPUT",
            `name must be between ${LIMITS.name.min} and ${LIMITS.name.max} characters.`,
            { field: "name" }
        );
    }
    req.body.name = cleanName;

    /* ---- Email (required) ---- */
    if (body.email === undefined || body.email === null) {
        return badRequest(
            res,
            "SELLER_INVALID_INPUT",
            "email is required.",
            { field: "email" }
        );
    }
    if (!isPlainString(body.email)) {
        return badRequest(
            res,
            "SELLER_INVALID_INPUT",
            "email must be a string.",
            { field: "email" }
        );
    }
    const cleanEmail = body.email.trim().toLowerCase();
    if (cleanEmail.length === 0) {
        return badRequest(
            res,
            "SELLER_INVALID_INPUT",
            "email is required.",
            { field: "email" }
        );
    }
    if (
        cleanEmail.length < LIMITS.email.min ||
        cleanEmail.length > LIMITS.email.max
    ) {
        return badRequest(
            res,
            "SELLER_INVALID_INPUT",
            `email must be between ${LIMITS.email.min} and ${LIMITS.email.max} characters.`,
            { field: "email" }
        );
    }
    if (!EMAIL_PATTERN.test(cleanEmail)) {
        return badRequest(
            res,
            "SELLER_INVALID_INPUT",
            "email must be a valid address.",
            { field: "email" }
        );
    }
    req.body.email = cleanEmail;

    /* ---- Phone (required, Indian mobile) ---- */
    if (body.phone === undefined || body.phone === null) {
        return badRequest(
            res,
            "SELLER_INVALID_INPUT",
            "phone is required.",
            { field: "phone" }
        );
    }
    if (!isPlainString(body.phone)) {
        return badRequest(
            res,
            "SELLER_INVALID_INPUT",
            "phone must be a string.",
            { field: "phone" }
        );
    }
    const cleanPhone = body.phone.trim();
    if (cleanPhone.length === 0) {
        return badRequest(
            res,
            "SELLER_INVALID_INPUT",
            "phone is required.",
            { field: "phone" }
        );
    }
    const normalizedPhone = normalizeSeedPhone(cleanPhone);
    if (normalizedPhone === null) {
        const digits = cleanPhone.replace(/\D/g, "");
        const national =
            digits.startsWith("91") && digits.length > LIMITS.phone.digits
                ? digits.slice(2)
                : digits;
        if (national.length !== LIMITS.phone.digits) {
            return badRequest(
                res,
                "SELLER_INVALID_INPUT",
                "phone must be a 10-digit Indian mobile number.",
                { field: "phone" }
            );
        }
        return badRequest(
            res,
            "SELLER_INVALID_INPUT",
            "Indian mobile numbers start with 6, 7, 8, or 9.",
            { field: "phone" }
        );
    }
    req.body.phone = normalizedPhone;

    /* ---- Password (required) ---- */
    if (body.password === undefined || body.password === null) {
        return badRequest(
            res,
            "SELLER_INVALID_INPUT",
            "password is required.",
            { field: "password" }
        );
    }
    if (!isPlainString(body.password)) {
        return badRequest(
            res,
            "SELLER_INVALID_INPUT",
            "password must be a string.",
            { field: "password" }
        );
    }
    if (body.password.length < LIMITS.password.min) {
        return badRequest(
            res,
            "SELLER_INVALID_INPUT",
            `password must be at least ${LIMITS.password.min} characters.`,
            { field: "password" }
        );
    }
    if (body.password.length > LIMITS.password.max) {
        return badRequest(
            res,
            "SELLER_INVALID_INPUT",
            `password must be at most ${LIMITS.password.max} characters (bcrypt limit).`,
            { field: "password" }
        );
    }
    /* Leave req.body.password as-is — the controller hashes it. */

    return next();
}

/* =========================================================
   LIST QUERY VALIDATOR
   ---------------------------------------------------------
   ✅ NOTE: `q` is NOT escaped for SQL LIKE wildcards
   (`%`, `_`). Handlers that pass `q` into a `LIKE`/`ILIKE`
   clause MUST escape those characters (or use
   Sequelize's `Op.substring` with a parameterized value).
========================================================= */

const LIST_ALLOWED_KEYS = Object.freeze([
    "page",
    "limit",
    "status",
    "q",
    "sort",
]);

function validateListQuery(req, res, next) {
    const query = req.query || {};

    const extra = Object.keys(query).filter(
        (k) => !LIST_ALLOWED_KEYS.includes(k)
    );
    if (extra.length > 0) {
        return badRequest(
            res,
            "SELLER_INVALID_QUERY",
            `Unexpected query parameters: ${extra.join(", ")}.`
        );
    }

    /* ---- page ---- */
    let page = 1;
    if (query.page !== undefined && query.page !== "") {
        const raw = String(query.page).trim();
        if (!/^\d+$/.test(raw)) {
            return badRequest(
                res,
                "SELLER_INVALID_QUERY",
                "page must be a positive integer."
            );
        }
        const n = Number(raw);
        if (
            !Number.isSafeInteger(n) ||
            n < LIMITS.list.page.min ||
            n > LIMITS.list.page.max
        ) {
            return badRequest(
                res,
                "SELLER_INVALID_QUERY",
                `page must be between ${LIMITS.list.page.min} and ${LIMITS.list.page.max}.`
            );
        }
        page = n;
    }

    /* ---- limit ---- */
    let limit = 20;
    if (query.limit !== undefined && query.limit !== "") {
        const raw = String(query.limit).trim();
        if (!/^\d+$/.test(raw)) {
            return badRequest(
                res,
                "SELLER_INVALID_QUERY",
                "limit must be a positive integer."
            );
        }
        const n = Number(raw);
        if (
            !Number.isSafeInteger(n) ||
            n < LIMITS.list.limit.min ||
            n > LIMITS.list.limit.max
        ) {
            return badRequest(
                res,
                "SELLER_INVALID_QUERY",
                `limit must be between ${LIMITS.list.limit.min} and ${LIMITS.list.limit.max}.`
            );
        }
        limit = n;
    }

    /* ---- status ---- */
    let status = null;
    if (query.status !== undefined && query.status !== "") {
        if (typeof query.status !== "string") {
            return badRequest(
                res,
                "SELLER_INVALID_QUERY",
                "status must be a string."
            );
        }

        const clean = query.status.trim().toLowerCase();

        if (!ALLOWED_LIST_STATUSES.includes(clean)) {
            return badRequest(
                res,
                "SELLER_INVALID_QUERY",
                `status must be one of: ${ALLOWED_LIST_STATUSES.join(", ")}.`
            );
        }
        status = clean;
    }

    /* ---- q (search) ---- */
    let q = null;
    if (query.q !== undefined && query.q !== "") {
        if (typeof query.q !== "string") {
            return badRequest(
                res,
                "SELLER_INVALID_QUERY",
                "q must be a string."
            );
        }

        const clean = query.q.trim();

        if (
            clean.length < LIMITS.list.q.min ||
            clean.length > LIMITS.list.q.max
        ) {
            return badRequest(
                res,
                "SELLER_INVALID_QUERY",
                `q must be between ${LIMITS.list.q.min} and ${LIMITS.list.q.max} characters.`
            );
        }

        if (CONTROL_CHARACTER_REGEX.test(clean)) {
            return badRequest(
                res,
                "SELLER_INVALID_QUERY",
                "q contains invalid control characters."
            );
        }

        q = clean;
    }

    /* ---- sort ---- */
    let sort = DEFAULT_SORT;
    if (query.sort !== undefined && query.sort !== "") {
        if (typeof query.sort !== "string") {
            return badRequest(
                res,
                "SELLER_INVALID_QUERY",
                "sort must be a string."
            );
        }

        const clean = query.sort.trim().toLowerCase();

        if (!ALLOWED_SORT_VALUES.includes(clean)) {
            return badRequest(
                res,
                "SELLER_INVALID_QUERY",
                `sort must be one of: ${ALLOWED_SORT_VALUES.join(", ")}.`
            );
        }
        sort = clean;
    }

    req.query.page = String(page);
    req.query.limit = String(limit);
    if (status !== null) req.query.status = status;
    else delete req.query.status;
    if (q !== null) req.query.q = q;
    else delete req.query.q;
    req.query.sort = sort;

    req.normalizedQuery = { page, limit, status, q, sort };

    return next();
}

/* =========================================================
   BULK ACTION VALIDATOR
   Body: { action: "approve"|"reject"|..., ids: [...], reason?: string }

   ✅ NOTE: on success `req.body.ids` is replaced with an
   array of `{ kind: "uuid" | "numeric", value: string }`
   objects (deduplicated by kind+value). Handlers must
   dispatch on `kind`.
========================================================= */

function validateBulkActionBody(req, res, next) {
    const body = req.body || {};

    const allowed = new Set(["action", "ids", "reason"]);
    const extra = Object.keys(body).filter((k) => !allowed.has(k));

    if (extra.length > 0) {
        return badRequest(
            res,
            "SELLER_INVALID_INPUT",
            `Unexpected fields: ${extra.join(", ")}.`
        );
    }

    if (!isPlainString(body.action)) {
        return badRequest(
            res,
            "SELLER_INVALID_INPUT",
            "action must be a string."
        );
    }

    const action = body.action.trim().toLowerCase();

    if (!ALLOWED_BULK_ACTIONS.includes(action)) {
        return badRequest(
            res,
            "SELLER_INVALID_INPUT",
            `action must be one of: ${ALLOWED_BULK_ACTIONS.join(", ")}.`
        );
    }

    if (!Array.isArray(body.ids) || body.ids.length === 0) {
        return badRequest(
            res,
            "SELLER_INVALID_INPUT",
            "ids must be a non-empty array."
        );
    }

    if (body.ids.length > LIMITS.bulk.max_ids) {
        return badRequest(
            res,
            "SELLER_INVALID_INPUT",
            `ids must contain at most ${LIMITS.bulk.max_ids} entries.`
        );
    }

    const parsed = [];
    const seen = new Set();

    for (const rawId of body.ids) {
        const candidate = parseSellerIdParam(rawId);
        if (!candidate) {
            return badRequest(
                res,
                "SELLER_INVALID_INPUT",
                `Invalid seller id in ids: ${String(rawId)}.`
            );
        }
        const key = `${candidate.kind}:${candidate.value}`;
        if (seen.has(key)) continue;
        seen.add(key);
        parsed.push(candidate);
    }

    const requiresReason = action === "reject" || action === "suspend";

    let reason = null;

    if (requiresReason) {
        if (body.reason === undefined || body.reason === null) {
            return badRequest(
                res,
                "SELLER_INVALID_INPUT",
                `reason is required when action is "${action}".`
            );
        }
        if (!isPlainString(body.reason)) {
            return badRequest(
                res,
                "SELLER_INVALID_INPUT",
                "reason must be a string."
            );
        }
        const clean = body.reason.trim();
        if (clean.length < LIMITS.reason.min) {
            return badRequest(
                res,
                "SELLER_INVALID_INPUT",
                `reason must be at least ${LIMITS.reason.min} characters.`
            );
        }
        if (clean.length > LIMITS.reason.max) {
            return badRequest(
                res,
                "SELLER_INVALID_INPUT",
                `reason must be at most ${LIMITS.reason.max} characters.`
            );
        }
        if (CONTROL_CHARACTER_REGEX.test(clean)) {
            return badRequest(
                res,
                "SELLER_INVALID_INPUT",
                "reason contains invalid control characters."
            );
        }
        reason = clean;
    } else if (body.reason !== undefined && body.reason !== null) {
        return badRequest(
            res,
            "SELLER_INVALID_INPUT",
            `reason is not allowed when action is "${action}".`
        );
    }

    req.body.action = action;
    req.body.ids = parsed;
    req.body.reason = reason;

    return next();
}

/* =========================================================
   IN-MEMORY RATE LIMITER
========================================================= */

const DEFAULT_RATE_LIMIT = Object.freeze({
    windowMs: 60 * 1000,
    max: 180,
    maxBuckets: 50000,
    key: "super_admin_sellers",
    onUnknownIp: "throttle",
});

const ALLOWED_ON_UNKNOWN_IP = Object.freeze([
    "throttle",
    "reject",
    "allow",
]);

function normalizeIp(value) {
    if (value === null || value === undefined) return null;
    const raw = String(value).trim();
    if (!raw) return null;

    const first = raw.split(",")[0].trim();
    if (!first) return null;

    const unbracketed =
        first.startsWith("[") && first.endsWith("]")
            ? first.slice(1, -1)
            : first;

    return unbracketed.startsWith("::ffff:")
        ? unbracketed.slice(7)
        : unbracketed;
}

function resolveClientIp(req) {
    if (!req) return "unknown";

    const fromReqIp = normalizeIp(req.ip);
    if (fromReqIp) return fromReqIp;

    const fromSocket = normalizeIp(req.socket?.remoteAddress);
    if (fromSocket) return fromSocket;

    const trustProxy =
        typeof req.app?.get === "function"
            ? req.app.get("trust proxy")
            : false;

    if (trustProxy) {
        const xff = req.headers?.["x-forwarded-for"];
        const fromXff = normalizeIp(xff);
        if (fromXff) return fromXff;
    }

    return "unknown";
}

function resolveSuperAdminBucketKey(req) {
    const sa = req.superAdmin;

    if (sa && typeof sa === "object") {
        if (typeof sa.uuid === "string" && sa.uuid) {
            return `super_admin:${sa.uuid}`;
        }
        if (typeof sa.id === "string" && sa.id) {
            return `super_admin:${sa.id}`;
        }
        if (
            typeof sa.userId === "number" &&
            Number.isInteger(sa.userId) &&
            sa.userId > 0
        ) {
            return `super_admin:user:${sa.userId}`;
        }
        if (typeof sa.email === "string" && sa.email) {
            return `super_admin:email:${sa.email.toLowerCase()}`;
        }
    }

    return `ip:${resolveClientIp(req)}`;
}

function makeRateLimiter(opts = {}) {
    const windowMs =
        Number.isFinite(opts.windowMs) && opts.windowMs > 0
            ? Math.trunc(opts.windowMs)
            : DEFAULT_RATE_LIMIT.windowMs;

    const max =
        Number.isFinite(opts.max) && opts.max > 0
            ? Math.trunc(opts.max)
            : DEFAULT_RATE_LIMIT.max;

    const maxBuckets =
        Number.isFinite(opts.maxBuckets) && opts.maxBuckets > 0
            ? Math.trunc(opts.maxBuckets)
            : DEFAULT_RATE_LIMIT.maxBuckets;

    const key =
        isPlainString(opts.key) && opts.key
            ? opts.key
            : DEFAULT_RATE_LIMIT.key;

    const onUnknownIp = ALLOWED_ON_UNKNOWN_IP.includes(opts.onUnknownIp)
        ? opts.onUnknownIp
        : DEFAULT_RATE_LIMIT.onUnknownIp;

    const keyGenerator =
        typeof opts.keyGenerator === "function"
            ? opts.keyGenerator
            : null;

    const skipIf =
        typeof opts.skipIf === "function" ? opts.skipIf : null;

    const buckets = new Map();

    const cleanupTimer = setInterval(() => {
        const now = Date.now();
        for (const [k, times] of buckets.entries()) {
            const kept = times.filter((t) => now - t < windowMs);
            if (kept.length === 0) {
                buckets.delete(k);
            } else {
                buckets.set(k, kept);
            }
        }
    }, windowMs);

    if (typeof cleanupTimer.unref === "function") {
        cleanupTimer.unref();
    }

    function evictOldestIfNeeded() {
        if (buckets.size <= maxBuckets) return;
        const oldestKey = buckets.keys().next().value;
        if (oldestKey !== undefined) buckets.delete(oldestKey);
    }

    function rateLimiter(req, res, next) {
        if (skipIf) {
            try {
                if (skipIf(req, res)) return next();
            } catch (skipError) {
                logger.warn("ratelimit.skipIf.error", {
                    error_message:
                        skipError?.message || String(skipError),
                });
            }
        }

        let bucketKey;

        if (keyGenerator) {
            try {
                const custom = keyGenerator(req);
                bucketKey =
                    typeof custom === "string" && custom
                        ? custom
                        : resolveSuperAdminBucketKey(req);
            } catch (genError) {
                logger.warn("ratelimit.keyGenerator.error", {
                    error_message:
                        genError?.message || String(genError),
                });
                bucketKey = resolveSuperAdminBucketKey(req);
            }
        } else {
            bucketKey = resolveSuperAdminBucketKey(req);
        }

        const isUnknown = bucketKey === "ip:unknown";

        if (isUnknown && onUnknownIp === "allow") {
            return next();
        }

        if (isUnknown && onUnknownIp === "reject") {
            return forbidden(
                res,
                "SUPER_ADMIN_RATE_LIMIT_UNKNOWN_IP",
                "Unable to determine client identity for rate limiting."
            );
        }

        const now = Date.now();
        const times = (buckets.get(bucketKey) || []).filter(
            (t) => now - t < windowMs
        );

        if (times.length >= max) {
            const oldest = times[0];
            const retryAfterSec = Math.max(
                1,
                Math.ceil((windowMs - (now - oldest)) / 1000)
            );

            setNoStore(res);
            res.set("Retry-After", String(retryAfterSec));

            logger.warn("ratelimit.blocked", {
                bucket_key: bucketKey,
                limit_key: key,
                retry_after_seconds: retryAfterSec,
            });

            return res.status(429).json({
                success: false,
                code: "SUPER_ADMIN_RATE_LIMITED",
                message: "Too many requests. Please try again later.",
                retry_after_seconds: retryAfterSec,
                limit_key: key,
            });
        }

        times.push(now);
        buckets.set(bucketKey, times);
        evictOldestIfNeeded();

        return next();
    }

    rateLimiter.stop = function stop() {
        if (cleanupTimer) {
            clearInterval(cleanupTimer);
            cleanupTimer = null;
        }
        buckets.clear();
    };

    rateLimiter.config = Object.freeze({
        windowMs,
        max,
        maxBuckets,
        key,
        onUnknownIp,
    });

    return rateLimiter;
}

/* =========================================================
   AUDIT CONTEXT ATTACHER
   ---------------------------------------------------------
   Usage (in a super-admin route):

     router.post(
       "/:id/approve",
       requireJsonBody,
       validateSellerIdParam,
       validateApproveSellerBody,
       attachAuditContext("superadmin.seller.approve", {
         permission: "superadmin.seller.approve",
         targetType: "seller",
       }),
       controller.approve
     );

   The handler can then do:

     await SuperAdminAuditLog.tryAppend({
       ...req.auditContext,
       success: true,
       statusCode: 200,
       res,
     });

   🔴 FIX: the action is validated against ACTION_REGEX at
   construction time, so a malformed value (colon-delimited,
   uppercase, etc.) throws here instead of silently dropping
   every audit row at write time.
========================================================= */

function attachAuditContext(action, opts = {}) {
    if (!isPlainString(action) || !action.trim()) {
        throw new Error(
            "attachAuditContext: action must be a non-empty string."
        );
    }

    const normalizedAction = action.trim().toLowerCase();

    if (!ACTION_REGEX.test(normalizedAction)) {
        throw new Error(
            `attachAuditContext: action "${action}" does not match the ` +
            `required "resource.verb" format (${ACTION_REGEX}).`
        );
    }

    const permissionUsed =
        isPlainString(opts.permission) && opts.permission
            ? opts.permission
            : null;

    const targetType =
        isPlainString(opts.targetType) && opts.targetType
            ? opts.targetType
            : "seller";

    const targetRole =
        isPlainString(opts.targetRole) && opts.targetRole
            ? opts.targetRole
            : "seller";

    return function auditContextMiddleware(req, _res, next) {
        const sellerId = req.sellerId
            ? req.sellerId.value
            : req.params?.id ?? null;

        req.auditContext = Object.freeze({
            action: normalizedAction,
            permissionUsed,
            targetType,
            targetId: sellerId,
            targetRole,
            superAdmin: req.superAdmin || null,
            req,
        });

        return next();
    };
}

/* =========================================================
   EXPORTS
========================================================= */

module.exports = {
    /* Constants */
    LIMITS,
    DEFAULT_RATE_LIMIT,
    DEFAULT_SORT,
    ALLOWED_ON_UNKNOWN_IP,
    ALLOWED_LIST_STATUSES,
    ALLOWED_SORT_VALUES,
    ALLOWED_BULK_ACTIONS,
    LIST_ALLOWED_KEYS,
    ACTION_REGEX,

    /* Validators */
    requireJsonBody,
    validateSellerIdParam,
    validateEmptyBody,
    validateRejectSellerBody,
    validateSuspendSellerBody,
    validateApproveSellerBody,
    validateReinstateSellerBody,
    validateSeedSellerBody,
    validateListQuery,
    validateBulkActionBody,

    /* Factories / helpers */
    makeRateLimiter,
    attachAuditContext,

    /* Exposed for tests / composition */
    parseContentType,
    normalizeIp,
    resolveClientIp,
    resolveSuperAdminBucketKey,
    isValidSellerId,
    parseSellerIdParam,
    normalizeSeedPhone,
    logger,
};