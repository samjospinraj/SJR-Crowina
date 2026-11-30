/* =========================================================
   SJR CROWNIA
   REDUX STORE

   FILE:
   src/redux/store.js

   ✅ FIXES IN THIS REVISION (round 8)
   ---------------------------------------------------------
   • 🔴 FIX (CRITICAL — missing reducer): `superAdminCategorySlice`
     (built in the previous round) was not imported and not
     mounted. Every `superAdminCategory/*` thunk and selector was
     dead code because the store had no `superAdminCategory`
     state key. Imported and mounted as
     `superAdminCategory: superAdminCategoryReducer`.

     Mount key MUST be singular `"superAdminCategory"` because
     the slice's `name` (and every action-type prefix) is
     singular — the diagnostic middleware verifies prefix
     against mounted key and would warn otherwise.

   • 🔴 FIX (reset — super admin category): added
     `SUPER_ADMIN_CATEGORIES_RESET_TYPE =
     "superAdminCategory/resetState"`. The slice exports
     `resetState`; without this entry, super-admin logout
     would leave the full category cache (byId / allIds /
     list / filters / current / mutations) in Redux for the
     next super admin to inherit.

   • 🔴 FIX (reset coverage): `SUPER_ADMIN_CATEGORIES_RESET_TYPE`
     added to `ALL_RESET_ACTION_TYPES` (so the dev-time
     assertion validates it) and dispatched inside
     `clearSuperAdminAuth()`.

   • Note (why the dispatch lives here, not in the slice):
     `superAdminSeller` deliberately listens to
     `superAdminAuth/logout` directly, so `clearSuperAdminAuth`
     does NOT dispatch its reset. `superAdminCategorySlice`
     was authored with a plain `resetState` reducer and no
     logout listener — the correct convention for it is the
     explicit dispatch pattern used by `clearSellerAuth` /
     `clearAdminAuth` / `clearModeratorAuth`.

   • Note (no serializability entries needed): the new slice
     only sends JSON (`Content-Type: application/json`) — no
     `File` / `Blob` / `FormData` in `meta.arg`. The only
     non-serialisable value that could slip in is an
     `AbortSignal`, already covered by `meta.arg.signal` in
     `IGNORED_ACTION_PATHS`. No new `IGNORED_ACTIONS` entries
     are required for `superAdminCategory/*`.

   PRESERVED FROM ROUND 7
   ---------------------------------------------------------
   • `moderatorCategoryReducer` mounted at key
     `"moderatorCategory"`.
   • `MODERATOR_CATEGORIES_RESET_TYPE =
     "moderatorCategory/resetState"` and dispatch in
     `clearModeratorAuth()`.
   • `moderatorCategory/*` pending types in `IGNORED_ACTIONS`
     and `meta.arg.image` / `meta.arg.payload.image` in
     `IGNORED_ACTION_PATHS`.

   PRESERVED FROM ROUND 6
   ---------------------------------------------------------
   • `SELLER_CATEGORIES_RESET_TYPE =
     "categories/resetCategoryState"`.
   • Dispatch diagnostic as middleware.
   • Post-mount reducer-shape assertion including the
     reset-prefix alignment check.
   • `clearSuperAdminAuth` uses `purgeStoredAuth` from
     `sharedStorage.js`.
   • `clearSuperAdminAuth` does not dispatch the
     super-admin seller reset (that slice listens to
     `superAdminAuth/logout` directly).
   • `registerSuperAdminAuthInvalidationHandler` on boot.
   • `window.__SJR_STORE__` publication.
   • `readToken` filtered through `isUsableToken`.
   • `ALL_SELLER_STORAGE_KEYS` does not include `"auth"` / `"user"`.
========================================================= */

import { configureStore } from "@reduxjs/toolkit";

/* =========================================================
   REDUCERS — SELLER
   ========================================================= */

import categoryReducer from "./seller/categorySlice";
import productReducer from "./seller/slices/productSlice";
import sellerProfileReducer from "./seller/slices/sellerProfileSlice";
import sellerAuthReducer from "./seller/slices/sellerAuthSlice";
import sellerDashboardReducer from "./seller/slices/sellerDashboardSlice";
import sellerPasswordResetReducer from "./seller/slices/sellerPasswordResetSlice";

/* =========================================================
   REDUCERS — MODERATOR
   ========================================================= */

