"use strict";

/* =========================================================
   SJR CROWNIA
   ADMIN CATEGORY INPUT VALIDATION + RATE LIMIT

   FILE:
   src/middleware/admin/validateAdminCategoryInput.js

   FIXES IN THIS REVISION (round 4)
   ---------------------------------------------------------
   • 🆕 ADDED: `validateBulkRestoreBody` — validates
     `{ ids: [...] }` for `POST /categories/bulk-restore`
     (service rev 3 `bulkRestore`). Enforces max 200 ids,
     UUID v4, no duplicates, no unknown fields.

   • 🆕 ADDED: `validateHardDeleteBody` — validates the
     optional `{ reason }` body for
     `DELETE /categories/:id` (service rev 3 `hardDelete`).
     Reason must be non-empty text ≤ 500 chars. Empty /
     undefined body is allowed.

   • 🔴 FIX (`parentId="null"`): `validateListQuery` now
     converts the literal string `"null"` to `null` so the
     service treats it as "root categories only" instead of
     receiving a garbage string and throwing
     `CATEGORY_PARENT_ID_INVALID`. Also normalizes `""` to
     `null`.

   • 🔴 FIX (`isValidCategoryLevel` crash-proof): when the
     constants module does not export `isValidCategoryLevel`,
     a local fallback is used. Previously the destructured
     `undefined` would throw on call.

   • 🔴 FIX (safe level constants in messages): the level
     error messages now use `SAFE_LEVEL_MIN` / `SAFE_LEVEL_MAX`
     (with safe fallbacks) so a partially-exported constants
     module cannot produce `"between undefined and undefined"`.

   • 🔴 FIX (unknown-IP retry): the `onUnknownIp: "reject"`
     path now advertises `Retry-After` = `ceil(windowMs/1000)`
     instead of hard-coding 60. `X-RateLimit-Reset` uses the
     same value.

   • 🔴 FIX (`parentId=""` on create): `checkParentId` now
     normalizes an empty-string `parentId` to `null` on the
     body so downstream code sees a consistent value.

   • 🔴 FIX (`search` normalization): `validateListQuery`
     trims `req.query.search` when valid, matching the
     documented "validated + normalized" contract.

   • 🆕 ADDED: `BULK_RESTORE_LIMITS` and `HARD_DELETE_LIMITS`
     constants for the two new endpoints.

   • 🆕 ADDED: `AUTH_PREREQUISITE` documentation constant so
     route-chain owners can see the required prior middleware
     without reading the source.

   PRESERVED FROM ROUND 3
   ---------------------------------------------------------
   • Rate-limiter bucket preservation on the block path.
   • Unknown-IP emit of `X-RateLimit-*` + `Retry-After`.
   • Crash-proofed `CATEGORY_ERROR_CODES` / `CATEGORY_LEVELS`
     destructuring defaults.
   • `let cleanupTimer` (so `.unref()` and `.stop()` work).
   • Generic `CATEGORY_INVALID_INPUT` for body / boolean /
     reorder errors.
   • `active` / `isActive`, `locked` / `isLocked` aliases +
     write-back.
   • 429 for unknown-IP reject.
   • Self-parent rejection.
   • LRU touch on success.
   • `logAt` JSON.stringify guard.
   • `X-RateLimit-*` on success + blocked paths.
   • `request_id` in every error body.
   • Optional `req` on `checkParentId`.
   • `_resetForTests()`.
   • `resolveAdminBucketKey` principal fallbacks.

   AUTH PREREQUISITE
   ---------------------------------------------------------
   Every route using this middleware MUST first pass through
   an auth gate that sets:

     req.authUserId   (integer > 0)
     req.isAdmin      (true)
     req.authRole     (e.g. "ADMIN" | "SUPERADMIN")

   This middleware does NOT verify authorization — it trusts
   the upstream gate. Service rev 3 uses `isAdmin` / `role`
   to forward to the model's auth layer.

   SERVICE CONTRACT NOTE
   ---------------------------------------------------------
   `CREATE_ALLOWED_FIELDS` and `UPDATE_ALLOWED_FIELDS`
   intentionally permit `isLocked`, `level`, `isActive`,
   and (update-only) `parentId`. Service rev 3 `updateCategory`
   currently rejects these fields, and `createCategory`
   ignores `isLocked` / `level`. The **controller** must
   therefore dispatch them to dedicated endpoints:

     isActive  → activateCategory / deactivateCategory
     isLocked  → lockCategory / unlockCategory
     parentId  → (no current service; needs `moveCategory`)
     level     → rejected at service (calculated from parent)

   This middleware keeps them in its allowlist so admin's
   full-control contract (state diagram) is expressible
   once the service grows the endpoints.
========================================================= */

const {
    CATEGORY_LEVELS = {},
    CATEGORY_MAX_LEVEL,
    CATEGORY_NAME_MIN_LENGTH,
    CATEGORY_NAME_MAX_LENGTH,
    CATEGORY_NAME_REGEX,
    CATEGORY_DESCRIPTION_MAX_LENGTH,
    CATEGORY_IMAGE_MAX_LENGTH,
    CATEGORY_ERROR_CODES = {},
    isValidCategoryLevel,
} = require(
    "../../../constants/seller/category/categoryConstants"
);

