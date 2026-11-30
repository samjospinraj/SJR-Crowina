"use strict";

/* =========================================================
   SJR CROWNIA
   APPLICATION ENTRY POINT

   FILE:
   src/main.jsx

   RESPONSIBILITY
   ---------------------------------------------------------
   • Mount React to the DOM.
   • Mount Redux <Provider> (App + SellerSessionWatcher
     consume useDispatch).
   • Mount <ModeratorProvider> and <SuperAdminProvider>
     so feature components can use `useModerator()` /
     `useSuperAdmin()` without wiring them per route.
   • Mount <BrowserRouter> — App.jsx assumes it is already
     mounted and only renders <Routes>.
   • Bootstrap the seller dashboard API client.
   • Hydrate seller + moderator + super-admin auth from
     storage.
   • Install the dev/prod error listeners and telemetry.
   • Render <App /> inside <RootErrorBoundary>.

   WHY BROWSERROUTER LIVES HERE
   ---------------------------------------------------------
   App.jsx is now pure (no router). Keeping the router in
   main.jsx:
     • Makes <App /> testable without a router.
     • Lets us inject the basename from Vite's BASE_URL.
     • Lets tests mount <App /> inside a <MemoryRouter>.

   ADMIN NOTE
   ---------------------------------------------------------
   The admin tree is mounted inside App.jsx via
   <AdminProviderGate>. No admin bootstrapping is required
   here — the gate handles /auth/me on its own.

   ✅ ADD IN THIS REVISION
   ---------------------------------------------------------
   • <ModeratorProvider> and <SuperAdminProvider> are now
     mounted around <App />. They are cheap (read-only until
     a token exists) and give every feature component a
     stable `useModerator()` / `useSuperAdmin()` hook.
   • hydrateModeratorAuth() and hydrateSuperAdminAuth() are
     dispatched alongside hydrateSellerAuth() so a hard
     page reload restores the correct state before the
     first render.
   • Optional `onAuthLost` callbacks redirect to the correct
     login page on session loss.
========================================================= */

import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { Provider as ReduxProvider } from "react-redux";

import App from "./App";
import store, { getSellerAuthToken } from "./redux/store";

import {
  hydrateSellerAuth,
  logout as logoutSellerAuth,
} from "./redux/seller/slices/sellerAuthSlice";

/* ✅ ADD — moderator + super-admin hydration */
import { hydrateModeratorAuth } from "./redux/moderator/slices/moderatorAuthSlice";
import { hydrateSuperAdminAuth } from "./redux/super_admin/slices/superAdminAuthSlice";

/* ✅ ADD — context providers */
import { ModeratorProvider } from "./contexts/moderator/ModeratorContext";
import { SuperAdminProvider } from "./contexts/super_admin/SuperAdminContext";

import {
  configureSellerDashboardApi,
} from "./api/seller/sellerDashboardApi";

import {
  clearStoredSellerToken,
  clearStoredSeller,
} from "./api/seller/sellerAuthApi";

import RootErrorBoundary from "./components/errors/RootErrorBoundary";
import { installErrorReporter } from "./lib/telemetry";

import "./index.css";

/* =========================================================
   ENVIRONMENT FLAGS
========================================================= */

function readImportMetaEnv() {
  try {
    if (
      typeof import.meta !== "undefined" &&
      import.meta &&
      import.meta.env
    ) {
      return import.meta.env;
    }
  } catch {
    /* import.meta not available — ignore */
  }
  return null;
}

const META_ENV = readImportMetaEnv();

const IS_DEV = (() => {
  if (META_ENV) {
    if (typeof META_ENV.DEV === "boolean") return META_ENV.DEV;
    if (typeof META_ENV.MODE === "string") {
      return META_ENV.MODE !== "production";
    }
    if (typeof META_ENV.PROD === "boolean") return !META_ENV.PROD;
  }
  if (
    typeof process !== "undefined" &&
    process &&
    process.env &&
    typeof process.env.NODE_ENV === "string"
  ) {
    return process.env.NODE_ENV !== "production";
  }
  return false;
})();

const API_BASE_URL = (() => {
  const raw =
    (META_ENV &&
      (META_ENV.VITE_API_BASE_URL || META_ENV.VITE_API_URL)) ||
    "";
  return String(raw || "").trim().replace(/\/+$/, "");
})();

