"use strict";

/* =========================================================
   SJR CROWNIA
   ADMIN ROLE ENFORCEMENT

   FILE:
   src/middleware/admin/requireAdminRole.js

   RESPONSIBILITY
   ---------------------------------------------------------
   • Ensure req.admin exists (i.e. JWT ran first)
   • Ensure req.admin.role is one of the allowed roles
   • Validate the role list at creation time
   • Support mode: "any" (default) / "all" / "exact"
   • Support wildcard: requireAdminRole("*") = any admin

   Runs AFTER authenticateAdminJWT.

   NOTE
   ---------------------------------------------------------
   `req.admin.id` may be a non-empty string (numeric string
   like "3" or a UUID) OR a positive integer. Both are
   accepted here; downstream code decides what it needs.

   MODE SEMANTICS
   ---------------------------------------------------------
   • "any"   — admin's role is in the list (default)
   • "all"   — admin must have ALL listed roles. In a
               single-role system this only works for a
               one-element list, OR when req.admin.roles
               is an array of roles.
   • "exact" — the list has exactly one role and it matches
               the admin's role. Use this to be explicit
               about "only this role, nothing else".

   An empty roles list means "any authenticated admin".
   Using an empty list with mode "all" or "exact" is a
   configuration error and throws at creation time.

   `skipIf` MUST be synchronous. If it returns a Promise,
   the middleware treats it as truthy and skips the role
   check — a fail-open footgun. Use a synchronous predicate.
========================================================= */

/* =========================================================
   MODEL BOOTSTRAP (safe under circular deps / tests)
========================================================= */

let Admin = null;
try {
    // eslint-disable-next-line global-require
    Admin = require("../../../models/admin/adminModel");
} catch (_err) {
    Admin = null;
}

/* =========================================================
   CONSTANTS
========================================================= */

const FALLBACK_ROLES = Object.freeze([
    "super_admin",
    "admin",
    "moderator",
]);

const ALL_ADMIN_ROLES = Object.freeze([
    ...((Admin && Admin.ALL_ADMIN_ROLES) || FALLBACK_ROLES),
]);

const WILDCARD = "*";
const ALLOWED_MODES = Object.freeze(["any", "all", "exact"]);

/* Lowercase, 1–32 chars, starts with a letter, may contain
   digits, underscores, and hyphens. */
const ROLE_PATTERN = /^[a-z][a-z0-9_-]{0,31}$/;

const LIMITS = Object.freeze({
    roles: { min: 0, max: ALL_ADMIN_ROLES.length },
});

/* Keys allowed in the options object. Anything else throws. */
const ALLOWED_OPTION_KEYS = Object.freeze([
    "roles",
    "mode",
    "skipIf",
]);

/* =========================================================
   FACTORY OPTION PARSING
   ---------------------------------------------------------
   Accepts:
     requireAdminRole("admin")
     requireAdminRole("admin", "moderator")
     requireAdminRole(["admin", "moderator"])
     requireAdminRole({ roles: [...], mode: "all", skipIf })
========================================================= */

function parseFactoryArgs(args) {
    /* Single object → spread as options. */
    if (
        args.length === 1 &&
        args[0] !== null &&
        typeof args[0] === "object" &&
        !Array.isArray(args[0])
    ) {
        return { ...args[0] };
    }

    /* Single array → treat as the roles list. */
    if (args.length === 1 && Array.isArray(args[0])) {
        return { roles: [...args[0]], mode: "any" };
    }

    /* Variadic → treat as the roles list. */
    return {
        roles: [...args],
        mode: "any",
    };
}

/* =========================================================
   OPTION VALIDATION
========================================================= */

