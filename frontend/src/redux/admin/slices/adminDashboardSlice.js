"use strict";

/* =========================================================
   SJR CROWNIA
   ADMIN DASHBOARD SLICE

   FILE:
   src/redux/admin/slices/adminDashboardSlice.js

   MODULE SYSTEM
   ---------------------------------------------------------
   ESM ONLY.
========================================================= */

import { createSlice, createSelector } from "@reduxjs/toolkit";
import {
    fetchDashboardSummary,
    fetchAuditLogs,
    fetchAdminDashboardEverything,
} from "../../admin/store/adminDashboardThunks";

const initialState = {
    summary: null,
    summaryStatus: "idle",       // idle | loading | succeeded | failed
    summaryError: null,
    summaryRequestId: null,

    auditLogs: [],
    auditLogsMeta: {},
    auditLogsStatus: "idle",
    auditLogsError: null,
    auditLogsRequestId: null,

    everythingStatus: "idle",
    everythingError: null,
    everythingReport: null,
    everythingRequestId: null,
};

const isAborted = (action) =>
    Boolean(action.meta?.aborted) || action.error?.name === "AbortError";

/* ---------------------------------------------------------
   Generic section handlers. A result only applies if its
   requestId is still the current one — this prevents stale
   or aborted requests (and post-reset results) from
   clobbering fresh state.
--------------------------------------------------------- */

const sectionHandlers = (builder, thunk, keys, onFulfilled) => {
    const { status, error, requestId, data } = keys;

    builder
        .addCase(thunk.pending, (state, action) => {
            state[status] = "loading";
            state[error] = null;
            state[requestId] = action.meta.requestId;
        })
        .addCase(thunk.fulfilled, (state, action) => {
            if (state[requestId] !== action.meta.requestId) return;
            state[status] = "succeeded";
            onFulfilled(state, action);
        })
        .addCase(thunk.rejected, (state, action) => {
            if (state[requestId] !== action.meta.requestId) return;
            if (isAborted(action)) {
                state[status] = data && state[data] ? "succeeded" : "idle";
                return;
            }
            state[status] = "failed";
            state[error] = action.payload || {
                message: action.error?.message || "Failed.",
            };
        });
};

const adminDashboardSlice = createSlice({
    name: "adminDashboard",
    initialState,
    reducers: {
        clearSummary(state) {
            state.summary = null;
            state.summaryStatus = "idle";
            state.summaryError = null;
            state.summaryRequestId = null;
        },
        clearAuditLogs(state) {
            state.auditLogs = [];
            state.auditLogsMeta = {};
            state.auditLogsStatus = "idle";
            state.auditLogsError = null;
            state.auditLogsRequestId = null;
        },
        clearDashboardError(state) {
            state.summaryError = null;
            state.auditLogsError = null;
            state.everythingError = null;
            if (state.summaryStatus === "failed") state.summaryStatus = "idle";
            if (state.auditLogsStatus === "failed") state.auditLogsStatus = "idle";
        },
        /* Full reset — used on unmount so admin A's data never
           leaks into admin B's session. */
        resetAdminDashboard() {
            return initialState;
        },
    },
    extraReducers: (builder) => {
        sectionHandlers(
            builder,
            fetchDashboardSummary,
            {
                status: "summaryStatus",
                error: "summaryError",
                requestId: "summaryRequestId",
                data: "summary",
            },
            (state, action) => {
                state.summary = action.payload;
            }
        );

        sectionHandlers(
            builder,
            fetchAuditLogs,
            {
                status: "auditLogsStatus",
                error: "auditLogsError",
                requestId: "auditLogsRequestId",
                data: null,
            },
            (state, action) => {
                state.auditLogs = action.payload.items;
                state.auditLogsMeta = action.payload.meta;
            }
        );

        builder
            .addCase(fetchAdminDashboardEverything.pending, (state, action) => {
                state.everythingStatus = "loading";
                state.everythingError = null;
                state.everythingRequestId = action.meta.requestId;
            })
            .addCase(
                fetchAdminDashboardEverything.fulfilled,
                (state, action) => {
                    if (state.everythingRequestId !== action.meta.requestId)
                        return;
                    state.everythingStatus = "succeeded";
                    state.everythingReport = action.payload || null;

                    const failed = Object.entries(action.payload || {}).find(
                        ([, r]) => r && r.ok === false
                    );
                    state.everythingError = failed ? failed[1].error : null;
                }
            )
            .addCase(
                fetchAdminDashboardEverything.rejected,
                (state, action) => {
                    if (state.everythingRequestId !== action.meta.requestId)
                        return;
                    if (isAborted(action)) {
                        state.everythingStatus = "idle";
                        return;
                    }
                    state.everythingStatus = "failed";
                    state.everythingError =
                        action.payload || { message: "Failed." };
                }
            );
    },
});

/* =========================================================
   ACTIONS
========================================================= */

export const {
    clearSummary,
    clearAuditLogs,
    clearDashboardError,
    resetAdminDashboard,
} = adminDashboardSlice.actions;

/* Re-export thunks so existing imports keep working. */
export {
    fetchAdminDashboardEverything,
    fetchDashboardSummary,
    fetchAuditLogs,
};

/* =========================================================
   SELECTORS  (root key: state.adminDashboard)
========================================================= */

const root = (s) => s.adminDashboard || initialState;

export const selectDashboardSummary = (s) => root(s).summary;
export const selectAuditLogs = (s) => root(s).auditLogs;
export const selectAuditLogsMeta = (s) => root(s).auditLogsMeta;

export const selectSummaryStatus = (s) => root(s).summaryStatus;
export const selectAuditLogsStatus = (s) => root(s).auditLogsStatus;
export const selectEverythingStatus = (s) => root(s).everythingStatus;

export const selectSummaryError = (s) => root(s).summaryError;
export const selectAuditLogsError = (s) => root(s).auditLogsError;
export const selectEverythingError = (s) => root(s).everythingError;

export const selectEverythingReport = (s) => root(s).everythingReport;

export const selectAnyDashboardLoading = (s) => {
    const r = root(s);
    return (
        r.summaryStatus === "loading" ||
        r.auditLogsStatus === "loading" ||
        r.everythingStatus === "loading"
    );
};

export const selectEverythingLoading = (s) =>
    root(s).everythingStatus === "loading";

/* createSelector → stable references, no needless re-renders */
export const selectFirstDashboardError = createSelector(
    [selectEverythingError, selectSummaryError, selectAuditLogsError],
    (everythingError, summaryError, auditLogsError) => {
        if (everythingError)
            return { section: "everything", error: everythingError };
        if (summaryError) return { section: "summary", error: summaryError };
        if (auditLogsError)
            return { section: "auditLogs", error: auditLogsError };
        return null;
    }
);

export const selectDashboardStatus = createSelector(
    [selectSummaryStatus, selectAuditLogsStatus],
    (summaryStatus, auditLogsStatus) => ({
        loadedCount: [summaryStatus, auditLogsStatus].filter(
            (s) => s === "succeeded"
        ).length,
        totalCount: 2,
    })
);

export { adminDashboardSlice };
export default adminDashboardSlice.reducer;