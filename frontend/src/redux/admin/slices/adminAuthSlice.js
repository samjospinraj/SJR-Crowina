"use strict";

/* =========================================================
   SJR CROWNIA
   ADMIN AUTH SLICE

   FILE:
   src/redux/admin/slices/adminAuthSlice.js

   MODULE SYSTEM
   ---------------------------------------------------------
   ESM ONLY.

   ✅ FIXES IN THIS REVISION
   ---------------------------------------------------------
   • ADDED a `logout` reducer action so `src/redux/store.js`
     can do:
        import { logout as adminLogoutAction }
          from "./admin/slices/adminAuthSlice";
     Without it, the static named import fails at module-
     parse time and the whole app crashes with:
        SyntaxError: The requested module
        '.../adminAuthSlice.js' does not provide an export
        named 'logout'

   • ADDED a `reset` reducer action so admin code can fully
     reset the slice without dispatching a thunk.

   • ALL existing action creators (tokensChanged,
     sessionExpired, clearAuthError, clearMeError) unchanged.
========================================================= */

import { createSlice } from "@reduxjs/toolkit";
import tokenStorage from "../../admin/store/tokenStorage";
import {
    loginAdmin,
    refreshAdminSession,
    logoutAdmin,
    fetchCurrentAdmin,
} from "../../admin/store/adminAuthThunks";

/* =========================================================
   INITIAL STATE
   ---------------------------------------------------------
   Boots from tokenStorage so a page reload doesn't lose
   the session. Storage reads are guarded so SSR / private
   mode never throws.
========================================================= */

function buildInitialState() {
    let accessToken = null;
    let refreshToken = null;
    let admin = null;

    try {
        accessToken = tokenStorage.getAccessToken();
        refreshToken = tokenStorage.getRefreshToken();
        admin = tokenStorage.getAdmin();
    } catch {
        /* storage unavailable — fall through to anonymous */
    }

    return {
        accessToken: accessToken || null,
        refreshToken: refreshToken || null,
        admin: admin || null,
        isAuthenticated: Boolean(accessToken),

        status: "idle",        // idle | loading | succeeded | failed
        error: null,

        meStatus: "idle",
        meError: null,
    };
}

