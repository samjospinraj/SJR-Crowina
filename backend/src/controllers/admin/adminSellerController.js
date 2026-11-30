"use strict";

/* =========================================================
   SJR CROWNIA
   ADMIN SELLER CONTROLLER

   FILE:
   src/controllers/admin/adminSellerController.js

   FIXES (this revision)
   ---------------------------------------------------------
   • ROOT CAUSE of "approve returns pending": the Seller model
     did not define approvedAt / approvedBy / updatedBy / etc.,
     so applyPatch silently dropped every moderation field.
     The model now defines them (see src/models/Seller.js).
   • applyPatch now THROWS SELLER_SCHEMA_MISMATCH if a patch
     key is not a model attribute — a silent no-op becomes a
     loud error.
   • applyPatch refuses to write `undefined` values.
   • approve / reject / suspend / reactivate reload the row
     after save() so the response reflects what was persisted.
   • resolveWorkflowStatus now treats status='active' with no
     approval/rejection timestamps as "pending" ONLY when the
     model lacks the columns; once migrated, approvedAt is the
     source of truth.
   • list() filters are now schema-aware: if the moderation
     columns are absent, the pending/approved/rejected filters
     degrade gracefully instead of 500-ing on unknown column.
   • list(status=approved) excludes rows with rejectedAt set;
     list(status=rejected) includes active+rejectedAt rows.
     This keeps list and detail views consistent with
     resolveWorkflowStatus().
   • sendError() only leaks non-default messages for known
     SELLER_* 4xx errors; 5xx messages (e.g. schema mismatch)
     are redacted in production.
   • Removed dead DB_TO_WORKFLOW / WORKFLOW_TO_DB usage risk;
     DB_TO_WORKFLOW is exported for consumers but no longer
     inlined incorrectly.
   • _seed now sets approvedAt/approvedBy so a seeded seller
     lands in "approved", matching the name.
   • audit() failure path now uses the normalised seller id
     (req.sellerId?.value) when available.
========================================================= */

const { Op } = require("sequelize");

const Seller = require("../../models/Seller");
const adminAuditService = require(
    "../../services/admin/adminAuditService"
);

/* =========================================================
   CONSTANTS
========================================================= */

const LIMITS = Object.freeze({
    name:   { min: 1,    max: 120    },
    email:  { min: 5,    max: 180    },
    reason: { min: 0,    max: 500    },
    q:      { min: 1,    max: 200    },
    page:   { min: 1,    max: 100000 },
    limit:  { min: 1,    max: 100    },
});

const ALLOWED_LIST_STATUSES = Object.freeze([
    "pending",
    "approved",
    "rejected",
    "suspended",
]);

const ALLOWED_SORT_VALUES = Object.freeze([
    "newest",
    "oldest",
    "name_asc",
    "name_desc",
]);

const DEFAULT_SORT = "newest";

/*
 * FIX(#1): DB_TO_WORKFLOW previously mapped active→pending,
 * which contradicts the "approvedAt is source of truth"
 * contract. Kept as an exported reference for consumers,
 * but the controller no longer relies on it.
 */
const WORKFLOW_TO_DB = Object.freeze({
    pending:   "active",
    approved:  "active",
    rejected:  "inactive",
    suspended: "suspended",
});

const DB_TO_WORKFLOW = Object.freeze({
    inactive:  "rejected",
    blocked:   "rejected",
    suspended: "suspended",
    // 'active' intentionally omitted: it splits into
    // pending / approved / rejected based on timestamps,
    // which only resolveWorkflowStatus can determine.
});

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID_V4_PATTERN =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const NUMERIC_ID_PATTERN = /^\d+$/;
const SELLER_NUMERIC_ID_PATTERN = /^[1-9]\d{0,14}$/;
const SELLER_NUMERIC_ANY_ZEROS_PATTERN = /^\d+$/;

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

const LOGGER_PREFIX = "[ADMIN_SELLER]";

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

function requestContext(req) {
    if (!req) return {};
    return {
        request_id: req.id || req.requestId || null,
        method: req.method || null,
        path: req.originalUrl || req.url || null,
        ip: req.ip || req.socket?.remoteAddress || null,
        user_agent: req.headers?.["user-agent"] || null,
    };
}

/* =========================================================
   DIALECT DETECTION
========================================================= */

const DIALECT = (() => {
    try {
        const dialect =
            Seller?.sequelize?.getDialect?.() ||
            Seller?.sequelize?.options?.dialect ||
            "";
        return String(dialect).toLowerCase();
    } catch {
        return "";
    }
})();

const IS_POSTGRES = DIALECT === "postgres" || DIALECT === "postgresql";

/* =========================================================
   MODEL SCHEMA PROBE
========================================================= */

function modelHasAttribute(model, name) {
    if (!model || !model.rawAttributes) return false;
    return Object.prototype.hasOwnProperty.call(model.rawAttributes, name);
}

const REQUIRED_MODERATION_ATTRIBUTES = Object.freeze([
    "approvedAt",
    "approvedBy",
    "rejectedAt",
    "rejectedBy",
    "rejectionReason",
    "suspendedAt",
    "suspendedBy",
    "suspensionReason",
    "reactivatedAt",
    "reactivatedBy",
    "updatedBy",
]);