import moderatorAuthReducer from "./moderator/slices/moderatorAuthSlice";
import moderatorSellerReducer from "./moderator/slices/moderatorSellerSlice";
import moderatorCategoryReducer from "./moderator/slices/moderatorCategorySlice";

/* =========================================================
   REDUCERS — SUPER ADMIN
   ========================================================= */

import superAdminAuthReducer, {
  registerSuperAdminAuthInvalidationHandler,
} from "./super_admin/slices/superAdminAuthSlice";
import superAdminSellerReducer from "./super_admin/slices/superAdminSellerSlice";

/* 🆕 NEW (round 8) — super admin category slice.
   File lives at src/redux/super_admin/slices/superAdminCategorySlice.js
   (matches the existing super_admin/slices/* convention). */
import superAdminCategoryReducer from "./super_admin/slices/superAdminCategorySlice";

/* =========================================================
   REDUCERS — ADMIN
   ========================================================= */

import adminSellerReducer from "./admin/slices/adminSellerSlice";
import adminAuthReducer from "./admin/slices/adminAuthSlice";
import adminDashboardReducer from "./admin/slices/adminDashboardSlice";
import adminCategoryReducer from "./admin/slices/adminCategorySlice";
import adminProductReducer from "./admin/slices/adminProductSlice";

/* =========================================================
   SHARED STORAGE (single source of truth for super-admin)
   ========================================================= */

import {
  getSuperAdminToken as getSharedSuperAdminToken,
  getSuperAdminRefreshToken as getSharedSuperAdminRefreshToken,
  getSuperAdminMfaToken as getSharedSuperAdminMfaToken,
  purgeStoredAuth as purgeSuperAdminStoredAuth,
  isUsableToken,
} from "../api/super_admin/sharedStorage";

/* =========================================================
   ACTION TYPES (PLAIN STRINGS — no named imports)
   ---------------------------------------------------------
   ⚠️  EVERY CONSTANT BELOW MUST MATCH A REAL ACTION CREATOR
   IN THE CORRESPONDING SLICE. The seller category reset
   was silently broken in round 5 because
   `"categories/resetCategories"` did not match the slice's
   `resetCategoryState` reducer. The same class of drift is
   possible here; the dev-time assertion at the bottom of
   `createStore` verifies every prefix against a mounted
   reducer key.
========================================================= */

/* Seller */
const SELLER_LOGOUT_TYPE = "sellerAuth/logout";
const SELLER_DASHBOARD_RESET_TYPE = "sellerDashboard/resetSellerDashboard";
const SELLER_PROFILE_RESET_TYPE = "sellerProfile/resetProfileState";
const SELLER_PASSWORD_RESET_RESET_TYPE =
  "sellerPasswordReset/resetPasswordResetState";
const SELLER_CATEGORIES_RESET_TYPE = "categories/resetCategoryState";

/* Moderator */
const MODERATOR_LOGOUT_TYPE = "moderatorAuth/logout";
const MODERATOR_SELLER_RESET_TYPE =
  "moderatorSeller/resetModeratorSellerSlice";
const MODERATOR_CATEGORIES_RESET_TYPE =
  "moderatorCategory/resetState";

/* Super admin */
const SUPER_ADMIN_LOGOUT_TYPE = "superAdminAuth/logout";
/* 🆕 NEW (round 8) — reset for the super admin category slice. */
const SUPER_ADMIN_CATEGORIES_RESET_TYPE =
  "superAdminCategory/resetState";

/* Admin */
const ADMIN_LOGOUT_TYPE = "adminAuth/logout";
const ADMIN_SELLERS_RESET_TYPE = "adminSellers/resetSlice";
const ADMIN_DASHBOARD_RESET_TYPE = "adminDashboard/resetAdminDashboard";
const ADMIN_CATEGORIES_RESET_TYPE = "adminCategories/resetSlice";
const ADMIN_PRODUCTS_RESET_TYPE = "adminProducts/resetSlice";

/* Every reset type dispatched by `clear*Auth`. Used by the
   dev-time assertion to verify each maps to a mounted slice. */
