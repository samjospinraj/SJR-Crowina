"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER DASHBOARD ROUTES

   FILE:
   src/routes/seller/dashboard/sellerDashboardRoutes.js

   MOUNTED AT:
   /api/seller/dashboard

   ENDPOINTS
   ---------------------------------------------------------
   GET /api/seller/dashboard
   GET /api/seller/dashboard/
   GET /api/seller/dashboard/recent-orders
   GET /api/seller/dashboard/recent-products
   GET /api/seller/dashboard/low-stock
   GET /api/seller/dashboard/analytics
   GET /api/seller/dashboard/top-products
   GET /api/seller/dashboard/order-status
   GET /api/seller/dashboard/notifications
   GET /api/seller/dashboard/payouts

   AUTHENTICATION
   ---------------------------------------------------------
   This router applies `authenticateSellerJWT` itself so it
   is safe to mount standalone.

   If a parent router already applies the SAME middleware,
   set:

       SELLER_DASHBOARD_SKIP_INTERNAL_AUTH=true

   in the environment to avoid the double `jwt.verify`.

   FLOW
   ---------------------------------------------------------
   authenticateSellerJWT   (router-level, optional)
          ↓
   noStore                 (cache-control: no-store)
          ↓
   rejectClientSellerId
          ↓
   validateSellerDashboard*  (scope-specific)
          ↓
   controller
          ↓
   Database

   ✅ FIXES IN THIS REVISION
   ---------------------------------------------------------
   • CRITICAL: the root route (`/`) is now registered for
     BOTH `""` and `"/"`.

     Express 5 (via path-to-regexp v6+) does NOT
     automatically collapse a trailing slash when the
     router is mounted at `/api/seller/dashboard` and the
     route is `/`. Previously `GET /api/seller/dashboard/`
     fell through to the app-level 404.

     Now both `GET /api/seller/dashboard` and
     `GET /api/seller/dashboard/` hit the summary handler.

   • `VALIDATOR_MAP` and `HANDLER_MAP` are frozen.

   • Route registration now validates `route.method` is a
     real Express method name and throws a clear error if
     not, instead of silently ignoring the typo.

   • `ROUTE_TABLE` entries are deep-frozen.

   • Documented: `validateSellerDashboardSummary` is
     intentionally reused for `/`, `/order-status`, and
     `/payouts` because all three share the same query
     params (dateRange, startDate, endDate, groupBy).

   • Kept the no-op fallback for validators so a missing
     middleware doesn't take down the app.

   • Preserved: noStore middleware, rejectClientSellerId
     guard, `__internal` exports for tests.

   • Removed the previous `assertStaticRoutesBeforeRoot()`
     (it was based on a misunderstanding of Express
     routing and unconditionally threw at module load).
========================================================= */

/* =========================================================
   EXPRESS
========================================================= */

const express = require("express");

const router = express.Router();

/* =========================================================
   ENVIRONMENT
========================================================= */

const IS_PRODUCTION = process.env.NODE_ENV === "production";

const SKIP_INTERNAL_AUTH =
  String(
    process.env.SELLER_DASHBOARD_SKIP_INTERNAL_AUTH || ""
  ).toLowerCase() === "true";

/* =========================================================
   CONTROLLER
========================================================= */

const sellerDashboardController = require(
  "../../../controllers/seller/dashboard/sellerDashboardController"
);

if (
  !sellerDashboardController ||
  typeof sellerDashboardController !== "object"
) {
  throw new TypeError(
    "[SJR CROWNIA] sellerDashboardController must export an object."
  );
}

/* ---------------------------------------------------------
   Required controller methods
--------------------------------------------------------- */

const REQUIRED_CONTROLLER_METHODS = Object.freeze([
  "getDashboardSummary",
  "getRecentOrders",
  "getRecentProducts",
  "getLowStockAlerts",
  "getSalesAnalytics",
  "getTopProducts",
  "getOrderStatusBreakdown",
  "getNotifications",
  "getPayoutSummary",
]);

const missingControllerMethods = REQUIRED_CONTROLLER_METHODS.filter(
  (methodName) => typeof sellerDashboardController[methodName] !== "function"
);

if (missingControllerMethods.length > 0) {
  throw new TypeError(
    `[SJR CROWNIA] sellerDashboardController is missing required method(s): ` +
      `${missingControllerMethods.join(", ")}. ` +
      `Add them to src/controllers/seller/dashboard/sellerDashboardController.js.`
  );
}