/* Router basename — Vite injects BASE_URL. */
const ROUTER_BASENAME = (() => {
  if (!META_ENV) return undefined;
  if (typeof META_ENV.BASE_URL !== "string") return undefined;
  const base = META_ENV.BASE_URL;
  return base === "/" ? undefined : base.replace(/\/+$/, "");
})();

/* =========================================================
   STORAGE KEYS
========================================================= */

const CANONICAL_SELLER_STORAGE_KEYS = Object.freeze([
  "sjr_crownia_seller_token",
  "sjr_crownia_seller",
]);

const LEGACY_SELLER_STORAGE_KEYS = Object.freeze([
  "seller_jwt",
  "sellerToken",
  "seller_token",
  "sellerAuth",
  "sellerUser",
]);

/* Admin keys live in AdminContext.jsx — we do NOT wipe them
   from main.jsx. The admin gate owns its own lifecycle. */

/* =========================================================
   DOM READY HELPER
========================================================= */

function whenDomReady(callback) {
  if (typeof document === "undefined") {
    queueMicrotask(() => {
      try {
        callback();
      } catch (error) {
        // eslint-disable-next-line no-console
        console.error(
          "[SJR CROWNIA] Boot failed outside a DOM environment:",
          error
        );
      }
    });
    return;
  }

  if (
    document.readyState === "complete" ||
    document.readyState === "interactive"
  ) {
    queueMicrotask(callback);
    return;
  }

  document.addEventListener("DOMContentLoaded", callback, {
    once: true,
  });
}

/* =========================================================
   ROOT ELEMENT RESOLUTION
========================================================= */

function resolveRootElement() {
  const rootElement = document.getElementById("root");

  if (!rootElement) {
    throw new Error(
      'SJR CROWNIA: Root element #root was not found in the DOM. ' +
        'Verify that index.html contains <div id="root"></div>.'
    );
  }

  return rootElement;
}

/* =========================================================
   STORE VALIDATION
========================================================= */

function assertValidStore(candidate) {
  if (!candidate || typeof candidate !== "object") {
    throw new TypeError(
      "SJR CROWNIA: Redux store is not an object. " +
        "Check that src/redux/store.js default-exports the store."
    );
  }

  const required = ["getState", "dispatch", "subscribe"];

  for (const method of required) {
    if (typeof candidate[method] !== "function") {
      throw new TypeError(
        `SJR CROWNIA: Redux store is missing "${method}()". ` +
          "Did you accidentally export `{ store }` instead of `store`?"
      );
    }
  }

  try {
    const state = candidate.getState();
    if (!state || typeof state !== "object" || !("sellerAuth" in state)) {
      if (IS_DEV) {
        // eslint-disable-next-line no-console
        console.warn(
          "[SJR CROWNIA] Store has no `sellerAuth` slice. " +
            "Seller selectors will return undefined. " +
            "Register `sellerAuth: sellerAuthReducer` in redux/store.js."
        );
      }
    }
  } catch {
    /* ignore */
  }

  return candidate;
}

/* =========================================================
   APP VALIDATION
========================================================= */

function assertValidApp(candidate) {
  const isComponent =
    typeof candidate === "function" ||
    (candidate &&
      typeof candidate === "object" &&
      candidate.$$typeof);

  if (!isComponent) {
    throw new TypeError(
      "SJR CROWNIA: <App /> is not a valid React component. " +
        "Check that src/App.jsx default-exports the component."
    );
  }

  return candidate;
}

/* =========================================================
   STORAGE CLEANUP (SELLER ONLY)
========================================================= */

function wipeSellerStorage() {
  const storages = [];

  /* Only localStorage — admin tokens may live in
     sessionStorage and must not be wiped by a seller 401. */
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      storages.push(window.localStorage);
    }
  } catch {
    /* ignore */
  }

  for (const storage of storages) {
    for (const key of CANONICAL_SELLER_STORAGE_KEYS) {
      try {
        storage.removeItem(key);
      } catch {
        /* ignore */
      }
    }
    for (const key of LEGACY_SELLER_STORAGE_KEYS) {
      try {
        storage.removeItem(key);
      } catch {
        /* ignore */
      }
    }
  }

  try {
    clearStoredSellerToken();
    clearStoredSeller();
  } catch {
    /* ignore */
  }
}

/* =========================================================
   SELLER DASHBOARD API BOOTSTRAP
========================================================= */

const DASHBOARD_API_BOOTSTRAPPED_KEY =
  "__SJR_CROWNIA_DASHBOARD_API_BOOTSTRAPPED__";