const ALL_RESET_ACTION_TYPES = Object.freeze([
  SELLER_LOGOUT_TYPE,
  SELLER_DASHBOARD_RESET_TYPE,
  SELLER_PROFILE_RESET_TYPE,
  SELLER_PASSWORD_RESET_RESET_TYPE,
  SELLER_CATEGORIES_RESET_TYPE,

  MODERATOR_LOGOUT_TYPE,
  MODERATOR_SELLER_RESET_TYPE,
  MODERATOR_CATEGORIES_RESET_TYPE,

  SUPER_ADMIN_LOGOUT_TYPE,
  /* 🆕 NEW (round 8) */
  SUPER_ADMIN_CATEGORIES_RESET_TYPE,

  ADMIN_LOGOUT_TYPE,
  ADMIN_SELLERS_RESET_TYPE,
  ADMIN_DASHBOARD_RESET_TYPE,
  ADMIN_CATEGORIES_RESET_TYPE,
  ADMIN_PRODUCTS_RESET_TYPE,
]);

/* =========================================================
   ENV
   ========================================================= */

function detectProduction() {
  try {
    if (
      typeof import.meta !== "undefined" &&
      import.meta.env &&
      typeof import.meta.env.PROD === "boolean"
    ) {
      return import.meta.env.PROD;
    }
  } catch {
    /* import.meta not available — fall through */
  }

  if (typeof process !== "undefined" && process.env) {
    return process.env.NODE_ENV === "production";
  }

  return false;
}

const IS_PRODUCTION = detectProduction();

/* =========================================================
   DEV-ONLY DISPATCH DIAGNOSTIC (as middleware)
   ---------------------------------------------------------
   Middleware so it sees THUNK-DRIVEN dispatches too. Skips
   `@@redux/*` and `__*` action types, which are Redux/RTK
   internals and never carry a slice prefix.
========================================================= */

function createDispatchDiagnosticMiddleware() {
  return function dispatchDiagnosticFactory(store) {
    const known = new Set();
    try {
      for (const key of Object.keys(store.getState())) {
        known.add(key);
      }
    } catch {
      /* store not ready — leave known empty, diagnostic
         will skip all checks rather than warn on every
         action */
      return (next) => (action) => next(action);
    }

    return function diagnosticNext(next) {
      return function diagnosticDispatch(action) {
        if (
          action &&
          typeof action === "object" &&
          typeof action.type === "string"
        ) {
          const { type } = action;

          /* Skip Redux/RTK internals — they never carry a
             slice prefix. */
          if (!type.startsWith("@@") && !type.startsWith("__")) {
            const slash = type.indexOf("/");
            if (slash > 0) {
              const slice = type.slice(0, slash);
              if (!known.has(slice)) {
                // eslint-disable-next-line no-console
                console.warn(
                  `[SJR Store] dispatch of unknown slice "${slice}" — action type "${type}". ` +
                    `Check that the slice is mounted in the reducer map.`
                );
              }
            }
          }
        }
        return next(action);
      };
    };
  };
}

/* =========================================================
   CUSTOM MIDDLEWARE
   ========================================================= */

const customMiddleware = [];

if (!IS_PRODUCTION) {
  customMiddleware.push(createDispatchDiagnosticMiddleware());
}

/* =========================================================
   SERIALIZABILITY EXCEPTIONS
   ========================================================= */

function pendingTypes(prefix, names) {
  return names.map((name) => `${prefix}/${name}/pending`);
}

