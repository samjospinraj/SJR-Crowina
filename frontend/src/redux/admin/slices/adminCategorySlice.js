"use strict";

/* =========================================================
   SJR CROWNIA
   ADMIN CATEGORY SLICE

   FILE:
   src/redux/admin/slices/adminCategorySlice.js

   MODULE SYSTEM
   ---------------------------------------------------------
   ESM ONLY.

   FIXES IN THIS REVISION (round 4)
   ---------------------------------------------------------
   • 🔴 FIX (`orderUpdatesOf`): now recognises the actual
     reorder payload shape sent by the round-2 API client
     and the thunks — `{ order: [{ id, order }] }` — in
     addition to `[]`, `{ items }`, and `{ categories }`.
     Without this, `reorderCategories.fulfilled` never
     applied the returned order updates, so the UI kept
     the stale order until a manual reload.

   • 🔴 FIX (`deleteCategory.fulfilled`): now reads
     `action.payload.data.deleted_id` (the round-4 backend
     envelope `{ data: { deleted_id, deleted_at } }`)
     in addition to the bare `{ deleted_id }` and legacy
     `{ id }` shapes, and captures `deleted_at` so
     downstream `lastMutation` consumers have the
     authoritative timestamp.

   • 🔴 FIX (aborted mutations): every `.rejected` handler
     now checks `action.meta.aborted` and resets
     `mutationStatus` to `"idle"` (or `"succeeded"` when
     the store already has items). Previously an aborted
     mutation left `mutationStatus: "loading"` forever,
     permanently disabling the UI.

   • 🟡 FIX (`oneOf`): no longer leaks list envelopes.
     `payload.data` is returned ONLY when it looks like a
     single entity (i.e. it has an `id`). A list envelope
     `{ data: { items, total } }` now returns `null`
     instead of `{ items, total }`.

   • 🟡 FIX (`createCategory.fulfilled`): re-sorts
     `items` after insertion so the new category lands at
     its correct position in the tree (by `parentId`,
     then `order`, then `name`) rather than at the head
     of the list.

   • 🟡 FIX (mutation rejected message): falls back to
     `action.error?.message` before the generic
     `"Failed."`.

   • 🆕 ADDED (`stats` state + reducers + selector): a
     dedicated slot for `GET /categories/stats` so the
     dashboard counters can be cached in the store
     without a slice rewrite. Purely optional — the
     current page computes counts from `items`.

   • 🆕 ADDED (`deleted` state + reducers + selector):
     same pattern for `GET /categories/deleted`.

   • 🆕 ADDED (`selectCategoryTree` guard): the memoized
     selector now wraps `categoryApi.buildTree` in a
     try/catch so a malformed item can't crash the
     render tree.

   • 🆕 ADDED (`clearStatsError`, `clearDeletedError`,
     `clearAllErrors` reducers): consistent cleanup
     helpers for the new state slices.

   • 🆕 ADDED (docs): comment block at the bottom
     explaining exactly what to add if you want redux
     support for `lock` / `unlock` / `activate` /
     `deactivate` / `hardDelete` / `bulkRestore`.

   PRESERVED FROM ROUND 3
   ---------------------------------------------------------
   • `replaceCategory` (PUT alias) handlers.
   • `fetchAllCategories` bulk-fetch handlers.
   • `oneOf` unwraps `{ data: { category } }`.
   • `selectCategoryTree` memoized selector.
   • `selectCategoryById` convenience selector.
   • Stale-response guards via requestId.
   • Defensive list/meta parsing.
   • String-safe id comparisons ("3" vs 3).
========================================================= */

import { createSlice, createSelector } from "@reduxjs/toolkit";
import {
    fetchCategories,
    fetchAllCategories,
    fetchCategory,
    createCategory,
    updateCategory,
    replaceCategory,
    reorderCategories,
    restoreCategory,
    deleteCategory,
} from "../../admin/store/adminCategoryThunks";
import { categoryApi } from "../../../api/admin/adminCategoryApi";

/* =========================================================
   HELPERS
========================================================= */

const sameId = (a, b) =>
    a !== undefined && a !== null &&
    b !== undefined && b !== null &&
    String(a) === String(b);