/* =========================================================
   ERROR CODE FALLBACKS
========================================================= */

const CODE_INVALID_INPUT =
    (CATEGORY_ERROR_CODES &&
        CATEGORY_ERROR_CODES.CATEGORY_INVALID_INPUT) ||
    "CATEGORY_INVALID_INPUT";

const CODE_INVALID_ID = "CATEGORY_INVALID_ID";
const CODE_INVALID_QUERY = "CATEGORY_INVALID_QUERY";
const CODE_RATE_LIMITED = "ADMIN_RATE_LIMITED";
const CODE_RATE_LIMITED_UNKNOWN = "ADMIN_RATE_LIMITED_UNKNOWN_IP";
const CODE_UNSUPPORTED_MEDIA_TYPE = "ADMIN_UNSUPPORTED_MEDIA_TYPE";

/* =========================================================
   LIMITS
========================================================= */

const LIMITS = Object.freeze({
    name: {
        min: CATEGORY_NAME_MIN_LENGTH,
        max: CATEGORY_NAME_MAX_LENGTH,
    },
    description: { min: 0, max: CATEGORY_DESCRIPTION_MAX_LENGTH },
    image:       { min: 0, max: CATEGORY_IMAGE_MAX_LENGTH },
    order:       { min: 0, max: 100000 },
    reorder:     { min: 1, max: 500 },

    list: {
        page: { min: 1, max: 100000 },
        limit: { min: 1, max: 200 },
        search: { min: 0, max: 180 },
    },
});

/* 🆕 dedicated limits for the two service-rev-3 endpoints. */
const BULK_RESTORE_LIMITS = Object.freeze({
    ids: { min: 1, max: 200 },
});

const HARD_DELETE_LIMITS = Object.freeze({
    reason: { min: 1, max: 500 },
});

const UUID_V4 =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/* Absolute HTTP URL or root-relative path (no "//" host). */
const IMAGE_PATH_REGEX =
    /^(https?:\/\/[^\s]+|\/(?!\/)[^\s\\]+)$/i;

/* Control characters except tab (0x09), LF (0x0A), CR (0x0D). */
const CONTROL_CHARACTER_REGEX =
    /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