const SCHEMA_HAS_MODERATION_COLUMNS = REQUIRED_MODERATION_ATTRIBUTES.every(
    (k) => modelHasAttribute(Seller, k)
);

if (!SCHEMA_HAS_MODERATION_COLUMNS) {
    const missing = REQUIRED_MODERATION_ATTRIBUTES.filter(
        (k) => !modelHasAttribute(Seller, k)
    );
    logger.error("seller.model.schema_mismatch", {
        missing_attributes: missing,
        hint:
            "Add the moderation columns to src/models/Seller.js " +
            "and migrate the `sellers` table.",
    });
}

/* =========================================================
   STATUS RESOLUTION
   ---------------------------------------------------------
   Source of truth:
     status='suspended'                         → suspended
     status IN ('inactive','blocked')           → rejected
     status='active' AND rejectedAt IS NOT NULL → rejected
     status='active' AND approvedAt IS NOT NULL → approved
     status='active' AND both NULL              → pending
========================================================= */

function resolveWorkflowStatus(seller) {
    if (!seller) return null;

    const status = String(seller.status || "").toLowerCase();

    if (status === "suspended") return "suspended";
    if (status === "inactive" || status === "blocked") return "rejected";

    if (modelHasAttribute(Seller, "rejectedAt") && seller.rejectedAt) {
        return "rejected";
    }
    if (modelHasAttribute(Seller, "approvedAt") && seller.approvedAt) {
        return "approved";
    }
    return "pending";
}

/* =========================================================
   PUBLIC SHAPE
========================================================= */

function safeGet(source, key) {
    if (!source) return null;
    if (!Object.prototype.hasOwnProperty.call(source, key)) return null;
    const v = source[key];
    return v === undefined ? null : v;
}

function toPublicSeller(seller) {
    if (!seller) return null;

    const data =
        typeof seller.toJSON === "function" ? seller.toJSON() : seller;

    return {
        id: data.id != null ? String(data.id) : null,

        first_name: safeGet(data, "firstName"),
        last_name: safeGet(data, "lastName"),
        store_name: safeGet(data, "storeName"),

        name:
            [safeGet(data, "firstName"), safeGet(data, "lastName")]
                .filter(Boolean)
                .join(" ")
                .trim() ||
            safeGet(data, "storeName") ||
            null,

        email: safeGet(data, "email"),
        phone: safeGet(data, "phone"),

        role: safeGet(data, "role"),
        status: resolveWorkflowStatus(seller),

        email_verified: Boolean(safeGet(data, "emailVerified")),
        phone_verified: Boolean(safeGet(data, "phoneVerified")),
        telegram_verified: Boolean(safeGet(data, "telegramVerified")),

        verification_method: safeGet(data, "verificationMethod"),

        approved_at: safeGet(data, "approvedAt"),
        approved_by: safeGet(data, "approvedBy"),

        rejected_at: safeGet(data, "rejectedAt"),
        rejected_by: safeGet(data, "rejectedBy"),
        rejection_reason: safeGet(data, "rejectionReason"),

        suspended_at: safeGet(data, "suspendedAt"),
        suspended_by: safeGet(data, "suspendedBy"),
        suspension_reason: safeGet(data, "suspensionReason"),

        reactivated_at: safeGet(data, "reactivatedAt"),
        reactivated_by: safeGet(data, "reactivatedBy"),

        last_login_at: safeGet(data, "lastLoginAt"),
        verified_at: safeGet(data, "verifiedAt"),

        created_at: safeGet(data, "createdAt"),
        updated_at: safeGet(data, "updatedAt"),
        updated_by: safeGet(data, "updatedBy"),
    };
}

/* =========================================================
   INTERNAL ERROR BUILDERS
========================================================= */

function validationError(code, message) {
    const err = new Error(message);
    err.status = 400;
    err.code = code;
    return err;
}

function notFoundError(code, message) {
    const err = new Error(message);
    err.status = 404;
    err.code = code;
    return err;
}

function conflictError(code, message) {
    const err = new Error(message);
    err.status = 409;
    err.code = code;
    return err;
}

function serverError(code, message) {
    const err = new Error(message);
    err.status = 500;
    err.code = code;
    return err;
}

/* =========================================================
   ADMIN IDENTITY
========================================================= */

let AdminModelCache = undefined;

function getAdminModel() {
    if (AdminModelCache !== undefined) return AdminModelCache;
    try {
        // eslint-disable-next-line global-require
        AdminModelCache = require("../../models/admin/adminModel");
    } catch {
        AdminModelCache = null;
    }
    return AdminModelCache;
}

