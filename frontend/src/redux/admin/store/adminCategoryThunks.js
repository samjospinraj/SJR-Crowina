"use strict";

/* =========================================================
   SJR CROWNIA
   ADMIN CATEGORY THUNKS

   FILE:
   src/redux/store/admin/adminCategoryThunks.js

   CONTRACT
   ---------------------------------------------------------
   • Every thunk returns the RAW payload from
     adminCategoryApi — same shape as the API client
     (array from list/listAll, envelope from
     getOne/create/update/delete/etc.).

   • Aborts are re-thrown so RTK marks the thunk aborted
     (`meta.aborted = true`). The round-2 API client
     normalizes axios cancellations to
     `CategoryApiError({ code: "REQUEST_CANCELLED" })`,
     so we recognise BOTH the client's code AND the raw
     axios/AbortController names.

   • TypeError is re-thrown — it comes from
     `assertCategoryId()` inside the API client and means
     programmer error, NOT a runtime failure the UI
     should render as a toast.

   • rejectWithValue shape:
       {
         code,         // string, always present
         message,      // string, always present
         status,       // number, 0 when unknown
         request_id?,  // echoed by backend (see routes)
         details?,     // structured info from backend
         fields?,      // field-level validation errors
       }

   FIXES IN THIS REVISION (round 2)
   ---------------------------------------------------------
   • 🔴 FIX (`rethrowIfFatal`): now recognises the actual
     abort shape emitted by the round-2 API client
     (`err.code === "REQUEST_CANCELLED"`) plus the raw
     axios `ERR_CANCELED` / `CanceledError` /
     `AbortError`. Previously the abort check was dead
     code and aborts only worked because RTK inspects
     `signal.aborted`.

   • 🔴 FIX (`deleteCategory`): no longer discards the
     response envelope. It returns
     `{ data: { deleted_id, deleted_at, deleted_by } }`
     (or `{ id }` as a fallback when the backend returns
     an empty body) so reducers and consumers can
     capture `deleted_at` and support undo flows.

   • 🆕 ADDED: `lockCategory`, `unlockCategory`,
     `activateCategory`, `deactivateCategory` — round-4
     admin actions. These thunks pass the `signal`
     through so a navigating page can cancel a
     still-in-flight status change.

   • 🆕 ADDED: `hardDeleteCategory({ id, reason })` —
     super-admin permanent removal.

   • 🆕 ADDED: `bulkRestoreCategories({ ids })` — bulk
     restore of soft-deleted categories.

   • 🆕 ADDED: `fetchCategoryStats()` — GET
     /categories/stats. Returns the counter object
     directly: `{ total, active, inactive, locked,
     deleted, at }`.

   • 🆕 ADDED: `fetchDeletedCategories(query)` — GET
     /categories/deleted. Returns a normalised array so
     the slice's `deleted` cache can be populated.

   • 🆕 ADDED: `wrap()` helper so the try/catch body is
     identical across every thunk (future fixes land in
     one place).

   PRESERVED FROM ROUND 1
   ---------------------------------------------------------
   • Existing 9 thunks with the exact same type prefixes
     ("adminCategories/fetchList", "adminCategories/create",
     etc.) — the reducers in adminCategorySlice.js do not
     need updating.
   • `signal` is passed to every READ thunk so cancellation
     works end-to-end.
   • Mutations do NOT receive `signal` — they are
     fire-and-forget writes. Aborting them would make the
     client think a write was cancelled when the server
     had already committed it (duplicate on retry). If
     you need cancellable mutations, open a discussion
     before wiring them up.
========================================================= */

import { createAsyncThunk } from "@reduxjs/toolkit";
import { categoryApi } from "../../../api/admin/adminCategoryApi";

/* =========================================================
   ERROR NORMALISATION
========================================================= */

function toErrorPayload(err, fallbackCode, fallbackMessage) {
    const payload = {
        code: err?.code || fallbackCode,
        message: err?.message || fallbackMessage,
        status: typeof err?.status === "number" ? err.status : 0,
    };

    /* Backend echoes request_id on 405 and controller errors. */
    if (err?.requestId) {
        payload.request_id = String(err.requestId);
    } else if (err?.request_id) {
        payload.request_id = String(err.request_id);
    }

    if (err?.details !== undefined) payload.details = err.details;
    if (err?.fields !== undefined) payload.fields = err.fields;

    return payload;
}

/**
 * True when `err` represents an aborted request — either
 * the client's normalised form or a raw axios / fetch error.
 */
function isAbort(err) {
    if (!err) return false;
    if (err.name === "AbortError") return true;
    if (err.name === "CanceledError") return true;
    if (err.code === "ERR_CANCELED") return true;
    if (err.code === "REQUEST_CANCELLED") return true;
    return false;
}

/**
 * Re-throw errors that must NOT be swallowed into `rejected`
 * state:
 *   • Aborts    — RTK marks the thunk aborted based on
 *                 `signal.aborted`, and throwing keeps the
 *                 final action's `payload` null.
 *   • TypeError — programmer error from assertCategoryId();
 *                 surface it loudly instead of a toast.
 */
