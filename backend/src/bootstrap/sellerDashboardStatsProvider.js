"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER DASHBOARD STATS PROVIDER — BOOTSTRAP

   FILE:
   src/bootstrap/sellerDashboardStatsProvider.js

   ⚠️  This is NOT the service that queries the database.
   ⚠️  That file lives at:
       src/services/seller/dashboard/sellerDashboardStatsProvider.js

   THIS file's only job is to hand that service to the
   seller dashboard controller at server boot, so that
   /api/seller/dashboard/* returns real numbers instead
   of the zeroed placeholder.

   CONTRACT
   ---------------------------------------------------------
   Called once from server.js inside startServer():

       registerSellerDashboardStats();

   It:
     1. requires the provider service
     2. requires the seller dashboard controller
     3. validates the provider exposes the methods the
        controller will call
     4. asks the controller to adopt the provider via
          controller.registerStatsProvider(provider)   ← preferred
        OR
          controller.setStatsProvider(provider)        ← alias
        OR
          controller.statsProvider = provider          ← fallback
     5. returns a structured result object

   If none of the hooks exist on the controller, we throw
   a descriptive error so boot fails fast instead of
   silently returning zeroed data.

   ⚠️  IMPORTANT — COMPANION REQUIREMENT
   ---------------------------------------------------------
   For this bootstrap to have any effect, the seller
   dashboard controller MUST expose a `registerStatsProvider`
   hook AND each route handler MUST prefer the registered
   provider over its own fallback queries.

   See the companion patch in the header comment of
   src/controllers/seller/dashboard/sellerDashboardController.js
   for the minimum changes required.

   If the controller is used as-is (plain Sequelize queries,
   no provider hook), calling registerSellerDashboardStats()
   is a no-op and the dashboard will keep working through
   the controller's own queries. In that case, delete this
   file and remove the registration call from server.js.
========================================================= */

/* =========================================================
   IMPORTS
========================================================= */

const path = require("path");

/* =========================================================
   CONSTANTS
========================================================= */

const IS_PRODUCTION = process.env.NODE_ENV === "production";

/* ---------------------------------------------------------
   Absolute paths — immune to how the file is mounted.

   __dirname = <project>/src/bootstrap
       ".."           → <project>/src
       "services"     → <project>/src/services
       ...            → <project>/src/services/seller/dashboard/sellerDashboardStatsProvider.js
--------------------------------------------------------- */

const PROVIDER_MODULE_PATH = path.resolve(
  __dirname,
  "..",
  "services",
  "seller",
  "dashboard",
  "sellerDashboardStatsProvider"
);

const CONTROLLER_MODULE_PATH = path.resolve(
  __dirname,
  "..",
  "controllers",
  "seller",
  "dashboard",
  "sellerDashboardController"
);

/* ---------------------------------------------------------
   Methods the controller may call on the provider.

   We only FAIL HARD when ZERO methods are present. If some
   are missing, we log a warning — the controller's call
   sites guard against missing methods individually.
--------------------------------------------------------- */

const REQUIRED_PROVIDER_METHODS = Object.freeze([
  "getDashboardSummary",
  "getSellerProfile",
  "getProductCounts",
  "getRecentProducts",
  "getLowStockProducts",
  "getCategoryDistribution",
  "getOrderCountsAndRevenue",
  "getRangeRevenue",
  "getRecentOrders",
  "getOrderStatusBreakdown",
  "getSalesAnalytics",
  "getTopProducts",
  "getNotifications",
  "getPayoutSummary",
]);

/* =========================================================
   MODULE STATE — IDEMPOTENCY GUARD
========================================================= */

let lastRegistration = null;

/* =========================================================
   ERROR FACTORY
========================================================= */

function createBootstrapError(
  message,
  code = "SELLER_DASHBOARD_BOOTSTRAP_ERROR",
  details = undefined,
  cause = undefined
) {
  const error = new Error(message);

  error.name = "SellerDashboardStatsBootstrapError";
  error.code = code;
  error.statusCode = 500;
  error.status = 500;

  if (details !== undefined) {
    error.details = details;
  }

  if (cause !== undefined) {
    error.cause = cause;
  }

  return error;
}