function resolveTokenReader() {
  if (typeof getSellerAuthToken === "function") {
    return getSellerAuthToken;
  }

  return () => {
    try {
      const storages = [window.localStorage, window.sessionStorage];
      const keys = [
        ...CANONICAL_SELLER_STORAGE_KEYS,
        ...LEGACY_SELLER_STORAGE_KEYS,
      ];

      for (const storage of storages) {
        if (!storage) continue;
        for (const key of keys) {
          const value = storage.getItem(key);
          if (typeof value === "string" && value.trim()) {
            return value.trim();
          }
        }
      }
    } catch {
      /* ignore */
    }
    return null;
  };
}

function bootstrapSellerDashboardApi() {
  if (globalThis[DASHBOARD_API_BOOTSTRAPPED_KEY]) {
    if (IS_DEV) {
      // eslint-disable-next-line no-console
      console.info(
        "[SJR CROWNIA] sellerDashboardApi already bootstrapped; skipping."
      );
    }
    return;
  }

  configureSellerDashboardApi({
    baseUrl: API_BASE_URL || undefined,
    getToken: resolveTokenReader(),
    timeoutMs: 20000,
    retries: 2,
    onUnauthorized: (info) => {
      if (IS_DEV) {
        // eslint-disable-next-line no-console
        console.warn(
          "[SJR CROWNIA] 401 from seller dashboard:",
          info?.endpoint,
          info?.code
        );
      }

      /* Only act on seller 401s — ignore admin 401s that
         may bubble through a shared client. */
      const endpoint = String(info?.endpoint || "");
      if (endpoint.startsWith("/admin") || endpoint.startsWith("admin/")) {
        return;
      }

      wipeSellerStorage();

      try {
        store.dispatch(logoutSellerAuth());
      } catch {
        /* ignore */
      }

      /* Dispatch a session-expired event so <SellerSessionWatcher />
         can navigate without a full page reload. */
      try {
        if (
          typeof window !== "undefined" &&
          typeof window.dispatchEvent === "function"
        ) {
          window.dispatchEvent(
            new CustomEvent("sjr:seller-session-expired", {
              detail: {
                endpoint: info?.endpoint,
                code: info?.code || "SELLER_SESSION_EXPIRED",
              },
            })
          );
        }
      } catch {
        /* ignore */
      }

      /* Hard redirect as a last resort. */
      try {
        if (
          typeof window !== "undefined" &&
          !window.location.pathname.startsWith("/seller/login")
        ) {
          window.location.assign("/seller/login");
        }
      } catch {
        /* ignore */
      }
    },
  });

  globalThis[DASHBOARD_API_BOOTSTRAPPED_KEY] = true;

  if (IS_DEV) {
    // eslint-disable-next-line no-console
    console.info(
      "[SJR CROWNIA] sellerDashboardApi configured. baseUrl=",
      API_BASE_URL || "(auto-detected)"
    );
  }
}

/* =========================================================
   AUTH HYDRATION (SELLER + MODERATOR + SUPER-ADMIN)
========================================================= */

function hydrateSellerAuthSession() {
  try {
    store.dispatch(hydrateSellerAuth());
  } catch (error) {
    if (IS_DEV) {
      // eslint-disable-next-line no-console
      console.warn(
        "[SJR CROWNIA] hydrateSellerAuth failed:",
        error?.message || error
      );
    }
  }
}

/* ✅ ADD — moderator + super-admin hydrate */
function hydrateModeratorAuthSession() {
  try {
    store.dispatch(hydrateModeratorAuth());
  } catch (error) {
    if (IS_DEV) {
      // eslint-disable-next-line no-console
      console.warn(
        "[SJR CROWNIA] hydrateModeratorAuth failed:",
        error?.message || error
      );
    }
  }
}

function hydrateSuperAdminAuthSession() {
  try {
    store.dispatch(hydrateSuperAdminAuth());
  } catch (error) {
    if (IS_DEV) {
      // eslint-disable-next-line no-console
      console.warn(
        "[SJR CROWNIA] hydrateSuperAdminAuth failed:",
        error?.message || error
      );
    }
  }
}

/* =========================================================
   DEV-ONLY GLOBAL ERROR LISTENERS
========================================================= */

