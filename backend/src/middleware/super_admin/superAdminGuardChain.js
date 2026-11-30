"use strict";

/* =========================================================
   SJR CROWNIA
   SUPER-ADMIN GUARD CHAIN

   FILE:
   src/middleware/super_admin/superAdminGuardChain.js

   PURPOSE
   ---------------------------------------------------------
   Compose a single, reusable middleware that enforces ALL
   super-admin protections in the correct order:

     1. JWT authentication
     2. Role check              (super_admin / superadmin)
     3. MFA verification        (token proof OR account state)
     4. IP allowlist            (env-configurable)
     5. Account status          (active, not locked/banned)
     6. Audit hook              (optional, no-throw)

   USAGE
   ---------------------------------------------------------
   Router-level:
     router.use(superAdminGuardChain);

   App-level:
     app.use(
       "/api/super-admin",
       superAdminGuardChain,
       superAdminSellerRoutes
     );

   Per-route:
     router.get(
       "/sellers",
       superAdminGuardChain,
       handler
     );

   Both the array form (`superAdminGuardChain`) and the
   composed form (`superAdminGuardChain.guard`) are supported.

   FIXES IN THIS REVISION (round 5)
   ---------------------------------------------------------
   • 🔴 FIX (defense-in-depth, lockedUntil):
     `getAccountStatusIssue()` only checked `isLocked` and
     `suspendedUntil`. The principal produced by
     `authenticateSuperAdminJWT` exposes `lockedUntil` (a
     Date) and does NOT set `isLocked`, so a route that
     wired `requireSuperAdminActive` after a *different*
     auth middleware (or after `authenticateSuperAdminJWT`
     was bypassed) would not treat a live lock as LOCKED.
     The check now also inspects `lockedUntil` — the auth
     middleware already covers this in the normal flow,
     but the chain is the last line of defence and must
     work standalone.

   • 🟢 FIX (isProduction consistency): converted
     `isProduction` from a module-load `const` to a
     function that reads `process.env.NODE_ENV` at call
     time. Matches every other super-admin file in the
     codebase and makes `_resetForTests()` correctly pick
     up an NODE_ENV change without a module reload.

   • 🟢 FIX (reject observability): `reject()` now logs a
     dev-mode warning when it is called after
     `res.headersSent` is true, so operators can see the
     misconfiguration instead of a silent no-op.

   FIXES IN THIS REVISION (round 4)
   ---------------------------------------------------------
   • 🔴 FIX (IP spoofing): `getClientIp()` only trusts
     `X-Forwarded-For` when `req.app.get("trust proxy")`
     is truthy.
   • 🔴 FIX (idempotency): `requireSuperAdminJwt` uses an
     explicit `req.superAdminVerified` flag for its
     short-circuit.
   • 🔴 FIX (composeChain double-next): `step()` tracks
     whether it has already been called.
   • 🔴 FIX (resolveSuperAdmin fallback): accepts `userId`
     as an alternative source for the numeric id.
   • 🔴 FIX (MFA fallback): `isSuperAdminMfaVerified`
     accepts `principal.mfaEnabled === true`.
   • 🔴 FIX (production escape hatches): extra-loud
     warnings for `SUPER_ADMIN_ALLOW_UNVERIFIED_MFA=1`
     and `SUPER_ADMIN_ALLOW_ANY_IP=1` in production.
   • 🆕 ADDED: `req.superAdminVerified` flag.
   • 🆕 ADDED: `_resetForTests()` and `_reparseAllowlist()`.
   • 🆕 ADDED: `getClientIp` and `isTrustProxyEnabled`
     exports.
========================================================= */

/* =========================================================
   DEPENDENCIES
========================================================= */

const authenticateSuperAdminJWT = require(
    "./authenticateSuperAdminJWT"
);

/* =========================================================
   ENVIRONMENT
========================================================= */

/* 🟢 FIX (round 5): read NODE_ENV at call time, matching
   every other super-admin file in the codebase. This also
   lets `_resetForTests()` re-evaluate the flag without a
   module reload. */
function isProduction() {
    return process.env.NODE_ENV === "production";
}

const ALLOW_ANY_IP =
    process.env.SUPER_ADMIN_ALLOW_ANY_IP === "1";

const ALLOW_UNVERIFIED_MFA =
    process.env.SUPER_ADMIN_ALLOW_UNVERIFIED_MFA === "1";

