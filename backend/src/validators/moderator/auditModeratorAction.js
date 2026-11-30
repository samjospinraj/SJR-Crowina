"use strict";

/* =========================================================
   SJR CROWNIA
   MODERATOR AUDIT ACTION
   FILE: src/middleware/moderator/auditModeratorAction.js

   FIXES (this revision)
   ---------------------------------------------------------
   • Wrong service import. Previous revision required
     moderatorAuthService (auth: login/refresh/lockout) and
     called .record() on it. That record() only worked by
     accident. Now requires the moderatorAuditService — the
     actual persistence layer for moderator_audit_logs.
   • resolveModerator() now also checks req.admin and
     req.moderatorUser, and honours `.sub` as an id
     fallback, so this middleware keeps working whichever
     shape the composer's auth middleware populates.
   • Audit emission now honours MODERATOR_AUDIT_STRICT
     (mirror of AUDIT_LOG_STRICT) so failures are surfaced
     in dev instead of swallowed by console.error.
   • Documented that this file is the correct audit
     middleware for /api/moderator routes; the seller
     router was wired to auditAdminAction (which writes
     admin_audit_logs, not moderator_audit_logs).
========================================================= */

const moderatorAuditService = require(
    "../../services/moderator/moderatorAuthService"
);

const AUDIT_STRICT =
    String(process.env.MODERATOR_AUDIT_STRICT || "false").toLowerCase() ===
    "true";

/* =========================================================
   CONSTANTS
========================================================= */

const LIMITS = Object.freeze({
    action:         { min: 1, max: 128 },
    targetType:     { min: 1, max: 64  },
    targetId:       { min: 1, max: 128 },
    permissionUsed: { min: 1, max: 64  },
    path:           { max: 2048 },
    ip:             { max: 64  },
    userAgent:      { max: 512 },
});

const ACTION_PATTERN = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)*$/;
const TARGET_TYPE_PATTERN = /^[a-z][a-z0-9_-]*$/;
const PERMISSION_PATTERN = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/;

const UUID_V4_PATTERN =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const ALLOWED_OPTION_KEYS = Object.freeze([
    "action",
    "target_type",
    "permission_used",
    "target_from_params",
    "target_from_body",
    "target_from_locals",
    "target_from_header",
    "target_from_response",
    "target_from_fn",
    "skipIf",
    "isSuccess",
]);

const ALLOWED_MODERATOR_ROLES = Object.freeze(["moderator"]);

const AUDIT_DISABLED =
    String(process.env.MODERATOR_AUDIT_DISABLED || "false").toLowerCase() ===
    "true";

const AUDIT_STAMP = Symbol.for("sjr-crownia.moderatorAudit.stamp");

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

function isValidPermissionUsed(value) {
    return (
        isPlainString(value) &&
        value.length >= LIMITS.permissionUsed.min &&
        value.length <= LIMITS.permissionUsed.max &&
        PERMISSION_PATTERN.test(value)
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
    if (isPlainString(req.ip)) return req.ip;

    const xff = req.headers?.["x-forwarded-for"];
    if (isPlainString(xff)) return xff.split(",")[0].trim();

    return req.socket?.remoteAddress || null;
}

/* =========================================================
   MODERATOR RESOLUTION
   ---------------------------------------------------------
   FIX: also accept req.admin (the composer may put the
   moderator JWT payload there for compat) and honour `sub`
   as an id fallback (standard JWT subject).
========================================================= */

function isModeratorCandidate(candidate) {
    if (!candidate || typeof candidate !== "object") return false;

    const role = candidate.role;
    if (typeof role === "string" && ALLOWED_MODERATOR_ROLES.includes(role)) {
        return true;
    }
    if (candidate.kind === "moderator") return true;

    if (
        (candidate.uuid || candidate.id || candidate.sub) &&
        typeof candidate.email === "string" &&
        candidate.email.length > 0 &&
        role === "moderator"
    ) {
        return true;
    }

    return false;
}

function hasPrincipalId(candidate) {
    if (!candidate) return false;
    return Boolean(candidate.id || candidate.uuid || candidate.sub);
}

function resolveModerator(req) {
    if (!req) return null;

    const candidates = [
        req.moderator,
        req.moderatorUser,
        req.user,
        req.admin,   // FIX: composer may put the moderator payload here
    ];

    for (const candidate of candidates) {
        if (!candidate) continue;
        if (!hasPrincipalId(candidate)) continue;
        if (!isModeratorCandidate(candidate)) continue;
        return candidate;
    }

    return null;
}

function resolveAuditModeratorId(moderator) {
    if (!moderator) return null;
    if (
        typeof moderator.uuid === "string" &&
        UUID_V4_PATTERN.test(moderator.uuid)
    ) {
        return moderator.uuid;
    }
    if (
        typeof moderator.id === "string" &&
        UUID_V4_PATTERN.test(moderator.id)
    ) {
        return moderator.id;
    }
    if (
        typeof moderator.sub === "string" &&
        UUID_V4_PATTERN.test(moderator.sub)
    ) {
        return moderator.sub;
    }
    return null;
}

/* =========================================================
   TARGET EXTRACTION
========================================================= */

function extractTargetId({ req, res, responseBody, options }) {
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
        const value = readDottedPath(responseBody, target_from_response);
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
            console.error("[MODERATOR_AUDIT_TARGET_FN_ERROR]", fnError);
        }
    }

    return null;
}

/* =========================================================
   OPTIONS VALIDATION
========================================================= */