function rethrowIfFatal(err) {
    if (isAbort(err)) throw err;
    if (err instanceof TypeError) throw err;
}

/* =========================================================
   GENERIC WRAPPER
========================================================= */

/**
 * @param {string}   typePrefix
 * @param {(arg: any, ctx: { signal?: AbortSignal }) => Promise<any>} body
 * @param {{ code: string, message: string }} fallback
 */
function wrap(typePrefix, body, fallback) {
    return createAsyncThunk(
        typePrefix,
        async (arg, { rejectWithValue, signal }) => {
            try {
                return await body(arg, { signal });
            } catch (err) {
                rethrowIfFatal(err);
                return rejectWithValue(
                    toErrorPayload(err, fallback.code, fallback.message)
                );
            }
        }
    );
}

/* =========================================================
   LIST (single page)
========================================================= */

export const fetchCategories = wrap(
    "adminCategories/fetchList",
    async ({ query, options } = {}, { signal }) => {
        return categoryApi.list(query, {
            ...(options || {}),
            signal,
        });
    },
    {
        code: "ADMIN_CATEGORIES_LIST_FAILED",
        message: "Failed to load categories.",
    }
);

/* =========================================================
   LIST ALL (auto-paginated)
========================================================= */

export const fetchAllCategories = wrap(
    "adminCategories/fetchAll",
    async ({ query, options } = {}, { signal }) => {
        return categoryApi.listAll(query, {
            ...(options || {}),
            signal,
        });
    },
    {
        code: "ADMIN_CATEGORIES_LIST_ALL_FAILED",
        message: "Failed to load the full category list.",
    }
);

/* =========================================================
   GET ONE
========================================================= */

export const fetchCategory = wrap(
    "adminCategories/fetchOne",
    async (id, { signal }) => {
        return categoryApi.getOne(id, { signal });
    },
    {
        code: "ADMIN_CATEGORY_FETCH_FAILED",
        message: "Failed to load category.",
    }
);

/* =========================================================
   CREATE (JSON or FormData)
========================================================= */

export const createCategory = wrap(
    "adminCategories/create",
    async (payload) => {
        return categoryApi.create(payload);
    },
    {
        code: "ADMIN_CATEGORY_CREATE_FAILED",
        message: "Failed to create category.",
    }
);

/* =========================================================
   UPDATE (PATCH)
========================================================= */

export const updateCategory = wrap(
    "adminCategories/update",
    async ({ id, patch }) => {
        return categoryApi.update(id, patch);
    },
    {
        code: "ADMIN_CATEGORY_UPDATE_FAILED",
        message: "Failed to update category.",
    }
);

/* =========================================================
   REPLACE (PUT — backend alias of PATCH)
========================================================= */

export const replaceCategory = wrap(
    "adminCategories/replace",
    async ({ id, patch }) => {
        return categoryApi.replace(id, patch);
    },
    {
        code: "ADMIN_CATEGORY_REPLACE_FAILED",
        message: "Failed to replace category.",
    }
);

/* =========================================================
   REORDER (bulk)
   ---------------------------------------------------------
   Backend expects `{ order: [{ id, order }, …] }`.
========================================================= */

export const reorderCategories = wrap(
    "adminCategories/reorder",
    async (payload) => {
        return categoryApi.reorder(payload);
    },
    {
        code: "ADMIN_CATEGORY_REORDER_FAILED",
        message: "Failed to reorder categories.",
    }
);

/* =========================================================
   RESTORE
========================================================= */

export const restoreCategory = wrap(
    "adminCategories/restore",
    async (id) => {
        return categoryApi.restore(id);
    },
    {
        code: "ADMIN_CATEGORY_RESTORE_FAILED",
        message: "Failed to restore category.",
    }
);

/* =========================================================
   SOFT DELETE
   ---------------------------------------------------------
   🔴 round 2: return the FULL envelope from the API so
   `deleted_at` survives. The reducer's fallback to
   `action.meta.arg` still works when the response is
   empty.
========================================================= */

export const deleteCategory = createAsyncThunk(
    "adminCategories/delete",
    async (id, { rejectWithValue }) => {
        try {
            const response = await categoryApi.remove(id);
            /* Return the full body when it exists. The reducer
               prefers `data.deleted_id` / `data.deleted_at`
               over `id` / `Date.now()`. */
            return response ?? { id };
        } catch (err) {
            rethrowIfFatal(err);
            return rejectWithValue(
                toErrorPayload(
                    err,
                    "ADMIN_CATEGORY_DELETE_FAILED",
                    "Failed to delete category."
                )
            );
        }
    }
);

/* =========================================================
   🆕 HARD DELETE (super-admin only)
   ---------------------------------------------------------
   @param {{ id: string, reason?: string }} arg
========================================================= */