/* =========================================================
   SAFE REQUIRE
========================================================= */

function safeRequire(modulePath, code, friendlyName) {
  let loaded;

  try {
    // eslint-disable-next-line global-require, import/no-dynamic-require
    loaded = require(modulePath);
  } catch (error) {
    throw createBootstrapError(
      `Failed to require ${friendlyName}: ${error?.message || error}`,
      code,
      { modulePath },
      error
    );
  }

  if (!loaded) {
    throw createBootstrapError(
      `${friendlyName} resolved to an empty module.`,
      code,
      { modulePath }
    );
  }

  return loaded;
}

/* =========================================================
   RESOLVE DEFAULT EXPORT
   ---------------------------------------------------------
   Handles all of:
     • module.exports = { ... }
     • module.exports = fn
     • module.exports = { default: { ... } }  (Babel / TS)
     • module.exports = { default: fn, __esModule: true }

   Strategy (order matters):
     1. If moduleRef is a function → return it as-is.
     2. If moduleRef is an object and has ONLY the keys
        `default`, `__esModule`, `__esModuleInterop` (i.e.
        a pure interop wrapper) → unwrap `default`.
     3. Otherwise return moduleRef unchanged, so named
        exports mixed with `default` are preserved.
========================================================= */

const INTEROP_ONLY_KEYS = new Set(["default", "__esModule"]);

function resolveModuleObject(moduleRef) {
  if (!moduleRef) return null;

  if (typeof moduleRef === "function") {
    return moduleRef;
  }

  if (typeof moduleRef !== "object") {
    return null;
  }

  const keys = Object.keys(moduleRef);

  const isInteropWrapper =
    keys.length > 0 &&
    keys.every((key) => INTEROP_ONLY_KEYS.has(key)) &&
    Object.prototype.hasOwnProperty.call(moduleRef, "default");

  if (isInteropWrapper) {
    const unwrapped = moduleRef.default;

    if (
      unwrapped != null &&
      (typeof unwrapped === "object" || typeof unwrapped === "function")
    ) {
      return unwrapped;
    }
  }

  return moduleRef;
}

/* =========================================================
   VALIDATE PROVIDER SHAPE
========================================================= */

function validateProviderShape(provider) {
  if (!provider || typeof provider !== "object") {
    throw createBootstrapError(
      "Seller dashboard stats provider must export an object.",
      "SELLER_DASHBOARD_PROVIDER_INVALID"
    );
  }

  const present = REQUIRED_PROVIDER_METHODS.filter(
    (methodName) => typeof provider[methodName] === "function"
  );

  if (present.length === 0) {
    throw createBootstrapError(
      "Seller dashboard stats provider exposes none of the required methods.",
      "SELLER_DASHBOARD_PROVIDER_INVALID",
      { required: [...REQUIRED_PROVIDER_METHODS] }
    );
  }

  const missing = REQUIRED_PROVIDER_METHODS.filter(
    (methodName) => typeof provider[methodName] !== "function"
  );

  if (missing.length > 0 && !IS_PRODUCTION) {
    // eslint-disable-next-line no-console
    console.warn(
      "[sellerDashboardStatsProvider] Provider is missing methods:",
      missing.join(", ")
    );
  }

  return { provider, present, missing };
}

/* =========================================================
   RESOLVE CONTROLLER REGISTRATION HOOK
   ---------------------------------------------------------
   Preferred order:

     1. controller.registerStatsProvider(provider)
     2. controller.setStatsProvider(provider)
     3. controller.statsProvider = provider      (own, writable)
     4. controller.statsProvider = provider      (extensible fallback)

   Any one of these is enough. If NONE are available, we
   throw so the operator knows the wiring is incomplete.
========================================================= */

