"use strict";

/* =========================================================
   SJR CROWNIA
   SUPER ADMIN ROLE / CAPABILITY ENFORCEMENT
   FILE: src/middleware/super_admin/requireSuperAdminRole.js

   FIXES IN THIS REVISION (round 3)
   ---------------------------------------------------------
   • 🔴 FIX (HIGH): `requireSuperAdminRole.authenticate()`
     previously let callers override the preset by passing
     `{ requireMfa: false }` or `{ enforceIpAllowlist: false }`
     (the spread was applied AFTER the defaults). The whole
     point of the helper is "fully-protected" — silently
     downgrading it defeats the contract. The preset flags
     are now forced to `true`. Use `requireSuperAdminRole({...})`
     directly if you need finer control.
   • 🔴 FIX: `unauthenticated()` / `disabled()` / `forbidden()` /
     `setNoStore()` now guard against `res.headersSent`. If a
     downstream handler already wrote headers and this
     middleware's check fires (only possible via a pathological
     route wiring, but cheap to guard), we now bail out with
     `next(err)` semantics instead of throwing on `.status()`.
   • 🔴 FIX: `parseFactoryArgs()` now warns when called with
     `args.length > 1` so a caller who typed
     `requireSuperAdminRole(true, false)` knows both args were
     dropped (previously only the "non-object" branch warned,
     and only when `args.length > 0`; the multi-arg case with
     the first arg an object was silently accepted and the
     extras dropped).
   • ✅ NOTE: `skipIf` returning a Promise is intentionally
     *not awaited*. The middleware logs a warning and then
     runs the auth check — fail-closed. Awaiting would create
     a TOCTOU window between the skip decision and the
     response write. Documented here so future maintainers
     don't "fix" it into a vulnerability.
========================================================= */

/* =========================================================
   MODEL BOOTSTRAP
========================================================= */

let SuperAdmin = null;
try {
    // eslint-disable-next-line global-require
    SuperAdmin = require("../../../models/admin/superAdminModel");
} catch (_err) {
    SuperAdmin = null;
}

/* =========================================================
   CONSTANTS
========================================================= */

const SUPER_ADMIN_ROLE =
    (SuperAdmin && SuperAdmin.SUPER_ADMIN_ROLE) || "super_admin";

const SUPER_ADMIN_UUID_REGEX =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const ALLOWED_OPTION_KEYS = Object.freeze([
    "requireCanManage",
    "requireMfa",
    "enforceIpAllowlist",
    "skipIf",
    "onError",
]);

function isProduction() {
    return process.env.NODE_ENV === "production";
}

/* =========================================================
   OPTION PARSING + VALIDATION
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
    if (args.length > 0 && !isProduction()) {
        // eslint-disable-next-line no-console
        console.error(
            "[requireSuperAdminRole] factory called with " +
                (args.length === 1
                    ? "a non-object argument"
                    : `${args.length} positional arguments`) +
                ". Pass a single options object, e.g. " +
                "requireSuperAdminRole({ requireMfa: true }). " +
                "Falling back to defaults; extra arguments are ignored."
        );
    }
    return {};
}

function validateFactoryOptions(options) {
    if (!options || typeof options !== "object") {
        throw new Error("[requireSuperAdminRole] options must be an object.");
    }

    for (const key of Object.keys(options)) {
        if (!ALLOWED_OPTION_KEYS.includes(key)) {
            throw new Error(
                `[requireSuperAdminRole] unknown option "${key}". ` +
                    `Allowed: ${ALLOWED_OPTION_KEYS.join(", ")}.`
            );
        }
    }

    for (const key of ["requireCanManage", "requireMfa", "enforceIpAllowlist"]) {
        const v = options[key];
        if (v !== undefined && typeof v !== "boolean") {
            throw new Error(
                `[requireSuperAdminRole] "${key}" must be a boolean when provided.`
            );
        }
    }

    if (options.skipIf !== undefined && typeof options.skipIf !== "function") {
        throw new Error(
            `[requireSuperAdminRole] "skipIf" must be a function when provided.`
        );
    }

    if (options.onError !== undefined && typeof options.onError !== "function") {
        throw new Error(
            `[requireSuperAdminRole] "onError" must be a function when provided.`
        );
    }

    return {
        requireCanManage: options.requireCanManage === true,
        requireMfa: options.requireMfa === true,
        enforceIpAllowlist: options.enforceIpAllowlist === true,
        skipIf:
            typeof options.skipIf === "function" ? options.skipIf : null,
        onError:
            typeof options.onError === "function" ? options.onError : null,
    };
}

/* =========================================================
   HELPERS
========================================================= */