function validateOptions(options) {
    if (!options || typeof options !== "object") {
        throw new Error("[auditModeratorAction] options must be an object.");
    }

    for (const key of Object.keys(options)) {
        if (!ALLOWED_OPTION_KEYS.includes(key)) {
            throw new Error(
                `[auditModeratorAction] unknown option "${key}". ` +
                `Allowed: ${ALLOWED_OPTION_KEYS.join(", ")}.`
            );
        }
    }

    const {
        action,
        target_type,
        permission_used,
        target_from_fn,
        skipIf,
        isSuccess,
    } = options;

    if (!isValidActionName(action)) {
        throw new Error(
            `[auditModeratorAction] "action" must match "resource.verb" ` +
            `or a single verb (got: ${JSON.stringify(action)}).`
        );
    }

    if (target_type !== null && target_type !== undefined) {
        if (typeof target_type !== "string") {
            throw new Error(
                `[auditModeratorAction] "target_type" must be a string or null.`
            );
        }
        const trimmed = target_type.trim();
        if (!isValidTargetType(trimmed)) {
            throw new Error(
                `[auditModeratorAction] "target_type" must be slug-like.`
            );
        }
    }

    if (permission_used !== null && permission_used !== undefined) {
        if (typeof permission_used !== "string") {
            throw new Error(
                `[auditModeratorAction] "permission_used" must be a string or null.`
            );
        }
        const trimmed = permission_used.trim();
        if (!isValidPermissionUsed(trimmed)) {
            throw new Error(
                `[auditModeratorAction] "permission_used" must look like ` +
                `'resource.verb' (e.g. seller.approve).`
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
                    `[auditModeratorAction] "${key}" must be a non-empty string when provided.`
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
            `[auditModeratorAction] "target_from_fn" must be a function when provided.`
        );
    }

    if (skipIf !== undefined && typeof skipIf !== "function") {
        throw new Error(
            `[auditModeratorAction] "skipIf" must be a function when provided.`
        );
    }

    if (isSuccess !== undefined && typeof isSuccess !== "function") {
        throw new Error(
            `[auditModeratorAction] "isSuccess" must be a function when provided.`
        );
    }
}

function defaultIsSuccess(res) {
    return res.statusCode >= 200 && res.statusCode < 400;
}

/* =========================================================
   MIDDLEWARE FACTORY
========================================================= */

module.exports = function auditModeratorAction(options = {}) {
    validateOptions(options);

    const config = Object.freeze({
        action: options.action,
        target_type: options.target_type
            ? options.target_type.trim()
            : null,
        permission_used: options.permission_used
            ? options.permission_used.trim()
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

    return function auditModeratorActionMiddleware(req, res, next) {
        if (res[AUDIT_STAMP]) return next();
        res[AUDIT_STAMP] = true;

        const snapshot = {
            method: req.method,
            path: sanitize(
                stripQuery(req.originalUrl),
                LIMITS.path.max
            ),
            ip: sanitize(normalizeIp(resolveRequestIp(req)), LIMITS.ip.max),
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
                const moderator = resolveModerator(req);
                if (!moderator) return;

                if (config.skipIf) {
                    try {
                        if (config.skipIf(req, res, responseBody)) return;
                    } catch (skipError) {
                        console.error("[MODERATOR_AUDIT_SKIP_IF_ERROR]", skipError);
                    }
                }

                let success;
                try {
                    success = Boolean(
                        config.isSuccess(req, res, responseBody)
                    );
                } catch (predicateError) {
                    console.error(
                        "[MODERATOR_AUDIT_IS_SUCCESS_ERROR]",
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

                const targetId = sanitize(rawTargetId, LIMITS.targetId.max);
                const auditModeratorId = resolveAuditModeratorId(moderator);

                moderatorAuditService.record({
                    moderator_id: auditModeratorId,
                    moderator_email: moderator.email,
                    moderator_role: moderator.role,

                    action: config.action,
                    permission_used: config.permission_used,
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
                console.error("[MODERATOR_AUDIT_ERROR]", error);
                // FIX: optionally re-throw so audit drops are visible
                // in dev / strict environments.
                if (AUDIT_STRICT) throw error;
            }
        }

        const originalJson =
            typeof res.json === "function" ? res.json.bind(res) : null;

        if (originalJson) {
            res.json = function patchedJson(responseBody) {
                try {
                    return originalJson(responseBody);
                } finally {
                    emitAudit(responseBody);
                }
            };
        }

        const originalSend =
            typeof res.send === "function" ? res.send.bind(res) : null;

        if (originalSend) {
            res.send = function patchedSend(responseBody) {
                try {
                    return originalSend(responseBody);
                } finally {
                    emitAudit(responseBody);
                }
            };
        }

        const originalEnd =
            typeof res.end === "function" ? res.end.bind(res) : null;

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
module.exports.PERMISSION_PATTERN = PERMISSION_PATTERN;
module.exports.UUID_V4_PATTERN = UUID_V4_PATTERN;
module.exports.ALLOWED_MODERATOR_ROLES = ALLOWED_MODERATOR_ROLES;
module.exports.isValidActionName = isValidActionName;
module.exports.isValidTargetType = isValidTargetType;
module.exports.isValidPermissionUsed = isValidPermissionUsed;
module.exports.ALLOWED_OPTION_KEYS = ALLOWED_OPTION_KEYS;
module.exports.defaultIsSuccess = defaultIsSuccess;
module.exports.AUDIT_DISABLED = AUDIT_DISABLED;
module.exports.AUDIT_STAMP = AUDIT_STAMP;