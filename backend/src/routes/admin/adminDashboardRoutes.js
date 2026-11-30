"use strict";

/* =========================================================
   SJR CROWNIA
   ADMIN DASHBOARD ROUTES

   FILE:
   src/routes/admin/adminDashboardRoutes.js

   RESPONSIBILITY
   ---------------------------------------------------------
   • GET  /dashboard/summary  — metrics for the admin landing page
   • GET  /audit-logs         — paginated admin audit trail
   • HEAD mirrors for both

   ROLES
   ---------------------------------------------------------
   • /dashboard/summary — any authenticated admin
     (override by editing `summaryRoles` below)
   • /audit-logs        — super_admin + admin (NOT moderator)

   PIPELINE ORDER
   ---------------------------------------------------------
   Each route runs:
     1. noStore                — cache header on every response
     2. <rateLimiter>          — 429 on abuse
     3. <queryValidator>       — 400 on malformed query
     4. requireAdminRole       — 403 on wrong role
     5. controller             — business logic

   NOTE ON AUDIT SCOPE
   ---------------------------------------------------------
   Rate-limit and role-check denials are NOT audited by
   this router. Dashboards are read-only; auditing every
   denial would just add noise.

   NOTE ON BODY LIMIT
   ---------------------------------------------------------
   These are GET/HEAD routes and don't require the app-level
   `express.json` skip used by the write routes.
========================================================= */

const express = require("express");

const adminDashboardController = require(
    "../../controllers/admin/adminDashboardController"
);

const requireAdminRole = require(
    "../../validators/admin/auth/requireAdminRole"
);

const {
    validateSummaryQuery,
    validateAuditLogsQuery,
    makeRateLimiter,
} = require(
    "../../validators/admin/validateAdminDashboardInput"
);

const router = express.Router();

/* =========================================================
   RATE LIMITERS
   ---------------------------------------------------------
   Both endpoints are read-only, so caps are generous.
   Keyed per admin (falls back to IP when no admin is
   attached — should not happen because requireAdminRole
   runs downstream).
========================================================= */

const summaryRateLimiter = makeRateLimiter({
    windowMs: 60 * 1000,      // 1 minute
    max: 600,                 // 600 summary reads / min / admin
    key: "admin_dashboard_summary",
});

const auditLogsRateLimiter = makeRateLimiter({
    windowMs: 60 * 1000,      // 1 minute
    max: 120,                 // 120 audit-log reads / min / admin
    key: "admin_audit_logs",
});

/* =========================================================
   ROLE PRESETS
   ---------------------------------------------------------
   `/dashboard/summary` is intentionally open to any
   authenticated admin. If your summary later includes
   revenue/sensitive numbers, swap `summaryRoles` to
   `requireAdminRole("super_admin", "admin")` to keep
   moderators out.
========================================================= */

const summaryRoles = requireAdminRole();               // any admin
const auditLogsRoles = requireAdminRole("super_admin", "admin");

/* =========================================================
   HELPERS
========================================================= */

/**
 * Ensure dashboard responses are never cached.
 * Mirrors the controller's behavior so middleware errors
 * (405, 415, 429) carry the same headers.
 */
function noStore(_req, res, next) {
    res.set(
        "Cache-Control",
        "no-store, no-cache, must-revalidate, private"
    );
    res.set("Pragma", "no-cache");
    res.set("Expires", "0");
    next();
}

/**
 * 405 Method Not Allowed with a proper Allow header.
 */
function methodNotAllowed(allowedMethods) {
    const allow = allowedMethods.join(", ");
    return function methodNotAllowedHandler(_req, res) {
        res.set("Allow", allow);
        res.set(
            "Cache-Control",
            "no-store, no-cache, must-revalidate, private"
        );
        res.set("Pragma", "no-cache");
        return res.status(405).json({
            success: false,
            code: "METHOD_NOT_ALLOWED",
            message: `Method not allowed. Allowed: ${allow}.`,
        });
    };
}

/**
 * Explicit preflight handler with CORS headers and Allow
 * list. Self-contained even if a global `cors` middleware
 * is not mounted.
 */
