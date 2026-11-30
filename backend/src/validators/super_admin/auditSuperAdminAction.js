"use strict";

/* =========================================================
   SJR CROWNIA
   SUPER ADMIN AUDIT ACTION
   FILE: src/middleware/super_admin/auditSuperAdminAction.js

   FIXES IN THIS REVISION (round 5)
   ---------------------------------------------------------
   • 🔴 FIX (action_from_fn responseBody): `resolveAction()`
     was hard-coding `responseBody: undefined`, so the round-4
     `action_from_fn({ req, res, responseBody })` feature could
     never actually see the response body. `resolveAction()`
     now accepts `responseBody` and `emitAudit(responseBody)`
     passes it through.

   • 🔴 FIX (responseBody capture): `res.end` fires first in
     Express (json → send → end), so the previous code emitted
     `emitAudit(null)` from the patched `res.end` and the
     later `emitAudit(responseBody)` from `res.json`/`res.send`
     was suppressed by the `logged` flag. The net effect was
     that `responseBody` was always `null`, breaking
     `target_from_response` and `action_from_fn`'s
     `responseBody` on the happy path. The three patched
     methods now capture the *most specific* body available
     (json > send > end) into `capturedResponseBody` and every
     `emitAudit` call uses that captured value.

   • 🔴 FIX (append timeout / late settle): the documented
     contract is "onError fires with a timeout error and
     onSuccess is NOT called" after
     `SUPER_ADMIN_AUDIT_APPEND_TIMEOUT_MS`. The previous code
     still ran `.then` / `.catch` after the timeout fired, so
     a slow resolve produced *both* `onError` (timeout) and
     `onSuccess` (late), and a slow reject produced `onError`
     twice. The `.then` / `.catch` handlers now short-circuit
     when `settled` is already true (and emit a debug line so
     operators can still see the eventual outcome).

   FIXES IN THIS REVISION (round 4)
   ---------------------------------------------------------
   • 🔴 FIX (CRITICAL): `onSuccess` was fired even when
     `SuperAdminAuditLog.tryAppend()` resolved to `null` —
     i.e. when the audit row was NOT written.
   • 🔴 FIX: `skipIf` is now consulted BEFORE the identity
     check, so a route that has no super-admin actor can
     still explicitly opt out of auditing.
   • 🔴 FIX: non-production warning when the static `actor`
     override is used on a live request.
   • 🔴 FIX (IP spoofing): `resolveRequestIp()` now only
     trusts `x-forwarded-for` when Express `trust proxy` is
     enabled.
   • 🔴 FIX (onSuccess signature): the hook now receives
     `(row, { req, res, action, success })`.
   • 🆕 ADDED: `action_from_fn({ req, res, responseBody })`.
   • 🆕 ADDED: optional `SUPER_ADMIN_AUDIT_DEBUG=1` logging.
   • 🆕 ADDED: dev-mode warning when a candidate is found on
     `req` but rejected because its role is not
     `super_admin`.
   • 🆕 ADDED: `SUPER_ADMIN_AUDIT_APPEND_TIMEOUT_MS`.
   • 🆕 ADDED: `LIMITS` cross-check at module load.
   • ✅ NOTE: `validateOptions()` still runs even when
     `SUPER_ADMIN_AUDIT_DISABLED=true`.

   FIXES IN THIS REVISION (round 2/3 — see git history).
========================================================= */

const SuperAdminAuditLog = require(
    "../../models/admin/SuperAdminAuditLog"
);

/* =========================================================
   CONSTANTS
========================================================= */

const LIMITS = Object.freeze({
    action:         { min: 1, max: 128 },
    targetType:     { min: 1, max: 64  },
    targetId:       { min: 1, max: 128 },
    targetRole:     { min: 1, max: 32  },
    permissionUsed: { min: 1, max: 64  },
    path:           { max: 2048 },
    ip:             { max: 64  },
    userAgent:      { max: 512 },
});

const ACTION_PATTERN = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)*$/;
const TARGET_TYPE_PATTERN = /^[a-z][a-z0-9_-]*$/;
const PERMISSION_PATTERN = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/;
const TARGET_ROLE_PATTERN = /^[a-z][a-z0-9_-]{0,31}$/;

const ALLOWED_ESCALATION_EFFECTS = Object.freeze([
    "grant", "revoke", "update",
]);

const UUID_V4_PATTERN =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const MAX_PATH_DEPTH = 6;

