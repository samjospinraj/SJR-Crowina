"use strict";

/* =========================================================
   SJR CROWNIA
   ADMIN DASHBOARD THUNKS

   FILE:
   src/redux/store/admin/adminDashboardThunks.js

   MODULE SYSTEM
   ---------------------------------------------------------
   ESM ONLY.
========================================================= */

import { createAsyncThunk } from "@reduxjs/toolkit";
import adminDashboardApi from "../../../api/admin/adminDashboardApi";

/* =========================================================
   SUMMARY
========================================================= */

export const fetchDashboardSummary = createAsyncThunk(
    "adminDashboard/fetchSummary",
    async (query, { rejectWithValue, signal }) => {
        try {
            return await adminDashboardApi.summary(query, { signal });
        } catch (err) {
            if (err?.name === "AbortError") throw err;
            return rejectWithValue({
                code: err?.code || "ADMIN_DASHBOARD_SUMMARY_FAILED",
                message: err?.message || "Failed to load dashboard summary.",
                status: err?.status || 0,
            });
        }
    }
);

/* =========================================================
   AUDIT LOGS
========================================================= */

export const fetchAuditLogs = createAsyncThunk(
    "adminDashboard/fetchAuditLogs",
    async ({ query, options } = {}, { rejectWithValue, signal }) => {
        try {
            return await adminDashboardApi.listAuditLogs(query, {
                ...(options || {}),
                signal,
            });
        } catch (err) {
            if (err?.name === "AbortError") throw err;
            return rejectWithValue({
                code: err?.code || "ADMIN_AUDIT_LOGS_FAILED",
                message: err?.message || "Failed to load audit logs.",
                status: err?.status || 0,
            });
        }
    }
);

/* =========================================================
   EVERYTHING (fan-out)
========================================================= */

export const fetchAdminDashboardEverything = createAsyncThunk(
    "adminDashboard/fetchEverything",
    async ({ params = {}, force = false } = {}, { dispatch }) => {
        const { dateRange } = params;

        const summaryQuery = dateRange ? { dateRange } : undefined;

        const tasks = [
            dispatch(fetchDashboardSummary(summaryQuery))
                .unwrap()
                .then(() => ({ ok: true }))
                .catch((error) => {
                    if (error?.name === "AbortError") throw error;
                    return { ok: false, error };
                }),

            dispatch(
                fetchAuditLogs({
                    query: { page: 1, limit: 50 },
                    options: { force },
                })
            )
                .unwrap()
                .then(() => ({ ok: true }))
                .catch((error) => {
                    if (error?.name === "AbortError") throw error;
                    return { ok: false, error };
                }),
        ];

        const [summary, auditLogs] = await Promise.all(tasks);

        return { summary, auditLogs };
    }
);