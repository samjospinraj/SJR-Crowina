"use strict";

/* =========================================================
   SJR CROWNIA
   ADMIN PRODUCT SLICE

   FILE:
   src/redux/admin/slices/adminProductSlice.js

   MODULE SYSTEM
   ---------------------------------------------------------
   ESM ONLY.

   FIXES IN THIS REVISION
   ---------------------------------------------------------
   • Thunks import from ../../store/admin/ (the slice lives in
     src/redux/admin/slices/, which is where store.js imports it).
   • An aborted request no longer leaves `listStatus` stuck on
     "loading".
   • Stale responses are ignored via requestId guards.
   • List payloads are read defensively, so a shape change in the
     API facade can't crash the reducer.
   • Id comparisons are string-safe ("3" vs 3).
========================================================= */

import { createSlice, createSelector } from "@reduxjs/toolkit";
import {
    fetchProducts,
    fetchProduct,
    approveProduct,
    rejectProduct,
    featureProduct,
    unfeatureProduct,
    deleteProduct,
} from "../../admin/store/adminProductThunks";

/* =========================================================
   HELPERS
========================================================= */

const sameId = (a, b) =>
    a !== undefined && a !== null && b !== undefined && b !== null &&
    String(a) === String(b);

function listOf(payload) {
    if (Array.isArray(payload)) return payload;
    if (Array.isArray(payload?.items)) return payload.items;
    if (Array.isArray(payload?.results)) return payload.results;
    if (Array.isArray(payload?.rows)) return payload.rows;
    return [];
}

function metaOf(payload) {
    if (payload?.meta && typeof payload.meta === "object") return payload.meta;
    if (payload && typeof payload === "object" && !Array.isArray(payload)) {
        const meta = {};
        for (const k of ["total", "page", "limit", "pages"]) {
            if (payload[k] !== undefined) meta[k] = payload[k];
        }
        return meta;
    }
    return {};
}

const oneOf = (payload) => payload?.product ?? payload ?? null;

/* =========================================================
   STATE
========================================================= */

function makeInitialState() {
    return {
        items: [],
        meta: {},
        listStatus: "idle",      // idle | loading | succeeded | failed
        listError: null,
        listRequestId: null,

        current: null,
        currentStatus: "idle",
        currentError: null,
        currentRequestId: null,

        mutationStatus: "idle",
        mutationError: null,
        lastMutation: null,      // { type, id, at }
    };
}

const initialState = makeInitialState();

/* =========================================================
   LOCAL PATCHER
========================================================= */

function patchItem(state, id, patch) {
    if (id === undefined || id === null) return;
    state.items = state.items.map((it) =>
        sameId(it.id, id) ? { ...it, ...patch } : it
    );
    if (state.current && sameId(state.current.id, id)) {
        state.current = { ...state.current, ...patch };
    }
}