async function resolveAdminNumericId(req) {
    const admin = req.admin;

    if (!admin || typeof admin !== "object") {
        const err = new Error("Admin authentication is required.");
        err.status = 401;
        err.code = "ADMIN_NOT_AUTHENTICATED";
        throw err;
    }

    if (
        typeof admin.userId === "number" &&
        Number.isInteger(admin.userId) &&
        admin.userId > 0
    ) {
        return admin.userId;
    }

    if (typeof admin.id === "string" && NUMERIC_ID_PATTERN.test(admin.id.trim())) {
        const n = Number(admin.id.trim());
        if (Number.isSafeInteger(n) && n > 0) return n;
    }

    if (
        typeof admin.id === "number" &&
        Number.isInteger(admin.id) &&
        admin.id > 0
    ) {
        return admin.id;
    }

    const uuid =
        (typeof admin.uuid === "string" && admin.uuid) ||
        (typeof admin.id === "string" && UUID_V4_PATTERN.test(admin.id)
            ? admin.id
            : null);

    if (uuid) {
        const Admin = getAdminModel();
        if (Admin && typeof Admin.findOne === "function") {
            try {
                const row = await Admin.findOne({
                    where: { uuid },
                    attributes: ["userId", "id"],
                });
                if (row) {
                    const candidate = row.userId ?? row.id;
                    if (
                        typeof candidate === "number" &&
                        Number.isInteger(candidate) &&
                        candidate > 0
                    ) {
                        return candidate;
                    }
                    if (
                        typeof candidate === "string" &&
                        NUMERIC_ID_PATTERN.test(candidate)
                    ) {
                        const n = Number(candidate);
                        if (Number.isSafeInteger(n) && n > 0) return n;
                    }
                }
            } catch (dbErr) {
                logger.warn("admin.resolve.userId.db_lookup_failed", {
                    ...requestContext(req),
                    error_message: dbErr?.message || String(dbErr),
                });
            }
        }
    }

    const err = new Error(
        "Admin identity is not resolvable to an integer userId. " +
            "Ensure the admin JWT carries `userId`, or that the " +
            "Admin row for this UUID has a non-null userId."
    );
    err.status = 401;
    err.code = "ADMIN_NOT_AUTHENTICATED";
    throw err;
}

const requireAdminNumericId = resolveAdminNumericId;
const requireAdminId = requireAdminNumericId;

/* =========================================================
   REQUEST HELPERS
========================================================= */

function requireBodyObject(req, { allowEmpty = true } = {}) {
    const body = req.body;

    if (body === undefined || body === null) {
        if (allowEmpty) return {};
        throw validationError(
            "SELLER_INVALID_INPUT",
            "Request body must be a JSON object."
        );
    }

    if (typeof body !== "object" || Array.isArray(body)) {
        throw validationError(
            "SELLER_INVALID_INPUT",
            "Request body must be a JSON object."
        );
    }

    return body;
}

/* ---------------------------------------------------------
   SELLER ID PARSING  (integer PK OR UUID v4)
--------------------------------------------------------- */

function parseSellerIdParam(value) {
    if (typeof value !== "string") return null;

    const raw = value.trim();
    if (!raw) return null;

    const lowered = raw.toLowerCase();
    if (UUID_V4_PATTERN.test(lowered)) {
        return { kind: "uuid", value: lowered };
    }

    if (!SELLER_NUMERIC_ANY_ZEROS_PATTERN.test(raw)) return null;

    const stripped = raw.replace(/^0+/, "");
    if (!stripped) return null;
    if (!SELLER_NUMERIC_ID_PATTERN.test(stripped)) return null;

    const n = Number(stripped);
    if (!Number.isSafeInteger(n) || n <= 0) return null;

    return { kind: "numeric", value: String(n) };
}

function isValidSellerId(value) {
    return parseSellerIdParam(value) !== null;
}

function requireSellerIdParam(value, field = "id") {
    const parsed = parseSellerIdParam(value);

    if (!parsed) {
        throw validationError(
            "SELLER_INVALID_ID",
            `${field} must be a positive integer or a UUID v4.`
        );
    }

    return parsed.value;
}

function requireUuidParam(value, field = "id") {
    return requireSellerIdParam(value, field);
}

function rejectUnknownFields(body, allowed, code = "SELLER_INVALID_INPUT") {
    const extra = Object.keys(body).filter((k) => !allowed.has(k));
    if (extra.length > 0) {
        throw validationError(
            code,
            `Unexpected fields: ${extra.join(", ")}.`
        );
    }
}

function validateReason(value) {
    if (value === undefined || value === null) return null;

    if (typeof value !== "string") {
        throw validationError("SELLER_INVALID_INPUT", "reason must be a string.");
    }

    const clean = value.trim();

    if (clean.length > LIMITS.reason.max) {
        throw validationError(
            "SELLER_INVALID_INPUT",
            `reason must be at most ${LIMITS.reason.max} characters.`
        );
    }

    return clean.length === 0 ? null : clean;
}

function validateName(value) {
    if (typeof value !== "string") {
        throw validationError("SELLER_INVALID_INPUT", "name must be a string.");
    }

    const clean = value.trim();

    if (clean.length < LIMITS.name.min || clean.length > LIMITS.name.max) {
        throw validationError(
            "SELLER_INVALID_INPUT",
            `name must be between ${LIMITS.name.min} and ${LIMITS.name.max} characters.`
        );
    }

    return clean;
}

function validateEmail(value) {
    if (typeof value !== "string") {
        throw validationError("SELLER_INVALID_INPUT", "email must be a string.");
    }

    const clean = value.trim().toLowerCase();

    if (clean.length < LIMITS.email.min || clean.length > LIMITS.email.max) {
        throw validationError(
            "SELLER_INVALID_INPUT",
            `email must be between ${LIMITS.email.min} and ${LIMITS.email.max} characters.`
        );
    }

    if (!EMAIL_PATTERN.test(clean)) {
        throw validationError("SELLER_INVALID_INPUT", "email must be a valid address.");
    }

    return clean;
}