const {
  getDashboardSummary,
  getRecentOrders,
  getRecentProducts,
  getLowStockAlerts,
  getSalesAnalytics,
  getTopProducts,
  getOrderStatusBreakdown,
  getNotifications,
  getPayoutSummary,
} = sellerDashboardController;

/* =========================================================
   SELLER JWT AUTHENTICATION
========================================================= */

const authenticateSellerJWT = require(
  "../../../middleware/seller/authenticateSellerJWT"
);

if (typeof authenticateSellerJWT !== "function") {
  throw new TypeError(
    "[SJR CROWNIA] authenticateSellerJWT must be a function."
  );
}

if (!SKIP_INTERNAL_AUTH) {
  router.use(authenticateSellerJWT);
} else if (!IS_PRODUCTION) {
  // eslint-disable-next-line no-console
  console.log(
    "[sellerDashboardRoutes] Internal JWT auth skipped via SELLER_DASHBOARD_SKIP_INTERNAL_AUTH."
  );
}

/* =========================================================
   NO-STORE HEADERS
   ---------------------------------------------------------
   Dashboard responses are user-scoped. Never let a browser
   or intermediary cache them.
========================================================= */

function noStore(req, res, next) {
  res.set(
    "Cache-Control",
    "no-store, no-cache, must-revalidate, private"
  );
  res.set("Pragma", "no-cache");
  res.set("Expires", "0");
  next();
}

router.use(noStore);

/* =========================================================
   SELLER ID PROTECTION
   ---------------------------------------------------------
   sellerId must never be accepted from query / body / params.
========================================================= */

const SELLER_ID_ALIASES = Object.freeze([
  "sellerId",
  "seller_id",
]);

function hasOwnSafe(object, key) {
  if (object === null || object === undefined) return false;
  try {
    return Object.prototype.hasOwnProperty.call(object, key);
  } catch {
    return false;
  }
}

function rejectClientSellerId(req, res, next) {
  const sources = [
    { source: "query", label: "query string", value: req.query },
    { source: "body", label: "request body", value: req.body },
    { source: "params", label: "route parameters", value: req.params },
  ];

  for (const { source, label, value } of sources) {
    if (!value || typeof value !== "object") continue;

    for (const field of SELLER_ID_ALIASES) {
      if (hasOwnSafe(value, field)) {
        return res.status(400).json({
          success: false,
          code: "CLIENT_SELLER_ID_NOT_ALLOWED",
          source,
          field,
          message:
            `sellerId must not be provided in the ${label}. ` +
            `Seller identity comes from the authenticated JWT.`,
        });
      }
    }
  }

  return next();
}

/* =========================================================
   REQUEST ID HELPER (for logging / diagnostics)
========================================================= */

function getRequestId(req) {
  if (!req) return "n/a";
  if (typeof req.id === "string" && req.id) return req.id;

  if (
    req.headers &&
    typeof req.headers["x-request-id"] === "string" &&
    req.headers["x-request-id"]
  ) {
    return req.headers["x-request-id"];
  }

  return "n/a";
}

/* =========================================================
   DASHBOARD INPUT VALIDATOR
   ---------------------------------------------------------
   Single module exporting per-scope presets.

   If the module is missing, we fall back to no-op
   validators so a missing middleware doesn't take down the
   app. The fallback is logged once, in every environment.
========================================================= */

const noop = (req, res, next) => next();

let validateSellerDashboardSummary = noop;
let validateSellerDashboardRecent = noop;
let validateSellerDashboardAnalytics = noop;
let validateSellerDashboardTop = noop;
let validateSellerDashboardLowStock = noop;
let validateSellerDashboardNotifications = noop;
let validateSellerDashboardOrders = noop;
let validateSellerDashboardProducts = noop;

let dashboardValidatorLoaded = false;
let dashboardValidatorError = null;

