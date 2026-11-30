"use strict";

/* =========================================================
   SJR CROWNIA
   ADMIN AUTH THUNKS

   FILE:
   src/redux/store/admin/adminAuthThunks.js

   MODULE SYSTEM
   ---------------------------------------------------------
   ESM ONLY.
========================================================= */

import { createAsyncThunk } from "@reduxjs/toolkit";
import adminAuthApi, { authApi } from "../../../api/admin/adminAuthApi";

/* =========================================================
   LOGIN
========================================================= */

export const loginAdmin = createAsyncThunk(
    "adminAuth/login",
    async (credentials, { rejectWithValue }) => {
        try {
            const data = await adminAuthApi.login(credentials);
            return {
                accessToken: data?.accessToken || data?.token || null,
                refreshToken: data?.refreshToken || null,
                admin: data?.admin || data?.user || null,
            };
        } catch (err) {
            if (err?.name === "AbortError") throw err;
            return rejectWithValue({
                code: err?.code || "ADMIN_LOGIN_FAILED",
                message: err?.message || "Sign-in failed.",
                status: err?.status || 0,
            });
        }
    }
);

/* =========================================================
   REFRESH
========================================================= */

export const refreshAdminSession = createAsyncThunk(
    "adminAuth/refresh",
    async (_ignored, { rejectWithValue }) => {
        try {
            const data = await adminAuthApi.refresh();
            return {
                accessToken: data?.accessToken || data?.token || null,
                refreshToken: data?.refreshToken || null,
            };
        } catch (err) {
            if (err?.name === "AbortError") throw err;
            return rejectWithValue({
                code: err?.code || "ADMIN_REFRESH_FAILED",
                message: err?.message || "Refresh failed.",
                status: err?.status || 0,
            });
        }
    }
);

/* =========================================================
   LOGOUT
   ---------------------------------------------------------
   `authApi.logout()` always clears `tokenStorage` in a
   `finally` block, so local state is safe even if the
   network call fails.
========================================================= */

export const logoutAdmin = createAsyncThunk(
    "adminAuth/logout",
    async (_ignored, { rejectWithValue }) => {
        try {
            await adminAuthApi.logout();
            return true;
        } catch (err) {
            /* Local session is already cleared by authApi.logout. */
            if (err?.name === "AbortError") throw err;
            return rejectWithValue({
                code: err?.code || "ADMIN_LOGOUT_FAILED",
                message: err?.message || "Logout failed.",
                status: err?.status || 0,
            });
        }
    }
);

/* =========================================================
   ME
========================================================= */

export const fetchCurrentAdmin = createAsyncThunk(
    "adminAuth/me",
    async (_ignored, { rejectWithValue, signal }) => {
        try {
            return await authApi.me({ signal });
        } catch (err) {
            if (err?.name === "AbortError") throw err;
            return rejectWithValue({
                code: err?.code || "ADMIN_ME_FAILED",
                message: err?.message || "Failed to load admin profile.",
                status: err?.status || 0,
            });
        }
    }
);