function validateFactoryOptions(options) {
    if (!options || typeof options !== "object") {
        throw new Error(
            "[requireAdminRole] options must be an object."
        );
    }

    /* Reject unknown keys — catches typos like "role" instead
       of "roles", which would otherwise silently allow anyone. */
    for (const key of Object.keys(options)) {
        if (!ALLOWED_OPTION_KEYS.includes(key)) {
            throw new Error(
                `[requireAdminRole] unknown option "${key}". ` +
                `Allowed: ${ALLOWED_OPTION_KEYS.join(", ")}.`
            );
        }
    }

    const mode = options.mode ?? "any";

    if (!ALLOWED_MODES.includes(mode)) {
        throw new Error(
            `[requireAdminRole] "mode" must be one of: ${ALLOWED_MODES.join(
                ", "
            )}.`
        );
    }

    let roles = options.roles ?? [];

    if (!Array.isArray(roles)) {
        throw new Error(
            `[requireAdminRole] "roles" must be an array ` +
            `(got: ${typeof roles}). ` +
            `Use requireAdminRole("admin") or requireAdminRole(["admin","moderator"]).`
        );
    }

    if (roles.includes(WILDCARD) && roles.length > 1) {
        throw new Error(
            `[requireAdminRole] "*" (wildcard) cannot be combined with other roles.`
        );
    }

    for (const role of roles) {
        if (typeof role !== "string") {
            throw new Error(
                `[requireAdminRole] Every role must be a string (got: ${typeof role}).`
            );
        }

        if (role === WILDCARD) continue;

        if (!ROLE_PATTERN.test(role)) {
            throw new Error(
                `[requireAdminRole] Invalid role format: "${role}". Roles must match ${ROLE_PATTERN}.`
            );
        }
    }

    /* Deduplicate (stable order). */
    roles = [...new Set(roles)];

    /* Enforce the max AFTER dedup so a caller can't smuggle
       in extra entries via duplicates. */
    if (roles.length > LIMITS.roles.max) {
        throw new Error(
            `[requireAdminRole] Too many roles (max ${LIMITS.roles.max}, got ${roles.length}).`
        );
    }

    const unknown = roles.filter(
        (r) => r !== WILDCARD && !ALL_ADMIN_ROLES.includes(r)
    );

    if (unknown.length > 0) {
        throw new Error(
            `[requireAdminRole] Unknown role(s): ${unknown.join(
                ", "
            )}. Known roles: ${ALL_ADMIN_ROLES.join(", ")}.`
        );
    }

    /* Sanity-check mode/list combinations. */
    if (mode === "exact" && roles.length !== 1) {
        throw new Error(
            `[requireAdminRole] mode "exact" requires exactly one role (got ${roles.length}).`
        );
    }

    if (mode === "all" && roles.length === 0) {
        throw new Error(
            `[requireAdminRole] mode "all" requires at least one role.`
        );
    }

    if (
        options.skipIf !== undefined &&
        typeof options.skipIf !== "function"
    ) {
        throw new Error(
            `[requireAdminRole] "skipIf" must be a function when provided.`
        );
    }

    return {
        roles,
        mode,
        skipIf:
            typeof options.skipIf === "function"
                ? options.skipIf
                : null,
    };
}

/* =========================================================
   ROLE MATCHING
   ---------------------------------------------------------
   `adminRoles` is the set of roles the admin has. In the
   single-role model used here it is a one-element array
   containing `adminRole`. If `req.admin.roles` is present
   (array), it is used as-is so mode "all" can work.
========================================================= */

function normalizeAdminRoles(admin) {
    if (!admin || typeof admin !== "object") return [];

    if (Array.isArray(admin.roles) && admin.roles.length > 0) {
        return admin.roles.filter((r) => typeof r === "string");
    }

    if (typeof admin.role === "string" && admin.role.length > 0) {
        return [admin.role];
    }

    return [];
}

function isRoleAllowed(adminRoles, { roles, mode }) {
    if (roles.length === 0) return true;
    if (roles.includes(WILDCARD)) return true;
    if (adminRoles.length === 0) return false;

    /* Every admin role must be a known role. */
    const knownAdminRoles = adminRoles.filter((r) =>
        ALL_ADMIN_ROLES.includes(r)
    );
    if (knownAdminRoles.length === 0) return false;

    switch (mode) {
        case "any":
            return roles.some((r) => knownAdminRoles.includes(r));
        case "all":
            return roles.every((r) => knownAdminRoles.includes(r));
        case "exact":
            /* Exactly one required role and the admin has only
               that role. */
            return (
                roles.length === 1 &&
                knownAdminRoles.length === 1 &&
                knownAdminRoles[0] === roles[0]
            );
        default:
            return false;
    }
}