const SAFE_NAME_REGEX =
    CATEGORY_NAME_REGEX instanceof RegExp
        ? CATEGORY_NAME_REGEX
        : /^[A-Za-z0-9À-ÿ\u0100-\uFFFF][A-Za-z0-9À-ÿ\u0100-\uFFFF\s&'().,\-/]*$/;

/* 🔴 FIX: crash-proof level constants + validator. */
const SAFE_LEVEL_MIN =
    Number.isInteger(CATEGORY_LEVELS?.CATEGORY)
        ? CATEGORY_LEVELS.CATEGORY
        : 0;

const SAFE_LEVEL_MAX =
    Number.isInteger(CATEGORY_MAX_LEVEL)
        ? CATEGORY_MAX_LEVEL
        : 2;

const safeIsValidCategoryLevel =
    typeof isValidCategoryLevel === "function"
        ? isValidCategoryLevel
        : (lvl) =>
              Number.isInteger(lvl) &&
              lvl >= SAFE_LEVEL_MIN &&
              lvl <= SAFE_LEVEL_MAX;

/* =========================================================
   AUTH PREREQUISITE (documentation constant)
========================================================= */

const AUTH_PREREQUISITE = Object.freeze({
    requiresAuthGate: true,
    setsOnRequest: ["authUserId", "isAdmin", "authRole"],
    note:
        "Mount a route-level auth middleware that sets req.authUserId, req.isAdmin, req.authRole before this module's validators run.",
});

/* =========================================================
   METHOD SETS
========================================================= */

const BODY_METHODS = Object.freeze(["POST", "PUT", "PATCH"]);
const NO_BODY_METHODS = Object.freeze([
    "GET",
    "HEAD",
    "OPTIONS",
    "DELETE",
]);

/* =========================================================
   LOGGER
========================================================= */

const LOG_SILENT =
    String(process.env.ADMIN_CATEGORY_LOG_SILENT || "false")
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

const LOGGER_PREFIX = "[ADMIN_CATEGORY_MW]";

function logAt(level, event, payload) {
    if (LOG_SILENT) return;
    if (LOG_LEVELS[level] > LOG_LEVEL) return;

    const line = {
        ts: new Date().toISOString(),
        level,
        event,
        ...(payload && typeof payload === "object" ? payload : {}),
    };

    let text;
    try {
        text = JSON.stringify(line);
    } catch {
        text = JSON.stringify({
            ts: line.ts,
            level: line.level,
            event: line.event,
            serialization_error: true,
        });
    }

    const method =
        level === "error" ? "error" : level === "warn" ? "warn" : "log";

    // eslint-disable-next-line no-console
    console[method](LOGGER_PREFIX, text);
}

const logger = {
    error: (event, payload) => logAt("error", event, payload),
    warn: (event, payload) => logAt("warn", event, payload),
    info: (event, payload) => logAt("info", event, payload),
    debug: (event, payload) => logAt("debug", event, payload),
};

/* =========================================================
   HELPERS
========================================================= */

function isPlainString(value) {
    return typeof value === "string";
}

function isPlainObject(value) {
    if (value === null || typeof value !== "object") return false;
    const proto = Object.getPrototypeOf(value);
    return proto === Object.prototype || proto === null;
}

function setNoStore(res) {
    if (typeof res?.set !== "function") return;
    res.set(
        "Cache-Control",
        "no-store, no-cache, must-revalidate, private"
    );
    res.set("Pragma", "no-cache");
}

function withRequestId(body, req) {
    if (req && req.id) {
        body.request_id = String(req.id).slice(0, 128);
    }
    return body;
}

function parseContentType(headerValue) {
    if (typeof headerValue !== "string") return "";
    return headerValue.split(";")[0].trim().toLowerCase();
}

function isJsonMediaType(headerValue) {
    const mediaType = parseContentType(headerValue);
    if (!mediaType) return false;
    if (mediaType === "application/json") return true;
    return mediaType.endsWith("+json");
}

function requestHasBody(req) {
    if (!req) return false;
    const headers = req.headers || {};
    const contentLength = Number(headers["content-length"] || 0);
    if (contentLength > 0) return true;
    if (headers["transfer-encoding"]) return true;
    if (isPlainObject(req.body) && Object.keys(req.body).length > 0) {
        return true;
    }
    return false;
}

function badRequest(res, code, message, req = null) {
    setNoStore(res);
    return res.status(400).json(
        withRequestId({ success: false, code, message }, req)
    );
}

function unsupportedMediaType(res, message, req = null) {
    setNoStore(res);
    return res.status(415).json(
        withRequestId(
            {
                success: false,
                code: CODE_UNSUPPORTED_MEDIA_TYPE,
                message,
            },
            req
        )
    );
}

/* =========================================================
   JSON BODY GUARD
========================================================= */

function requireJsonBody(req, res, next) {
    const method = String(req?.method || "").toUpperCase();
    const headers = req?.headers || {};

    if (NO_BODY_METHODS.includes(method)) {
        if (method === "DELETE" && requestHasBody(req)) {
            if (!isJsonMediaType(headers["content-type"])) {
                return unsupportedMediaType(
                    res,
                    "Content-Type must be application/json.",
                    req
                );
            }
        }
        if (req.body === undefined || req.body === null) {
            req.body = {};
        }
        setNoStore(res);
        return next();
    }

    if (!BODY_METHODS.includes(method)) {
        setNoStore(res);
        return next();
    }

    if (!isJsonMediaType(headers["content-type"])) {
        return unsupportedMediaType(
            res,
            "Content-Type must be application/json.",
            req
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
            CODE_INVALID_INPUT,
            "Request body must be a JSON object.",
            req
        );
    }

    setNoStore(res);
    return next();
}

/* =========================================================
   PARAM VALIDATION
========================================================= */

function validateCategoryIdParam(req, res, next) {
    const raw = req.params?.id;

    if (!isPlainString(raw)) {
        return badRequest(
            res,
            CODE_INVALID_ID,
            "Category id must be a valid UUID v4.",
            req
        );
    }

    const clean = raw.trim().toLowerCase();

    if (!UUID_V4.test(clean)) {
        return badRequest(
            res,
            CODE_INVALID_ID,
            "Category id must be a valid UUID v4.",
            req
        );
    }

    req.params.id = clean;

    return next();
}

/* =========================================================
   FIELD CHECKS
========================================================= */

function checkName(body, res, req = null) {
    if (!isPlainString(body.name)) {
        return badRequest(
            res,
            CATEGORY_ERROR_CODES.CATEGORY_NAME_REQUIRED ||
                "CATEGORY_NAME_REQUIRED",
            "name is required and must be a string.",
            req
        );
    }

    const name = body.name.trim();

    if (name.length < LIMITS.name.min) {
        return badRequest(
            res,
            CATEGORY_ERROR_CODES.CATEGORY_NAME_TOO_SHORT ||
                "CATEGORY_NAME_TOO_SHORT",
            `name must be at least ${LIMITS.name.min} characters.`,
            req
        );
    }

    if (name.length > LIMITS.name.max) {
        return badRequest(
            res,
            CATEGORY_ERROR_CODES.CATEGORY_NAME_TOO_LONG ||
                "CATEGORY_NAME_TOO_LONG",
            `name must be at most ${LIMITS.name.max} characters.`,
            req
        );
    }

    if (CONTROL_CHARACTER_REGEX.test(name)) {
        return badRequest(
            res,
            CATEGORY_ERROR_CODES.CATEGORY_NAME_INVALID ||
                "CATEGORY_NAME_INVALID",
            "name contains invalid control characters.",
            req
        );
    }

    if (!SAFE_NAME_REGEX.test(name)) {
        return badRequest(
            res,
            CATEGORY_ERROR_CODES.CATEGORY_NAME_INVALID ||
                "CATEGORY_NAME_INVALID",
            "name contains unsupported characters.",
            req
        );
    }

    body.name = name;
    return null;
}

function checkDescription(body, res, req = null) {
    if (body.description === undefined || body.description === null) {
        return null;
    }

    if (!isPlainString(body.description)) {
        return badRequest(
            res,
            CATEGORY_ERROR_CODES.CATEGORY_DESCRIPTION_INVALID ||
                "CATEGORY_DESCRIPTION_INVALID",
            "description must be a string.",
            req
        );
    }

    const trimmedLength = body.description.trim().length;

    if (trimmedLength > LIMITS.description.max) {
        return badRequest(
            res,
            CATEGORY_ERROR_CODES.CATEGORY_DESCRIPTION_TOO_LONG ||
                "CATEGORY_DESCRIPTION_TOO_LONG",
            `description must be at most ${LIMITS.description.max} characters.`,
            req
        );
    }

    const clean = body.description.trim();
    body.description = clean.length === 0 ? null : clean;
    return null;
}

function checkImage(body, res, req = null) {
    if (body.image === undefined || body.image === null) {
        return null;
    }

    if (!isPlainString(body.image)) {
        return badRequest(
            res,
            CATEGORY_ERROR_CODES.CATEGORY_IMAGE_INVALID ||
                "CATEGORY_IMAGE_INVALID",
            "image must be a string.",
            req
        );
    }

    const clean = body.image.trim();

    if (clean.length === 0) {
        body.image = null;
        return null;
    }

    if (clean.length > LIMITS.image.max) {
        return badRequest(
            res,
            CATEGORY_ERROR_CODES.CATEGORY_IMAGE_TOO_LARGE ||
                "CATEGORY_IMAGE_TOO_LARGE",
            `image must be at most ${LIMITS.image.max} characters.`,
            req
        );
    }

    if (!IMAGE_PATH_REGEX.test(clean)) {
        return badRequest(
            res,
            CATEGORY_ERROR_CODES.CATEGORY_IMAGE_INVALID ||
                "CATEGORY_IMAGE_INVALID",
            "image must be a valid HTTP/HTTPS URL or root-relative path.",
            req
        );
    }

    body.image = clean;
    return null;
}

function checkParentId(body, res, req = null) {
    /* 🔴 FIX: normalize "" → null so downstream sees a
       consistent value. */
    if (body.parentId === "" || body.parentId === undefined) {
        body.parentId = null;
        return null;
    }

    if (body.parentId === null) {
        return null;
    }

    if (!isPlainString(body.parentId)) {
        return badRequest(
            res,
            CATEGORY_ERROR_CODES.CATEGORY_INVALID_PARENT ||
                "CATEGORY_INVALID_PARENT",
            "parentId must be a valid UUID v4 or null.",
            req
        );
    }

    const clean = body.parentId.trim().toLowerCase();

    if (!UUID_V4.test(clean)) {
        return badRequest(
            res,
            CATEGORY_ERROR_CODES.CATEGORY_INVALID_PARENT ||
                "CATEGORY_INVALID_PARENT",
            "parentId must be a valid UUID v4 or null.",
            req
        );
    }

    const selfId =
        req && typeof req.params?.id === "string"
            ? req.params.id.trim().toLowerCase()
            : null;

    if (selfId && selfId === clean) {
        return badRequest(
            res,
            CATEGORY_ERROR_CODES.CATEGORY_INVALID_PARENT ||
                "CATEGORY_INVALID_PARENT",
            "parentId cannot reference the category itself.",
            req
        );
    }

    body.parentId = clean;
    return null;
}

function checkLevel(body, res, req = null) {
    if (body.level === undefined || body.level === null || body.level === "") {
        return null;
    }

    /* 🔴 FIX: safe message constants + safe validator. */
    if (typeof body.level !== "number" || !Number.isInteger(body.level)) {
        return badRequest(
            res,
            CATEGORY_ERROR_CODES.CATEGORY_INVALID_LEVEL ||
                "CATEGORY_INVALID_LEVEL",
            `level must be an integer between ${SAFE_LEVEL_MIN} and ${SAFE_LEVEL_MAX}.`,
            req
        );
    }

    if (!safeIsValidCategoryLevel(body.level)) {
        return badRequest(
            res,
            CATEGORY_ERROR_CODES.CATEGORY_INVALID_LEVEL ||
                "CATEGORY_INVALID_LEVEL",
            `level must be an integer between ${SAFE_LEVEL_MIN} and ${SAFE_LEVEL_MAX}.`,
            req
        );
    }

    return null;
}

function checkBooleanField(body, res, field, req = null) {
    if (body[field] === undefined || body[field] === null) {
        return null;
    }

    const raw = body[field];

    if (typeof raw === "boolean") {
        return null;
    }

    if (typeof raw === "number") {
        if (raw === 1) { body[field] = true; return null; }
        if (raw === 0) { body[field] = false; return null; }
    }

    if (typeof raw === "string") {
        const lower = raw.trim().toLowerCase();
        if (lower === "true" || lower === "1") { body[field] = true; return null; }
        if (lower === "false" || lower === "0") { body[field] = false; return null; }
    }

    return badRequest(
        res,
        CODE_INVALID_INPUT,
        `${field} must be a boolean (true/false).`,
        req
    );
}

/* =========================================================
   CREATE VALIDATOR
========================================================= */

const CREATE_ALLOWED_FIELDS = new Set([
    "name",
    "description",
    "image",
    "parentId",
    "level",
    "isActive",
    "isLocked",
]);

function validateCreateCategoryBody(req, res, next) {
    const body = req.body || {};

    const extra = Object.keys(body).filter(
        (k) => !CREATE_ALLOWED_FIELDS.has(k)
    );
    if (extra.length > 0) {
        return badRequest(
            res,
            CODE_INVALID_INPUT,
            `Unexpected fields: ${extra.join(", ")}.`,
            req
        );
    }

    let err;

    err = checkName(body, res, req);
    if (err) return err;

    err = checkDescription(body, res, req);
    if (err) return err;

    err = checkImage(body, res, req);
    if (err) return err;

    err = checkParentId(body, res, req);
    if (err) return err;

    err = checkLevel(body, res, req);
    if (err) return err;

    err = checkBooleanField(body, res, "isActive", req);
    if (err) return err;

    err = checkBooleanField(body, res, "isLocked", req);
    if (err) return err;

    return next();
}

/* =========================================================
   UPDATE VALIDATOR
========================================================= */

const UPDATE_ALLOWED_FIELDS = new Set([
    "name",
    "description",
    "image",
    "parentId",
    "level",
    "isActive",
    "isLocked",
]);

function validateUpdateCategoryBody(req, res, next) {
    const body = req.body || {};

    const extra = Object.keys(body).filter(
        (k) => !UPDATE_ALLOWED_FIELDS.has(k)
    );
    if (extra.length > 0) {
        return badRequest(
            res,
            CODE_INVALID_INPUT,
            `Unexpected fields: ${extra.join(", ")}.`,
            req
        );
    }

    if (Object.keys(body).length === 0) {
        return badRequest(
            res,
            CODE_INVALID_INPUT,
            "At least one field must be provided to update.",
            req
        );
    }

    let err;

    if (body.name !== undefined) {
        err = checkName(body, res, req);
        if (err) return err;
    }

    err = checkDescription(body, res, req);
    if (err) return err;

    err = checkImage(body, res, req);
    if (err) return err;

    err = checkParentId(body, res, req);
    if (err) return err;

    err = checkLevel(body, res, req);
    if (err) return err;

    err = checkBooleanField(body, res, "isActive", req);
    if (err) return err;

    err = checkBooleanField(body, res, "isLocked", req);
    if (err) return err;

    return next();
}

/* =========================================================
   REORDER VALIDATOR
========================================================= */

function validateReorderCategoriesBody(req, res, next) {
    const body = req.body || {};

    const allowed = new Set(["order"]);
    const extra = Object.keys(body).filter((k) => !allowed.has(k));

    if (extra.length > 0) {
        return badRequest(
            res,
            CODE_INVALID_INPUT,
            `Unexpected fields: ${extra.join(", ")}.`,
            req
        );
    }

    if (!Array.isArray(body.order)) {
        return badRequest(
            res,
            CODE_INVALID_INPUT,
            "order must be an array of { id, order }.",
            req
        );
    }

    if (body.order.length < LIMITS.reorder.min) {
        return badRequest(
            res,
            CODE_INVALID_INPUT,
            `order must contain at least ${LIMITS.reorder.min} entr${
                LIMITS.reorder.min === 1 ? "y" : "ies"
            }.`,
            req
        );
    }

    if (body.order.length > LIMITS.reorder.max) {
        return badRequest(
            res,
            CODE_INVALID_INPUT,
            `order may contain at most ${LIMITS.reorder.max} entries.`,
            req
        );
    }

    const seen = new Set();
    const cleaned = [];

    for (let i = 0; i < body.order.length; i += 1) {
        const entry = body.order[i];

        if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
            return badRequest(
                res,
                CODE_INVALID_INPUT,
                `order[${i}] must be an object.`,
                req
            );
        }

        const extraKeys = Object.keys(entry).filter(
            (k) => k !== "id" && k !== "order"
        );
        if (extraKeys.length > 0) {
            return badRequest(
                res,
                CODE_INVALID_INPUT,
                `order[${i}] contains unexpected fields: ${extraKeys.join(", ")}.`,
                req
            );
        }

        if (!isPlainString(entry.id)) {
            return badRequest(
                res,
                CODE_INVALID_INPUT,
                `order[${i}].id must be a valid UUID v4.`,
                req
            );
        }

        const id = entry.id.trim().toLowerCase();

        if (!UUID_V4.test(id)) {
            return badRequest(
                res,
                CODE_INVALID_INPUT,
                `order[${i}].id must be a valid UUID v4.`,
                req
            );
        }

        if (
            typeof entry.order !== "number" ||
            !Number.isInteger(entry.order)
        ) {
            return badRequest(
                res,
                CODE_INVALID_INPUT,
                `order[${i}].order must be an integer between ${LIMITS.order.min} and ${LIMITS.order.max}.`,
                req
            );
        }

        if (
            entry.order < LIMITS.order.min ||
            entry.order > LIMITS.order.max
        ) {
            return badRequest(
                res,
                CODE_INVALID_INPUT,
                `order[${i}].order must be between ${LIMITS.order.min} and ${LIMITS.order.max}.`,
                req
            );
        }

        if (seen.has(id)) {
            return badRequest(
                res,
                CODE_INVALID_INPUT,
                `Duplicate category id: ${id}.`,
                req
            );
        }

        seen.add(id);
        cleaned.push({ id, order: entry.order });
    }

    req.body.order = cleaned;

    return next();
}

