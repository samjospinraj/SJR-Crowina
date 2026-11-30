"use strict";

/* =========================================================
   SJR CROWNIA
   ADMIN API — UNIFIED FRONTEND SURFACE

   FILE:
   src/api/admin/adminApi.js
========================================================= */

import adminApiClient, {
    AdminApiError,
    SESSION_EXPIRED_EVENT,
} from "../../redux/admin/store/adminApiClient.js";

import tokenStorage from "../../redux/stores/admin/tokenStorage.js";

import adminAuthApi, { authApi } from "./adminAuthApi.js";
import adminSellerApi, { sellerApi } from "./adminSellerApi.js";
import adminProductApi, { productApi } from "./adminProductApi.js";
import adminCategoryApi, { categoryApi } from "./adminCategoryApi.js";
import adminDashboardApi, {
    dashboardApi,
    auditLogsApi,
} from "./adminDashboardApi.js";

import {
    cleanQuery,
    normalizeList,
    buildReasonBody,
} from "./adminApiUtils.js";

/* =========================================================
   UNIFIED FACADE
========================================================= */

const adminApi = {
    /* ---------- transport escape hatch ---------- */
    request: adminApiClient.request,
    BASE_URL: adminApiClient.BASE_URL,
    AdminApiError,
    SESSION_EXPIRED_EVENT,

    /* ---------- domain groups ---------- */
    auth: authApi,
    sellers: sellerApi,
    products: productApi,
    categories: categoryApi,
    dashboard: {
        ...dashboardApi,
        auditLogs: auditLogsApi,
    },

    /* ---------- session helpers (no network) ---------- */
    isAuthenticated() {
        return Boolean(tokenStorage.getAccessToken());
    },
    getCurrentAdmin() {
        return tokenStorage.getAdmin();
    },
    clearTokens() {
        tokenStorage.clear();
    },
    onAuthLost(listener) {
        return authApi.onAuthLost(listener);
    },

    /* ---------- utilities ---------- */
    normalizeList,
    cleanQuery,
    buildReasonBody,
};

/* =========================================================
   EXPORTS
========================================================= */

export {
    adminApi,
    authApi,
    sellerApi,
    productApi,
    categoryApi,
    dashboardApi,
    auditLogsApi,
    normalizeList,
    cleanQuery,
    buildReasonBody,
    tokenStorage,
    AdminApiError,
    SESSION_EXPIRED_EVENT,
};

export default adminApi;