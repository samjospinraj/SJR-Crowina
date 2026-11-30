"use strict";

/* =========================================================
   SJR CROWNIA
   REDUX STORE

   FILE:
   src/redux/store/admin/store.js

   MODULE SYSTEM
   ---------------------------------------------------------
   ESM ONLY. Vite serves this to the browser as a module.

   RESPONSIBILITY
   ---------------------------------------------------------
   • Creates the single Redux store for the admin app.
   • Wires every admin slice under its canonical key:
       state.adminAuth
       state.adminDashboard
       state.adminCategories
       state.adminProducts
       state.adminSellers
   • Enables Redux DevTools outside production.
   • Subscribes tokenStorage → adminAuthSlice so token
     mutations update Redux without an explicit dispatch.
   • Exposes the store on `window.__REDUX_STORE__` in dev.
   • DEV ONLY: logs every `adminSellers/fetchList/*` action with
     a short summary, so a list that never renders can be traced
     in the console in seconds.

   FOLDER LAYOUT (what the file headers declare)
   ---------------------------------------------------------
     src/redux/
       ├── admin/
       │   └── slices/
       │       ├── adminAuthSlice.js
       │       ├── adminCategorySlice.js
       │       ├── adminDashboardSlice.js
       │       ├── adminProductSlice.js
       │       └── adminSellerSlice.js
       └── store/
           └── admin/
               ├── adminApiClient.js
               ├── adminAuthThunks.js
               ├── adminCategoryThunks.js
               ├── adminDashboardThunks.js
               ├── adminProductThunks.js
               ├── adminSellerThunks.js   (re-export shim)
               ├── store.js               ← THIS FILE
               └── tokenStorage.js

   IMPORTANT — ONE COPY OF adminApiClient / tokenStorage
   ---------------------------------------------------------
   The slices must import adminApiClient with a path that
   points at the SAME file tokenStorage sits next to.
   From src/redux/admin/slices/ that is:
       ../../store/admin/adminApiClient
   If you ALSO have src/redux/admin/store/adminApiClient.js,
   you have two clients and two token-listener sets. Delete
   one and point every import at the survivor.

   PATH MATH — this file lives at src/redux/store/admin/store.js
     ../../admin/slices/  → src/redux/admin/slices/   ✅
     ./tokenStorage       → src/redux/store/admin/tokenStorage.js ✅

   DIAGNOSTICS IN THIS REVISION
   ---------------------------------------------------------
   • On boot, we now print the full mounted reducer key list
     AND verify that each reducer was actually constructed
     (not `undefined`).
   • We expose `window.__SJR_STORE_INFO__` in dev with the
     resolved file paths and store key list.
   • The token bridge warns (once) if `adminAuthSlice` doesn't
     expose `tokensChanged`, so a renamed action is obvious.
========================================================= */

import { configureStore } from "@reduxjs/toolkit";

import adminAuthReducer from "../../admin/slices/adminAuthSlice";
import adminDashboardReducer from "../../admin/slices/adminDashboardSlice";
import adminCategoryReducer from "../../admin/slices/adminCategorySlice";
import adminProductReducer from "../../admin/slices/adminProductSlice";
import adminSellerReducer from "../../admin/slices/adminSellerSlice";

import tokenStorage from "./tokenStorage";

/* Full slice object (not just the reducer) for the token bridge. */
import { adminAuthSlice } from "../../admin/slices/adminAuthSlice";

/* =========================================================
   ENVIRONMENT
========================================================= */

const IS_DEV = (() => {
    try {
        if (
            typeof import.meta !== "undefined" &&
            import.meta &&
            import.meta.env
        ) {
            if (typeof import.meta.env.DEV === "boolean") {
                return import.meta.env.DEV;
            }
            if (typeof import.meta.env.MODE === "string") {
                return import.meta.env.MODE !== "production";
            }
        }
    } catch {
        /* ignore */
    }
    try {
        if (
            typeof process !== "undefined" &&
            process &&
            process.env &&
            typeof process.env.NODE_ENV === "string"
        ) {
            return process.env.NODE_ENV !== "production";
        }
    } catch {
        /* ignore */
    }
    return false;
})();