/* =========================================================
   🆕 BULK RESTORE VALIDATOR
   Body: { ids: [uuid, ...] }  (max 200, UUID v4, no dupes)
========================================================= */

function validateBulkRestoreBody(req, res, next) {
    const body = req.body || {};

    const extra = Object.keys(body).filter((k) => k !== "ids");
    if (extra.length > 0) {
        return badRequest(
            res,
            CODE_INVALID_INPUT,
            `Unexpected fields: ${extra.join(", ")}.`,
            req
        );
    }

    if (!Array.isArray(body.ids)) {
        return badRequest(
            res,
            CODE_INVALID_INPUT,
            "ids must be an array of category UUIDs.",
            req
        );
    }

    if (body.ids.length < BULK_RESTORE_LIMITS.ids.min) {
        return badRequest(
            res,
            CODE_INVALID_INPUT,
            `ids must contain at least ${BULK_RESTORE_LIMITS.ids.min} entr${
                BULK_RESTORE_LIMITS.ids.min === 1 ? "y" : "ies"
            }.`,
            req
        );
    }

    if (body.ids.length > BULK_RESTORE_LIMITS.ids.max) {
        return badRequest(
            res,
            CODE_INVALID_INPUT,
            `ids may contain at most ${BULK_RESTORE_LIMITS.ids.max} entries.`,
            req
        );
    }

    const seen = new Set();
    const cleaned = [];

    for (let i = 0; i < body.ids.length; i += 1) {
        const raw = body.ids[i];

        if (!isPlainString(raw)) {
            return badRequest(
                res,
                CODE_INVALID_INPUT,
                `ids[${i}] must be a valid UUID v4.`,
                req
            );
        }

        const id = raw.trim().toLowerCase();

        if (!UUID_V4.test(id)) {
            return badRequest(
                res,
                CODE_INVALID_INPUT,
                `ids[${i}] must be a valid UUID v4.`,
                req
            );
        }

        if (seen.has(id)) {
            return badRequest(
                res,
                CODE_INVALID_INPUT,
                `Duplicate category id: ${id}.`,
                req
            );
        }

        seen.add(id);
        cleaned.push(id);
    }

    req.body.ids = cleaned;

    return next();
}