function isPlainString(value) {
    return typeof value === "string" && value.length > 0;
}

/* Kept for backwards compatibility and tests. The auth gate
   uses `isUuidV4` for the canonical identity. */
function hasValidSuperAdminId(value) {
    if (typeof value === "string") return value.trim().length > 0;
    if (typeof value === "number") {
        return Number.isInteger(value) && value > 0;
    }
    return false;
}

function isUuidV4(value) {
    return typeof value === "string" && SUPER_ADMIN_UUID_REGEX.test(value);
}

function resolveClientIp(req) {
    if (!req) return null;
    let raw = null;
    if (typeof req.ip === "string" && req.ip) {
        raw = req.ip;
    } else {
        const xff = req.headers?.["x-forwarded-for"];
        if (typeof xff === "string" && xff) {
            raw = xff.split(",")[0].trim();
        } else if (typeof req.socket?.remoteAddress === "string") {
            raw = req.socket.remoteAddress;
        }
    }
    if (!raw) return null;
    let ip = raw.trim();
    if (!ip) return null;
    if (ip.startsWith("[") && ip.endsWith("]")) ip = ip.slice(1, -1);
    const pct = ip.indexOf("%");
    if (pct !== -1) ip = ip.slice(0, pct);
    if (ip.startsWith("::ffff:")) ip = ip.slice(7);
    return ip;
}

function isIpAllowedForRequest(req, ip) {
    const record = req?.superAdminRecord;
    if (record && typeof record.isIpAllowed === "function") {
        return Boolean(record.isIpAllowed(ip));
    }

    const identity = req?.superAdmin;
    if (!identity || typeof identity !== "object") return false;

    const allowlist = identity.ipAllowlist;

    /* null/undefined allowlist = "allow any IP" (matches the
       model contract). */
    if (allowlist === null || allowlist === undefined) return true;

    if (!Array.isArray(allowlist)) return false;

    /* empty array = "no restriction" (matches the model
       contract applied in superAdminModel.js). */
    if (allowlist.length === 0) return true;

    if (SuperAdmin && typeof SuperAdmin.isIpInAllowlist === "function") {
        return Boolean(SuperAdmin.isIpInAllowlist(ip, allowlist));
    }

    /* Fail closed if we can't verify. */
    return false;
}

function resolveMfaEnabled(req) {
    const identity = req?.superAdmin;
    if (identity && typeof identity.mfaEnabled === "boolean") {
        return identity.mfaEnabled;
    }
    const record = req?.superAdminRecord;
    if (record && typeof record.mfaEnabled === "boolean") {
        return record.mfaEnabled;
    }
    return undefined;
}

function resolveCanManage(req) {
    const identity = req?.superAdmin;
    if (identity && typeof identity.canManageSuperAdmins === "boolean") {
        return identity.canManageSuperAdmins;
    }
    const record = req?.superAdminRecord;
    if (record && typeof record.canManageSuperAdmins === "boolean") {
        return record.canManageSuperAdmins;
    }
    return undefined;
}

/* =========================================================
   RESPONSE HELPERS
========================================================= */

function setNoStore(res) {
    if (res?.headersSent) return;
    if (typeof res?.set === "function") {
        res.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
        res.set("Pragma", "no-cache");
    }
}

function unauthenticated(res) {
    setNoStore(res);
    if (res?.headersSent) return res;
    if (typeof res?.set === "function") {
        res.set(
            "WWW-Authenticate",
            'Bearer realm="sjr-crownia-super-admin", error="invalid_request"'
        );
    }
    return res.status(401).json({
        success: false,
        code: "SUPER_ADMIN_NOT_AUTHENTICATED",
        message: "Super-admin authentication is required.",
    });
}