const adminAuthSlice = createSlice({
    name: "adminAuth",
    initialState: buildInitialState(),
    reducers: {
        /**
         * Mirror `tokenStorage` mutations into Redux.
         * Called by the store bridge (or manually after
         * login / refresh / logout).
         */
        tokensChanged(state, action) {
            const { type, value } = action.payload || {};
            switch (type) {
                case "accessToken":
                    state.accessToken = value || null;
                    state.isAuthenticated = Boolean(value);
                    break;
                case "refreshToken":
                    state.refreshToken = value || null;
                    break;
                case "admin":
                    state.admin = value || null;
                    break;
                case "clear":
                    state.accessToken = null;
                    state.refreshToken = null;
                    state.admin = null;
                    state.isAuthenticated = false;
                    break;
                default:
                    break;
            }
        },

        /**
         * ✅ NEW — plain synchronous logout.
         *
         * Called by:
         *   • src/redux/store.js → clearAdminAuth()
         *   • <AdminSessionWatcher /> on hard 401s
         *   • Any admin code that wants to force a local wipe
         *     without round-tripping to the server.
         *
         * For a server-acknowledged logout, dispatch
         * `logoutAdmin` (thunk) instead.
         */
        logout(state) {
            state.accessToken = null;
            state.refreshToken = null;
            state.admin = null;
            state.isAuthenticated = false;
            state.status = "idle";
            state.error = null;
            state.meStatus = "idle";
            state.meError = null;
        },

        /**
         * ✅ NEW — full slice reset. Same as `logout` but
         * also clears the status flags. Useful on
         * "switch admin account" flows.
         */
        reset(state) {
            return buildInitialState();
        },

        /**
         * Called by <AdminSessionWatcher /> when the
         * `sjr:admin-session-expired` event fires.
         *
         * Accepts either:
         *   sessionExpired({ reason: "..." })
         *   sessionExpired("...")
         */
        sessionExpired(state, action) {
            state.accessToken = null;
            state.refreshToken = null;
            state.admin = null;
            state.isAuthenticated = false;
            state.status = "failed";

            const p = action.payload;
            state.error =
                (typeof p === "string" && p) ||
                (p && typeof p === "object" && p.reason) ||
                "Session expired.";
        },

        clearAuthError(state) {
            state.error = null;
            state.status = "idle";
        },

        clearMeError(state) {
            state.meError = null;
            state.meStatus = "idle";
        },
    },
    extraReducers: (builder) => {
        builder
            /* ----------------- LOGIN ----------------- */
            .addCase(loginAdmin.pending, (state) => {
                state.status = "loading";
                state.error = null;
            })
            .addCase(loginAdmin.fulfilled, (state, action) => {
                state.status = "succeeded";
                state.accessToken = action.payload.accessToken || null;
                state.refreshToken = action.payload.refreshToken || null;
                state.admin = action.payload.admin || null;
                state.isAuthenticated = Boolean(action.payload.accessToken);
            })
            .addCase(loginAdmin.rejected, (state, action) => {
                state.status = "failed";
                state.error = action.payload || { message: "Sign-in failed." };
                state.accessToken = null;
                state.refreshToken = null;
                state.admin = null;
                state.isAuthenticated = false;
            })

            /* ---------------- REFRESH ---------------- */
            .addCase(refreshAdminSession.pending, (state) => {
                state.status = "loading";
                state.error = null;
            })
            .addCase(refreshAdminSession.fulfilled, (state, action) => {
                state.status = "succeeded";
                state.accessToken =
                    action.payload.accessToken || state.accessToken;
                state.refreshToken =
                    action.payload.refreshToken || state.refreshToken;
                state.isAuthenticated = Boolean(state.accessToken);
            })
            .addCase(refreshAdminSession.rejected, (state, action) => {
                state.status = "failed";
                state.error = action.payload || { message: "Refresh failed." };
            })

            /* ---------------- LOGOUT ----------------- */
            .addCase(logoutAdmin.pending, (state) => {
                state.status = "loading";
            })
            .addCase(logoutAdmin.fulfilled, (state) => {
                state.status = "idle";
                state.accessToken = null;
                state.refreshToken = null;
                state.admin = null;
                state.isAuthenticated = false;
                state.error = null;
            })
            .addCase(logoutAdmin.rejected, (state) => {
                /* Local state is already cleared by authApi.logout. */
                state.status = "idle";
                state.accessToken = null;
                state.refreshToken = null;
                state.admin = null;
                state.isAuthenticated = false;
            })

            /* ------------------ ME ------------------- */
            .addCase(fetchCurrentAdmin.pending, (state) => {
                state.meStatus = "loading";
                state.meError = null;
            })
            .addCase(fetchCurrentAdmin.fulfilled, (state, action) => {
                state.meStatus = "succeeded";
                state.admin = action.payload || null;
            })
            .addCase(fetchCurrentAdmin.rejected, (state, action) => {
                if (action.meta?.aborted) return;
                state.meStatus = "failed";
                state.meError = action.payload || { message: "Failed." };
            });
    },
});

/* =========================================================
   ACTIONS
   ---------------------------------------------------------
   ✅ `logout` and `reset` are now exported. `logout` is the
      exact named export that src/redux/store.js expects.
========================================================= */

export const {
    tokensChanged,
    sessionExpired,
    logout,          /* ✅ now exists */
    reset,           /* ✅ new */
    clearAuthError,
    clearMeError,
} = adminAuthSlice.actions;

/* =========================================================
   SELECTORS
========================================================= */

export const selectAdminAuth = (s) => s.adminAuth;

export const selectIsAuthenticated = (s) =>
    Boolean(s.adminAuth && s.adminAuth.isAuthenticated);

export const selectAdminIsAuthenticated = selectIsAuthenticated;

export const selectCurrentAdmin = (s) =>
    s.adminAuth ? s.adminAuth.admin : null;

export const selectAdminUser = selectCurrentAdmin;

export const selectAuthStatus = (s) =>
    s.adminAuth ? s.adminAuth.status : "idle";

export const selectAuthError = (s) =>
    s.adminAuth ? s.adminAuth.error : null;

export const selectAccessToken = (s) =>
    s.adminAuth ? s.adminAuth.accessToken : null;

export const selectRefreshToken = (s) =>
    s.adminAuth ? s.adminAuth.refreshToken : null;

/**
 * Extracts the effective role list from the admin object.
 * Handles `roles: []`, `role: "super_admin"`, and a missing
 * admin object.
 */
export const selectAdminRoles = (s) => {
    const admin = s.adminAuth?.admin;
    if (!admin) return [];
    if (Array.isArray(admin.roles)) return admin.roles;
    if (typeof admin.role === "string") return [admin.role];
    return [];
};

export const selectIsSuperAdmin = (s) =>
    selectAdminRoles(s).includes("super_admin");

/* =========================================================
   EXPORTS
========================================================= */

export { adminAuthSlice };
export default adminAuthSlice.reducer;