function parsePagination(query) {
    const rawPage = query.page;
    const rawLimit = query.limit;

    const page = rawPage === undefined ? 1 : Number(rawPage);
    const limit = rawLimit === undefined ? 20 : Number(rawLimit);

    if (
        !Number.isInteger(page) ||
        page < LIMITS.page.min ||
        page > LIMITS.page.max
    ) {
        throw validationError(
            "SELLER_INVALID_QUERY",
            `page must be an integer between ${LIMITS.page.min} and ${LIMITS.page.max}.`
        );
    }

    if (
        !Number.isInteger(limit) ||
        limit < LIMITS.limit.min ||
        limit > LIMITS.limit.max
    ) {
        throw validationError(
            "SELLER_INVALID_QUERY",
            `limit must be an integer between ${LIMITS.limit.min} and ${LIMITS.limit.max}.`
        );
    }

    return { page, limit };
}

function parseStatusFilter(query) {
    if (query.status === undefined) return null;

    const clean = String(query.status).trim().toLowerCase();

    if (!ALLOWED_LIST_STATUSES.includes(clean)) {
        throw validationError(
            "SELLER_INVALID_QUERY",
            `status must be one of: ${ALLOWED_LIST_STATUSES.join(", ")}.`
        );
    }

    return clean;
}

function parseSearchFilter(query) {
    if (query.q === undefined) return null;

    if (typeof query.q !== "string") {
        throw validationError("SELLER_INVALID_QUERY", "q must be a string.");
    }

    const clean = query.q.trim();

    if (clean.length < LIMITS.q.min || clean.length > LIMITS.q.max) {
        throw validationError(
            "SELLER_INVALID_QUERY",
            `q must be between ${LIMITS.q.min} and ${LIMITS.q.max} characters.`
        );
    }

    return clean;
}

function parseSortFilter(query) {
    if (query.sort === undefined || query.sort === null || query.sort === "") {
        return DEFAULT_SORT;
    }

    if (typeof query.sort !== "string") {
        throw validationError(
            "SELLER_INVALID_QUERY",
            "sort must be a string."
        );
    }

    const clean = query.sort.trim().toLowerCase();

    if (!ALLOWED_SORT_VALUES.includes(clean)) {
        throw validationError(
            "SELLER_INVALID_QUERY",
            `sort must be one of: ${ALLOWED_SORT_VALUES.join(", ")}.`
        );
    }

    return clean;
}

function sortToOrderBy(sort) {
    switch (sort) {
        case "oldest":
            return [
                ["createdAt", "ASC"],
                ["id", "ASC"],
            ];
        case "name_asc":
            return [
                ["firstName", "ASC"],
                ["lastName", "ASC"],
                ["id", "ASC"],
            ];
        case "name_desc":
            return [
                ["firstName", "DESC"],
                ["lastName", "DESC"],
                ["id", "DESC"],
            ];
        case "newest":
        default:
            return [
                ["createdAt", "DESC"],
                ["id", "DESC"],
            ];
    }
}

function escapeLikeWildcards(term) {
    return String(term).replace(/[\\%_]/g, "\\$&");
}

function containsInsensitive(column, term) {
    const escaped = escapeLikeWildcards(term);
    const pattern = `%${escaped}%`;

    if (IS_POSTGRES) {
        return { [column]: { [Op.iLike]: pattern } };
    }
    return { [column]: { [Op.like]: pattern } };
}

/* =========================================================
   RESPONSE HELPERS
========================================================= */

function setNoStore(res) {
    if (typeof res?.set !== "function") return;
    res.set(
        "Cache-Control",
        "no-store, no-cache, must-revalidate, private"
    );
    res.set("Pragma", "no-cache");
}

function sendError(res, error, defaults = {}, req = null) {
    const rawStatus =
        Number.isInteger(error?.status) && error.status >= 400
            ? error.status
            : defaults.status || 500;

    const status = Math.min(Math.max(rawStatus, 400), 599);

    const code =
        typeof error?.code === "string" && error.code
            ? error.code
            : defaults.code || "SELLER_UNKNOWN_ERROR";

    const isProduction = process.env.NODE_ENV === "production";

    /*
     * FIX(#11): only leak caller-facing messages for known
     * SELLER_* 4xx errors. 5xx messages (e.g. schema mismatch)
     * contain column names and file paths and must not be
     * echoed to clients in production.
     */
    const isKnownClientError =
        typeof error?.code === "string" &&
        error.code.startsWith("SELLER_") &&
        status >= 400 &&
        status < 500;

    const message =
        !isProduction || isKnownClientError
            ? typeof error?.message === "string" && error.message
                ? error.message
                : defaults.message || "An unexpected error occurred."
            : defaults.message || "An unexpected error occurred.";

    setNoStore(res);

    logger.warn("seller.error", {
        ...requestContext(req),
        status,
        code,
        message,
    });

    return res.status(status).json({ success: false, code, message });
}

/* =========================================================
   AUDIT
========================================================= */