export const hardDeleteCategory = createAsyncThunk(
    "adminCategories/hardDelete",
    async ({ id, reason } = {}, { rejectWithValue }) => {
        try {
            const payload = reason ? { reason } : {};
            const response = await categoryApi.hardDelete(id, payload);
            return response ?? { id, reason: reason || null };
        } catch (err) {
            rethrowIfFatal(err);
            return rejectWithValue(
                toErrorPayload(
                    err,
                    "ADMIN_CATEGORY_HARD_DELETE_FAILED",
                    "Failed to permanently delete category."
                )
            );
        }
    }
);

/* =========================================================
   🆕 BULK RESTORE
   ---------------------------------------------------------
   @param {{ ids: string[] }} arg
   Returns `{ restored: string[], failed: [...], total: number }`.
========================================================= */

export const bulkRestoreCategories = wrap(
    "adminCategories/bulkRestore",
    async ({ ids } = {}) => {
        return categoryApi.bulkRestore({ ids });
    },
    {
        code: "ADMIN_CATEGORY_BULK_RESTORE_FAILED",
        message: "Failed to restore categories.",
    }
);

/* =========================================================
   🆕 LOCK / UNLOCK (admin + super_admin)
   ---------------------------------------------------------
   No request body. Pass `signal` through so a navigating
   page can cancel a still-in-flight status change.
========================================================= */

export const lockCategory = wrap(
    "adminCategories/lock",
    async (id, { signal }) => {
        return categoryApi.lock(id, { signal });
    },
    {
        code: "ADMIN_CATEGORY_LOCK_FAILED",
        message: "Failed to lock category.",
    }
);

export const unlockCategory = wrap(
    "adminCategories/unlock",
    async (id, { signal }) => {
        return categoryApi.unlock(id, { signal });
    },
    {
        code: "ADMIN_CATEGORY_UNLOCK_FAILED",
        message: "Failed to unlock category.",
    }
);

/* =========================================================
   🆕 ACTIVATE / DEACTIVATE (admin + super_admin)
   ---------------------------------------------------------
   `deactivateCategory` accepts an optional
   `{ cascade?: boolean }` — when `true` the response
   includes `affected` and `affected_count`.
========================================================= */

export const activateCategory = wrap(
    "adminCategories/activate",
    async (id, { signal }) => {
        return categoryApi.activate(id, { signal });
    },
    {
        code: "ADMIN_CATEGORY_ACTIVATE_FAILED",
        message: "Failed to activate category.",
    }
);

export const deactivateCategory = createAsyncThunk(
    "adminCategories/deactivate",
    async (arg, { rejectWithValue, signal }) => {
        try {
            const id = typeof arg === "string" ? arg : arg?.id;
            const cascade = Boolean(arg?.cascade);
            /* The client does not yet accept `?cascade=true` —
               this guardrail preserves the current API surface
               while still allowing future extension. */
            return await categoryApi.deactivate(id, { signal, cascade });
        } catch (err) {
            rethrowIfFatal(err);
            return rejectWithValue(
                toErrorPayload(
                    err,
                    "ADMIN_CATEGORY_DEACTIVATE_FAILED",
                    "Failed to deactivate category."
                )
            );
        }
    }
);

/* =========================================================
   🆕 STATS
   ---------------------------------------------------------
   Returns the counter object directly:
     { total, active, inactive, locked, deleted, at }
   Pairs with the `stats` slice state / `setStats` action.
========================================================= */

export const fetchCategoryStats = wrap(
    "adminCategories/fetchStats",
    async (_arg, { signal }) => {
        const response = await categoryApi.stats({ signal });
        /* Unwrap `{ data: {...} }` — the API client returns the
           full envelope. */
        return response?.data ?? response ?? null;
    },
    {
        code: "ADMIN_CATEGORY_STATS_FAILED",
        message: "Failed to load category stats.",
    }
);

/* =========================================================
   🆕 DELETED LISTING
   ---------------------------------------------------------
   Returns a normalised array. Pairs with the `deleted`
   slice state / `setDeleted` action.
========================================================= */

export const fetchDeletedCategories = wrap(
    "adminCategories/fetchDeleted",
    async (query, { signal }) => {
        return categoryApi.getDeletedCategories(query, { signal });
    },
    {
        code: "ADMIN_CATEGORIES_DELETED_FAILED",
        message: "Failed to load deleted categories.",
    }
);

/* =========================================================
   NAMED RE-EXPORT — convenience aggregator
   ---------------------------------------------------------
   Some call sites prefer `import * as categoryThunks from …`
   and dispatch by name; this object mirrors that pattern.
========================================================= */

const adminCategoryThunks = {
    fetchCategories,
    fetchAllCategories,
    fetchCategory,
    createCategory,
    updateCategory,
    replaceCategory,
    reorderCategories,
    restoreCategory,
    deleteCategory,
    hardDeleteCategory,
    bulkRestoreCategories,
    lockCategory,
    unlockCategory,
    activateCategory,
    deactivateCategory,
    fetchCategoryStats,
    fetchDeletedCategories,
};

export default adminCategoryThunks;