try {
  const dashboardValidatorModule = require(
    "../../../middleware/seller/dashboard/validateSellerDashboardInput"
  );

  if (
    dashboardValidatorModule &&
    (typeof dashboardValidatorModule === "function" ||
      typeof dashboardValidatorModule === "object")
  ) {
    const pick = (name, fallback) => {
      const candidate = dashboardValidatorModule[name];
      return typeof candidate === "function" ? candidate : fallback;
    };

    validateSellerDashboardSummary = pick(
      "validateSellerDashboardSummary",
      validateSellerDashboardSummary
    );
    validateSellerDashboardRecent = pick(
      "validateSellerDashboardRecent",
      validateSellerDashboardRecent
    );
    validateSellerDashboardAnalytics = pick(
      "validateSellerDashboardAnalytics",
      validateSellerDashboardAnalytics
    );
    validateSellerDashboardTop = pick(
      "validateSellerDashboardTop",
      validateSellerDashboardTop
    );
    validateSellerDashboardLowStock = pick(
      "validateSellerDashboardLowStock",
      validateSellerDashboardLowStock
    );
    validateSellerDashboardNotifications = pick(
      "validateSellerDashboardNotifications",
      validateSellerDashboardNotifications
    );
    validateSellerDashboardOrders = pick(
      "validateSellerDashboardOrders",
      validateSellerDashboardOrders
    );
    validateSellerDashboardProducts = pick(
      "validateSellerDashboardProducts",
      validateSellerDashboardProducts
    );

    dashboardValidatorLoaded = true;
  }
} catch (error) {
  dashboardValidatorError = error;
}

if (!dashboardValidatorLoaded) {
  // eslint-disable-next-line no-console
  console.warn(
    "[sellerDashboardRoutes] WARNING: dashboard query validators are no-ops. " +
      "Unknown query parameters will NOT be rejected. " +
      "Verify that src/middleware/seller/dashboard/validateSellerDashboardInput.js " +
      "exists and exports the expected preset functions." +
      (dashboardValidatorError?.message
        ? ` (load error: ${dashboardValidatorError.message})`
        : "")
  );
}

/* =========================================================
   SHARED MIDDLEWARE CHAIN
========================================================= */

const commonDashboardMiddleware = Object.freeze([rejectClientSellerId]);

/* =========================================================
   ROUTE TABLE
   ---------------------------------------------------------
   Declared once so tests can introspect it and so the
   ordering is obvious.

   ✅ FIX: the root route now carries BOTH "" and "/".
   Express 5 does not normalize trailing slashes on mount
   boundaries. Registering both paths guarantees that:

       GET /api/seller/dashboard
       GET /api/seller/dashboard/

   both reach `getDashboardSummary`.

   Handlers can be a single string or an array of strings.
   We normalize to an array during registration.

   The middleware chain order per route is:

       noStore (applied globally above)
       rejectClientSellerId
       validateSellerDashboard*  (scope-specific)
       controller handler
========================================================= */

function deepFreezeRoute(route) {
  return Object.freeze({
    method: route.method,
    path: Object.freeze(
      Array.isArray(route.path) ? [...route.path] : [route.path]
    ),
    label: route.label,
    validator: route.validator,
    handler: route.handler,
  });
}

const ROUTE_TABLE = Object.freeze([
  deepFreezeRoute({
    method: "get",
    /* ✅ BOTH "" and "/" so trailing slash works */
    path: ["", "/"],
    label: "Dashboard summary",
    validator: "validateSellerDashboardSummary",
    handler: "getDashboardSummary",
  }),

  deepFreezeRoute({
    method: "get",
    path: "/recent-orders",
    label: "Recent orders",
    validator: "validateSellerDashboardRecent",
    handler: "getRecentOrders",
  }),

  deepFreezeRoute({
    method: "get",
    path: "/recent-products",
    label: "Recent products",
    validator: "validateSellerDashboardRecent",
    handler: "getRecentProducts",
  }),

  deepFreezeRoute({
    method: "get",
    path: "/low-stock",
    label: "Low stock alerts",
    validator: "validateSellerDashboardLowStock",
    handler: "getLowStockAlerts",
  }),

  deepFreezeRoute({
    method: "get",
    path: "/analytics",
    label: "Sales analytics",
    validator: "validateSellerDashboardAnalytics",
    handler: "getSalesAnalytics",
  }),

  deepFreezeRoute({
    method: "get",
    path: "/top-products",
    label: "Top products",
    validator: "validateSellerDashboardTop",
    handler: "getTopProducts",
  }),

  deepFreezeRoute({
    method: "get",
    path: "/order-status",
    label: "Order status breakdown",
    validator: "validateSellerDashboardSummary",
    handler: "getOrderStatusBreakdown",
  }),

  deepFreezeRoute({
    method: "get",
    path: "/notifications",
    label: "Dashboard notifications",
    validator: "validateSellerDashboardNotifications",
    handler: "getNotifications",
  }),

  deepFreezeRoute({
    method: "get",
    path: "/payouts",
    label: "Payout summary",
    validator: "validateSellerDashboardSummary",
    handler: "getPayoutSummary",
  }),
]);