function disabled(res) {
    setNoStore(res);
    if (res?.headersSent) return res;
    return res.status(403).json({
        success: false,
        code: "SUPER_ADMIN_DISABLED",
        message: "Super-admin account is disabled.",
    });
}

function forbidden(res, code, message, extra = null) {
    setNoStore(res);
    if (res?.headersSent) return res;
    const body = { success: false, code, message };
    if (!isProduction() && extra) Object.assign(body, extra);
    return res.status(403).json(body);
}

/* =========================================================
   MIDDLEWARE
========================================================= */

function requireSuperAdminRole(...args) {
    const parsed = parseFactoryArgs(args);
    const config = Object.freeze(validateFactoryOptions(parsed));

    return function requireSuperAdminRoleMiddleware(req, res, next) {
        const IS_PROD = isProduction();

        /* skipIf runs FIRST so whitelisted public paths are
           not required to have req.superAdmin.

           NOTE: `skipIf` must return exactly `true` to skip.
           Any other truthy value is treated as "do not skip"
           (avoids accidental skips from stray object returns).

           An async `skipIf` is NOT awaited — it falls through
           to the auth check (fail-closed). Awaiting would
           create a TOCTOU window between the skip decision and
           the response write. */
        if (config.skipIf) {
            let result;
            try {
                result = config.skipIf(req, res);
            } catch (skipError) {
                if (config.onError) {
                    try {
                        config.onError(skipError, {
                            req, res, stage: "skipIf",
                        });
                    } catch (hookError) {
                        // eslint-disable-next-line no-console
                        console.error(
                            "[REQUIRE_SUPER_ADMIN_ROLE_ONERROR_HOOK_ERROR]",
                            hookError
                        );
                    }
                } else {
                    // eslint-disable-next-line no-console
                    console.error(
                        "[REQUIRE_SUPER_ADMIN_ROLE_SKIP_IF_ERROR]",
                        skipError
                    );
                }
                result = false;
            }

            if (result && typeof result.then === "function") {
                result.catch((asyncErr) => {
                    if (config.onError) {
                        try {
                            config.onError(asyncErr, {
                                req, res, stage: "skipIf.async",
                            });
                        } catch (hookError) {
                            // eslint-disable-next-line no-console
                            console.error(
                                "[REQUIRE_SUPER_ADMIN_ROLE_ONERROR_HOOK_ERROR]",
                                hookError
                            );
                        }
                    } else if (!IS_PROD) {
                        // eslint-disable-next-line no-console
                        console.error(
                            "[REQUIRE_SUPER_ADMIN_ROLE_SKIP_IF_ASYNC]",
                            asyncErr
                        );
                    }
                });
                if (!IS_PROD) {
                    // eslint-disable-next-line no-console
                    console.error(
                        "[REQUIRE_SUPER_ADMIN_ROLE_SKIP_IF_ASYNC]",
                        "skipIf returned a Promise; it must be synchronous. " +
                        "Falling through to the auth check (fail-closed)."
                    );
                }
            } else if (result === true) {
                return next();
            }
        }

        /* 1. Authentication.
           The canonical identity is `uuid` (UUIDv4). `id` is
           the stringified numeric userId on JWT-derived
           identities and is not authoritative — do NOT gate
           on it. */
        if (!req.superAdmin || typeof req.superAdmin !== "object") {
            return unauthenticated(res);
        }
        if (!isUuidV4(req.superAdmin.uuid)) {
            return unauthenticated(res);
        }

        /* If a Sequelize record is attached, its id must match
           the JWT subject. Guards against a buggy upstream
           middleware attaching the wrong record. */
        const record = req.superAdminRecord;
        if (record && typeof record === "object" && record.id) {
            if (
                typeof record.id === "string" &&
                record.id.toLowerCase() !==
                    String(req.superAdmin.uuid).toLowerCase()
            ) {
                if (!IS_PROD) {
                    // eslint-disable-next-line no-console
                    console.warn(
                        "[REQUIRE_SUPER_ADMIN_ROLE_RECORD_MISMATCH]",
                        {
                            jwtUuid: req.superAdmin.uuid,
                            recordId: record.id,
                        }
                    );
                }
                return forbidden(
                    res,
                    "SUPER_ADMIN_IDENTITY_MISMATCH",
                    "Authentication state is inconsistent."
                );
            }
        }

        /* Dev-only warning if the record is missing. */
        if (!record && !IS_PROD) {
            // eslint-disable-next-line no-console
            console.warn(
                "[REQUIRE_SUPER_ADMIN_ROLE_NO_RECORD]",
                "req.superAdminRecord is missing; falling back to frozen identity fields."
            );
        }

        /* 2. Active — positive check. */
        if (req.superAdmin.isActive !== true) {
            return disabled(res);
        }

        /* 3. Role check. */
        if (req.superAdmin.role !== SUPER_ADMIN_ROLE) {
            return forbidden(
                res,
                "SUPER_ADMIN_FORBIDDEN",
                "Super-admin role required.",
                { your_role: req.superAdmin.role }
            );
        }

        /* 4. Optional MFA check. */
        if (config.requireMfa) {
            const mfaEnabled = resolveMfaEnabled(req);
            if (mfaEnabled !== true) {
                return forbidden(
                    res,
                    "SUPER_ADMIN_MFA_REQUIRED",
                    "MFA setup is required before this action."
                );
            }
        }

        /* 5. Optional canManage check. */
        if (config.requireCanManage) {
            const canManage = resolveCanManage(req);
            if (canManage !== true) {
                return forbidden(
                    res,
                    "SUPER_ADMIN_MANAGE_FORBIDDEN",
                    "This account is not allowed to manage other super-admins."
                );
            }
        }

        /* 6. Optional IP allowlist enforcement. */
        if (config.enforceIpAllowlist) {
            const ip = resolveClientIp(req);
            let allowed = false;
            try {
                allowed = isIpAllowedForRequest(req, ip);
            } catch (ipError) {
                if (config.onError) {
                    try {
                        config.onError(ipError, {
                            req, res, stage: "ipAllowlist", ip,
                        });
                    } catch (hookError) {
                        // eslint-disable-next-line no-console
                        console.error(
                            "[REQUIRE_SUPER_ADMIN_ROLE_ONERROR_HOOK_ERROR]",
                            hookError
                        );
                    }
                } else {
                    // eslint-disable-next-line no-console
                    console.error(
                        "[REQUIRE_SUPER_ADMIN_ROLE_IP_ERROR]",
                        ipError
                    );
                }
                allowed = false;
            }
            if (!allowed) {
                return forbidden(
                    res,
                    "SUPER_ADMIN_IP_NOT_ALLOWED",
                    "This action is not permitted from your IP address."
                );
            }
        }

        return next();
    };
}