function preflight(allowedMethods) {
    const allow = allowedMethods.join(", ");
    return function preflightHandler(_req, res) {
        res.set("Allow", allow);
        res.set("Access-Control-Allow-Methods", allow);
        res.set(
            "Access-Control-Allow-Headers",
            "Content-Type, Authorization, X-Request-Id"
        );
        res.set(
            "Access-Control-Expose-Headers",
            "X-Request-Id, X-Total-Count"
        );
        res.set("Access-Control-Max-Age", "600");
        res.set(
            "Vary",
            "Origin, Access-Control-Request-Method, Access-Control-Request-Headers"
        );
        return res.sendStatus(204);
    };
}

/* =========================================================
   DASHBOARD SUMMARY
   ========================================================= */

/* -----------------------------------------
   GET /dashboard/summary
   Pipeline: no-store → rate → query → role → controller
----------------------------------------- */
router.get(
    "/dashboard/summary",
    noStore,
    summaryRateLimiter,
    validateSummaryQuery,
    summaryRoles,
    adminDashboardController.summary
);

/* -----------------------------------------
   HEAD /dashboard/summary
   Same pipeline, no response body.
----------------------------------------- */
router.head(
    "/dashboard/summary",
    noStore,
    summaryRateLimiter,
    validateSummaryQuery,
    summaryRoles,
    adminDashboardController.summary
);

/* =========================================================
   AUDIT LOGS
   ========================================================= */

/* -----------------------------------------
   GET /audit-logs
   Pipeline: no-store → rate → query → role → controller
----------------------------------------- */
router.get(
    "/audit-logs",
    noStore,
    auditLogsRateLimiter,
    validateAuditLogsQuery,
    auditLogsRoles,
    adminDashboardController.auditLogs
);

/* -----------------------------------------
   HEAD /audit-logs
----------------------------------------- */
router.head(
    "/audit-logs",
    noStore,
    auditLogsRateLimiter,
    validateAuditLogsQuery,
    auditLogsRoles,
    adminDashboardController.auditLogs
);

/* =========================================================
   OPTIONS PREFLIGHT
   ---------------------------------------------------------
   Self-contained handlers so the CORS contract is visible
   even if a global `cors` middleware is not mounted.
========================================================= */

router.options(
    "/dashboard/summary",
    preflight(["GET", "HEAD", "OPTIONS"])
);

router.options(
    "/audit-logs",
    preflight(["GET", "HEAD", "OPTIONS"])
);

/* =========================================================
   405 FALLBACKS
   ---------------------------------------------------------
   Any other method on these paths gets a proper 405 with an
   Allow header instead of a bare 404.

   Order: these MUST be declared AFTER the real handlers.
========================================================= */

router.all(
    "/dashboard/summary",
    methodNotAllowed(["GET", "HEAD", "OPTIONS"])
);

router.all(
    "/audit-logs",
    methodNotAllowed(["GET", "HEAD", "OPTIONS"])
);

/* =========================================================
   EXPORTS
========================================================= */

module.exports = router;

/* =========================================================
   ROUTE MANIFEST (for tests / docs)
========================================================= */

module.exports.ROUTE_MANIFEST = Object.freeze(
    [
        {
            method: "GET",
            path: "/dashboard/summary",
            protected: true,
            roles: "any-admin",
        },
        {
            method: "HEAD",
            path: "/dashboard/summary",
            protected: true,
            roles: "any-admin",
        },
        {
            method: "GET",
            path: "/audit-logs",
            protected: true,
            roles: ["super_admin", "admin"],
        },
        {
            method: "HEAD",
            path: "/audit-logs",
            protected: true,
            roles: ["super_admin", "admin"],
        },
    ].map(Object.freeze)
);

/* =========================================================
   TEST HOOKS
   ---------------------------------------------------------
   Rate limiter instances expose .stop() to clear their
   setInterval timers so Jest can exit cleanly.
========================================================= */

module.exports._rateLimiters = Object.freeze({
    summary: summaryRateLimiter,
    auditLogs: auditLogsRateLimiter,
});

module.exports._stopRateLimiters = function _stopRateLimiters() {
    summaryRateLimiter.stop();
    auditLogsRateLimiter.stop();
};