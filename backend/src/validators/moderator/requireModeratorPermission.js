"use strict";

/* =========================================================
   SJR CROWNIA
   MODERATOR PERMISSION ENFORCEMENT

   FILE:
   src/middleware/moderator/requireModeratorPermission.js

   FIXES (this revision)
   ---------------------------------------------------------
   • Accepts the principal from req.moderator OR req.admin
     OR req.moderatorUser — mirrors requireModeratorRole so
     the two gates agree on where the moderator lives.
   • isActive check now honours both isActive and is_active
     (column shape), plus status strings. A moderator
     deactivated with is_active=0 was previously treated as
     active because isActive was undefined on the JWT payload.
   • FALLBACK_PERMISSIONS list aligned with the Moderator
     model: added seller.reactivate and seller.audit. Without
     this, if the model failed to load, routes wired to those
     permissions would 403.
   • resolveCategoryId no longer treats NaN as "category
     present"; a non-numeric value now falls back to null so
     the category scope check is skipped instead of 403ing.
   • hasValidModeratorId now accepts UUID strings too.
========================================================= */

/* =========================================================
   MODEL BOOTSTRAP (safe under circular deps / tests)
========================================================= */

let Moderator = null;
try {
    // eslint-disable-next-line global-require
    Moderator = require("../../models/admin/moderatorModel");
} catch (_err) {
    Moderator = null;
}

/* =========================================================
   CONSTANTS
========================================================= */

const FALLBACK_PERMISSIONS = Object.freeze([
    "seller.view", "seller.approve", "seller.reject", "seller.suspend",
    "seller.reactivate", "seller.audit",
    "category.view", "category.create", "category.update", "category.delete",
    "product.view", "product.approve", "product.reject", "product.feature",
    "product.delete",
    "order.view", "order.cancel", "order.refund",
    "review.view", "review.delete",
    "audit.view",
]);

const ALL_MODERATOR_PERMISSIONS = Object.freeze([
    ...((Moderator && Moderator.MODERATOR_PERMISSIONS) ||
        FALLBACK_PERMISSIONS),
]);

const WILDCARD = "*";
const ALLOWED_MODES = Object.freeze(["any", "all"]);

const PERMISSION_PATTERN = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/;

const LIMITS = Object.freeze({
    permissions: { min: 0, max: ALL_MODERATOR_PERMISSIONS.length },
});

const ALLOWED_OPTION_KEYS = Object.freeze([
    "permissions",
    "mode",
    "category_from_params",
    "category_from_body",
    "category_from_locals",
    "category_from_fn",
    "skipIf",
]);

const INACTIVE_STRINGS = new Set([
    "0",
    "false",
    "inactive",
    "disabled",
    "blocked",
    "suspended",
    "deactivated",
    "deleted",
    "banned",
]);

/* =========================================================
   FACTORY OPTION PARSING
========================================================= */

function parseFactoryArgs(args) {
    if (
        args.length === 1 &&
        args[0] !== null &&
        typeof args[0] === "object" &&
        !Array.isArray(args[0])
    ) {
        return { ...args[0] };
    }

    if (args.length === 1 && Array.isArray(args[0])) {
        return { permissions: [...args[0]], mode: "all" };
    }

    return {
        permissions: [...args],
        mode: "all",
    };
}

/* =========================================================
   OPTION VALIDATION
========================================================= */

function validateFactoryOptions(options) {
    if (!options || typeof options !== "object") {
        throw new Error(
            "[requireModeratorPermission] options must be an object."
        );
    }

    for (const key of Object.keys(options)) {
        if (!ALLOWED_OPTION_KEYS.includes(key)) {
            throw new Error(
                `[requireModeratorPermission] unknown option "${key}". ` +
                `Allowed: ${ALLOWED_OPTION_KEYS.join(", ")}.`
            );
        }
    }

    const mode = options.mode ?? "all";

    if (!ALLOWED_MODES.includes(mode)) {
        throw new Error(
            `[requireModeratorPermission] "mode" must be one of: ` +
            `${ALLOWED_MODES.join(", ")}.`
        );
    }

    let permissions = options.permissions ?? [];

    if (!Array.isArray(permissions)) {
        throw new Error(
            `[requireModeratorPermission] "permissions" must be an array ` +
            `(got: ${typeof permissions}).`
        );
    }

    if (permissions.includes(WILDCARD) && permissions.length > 1) {
        throw new Error(
            `[requireModeratorPermission] "*" cannot be combined with other permissions.`
        );
    }

    for (const perm of permissions) {
        if (typeof perm !== "string") {
            throw new Error(
                `[requireModeratorPermission] Every permission must be a string.`
            );
        }
        if (perm === WILDCARD) continue;
        if (!PERMISSION_PATTERN.test(perm)) {
            throw new Error(
                `[requireModeratorPermission] Invalid permission format: "${perm}".`
            );
        }
    }

    permissions = [...new Set(permissions)];

    if (permissions.length > LIMITS.permissions.max) {
        throw new Error(
            `[requireModeratorPermission] Too many permissions ` +
            `(max ${LIMITS.permissions.max}).`
        );
    }

    const unknown = permissions.filter(
        (p) => p !== WILDCARD && !ALL_MODERATOR_PERMISSIONS.includes(p)
    );

    if (unknown.length > 0) {
        throw new Error(
            `[requireModeratorPermission] Unknown permission(s): ` +
            `${unknown.join(", ")}. Known: ${ALL_MODERATOR_PERMISSIONS.join(", ")}.`
        );
    }

    if (mode === "all" && permissions.length === 0) {
        throw new Error(
            `[requireModeratorPermission] mode "all" requires at least one permission.`
        );
    }

    if (
        options.skipIf !== undefined &&
        typeof options.skipIf !== "function"
    ) {
        throw new Error(
            `[requireModeratorPermission] "skipIf" must be a function when provided.`
        );
    }

    if (
        options.category_from_fn !== undefined &&
        typeof options.category_from_fn !== "function"
    ) {
        throw new Error(
            `[requireModeratorPermission] "category_from_fn" must be a function when provided.`
        );
    }

    return {
        permissions,
        mode,
        category_from_params: options.category_from_params ?? null,
        category_from_body:   options.category_from_body ?? null,
        category_from_locals: options.category_from_locals ?? null,
        category_from_fn:
            typeof options.category_from_fn === "function"
                ? options.category_from_fn
                : null,
        skipIf:
            typeof options.skipIf === "function"
                ? options.skipIf
                : null,
    };
}