/* =========================================================
   VALIDATOR + HANDLER MAPS
   ---------------------------------------------------------
   Frozen so a runtime mutation can't silently swap handlers.
========================================================= */

const VALIDATOR_MAP = Object.freeze({
  validateSellerDashboardSummary,
  validateSellerDashboardRecent,
  validateSellerDashboardAnalytics,
  validateSellerDashboardTop,
  validateSellerDashboardLowStock,
  validateSellerDashboardNotifications,
  validateSellerDashboardOrders,
  validateSellerDashboardProducts,
});

const HANDLER_MAP = Object.freeze({
  getDashboardSummary,
  getRecentOrders,
  getRecentProducts,
  getLowStockAlerts,
  getSalesAnalytics,
  getTopProducts,
  getOrderStatusBreakdown,
  getNotifications,
  getPayoutSummary,
});

/* =========================================================
   ALLOWED EXPRESS METHODS
   ---------------------------------------------------------
   A typo in ROUTE_TABLE.method ("gat" instead of "get")
   would silently fail at registration. Validate it here so
   the module throws at boot with a clear message.
========================================================= */

const ALLOWED_METHODS = Object.freeze(
  new Set([
    "get",
    "post",
    "put",
    "patch",
    "delete",
    "options",
    "head",
    "all",
  ])
);

/* =========================================================
   REGISTER ROUTES
   ========================================================= */

for (const route of ROUTE_TABLE) {
  const { method, path: paths, validator: validatorName, handler: handlerName } =
    route;

  if (!ALLOWED_METHODS.has(method)) {
    throw new TypeError(
      `[sellerDashboardRoutes] Invalid HTTP method "${method}" for route "${paths.join(
        " | "
      )}". ` +
        `Allowed: ${[...ALLOWED_METHODS].join(", ")}.`
    );
  }

  if (typeof router[method] !== "function") {
    throw new TypeError(
      `[sellerDashboardRoutes] router.${method} is not a function.`
    );
  }

  const validator = VALIDATOR_MAP[validatorName];
  const handler = HANDLER_MAP[handlerName];

  if (typeof validator !== "function") {
    throw new TypeError(
      `[sellerDashboardRoutes] Validator "${validatorName}" is not a function.`
    );
  }

  if (typeof handler !== "function") {
    throw new TypeError(
      `[sellerDashboardRoutes] Handler "${handlerName}" is not a function.`
    );
  }

  /* Register for EACH path in the frozen array. */
  for (const singlePath of paths) {
    router[method](
      singlePath,
      ...commonDashboardMiddleware,
      validator,
      handler
    );
  }
}

/* =========================================================
   OPTIONAL — FUTURE SCOPES (ORDERS / PRODUCTS)
   ---------------------------------------------------------
   Validators exist for orders / products scopes. To mount
   them, uncomment and point at the matching controller
   methods.

   `validateSellerDashboardOrders` and
   `validateSellerDashboardProducts` are also exported via
   `__internal` for reuse.
========================================================= */

/*
router.get(
  "/orders",
  ...commonDashboardMiddleware,
  validateSellerDashboardOrders,
  (req, res, next) => next()
);
*/

/*
router.get(
  "/products",
  ...commonDashboardMiddleware,
  validateSellerDashboardProducts,
  (req, res, next) => next()
);
*/

/* =========================================================
   EXPORT
========================================================= */

module.exports = router;

/* =========================================================
   TEST / INTROSPECTION EXPORTS
========================================================= */

module.exports.__internal = {
  /* Controller methods */
  REQUIRED_CONTROLLER_METHODS,

  /* Route table (for tests) */
  ROUTE_TABLE,

  /* Security */
  SELLER_ID_ALIASES,
  rejectClientSellerId,
  hasOwnSafe,

  /* Shared middleware */
  commonDashboardMiddleware,
  noStore,

  /* Validators (all eight) */
  validateSellerDashboardSummary,
  validateSellerDashboardRecent,
  validateSellerDashboardAnalytics,
  validateSellerDashboardTop,
  validateSellerDashboardLowStock,
  validateSellerDashboardNotifications,
  validateSellerDashboardOrders,
  validateSellerDashboardProducts,

  /* Environment flags */
  SKIP_INTERNAL_AUTH,
  IS_PRODUCTION,
  ALLOWED_METHODS,

  /* Diagnostics */
  dashboardValidatorLoaded,
  dashboardValidatorError,
  getRequestId,

  /* Maps */
  VALIDATOR_MAP,
  HANDLER_MAP,
};