/* =========================================================
   SERIALIZABLE CHECK
   ---------------------------------------------------------
   `ignoredPaths` (the previous option) applies to STATE paths,
   not action meta, so `"meta.signal"` there did nothing.
   The right option for action metadata is `ignoredActionPaths`.

   RTK's own thunk meta never contains the AbortSignal, but a
   caller passing `options: { signal }` as a thunk argument ends
   up in `meta.arg.options.signal` — that is what we exempt.
========================================================= */

const IGNORED_ACTION_PATHS = [
    "meta.signal",
    "meta.arg.signal",
    "meta.arg.options.signal",
    "meta.arg.query.signal",
];

/* =========================================================
   DEV-ONLY SELLER LIST LOGGER
   ---------------------------------------------------------
   Prints one line per list action:

     [SJR Sellers] adminSellers/fetchList/pending
     [SJR Sellers] adminSellers/fetchList/fulfilled { items: 3, meta: {...} }
     [SJR Sellers] adminSellers/fetchList/rejected  { ... }

   Reading it:
     • pending but never fulfilled/rejected → request never settles
     • fulfilled with items: 0              → client returned an
                                              unexpected shape
     • rejected                             → the error payload is shown
     • nothing at all                       → the page never dispatches,
                                              or a different store is used
========================================================= */

const sellerListLogger = () => (next) => (action) => {
    const result = next(action);

    if (
        IS_DEV &&
        action &&
        typeof action.type === "string" &&
        action.type.startsWith("adminSellers/fetchList/")
    ) {
        try {
            const kind = action.type.split("/").pop();
            if (kind === "fulfilled") {
                // eslint-disable-next-line no-console
                console.debug("[SJR Sellers]", action.type, {
                    items: Array.isArray(action.payload?.items)
                        ? action.payload.items.length
                        : "NOT AN ARRAY",
                    meta: action.payload?.meta,
                    payloadKeys:
                        action.payload && typeof action.payload === "object"
                            ? Object.keys(action.payload)
                            : typeof action.payload,
                });
            } else if (kind === "rejected") {
                // eslint-disable-next-line no-console
                console.debug("[SJR Sellers]", action.type, {
                    aborted: Boolean(action.meta?.aborted),
                    payload: action.payload,
                    error: action.error,
                });
            } else {
                // eslint-disable-next-line no-console
                console.debug("[SJR Sellers]", action.type, action.meta?.arg);
            }
        } catch {
            /* logging must never break dispatch */
        }
    }

    return result;
};

/* =========================================================
   REDUCER SHAPE VALIDATION (DEV ONLY)
   ---------------------------------------------------------
   `configureStore` will happily accept `undefined` as a
   reducer (Redux treats it as "no reducer registered for
   this key" and drops the key silently). We check up front
   so a bad import path fails LOUDLY instead of showing an
   empty store.
========================================================= */

function assertReducer(name, reducer) {
    if (typeof reducer !== "function") {
        // eslint-disable-next-line no-console
        console.error(
            `[SJR Store] "${name}" is not a function — it's ` +
                `"${typeof reducer}". The import path for this slice ` +
                `is probably wrong, or the file doesn't default-export a reducer.`
        );
        return false;
    }
    return true;
}

/* =========================================================
   ROOT REDUCER
   ---------------------------------------------------------
   Keys MUST match the keys used by every selector and page.

     adminAuth        ← adminAuthSlice
     adminDashboard   ← adminDashboardSlice
     adminCategories  ← adminCategorySlice
     adminProducts    ← adminProductSlice
     adminSellers     ← adminSellerSlice   ← used by seller list UI
========================================================= */

const rootReducer = {
    adminAuth: adminAuthReducer,
    adminDashboard: adminDashboardReducer,
    adminCategories: adminCategoryReducer,
    adminProducts: adminProductReducer,
    adminSellers: adminSellerReducer,
};

const EXPECTED_KEYS = Object.freeze([
    "adminAuth",
    "adminDashboard",
    "adminCategories",
    "adminProducts",
    "adminSellers",
]);

if (IS_DEV) {
    for (const [name, reducer] of Object.entries(rootReducer)) {
        assertReducer(name, reducer);
    }
}