/* =========================================================
   🆕 HARD DELETE BODY VALIDATOR
   Body: { reason?: string }  (optional, ≤ 500 chars)
========================================================= */

function validateHardDeleteBody(req, res, next) {
    const body = req.body;

    if (body === undefined || body === null) {
        if (req) req.body = {};
        return next();
    }

    if (!isPlainObject(body)) {
        return badRequest(
            res,
            CODE_INVALID_INPUT,
            "Request body must be a JSON object.",
            req
        );
    }

    const extra = Object.keys(body).filter((k) => k !== "reason");
    if (extra.length > 0) {
        return badRequest(
            res,
            CODE_INVALID_INPUT,
            `Unexpected fields: ${extra.join(", ")}.`,
            req
        );
    }

    if (Object.prototype.hasOwnProperty.call(body, "reason")) {
        const raw = body.reason;

        if (raw === null || raw === undefined) {
            body.reason = null;
            return next();
        }

        if (!isPlainString(raw)) {
            return badRequest(
                res,
                CODE_INVALID_INPUT,
                "reason must be a string when provided.",
                req
            );
        }

        const clean = raw.trim();

        if (clean.length < HARD_DELETE_LIMITS.reason.min) {
            return badRequest(
                res,
                CODE_INVALID_INPUT,
                "reason cannot be empty.",
                req
            );
        }

        if (clean.length > HARD_DELETE_LIMITS.reason.max) {
            return badRequest(
                res,
                CODE_INVALID_INPUT,
                `reason must be at most ${HARD_DELETE_LIMITS.reason.max} characters.`,
                req
            );
        }

        body.reason = clean;
    }

    return next();
}