/* =========================================================
   RESPONSE HELPERS
========================================================= */

const isProduction = process.env.NODE_ENV === "production";

function unauthenticated(res) {
    if (typeof res?.set === "function") {
        res.set(
            "WWW-Authenticate",
            'Bearer realm="sjr-crownia-admin", error="invalid_request"'
        );
    }
    return res.status(401).json({
        success: false,
        code: "ADMIN_NOT_AUTHENTICATED",
        message: "Admin authentication is required.",
    });
}

function forbidden(res, config, adminRoles) {
    const body = {
        success: false,
        code: "ADMIN_FORBIDDEN",
        message: "You do not have permission to perform this action.",
    };

    if (!isProduction) {
        body.required_roles = config.roles;
        body.mode = config.mode;
        body.your_roles = adminRoles;
    }

    return res.status(403).json(body);
}

/* =========================================================
   ID SHAPE CHECK
   ---------------------------------------------------------
   Accepts:
     • non-empty, non-whitespace string ("3", "uuid-…")
     • positive integer (3)
   ========================================================= */

function hasValidAdminId(value) {
    if (typeof value === "string") return value.trim().length > 0;
    if (typeof value === "number") {
        return Number.isInteger(value) && value > 0;
    }
    return false;
}

/* =========================================================
   MIDDLEWARE FACTORY
========================================================= */

function requireAdminRole(...args) {
    const parsed = parseFactoryArgs(args);
    const config = Object.freeze(validateFactoryOptions(parsed));

    return function requireAdminRoleMiddleware(req, res, next) {
        /* 1. Authentication check */
        if (
            !req.admin ||
            typeof req.admin !== "object" ||
            !hasValidAdminId(req.admin.id)
        ) {
            return unauthenticated(res);
        }

        /* 2. skipIf hook — errors are logged, not swallowed,
              and the role check proceeds (fail closed).

              skipIf MUST be synchronous. A returned Promise is
              treated as truthy and would fail open, so we
              detect it and warn (in dev) before treating it
              as "do not skip". */
        if (config.skipIf) {
            try {
                const result = config.skipIf(req, res);
                if (result && typeof result.then === "function") {
                    if (!isProduction) {
                        console.error(
                            "[REQUIRE_ADMIN_ROLE_SKIP_IF_ASYNC]",
                            "skipIf returned a Promise; it must be synchronous. " +
                            "Ignoring and proceeding with the role check."
                        );
                    }
                    /* Fall through to role check. */
                } else if (result) {
                    return next();
                }
            } catch (skipError) {
                console.error(
                    "[REQUIRE_ADMIN_ROLE_SKIP_IF_ERROR]",
                    {
                        method: req.method,
                        path: req.originalUrl,
                        error: skipError,
                    }
                );
                /* Fall through to role check. */
            }
        }

        /* 3. Resolve admin roles (array or single). */
        const adminRoles = normalizeAdminRoles(req.admin);

        if (adminRoles.length === 0) {
            return forbidden(res, config, adminRoles);
        }

        /* 4. Role check */
        if (!isRoleAllowed(adminRoles, config)) {
            return forbidden(res, config, adminRoles);
        }

        return next();
    };
}

/* =========================================================
   EXPORTS
========================================================= */

module.exports = requireAdminRole;

module.exports.ALL_ADMIN_ROLES = ALL_ADMIN_ROLES;
module.exports.WILDCARD = WILDCARD;
module.exports.ALLOWED_MODES = ALLOWED_MODES;
module.exports.ALLOWED_OPTION_KEYS = ALLOWED_OPTION_KEYS;
module.exports.ROLE_PATTERN = ROLE_PATTERN;
module.exports.LIMITS = LIMITS;
module.exports.FALLBACK_ROLES = FALLBACK_ROLES;
module.exports.parseFactoryArgs = parseFactoryArgs;
module.exports.validateFactoryOptions = validateFactoryOptions;
module.exports.normalizeAdminRoles = normalizeAdminRoles;
module.exports.isRoleAllowed = isRoleAllowed;
module.exports.hasValidAdminId = hasValidAdminId;