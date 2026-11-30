"use strict";

/* =========================================================
   SJR CROWNIA
   ADMIN SELLER SLICE — SELF-CONTAINED

   FILE:
   src/redux/admin/slices/adminSellerSlice.js

   ⚠️ STORE REGISTRATION (must match exactly):
     import adminSellersReducer from "./admin/slices/adminSellerSlice";
     configureStore({
       reducer: {
         adminSellers: adminSellersReducer,   // ← key MUST be `adminSellers`
         ...
       }
     })

   If you see:
     "[adminSellerSlice] state.adminSellers is undefined"
   → the reducer is NOT registered under the key `adminSellers`.
========================================================= */

import { createSlice, createAsyncThunk, createSelector } from "@reduxjs/toolkit";

/* From src/redux/admin/slices/ → ../../admin/store/ = src/redux/admin/store/adminApiClient.js */
import adminApiClient from "../../admin/store/adminApiClient";

/* =========================================================
   CONSTANTS
========================================================= */

/** The exact key the store MUST use for this slice. */
export const ADMIN_SELLERS_SLICE_KEY = "adminSellers";

/* =========================================================
   INLINE UTILITIES
========================================================= */

function cleanQuery(query) {
    if (!query || typeof query !== "object") return undefined;
    const out = {};
    for (const [key, value] of Object.entries(query)) {
        if (value === undefined || value === null || value === "") continue;
        if (Array.isArray(value) && value.length === 0) continue;
        out[key] = value;
    }
    return Object.keys(out).length ? out : undefined;
}

/* If the client returns the raw body { success, data: {...} },
   unwrap it. If it already returns the inner data, leave it. */
function unwrapEnvelope(body) {
    if (!body || typeof body !== "object" || Array.isArray(body)) return body;

    const looksLikeList =
        "items" in body || "results" in body || "rows" in body;
    if (looksLikeList) return body;

    if (
        "data" in body &&
        body.data !== null &&
        typeof body.data === "object"
    ) {
        return body.data;
    }
    return body;
}

function normalizeList(raw) {
    const data = unwrapEnvelope(raw);

    if (Array.isArray(data)) {
        return {
            items: data,
            meta: { total: data.length, page: 1, limit: data.length, pages: 1 },
        };
    }

    if (data && typeof data === "object") {
        const items = Array.isArray(data.items)
            ? data.items
            : Array.isArray(data.results)
            ? data.results
            : Array.isArray(data.rows)
            ? data.rows
            : [];

        const base =
            data.meta && typeof data.meta === "object"
                ? data.meta
                : {
                      total: data.total,
                      page: data.page,
                      limit: data.limit,
                      pages: data.pages,
                  };

        const total = Number.isFinite(Number(base.total))
            ? Number(base.total)
            : items.length;
        const limit = Number(base.limit) > 0 ? Number(base.limit) : 20;
        const page = Number(base.page) > 0 ? Number(base.page) : 1;
        const pages =
            Number(base.pages) > 0
                ? Number(base.pages)
                : Math.max(1, Math.ceil(total / limit));

        return { items, meta: { ...base, total, limit, page, pages } };
    }

    return {
        items: [],
        meta: { total: 0, page: 1, limit: 20, pages: 1 },
    };
}

function normalizeOne(raw) {
    const data = unwrapEnvelope(raw);
    if (data && typeof data === "object" && data.seller) return data.seller;
    return data ?? null;
}

function seg(value) {
    return encodeURIComponent(String(value));
}

function buildReasonBody(reason) {
    if (typeof reason === "string") {
        const trimmed = reason.trim();
        if (trimmed.length > 0) return { reason: trimmed.slice(0, 500) };
    }
    return {};
}

function normalizeIds(ids) {
    if (!Array.isArray(ids)) return [];
    return ids.map((x) => String(x)).filter(Boolean);
}

/* =========================================================
   API FACADE
========================================================= */