/* =========================================================
   LIST QUERY VALIDATOR
========================================================= */

const LIST_ALLOWED_KEYS = Object.freeze([
    "page",
    "limit",
    "active",
    "isActive",
    "locked",
    "isLocked",
    "parentId",
    "level",
    "search",
    "includeDeleted",
]);

function parseStrictPositiveInt(raw) {
    if (raw === undefined || raw === null || raw === "") return null;
    const text = String(raw).trim();
    if (!/^[+-]?\d+$/.test(text)) return null;
    const n = Number(text);
    return Number.isSafeInteger(n) ? n : null;
}

function validateBooleanQueryValue(raw) {
    if (raw === undefined) return { ok: true, value: undefined };
    if (typeof raw === "boolean") return { ok: true, value: raw };
    if (typeof raw === "number") {
        if (raw === 1) return { ok: true, value: true };
        if (raw === 0) return { ok: true, value: false };
    }
    if (typeof raw === "string") {
        const lower = raw.trim().toLowerCase();
        if (lower === "true" || lower === "1") return { ok: true, value: true };
        if (lower === "false" || lower === "0") return { ok: true, value: false };
    }
    return { ok: false, value: undefined };
}

function validateListQuery(req, res, next) {
    const query = req.query || {};

    const extra = Object.keys(query).filter(
        (k) => !LIST_ALLOWED_KEYS.includes(k)
    );
    if (extra.length > 0) {
        return badRequest(
            res,
            CODE_INVALID_QUERY,
            `Unexpected query parameters: ${extra.join(", ")}.`,
            req
        );
    }

    if (query.page !== undefined && query.page !== "") {
        const n = parseStrictPositiveInt(query.page);
        if (
            n === null ||
            n < LIMITS.list.page.min ||
            n > LIMITS.list.page.max
        ) {
            return badRequest(
                res,
                CODE_INVALID_QUERY,
                `page must be an integer between ${LIMITS.list.page.min} and ${LIMITS.list.page.max}.`,
                req
            );
        }
        req.query.page = n;
    } else {
        delete req.query.page;
    }

    if (query.limit !== undefined && query.limit !== "") {
        const n = parseStrictPositiveInt(query.limit);
        if (
            n === null ||
            n < LIMITS.list.limit.min ||
            n > LIMITS.list.limit.max
        ) {
            return badRequest(
                res,
                CODE_INVALID_QUERY,
                `limit must be an integer between ${LIMITS.list.limit.min} and ${LIMITS.list.limit.max}.`,
                req
            );
        }
        req.query.limit = n;
    } else {
        delete req.query.limit;
    }

    if (query.level !== undefined && query.level !== "") {
        const n = parseStrictPositiveInt(query.level);
        if (n === null || !safeIsValidCategoryLevel(n)) {
            return badRequest(
                res,
                CODE_INVALID_QUERY,
                `level must be an integer between ${SAFE_LEVEL_MIN} and ${SAFE_LEVEL_MAX}.`,
                req
            );
        }
        req.query.level = n;
    } else {
        delete req.query.level;
    }

    /* 🔴 FIX: trim valid search back into req.query. */
    if (query.search !== undefined) {
        if (typeof query.search !== "string") {
            return badRequest(
                res,
                CODE_INVALID_QUERY,
                "search must be a string.",
                req
            );
        }
        if (query.search.trim().length > LIMITS.list.search.max) {
            return badRequest(
                res,
                CODE_INVALID_QUERY,
                `search must be at most ${LIMITS.list.search.max} characters.`,
                req
            );
        }
        req.query.search = query.search.trim();
    }

    /* 🔴 FIX: `"null"` / `""` → JS null (root categories).
       Previously the literal string `"null"` was left in
       req.query, causing `validateParentIdFormat("null")`
       to throw downstream. */
    if (query.parentId !== undefined) {
        if (query.parentId === "" || query.parentId === "null") {
            req.query.parentId = null;
        } else if (
            typeof query.parentId !== "string" ||
            !UUID_V4.test(query.parentId.trim())
        ) {
            return badRequest(
                res,
                CODE_INVALID_QUERY,
                'parentId must be a valid UUID v4 or "null".',
                req
            );
        } else {
            req.query.parentId = query.parentId.trim().toLowerCase();
        }
    }

    const boolGroups = [
        { keys: ["active", "isActive"] },
        { keys: ["locked", "isLocked"] },
        { keys: ["includeDeleted"] },
    ];

    for (const group of boolGroups) {
        let rawValue;
        for (const key of group.keys) {
            if (query[key] !== undefined) {
                rawValue = query[key];
                break;
            }
        }
        if (rawValue === undefined) continue;

        const result = validateBooleanQueryValue(rawValue);
        if (!result.ok) {
            return badRequest(
                res,
                CODE_INVALID_QUERY,
                `${group.keys[0]} must be true or false.`,
                req
            );
        }

        for (const key of group.keys) {
            req.query[key] = result.value;
        }
    }

    return next();
}