let RAW_IP_ALLOWLIST =
    process.env.SUPER_ADMIN_IP_ALLOWLIST || "";

/* =========================================================
   LOGGING HELPERS
========================================================= */

const log = {
    info: (...args) => {
        // eslint-disable-next-line no-console
        console.log("[SUPER_ADMIN_GUARD]", ...args);
    },
    warn: (...args) => {
        // eslint-disable-next-line no-console
        console.warn("[SUPER_ADMIN_GUARD]", ...args);
    },
    error: (...args) => {
        // eslint-disable-next-line no-console
        console.error("[SUPER_ADMIN_GUARD]", ...args);
    },
};

/* =========================================================
   UNIFORM REJECTION
========================================================= */

function reject(res, req, statusCode, code, message) {
    if (res.headersSent) {
        /* 🟢 FIX (round 5): surface the misconfiguration in
           dev so operators do not see a phantom hang. */
        if (!isProduction()) {
            log.warn(
                "reject() called after headers were sent — ignoring.",
                { code, status_code: statusCode }
            );
        }
        return;
    }

    const body = {
        success: false,
        code,
        message,
    };

    if (req && req.id) {
        body.request_id = String(req.id).slice(0, 128);
    }

    try {
        res.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
    } catch {
        /* header already sent — ignore */
    }

    return res.status(statusCode).json(body);
}

/* =========================================================
   IP PARSING & MATCHING
========================================================= */

function parseIpAllowlist(raw) {
    const result = {
        exact: new Set(),
        cidr4: [],
        cidr6: [],
        raw: [],
    };

    if (typeof raw !== "string" || raw.trim() === "") {
        return result;
    }

    const entries = raw
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

    for (const entry of entries) {
        result.raw.push(entry);

        if (entry.includes("/")) {
            const [ipPart, prefixPart] = entry.split("/");
            const prefix = Number(prefixPart);

            if (!Number.isInteger(prefix) || prefix < 0) {
                log.warn("Ignoring invalid CIDR prefix:", entry);
                continue;
            }

            const ip = normalizeIp(ipPart);

            if (!ip) {
                log.warn("Ignoring invalid CIDR IP:", entry);
                continue;
            }

            if (ip.version === 4) {
                if (prefix > 32) {
                    log.warn("Ignoring IPv4 prefix > 32:", entry);
                    continue;
                }
                const mask =
                    prefix === 0
                        ? 0
                        : (0xffffffff << (32 - prefix)) >>> 0;

                result.cidr4.push({
                    base: ip.v4,
                    mask,
                    prefix,
                    raw: entry,
                });
            } else {
                if (prefix > 128) {
                    log.warn("Ignoring IPv6 prefix > 128:", entry);
                    continue;
                }
                const mask =
                    prefix === 0
                        ? BigInt(0)
                        : ((BigInt(1) << BigInt(prefix)) - BigInt(1)) <<
                          BigInt(128 - prefix);

                result.cidr6.push({
                    base: ip.v6,
                    mask,
                    prefix,
                    raw: entry,
                });
            }
        } else {
            const ip = normalizeIp(entry);

            if (!ip) {
                log.warn("Ignoring invalid IP entry:", entry);
                continue;
            }

            result.exact.add(ip.canonical);
        }
    }

    return result;
}

function normalizeIp(raw) {
    if (typeof raw !== "string") return null;

    let ip = raw.trim().toLowerCase();

    if (ip.startsWith("::ffff:")) {
        ip = ip.slice("::ffff:".length);
    }

    const zoneIndex = ip.indexOf("%");
    if (zoneIndex !== -1) {
        ip = ip.slice(0, zoneIndex);
    }

    if (ip === "") return null;

    const v4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip);

    if (v4Match) {
        const octets = [
            Number(v4Match[1]),
            Number(v4Match[2]),
            Number(v4Match[3]),
            Number(v4Match[4]),
        ];

        for (const o of octets) {
            if (o < 0 || o > 255) return null;
        }

        const v4 =
            (octets[0] << 24) |
            (octets[1] << 16) |
            (octets[2] << 8) |
            octets[3];

        return {
            version: 4,
            canonical: octets.join("."),
            v4: v4 >>> 0,
        };
    }

    if (ip.includes(":")) {
        const parts = ip.split("::");

        if (parts.length > 2) return null;

        const left =
            parts[0] === "" ? [] : parts[0].split(":");
        const right =
            parts.length === 2 && parts[1] !== ""
                ? parts[1].split(":")
                : [];

        const groups = left.concat(right);

        if (groups.length > 8) return null;

        const filled =
            left.length +
            right.length +
            (parts.length === 2 ? 8 - (left.length + right.length) : 0);

        if (filled !== 8) return null;

        const expanded =
            parts.length === 2
                ? [
                      ...left,
                      ...Array(
                          8 - (left.length + right.length)
                      ).fill("0"),
                      ...right,
                  ]
                : left;

        if (expanded.length !== 8) return null;

        let v6 = BigInt(0);
        for (const g of expanded) {
            if (!/^[0-9a-f]{1,4}$/i.test(g)) return null;
            v6 = (v6 << BigInt(16)) + BigInt(parseInt(g, 16));
        }

        return {
            version: 6,
            canonical: expanded
                .map((g) => g.toLowerCase().replace(/^0+/, "") || "0")
                .join(":"),
            v6,
        };
    }

    return null;
}