const sellerApi = {
    async list(query, options = {}) {
        const q = cleanQuery(query);
        const { signal } = options || {};
        const data =
            signal !== undefined
                ? await adminApiClient.request("GET", "/sellers", {
                      query: q,
                      signal,
                  })
                : await adminApiClient.sellers.list(q);
        return normalizeList(data);
    },

    async getOne(id, options = {}) {
        const { signal } = options || {};
        const data =
            signal !== undefined
                ? await adminApiClient.request("GET", `/sellers/${seg(id)}`, {
                      signal,
                  })
                : await adminApiClient.sellers.getOne(seg(id));
        return normalizeOne(data);
    },

    approve(id, options = {}) {
        return adminApiClient.request("POST", `/sellers/${seg(id)}/approve`, {
            body: {},
            signal: options?.signal,
        });
    },

    reject(id, reason, options = {}) {
        return adminApiClient.request("POST", `/sellers/${seg(id)}/reject`, {
            body: buildReasonBody(reason),
            signal: options?.signal,
        });
    },

    suspend(id, reason, options = {}) {
        return adminApiClient.request("POST", `/sellers/${seg(id)}/suspend`, {
            body: buildReasonBody(reason),
            signal: options?.signal,
        });
    },

    reactivate(id, options = {}) {
        return adminApiClient.request(
            "POST",
            `/sellers/${seg(id)}/reactivate`,
            { body: {}, signal: options?.signal }
        );
    },
};

/* =========================================================
   THUNKS
========================================================= */

function toErrorPayload(err, fallbackCode, fallbackMessage) {
    return {
        code: err?.code || fallbackCode,
        message: err?.message || fallbackMessage,
        status: Number.isInteger(err?.status) ? err.status : 0,
        details: err?.details,
    };
}

export const fetchSellers = createAsyncThunk(
    "adminSellers/fetchList",
    async ({ query, options } = {}, { rejectWithValue, signal }) => {
        try {
            return await sellerApi.list(query, {
                ...(options || {}),
                signal,
            });
        } catch (err) {
            if (err?.name === "AbortError") throw err;
            return rejectWithValue(
                toErrorPayload(
                    err,
                    "ADMIN_SELLERS_LIST_FAILED",
                    "Failed to load sellers."
                )
            );
        }
    }
);

export const fetchSeller = createAsyncThunk(
    "adminSellers/fetchOne",
    async (id, { rejectWithValue, signal }) => {
        try {
            return await sellerApi.getOne(id, { signal });
        } catch (err) {
            if (err?.name === "AbortError") throw err;
            return rejectWithValue(
                toErrorPayload(
                    err,
                    "ADMIN_SELLER_FETCH_FAILED",
                    "Failed to load seller."
                )
            );
        }
    }
);

export const approveSeller = createAsyncThunk(
    "adminSellers/approve",
    async (id, { rejectWithValue, signal }) => {
        try {
            const data = await sellerApi.approve(id, { signal });
            return { id: String(id), data };
        } catch (err) {
            if (err?.name === "AbortError") throw err;
            return rejectWithValue(
                toErrorPayload(
                    err,
                    "ADMIN_SELLER_APPROVE_FAILED",
                    "Failed to approve seller."
                )
            );
        }
    }
);

export const rejectSeller = createAsyncThunk(
    "adminSellers/reject",
    async ({ id, reason } = {}, { rejectWithValue, signal }) => {
        try {
            const data = await sellerApi.reject(id, reason, { signal });
            return { id: String(id), reason: reason || null, data };
        } catch (err) {
            if (err?.name === "AbortError") throw err;
            return rejectWithValue(
                toErrorPayload(
                    err,
                    "ADMIN_SELLER_REJECT_FAILED",
                    "Failed to reject seller."
                )
            );
        }
    }
);

export const suspendSeller = createAsyncThunk(
    "adminSellers/suspend",
    async ({ id, reason } = {}, { rejectWithValue, signal }) => {
        try {
            const data = await sellerApi.suspend(id, reason, { signal });
            return { id: String(id), reason: reason || null, data };
        } catch (err) {
            if (err?.name === "AbortError") throw err;
            return rejectWithValue(
                toErrorPayload(
                    err,
                    "ADMIN_SELLER_SUSPEND_FAILED",
                    "Failed to suspend seller."
                )
            );
        }
    }
);