function installDevErrorListeners() {
  if (!IS_DEV || typeof window === "undefined") return;

  window.addEventListener("error", (event) => {
    // eslint-disable-next-line no-console
    console.error(
      "[SJR CROWNIA] Uncaught error:",
      event?.error || event?.message || event
    );
  });

  window.addEventListener("unhandledrejection", (event) => {
    const reason = event?.reason;

    if (
      reason &&
      (reason.name === "AbortError" ||
        reason.code === "REQUEST_ABORTED")
    ) {
      return;
    }

    // eslint-disable-next-line no-console
    console.error(
      "[SJR CROWNIA] Unhandled promise rejection:",
      reason || event
    );
  });
}

/* =========================================================
   ROOT CACHE (HMR-SAFE)
   ---------------------------------------------------------
   A WeakMap keyed by the container element survives HMR
   without leaking into window/globalThis, and it correctly
   forgets the root once the container is garbage-collected.
========================================================= */

const ROOT_CACHE = new WeakMap();

function getOrCreateRoot(container) {
  if (IS_DEV && ROOT_CACHE.has(container)) {
    return ROOT_CACHE.get(container);
  }

  const root = ReactDOM.createRoot(container);

  if (IS_DEV) {
    ROOT_CACHE.set(container, root);
  }

  return root;
}

/* =========================================================
   HTML ESCAPE
========================================================= */

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

/* =========================================================
   PROVIDER TREE
========================================================= */

function buildProviderTree({ withDevStrictMode = IS_DEV } = {}) {
  const inner = (
    <RootErrorBoundary>
      <ReduxProvider store={store}>
        <ModeratorProvider
          onAuthLost={() => {
            try {
              if (
                typeof window !== "undefined" &&
                !window.location.pathname.startsWith("/moderator/login")
              ) {
                window.location.assign("/moderator/login");
              }
            } catch {
              /* ignore */
            }
          }}
        >
          <SuperAdminProvider
            onAuthLost={() => {
              try {
                if (
                  typeof window !== "undefined" &&
                  !window.location.pathname.startsWith("/super-admin/login")
                ) {
                  window.location.assign("/super-admin/login");
                }
              } catch {
                /* ignore */
              }
            }}
          >
            <BrowserRouter basename={ROUTER_BASENAME}>
              <App />
            </BrowserRouter>
          </SuperAdminProvider>
        </ModeratorProvider>
      </ReduxProvider>
    </RootErrorBoundary>
  );

  return withDevStrictMode ? <React.StrictMode>{inner}</React.StrictMode> : inner;
}

/* =========================================================
   RENDER APPLICATION
========================================================= */

function renderApplication() {
  const rootElement = resolveRootElement();

  assertValidStore(store);
  assertValidApp(App);

  /* Install telemetry BEFORE the app renders so any render
     error is reported. */
  installErrorReporter();

  bootstrapSellerDashboardApi();

  /* Hydrate all three auth slices before the first render
     so a hard page reload lands the UI in the correct
     authenticated-or-not state. */
  hydrateSellerAuthSession();
  hydrateModeratorAuthSession();
  hydrateSuperAdminAuthSession();

  installDevErrorListeners();

  const root = getOrCreateRoot(rootElement);

  root.render(buildProviderTree());

  if (IS_DEV) {
    // eslint-disable-next-line no-console
    console.info(
      `[SJR CROWNIA] mounted. mode=development basename=${
        ROUTER_BASENAME || "/"
      } providers=[Redux, Moderator, SuperAdmin, Router]`
    );
  }
}

/* =========================================================
   GO
========================================================= */

whenDomReady(() => {
  try {
    renderApplication();
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error("[SJR CROWNIA] Fatal boot error:", error);

    const container =
      typeof document !== "undefined"
        ? document.getElementById("root")
        : null;

    if (container) {
      const detail = escapeHtml(
        (error && (error.stack || error.message)) || String(error)
      );

      container.innerHTML = `
        <div style="font-family:system-ui,sans-serif;padding:2rem;color:#7f1d1d;max-width:720px;margin:0 auto;">
          <h1 style="margin:0 0 .5rem;font-size:1.25rem;">SJR Crownia failed to boot</h1>
          <p style="color:#4b5563;margin:0 0 1rem;">
            Check the browser console for the full stack trace.
          </p>
          <pre style="white-space:pre-wrap;font-size:.85rem;color:#111;background:#f9fafb;border:1px solid #e5e7eb;border-radius:6px;padding:1rem;overflow-x:auto;">${detail}</pre>
        </div>
      `;
    }
  }
});