const adminProductSlice = createSlice({
    name: "adminProducts",
    initialState,
    reducers: {
        clearListError(state) {
            state.listError = null;
            if (state.listStatus === "failed") state.listStatus = "idle";
        },
        clearMutationError(state) {
            state.mutationError = null;
            if (state.mutationStatus === "failed") state.mutationStatus = "idle";
        },
        clearCurrent(state) {
            state.current = null;
            state.currentStatus = "idle";
            state.currentError = null;
            state.currentRequestId = null;
        },
        resetProducts() {
            return makeInitialState();
        },
    },
    extraReducers: (builder) => {
        builder
            /* ----------------- LIST ----------------- */
            .addCase(fetchProducts.pending, (state, action) => {
                state.listStatus = "loading";
                state.listError = null;
                state.listRequestId = action.meta.requestId;
            })
            .addCase(fetchProducts.fulfilled, (state, action) => {
                if (state.listRequestId !== action.meta.requestId) return;
                state.listStatus = "succeeded";
                state.items = listOf(action.payload);
                state.meta = metaOf(action.payload);
            })
            .addCase(fetchProducts.rejected, (state, action) => {
                if (state.listRequestId !== action.meta.requestId) return;
                if (action.meta?.aborted) {
                    state.listStatus = state.items.length ? "succeeded" : "idle";
                    return;
                }
                state.listStatus = "failed";
                state.listError = action.payload || {
                    message: action.error?.message || "Failed.",
                };
            })

            /* ----------------- GET ONE --------------- */
            .addCase(fetchProduct.pending, (state, action) => {
                state.currentStatus = "loading";
                state.currentError = null;
                state.currentRequestId = action.meta.requestId;
            })
            .addCase(fetchProduct.fulfilled, (state, action) => {
                if (state.currentRequestId !== action.meta.requestId) return;
                state.currentStatus = "succeeded";
                state.current = oneOf(action.payload);
            })
            .addCase(fetchProduct.rejected, (state, action) => {
                if (state.currentRequestId !== action.meta.requestId) return;
                if (action.meta?.aborted) {
                    state.currentStatus = state.current ? "succeeded" : "idle";
                    return;
                }
                state.currentStatus = "failed";
                state.currentError = action.payload || {
                    message: action.error?.message || "Failed.",
                };
            })

            /* ----------------- APPROVE --------------- */
            .addCase(approveProduct.pending, (state) => {
                state.mutationStatus = "loading";
                state.mutationError = null;
            })
            .addCase(approveProduct.fulfilled, (state, action) => {
                state.mutationStatus = "succeeded";
                state.lastMutation = {
                    type: "approve",
                    id: action.payload.id,
                    at: Date.now(),
                };
                patchItem(state, action.payload.id, {
                    status: "approved",
                    rejectionReason: null,
                    rejection_reason: null,
                });
            })
            .addCase(approveProduct.rejected, (state, action) => {
                state.mutationStatus = "failed";
                state.mutationError = action.payload || { message: "Failed." };
            })

            /* ----------------- REJECT ---------------- */
            .addCase(rejectProduct.pending, (state) => {
                state.mutationStatus = "loading";
                state.mutationError = null;
            })
            .addCase(rejectProduct.fulfilled, (state, action) => {
                state.mutationStatus = "succeeded";
                state.lastMutation = {
                    type: "reject",
                    id: action.payload.id,
                    at: Date.now(),
                };
                const reason = action.payload.reason || null;
                patchItem(state, action.payload.id, {
                    status: "rejected",
                    rejectionReason: reason,
                    rejection_reason: reason,
                });
            })
            .addCase(rejectProduct.rejected, (state, action) => {
                state.mutationStatus = "failed";
                state.mutationError = action.payload || { message: "Failed." };
            })

            /* ----------------- FEATURE --------------- */
            .addCase(featureProduct.pending, (state) => {
                state.mutationStatus = "loading";
                state.mutationError = null;
            })
            .addCase(featureProduct.fulfilled, (state, action) => {
                state.mutationStatus = "succeeded";
                state.lastMutation = {
                    type: "feature",
                    id: action.payload.id,
                    at: Date.now(),
                };
                patchItem(state, action.payload.id, {
                    featured: true,
                    is_featured: true,
                });
            })
            .addCase(featureProduct.rejected, (state, action) => {
                state.mutationStatus = "failed";
                state.mutationError = action.payload || { message: "Failed." };
            })

            /* ---------------- UNFEATURE -------------- */
            .addCase(unfeatureProduct.pending, (state) => {
                state.mutationStatus = "loading";
                state.mutationError = null;
            })
            .addCase(unfeatureProduct.fulfilled, (state, action) => {
                state.mutationStatus = "succeeded";
                state.lastMutation = {
                    type: "unfeature",
                    id: action.payload.id,
                    at: Date.now(),
                };
                patchItem(state, action.payload.id, {
                    featured: false,
                    is_featured: false,
                });
            })
            .addCase(unfeatureProduct.rejected, (state, action) => {
                state.mutationStatus = "failed";
                state.mutationError = action.payload || { message: "Failed." };
            })

            /* ----------------- DELETE ---------------- */
            .addCase(deleteProduct.pending, (state) => {
                state.mutationStatus = "loading";
                state.mutationError = null;
            })
            .addCase(deleteProduct.fulfilled, (state, action) => {
                state.mutationStatus = "succeeded";
                const id = action.payload.id;
                state.lastMutation = {
                    type: "delete",
                    id,
                    at: Date.now(),
                };
                state.items = state.items.filter((it) => !sameId(it.id, id));
                if (state.current && sameId(state.current.id, id)) {
                    state.current = null;
                }
            })
            .addCase(deleteProduct.rejected, (state, action) => {
                state.mutationStatus = "failed";
                state.mutationError = action.payload || { message: "Failed." };
            });
    },
});

/* =========================================================
   SELECTORS
========================================================= */

const root = (s) => s.adminProducts || initialState;

export const selectProductItems = (s) => root(s).items;
export const selectProductMeta = (s) => root(s).meta;
export const selectProductListStatus = (s) => root(s).listStatus;
export const selectProductListError = (s) => root(s).listError;

export const selectProductCurrent = (s) => root(s).current;
export const selectProductCurrentStatus = (s) => root(s).currentStatus;
export const selectProductCurrentError = (s) => root(s).currentError;

export const selectProductMutationStatus = (s) => root(s).mutationStatus;
export const selectProductMutationError = (s) => root(s).mutationError;
export const selectProductLastMutation = (s) => root(s).lastMutation;

export const selectAnyProductLoading = createSelector(
    [
        selectProductListStatus,
        selectProductCurrentStatus,
        selectProductMutationStatus,
    ],
    (list, current, mutation) =>
        list === "loading" || current === "loading" || mutation === "loading"
);

export const {
    clearListError,
    clearMutationError,
    clearCurrent,
    resetProducts,
} = adminProductSlice.actions;

export { adminProductSlice };
export default adminProductSlice.reducer;