export const reactivateSeller = createAsyncThunk(
    "adminSellers/reactivate",
    async (id, { rejectWithValue, signal }) => {
        try {
            const data = await sellerApi.reactivate(id, { signal });
            return { id: String(id), data };
        } catch (err) {
            if (err?.name === "AbortError") throw err;
            return rejectWithValue(
                toErrorPayload(
                    err,
                    "ADMIN_SELLER_REACTIVATE_FAILED",
                    "Failed to reactivate seller."
                )
            );
        }
    }
);

/* ---------------------------------------------------------
   BULK — fan-out over the single thunks.
   Returns { ok: [{id,data}], failed: [{id,error}] }
--------------------------------------------------------- */

async function runBulk(ids, run) {
    const settled = await Promise.allSettled(ids.map((id) => run(id)));
    const ok = [];
    const failed = [];
    settled.forEach((entry, index) => {
        const id = ids[index];
        if (entry.status === "fulfilled") {
            ok.push({ id, data: entry.value?.data });
        } else {
            failed.push({ id, error: entry.reason });
        }
    });
    return { ok, failed };
}

export const approveSellers = createAsyncThunk(
    "adminSellers/approveMany",
    async (ids, { dispatch }) =>
        runBulk(normalizeIds(ids), (id) =>
            dispatch(approveSeller(id)).unwrap()
        )
);

export const rejectSellers = createAsyncThunk(
    "adminSellers/rejectMany",
    async ({ ids, reason } = {}, { dispatch }) => ({
        ...(await runBulk(normalizeIds(ids), (id) =>
            dispatch(rejectSeller({ id, reason })).unwrap()
        )),
        reason: reason || null,
    })
);

export const suspendSellers = createAsyncThunk(
    "adminSellers/suspendMany",
    async ({ ids, reason } = {}, { dispatch }) => ({
        ...(await runBulk(normalizeIds(ids), (id) =>
            dispatch(suspendSeller({ id, reason })).unwrap()
        )),
        reason: reason || null,
    })
);

export const reactivateSellers = createAsyncThunk(
    "adminSellers/reactivateMany",
    async (ids, { dispatch }) =>
        runBulk(normalizeIds(ids), (id) =>
            dispatch(reactivateSeller(id)).unwrap()
        )
);

/* =========================================================
   SLICE
========================================================= */

function makeInitialState() {
    return {
        items: [],
        meta: {},
        listStatus: "idle",
        listError: null,
        listRequestId: null,

        current: null,
        currentStatus: "idle",
        currentError: null,
        currentRequestId: null,

        mutationStatus: "idle",
        mutationError: null,
        lastMutation: null,
    };
}

const initialState = makeInitialState();

function sameId(a, b) {
    if (a === undefined || a === null) return false;
    if (b === undefined || b === null) return false;
    return String(a) === String(b);
}

function patchItem(state, id, patch) {
    if (id === undefined || id === null) return;

    state.items = state.items.map((it) =>
        sameId(it.id, id) ? { ...it, ...patch } : it
    );

    if (state.current && sameId(state.current.id, id)) {
        state.current = { ...state.current, ...patch };
    }
}

/* Patches write BOTH camelCase and snake_case so every reader
   (the API returns snake_case) stays consistent. */
const nowIso = () => new Date().toISOString();