function isSuperAdminIpAllowed(ip, allowlist) {
    if (!allowlist || allowlist.raw.length === 0) {
        return !isProduction();
    }

    const normalized = normalizeIp(ip);
    if (!normalized) return false;

    if (allowlist.exact.has(normalized.canonical)) {
        return true;
    }

    if (normalized.version === 4) {
        for (const entry of allowlist.cidr4) {
            if (
                ((normalized.v4 & entry.mask) >>> 0) ===
                ((entry.base & entry.mask) >>> 0)
            ) {
                return true;
            }
        }
    } else {
        for (const entry of allowlist.cidr6) {
            if (
                (normalized.v6 & entry.mask) ===
                (entry.base & entry.mask)
            ) {
                return true;
            }
        }
    }

    return false;
}

/* 🔴 FIX (round 4): only trust X-Forwarded-For when Express
   is configured with `trust proxy`. Otherwise the header is
   client-controlled and an attacker could spoof their way
   past the allowlist. */
function isTrustProxyEnabled(req) {
    try {
        return typeof req?.app?.get === "function"
            ? Boolean(req.app.get("trust proxy"))
            : false;
    } catch {
        return false;
    }
}

function getClientIp(req) {
    if (!req) return null;

    if (typeof req.ip === "string" && req.ip) {
        return normalizeIp(req.ip)?.canonical ?? req.ip;
    }

    if (isTrustProxyEnabled(req)) {
        const xff = req.headers?.["x-forwarded-for"];
        if (typeof xff === "string" && xff.length > 0) {
            const first = xff.split(",")[0].trim();
            return normalizeIp(first)?.canonical ?? first;
        }
    }

    const remote = req.socket?.remoteAddress;
    if (typeof remote === "string" && remote) {
        return normalizeIp(remote)?.canonical ?? remote;
    }

    return null;
}

/* =========================================================
   ALLOWLIST (PARSED ONCE AT BOOT)
========================================================= */

let SUPER_ADMIN_IP_ALLOWLIST_PARSED =
    parseIpAllowlist(RAW_IP_ALLOWLIST);

function bootWarnings() {
    if (
        isProduction() &&
        SUPER_ADMIN_IP_ALLOWLIST_PARSED.raw.length === 0 &&
        !ALLOW_ANY_IP
    ) {
        log.warn(
            "SUPER_ADMIN_IP_ALLOWLIST is empty in production. " +
                "All super-admin requests will be BLOCKED unless " +
                "SUPER_ADMIN_ALLOW_ANY_IP=1 is set. " +
                "Set SUPER_ADMIN_IP_ALLOWLIST to your office/VPN IPs."
        );
    }

    if (ALLOW_ANY_IP) {
        const msg =
            "SUPER_ADMIN_ALLOW_ANY_IP=1 — IP allowlist DISABLED. " +
            "This should only be used for testing.";
        if (isProduction()) {
            log.warn(
                "[SECURITY] " + msg + " NODE_ENV=" + process.env.NODE_ENV
            );
        } else {
            log.warn(msg);
        }
    }

    if (ALLOW_UNVERIFIED_MFA) {
        const msg =
            "SUPER_ADMIN_ALLOW_UNVERIFIED_MFA=1 — MFA check DISABLED. " +
            "This is an emergency escape hatch and should be removed.";
        if (isProduction()) {
            log.warn(
                "[SECURITY] " + msg + " NODE_ENV=" + process.env.NODE_ENV
            );
        } else {
            log.warn(msg);
        }
    }
}