/* =========================================================
   PRE-BUILT MIDDLEWARE (DX helper)
   ---------------------------------------------------------
   🔴 FIX: The preset is now ALWAYS fully-protected. Callers
   cannot weaken it by passing `{ requireMfa: false }` or
   `{ enforceIpAllowlist: false }` — the spread happens
   BEFORE the forced flags so the preset wins. Use
   `requireSuperAdminRole({...})` directly for finer control.
========================================================= */

requireSuperAdminRole.authenticate = function authenticate(options = {}) {
    return requireSuperAdminRole({
        ...options,
        requireMfa: true,
        enforceIpAllowlist: true,
    });
};

/* =========================================================
   EXPORTS
========================================================= */

module.exports = requireSuperAdminRole;

module.exports.SUPER_ADMIN_ROLE = SUPER_ADMIN_ROLE;
module.exports.SUPER_ADMIN_UUID_REGEX = SUPER_ADMIN_UUID_REGEX;
module.exports.ALLOWED_OPTION_KEYS = ALLOWED_OPTION_KEYS;
module.exports.parseFactoryArgs = parseFactoryArgs;
module.exports.validateFactoryOptions = validateFactoryOptions;
module.exports.hasValidSuperAdminId = hasValidSuperAdminId;
module.exports.isUuidV4 = isUuidV4;
module.exports.isIpAllowedForRequest = isIpAllowedForRequest;
module.exports.resolveClientIp = resolveClientIp;
module.exports.resolveMfaEnabled = resolveMfaEnabled;
module.exports.resolveCanManage = resolveCanManage;
module.exports.setNoStore = setNoStore;
module.exports.isProduction = isProduction;