const adminSellerSlice = createSlice({
    // ⚠️ This `name` MUST equal ADMIN_SELLERS_SLICE_KEY
    name: ADMIN_SELLERS_SLICE_KEY,
    initialState,
    reducers: {
        clearListError(state) {
            state.listError = null;
            if (state.listStatus === "failed") state.listStatus = "idle";
        },
        clearMutationError(state) {
            state.mutationError = null;
            if (state.mutationStatus === "failed") {
                state.mutationStatus = "idle";
            }
        },
        clearCurrent(state) {
            state.current = null;
            state.currentStatus = "idle";
            state.currentError = null;
            state.currentRequestId = null;
        },
        resetSellers() {
            return makeInitialState();
        },
    },
    extraReducers: (builder) => {
        builder
            /* ---------- LIST ---------- */
            .addCase(fetchSellers.pending, (state, action) => {
                state.listStatus = "loading";
                state.listError = null;
                state.listRequestId = action.meta.requestId;
            })
            .addCase(fetchSellers.fulfilled, (state, action) => {
                if (state.listRequestId !== action.meta.requestId) return;

                state.listStatus = "succeeded";
                state.items = Array.isArray(action.payload?.items)
                    ? action.payload.items
                    : [];
                state.meta =
                    action.payload?.meta &&
                    typeof action.payload.meta === "object"
                        ? action.payload.meta
                        : {};
            })
            .addCase(fetchSellers.rejected, (state, action) => {
                if (state.listRequestId !== action.meta.requestId) return;

                if (action.meta?.aborted) {
                    state.listStatus = state.items.length
                        ? "succeeded"
                        : "idle";
                    return;
                }
                state.listStatus = "failed";
                state.listError = action.payload || {
                    message:
                        action.error?.message || "Failed to load sellers.",
                };
            })

            /* ---------- ONE ---------- */
            .addCase(fetchSeller.pending, (state, action) => {
                state.currentStatus = "loading";
                state.currentError = null;
                state.currentRequestId = action.meta.requestId;
            })
            .addCase(fetchSeller.fulfilled, (state, action) => {
                if (state.currentRequestId !== action.meta.requestId) return;

                state.currentStatus = "succeeded";
                const seller = action.payload ?? null;
                state.current = seller;
                if (seller && seller.id !== undefined) {
                    patchItem(state, seller.id, seller);
                }
            })
            .addCase(fetchSeller.rejected, (state, action) => {
                if (state.currentRequestId !== action.meta.requestId) return;

                if (action.meta?.aborted) {
                    state.currentStatus = state.current
                        ? "succeeded"
                        : "idle";
                    return;
                }
                state.currentStatus = "failed";
                state.currentError = action.payload || {
                    message:
                        action.error?.message || "Failed to load seller.",
                };
            })

            /* ---------- APPROVE ---------- */
            .addCase(approveSeller.pending, (state) => {
                state.mutationStatus = "loading";
                state.mutationError = null;
            })
            .addCase(approveSeller.fulfilled, (state, action) => {
                state.mutationStatus = "succeeded";
                state.lastMutation = {
                    type: "approve",
                    id: action.payload.id,
                    at: Date.now(),
                };
                const t = nowIso();
                patchItem(state, action.payload.id, {
                    status: "approved",
                    approvedAt: t,
                    approved_at: t,
                    rejectedAt: null,
                    rejected_at: null,
                    rejectionReason: null,
                    rejection_reason: null,
                });
            })
            .addCase(approveSeller.rejected, (state, action) => {
                state.mutationStatus = "failed";
                state.mutationError = action.payload || {
                    message: "Failed to approve seller.",
                };
            })

            /* ---------- REJECT ---------- */
            .addCase(rejectSeller.pending, (state) => {
                state.mutationStatus = "loading";
                state.mutationError = null;
            })
            .addCase(rejectSeller.fulfilled, (state, action) => {
                state.mutationStatus = "succeeded";
                state.lastMutation = {
                    type: "reject",
                    id: action.payload.id,
                    at: Date.now(),
                };
                const t = nowIso();
                const reason = action.payload.reason || null;
                patchItem(state, action.payload.id, {
                    status: "rejected",
                    rejectedAt: t,
                    rejected_at: t,
                    rejectionReason: reason,
                    rejection_reason: reason,
                });
            })
            .addCase(rejectSeller.rejected, (state, action) => {
                state.mutationStatus = "failed";
                state.mutationError = action.payload || {
                    message: "Failed to reject seller.",
                };
            })

            /* ---------- SUSPEND ---------- */
            .addCase(suspendSeller.pending, (state) => {
                state.mutationStatus = "loading";
                state.mutationError = null;
            })
            .addCase(suspendSeller.fulfilled, (state, action) => {
                state.mutationStatus = "succeeded";
                state.lastMutation = {
                    type: "suspend",
                    id: action.payload.id,
                    at: Date.now(),
                };
                const t = nowIso();
                const reason = action.payload.reason || null;
                patchItem(state, action.payload.id, {
                    status: "suspended",
                    suspendedAt: t,
                    suspended_at: t,
                    suspensionReason: reason,
                    suspension_reason: reason,
                });
            })
            .addCase(suspendSeller.rejected, (state, action) => {
                state.mutationStatus = "failed";
                state.mutationError = action.payload || {
                    message: "Failed to suspend seller.",
                };
            })

            /* ---------- REACTIVATE ---------- */
            .addCase(reactivateSeller.pending, (state) => {
                state.mutationStatus = "loading";
                state.mutationError = null;
            })
            .addCase(reactivateSeller.fulfilled, (state, action) => {
                state.mutationStatus = "succeeded";
                state.lastMutation = {
                    type: "reactivate",
                    id: action.payload.id,
                    at: Date.now(),
                };
                const t = nowIso();
                patchItem(state, action.payload.id, {
                    status: "approved",
                    reactivatedAt: t,
                    reactivated_at: t,
                    suspendedAt: null,
                    suspended_at: null,
                    suspensionReason: null,
                    suspension_reason: null,
                    rejectedAt: null,
                    rejected_at: null,
                    rejectionReason: null,
                    rejection_reason: null,
                });
            })
            .addCase(reactivateSeller.rejected, (state, action) => {
                state.mutationStatus = "failed";
                state.mutationError = action.payload || {
                    message: "Failed to reactivate seller.",
                };
            });
    },
});