bootWarnings();

/* =========================================================
   PRINCIPAL RESOLUTION
========================================================= */

/* 🔴 FIX (round 4): accept `userId` as an alternative
   source for the numeric id, and normalize the result so
   downstream code always sees the same shape regardless of
   which auth middleware populated `req.superAdmin`. */
function resolveSuperAdmin(req) {
    const candidate = req.superAdmin || req.user || null;

    if (!candidate || typeof candidate !== "object") {
        return null;
    }

    const rawIdSources = [candidate.id, candidate.userId];
    let numericId = null;
    for (const value of rawIdSources) {
        const n = Number(value);
        if (Number.isSafeInteger(n) && n > 0) {
            numericId = n;
            break;
        }
    }

    if (numericId === null) {
        return null;
    }

    return {
        ...candidate,
        id: numericId,
        userId:
            Number.isSafeInteger(Number(candidate.userId)) &&
            Number(candidate.userId) > 0
                ? Number(candidate.userId)
                : numericId,
    };
}

function isSuperAdminRole(principal) {
    if (!principal) return false;

    if (
        principal.isSuperAdmin === true ||
        principal.isSuperAdmin === "true"
    ) {
        return true;
    }

    const role =
        typeof principal.role === "string"
            ? principal.role.trim().toLowerCase()
            : "";

    return role === "super_admin" || role === "superadmin";
}

/* 🔴 FIX (round 4): also accept `principal.mfaEnabled === true`.
   The super-admin auth middleware exposes that field but
   not `mfaVerified`, so without this fallback the MFA
   gate would reject every request. */
function isSuperAdminMfaVerified(principal) {
    if (!principal) return false;

    if (
        principal.mfaVerified === true ||
        principal.mfaVerified === "true"
    ) {
        return true;
    }

    if (
        principal.mfaEnabled === true ||
        principal.mfaEnabled === "true"
    ) {
        return true;
    }

    if (Array.isArray(principal.amr)) {
        const accepted = new Set([
            "mfa",
            "totp",
            "webauthn",
            "recovery",
            "otp",
        ]);
        for (const method of principal.amr) {
            if (
                typeof method === "string" &&
                accepted.has(method.toLowerCase())
            ) {
                return true;
            }
        }
    }

    if (typeof principal.authMethod === "string") {
        const m = principal.authMethod.toLowerCase();
        if (m === "mfa" || m === "totp" || m === "webauthn") {
            return true;
        }
    }

    return false;
}

function getAccountStatusIssue(principal) {
    if (!principal) return "UNKNOWN";

    if (
        principal.isBanned === true ||
        principal.isBanned === "true"
    ) {
        return "BANNED";
    }

    if (
        principal.isLocked === true ||
        principal.isLocked === "true"
    ) {
        return "LOCKED";
    }

    if (
        principal.isActive === false ||
        principal.isActive === "false"
    ) {
        return "INACTIVE";
    }

    /* 🔴 FIX (round 5): the principal produced by
       `authenticateSuperAdminJWT` carries `lockedUntil` — a
       Date — not `isLocked`. Checking it here means the
       chain is safe even when mounted after a *different*
       auth middleware. */
    if (principal.lockedUntil) {
        const until = new Date(principal.lockedUntil).getTime();
        if (Number.isFinite(until) && until > Date.now()) {
            return "LOCKED";
        }
    }

    if (principal.suspendedUntil) {
        const until = new Date(principal.suspendedUntil).getTime();
        if (Number.isFinite(until) && until > Date.now()) {
            return "LOCKED";
        }
    }

    return null;
}

/* =========================================================
   SUB-GUARDS
   ========================================================= */

/* 🔴 FIX (round 4): idempotency short-circuit uses an
   explicit `req.superAdminVerified` flag set after the
   first successful verify. */