function listOf(payload) {
    if (Array.isArray(payload)) return payload;
    if (Array.isArray(payload?.items)) return payload.items;
    if (Array.isArray(payload?.results)) return payload.results;
    if (Array.isArray(payload?.rows)) return payload.rows;
    if (Array.isArray(payload?.data)) return payload.data;
    if (Array.isArray(payload?.data?.items)) return payload.data.items;
    return [];
}

function metaOf(payload) {
    if (payload?.meta && typeof payload.meta === "object") return payload.meta;
    if (payload?.data?.meta && typeof payload.data.meta === "object") {
        return payload.data.meta;
    }
    const src =
        payload && typeof payload === "object" && !Array.isArray(payload)
            ? payload.data && typeof payload.data === "object"
                ? payload.data
                : payload
            : null;
    if (src) {
        const meta = {};
        for (const k of ["total", "page", "limit", "pages"]) {
            if (src[k] !== undefined) meta[k] = src[k];
        }
        return meta;
    }
    return {};
}

/**
 * Unwrap a single entity.
 *
 *  • bare `{ id, ... }`            → payload
 *  • `{ category }`                 → payload.category
 *  • `{ data: { category } }`       → payload.data.category
 *  • `{ data: { id, ... } }`        → payload.data
 *  • anything else (list envelope,
 *    null, scalar, etc.)            → null
 *
 * 🔴 Round 4: a list envelope `{ data: { items, total } }`
 * used to be returned as-is; it now returns null because
 * it doesn't have an `id`.
 */
const oneOf = (payload) => {
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        return null;
    }
    if (payload.category && typeof payload.category === "object") {
        return payload.category;
    }
    if (payload.data && typeof payload.data === "object") {
        if (payload.data.category && typeof payload.data.category === "object") {
            return payload.data.category;
        }
        if (payload.data.id !== undefined && payload.data.id !== null) {
            return payload.data;
        }
        return null;
    }
    if (payload.id !== undefined && payload.id !== null) {
        return payload;
    }
    return null;
};

/**
 * Extract `{ id → order }` from a reorder response or a thunk arg.
 * Accepts:
 *   • [{ id, order }, ...]
 *   • { items:       [{ id, order }, ...] }
 *   • { categories:  [{ id, order }, ...] }
 *   • { order:       [{ id, order }, ...] }   ← round-4 API shape
 */
function orderUpdatesOf(payload) {
    const arr = Array.isArray(payload)
        ? payload
        : Array.isArray(payload?.items)
            ? payload.items
            : Array.isArray(payload?.categories)
                ? payload.categories
                : Array.isArray(payload?.order)
                    ? payload.order
                    : null;
    if (!arr) return null;

    const map = new Map();
    for (const u of arr) {
        if (u && u.id !== undefined && u.order !== undefined) {
            map.set(String(u.id), u.order);
        }
    }
    return map.size ? map : null;
}

/** Stable sort key for category items: parent, then order, then name. */
function compareCategories(a, b) {
    const ap = a.parentId == null ? "" : String(a.parentId);
    const bp = b.parentId == null ? "" : String(b.parentId);
    if (ap !== bp) return ap.localeCompare(bp);
    const ao = a.order ?? 0;
    const bo = b.order ?? 0;
    if (ao !== bo) return ao - bo;
    return String(a.name || "").localeCompare(String(b.name || ""));
}

/* =========================================================
   STATE
========================================================= */

function makeInitialState() {
    return {
        items: [],
        meta: {},
        listStatus: "idle",        // idle | loading | succeeded | failed
        listError: null,
        listRequestId: null,

        /* Bulk (auto-paginated) fetch state */
        allStatus: "idle",
        allError: null,
        allRequestId: null,

        /* Deleted listing cache (optional — GET /categories/deleted) */
        deleted: [],
        deletedStatus: "idle",
        deletedError: null,

        /* Stats cache (optional — GET /categories/stats) */
        stats: null,
        statsStatus: "idle",
        statsError: null,
        statsFetchedAt: null,

        /* Single-item fetch */
        current: null,
        currentStatus: "idle",
        currentError: null,
        currentRequestId: null,

        /* Mutation */
        mutationStatus: "idle",    // idle | loading | succeeded | failed
        mutationError: null,
        lastMutation: null,        // { type, id?, at }
    };
}