const IGNORED_ACTIONS = [
  /* Product media / bulk uploads */
  ...pendingTypes("product", [
    "addProductMedia",
    "addProductVideo",
    "createProduct",
    "createProductsBulk",
    "updateProduct",
    "patchProduct",
    "uploadProductMedia",
  ]),

  /* Seller profile media uploads */
  ...pendingTypes("sellerProfile", [
    "createSellerProfile",
    "updateSellerProfile",
    "upsertSellerProfile",
  ]),

  /* Seller auth thunks */
  ...pendingTypes("sellerAuth", [
    "registerSeller",
    "loginSeller",
    "verifyLoginOtp",
    "resendLoginOtp",
    "logoutSeller",
    "sendSellerOtp",
    "resendSellerOtp",
    "verifySellerOtp",
    "verifySellerFirebasePhone",
  ]),

  /* Seller password reset thunks */
  ...pendingTypes("sellerPasswordReset", [
    "request",
    "resend",
    "verifyToken",
    "verifyOtp",
    "reset",
    "getStatus",
    "cancel",
  ]),

  /* Moderator auth thunks */
  ...pendingTypes("moderatorAuth", [
    "loginModerator",
    "refreshModeratorToken",
    "logoutModerator",
    "getModeratorMe",
  ]),

  /* Moderator seller thunks */
  ...pendingTypes("moderatorSeller", [
    "fetchList",
    "fetchOne",
    "approve",
    "reject",
    "suspend",
    "reactivate",
    "activate",
    "deactivate",
    "bulk",
  ]),

  /* Moderator category thunks — only the three write thunks
     carry non-serializable FormData in `meta.arg`; the rest
     are listed for consistency. */
  ...pendingTypes("moderatorCategory", [
    "fetchCategories",
    "fetchRootCategories",
    "fetchDeletedCategories",
    "fetchCategory",
    "fetchCategoryHierarchy",
    "fetchCategoryPath",
    "fetchAncestors",
    "fetchChildren",
    "fetchCategoryWithPath",
    "createCategory",
    "updateCategory",
    "patchCategory",
    "deleteCategory",
    "restoreCategory",
    "lockCategory",
    "unlockCategory",
    "activateCategory",
    "deactivateCategory",
    "performAdminAction",
  ]),

  /* Super-admin auth thunks */
  ...pendingTypes("superAdminAuth", [
    "loginSuperAdmin",
    "recoveryLoginSuperAdmin",
    "refreshSuperAdminToken",
    "enrollSuperAdminMfa",
    "confirmSuperAdminMfa",
    "logoutSuperAdmin",
    "getSuperAdminMe",
    "rotateSuperAdminRecoveryKey",
  ]),

  /* Super-admin seller thunks */
  ...pendingTypes("superAdminSeller", [
    "fetchSellers",
    "fetchSellerById",
    "approveSeller",
    "rejectSeller",
    "suspendSeller",
    "reinstateSeller",
    "reactivateSeller",
    "activateSeller",
    "deactivateSeller",
    "bulkSellerAction",
    "seedSeller",
  ]),

  /* 🆕 superAdminCategory/* — NOT listed here.
     Rationale: the new slice only sends JSON
     (Content-Type: application/json) — no File / Blob /
     FormData appears in `meta.arg` for any thunk. The only
     non-serializable value that could be present is an
     AbortSignal at `meta.arg.signal`, which is already
     covered by IGNORED_ACTION_PATHS below. Adding empty
     pending-type entries would bloat the list without
     preventing any warning. */

  /* Seller dashboard thunks */
  ...pendingTypes("sellerDashboard", [
    "fetchDashboardSummary",
    "fetchRecentOrders",
    "fetchRecentProducts",
    "fetchLowStock",
    "fetchAnalytics",
    "fetchTopProducts",
    "fetchOrderStatus",
    "fetchNotifications",
    "fetchPayouts",
    "fetchEverything",
  ]),

  /* Admin sellers thunks */
  ...pendingTypes("adminSellers", [
    "fetchList",
    "fetchOne",
    "approve",
    "reject",
    "suspend",
    "reactivate",
    "approveMany",
    "rejectMany",
    "suspendMany",
    "reactivateMany",
  ]),

  /* Admin auth thunks */
  ...pendingTypes("adminAuth", [
    "loginAdmin",
    "verifyAdminOtp",
    "refreshAdminToken",
    "logoutAdmin",
  ]),

  /* Admin dashboard thunks */
  ...pendingTypes("adminDashboard", ["fetchSummary", "fetchAuditLogs"]),

  /* Admin categories thunks */
  ...pendingTypes("adminCategories", [
    "fetchList",
    "fetchOne",
    "createCategory",
    "updateCategory",
    "deleteCategory",
  ]),

  /* Admin products thunks */
  ...pendingTypes("adminProducts", [
    "fetchList",
    "fetchOne",
    "approveProduct",
    "rejectProduct",
    "featureProduct",
    "deleteProduct",
    "updateProduct",
    "unfeatureProduct",
  ]),
];

const IGNORED_ACTION_PATHS = [
  "meta.arg",
  "meta.baseQueryMeta",

  "meta.arg.signal",
  "meta.arg.formData",
  "meta.arg.payload.formData",
  "meta.arg.profileData.profileImage",
  "meta.arg.productData.profileImage",
  "meta.arg.profileImage",
  "meta.arg.logo",
  "meta.arg.data.profileImage",
  "meta.baseQueryMeta.request",
  "meta.baseQueryMeta.response",

  "meta.arg.options.signal",
  "meta.arg.query.signal",

  /* Moderator category FormData paths.
     createCategory(payload) → meta.arg.image
     updateCategory({ id, payload }) → meta.arg.payload.image
     patchCategory({ id, payload }) → meta.arg.payload.image */
  "meta.arg.image",
  "meta.arg.payload.image",

  /* superAdminCategory/* AbortSignal path — same reason as
     `meta.arg.signal` above. No other non-serialisable data
     exists in this slice's thunks (JSON only). */
  "meta.arg.params.signal",
];