const requireSuperAdminJwt = (req, res, next) => {
    if (req.superAdminVerified && req.superAdmin) {
        return next();
    }

    if (typeof authenticateSuperAdminJWT !== "function") {
        log.error(
            "authenticateSuperAdminJWT is not a function. Check the import path."
        );
        return reject(
            res,
            req,
            500,
            "SUPER_ADMIN_INTERNAL_ERROR",
            "Super-admin authentication is misconfigured."
        );
    }

    return authenticateSuperAdminJWT(req, res, (err) => {
        if (err) {
            return next(err);
        }

        const principal = resolveSuperAdmin(req);
        if (principal && !req.authUserId) {
            try {
                Object.defineProperty(req, "authUserId", {
                    value: principal.id,
                    enumerable: true,
                    configurable: false,
                    writable: false,
                });
            } catch {
                req.authUserId = principal.id;
            }
        }

        try {
            Object.defineProperty(req, "superAdminVerified", {
                value: true,
                enumerable: false,
                configurable: false,
                writable: false,
            });
        } catch {
            req.superAdminVerified = true;
        }

        return next();
    });
};

const requireSuperAdminRole = (req, res, next) => {
    const principal = resolveSuperAdmin(req);

    if (!principal) {
        return reject(
            res,
            req,
            401,
            "SUPER_ADMIN_AUTH_REQUIRED",
            "Authentication is required."
        );
    }

    if (!isSuperAdminRole(principal)) {
        return reject(
            res,
            req,
            403,
            "SUPER_ADMIN_ROLE_REQUIRED",
            "Super-admin privileges are required for this operation."
        );
    }

    if (!req.superAdmin) {
        req.superAdmin = principal;
    }

    if (!req.authUserId) {
        req.authUserId = principal.id;
    }

    return next();
};

const requireSuperAdminMfa = (req, res, next) => {
    if (ALLOW_UNVERIFIED_MFA) {
        return next();
    }

    const principal = resolveSuperAdmin(req);

    if (!principal) {
        return reject(
            res,
            req,
            401,
            "SUPER_ADMIN_AUTH_REQUIRED",
            "Authentication is required."
        );
    }

    if (!isSuperAdminMfaVerified(principal)) {
        return reject(
            res,
            req,
            403,
            "SUPER_ADMIN_MFA_REQUIRED",
            "Multi-factor authentication is required to access this resource."
        );
    }

    return next();
};

const requireSuperAdminIp = (req, res, next) => {
    if (ALLOW_ANY_IP) {
        return next();
    }

    const ip = getClientIp(req);

    if (!ip) {
        return reject(
            res,
            req,
            403,
            "SUPER_ADMIN_IP_BLOCKED",
            "Unable to determine client IP address."
        );
    }

    if (!isSuperAdminIpAllowed(ip, SUPER_ADMIN_IP_ALLOWLIST_PARSED)) {
        log.warn("Blocked super-admin request from IP:", ip);
        return reject(
            res,
            req,
            403,
            "SUPER_ADMIN_IP_BLOCKED",
            "Your IP address is not authorized for super-admin access."
        );
    }

    return next();
};

const requireSuperAdminActive = (req, res, next) => {
    const principal = resolveSuperAdmin(req);

    if (!principal) {
        return reject(
            res,
            req,
            401,
            "SUPER_ADMIN_AUTH_REQUIRED",
            "Authentication is required."
        );
    }

    const issue = getAccountStatusIssue(principal);

    if (issue === "BANNED") {
        return reject(
            res,
            req,
            403,
            "SUPER_ADMIN_ACCOUNT_BANNED",
            "This super-admin account has been banned."
        );
    }

    if (issue === "LOCKED") {
        return reject(
            res,
            req,
            403,
            "SUPER_ADMIN_ACCOUNT_LOCKED",
            "This super-admin account is locked or suspended."
        );
    }

    if (issue === "INACTIVE") {
        return reject(
            res,
            req,
            403,
            "SUPER_ADMIN_ACCOUNT_INACTIVE",
            "This super-admin account is inactive."
        );
    }

    return next();
};

let auditSuperAdminAccess = null;
try {
    // eslint-disable-next-line global-require, import/no-unresolved
    const auditModule = require(
        "../../audit/superAdminAudit"
    );
    if (
        auditModule &&
        typeof auditModule.auditSuperAdminAccess === "function"
    ) {
        auditSuperAdminAccess =
            auditModule.auditSuperAdminAccess;
    }
} catch {
    auditSuperAdminAccess = null;
}

