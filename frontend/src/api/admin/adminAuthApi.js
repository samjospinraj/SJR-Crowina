"use strict";

/* =========================================================
   SJR CROWNIA
   ADMIN AUTH API — FRONTEND FACADE

   FILE:
   src/api/admin/adminAuthApi.js

   RESPONSIBILITY
   ---------------------------------------------------------
   • Wraps `adminApiClient.auth.*` for:
       POST /auth/login
       POST /auth/refresh
       POST /auth/logout
       GET  /auth/me
   • Persists tokens + profile via `tokenStorage`.
   • Exposes `onAuthLost(listener)` for components.

   CHANGES IN THIS REVISION
   ---------------------------------------------------------
   • refresh(): the client expects `{ refreshToken }` (an object).
     The old code passed the bare token string, which the client
     silently turned into an EMPTY body — refresh could never work.
   • me() / login() / refresh() / logout() accept `{ signal }` and
     forward it (the thunks pass one; it used to be dropped).
   • The window listener is registered ONCE (guarded on `window`),
     so Vite HMR doesn't stack duplicate "session expired" handlers.
   • Imports point at src/redux/store/admin/ — the single canonical
     home of adminApiClient.js and tokenStorage.js.
========================================================= */

import adminApiClient, {
    SESSION_EXPIRED_EVENT,
} from "../../redux/admin/store/adminApiClient";

import tokenStorage from "../../redux/admin/store/tokenStorage";

/* =========================================================
   INTERNAL — listener registry that survives HMR
========================================================= */

const GLOBAL_KEY = "__SJR_ADMIN_AUTH_LOST__";

function getRegistry() {
    if (typeof window === "undefined") {
        return { listeners: new Set(), bridged: false };
    }
    if (!window[GLOBAL_KEY]) {
        window[GLOBAL_KEY] = { listeners: new Set(), bridged: false };
    }
    return window[GLOBAL_KEY];
}

const registry = getRegistry();

function notifyAuthLost(detail) {
    for (const fn of registry.listeners) {
        try {
            fn(detail);
        } catch {
            /* ignore listener errors */
        }
    }
}

/* Bridge the transport's window event into our listener set ONCE. */
if (typeof window !== "undefined" && !registry.bridged) {
    registry.bridged = true;
    window.addEventListener(SESSION_EXPIRED_EVENT, (event) => {
        notifyAuthLost(event?.detail || {});
    });
}

/* =========================================================
   PUBLIC API
========================================================= */

const authApi = {
    /* ---------------------------------------------------
       LOGIN
    --------------------------------------------------- */

    async login(credentials, options = {}) {
        const data = await adminApiClient.auth.login(credentials, options);

        const accessToken = data?.accessToken || data?.token;
        const refreshToken = data?.refreshToken;
        const admin = data?.admin || data?.user || null;

        tokenStorage.setSession({ accessToken, refreshToken, admin });

        return data;
    },

    /* ---------------------------------------------------
       REFRESH
    --------------------------------------------------- */

    async refresh(options = {}) {
        const stored = tokenStorage.getRefreshToken();

        /* The client wants an OBJECT payload. Passing `undefined`
           makes it read the stored token itself; here we pass it
           explicitly so the behaviour is obvious. */
        const data = await adminApiClient.auth.refresh(
            stored ? { refreshToken: stored } : undefined,
            options
        );

        const accessToken = data?.accessToken || data?.token;
        const nextRefresh = data?.refreshToken;
        const admin = data?.admin || data?.user || tokenStorage.getAdmin();

        tokenStorage.setSession({
            accessToken,
            refreshToken: nextRefresh,
            admin,
        });

        return data;
    },

    /* ---------------------------------------------------
       LOGOUT — local session is ALWAYS cleared
    --------------------------------------------------- */

    async logout(options = {}) {
        try {
            await adminApiClient.auth.logout(options);
        } finally {
            tokenStorage.clear();
        }
    },

    /* ---------------------------------------------------
       ME
    --------------------------------------------------- */

    async me(options = {}) {
        const data = await adminApiClient.auth.me(options);
        const admin = data?.admin || data?.user || data || null;
        if (admin) tokenStorage.setAdmin(admin);
        return admin;
    },

    /* ---------------------------------------------------
       SESSION HELPERS
    --------------------------------------------------- */

    isAuthenticated() {
        return Boolean(tokenStorage.getAccessToken());
    },

    getCurrentAdmin() {
        return tokenStorage.getAdmin();
    },

    clearTokens() {
        tokenStorage.clear();
    },

    /* ---------------------------------------------------
       AUTH-LOST SUBSCRIPTION
    --------------------------------------------------- */

    onAuthLost(listener) {
        if (typeof listener !== "function") return () => {};
        registry.listeners.add(listener);
        return () => registry.listeners.delete(listener);
    },
};

/* =========================================================
   BUNDLE + EXPORTS
========================================================= */

const adminAuthApi = {
    auth: authApi,
    login: authApi.login.bind(authApi),
    refresh: authApi.refresh.bind(authApi),
    logout: authApi.logout.bind(authApi),
    me: authApi.me.bind(authApi),
    isAuthenticated: authApi.isAuthenticated.bind(authApi),
    getCurrentAdmin: authApi.getCurrentAdmin.bind(authApi),
    clearTokens: authApi.clearTokens.bind(authApi),
    onAuthLost: authApi.onAuthLost.bind(authApi),
    tokenStorage,
};

export { authApi, tokenStorage };
export default adminAuthApi;