/* =========================================================
   STORE FACTORY
   ========================================================= */

export function createStore({ preloadedState } = {}) {
  const reducer = {
    /* Seller */
    categories: categoryReducer,
    product: productReducer,
    sellerProfile: sellerProfileReducer,
    sellerAuth: sellerAuthReducer,
    sellerDashboard: sellerDashboardReducer,
    sellerPasswordReset: sellerPasswordResetReducer,

    /* Moderator */
    moderatorAuth: moderatorAuthReducer,
    moderatorSeller: moderatorSellerReducer,
    /* Mount MUST be singular `moderatorCategory` — slice's
       `name` (and every action prefix) is singular. */
    moderatorCategory: moderatorCategoryReducer,

    /* Super-admin */
    superAdminAuth: superAdminAuthReducer,
    superAdminSeller: superAdminSellerReducer,
    /* 🆕 NEW (round 8) — mount MUST be singular
       `superAdminCategory`; slice's `name` and every action
       prefix are singular. The diagnostic middleware would
       flag every dispatch otherwise. */
    superAdminCategory: superAdminCategoryReducer,

    /* Admin */
    adminSellers: adminSellerReducer,
    adminAuth: adminAuthReducer,
    adminDashboard: adminDashboardReducer,
    adminCategories: adminCategoryReducer,
    adminProducts: adminProductReducer,
  };

  const options = {
    reducer,

    middleware: (getDefaultMiddleware) => {
      const defaults = getDefaultMiddleware({
        immutableCheck: !IS_PRODUCTION,
        serializableCheck: !IS_PRODUCTION
          ? {
              ignoredActions: IGNORED_ACTIONS,
              ignoredActionPaths: IGNORED_ACTION_PATHS,
            }
          : false,
      });

      return [...defaults, ...customMiddleware];
    },

    devTools: !IS_PRODUCTION,
  };

  if (preloadedState !== undefined) {
    options.preloadedState = preloadedState;
  }

  const store = configureStore(options);

  /* ---------------------------------------------------------
     Publish the store globally AND register the auth
     invalidation handler. Belt and braces.
  --------------------------------------------------------- */
  try {
    if (typeof window !== "undefined") {
      window.__SJR_STORE__ = store;
    }
  } catch {
    /* ignore */
  }

  try {
    registerSuperAdminAuthInvalidationHandler(store.dispatch);
  } catch {
    /* ignore — the slice will fall back to its own
       auto-register, and the store still works without
       the invalidation bridge */
  }

  /* ---------------------------------------------------------
     DEV-ONLY STORE SHAPE VALIDATION
     ---------------------------------------------------------
     Asserts:
       1. Every reducer declared in the map is mounted.
       2. Every reset action type in ALL_RESET_ACTION_TYPES
          has a slice prefix that matches a mounted reducer.
  --------------------------------------------------------- */
  if (!IS_PRODUCTION) {
    try {
      const state = store.getState();
      const mounted = Object.keys(state);
      const expectedSlices = Object.keys(reducer);
      const missing = expectedSlices.filter((key) => !(key in state));

      // eslint-disable-next-line no-console
      console.info("[SJR Store] ✅ mounted reducers:", mounted.join(", "));

      if (missing.length > 0) {
        // eslint-disable-next-line no-console
        console.warn(
          "[SJR Store] ❌ MISSING reducers:",
          missing.join(", "),
          "\n  → Check the reducer map in src/redux/store.js"
        );
      }

      /* Reset-type → slice prefix alignment check */
      const unalignedResets = ALL_RESET_ACTION_TYPES.filter((type) => {
        const slash = type.indexOf("/");
        if (slash <= 0) return true;
        const slice = type.slice(0, slash);
        return !(slice in state);
      });

      if (unalignedResets.length > 0) {
        // eslint-disable-next-line no-console
        console.warn(
          "[SJR Store] ❌ Reset action types with no mounted slice:",
          unalignedResets,
          "\n  → Check the *_RESET_TYPE constants in src/redux/store.js"
        );
      }

      if (typeof window !== "undefined") {
        window.__SJR_STORE_INFO__ = {
          mounted,
          expected: expectedSlices.slice(),
          missing,
          unalignedResets,
        };
      }
    } catch (err) {
      // eslint-disable-next-line no-console
      console.warn("[SJR Store] post-mount diagnostics failed:", err);
    }
  }

  return store;
}