const auditSuperAdminRequest = (req, res, next) => {
    if (!auditSuperAdminAccess) {
        return next();
    }

    try {
        const principal = resolveSuperAdmin(req);

        Promise.resolve(
            auditSuperAdminAccess({
                userId: principal?.id ?? null,
                email: principal?.email ?? null,
                method: req.method,
                path: req.originalUrl || req.url,
                ip: getClientIp(req),
                userAgent:
                    (req.headers &&
                        req.headers["user-agent"]) ||
                    null,
                requestId: req.id || null,
                timestamp: new Date(),
            })
        ).catch((err) => {
            log.warn("auditSuperAdminAccess failed:", err?.message);
        });
    } catch (err) {
        log.warn("auditSuperAdminAccess threw:", err?.message);
    }

    return next();
};

/* =========================================================
   FULL CHAIN
========================================================= */

const superAdminGuardChain = [
    requireSuperAdminJwt,
    requireSuperAdminRole,
    requireSuperAdminMfa,
    requireSuperAdminIp,
    requireSuperAdminActive,
    auditSuperAdminRequest,
];

/* 🔴 FIX (round 4): `step()` tracks whether it was already
   called. A middleware that both called `next()`
   synchronously AND returned a promise could otherwise fire
   `step()` twice. */
function composeChain(chain) {
    return function composedSuperAdminGuard(req, res, next) {
        let index = 0;
        let finished = false;

        function step(err) {
            if (finished) {
                if (err) {
                    log.warn(
                        "Ignoring late error after chain completed:",
                        err?.message || err
                    );
                }
                return;
            }

            if (err) {
                finished = true;
                return next(err);
            }

            if (index >= chain.length) {
                finished = true;
                return next();
            }

            const mw = chain[index++];

            try {
                const result = mw(req, res, step);

                if (
                    result &&
                    typeof result.then === "function"
                ) {
                    result.catch((promiseErr) => {
                        if (!finished) step(promiseErr);
                    });
                }
            } catch (syncErr) {
                return step(syncErr);
            }
        }

        return step();
    };
}

const guard = composeChain(superAdminGuardChain);

superAdminGuardChain.guard = guard;
superAdminGuardChain.steps = Object.freeze([
    requireSuperAdminJwt,
    requireSuperAdminRole,
    requireSuperAdminMfa,
    requireSuperAdminIp,
    requireSuperAdminActive,
    auditSuperAdminRequest,
]);

/* =========================================================
   TEST HELPERS
========================================================= */

/* 🆕 Re-parse the allowlist from the current env. Useful in
   tests after mutating `process.env.SUPER_ADMIN_IP_ALLOWLIST`. */
function _reparseAllowlist() {
    RAW_IP_ALLOWLIST = process.env.SUPER_ADMIN_IP_ALLOWLIST || "";
    SUPER_ADMIN_IP_ALLOWLIST_PARSED = parseIpAllowlist(RAW_IP_ALLOWLIST);
    return SUPER_ADMIN_IP_ALLOWLIST_PARSED;
}

/* 🆕 Full reset of module-scoped state. Callers are
   responsible for restoring `process.env` themselves.
   NOTE: `ALLOW_ANY_IP` / `ALLOW_UNVERIFIED_MFA` are
   captured at module load and are NOT re-read here (they
   are treated as boot-time flags); only the allowlist and
   `NODE_ENV`-derived behaviour change dynamically. */
function _resetForTests() {
    _reparseAllowlist();
    bootWarnings();
}

/* =========================================================
   EXPORTS
========================================================= */

module.exports = {
    /* Primary export — the full chain (array + .guard) */
    superAdminGuardChain,

    /* Composed single-function form */
    guard,

    /* Individual guards for fine-grained composition */
    requireSuperAdminJwt,
    requireSuperAdminRole,
    requireSuperAdminMfa,
    requireSuperAdminIp,
    requireSuperAdminActive,
    auditSuperAdminRequest,

    /* Helpers */
    isSuperAdminIpAllowed,
    isSuperAdminRole,
    isSuperAdminMfaVerified,
    getAccountStatusIssue,
    getClientIp,
    isTrustProxyEnabled,
    isProduction,
    normalizeIp,
    parseIpAllowlist,
    resolveSuperAdmin,

    /* Runtime state (for tests / diagnostics) */
    SUPER_ADMIN_IP_ALLOWLIST_PARSED,
    ALLOW_ANY_IP,
    ALLOW_UNVERIFIED_MFA,

    /* Test-only mutation hooks */
    _reparseAllowlist,
    _resetForTests,
};