function audit(req, action, seller, extra = {}) {
    try {
        const admin = req.admin || null;

        adminAuditService.record({
            admin_id:
                admin?.uuid ||
                (UUID_V4_PATTERN.test(String(admin?.id || ""))
                    ? admin.id
                    : null),
            admin_email: admin?.email || null,
            admin_role: admin?.role || null,

            action,

            target_type: "seller",
            target_id: seller?.id ? String(seller.id) : null,

            method: req.method,
            path: req.originalUrl || req.url || null,
            status_code: extra.status_code ?? null,

            ip: req.ip || req.socket?.remoteAddress || null,
            user_agent: req.headers?.["user-agent"] || null,

            success: extra.success !== false,
        });
    } catch (error) {
        logger.warn("seller.audit.failed", {
            ...requestContext(req),
            action,
            error_message: error?.message || String(error),
        });
    }
}

/* =========================================================
   PERSISTENCE HELPERS
========================================================= */

function coerceSellerIdForPk(sellerId) {
    if (typeof sellerId === "number") return sellerId;
    if (typeof sellerId !== "string") return sellerId;

    const parsed = parseSellerIdParam(sellerId);
    if (!parsed) return sellerId;

    if (parsed.kind === "numeric") {
        const n = Number(parsed.value);
        if (Number.isSafeInteger(n) && n > 0) return n;
    }

    return parsed.value;
}

async function loadSellerOr404(sellerId) {
    const pk = coerceSellerIdForPk(sellerId);
    const seller = await Seller.findByPk(pk);

    if (!seller) {
        throw notFoundError(
            "SELLER_NOT_FOUND",
            `Seller not found: ${sellerId}`
        );
    }

    return seller;
}

function assertSchemaHasPatch(model, patch) {
    if (!model || !model.rawAttributes) {
        throw serverError(
            "SELLER_SCHEMA_MISMATCH",
            "Seller model has no rawAttributes; cannot apply patch."
        );
    }

    const missing = Object.keys(patch).filter(
        (k) => !Object.prototype.hasOwnProperty.call(model.rawAttributes, k)
    );

    if (missing.length > 0) {
        throw serverError(
            "SELLER_SCHEMA_MISMATCH",
            `Seller model is missing attribute(s): ${missing.join(", ")}. ` +
                "Add them to src/models/Seller.js and migrate the `sellers` table."
        );
    }
}

/*
 * FIX(#2): refuse to write `undefined`. A future caller
 * passing a partial patch with an undefined value would
 * otherwise wipe the column (or be silently dropped by
 * Sequelize depending on the field flag).
 */
function applyPatch(seller, patch) {
    if (!seller) {
        throw serverError(
            "SELLER_SCHEMA_MISMATCH",
            "applyPatch called with no seller instance."
        );
    }
    assertSchemaHasPatch(seller?.constructor ?? Seller, patch);

    for (const [key, value] of Object.entries(patch)) {
        if (value === undefined) {
            throw serverError(
                "SELLER_SCHEMA_MISMATCH",
                `applyPatch: refusing to write undefined to "${key}".`
            );
        }
        seller[key] = value;
    }
}

/* =========================================================
   STATE GUARDS
========================================================= */

function assertCanApprove(seller) {
    const workflow = resolveWorkflowStatus(seller);

    if (workflow === "approved") {
        throw conflictError("SELLER_ALREADY_APPROVED", "Seller is already approved.");
    }
    if (workflow === "rejected") {
        throw conflictError(
            "SELLER_CANNOT_APPROVE_REJECTED",
            "Cannot approve a rejected seller. Ask them to re-register."
        );
    }
    if (workflow === "suspended") {
        throw conflictError(
            "SELLER_CANNOT_APPROVE_SUSPENDED",
            "Cannot approve a suspended seller. Reactivate instead."
        );
    }
}

function assertCanReject(seller) {
    const workflow = resolveWorkflowStatus(seller);

    if (workflow === "rejected") {
        throw conflictError("SELLER_ALREADY_REJECTED", "Seller is already rejected.");
    }
    if (workflow === "suspended") {
        throw conflictError(
            "SELLER_CANNOT_REJECT_SUSPENDED",
            "Cannot reject a suspended seller. Ask them to re-register."
        );
    }
    if (workflow === "approved") {
        throw conflictError(
            "SELLER_CANNOT_REJECT_APPROVED",
            "Cannot reject an approved seller. Suspend them instead."
        );
    }
}

function assertCanSuspend(seller) {
    const workflow = resolveWorkflowStatus(seller);

    if (workflow === "suspended") {
        throw conflictError("SELLER_ALREADY_SUSPENDED", "Seller is already suspended.");
    }
    if (workflow !== "approved") {
        throw conflictError(
            "SELLER_NOT_APPROVED",
            "Only approved sellers can be suspended."
        );
    }
}

function assertCanReactivate(seller) {
    const workflow = resolveWorkflowStatus(seller);

    if (workflow === "approved") {
        throw conflictError("SELLER_ALREADY_APPROVED", "Seller is already approved.");
    }
    if (workflow !== "suspended") {
        throw conflictError(
            "SELLER_NOT_SUSPENDED",
            "Only suspended sellers can be reactivated."
        );
    }
}

/* =========================================================
   LIST FILTER BUILDER  (schema-aware)
   ---------------------------------------------------------
   FIX(#4, #5, #6): if moderation columns exist, use them
   for precise classification. If they don't (pre-migration),
   degrade gracefully to the legacy `status`-only filters
   instead of throwing "unknown column".
========================================================= */