/* =========================================================
   SINGLETON STORE
   ========================================================= */

export const store = createStore();

/* =========================================================
   BOUND HELPERS
   ========================================================= */

export const getState = () => store.getState();
export const dispatch = (action) => store.dispatch(action);
export const subscribe = (listener) => store.subscribe(listener);

/* =========================================================
   STORAGE HELPERS
   ========================================================= */

function normalizeToken(value) {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") return null;

  let token = value.trim();
  if (!token) return null;

  if (token.toLowerCase().startsWith("bearer ")) {
    token = token.slice(7).trim();
  }

  if (token.startsWith('"') && token.endsWith('"')) {
    try {
      const parsed = JSON.parse(token);
      if (typeof parsed === "string") token = parsed.trim();
    } catch {
      /* keep as-is */
    }
  }

  return token || null;
}

function safeLocalStorage() {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    /* ignore */
  }
  return null;
}

function safeSessionStorage() {
  try {
    if (typeof window !== "undefined" && window.sessionStorage) {
      return window.sessionStorage;
    }
  } catch {
    /* ignore */
  }
  return null;
}

function getBothStorages() {
  return [safeLocalStorage(), safeSessionStorage()].filter(Boolean);
}

function wipeKeysFromAllStorages(keys) {
  if (!Array.isArray(keys)) return;
  for (const storage of getBothStorages()) {
    for (const key of keys) {
      try {
        storage.removeItem(key);
      } catch {
        /* ignore */
      }
    }
  }
}

function readToken(stateReaders, storageKeys) {
  try {
    const state = store.getState();
    for (const read of stateReaders) {
      const normalized = normalizeToken(read(state));
      if (normalized && isUsableToken(normalized)) return normalized;
    }
  } catch {
    /* store not ready — fall through */
  }

  if (Array.isArray(storageKeys)) {
    for (const storage of getBothStorages()) {
      try {
        for (const key of storageKeys) {
          const normalized = normalizeToken(storage.getItem(key));
          if (normalized && isUsableToken(normalized)) return normalized;
        }
      } catch {
        /* ignore */
      }
    }
  }

  return null;
}

/* =========================================================
   SELLER AUTH HELPERS
   ========================================================= */

const REDUX_SELLER_TOKEN_PATHS = [
  (s) => s?.sellerAuth?.token,
  (s) => s?.sellerAuth?.accessToken,
  (s) => s?.sellerAuth?.jwt,
  (s) => s?.sellerAuth?.data?.token,
  (s) => s?.auth?.sellerToken,
  (s) => s?.auth?.seller?.token,
  (s) => s?.auth?.token,
];

const SELLER_CANONICAL_STORAGE_TOKEN_KEYS = ["sjr_crownia_seller_token"];

const SELLER_LEGACY_STORAGE_TOKEN_KEYS = [
  "seller_jwt",
  "sellerToken",
  "seller_token",
  "sellerAccessToken",
  "seller_access_token",
  "sjr_crownia_seller_access_token",
  "sjr_crownia_access_token",
];

const SELLER_CANONICAL_REFRESH_TOKEN_KEY =
  "sjr_crownia_seller_refresh_token";
const SELLER_CANONICAL_EXPIRES_IN_KEY = "sjr_crownia_seller_expires_in";
const SELLER_LEGACY_REFRESH_TOKEN_KEYS = [
  "sellerRefreshToken",
  "seller_refresh_token",
  "sjr_crownia_seller_refresh",
];

/* `"auth"` and `"user"` removed — they may hold unrelated
   app state and seller logout must not wipe them. */
const ALL_SELLER_STORAGE_KEYS = [
  ...SELLER_CANONICAL_STORAGE_TOKEN_KEYS,
  ...SELLER_LEGACY_STORAGE_TOKEN_KEYS,
  SELLER_CANONICAL_REFRESH_TOKEN_KEY,
  SELLER_CANONICAL_EXPIRES_IN_KEY,
  ...SELLER_LEGACY_REFRESH_TOKEN_KEYS,
  "sjr_crownia_seller",
  "sellerAuth",
  "seller_auth",
  "sellerUser",
  "seller_user",
  "currentSeller",
  "current_seller",
  "sjr_crownia_auth",
];