const DEFAULT_APPEND_TIMEOUT_MS = 5000;

const ALLOWED_OPTION_KEYS = Object.freeze([
    "action",
    "action_from_fn",
    "target_type",
    "permission_used",
    "target_role",
    "escalation_effect",
    "target_from_params",
    "target_from_body",
    "target_from_locals",
    "target_from_header",
    "target_from_response",
    "target_from_fn",
    "target_role_from_fn",
    "escalation_from_fn",
    "skipIf",
    "isSuccess",
    "actor",
    "onError",
    "onSuccess",
    "allowMultiple",
]);

const ALLOWED_SUPER_ADMIN_ROLES = Object.freeze(["super_admin"]);

function readAuditDisabled() {
    return (
        String(process.env.SUPER_ADMIN_AUDIT_DISABLED || "false").toLowerCase() ===
        "true"
    );
}

function isProduction() {
    return process.env.NODE_ENV === "production";
}

function readDebug() {
    return (
        String(process.env.SUPER_ADMIN_AUDIT_DEBUG || "0") === "1"
    );
}

function readAppendTimeoutMs() {
    const n = Number(process.env.SUPER_ADMIN_AUDIT_APPEND_TIMEOUT_MS);
    if (Number.isFinite(n) && n > 0) return n;
    return DEFAULT_APPEND_TIMEOUT_MS;
}

/* =========================================================
   MODEL-DRIFT GUARD
========================================================= */

try {
    const modelLimits = SuperAdminAuditLog?.LIMITS;
    if (modelLimits && typeof modelLimits === "object") {
        const check = [
            ["action", LIMITS.action],
            ["targetType", LIMITS.targetType],
            ["targetId", LIMITS.targetId],
            ["targetRole", LIMITS.targetRole],
            ["permissionUsed", LIMITS.permissionUsed],
            ["path", LIMITS.path],
            ["ip", LIMITS.ip],
            ["userAgent", LIMITS.userAgent],
        ];
        for (const [key, local] of check) {
            const model = modelLimits[key];
            if (!model) continue;
            if (model.max !== undefined && local.max !== undefined &&
                model.max !== local.max) {
                // eslint-disable-next-line no-console
                console.warn(
                    `[auditSuperAdminAction] LIMITS.${key}.max drift: middleware=${local.max}, model=${model.max}. Audit writes may be silently truncated.`
                );
            }
        }
    }
} catch { /* best-effort — never break boot */ }

/* =========================================================
   HELPERS
========================================================= */

function isPlainString(value) {
    return typeof value === "string" && value.length > 0;
}