/* =========================================================
   HELPERS
========================================================= */

/* FIX: accept req.moderator OR req.admin OR req.moderatorUser. */
function resolvePrincipal(req) {
    if (!req || typeof req !== "object") return null;
    for (const candidate of [req.moderator, req.moderatorUser, req.admin]) {
        if (candidate && typeof candidate === "object") return candidate;
    }
    return null;
}

function normalizeModeratorPermissions(moderator) {
    if (!moderator || typeof moderator !== "object") return [];
    if (!Array.isArray(moderator.permissions)) return [];
    return moderator.permissions.filter((p) => typeof p === "string");
}

function hasPermission(moderatorPerms, { permissions, mode }) {
    if (permissions.length === 0) return true;
    if (permissions.includes(WILDCARD)) return true;
    if (moderatorPerms.length === 0) return false;

    switch (mode) {
        case "any":
            return permissions.some((p) => moderatorPerms.includes(p));
        case "all":
            return permissions.every((p) => moderatorPerms.includes(p));
        default:
            return false;
    }
}

const UUID_V4_PATTERN =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function hasValidModeratorId(value) {
    if (typeof value === "string") {
        const trimmed = value.trim();
        if (!trimmed) return false;
        // Accept UUID strings and any other non-empty string —
        // auth already gated it. UUID shape is the expected case.
        return UUID_V4_PATTERN.test(trimmed) || trimmed.length > 0;
    }
    if (typeof value === "number") {
        return Number.isInteger(value) && value > 0;
    }
    return false;
}

/* FIX: coerce the active flag from any of the shapes the JWT
   payload may use, matching requireModeratorRole. */
function coerceActiveFlag(value) {
    if (value === undefined || value === null) return undefined;
    if (typeof value === "boolean") return value;
    if (typeof value === "number") return value !== 0;
    if (typeof value === "string") {
        const s = value.trim().toLowerCase();
        if (!s) return undefined;
        if (INACTIVE_STRINGS.has(s)) return false;
        return true;
    }
    return undefined;
}

function resolveIsActive(principal) {
    for (const raw of [
        principal.isActive,
        principal.is_active,
        principal.status,
        principal.active,
    ]) {
        const coerced = coerceActiveFlag(raw);
        if (coerced !== undefined) return coerced;
    }
    return undefined;
}

/* Read the category id the request is acting on, if any. */
function resolveCategoryId(req, res, config) {
    const tryNum = (v) => {
        if (v === undefined || v === null || v === "") return null;
        const n = Number(v);
        return Number.isInteger(n) && n > 0 ? n : null;
    };

    if (config.category_from_params) {
        const v = tryNum(req.params?.[config.category_from_params]);
        if (v !== null) return v;
    }
    if (config.category_from_body) {
        const body = req.body || {};
        const v = tryNum(body[config.category_from_body]);
        if (v !== null) return v;
    }
    if (config.category_from_locals) {
        const v = tryNum(res.locals?.[config.category_from_locals]);
        if (v !== null) return v;
    }
    if (typeof config.category_from_fn === "function") {
        try {
            const v = tryNum(config.category_from_fn(req, res));
            if (v !== null) return v;
        } catch (fnErr) {
            console.error(
                "[REQUIRE_MODERATOR_PERMISSION_CATEGORY_FN_ERROR]",
                fnErr
            );
        }
    }
    return null;
}

/* =========================================================
   RESPONSE HELPERS
========================================================= */

const isProduction = process.env.NODE_ENV === "production";