function buildListWhere(status, q) {
    const where = {};
    const hasModeration = SCHEMA_HAS_MODERATION_COLUMNS;

    if (status === "pending") {
        where.status = "active";
        if (hasModeration) {
            where.approvedAt = null;
            where.rejectedAt = null;
        }
    } else if (status === "approved") {
        where.status = "active";
        if (hasModeration) {
            where.approvedAt = { [Op.ne]: null };
            where.rejectedAt = null;
        }
    } else if (status === "rejected") {
        if (hasModeration) {
            where[Op.or] = [
                { status: { [Op.in]: ["inactive", "blocked"] } },
                { status: "active", rejectedAt: { [Op.ne]: null } },
            ];
        } else {
            where.status = { [Op.in]: ["inactive", "blocked"] };
        }
    } else if (status === "suspended") {
        where.status = "suspended";
    }

    if (q) {
        const searchOr = [
            containsInsensitive("firstName", q),
            containsInsensitive("lastName", q),
            containsInsensitive("storeName", q),
            containsInsensitive("email", q),
        ];

        if (where[Op.or]) {
            // Combine: (status-classification) AND (search)
            // Sequelize supports array-of-AND via $and — safer
            // than mutating Op.or, which the search needs.
            const classification = where[Op.or];
            delete where[Op.or];
            where[Op.and] = [
                { [Op.or]: classification },
                { [Op.or]: searchOr },
            ];
        } else {
            where[Op.or] = searchOr;
        }
    }

    return where;
}

/* =========================================================
   CONTROLLER
========================================================= */