function resolveControllerRegistrationHook(controller) {
  if (!controller || typeof controller !== "object") {
    throw createBootstrapError(
      "Seller dashboard controller must export an object.",
      "SELLER_DASHBOARD_CONTROLLER_INVALID"
    );
  }

  /* 1. Explicit registration method (preferred) */
  if (typeof controller.registerStatsProvider === "function") {
    return {
      kind: "registerStatsProvider",
      register: (provider) => controller.registerStatsProvider(provider),
    };
  }

  /* 2. Alternative method name */
  if (typeof controller.setStatsProvider === "function") {
    return {
      kind: "setStatsProvider",
      register: (provider) => controller.setStatsProvider(provider),
    };
  }

  /* 3. Existing `statsProvider` own property — inspect the
        descriptor BEFORE deciding whether we can write to it. */
  if (Object.prototype.hasOwnProperty.call(controller, "statsProvider")) {
    const descriptor = Object.getOwnPropertyDescriptor(
      controller,
      "statsProvider"
    );

    if (descriptor && descriptor.writable === false && !descriptor.set) {
      throw createBootstrapError(
        "Seller dashboard controller exposes `statsProvider` but it is not writable.",
        "SELLER_DASHBOARD_REGISTRATION_HOOK_MISSING",
        { kind: "statsProvider-non-writable" }
      );
    }

    if (descriptor && typeof descriptor.set === "function") {
      return {
        kind: "statsProvider-setter",
        register: (provider) => {
          controller.statsProvider = provider;
        },
      };
    }

    return {
      kind: "statsProvider-property",
      register: (provider) => {
        controller.statsProvider = provider;
      },
    };
  }

  /* 4. Extensible module object — attach the property.
        Only reached when the controller has NO own
        `statsProvider` property at all. */
  if (Object.isExtensible(controller)) {
    if (!IS_PRODUCTION) {
      // eslint-disable-next-line no-console
      console.warn(
        "[sellerDashboardStatsProvider] Controller has no explicit " +
          "registration hook; attaching `statsProvider` directly. " +
          "For the provider to actually be used, the controller " +
          "must read from `this.statsProvider` (or a module-scoped " +
          "`statsProvider` variable)."
      );
    }

    return {
      kind: "statsProvider-property-fallback",
      register: (provider) => {
        controller.statsProvider = provider;
      },
    };
  }

  throw createBootstrapError(
    "Seller dashboard controller does not expose a statsProvider registration hook.",
    "SELLER_DASHBOARD_REGISTRATION_HOOK_MISSING"
  );
}

/* =========================================================
   PUBLIC — REGISTER SELLER DASHBOARD STATS
========================================================= */

/**
 * Wire the seller dashboard stats provider service into the
 * seller dashboard controller. Should be called once from
 * `startServer()`.
 *
 * Idempotent: repeated calls after a successful registration
 * return the same result object and do not re-register.
 *
 * @param {object} [options]
 * @param {boolean} [options.force=false] Re-register even if already registered.
 * @returns {{
 *   registered: boolean,
 *   via: string,
 *   providerRequiredCount: number,
 *   providerPresentCount: number,
 *   providerMissing: string[],
 * }}
 * @throws {Error} When either module cannot be loaded, the
 *                 provider exposes no methods, or the
 *                 controller exposes no registration hook.
 */
function registerSellerDashboardStats(options = {}) {
  const { force = false } = options;

  if (lastRegistration && !force) {
    if (!IS_PRODUCTION) {
      // eslint-disable-next-line no-console
      console.log(
        `[sellerDashboardStatsProvider] Already registered via ${lastRegistration.via}; skipping.`
      );
    }
    return { ...lastRegistration, registered: true };
  }

  /* 1. Load the provider service */
  const providerModule = safeRequire(
    PROVIDER_MODULE_PATH,
    "SELLER_DASHBOARD_PROVIDER_NOT_CONFIGURED",
    "sellerDashboardStatsProvider (service)"
  );

  const provider = resolveModuleObject(providerModule);

  /* 2. Load the controller */
  const controllerModule = safeRequire(
    CONTROLLER_MODULE_PATH,
    "SELLER_DASHBOARD_CONTROLLER_NOT_CONFIGURED",
    "sellerDashboardController"
  );

  const controller = resolveModuleObject(controllerModule);

  /* 3. Validate both sides before mutating anything. */
  const { present, missing } = validateProviderShape(provider);

  /* 4. Resolve the registration hook. */
  const hook = resolveControllerRegistrationHook(controller);

  /* 5. Register. */
  let hookResult;

  try {
    hookResult = hook.register(provider);
  } catch (error) {
    throw createBootstrapError(
      `Controller rejected stats provider registration via ${
        hook.kind
      }: ${error?.message || error}`,
      "SELLER_DASHBOARD_REGISTRATION_FAILED",
      { via: hook.kind },
      error
    );
  }

  /* A controller may explicitly signal rejection by returning `false`. */
  if (hookResult === false) {
    throw createBootstrapError(
      `Controller rejected stats provider registration via ${hook.kind} (returned false).`,
      "SELLER_DASHBOARD_REGISTRATION_FAILED",
      { via: hook.kind }
    );
  }

  if (!IS_PRODUCTION) {
    // eslint-disable-next-line no-console
    console.log(
      `[sellerDashboardStatsProvider] Registered via ${hook.kind} ` +
        `(${present.length}/${REQUIRED_PROVIDER_METHODS.length} methods present).`
    );
  }

  lastRegistration = {
    registered: true,
    via: hook.kind,
    providerRequiredCount: REQUIRED_PROVIDER_METHODS.length,
    providerPresentCount: present.length,
    providerMissing: [...missing],
  };

  return { ...lastRegistration };
}

