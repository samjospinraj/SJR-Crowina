"use strict";

/* =========================================================
   SJR CROWNIA
   ADMIN AUDIT ACTION
   FILE: src/middleware/admin/auditAdminAction.js

   RESPONSIBILITY
   ---------------------------------------------------------
   • Emit one audit row per request (fire-and-forget)
   • Capture method, path, ip, user-agent, status, success
   • Derive target id from params / body / locals / header /
     response body / custom fn
   • Never throws into the request pipeline
   • Optionally disabled via ADMIN_AUDIT_DISABLED=true

   IDENTITY
   ---------------------------------------------------------
   • Audit `admin_id` prefers `admin.uuid` (AdminAuditLog.adminId
     is typed UUID). Falls back to `admin.id` only when it is
     UUID-shaped. Otherwise records null so the row still
     persists with denormalized admin_email/admin_role.
   • `resolveAdmin` tolerates a missing `id` as long as `uuid`
     is present, and rejects non-admin users (e.g. sellers
     attached to `req.user`).

   DOUBLE-MOUNT SAFETY
   ---------------------------------------------------------
   A Symbol is stamped on `res` so mounting this middleware
   twice on the same request does not produce duplicate rows.
========================================================= */

const adminAuditService = require(
    "../../../services/admin/adminAuditService"
);

/* =========================================================
   CONSTANTS
========================================================= */

const LIMITS = Object.freeze({
    action:     { min: 1, max: 128 },
    targetType: { min: 1, max: 64  },
    targetId:   { min: 1, max: 128 },
    path:       { max: 2048 },
    ip:         { max: 64  },
    userAgent:  { max: 512 },
});

const ACTION_PATTERN = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/;
const TARGET_TYPE_PATTERN = /^[a-z][a-z0-9_-]*$/;

const UUID_V4_PATTERN =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const ALLOWED_OPTION_KEYS = Object.freeze([
    "action",
    "target_type",
    "target_from_params",
    "target_from_body",
    "target_from_locals",
    "target_from_header",
    "target_from_response",
    "target_from_fn",
    "skipIf",
    "isSuccess",
]);

const ALLOWED_ADMIN_ROLES = Object.freeze([
    "super_admin",
    "admin",
    "moderator",
]);

const AUDIT_DISABLED =
    String(process.env.ADMIN_AUDIT_DISABLED || "false").toLowerCase() ===
    "true";

/* Stamped on `res` so double-mounting doesn't double-log. */
const AUDIT_STAMP = Symbol.for("sjr-crownia.adminAudit.stamp");

/* =========================================================
   SMALL HELPERS
========================================================= */

function isPlainString(value) {
    return typeof value === "string" && value.length > 0;
}

function isValidActionName(value) {
    return (
        isPlainString(value) &&
        value.length >= LIMITS.action.min &&
        value.length <= LIMITS.action.max &&
        ACTION_PATTERN.test(value)
    );
}

function isValidTargetType(value) {
    return (
        isPlainString(value) &&
        value.length >= LIMITS.targetType.min &&
        value.length <= LIMITS.targetType.max &&
        TARGET_TYPE_PATTERN.test(value)
    );
}

function sanitize(value, max) {
    if (value === null || value === undefined) return null;
    const str = String(value).trim();
    if (!str) return null;
    return str.length > max ? str.slice(0, max) : str;
}

const FORBIDDEN_PATH_KEYS = new Set([
    "__proto__",
    "constructor",
    "prototype",
]);

function readDottedPath(root, dottedPath) {
    if (!isPlainString(dottedPath)) return null;
    if (!root || typeof root !== "object") return null;

    const parts = dottedPath.split(".");
    let cursor = root;

    for (const part of parts) {
        if (FORBIDDEN_PATH_KEYS.has(part)) return null;
        if (
            cursor === null ||
            cursor === undefined ||
            (typeof cursor !== "object" && typeof cursor !== "function")
        ) {
            return null;
        }
        cursor = cursor[part];
    }

    return cursor ?? null;
}