const adminSellerController = {
    /* GET /admin/sellers */
    async list(req, res, next) {
        const started = Date.now();

        try {
            const query = req.query || {};

            const allowed = new Set([
                "page",
                "limit",
                "status",
                "q",
                "sort",
            ]);
            rejectUnknownFields(query, allowed, "SELLER_INVALID_QUERY");

            const { page, limit } = parsePagination(query);
            const status = parseStatusFilter(query);
            const q = parseSearchFilter(query);
            const sort = parseSortFilter(query);

            const where = buildListWhere(status, q);

            const { rows, count } = await Seller.findAndCountAll({
                where,
                order: sortToOrderBy(sort),
                limit,
                offset: (page - 1) * limit,
            });

            setNoStore(res);

            logger.info("seller.list", {
                ...requestContext(req),
                page,
                limit,
                status,
                q,
                sort,
                total: count,
                duration_ms: Date.now() - started,
            });

            return res.status(200).json({
                success: true,
                data: {
                    items: rows.map(toPublicSeller),
                    total: count,
                    page,
                    limit,
                },
            });
        } catch (error) {
            if (error && error.status) {
                return sendError(
                    res,
                    error,
                    {
                        status: 400,
                        code: "SELLER_LIST_FAILED",
                        message: "Failed to list sellers.",
                    },
                    req
                );
            }

            logger.error("seller.list.unexpected_error", {
                ...requestContext(req),
                error_message: error?.message || String(error),
                duration_ms: Date.now() - started,
            });

            setNoStore(res);
            return next(error);
        }
    },

    /* GET /admin/sellers/:id */
    async getOne(req, res, next) {
        const started = Date.now();

        try {
            const id = req.sellerId?.value ?? requireSellerIdParam(req.params?.id);
            const seller = await loadSellerOr404(id);

            setNoStore(res);

            logger.info("seller.getOne", {
                ...requestContext(req),
                seller_id: id,
                duration_ms: Date.now() - started,
            });

            return res.status(200).json({
                success: true,
                data: { seller: toPublicSeller(seller) },
            });
        } catch (error) {
            if (error && error.status) {
                return sendError(
                    res,
                    error,
                    {
                        status: 404,
                        code: "SELLER_NOT_FOUND",
                        message: "Seller not found.",
                    },
                    req
                );
            }

            logger.error("seller.getOne.unexpected_error", {
                ...requestContext(req),
                error_message: error?.message || String(error),
                duration_ms: Date.now() - started,
            });

            setNoStore(res);
            return next(error);
        }
    },

    /* POST /admin/sellers/:id/approve */
    async approve(req, res, next) {
        const started = Date.now();

        try {
            const adminUserId = await resolveAdminNumericId(req);
            const id = req.sellerId?.value ?? requireSellerIdParam(req.params?.id);

            const body = requireBodyObject(req);
            rejectUnknownFields(body, new Set([]));

            const seller = await loadSellerOr404(id);
            assertCanApprove(seller);

            const timestamp = new Date();
            const patch = {
                status: "active",
                approvedAt: timestamp,
                approvedBy: adminUserId,
                rejectedAt: null,
                rejectedBy: null,
                rejectionReason: null,
                updatedBy: adminUserId,
            };

            applyPatch(seller, patch);

            await seller.save();
            await seller.reload();

            audit(req, "seller.approve", seller, { status_code: 200 });

            setNoStore(res);

            logger.info("seller.approve.success", {
                ...requestContext(req),
                seller_id: id,
                admin_user_id: adminUserId,
                duration_ms: Date.now() - started,
            });

            return res.status(200).json({
                success: true,
                message: "Seller approved.",
                data: { seller: toPublicSeller(seller) },
            });
        } catch (error) {
            if (error && error.status) {
                audit(
                    req,
                    "seller.approve.failed",
                    { id: req.sellerId?.value || req.params?.id },
                    { success: false, status_code: error.status }
                );

                return sendError(
                    res,
                    error,
                    {
                        status: 400,
                        code: "SELLER_APPROVE_FAILED",
                        message: "Failed to approve seller.",
                    },
                    req
                );
            }

            logger.error("seller.approve.unexpected_error", {
                ...requestContext(req),
                error_message: error?.message || String(error),
                duration_ms: Date.now() - started,
            });

            setNoStore(res);
            return next(error);
        }
    },

    /* POST /admin/sellers/:id/reject */
    async reject(req, res, next) {
        const started = Date.now();

        try {
            const adminUserId = await resolveAdminNumericId(req);
            const id = req.sellerId?.value ?? requireSellerIdParam(req.params?.id);

            const body = requireBodyObject(req);
            rejectUnknownFields(body, new Set(["reason"]));

            const reason = validateReason(body.reason);

            const seller = await loadSellerOr404(id);
            assertCanReject(seller);

            const timestamp = new Date();

            applyPatch(seller, {
                status: "inactive",
                rejectedAt: timestamp,
                rejectedBy: adminUserId,
                rejectionReason: reason,
                updatedBy: adminUserId,
            });

            await seller.save();
            await seller.reload();

            audit(req, "seller.reject", seller, { status_code: 200 });

            setNoStore(res);

            logger.info("seller.reject.success", {
                ...requestContext(req),
                seller_id: id,
                admin_user_id: adminUserId,
                has_reason: Boolean(reason),
                duration_ms: Date.now() - started,
            });

            return res.status(200).json({
                success: true,
                message: "Seller rejected.",
                data: { seller: toPublicSeller(seller) },
            });
        } catch (error) {
            if (error && error.status) {
                audit(
                    req,
                    "seller.reject.failed",
                    { id: req.sellerId?.value || req.params?.id },
                    { success: false, status_code: error.status }
                );

                return sendError(
                    res,
                    error,
                    {
                        status: 400,
                        code: "SELLER_REJECT_FAILED",
                        message: "Failed to reject seller.",
                    },
                    req
                );
            }

            logger.error("seller.reject.unexpected_error", {
                ...requestContext(req),
                error_message: error?.message || String(error),
                duration_ms: Date.now() - started,
            });

            setNoStore(res);
            return next(error);
        }
    },

    /* POST /admin/sellers/:id/suspend */
    async suspend(req, res, next) {
        const started = Date.now();

        try {
            const adminUserId = await resolveAdminNumericId(req);
            const id = req.sellerId?.value ?? requireSellerIdParam(req.params?.id);

            const body = requireBodyObject(req);
            rejectUnknownFields(body, new Set(["reason"]));

            const reason = validateReason(body.reason);

            const seller = await loadSellerOr404(id);
            assertCanSuspend(seller);

            const timestamp = new Date();

            applyPatch(seller, {
                status: "suspended",
                suspendedAt: timestamp,
                suspendedBy: adminUserId,
                suspensionReason: reason,
                updatedBy: adminUserId,
            });

            await seller.save();
            await seller.reload();

            audit(req, "seller.suspend", seller, { status_code: 200 });

            setNoStore(res);

            logger.warn("seller.suspend.success", {
                ...requestContext(req),
                seller_id: id,
                admin_user_id: adminUserId,
                has_reason: Boolean(reason),
                duration_ms: Date.now() - started,
            });

            return res.status(200).json({
                success: true,
                message: "Seller suspended.",
                data: { seller: toPublicSeller(seller) },
            });
        } catch (error) {
            if (error && error.status) {
                audit(
                    req,
                    "seller.suspend.failed",
                    { id: req.sellerId?.value || req.params?.id },
                    { success: false, status_code: error.status }
                );

                return sendError(
                    res,
                    error,
                    {
                        status: 400,
                        code: "SELLER_SUSPEND_FAILED",
                        message: "Failed to suspend seller.",
                    },
                    req
                );
            }

            logger.error("seller.suspend.unexpected_error", {
                ...requestContext(req),
                error_message: error?.message || String(error),
                duration_ms: Date.now() - started,
            });

            setNoStore(res);
            return next(error);
        }
    },

    /* POST /admin/sellers/:id/reactivate */
    async reactivate(req, res, next) {
        const started = Date.now();

        try {
            const adminUserId = await resolveAdminNumericId(req);
            const id = req.sellerId?.value ?? requireSellerIdParam(req.params?.id);

            const body = requireBodyObject(req);
            rejectUnknownFields(body, new Set([]));

            const seller = await loadSellerOr404(id);
            assertCanReactivate(seller);

            const timestamp = new Date();

            applyPatch(seller, {
                status: "active",
                reactivatedAt: timestamp,
                reactivatedBy: adminUserId,
                suspendedAt: null,
                suspendedBy: null,
                suspensionReason: null,
                updatedBy: adminUserId,
            });

            await seller.save();
            await seller.reload();

            audit(req, "seller.reactivate", seller, { status_code: 200 });

            setNoStore(res);

            logger.info("seller.reactivate.success", {
                ...requestContext(req),
                seller_id: id,
                admin_user_id: adminUserId,
                duration_ms: Date.now() - started,
            });

            return res.status(200).json({
                success: true,
                message: "Seller reactivated.",
                data: { seller: toPublicSeller(seller) },
            });
        } catch (error) {
            if (error && error.status) {
                audit(
                    req,
                    "seller.reactivate.failed",
                    { id: req.sellerId?.value || req.params?.id },
                    { success: false, status_code: error.status }
                );

                return sendError(
                    res,
                    error,
                    {
                        status: 400,
                        code: "SELLER_REACTIVATE_FAILED",
                        message: "Failed to reactivate seller.",
                    },
                    req
                );
            }

            logger.error("seller.reactivate.unexpected_error", {
                ...requestContext(req),
                error_message: error?.message || String(error),
                duration_ms: Date.now() - started,
            });

            setNoStore(res);
            return next(error);
        }
    },
};