/* =========================================================
   PUBLIC — UNREGISTER
   ---------------------------------------------------------
   Detach the provider from the controller. Useful for tests
   that need to exercise the bootstrap path multiple times.
   Does NOT restore the controller's original behaviour —
   it only clears the reference.
========================================================= */

function unregisterSellerDashboardStats() {
  if (!lastRegistration) return false;

  try {
    // eslint-disable-next-line global-require, import/no-dynamic-require
    const controllerModule = require(CONTROLLER_MODULE_PATH);
    const controller = resolveModuleObject(controllerModule);

    if (controller) {
      if (typeof controller.unregisterStatsProvider === "function") {
        controller.unregisterStatsProvider();
      } else if (Object.prototype.hasOwnProperty.call(controller, "statsProvider")) {
        try {
          controller.statsProvider = null;
        } catch {
          /* ignore — non-writable */
        }
      }
    }
  } catch {
    /* ignore — best-effort */
  }

  lastRegistration = null;
  return true;
}

/* =========================================================
   PUBLIC — INTROSPECTION / TEST HELPERS
========================================================= */

/** @returns {boolean} true if a successful registration has occurred in this process. */
function isRegistered() {
  return lastRegistration !== null;
}

/** @returns {object | null} a copy of the last registration result. */
function getRegistrationState() {
  return lastRegistration ? { ...lastRegistration } : null;
}

/**
 * Clear the internal registration marker. Intended for tests
 * that need to exercise the bootstrap path multiple times.
 * Does NOT undo the controller mutation — use
 * `unregisterSellerDashboardStats()` for that.
 */
function resetRegistrationState() {
  lastRegistration = null;
}

/* =========================================================
   EXPORTS
   ---------------------------------------------------------
   Export BOTH forms so all of these work:

     const { registerSellerDashboardStats } = require("...")
     const fn = require("...").registerSellerDashboardStats
     import { registerSellerDashboardStats } from "..." (Babel/TS)
     import bootstrap from "..."                         (Babel/TS)

   ⚠️  Do NOT set `module.exports.__esModule = true` on a
       CJS module that is NOT wrapped by Babel. If you later
       bundle this file, use a proper build step.
========================================================= */

const api = {
  registerSellerDashboardStats,
  unregisterSellerDashboardStats,

  isRegistered,
  getRegistrationState,
  resetRegistrationState,

  REQUIRED_PROVIDER_METHODS,
  PROVIDER_MODULE_PATH,
  CONTROLLER_MODULE_PATH,

  __internal: {
    createBootstrapError,
    safeRequire,
    resolveModuleObject,
    validateProviderShape,
    resolveControllerRegistrationHook,
  },
};

module.exports = api;

/* Named re-exports for destructuring consumers. */
module.exports.registerSellerDashboardStats = registerSellerDashboardStats;
module.exports.unregisterSellerDashboardStats = unregisterSellerDashboardStats;
module.exports.isRegistered = isRegistered;
module.exports.getRegistrationState = getRegistrationState;
module.exports.resetRegistrationState = resetRegistrationState;
module.exports.default = api;