const initialState = makeInitialState();

const adminCategorySlice = createSlice({
    name: "adminCategories",
    initialState,
    reducers: {
        clearListError(state) {
            state.listError = null;
            if (state.listStatus === "failed") state.listStatus = "idle";
        },
        clearAllError(state) {
            state.allError = null;
            if (state.allStatus === "failed") state.allStatus = "idle";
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
        /* 🆕 round 4 */
        clearStatsError(state) {
            state.statsError = null;
            if (state.statsStatus === "failed") state.statsStatus = "idle";
        },
        clearDeletedError(state) {
            state.deletedError = null;
            if (state.deletedStatus === "failed") state.deletedStatus = "idle";
        },
        clearAllErrors(state) {
            state.listError = null;
            state.allError = null;
            state.mutationError = null;
            state.currentError = null;
            state.statsError = null;
            state.deletedError = null;
            if (state.listStatus === "failed") state.listStatus = "idle";
            if (state.allStatus === "failed") state.allStatus = "idle";
            if (state.mutationStatus === "failed") state.mutationStatus = "idle";
            if (state.currentStatus === "failed") state.currentStatus = "idle";
            if (state.statsStatus === "failed") state.statsStatus = "idle";
            if (state.deletedStatus === "failed") state.deletedStatus = "idle";
        },
        /* 🆕 round 4: manual setters for the two read-only caches.
           Components that call `api.stats()` / `api.getDeletedCategories()`
           directly can dispatch these instead of writing thunks. */
        setStats(state, action) {
            state.stats = action.payload ?? null;
            state.statsStatus = "succeeded";
            state.statsError = null;
            state.statsFetchedAt = Date.now();
        },
        setStatsError(state, action) {
            state.statsStatus = "failed";
            state.statsError = action.payload || { message: "Failed." };
        },
        setDeleted(state, action) {
            const payload = action.payload;
            state.deleted = listOf(payload);
            state.deletedStatus = "succeeded";
            state.deletedError = null;
        },
        setDeletedError(state, action) {
            state.deletedStatus = "failed";
            state.deletedError = action.payload || { message: "Failed." };
        },
        resetCategories() {
            return makeInitialState();
        },
    },
    extraReducers: (builder) => {
        builder
            /* ----------------- LIST (single page) ----------------- */
            .addCase(fetchCategories.pending, (state, action) => {
                state.listStatus = "loading";
                state.listError = null;
                state.listRequestId = action.meta.requestId;
            })
            .addCase(fetchCategories.fulfilled, (state, action) => {
                if (state.listRequestId !== action.meta.requestId) return;
                state.listStatus = "succeeded";
                state.items = listOf(action.payload);
                state.meta = metaOf(action.payload);
            })
            .addCase(fetchCategories.rejected, (state, action) => {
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

            /* ----------------- LIST ALL (bulk) -------------------- */
            .addCase(fetchAllCategories.pending, (state, action) => {
                state.allStatus = "loading";
                state.allError = null;
                state.allRequestId = action.meta.requestId;
            })
            .addCase(fetchAllCategories.fulfilled, (state, action) => {
                if (state.allRequestId !== action.meta.requestId) return;
                state.allStatus = "succeeded";
                const items = listOf(action.payload);
                state.items = items;
                const m = metaOf(action.payload);
                if (Object.keys(m).length > 0) {
                    state.meta = m;
                } else {
                    state.meta = { ...state.meta, total: items.length };
                }
            })
            .addCase(fetchAllCategories.rejected, (state, action) => {
                if (state.allRequestId !== action.meta.requestId) return;
                if (action.meta?.aborted) {
                    state.allStatus = state.items.length ? "succeeded" : "idle";
                    return;
                }
                state.allStatus = "failed";
                state.allError = action.payload || {
                    message: action.error?.message || "Failed.",
                };
            })

            /* ----------------- GET ONE ---------------------------- */
            .addCase(fetchCategory.pending, (state, action) => {
                state.currentStatus = "loading";
                state.currentError = null;
                state.currentRequestId = action.meta.requestId;
            })
            .addCase(fetchCategory.fulfilled, (state, action) => {
                if (state.currentRequestId !== action.meta.requestId) return;
                state.currentStatus = "succeeded";
                state.current = oneOf(action.payload);
            })
            .addCase(fetchCategory.rejected, (state, action) => {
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

            /* ----------------- CREATE ------------------------------ */
            .addCase(createCategory.pending, (state) => {
                state.mutationStatus = "loading";
                state.mutationError = null;
            })
            .addCase(createCategory.fulfilled, (state, action) => {
                state.mutationStatus = "succeeded";
                const created = oneOf(action.payload);
                if (created && created.id !== undefined) {
                    state.lastMutation = { type: "create", id: created.id, at: Date.now() };
                    /* 🔴 round 4: insert then re-sort so the new item
                       lands at its correct tree position. */
                    state.items = [...state.items, created].sort(compareCategories);
                } else {
                    state.lastMutation = { type: "create", at: Date.now() };
                }
            })
            .addCase(createCategory.rejected, (state, action) => {
                if (action.meta?.aborted) {
                    state.mutationStatus = "idle";
                    return;
                }
                state.mutationStatus = "failed";
                state.mutationError = action.payload || {
                    message: action.error?.message || "Failed.",
                };
            })

            /* ----------------- UPDATE (PATCH) ---------------------- */
            .addCase(updateCategory.pending, (state) => {
                state.mutationStatus = "loading";
                state.mutationError = null;
            })
            .addCase(updateCategory.fulfilled, (state, action) => {
                state.mutationStatus = "succeeded";
                const updated = oneOf(action.payload);
                if (updated && updated.id !== undefined) {
                    state.lastMutation = {
                        type: "update",
                        id: updated.id,
                        at: Date.now(),
                    };
                    state.items = state.items.map((it) =>
                        sameId(it.id, updated.id) ? { ...it, ...updated } : it
                    );
                    if (state.current && sameId(state.current.id, updated.id)) {
                        state.current = { ...state.current, ...updated };
                    }
                }
            })
            .addCase(updateCategory.rejected, (state, action) => {
                if (action.meta?.aborted) {
                    state.mutationStatus = "idle";
                    return;
                }
                state.mutationStatus = "failed";
                state.mutationError = action.payload || {
                    message: action.error?.message || "Failed.",
                };
            })

            /* ----------------- REPLACE (PUT) ----------------------- */
            .addCase(replaceCategory.pending, (state) => {
                state.mutationStatus = "loading";
                state.mutationError = null;
            })
            .addCase(replaceCategory.fulfilled, (state, action) => {
                state.mutationStatus = "succeeded";
                const replaced = oneOf(action.payload);
                if (replaced && replaced.id !== undefined) {
                    state.lastMutation = {
                        type: "replace",
                        id: replaced.id,
                        at: Date.now(),
                    };
                    state.items = state.items.map((it) =>
                        sameId(it.id, replaced.id) ? { ...it, ...replaced } : it
                    );
                    if (state.current && sameId(state.current.id, replaced.id)) {
                        state.current = { ...state.current, ...replaced };
                    }
                }
            })
            .addCase(replaceCategory.rejected, (state, action) => {
                if (action.meta?.aborted) {
                    state.mutationStatus = "idle";
                    return;
                }
                state.mutationStatus = "failed";
                state.mutationError = action.payload || {
                    message: action.error?.message || "Failed.",
                };
            })

            /* ----------------- REORDER ----------------------------- */
            .addCase(reorderCategories.pending, (state) => {
                state.mutationStatus = "loading";
                state.mutationError = null;
            })
            .addCase(reorderCategories.fulfilled, (state, action) => {
                state.mutationStatus = "succeeded";
                state.lastMutation = { type: "reorder", at: Date.now() };

                /* Apply order updates from the response; fall back to the
                   thunk arg when the backend responds 204 / empty body. */
                const updates =
                    orderUpdatesOf(action.payload) ||
                    orderUpdatesOf(action.meta?.arg);

                if (updates) {
                    state.items = state.items.map((it) => {
                        const next = updates.get(String(it.id));
                        return next === undefined ? it : { ...it, order: next };
                    });
                }
            })
            .addCase(reorderCategories.rejected, (state, action) => {
                if (action.meta?.aborted) {
                    state.mutationStatus = "idle";
                    return;
                }
                state.mutationStatus = "failed";
                state.mutationError = action.payload || {
                    message: action.error?.message || "Failed.",
                };
            })

            /* ----------------- RESTORE ----------------------------- */
            .addCase(restoreCategory.pending, (state) => {
                state.mutationStatus = "loading";
                state.mutationError = null;
            })
            .addCase(restoreCategory.fulfilled, (state, action) => {
                state.mutationStatus = "succeeded";
                const restored = oneOf(action.payload);
                if (restored && restored.id !== undefined) {
                    state.lastMutation = {
                        type: "restore",
                        id: restored.id,
                        at: Date.now(),
                    };
                    state.items = state.items.map((it) =>
                        sameId(it.id, restored.id) ? { ...it, ...restored } : it
                    );
                    if (state.current && sameId(state.current.id, restored.id)) {
                        state.current = { ...state.current, ...restored };
                    }
                } else {
                    const id = action.meta?.arg;
                    if (id !== undefined && id !== null) {
                        state.lastMutation = { type: "restore", id, at: Date.now() };
                    }
                }
            })
            .addCase(restoreCategory.rejected, (state, action) => {
                if (action.meta?.aborted) {
                    state.mutationStatus = "idle";
                    return;
                }
                state.mutationStatus = "failed";
                state.mutationError = action.payload || {
                    message: action.error?.message || "Failed.",
                };
            })

            /* ----------------- DELETE ------------------------------ */
            .addCase(deleteCategory.pending, (state) => {
                state.mutationStatus = "loading";
                state.mutationError = null;
            })
            .addCase(deleteCategory.fulfilled, (state, action) => {
                state.mutationStatus = "succeeded";

                /* 🔴 round 4: read from the round-4 envelope, then fall
                   back to the legacy shapes, then to the thunk arg. */
                const id =
                    action.payload?.data?.deleted_id ??
                    action.payload?.deleted_id ??
                    action.payload?.id ??
                    action.meta?.arg;

                const deletedAt =
                    action.payload?.data?.deleted_at ??
                    action.payload?.deleted_at ??
                    new Date().toISOString();

                if (id !== undefined && id !== null) {
                    state.lastMutation = {
                        type: "delete",
                        id,
                        at: Date.now(),
                        deletedAt,
                    };
                    /* The list cache excludes soft-deleted items by default,
                       so drop it from `items` immediately. Callers that want
                       to keep the item visible can refetch with
                       `includeDeleted: true`. */
                    state.items = state.items.filter((it) => !sameId(it.id, id));
                    if (state.current && sameId(state.current.id, id)) {
                        state.current = null;
                    }
                }
            })
            .addCase(deleteCategory.rejected, (state, action) => {
                if (action.meta?.aborted) {
                    state.mutationStatus = "idle";
                    return;
                }
                state.mutationStatus = "failed";
                state.mutationError = action.payload || {
                    message: action.error?.message || "Failed.",
                };
            });
    },
});

/* =========================================================
   SELECTORS
========================================================= */

const root = (s) => s.adminCategories || initialState;

export const selectCategoryItems = (s) => root(s).items;
export const selectCategoryMeta = (s) => root(s).meta;
export const selectCategoryListStatus = (s) => root(s).listStatus;
export const selectCategoryListError = (s) => root(s).listError;

export const selectCategoryAllStatus = (s) => root(s).allStatus;
export const selectCategoryAllError = (s) => root(s).allError;

export const selectCategoryCurrent = (s) => root(s).current;
export const selectCategoryCurrentStatus = (s) => root(s).currentStatus;
export const selectCategoryCurrentError = (s) => root(s).currentError;

export const selectCategoryMutationStatus = (s) => root(s).mutationStatus;
export const selectCategoryMutationError = (s) => root(s).mutationError;
export const selectCategoryLastMutation = (s) => root(s).lastMutation;

/* 🆕 round 4: cache selectors for the two read-only endpoints. */
export const selectCategoryStats = (s) => root(s).stats;
export const selectCategoryStatsStatus = (s) => root(s).statsStatus;
export const selectCategoryStatsError = (s) => root(s).statsError;
export const selectCategoryStatsFetchedAt = (s) => root(s).statsFetchedAt;

export const selectCategoryDeleted = (s) => root(s).deleted;
export const selectCategoryDeletedStatus = (s) => root(s).deletedStatus;
export const selectCategoryDeletedError = (s) => root(s).deletedError;

/**
 * Simple lookup by id. String-safe — accepts "3" or 3.
 */
export const selectCategoryById = (state, id) => {
    if (id === undefined || id === null) return null;
    const items = root(state).items;
    for (const it of items) {
        if (sameId(it.id, id)) return it;
    }
    return null;
};

/**
 * Memoized nested tree.
 * Wrapped in try/catch so a malformed item can't crash a render.
 */
export const selectCategoryTree = createSelector(
    [selectCategoryItems],
    (items) => {
        try {
            return categoryApi.buildTree(items);
        } catch {
            return [];
        }
    }
);

/**
 * True if ANY of the load paths is in flight.
 */
export const selectAnyCategoryLoading = createSelector(
    [
        selectCategoryListStatus,
        selectCategoryAllStatus,
        selectCategoryCurrentStatus,
        selectCategoryMutationStatus,
        selectCategoryStatsStatus,
        selectCategoryDeletedStatus,
    ],
    (list, all, current, mutation, stats, deleted) =>
        list === "loading" ||
        all === "loading" ||
        current === "loading" ||
        mutation === "loading" ||
        stats === "loading" ||
        deleted === "loading"
);

/* =========================================================
   ACTION EXPORTS
========================================================= */

export const {
    clearListError,
    clearAllError,
    clearMutationError,
    clearCurrent,
    clearStatsError,
    clearDeletedError,
    clearAllErrors,
    setStats,
    setStatsError,
    setDeleted,
    setDeletedError,
    resetCategories,
} = adminCategorySlice.actions;

export { adminCategorySlice };
export default adminCategorySlice.reducer;

/* =========================================================
   EXTENDING THE SLICE — LOCK / UNLOCK / ACTIVATE / DEACTIVATE
   / HARD-DELETE / BULK-RESTORE
   ---------------------------------------------------------
   The current page dispatches these actions via direct Axios
   (they are one-shot, low-frequency operations that don't need
   global state). To route them through redux instead:

   1. Add thunks in `adminCategoryThunks.js`:

        export const lockCategory   = createAsyncThunk("adminCategories/lock",   (id, { rejectWithValue }) =>
            wrap(() => adminCategoryApi.lock(id), rejectWithValue));
        export const unlockCategory = createAsyncThunk("adminCategories/unlock", (id, { rejectWithValue }) =>
            wrap(() => adminCategoryApi.unlock(id), rejectWithValue));
        export const activateCategory = createAsyncThunk("adminCategories/activate", (id, { rejectWithValue }) =>
            wrap(() => adminCategoryApi.activate(id), rejectWithValue));
        export const deactivateCategory = createAsyncThunk("adminCategories/deactivate", (id, { rejectWithValue }) =>
            wrap(() => adminCategoryApi.deactivate(id), rejectWithValue));
        export const hardDeleteCategory = createAsyncThunk("adminCategories/hardDelete", ({ id, reason }, { rejectWithValue }) =>
            wrap(() => adminCategoryApi.hardDelete(id, { reason }), rejectWithValue));

   2. Import them in this slice.

   3. Copy the `updateCategory` handler block 5× and rename
      the action creator. Each fulfilled branch should:

        const entity = oneOf(action.payload);
        if (entity?.id) {
            state.items = state.items.map(it =>
                sameId(it.id, entity.id) ? { ...it, ...entity } : it);
            if (state.current && sameId(state.current.id, entity.id))
                state.current = { ...state.current, ...entity };
        }

      `hardDelete` instead filters `state.items` by `!sameId(it.id, id)`.

   4. If you want per-action loading granularity, add
      `actionStatus: {}` to the initial state and write
      `state.actionStatus[thunk.typePrefix] = "loading"` in
      each `.pending`. Otherwise the shared `mutationStatus`
      flag is enough for the current UI.
========================================================= */