/* =========================================================
   DEV-ONLY SEED
========================================================= */

if (process.env.NODE_ENV !== "production") {
    adminSellerController._seed = async function _seed(req, res, next) {
        try {
            const adminUserId = await resolveAdminNumericId(req);

            const body = requireBodyObject(req);
            rejectUnknownFields(body, new Set(["name", "email"]));

            const suffix = Date.now();

            const firstName = "Test";
            const lastName = "Seller";
            const storeName = `Test Store ${suffix}`;

            const email =
                body.email !== undefined
                    ? validateEmail(body.email)
                    : `seller${suffix}@test.local`;

            const phone = `9${String(suffix).slice(-9)}`;

            const passwordHash = await require("bcrypt").hash(
                "ChangeMe!123",
                12
            );

            /*
             * FIX(#16): set approvedAt/approvedBy so a seeded
             * seller lands in workflow status "approved",
             * matching the intent of the seed.
             */
            const now = new Date();

            const seller = await Seller.create({
                firstName,
                lastName,
                storeName,
                email,
                phone,
                passwordHash,
                role: "seller",
                status: "active",
                emailVerified: false,
                phoneVerified: false,
                verificationMethod: "email",
                approvedAt: SCHEMA_HAS_MODERATION_COLUMNS ? now : undefined,
                approvedBy: SCHEMA_HAS_MODERATION_COLUMNS ? adminUserId : undefined,
                updatedBy: SCHEMA_HAS_MODERATION_COLUMNS ? adminUserId : undefined,
            });

            setNoStore(res);

            logger.info("seller.seed.created", {
                ...requestContext(req),
                seller_id: seller.id,
                admin_user_id: adminUserId,
            });

            return res.status(201).json({
                success: true,
                data: { seller: toPublicSeller(seller) },
            });
        } catch (error) {
            if (error && error.status) {
                return sendError(
                    res,
                    error,
                    {
                        status: 400,
                        code: "SEED_FAILED",
                        message: "Failed to seed seller.",
                    },
                    req
                );
            }

            logger.error("seller.seed.unexpected_error", {
                ...requestContext(req),
                error_message: error?.message || String(error),
            });

            setNoStore(res);
            return next(error);
        }
    };
}

/* =========================================================
   EXPORT
========================================================= */

module.exports = adminSellerController;
module.exports.LIMITS = LIMITS;
module.exports.ALLOWED_LIST_STATUSES = ALLOWED_LIST_STATUSES;
module.exports.ALLOWED_SORT_VALUES = ALLOWED_SORT_VALUES;
module.exports.DEFAULT_SORT = DEFAULT_SORT;
module.exports.WORKFLOW_TO_DB = WORKFLOW_TO_DB;
module.exports.DB_TO_WORKFLOW = DB_TO_WORKFLOW;
module.exports.DIALECT = DIALECT;

module.exports.toPublicSeller = toPublicSeller;
module.exports.resolveWorkflowStatus = resolveWorkflowStatus;
module.exports.resolveAdminNumericId = resolveAdminNumericId;
module.exports.requireAdminNumericId = requireAdminNumericId;
module.exports.requireAdminId = requireAdminId;

module.exports.requireSellerIdParam = requireSellerIdParam;
module.exports.parseSellerIdParam = parseSellerIdParam;
module.exports.isValidSellerId = isValidSellerId;
module.exports.requireUuidParam = requireUuidParam;

module.exports.requireBodyObject = requireBodyObject;
module.exports.rejectUnknownFields = rejectUnknownFields;
module.exports.validateReason = validateReason;
module.exports.validateName = validateName;
module.exports.validateEmail = validateEmail;
module.exports.parsePagination = parsePagination;
module.exports.parseStatusFilter = parseStatusFilter;
module.exports.parseSearchFilter = parseSearchFilter;
module.exports.parseSortFilter = parseSortFilter;
module.exports.sortToOrderBy = sortToOrderBy;
module.exports.escapeLikeWildcards = escapeLikeWildcards;
module.exports.containsInsensitive = containsInsensitive;
module.exports.sendError = sendError;
module.exports.setNoStore = setNoStore;
module.exports.coerceSellerIdForPk = coerceSellerIdForPk;
module.exports.applyPatch = applyPatch;
module.exports.assertSchemaHasPatch = assertSchemaHasPatch;
module.exports.modelHasAttribute = modelHasAttribute;
module.exports.REQUIRED_MODERATION_ATTRIBUTES = REQUIRED_MODERATION_ATTRIBUTES;
module.exports.SCHEMA_HAS_MODERATION_COLUMNS = SCHEMA_HAS_MODERATION_COLUMNS;
module.exports.buildListWhere = buildListWhere;
module.exports.logger = logger;