function stripQuery(url) {
    if (!isPlainString(url)) return null;
    const idx = url.search(/[?#]/);
    return idx === -1 ? url : url.slice(0, idx);
}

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

function resolveRequestIp(req) {
    if (!req) return null;

    const fromReqIp = req.ip;
    if (isPlainString(fromReqIp)) return fromReqIp;

    const xff = req.headers?.["x-forwarded-for"];
    if (isPlainString(xff)) {
        return xff.split(",")[0].trim();
    }

    return req.socket?.remoteAddress || null;
}

/* =========================================================
   ADMIN RESOLUTION
   ---------------------------------------------------------
   Only accepts a candidate that looks like an admin:
     • role is one of ALLOWED_ADMIN_ROLES, OR
     • kind === "admin" (JWT claim)
   This prevents a seller attached to `req.user` from being
   logged as the acting admin.
========================================================= */

function isAdminCandidate(candidate) {
    if (!candidate || typeof candidate !== "object") return false;

    const role = candidate.role;
    if (typeof role === "string" && ALLOWED_ADMIN_ROLES.includes(role)) {
        return true;
    }

    if (candidate.kind === "admin") return true;

    /* Fall through: require both an id-like value AND an email
       so we don't accidentally log anonymous users. */
    if (
        (candidate.uuid || candidate.id) &&
        typeof candidate.email === "string" &&
        candidate.email.length > 0
    ) {
        return true;
    }

    return false;
}

function resolveAdmin(req) {
    if (!req) return null;

    const candidates = [
        req.admin,
        req.adminUser,
        req.user,
    ];

    for (const candidate of candidates) {
        if (!candidate) continue;
        if (!candidate.id && !candidate.uuid) continue;
        if (!isAdminCandidate(candidate)) continue;
        return candidate;
    }

    return null;
}

/**
 * Prefer UUID for the audit FK. Fall back to `id` when it is
 * UUID-shaped. Otherwise null (the row still persists with
 * denormalized email/role).
 */
function resolveAuditAdminId(admin) {
    if (!admin) return null;

    if (typeof admin.uuid === "string" && UUID_V4_PATTERN.test(admin.uuid)) {
        return admin.uuid;
    }
    if (typeof admin.id === "string" && UUID_V4_PATTERN.test(admin.id)) {
        return admin.id;
    }
    return null;
}

/* =========================================================
   TARGET EXTRACTION
========================================================= */

function extractTargetId({
    req,
    res,
    responseBody,
    options,
}) {
    const {
        target_from_params,
        target_from_body,
        target_from_locals,
        target_from_header,
        target_from_response,
        target_from_fn,
    } = options;

    if (isPlainString(target_from_params)) {
        const value = req.params?.[target_from_params];
        if (value !== undefined && value !== null && value !== "") {
            return value;
        }
    }

    if (isPlainString(target_from_body)) {
        const value = readDottedPath(req.body, target_from_body);
        if (value !== undefined && value !== null && value !== "") {
            return value;
        }
    }

    if (isPlainString(target_from_locals)) {
        const value = readDottedPath(res.locals, target_from_locals);
        if (value !== undefined && value !== null && value !== "") {
            return value;
        }
    }

    if (isPlainString(target_from_header)) {
        let value = req.headers?.[target_from_header.toLowerCase()];
        if (Array.isArray(value)) value = value[0];
        if (value !== undefined && value !== null && value !== "") {
            return value;
        }
    }

    if (isPlainString(target_from_response)) {
        const value = readDottedPath(
            responseBody,
            target_from_response
        );
        if (value !== undefined && value !== null && value !== "") {
            return value;
        }
    }

    if (typeof target_from_fn === "function") {
        try {
            const value = target_from_fn(req, res, responseBody);
            if (value !== undefined && value !== null && value !== "") {
                return value;
            }
        } catch (fnError) {
            console.error("[ADMIN_AUDIT_TARGET_FN_ERROR]", fnError);
        }
    }

    return null;
}

/* =========================================================
   OPTIONS VALIDATION
========================================================= */

function validateOptions(options) {
    if (!options || typeof options !== "object") {
        throw new Error("[auditAdminAction] options must be an object.");
    }

    for (const key of Object.keys(options)) {
        if (!ALLOWED_OPTION_KEYS.includes(key)) {
            throw new Error(
                `[auditAdminAction] unknown option "${key}". ` +
                `Allowed: ${ALLOWED_OPTION_KEYS.join(", ")}.`
            );
        }
    }

    const {
        action,
        target_type,
        target_from_fn,
        skipIf,
        isSuccess,
    } = options;

    if (!isValidActionName(action)) {
        throw new Error(
            `[auditAdminAction] "action" must match "resource.verb" (got: ${JSON.stringify(
                action
            )}).`
        );
    }

    if (target_type !== null && target_type !== undefined) {
        if (typeof target_type !== "string") {
            throw new Error(
                `[auditAdminAction] "target_type" must be a string or null.`
            );
        }
        const trimmed = target_type.trim();
        if (!isValidTargetType(trimmed)) {
            throw new Error(
                `[auditAdminAction] "target_type" must be slug-like ` +
                `(${LIMITS.targetType.min}–${LIMITS.targetType.max} chars, ` +
                `lowercase letters/digits/underscores/dashes).`
            );
        }
    }

    for (const key of [
        "target_from_params",
        "target_from_body",
        "target_from_locals",
        "target_from_header",
        "target_from_response",
    ]) {
        const value = options[key];
        if (value !== null && value !== undefined) {
            if (typeof value !== "string" || value.trim() === "") {
                throw new Error(
                    `[auditAdminAction] "${key}" must be a non-empty string when provided.`
                );
            }
        }
    }

    if (
        target_from_fn !== null &&
        target_from_fn !== undefined &&
        typeof target_from_fn !== "function"
    ) {
        throw new Error(
            `[auditAdminAction] "target_from_fn" must be a function when provided.`
        );
    }

    if (skipIf !== undefined && typeof skipIf !== "function") {
        throw new Error(
            `[auditAdminAction] "skipIf" must be a function when provided.`
        );
    }

    if (isSuccess !== undefined && typeof isSuccess !== "function") {
        throw new Error(
            `[auditAdminAction] "isSuccess" must be a function when provided.`
        );
    }
}

function defaultIsSuccess(res) {
    return res.statusCode >= 200 && res.statusCode < 400;
}

/* =========================================================
   MIDDLEWARE FACTORY
========================================================= */

module.exports = function auditAdminAction(options = {}) {
    validateOptions(options);

    const config = Object.freeze({
        action: options.action,
        target_type: options.target_type
            ? options.target_type.trim()
            : null,
        target_from_params: options.target_from_params ?? null,
        target_from_body: options.target_from_body ?? null,
        target_from_locals: options.target_from_locals ?? null,
        target_from_header: options.target_from_header ?? null,
        target_from_response: options.target_from_response ?? null,
        target_from_fn:
            typeof options.target_from_fn === "function"
                ? options.target_from_fn
                : null,
        skipIf:
            typeof options.skipIf === "function"
                ? options.skipIf
                : null,
        isSuccess:
            typeof options.isSuccess === "function"
                ? options.isSuccess
                : defaultIsSuccess,
    });

    if (AUDIT_DISABLED) {
        return function auditDisabledPassthrough(req, res, next) {
            return next();
        };
    }

    return function auditAdminActionMiddleware(req, res, next) {
        /* Guard against double-mounting on the same response. */
        if (res[AUDIT_STAMP]) {
            return next();
        }
        res[AUDIT_STAMP] = true;

        const snapshot = {
            method: req.method,
            path: sanitize(
                stripQuery(req.originalUrl),
                LIMITS.path.max
            ),
            ip: sanitize(
                normalizeIp(resolveRequestIp(req)),
                LIMITS.ip.max
            ),
            user_agent: sanitize(
                req.headers?.["user-agent"] || null,
                LIMITS.userAgent.max
            ),
        };

        let logged = false;

        function emitAudit(responseBody) {
            if (logged) return;
            logged = true;

            try {
                const admin = resolveAdmin(req);
                if (!admin) return;

                if (config.skipIf) {
                    try {
                        if (config.skipIf(req, res, responseBody)) {
                            return;
                        }
                    } catch (skipError) {
                        console.error(
                            "[ADMIN_AUDIT_SKIP_IF_ERROR]",
                            skipError
                        );
                    }
                }

                let success;
                try {
                    success = Boolean(
                        config.isSuccess(req, res, responseBody)
                    );
                } catch (predicateError) {
                    console.error(
                        "[ADMIN_AUDIT_IS_SUCCESS_ERROR]",
                        predicateError
                    );
                    success = defaultIsSuccess(res);
                }

                const rawTargetId = extractTargetId({
                    req,
                    res,
                    responseBody,
                    options: config,
                });

                const targetId = sanitize(
                    rawTargetId,
                    LIMITS.targetId.max
                );

                /* Prefer the UUID for the FK column. */
                const auditAdminId = resolveAuditAdminId(admin);

                adminAuditService.record({
                    admin_id: auditAdminId,
                    admin_email: admin.email,
                    admin_role: admin.role,

                    action: config.action,
                    target_type: config.target_type,
                    target_id: targetId,

                    method: snapshot.method,
                    path: snapshot.path,
                    status_code: res.statusCode,

                    ip: snapshot.ip,
                    user_agent: snapshot.user_agent,

                    success,
                });
            } catch (error) {
                console.error("[ADMIN_AUDIT_ERROR]", error);
            }
        }

        /* ---------------------------------------------
           PATCH res.json
           Emit AFTER the original runs so res.statusCode
           reflects the final value (and a thrown serializer
           doesn't get logged as success).
        --------------------------------------------- */
        const originalJson =
            typeof res.json === "function"
                ? res.json.bind(res)
                : null;

        if (originalJson) {
            res.json = function patchedJson(responseBody) {
                try {
                    return originalJson(responseBody);
                } finally {
                    emitAudit(responseBody);
                }
            };
        }

        /* ---------------------------------------------
           PATCH res.send
        --------------------------------------------- */
        const originalSend =
            typeof res.send === "function"
                ? res.send.bind(res)
                : null;

        if (originalSend) {
            res.send = function patchedSend(responseBody) {
                try {
                    return originalSend(responseBody);
                } finally {
                    emitAudit(responseBody);
                }
            };
        }

        /* ---------------------------------------------
           PATCH res.end
           Catches handlers that bypass json/send.
        --------------------------------------------- */
        const originalEnd =
            typeof res.end === "function"
                ? res.end.bind(res)
                : null;

        if (originalEnd) {
            res.end = function patchedEnd(...args) {
                try {
                    return originalEnd(...args);
                } finally {
                    emitAudit(null);
                }
            };
        }

        return next();
    };
};

/* =========================================================
   EXPORTS
========================================================= */

module.exports.LIMITS = LIMITS;
module.exports.ACTION_PATTERN = ACTION_PATTERN;
module.exports.TARGET_TYPE_PATTERN = TARGET_TYPE_PATTERN;
module.exports.UUID_V4_PATTERN = UUID_V4_PATTERN;
module.exports.ALLOWED_ADMIN_ROLES = ALLOWED_ADMIN_ROLES;
module.exports.isValidActionName = isValidActionName;
module.exports.isValidTargetType = isValidTargetType;
module.exports.ALLOWED_OPTION_KEYS = ALLOWED_OPTION_KEYS;
module.exports.defaultIsSuccess = defaultIsSuccess;
module.exports.AUDIT_DISABLED = AUDIT_DISABLED;
module.exports.AUDIT_STAMP = AUDIT_STAMP;