/* =========================================================
   STORE
========================================================= */

const store = configureStore({
    reducer: rootReducer,

    middleware: (getDefaultMiddleware) => {
        const base = getDefaultMiddleware({
            serializableCheck: {
                ignoredActionPaths: IGNORED_ACTION_PATHS,
            },
            thunk: true,
            immutableCheck: true,
        });
        return IS_DEV ? base.concat(sellerListLogger) : base;
    },

    devTools: IS_DEV,
});

/* =========================================================
   BRIDGE: tokenStorage → adminAuthSlice
   ---------------------------------------------------------
   Mirrors every token mutation into Redux. The unsubscribe
   handle is disposed on Vite HMR so edits to this file don't
   stack duplicate listeners.
========================================================= */

let unsubscribeTokenBridge = null;

if (adminAuthSlice?.actions?.tokensChanged) {
    try {
        if (typeof tokenStorage?.subscribe === "function") {
            unsubscribeTokenBridge = tokenStorage.subscribe((event) => {
                try {
                    store.dispatch(adminAuthSlice.actions.tokensChanged(event));
                } catch {
                    /* Never let a bridge failure break the store. */
                }
            });
        } else if (IS_DEV) {
            // eslint-disable-next-line no-console
            console.warn(
                "[SJR Store] tokenStorage.subscribe is not a function; " +
                    "token→Redux bridge is disabled."
            );
        }
    } catch (err) {
        if (IS_DEV) {
            // eslint-disable-next-line no-console
            console.warn("[SJR Store] token bridge failed to attach:", err);
        }
    }
} else if (IS_DEV) {
    // eslint-disable-next-line no-console
    console.warn(
        "[SJR Store] adminAuthSlice.actions.tokensChanged is missing; " +
            "token→Redux bridge is disabled."
    );
}

try {
    if (
        typeof import.meta !== "undefined" &&
        import.meta.hot &&
        typeof import.meta.hot.dispose === "function"
    ) {
        import.meta.hot.dispose(() => {
            if (typeof unsubscribeTokenBridge === "function") {
                unsubscribeTokenBridge();
            }
        });
    }
} catch {
    /* ignore */
}

/* =========================================================
   DEV INSPECTION HOOK
   ---------------------------------------------------------
   Console:
     __REDUX_STORE__.getState().adminSellers
     __REDUX_STORE__.getState().adminSellers.listStatus  // "succeeded"
     __REDUX_STORE__.getState().adminSellers.items.length
========================================================= */

if (typeof window !== "undefined" && IS_DEV) {
    window.__REDUX_STORE__ = store;

    try {
        const mounted = Object.keys(store.getState());
        const missing = EXPECTED_KEYS.filter((k) => !mounted.includes(k));
        const extra = mounted.filter((k) => !EXPECTED_KEYS.includes(k));

        // eslint-disable-next-line no-console
        console.info(
            "[SJR Store] ✅ mounted reducers:",
            mounted.join(", ")
        );

        if (missing.length > 0) {
            // eslint-disable-next-line no-console
            console.warn(
                "[SJR Store] ❌ MISSING reducers:",
                missing.join(", "),
                "\n  → Check the import paths at the top of store.js."
            );
        }

        if (extra.length > 0) {
            // eslint-disable-next-line no-console
            console.warn(
                "[SJR Store] ⚠️  Extra reducers (not in EXPECTED_KEYS):",
                extra.join(", ")
            );
        }

        /* Expose a small diagnostic object so you can
           `console.log(window.__SJR_STORE_INFO__)` in the browser. */
        window.__SJR_STORE_INFO__ = {
            mounted,
            expected: EXPECTED_KEYS.slice(),
            missing,
            extra,
            isDev: IS_DEV,
            hasAdminSellers:
                store.getState().adminSellers !== undefined,
        };
    } catch (err) {
        // eslint-disable-next-line no-console
        console.warn("[SJR Store] post-mount diagnostics failed:", err);
    }
}

/* =========================================================
   EXPORTS
========================================================= */

export { store, rootReducer, EXPECTED_KEYS };
export default store;