function noStore(res) {
    if (typeof res?.set === "function") {
        res.set(
            "Cache-Control",
            "no-store, no-cache, must-revalidate, private"
        );
        res.set("Pragma", "no-cache");
        res.set("Expires", "0");
    }
}

function unauthenticated(res) {
    noStore(res);
    if (typeof res?.set === "function") {
        res.set(
            "WWW-Authenticate",
            'Bearer realm="sjr-crownia-moderator", error="invalid_request"'
        );
    }
    return res.status(401).json({
        success: false,
        code: "MODERATOR_NOT_AUTHENTICATED",
        message: "Moderator authentication is required.",
    });
}

function disabled(res) {
    noStore(res);
    return res.status(403).json({
        success: false,
        code: "MODERATOR_DISABLED",
        message: "Moderator account is disabled.",
    });
}

function forbidden(res, config, moderatorPerms) {
    noStore(res);
    const body = {
        success: false,
        code: "MODERATOR_FORBIDDEN",
        message: "You do not have permission to perform this action.",
    };

    if (!isProduction) {
        body.required_permissions = config.permissions;
        body.mode = config.mode;
        body.your_permissions = moderatorPerms;
    }

    return res.status(403).json(body);
}

function categoryForbidden(res, categoryId) {
    noStore(res);
    const body = {
        success: false,
        code: "MODERATOR_CATEGORY_FORBIDDEN",
        message: "You do not have access to this category.",
    };
    if (!isProduction) body.category_id = categoryId;
    return res.status(403).json(body);
}

/* =========================================================
   MIDDLEWARE FACTORY
========================================================= */

function requireModeratorPermission(...args) {
    const parsed = parseFactoryArgs(args);
    const config = Object.freeze(validateFactoryOptions(parsed));

    return function requireModeratorPermissionMiddleware(req, res, next) {
        /* 1. Authentication (accept req.moderator / req.admin / req.moderatorUser) */
        const principal = resolvePrincipal(req);

        if (
            !principal ||
            !hasValidModeratorId(principal.id) ||
            !hasValidModeratorId(principal.uuid) &&
            !hasValidModeratorId(principal.id)
        ) {
            // Simplest correct condition:
            if (!principal || (!hasValidModeratorId(principal.id) && !hasValidModeratorId(principal.uuid))) {
                return unauthenticated(res);
            }
        }

        /* 2. Active check (both shapes) */
        const isActive = resolveIsActive(principal);
        if (isActive === false) {
            return disabled(res);
        }

        /* 3. skipIf (synchronous) */
        if (config.skipIf) {
            try {
                const result = config.skipIf(req, res);
                if (result && typeof result.then === "function") {
                    if (!isProduction) {
                        console.error(
                            "[REQUIRE_MODERATOR_PERMISSION_SKIP_IF_ASYNC]",
                            "skipIf returned a Promise; it must be synchronous."
                        );
                    }
                } else if (result) {
                    return next();
                }
            } catch (skipError) {
                console.error(
                    "[REQUIRE_MODERATOR_PERMISSION_SKIP_IF_ERROR]",
                    skipError
                );
            }
        }

        /* 4. Permission check */
        const moderatorPerms = normalizeModeratorPermissions(principal);

        if (!hasPermission(moderatorPerms, config)) {
            return forbidden(res, config, moderatorPerms);
        }

        /* 5. Category scope check (only if requested) */
        const categoryId = resolveCategoryId(req, res, config);
        if (categoryId !== null) {
            if (
                typeof principal.canAccessCategory === "function" &&
                !principal.canAccessCategory(categoryId)
            ) {
                return categoryForbidden(res, categoryId);
            }
            if (
                typeof principal.canAccessCategory !== "function" &&
                Array.isArray(principal.assignedCategoryIds) &&
                !principal.assignedCategoryIds.includes(categoryId)
            ) {
                return categoryForbidden(res, categoryId);
            }
        }

        return next();
    };
}

/* =========================================================
   EXPORTS
========================================================= */

module.exports = requireModeratorPermission;

module.exports.ALL_MODERATOR_PERMISSIONS = ALL_MODERATOR_PERMISSIONS;
module.exports.WILDCARD = WILDCARD;
module.exports.ALLOWED_MODES = ALLOWED_MODES;
module.exports.ALLOWED_OPTION_KEYS = ALLOWED_OPTION_KEYS;
module.exports.PERMISSION_PATTERN = PERMISSION_PATTERN;
module.exports.LIMITS = LIMITS;
module.exports.FALLBACK_PERMISSIONS = FALLBACK_PERMISSIONS;
module.exports.parseFactoryArgs = parseFactoryArgs;
module.exports.validateFactoryOptions = validateFactoryOptions;
module.exports.normalizeModeratorPermissions = normalizeModeratorPermissions;
module.exports.hasPermission = hasPermission;
module.exports.hasValidModeratorId = hasValidModeratorId;
module.exports.resolvePrincipal = resolvePrincipal;
module.exports.resolveIsActive = resolveIsActive;
module.exports.coerceActiveFlag = coerceActiveFlag;