export function getSellerAuthToken() {
  return readToken(REDUX_SELLER_TOKEN_PATHS, [
    ...SELLER_CANONICAL_STORAGE_TOKEN_KEYS,
    ...SELLER_LEGACY_STORAGE_TOKEN_KEYS,
  ]);
}

export function hasAnyCookie() {
  try {
    if (typeof document === "undefined") return false;
    return Boolean(document.cookie);
  } catch {
    return false;
  }
}

/* Backwards-compatible alias — deprecated. */
export function hasSellerSessionCookie() {
  return hasAnyCookie();
}

export function clearSellerAuth() {
  for (const type of [
    SELLER_LOGOUT_TYPE,
    SELLER_DASHBOARD_RESET_TYPE,
    SELLER_PROFILE_RESET_TYPE,
    SELLER_PASSWORD_RESET_RESET_TYPE,
    SELLER_CATEGORIES_RESET_TYPE,
  ]) {
    try {
      store.dispatch({ type });
    } catch {
      /* ignore */
    }
  }

  wipeKeysFromAllStorages(ALL_SELLER_STORAGE_KEYS);
}

/* =========================================================
   ADMIN AUTH HELPERS
   ========================================================= */

const ADMIN_CANONICAL_TOKEN_KEY = "sjr_crownia_admin_token";
const ADMIN_CANONICAL_REFRESH_TOKEN_KEY = "sjr_crownia_admin_refresh_token";
const ADMIN_CANONICAL_OBJECT_KEY = "sjr_crownia_admin";

const ADMIN_LEGACY_TOKEN_KEYS = [
  "adminToken",
  "admin_token",
  "adminAccessToken",
  "admin_access_token",
  "adminJwt",
  "admin_jwt",
  "sjr_crownia_admin_access_token",
];

const ADMIN_LEGACY_REFRESH_TOKEN_KEYS = [
  "adminRefreshToken",
  "admin_refresh_token",
  "sjr_crownia_admin_refresh",
];

const ADMIN_LEGACY_OBJECT_KEYS = [
  "adminAuth",
  "admin_auth",
  "adminUser",
  "admin_user",
  "currentAdmin",
  "current_admin",
  "sjr_crownia_admin_auth",
];

const ALL_ADMIN_STORAGE_KEYS = [
  ADMIN_CANONICAL_TOKEN_KEY,
  ADMIN_CANONICAL_REFRESH_TOKEN_KEY,
  ADMIN_CANONICAL_OBJECT_KEY,
  ...ADMIN_LEGACY_TOKEN_KEYS,
  ...ADMIN_LEGACY_REFRESH_TOKEN_KEYS,
  ...ADMIN_LEGACY_OBJECT_KEYS,
];

export function getAdminAuthToken() {
  return readToken(
    [
      (s) => s?.adminAuth?.token,
      (s) => s?.adminAuth?.accessToken,
      (s) => s?.adminAuth?.jwt,
    ],
    [ADMIN_CANONICAL_TOKEN_KEY, ...ADMIN_LEGACY_TOKEN_KEYS]
  );
}

export function getAdminRefreshToken() {
  return readToken(
    [(s) => s?.adminAuth?.refreshToken],
    [ADMIN_CANONICAL_REFRESH_TOKEN_KEY, ...ADMIN_LEGACY_REFRESH_TOKEN_KEYS]
  );
}

export function clearAdminAuth() {
  for (const type of [
    ADMIN_LOGOUT_TYPE,
    ADMIN_SELLERS_RESET_TYPE,
    ADMIN_DASHBOARD_RESET_TYPE,
    ADMIN_CATEGORIES_RESET_TYPE,
    ADMIN_PRODUCTS_RESET_TYPE,
  ]) {
    try {
      store.dispatch({ type });
    } catch {
      /* ignore */
    }
  }

  wipeKeysFromAllStorages(ALL_ADMIN_STORAGE_KEYS);
}

/* =========================================================
   MODERATOR AUTH HELPERS
   ========================================================= */

const MODERATOR_CANONICAL_TOKEN_KEY = "sjr_crownia_moderator_token";
const MODERATOR_CANONICAL_REFRESH_TOKEN_KEY =
  "sjr_crownia_moderator_refresh_token";
const MODERATOR_CANONICAL_OBJECT_KEY = "sjr_crownia_moderator";
const MODERATOR_CANONICAL_EXPIRES_IN_KEY =
  "sjr_crownia_moderator_expires_in";