/* =========================================================
   EMPTY BODY VALIDATOR
========================================================= */

function validateEmptyBody(req, res, next) {
    const body = req.body;

    if (body !== undefined && body !== null && !isPlainObject(body)) {
        return badRequest(
            res,
            CODE_INVALID_INPUT,
            "Request body must be empty.",
            req
        );
    }

    const keys = isPlainObject(body) ? Object.keys(body) : [];

    if (keys.length > 0) {
        return badRequest(
            res,
            CODE_INVALID_INPUT,
            `Unexpected fields: ${keys.join(", ")}.`,
            req
        );
    }

    return next();
}

/* =========================================================
   IN-MEMORY RATE LIMITER
========================================================= */

const DEFAULT_RATE_LIMIT = Object.freeze({
    windowMs: 60 * 1000,
    max: 60,
    maxBuckets: 50000,
    key: "default",
    onUnknownIp: "throttle", // "throttle" | "reject" | "allow"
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

function resolveAdminBucketKey(req) {
    const candidates = [
        { name: "admin", prefix: "admin" },
        { name: "superAdmin", prefix: "sa" },
        { name: "user", prefix: "user" },
        { name: "moderator", prefix: "mod" },
    ];

    for (const { name, prefix } of candidates) {
        const principal = req?.[name];
        if (!principal || typeof principal !== "object") continue;
        if (typeof principal.uuid === "string" && principal.uuid) {
            return `${prefix}:${principal.uuid}`;
        }
        if (
            typeof principal.userId === "number" &&
            Number.isInteger(principal.userId) &&
            principal.userId > 0
        ) {
            return `${prefix}:${principal.userId}`;
        }
        if (typeof principal.id === "string" && principal.id) {
            return `${prefix}:${principal.id}`;
        }
        if (
            typeof principal.id === "number" &&
            Number.isInteger(principal.id) &&
            principal.id > 0
        ) {
            return `${prefix}:${principal.id}`;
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

    let cleanupTimer = setInterval(() => {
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
        while (buckets.size > maxBuckets) {
            const oldestKey = buckets.keys().next().value;
            if (oldestKey === undefined) break;
            buckets.delete(oldestKey);
        }
    }

    function setRateLimitHeaders(res, remaining, resetSec) {
        if (typeof res?.set !== "function") return;
        res.set("X-RateLimit-Limit", String(max));
        res.set("X-RateLimit-Remaining", String(Math.max(0, remaining)));
        res.set("X-RateLimit-Reset", String(Math.max(0, resetSec)));
    }

    function setRetryAfter(res, seconds) {
        if (typeof res?.set !== "function") return;
        res.set("Retry-After", String(seconds));
    }

    /* 🔴 FIX: derive default retry from the actual window. */
    const unknownIpRetrySec = Math.max(1, Math.ceil(windowMs / 1000));

    function rateLimiter(req, res, next) {
        if (skipIf) {
            try {
                if (skipIf(req, res)) return next();
            } catch (skipError) {
                logger.warn("ratelimit.skipIf.error", {
                    error_message: skipError?.message || String(skipError),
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
                        : resolveAdminBucketKey(req);
            } catch (genError) {
                logger.warn("ratelimit.keyGenerator.error", {
                    error_message: genError?.message || String(genError),
                });
                bucketKey = resolveAdminBucketKey(req);
            }
        } else {
            bucketKey = resolveAdminBucketKey(req);
        }

        const isUnknown = bucketKey === "ip:unknown";

        if (isUnknown && onUnknownIp === "allow") {
            return next();
        }

        /* 🔴 FIX: retry is derived from windowMs. */
        if (isUnknown && onUnknownIp === "reject") {
            setNoStore(res);
            setRateLimitHeaders(res, 0, unknownIpRetrySec);
            setRetryAfter(res, unknownIpRetrySec);
            logger.warn("ratelimit.unknown_ip_rejected", {
                limit_key: key,
            });
            return res.status(429).json(
                withRequestId(
                    {
                        success: false,
                        code: CODE_RATE_LIMITED_UNKNOWN,
                        message:
                            "Unable to determine client identity for rate limiting.",
                        retry_after_seconds: unknownIpRetrySec,
                        limit_key: key,
                    },
                    req
                )
            );
        }

        const now = Date.now();
        const prior = buckets.get(bucketKey) || [];
        const times = prior.filter((t) => now - t < windowMs);

        /* LRU touch: delete + re-insert to move to tail. */
        buckets.delete(bucketKey);

        if (times.length >= max) {
            /* Preserve rate-limit state: re-insert without
               appending the current timestamp. */
            buckets.set(bucketKey, times);

            const oldest = times[0];
            const retryAfterSec = Math.max(
                1,
                Math.ceil((windowMs - (now - oldest)) / 1000)
            );

            setNoStore(res);
            setRateLimitHeaders(res, 0, retryAfterSec);
            setRetryAfter(res, retryAfterSec);
            logger.warn("ratelimit.blocked", {
                bucket_key: bucketKey,
                limit_key: key,
                retry_after_seconds: retryAfterSec,
            });
            return res.status(429).json(
                withRequestId(
                    {
                        success: false,
                        code: CODE_RATE_LIMITED,
                        message:
                            "Too many requests. Please try again later.",
                        retry_after_seconds: retryAfterSec,
                        limit_key: key,
                    },
                    req
                )
            );
        }

        times.push(now);
        buckets.set(bucketKey, times);
        evictOldestIfNeeded();

        const oldest = times[0];
        const resetSec = Math.max(
            0,
            Math.ceil((windowMs - (now - oldest)) / 1000)
        );
        setNoStore(res);
        setRateLimitHeaders(res, max - times.length, resetSec);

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
   TEST HELPERS
========================================================= */

function _resetForTests() {
    return true;
}

/* =========================================================
   EXPORTS
========================================================= */

module.exports = {
    /* Limits & constants */
    LIMITS,
    BULK_RESTORE_LIMITS,
    HARD_DELETE_LIMITS,
    DEFAULT_RATE_LIMIT,
    ALLOWED_ON_UNKNOWN_IP,
    LIST_ALLOWED_KEYS,
    CREATE_ALLOWED_FIELDS,
    UPDATE_ALLOWED_FIELDS,
    BODY_METHODS,
    NO_BODY_METHODS,
    AUTH_PREREQUISITE,

    /* Middleware */
    requireJsonBody,
    validateCategoryIdParam,
    validateCreateCategoryBody,
    validateUpdateCategoryBody,
    validateReorderCategoriesBody,
    validateBulkRestoreBody,
    validateHardDeleteBody,
    validateListQuery,
    validateEmptyBody,
    makeRateLimiter,

    /* Exposed for tests / composition */
    parseContentType,
    isJsonMediaType,
    requestHasBody,
    normalizeIp,
    resolveClientIp,
    resolveAdminBucketKey,
    parseStrictPositiveInt,
    validateBooleanQueryValue,
    isPlainObject,
    isPlainString,
    checkName,
    checkDescription,
    checkImage,
    checkParentId,
    checkLevel,
    checkBooleanField,
    logger,
    _resetForTests,
};