/* =========================================================
   SELECTORS
   ---------------------------------------------------------
   If the reducer is NOT registered as `adminSellers`, the page
   would sit on the skeleton forever (state stays `idle`).
   The dev warning below makes that mistake obvious.
========================================================= */

let warnedMissingSlice = false;

const root = (s) => {
    const slice = s?.[ADMIN_SELLERS_SLICE_KEY];
    if (!slice) {
        if (
            !warnedMissingSlice &&
            typeof import.meta !== "undefined" &&
            import.meta.env?.DEV
        ) {
            warnedMissingSlice = true;
            // eslint-disable-next-line no-console
            console.warn(
                `[adminSellerSlice] state.${ADMIN_SELLERS_SLICE_KEY} is undefined. ` +
                    `Register the reducer as \`${ADMIN_SELLERS_SLICE_KEY}\` in configureStore. ` +
                    "Registered keys:",
                Object.keys(s || {})
            );
        }
        return initialState;
    }
    return slice;
};

export const selectSellerItems = (s) => root(s).items;
export const selectSellerMeta = (s) => root(s).meta;
export const selectSellerListStatus = (s) => root(s).listStatus;
export const selectSellerListError = (s) => root(s).listError;

export const selectSellerCurrent = (s) => root(s).current;
export const selectSellerCurrentStatus = (s) => root(s).currentStatus;
export const selectSellerCurrentError = (s) => root(s).currentError;

export const selectSellerMutationStatus = (s) => root(s).mutationStatus;
export const selectSellerMutationError = (s) => root(s).mutationError;
export const selectSellerLastMutation = (s) => root(s).lastMutation;

export const selectAnySellerLoading = createSelector(
    [
        selectSellerListStatus,
        selectSellerCurrentStatus,
        selectSellerMutationStatus,
    ],
    (list, current, mutation) =>
        list === "loading" ||
        current === "loading" ||
        mutation === "loading"
);

/* =========================================================
   ACTIONS
========================================================= */

export const {
    clearListError,
    clearMutationError,
    clearCurrent,
    resetSellers,
} = adminSellerSlice.actions;

export { adminSellerSlice, sellerApi };
export default adminSellerSlice.reducer;