const MODERATOR_LEGACY_TOKEN_KEYS = [
  "moderatorToken",
  "moderator_token",
  "moderatorAccessToken",
  "moderator_access_token",
  "moderatorJwt",
  "moderator_jwt",
  "sjr_crownia_moderator_access_token",
];

const MODERATOR_LEGACY_REFRESH_TOKEN_KEYS = [
  "moderatorRefreshToken",
  "moderator_refresh_token",
  "sjr_crownia_moderator_refresh",
];

const MODERATOR_LEGACY_OBJECT_KEYS = [
  "moderatorAuth",
  "moderator_auth",
  "moderatorUser",
  "moderator_user",
  "currentModerator",
  "current_moderator",
  "sjr_crownia_moderator_auth",
];

const ALL_MODERATOR_STORAGE_KEYS = [
  MODERATOR_CANONICAL_TOKEN_KEY,
  MODERATOR_CANONICAL_REFRESH_TOKEN_KEY,
  MODERATOR_CANONICAL_OBJECT_KEY,
  MODERATOR_CANONICAL_EXPIRES_IN_KEY,
  ...MODERATOR_LEGACY_TOKEN_KEYS,
  ...MODERATOR_LEGACY_REFRESH_TOKEN_KEYS,
  ...MODERATOR_LEGACY_OBJECT_KEYS,
];

export function getModeratorAuthToken() {
  return readToken(
    [
      (s) => s?.moderatorAuth?.token,
      (s) => s?.moderatorAuth?.accessToken,
      (s) => s?.moderatorAuth?.jwt,
      (s) => s?.moderatorAuth?.data?.token,
    ],
    [MODERATOR_CANONICAL_TOKEN_KEY, ...MODERATOR_LEGACY_TOKEN_KEYS]
  );
}

export function clearModeratorAuth() {
  for (const type of [
    MODERATOR_LOGOUT_TYPE,
    MODERATOR_SELLER_RESET_TYPE,
    /* Reset the moderator category cache so the next
       moderator cannot inherit the previous one's list,
       roots, deleted, detail, hierarchy, path, ancestors,
       children, withPath, filters. */
    MODERATOR_CATEGORIES_RESET_TYPE,
  ]) {
    try {
      store.dispatch({ type });
    } catch {
      /* ignore */
    }
  }

  wipeKeysFromAllStorages(ALL_MODERATOR_STORAGE_KEYS);
}

/* =========================================================
   SUPER ADMIN AUTH HELPERS
========================================================= */

export function getSuperAdminAuthToken() {
  try {
    const token = getSharedSuperAdminToken();
    return isUsableToken(token) ? token : null;
  } catch {
    return null;
  }
}

export function getSuperAdminRefreshToken() {
  try {
    const token = getSharedSuperAdminRefreshToken();
    return isUsableToken(token) ? token : null;
  } catch {
    return null;
  }
}

export function getSuperAdminMfaToken() {
  try {
    const token = getSharedSuperAdminMfaToken();
    return isUsableToken(token) ? token : null;
  } catch {
    return null;
  }
}

export function clearSuperAdminAuth() {
  /* Dispatch superAdminAuth/logout (its own reducer handles
     the auth slice reset) plus superAdminCategory/resetState
     (that slice has NO `superAdminAuth/logout` listener —
     the reset must be explicit; same pattern used by
     clearSellerAuth / clearAdminAuth / clearModeratorAuth).

     NOTE: we deliberately do NOT dispatch a reset for
     superAdminSeller — that slice listens to
     `superAdminAuth/logout` directly (round-6 fix). */
  for (const type of [
    SUPER_ADMIN_LOGOUT_TYPE,
    /* 🆕 NEW (round 8) */
    SUPER_ADMIN_CATEGORIES_RESET_TYPE,
  ]) {
    try {
      store.dispatch({ type });
    } catch {
      /* ignore */
    }
  }

  try {
    purgeSuperAdminStoredAuth();
  } catch {
    /* ignore */
  }
}

/* =========================================================
   FULL RESET
========================================================= */

export function resetAllSlices() {
  for (const clear of [
    clearSellerAuth,
    clearAdminAuth,
    clearModeratorAuth,
    clearSuperAdminAuth,
  ]) {
    try {
      clear();
    } catch {
      /* ignore */
    }
  }
}

/* =========================================================
   EXPORTS
   ========================================================= */

export default store;