function isThenable(value) {
    return Boolean(value) && typeof value.then === "function";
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

function isValidTargetRole(value) {
    return (
        isPlainString(value) &&
        value.length >= LIMITS.targetRole.min &&
        value.length <= LIMITS.targetRole.max &&
        TARGET_ROLE_PATTERN.test(value)
    );
}

function isValidEscalationEffect(value) {
    return ALLOWED_ESCALATION_EFFECTS.includes(value);
}

function sanitize(value, max) {
    if (value === null || value === undefined) return null;
    const t = typeof value;
    if (t === "symbol" || t === "function") return null;
    if (t === "object") return null;
    const str = String(value).trim();
    if (!str) return null;
    return str.length > max ? str.slice(0, max) : str;
}

const FORBIDDEN_PATH_KEYS = new Set([
    "__proto__", "constructor", "prototype",
]);

function readDottedPath(root, dottedPath) {
    if (!isPlainString(dottedPath)) return null;
    if (!root || typeof root !== "object") return null;
    const parts = dottedPath.split(".");
    if (parts.length > MAX_PATH_DEPTH) return null;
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
    let ip =
        first.startsWith("[") && first.endsWith("]")
            ? first.slice(1, -1)
            : first;
    const pct = ip.indexOf("%");
    if (pct !== -1) ip = ip.slice(0, pct);
    return ip.startsWith("::ffff:") ? ip.slice(7) : ip;
}

/* Only trust X-Forwarded-For when Express is configured to
   trust a proxy. Otherwise the client can spoof the audit IP. */
function isTrustProxyConfigured(req) {
    try {
        const app = req?.app;
        if (!app || typeof app.get !== "function") return false;
        const tp = app.get("trust proxy");
        return Boolean(tp);
    } catch {
        return false;
    }
}

function resolveRequestIp(req) {
    if (!req) return null;

    /* Express sets req.ip from the socket, or from the
       trusted proxy chain when `trust proxy` is enabled. */
    if (isPlainString(req.ip)) return req.ip;

    const trustProxy = isTrustProxyConfigured(req);
    if (trustProxy) {
        const xff = req.headers?.["x-forwarded-for"];
        if (isPlainString(xff)) return xff.split(",")[0].trim();
    }

    return req.socket?.remoteAddress || null;
}

/* =========================================================
   SUPER ADMIN RESOLUTION
========================================================= */

function isSuperAdminCandidate(candidate) {
    if (!candidate || typeof candidate !== "object") return false;
    const role = candidate.role;
    if (typeof role === "string" && ALLOWED_SUPER_ADMIN_ROLES.includes(role)) {
        return true;
    }
    if (candidate.kind === "super_admin") return true;
    return false;
}

function resolveSuperAdminWithDiagnostics(req, explicitActor) {
    if (explicitActor && typeof explicitActor === "object") {
        return { superAdmin: explicitActor, rejected: [] };
    }
    if (!req) return { superAdmin: null, rejected: [] };

    const candidates = [
        req.superAdmin,
        req.superadmin,
        req.superAdminUser,
        req.user,
        req.auth,
    ];

    const rejected = [];

    for (const candidate of candidates) {
        if (!candidate) continue;
        if (!candidate.id && !candidate.uuid && !candidate.email) continue;
        if (!isSuperAdminCandidate(candidate)) {
            rejected.push({
                role: candidate.role,
                kind: candidate.kind,
            });
            continue;
        }
        return { superAdmin: candidate, rejected };
    }
    return { superAdmin: null, rejected };
}

function resolveSuperAdmin(req, explicitActor) {
    return resolveSuperAdminWithDiagnostics(req, explicitActor).superAdmin;
}

function resolveAuditSuperAdminId(superAdmin) {
    if (!superAdmin) return null;
    if (
        typeof superAdmin.uuid === "string" &&
        UUID_V4_PATTERN.test(superAdmin.uuid)
    ) {
        return superAdmin.uuid;
    }
    if (
        typeof superAdmin.id === "string" &&
        UUID_V4_PATTERN.test(superAdmin.id)
    ) {
        return superAdmin.id;
    }
    return null;
}

function warnIfIdentityUnusable(superAdmin, action) {
    if (!superAdmin) return;
    if (resolveAuditSuperAdminId(superAdmin)) return;
    const hasEmail =
        typeof superAdmin.email === "string" &&
        EMAIL_PATTERN.test(superAdmin.email.trim());
    if (hasEmail) return;
    if (isProduction()) return;
    // eslint-disable-next-line no-console
    console.warn(
        "[SUPER_ADMIN_AUDIT_IDENTITY_UNUSABLE]",
        {
            action,
            hasUuid: typeof superAdmin.uuid === "string",
            hasId: typeof superAdmin.id === "string",
            hasEmail: typeof superAdmin.email === "string",
        },
        "The audit row will be dropped because neither superAdminId nor superAdminEmail is usable."
    );
}

/* =========================================================
   TARGET EXTRACTION
========================================================= */

function extractTargetId({ req, res, responseBody, options, report }) {
    const {
        target_from_params,
        target_from_body,
        target_from_locals,
        target_from_header,
        target_from_response,
        target_from_fn,
    } = options;

    if (isPlainString(target_from_params)) {
        const v = req?.params?.[target_from_params];
        if (v !== undefined && v !== null && v !== "") return v;
    }
    if (isPlainString(target_from_body)) {
        const v = readDottedPath(req?.body, target_from_body);
        if (v !== undefined && v !== null && v !== "") return v;
    }
    if (isPlainString(target_from_locals)) {
        const v = readDottedPath(res?.locals, target_from_locals);
        if (v !== undefined && v !== null && v !== "") return v;
    }
    if (isPlainString(target_from_header)) {
        let v = req?.headers?.[target_from_header.toLowerCase()];
        if (Array.isArray(v)) v = v[0];
        if (v !== undefined && v !== null && v !== "") return v;
    }
    if (isPlainString(target_from_response)) {
        const v = readDottedPath(responseBody, target_from_response);
        if (v !== undefined && v !== null && v !== "") return v;
    }
    if (typeof target_from_fn === "function") {
        try {
            const v = target_from_fn(req, res, responseBody);
            if (isThenable(v)) {
                if (!isProduction()) {
                    report(new Error(
                        "[SUPER_ADMIN_AUDIT_TARGET_FN_ASYNC] target_from_fn must be synchronous; ignoring Promise."
                    ));
                }
                return null;
            }
            if (v !== undefined && v !== null && v !== "") return v;
        } catch (fnError) {
            report(fnError);
        }
    }
    return null;
}

/* =========================================================
   OPTIONS VALIDATION
========================================================= */

function validateOptions(options) {
    if (!options || typeof options !== "object") {
        throw new Error("[auditSuperAdminAction] options must be an object.");
    }
    for (const key of Object.keys(options)) {
        if (!ALLOWED_OPTION_KEYS.includes(key)) {
            throw new Error(
                `[auditSuperAdminAction] unknown option "${key}". ` +
                `Allowed: ${ALLOWED_OPTION_KEYS.join(", ")}.`
            );
        }
    }

    const {
        action,
        action_from_fn,
        target_type,
        permission_used,
        target_role,
        escalation_effect,
        target_role_from_fn,
        escalation_from_fn,
        skipIf,
        isSuccess,
        actor,
        onError,
        onSuccess,
        allowMultiple,
    } = options;

    const hasStaticAction = action !== undefined && action !== null;
    const hasDynamicAction = typeof action_from_fn === "function";

    if (!hasStaticAction && !hasDynamicAction) {
        throw new Error(
            `[auditSuperAdminAction] one of "action" or "action_from_fn" is required.`
        );
    }
    if (hasStaticAction && !isValidActionName(action)) {
        throw new Error(
            `[auditSuperAdminAction] "action" must match "resource.verb" ` +
            `or a single verb.`
        );
    }
    if (action_from_fn !== undefined && typeof action_from_fn !== "function") {
        throw new Error(
            `[auditSuperAdminAction] "action_from_fn" must be a function when provided.`
        );
    }

    if (target_type !== null && target_type !== undefined) {
        if (typeof target_type !== "string" ||
            !isValidTargetType(target_type.trim())) {
            throw new Error(
                `[auditSuperAdminAction] "target_type" must be slug-like.`
            );
        }
    }

    if (permission_used !== null && permission_used !== undefined) {
        if (typeof permission_used !== "string" ||
            !isValidPermissionUsed(permission_used.trim())) {
            throw new Error(
                `[auditSuperAdminAction] "permission_used" must look like ` +
                `'resource.verb'.`
            );
        }
    }

    if (target_role !== null && target_role !== undefined) {
        if (typeof target_role !== "string" ||
            !isValidTargetRole(target_role.trim())) {
            throw new Error(
                `[auditSuperAdminAction] "target_role" must be slug-like.`
            );
        }
    }

    if (escalation_effect !== null && escalation_effect !== undefined) {
        if (!isValidEscalationEffect(escalation_effect)) {
            throw new Error(
                `[auditSuperAdminAction] "escalation_effect" must be one of: ` +
                `${ALLOWED_ESCALATION_EFFECTS.join(", ")}.`
            );
        }
    }

    const hasStaticRole =
        target_role !== null && target_role !== undefined;
    const hasStaticEffect =
        escalation_effect !== null && escalation_effect !== undefined;
    const hasDynamicRole = typeof target_role_from_fn === "function";
    const hasDynamicEffect = typeof escalation_from_fn === "function";

    if ((hasStaticEffect || hasDynamicEffect) && !(hasStaticRole || hasDynamicRole)) {
        // eslint-disable-next-line no-console
        console.warn(
            "[auditSuperAdminAction] \"escalation_effect\" is set but no " +
            "\"target_role\" is configured. The audit row will be recorded " +
            "with escalationEffect but no targetRole; the model logs a warning at write time."
        );
    }
    if ((hasStaticRole || hasDynamicRole) && !(hasStaticEffect || hasDynamicEffect)) {
        // eslint-disable-next-line no-console
        console.warn(
            "[auditSuperAdminAction] \"target_role\" is set but no " +
            "\"escalation_effect\" is configured. The audit row will be " +
            "recorded with targetRole but no escalationEffect; the model logs a warning at write time."
        );
    }

    for (const key of [
        "target_from_params", "target_from_body", "target_from_locals",
        "target_from_header", "target_from_response",
    ]) {
        const value = options[key];
        if (value !== null && value !== undefined) {
            if (typeof value !== "string" || value.trim() === "") {
                throw new Error(
                    `[auditSuperAdminAction] "${key}" must be a non-empty string when provided.`
                );
            }
        }
    }

    for (const fnKey of [
        "target_from_fn", "target_role_from_fn", "escalation_from_fn",
    ]) {
        const v = options[fnKey];
        if (v !== undefined && typeof v !== "function") {
            throw new Error(
                `[auditSuperAdminAction] "${fnKey}" must be a function when provided.`
            );
        }
    }

    if (skipIf !== undefined && typeof skipIf !== "function") {
        throw new Error(
            `[auditSuperAdminAction] "skipIf" must be a function when provided.`
        );
    }
    if (isSuccess !== undefined && typeof isSuccess !== "function") {
        throw new Error(
            `[auditSuperAdminAction] "isSuccess" must be a function when provided.`
        );
    }
    if (onError !== undefined && typeof onError !== "function") {
        throw new Error(
            `[auditSuperAdminAction] "onError" must be a function when provided.`
        );
    }
    if (onSuccess !== undefined && typeof onSuccess !== "function") {
        throw new Error(
            `[auditSuperAdminAction] "onSuccess" must be a function when provided.`
        );
    }
    if (allowMultiple !== undefined && typeof allowMultiple !== "boolean") {
        throw new Error(
            `[auditSuperAdminAction] "allowMultiple" must be a boolean when provided.`
        );
    }

    if (actor !== undefined && actor !== null) {
        if (typeof actor !== "object" || Array.isArray(actor)) {
            throw new Error(
                `[auditSuperAdminAction] "actor" must be an object when provided.`
            );
        }
        const id = resolveAuditSuperAdminId(actor);
        const email =
            typeof actor.email === "string" &&
            EMAIL_PATTERN.test(actor.email.trim());
        if (!id && !email) {
            throw new Error(
                `[auditSuperAdminAction] "actor" must include either a UUID ` +
                `(uuid or id) or a valid email.`
            );
        }
    }
}

function defaultIsSuccess(res) {
    const code = res?.statusCode;
    if (!Number.isFinite(code)) return false;
    return code >= 200 && code < 400;
}

/* =========================================================
   MIDDLEWARE FACTORY
========================================================= */

module.exports = function auditSuperAdminAction(options = {}) {
    validateOptions(options);

    const AUDIT_DISABLED = readAuditDisabled();
    const IS_PRODUCTION = isProduction();
    const DEBUG = readDebug();
    const APPEND_TIMEOUT_MS = readAppendTimeoutMs();

    if (!IS_PRODUCTION && options.actor) {
        // eslint-disable-next-line no-console
        console.warn(
            "[auditSuperAdminAction] static \"actor\" override is configured. " +
            "Every request through this middleware will be attributed to it. " +
            "Only use this for background jobs / migrations, not HTTP routes."
        );
    }

    const config = Object.freeze({
        action: options.action ?? null,
        action_from_fn:
            typeof options.action_from_fn === "function"
                ? options.action_from_fn
                : null,
        target_type: options.target_type
            ? options.target_type.trim()
            : null,
        permission_used: options.permission_used
            ? options.permission_used.trim()
            : null,
        target_role: options.target_role
            ? options.target_role.trim()
            : null,
        escalation_effect: options.escalation_effect || null,
        target_from_params: options.target_from_params ?? null,
        target_from_body: options.target_from_body ?? null,
        target_from_locals: options.target_from_locals ?? null,
        target_from_header: options.target_from_header ?? null,
        target_from_response: options.target_from_response ?? null,
        target_from_fn:
            typeof options.target_from_fn === "function"
                ? options.target_from_fn
                : null,
        target_role_from_fn:
            typeof options.target_role_from_fn === "function"
                ? options.target_role_from_fn
                : null,
        escalation_from_fn:
            typeof options.escalation_from_fn === "function"
                ? options.escalation_from_fn
                : null,
        skipIf:
            typeof options.skipIf === "function"
                ? options.skipIf
                : null,
        isSuccess:
            typeof options.isSuccess === "function"
                ? options.isSuccess
                : defaultIsSuccess,
        actor: options.actor ?? null,
        onError:
            typeof options.onError === "function"
                ? options.onError
                : null,
        onSuccess:
            typeof options.onSuccess === "function"
                ? options.onSuccess
                : null,
        allowMultiple: options.allowMultiple === true,
    });

    if (AUDIT_DISABLED) {
        return function auditDisabledPassthrough(req, res, next) {
            return next();
        };
    }

    const STAMP = config.allowMultiple
        ? Symbol(`sjr-crownia.superAdminAudit.stamp.${Math.random()}`)
        : Symbol("sjr-crownia.superAdminAudit.stamp");

    function debugLog(step, fields) {
        if (!DEBUG) return;
        // eslint-disable-next-line no-console
        console.log("[SUPER_ADMIN_AUDIT_DEBUG]", {
            ts: new Date().toISOString(),
            step,
            ...fields,
        });
    }

    return function auditSuperAdminActionMiddleware(req, res, next) {
        if (res[STAMP]) return next();

        const snapshot = {
            method: req.method,
            path: sanitize(stripQuery(req.originalUrl), LIMITS.path.max),
            ip: sanitize(normalizeIp(resolveRequestIp(req)), LIMITS.ip.max),
            user_agent: sanitize(
                req.headers?.["user-agent"] || null,
                LIMITS.userAgent.max
            ),
        };

        let logged = false;

        /* 🔴 FIX (round 5): capture the most specific response
           body so the emit path always sees the real value,
           even though `res.end` fires first in Express. */
        let capturedResponseBody;
        let capturedResponseBodySet = false;

        function captureResponseBody(body) {
            if (capturedResponseBodySet) return;
            capturedResponseBody = body;
            capturedResponseBodySet = true;
        }

        function report(error) {
            try {
                if (config.onError) {
                    config.onError(error, {
                        req,
                        res,
                        action: config.action,
                    });
                    return;
                }
                if (!IS_PRODUCTION) {
                    // eslint-disable-next-line no-console
                    console.error("[SUPER_ADMIN_AUDIT_ERROR]", {
                        message: error?.message,
                        code: error?.code,
                        stack: error?.stack,
                        action: config.action,
                    });
                } else {
                    // eslint-disable-next-line no-console
                    console.error("[SUPER_ADMIN_AUDIT_ERROR]", {
                        message: error?.message,
                        code: error?.code,
                        action: config.action,
                    });
                }
            } catch (hookError) {
                // eslint-disable-next-line no-console
                console.error("[SUPER_ADMIN_AUDIT_ONERROR_HOOK_ERROR]", hookError);
            }
        }

        function reportSuccess(row, action, success) {
            if (!config.onSuccess) return;
            try {
                config.onSuccess(row, {
                    req,
                    res,
                    action,
                    success,
                });
            } catch (hookError) {
                // eslint-disable-next-line no-console
                console.error("[SUPER_ADMIN_AUDIT_ONSUCCESS_HOOK_ERROR]", hookError);
            }
        }

        function shouldSkip(responseBody) {
            if (!config.skipIf) return false;
            let skipResult;
            try {
                skipResult = config.skipIf(req, res, responseBody);
            } catch (skipError) {
                report(skipError);
                return false;
            }
            if (isThenable(skipResult)) {
                if (!IS_PRODUCTION) {
                    report(new Error(
                        "[SUPER_ADMIN_AUDIT_SKIP_IF_ASYNC] skipIf returned a Promise; it must be synchronous."
                    ));
                }
                return false;
            }
            return Boolean(skipResult);
        }

        /* 🔴 FIX (round 5): accept `responseBody` and pass it
           through to `action_from_fn`, so callers can branch
           on the actual response body. */
        function resolveAction(responseBody) {
            if (!config.action_from_fn) return config.action;
            try {
                const raw = config.action_from_fn({
                    req,
                    res,
                    responseBody,
                });
                if (isThenable(raw)) {
                    report(new Error(
                        "[SUPER_ADMIN_AUDIT_ACTION_FN_ASYNC] action_from_fn returned a Promise; it must be synchronous."
                    ));
                    return null;
                }
                if (raw === undefined || raw === null || raw === "") {
                    return config.action;
                }
                if (!isValidActionName(String(raw))) {
                    report(new Error(
                        `[SUPER_ADMIN_AUDIT_ACTION_FN_INVALID] value=${JSON.stringify(raw)}`
                    ));
                    return null;
                }
                return String(raw);
            } catch (err) {
                report(err);
                return null;
            }
        }

        function emitAudit(responseBody) {
            if (logged) return;
            logged = true;

            try {
                if (shouldSkip(responseBody)) {
                    debugLog("skip", { action: config.action });
                    return;
                }

                const { superAdmin, rejected } =
                    resolveSuperAdminWithDiagnostics(req, config.actor);

                if (!superAdmin) {
                    if (!IS_PRODUCTION && rejected.length > 0) {
                        // eslint-disable-next-line no-console
                        console.warn(
                            "[auditSuperAdminAction] request had auth candidates but none were super_admin. " +
                            "Audit will be dropped.",
                            { rejected }
                        );
                    }
                    debugLog("no-actor", { action: config.action });
                    return;
                }

                warnIfIdentityUnusable(superAdmin, config.action);

                /* 🔴 FIX (round 5): pass the captured response body. */
                const resolvedAction = resolveAction(responseBody);
                if (!resolvedAction) {
                    debugLog("no-action", { action: config.action });
                    return;
                }

                let success;
                try {
                    const raw = config.isSuccess(req, res, responseBody);
                    if (isThenable(raw)) {
                        if (!IS_PRODUCTION) {
                            report(new Error(
                                "[SUPER_ADMIN_AUDIT_IS_SUCCESS_ASYNC] isSuccess returned a Promise; it must be synchronous."
                            ));
                        }
                        success = defaultIsSuccess(res);
                    } else {
                        success = Boolean(raw);
                    }
                } catch (predicateError) {
                    report(predicateError);
                    success = defaultIsSuccess(res);
                }

                const rawTargetId = extractTargetId({
                    req, res, responseBody, options: config, report,
                });
                const targetId = sanitize(rawTargetId, LIMITS.targetId.max);

                let targetRole = config.target_role;
                if (config.target_role_from_fn) {
                    try {
                        const v = config.target_role_from_fn(
                            req, res, responseBody
                        );
                        if (isThenable(v)) {
                            if (!IS_PRODUCTION) {
                                report(new Error(
                                    "[SUPER_ADMIN_AUDIT_TARGET_ROLE_FN_ASYNC] target_role_from_fn returned a Promise; it must be synchronous."
                                ));
                            }
                        } else if (v === "" || v === undefined || v === null) {
                            /* treated as "not provided" */
                        } else if (isValidTargetRole(v)) {
                            targetRole = sanitize(v, LIMITS.targetRole.max);
                        } else {
                            report(new Error(
                                `[SUPER_ADMIN_AUDIT_TARGET_ROLE_INVALID] value=${JSON.stringify(v)} action=${resolvedAction}`
                            ));
                        }
                    } catch (fnErr) {
                        report(fnErr);
                    }
                }

                let escalationEffect = config.escalation_effect;
                if (config.escalation_from_fn) {
                    try {
                        const v = config.escalation_from_fn(
                            req, res, responseBody
                        );
                        if (isThenable(v)) {
                            if (!IS_PRODUCTION) {
                                report(new Error(
                                    "[SUPER_ADMIN_AUDIT_ESCALATION_FN_ASYNC] escalation_from_fn returned a Promise; it must be synchronous."
                                ));
                            }
                        } else if (v === "" || v === undefined || v === null) {
                            /* treated as "not provided" */
                        } else if (isValidEscalationEffect(v)) {
                            escalationEffect = v;
                        } else {
                            report(new Error(
                                `[SUPER_ADMIN_AUDIT_ESCALATION_INVALID] value=${JSON.stringify(v)} action=${resolvedAction}`
                            ));
                        }
                    } catch (fnErr) {
                        report(fnErr);
                    }
                }

                const auditSuperAdminId =
                    resolveAuditSuperAdminId(superAdmin);

                debugLog("write-start", {
                    action: resolvedAction,
                    super_admin_id: auditSuperAdminId,
                });

                const promise = SuperAdminAuditLog.tryAppend({
                    superAdminId: auditSuperAdminId,
                    superAdminEmail:
                        superAdmin.email ?? superAdmin.superAdminEmail ?? null,
                    superAdminRole:
                        superAdmin.role ?? superAdmin.superAdminRole ?? null,

                    action: resolvedAction,
                    permissionUsed: config.permission_used,
                    targetType: config.target_type,
                    targetId,
                    targetRole,
                    escalationEffect,

                    method: snapshot.method,
                    path: snapshot.path,
                    statusCode: res.statusCode,

                    ip: snapshot.ip,
                    userAgent: snapshot.user_agent,

                    success,
                });

                if (isThenable(promise)) {
                    let settled = false;
                    const timer = setTimeout(() => {
                        if (settled) return;
                        settled = true;
                        report(new Error(
                            `[SUPER_ADMIN_AUDIT_APPEND_TIMEOUT] tryAppend did not settle within ${APPEND_TIMEOUT_MS} ms.`
                        ));
                        debugLog("write-timeout", {
                            action: resolvedAction,
                        });
                    }, APPEND_TIMEOUT_MS);
                    if (typeof timer.unref === "function") timer.unref();

                    promise
                        .then((row) => {
                            /* 🔴 FIX (round 5): timeout already
                               reported — do not also call
                               onSuccess, per documented contract. */
                            if (settled) {
                                debugLog("write-late-ok", {
                                    action: resolvedAction,
                                    audit_id: row?.id,
                                });
                                return;
                            }
                            settled = true;
                            clearTimeout(timer);
                            if (row) {
                                debugLog("write-ok", {
                                    action: resolvedAction,
                                    audit_id: row.id,
                                });
                                reportSuccess(row, resolvedAction, success);
                            } else {
                                debugLog("write-failed", {
                                    action: resolvedAction,
                                    reason:
                                        "tryAppend returned null — see prior log for cause.",
                                });
                                if (!IS_PRODUCTION) {
                                    // eslint-disable-next-line no-console
                                    console.warn(
                                        "[SUPER_ADMIN_AUDIT_WRITE_SKIPPED]",
                                        {
                                            action: resolvedAction,
                                            reason:
                                                "tryAppend returned null — see prior log for cause.",
                                        }
                                    );
                                }
                            }
                        })
                        .catch((err) => {
                            /* 🔴 FIX (round 5): timeout already
                               reported — do not also call
                               onError, per documented contract. */
                            if (settled) {
                                debugLog("write-late-error", {
                                    action: resolvedAction,
                                    message: err?.message,
                                    code: err?.code,
                                });
                                return;
                            }
                            settled = true;
                            clearTimeout(timer);
                            debugLog("write-error", {
                                action: resolvedAction,
                                message: err?.message,
                                code: err?.code,
                            });
                            report(err);
                        });
                } else if (promise) {
                    /* Non-promise return — treat as a written row. */
                    reportSuccess(promise, resolvedAction, success);
                }
            } catch (error) {
                report(error);
            }
        }

        /* 🔴 FIX (round 5): every patched method now captures
           the most specific body available. json > send > end,
           so the first emit (from res.end) still reports the
           JSON object rather than `null`. */
        const originalJson =
            typeof res.json === "function" ? res.json.bind(res) : null;
        if (originalJson) {
            res.json = function patchedJson(responseBody) {
                captureResponseBody(responseBody);
                try { return originalJson(responseBody); }
                finally { emitAudit(capturedResponseBody); }
            };
        }

        const originalSend =
            typeof res.send === "function" ? res.send.bind(res) : null;
        if (originalSend) {
            res.send = function patchedSend(responseBody) {
                captureResponseBody(responseBody);
                try { return originalSend(responseBody); }
                finally { emitAudit(capturedResponseBody); }
            };
        }

        const originalEnd =
            typeof res.end === "function" ? res.end.bind(res) : null;
        if (originalEnd) {
            res.end = function patchedEnd(...args) {
                captureResponseBody(args[0] ?? null);
                try { return originalEnd(...args); }
                finally { emitAudit(capturedResponseBody); }
            };
        }

        res[STAMP] = true;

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
module.exports.TARGET_ROLE_PATTERN = TARGET_ROLE_PATTERN;
module.exports.ALLOWED_ESCALATION_EFFECTS = ALLOWED_ESCALATION_EFFECTS;
module.exports.UUID_V4_PATTERN = UUID_V4_PATTERN;
module.exports.ALLOWED_SUPER_ADMIN_ROLES = ALLOWED_SUPER_ADMIN_ROLES;
module.exports.isValidActionName = isValidActionName;
module.exports.isValidTargetType = isValidTargetType;
module.exports.isValidPermissionUsed = isValidPermissionUsed;
module.exports.isValidTargetRole = isValidTargetRole;
module.exports.isValidEscalationEffect = isValidEscalationEffect;
module.exports.ALLOWED_OPTION_KEYS = ALLOWED_OPTION_KEYS;
module.exports.defaultIsSuccess = defaultIsSuccess;
module.exports.readAuditDisabled = readAuditDisabled;
module.exports.isProduction = isProduction;
module.exports.readDebug = readDebug;
module.exports.readAppendTimeoutMs = readAppendTimeoutMs;