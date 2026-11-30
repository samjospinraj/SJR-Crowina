/**
 * ============================================================================
 * SJR CROWNIA — SUPER ADMIN CATEGORY SLICE
 * File: src/redux/slices/super_admin/superAdminCategorySlice.js
 * ----------------------------------------------------------------------------
 * Mirrors:
 *   src/api/super_admin/superAdminCategoryApi.js
 *   src/routes/super_admin/superAdminCategoryRoutes.js (round 10)
 *   src/middleware/super_admin/validateSuperAdminCategoryInput.js (round 6)
 *   src/controllers/super_admin/superAdminCategoryController.js (round 6)
 *
 * Store shape (top level):
 *   state.superAdminCategory = {
 *     byId:      { [id]: Category },
 *     allIds:    [id, ...],
 *     list: {
 *       ids: [id, ...],
 *       status: "idle" | "loading" | "succeeded" | "failed",
 *       error:  null | { code, message, status, details, requestId },
 *       requestId: null | string,
 *       previousStatus: null | string,
 *       total: 0,
 *       page: 1,
 *       limit: 20,
 *       totalPages: 0,
 *       hasMore: false,
 *       lastFetchedAt: null | number,
 *     },
 *     filters: { search, status, parentId, sortBy, sortOrder, includeDeleted },
 *     current: { id, status, error, requestId, previousStatus },
 *     mutations: { create|update|replace|remove|restore|unlock|activate|deactivate|hardDelete|reorder: {…} },
 *     error: null | {...},
 *     lastAction: null | string,
 *   }
 *
 * FIXES IN THIS REVISION
 * ----------------------------------------------------------------------------
 * • 🔴 FIX (response parsing): backend returns
 *       { success, code, data: { category } }
 *       { success, code, data: { items, total, page, limit } }
 *       { success, code, data: { deleted_id, deleted_by, deleted_at } }
 *   The old code did `normalizeCategory(data?.data ?? data)` which
 *   sees `{ category: {...} }` — an object with no top-level `id` —
 *   and returns `null`. `fetchCategoryById` / `createCategory` threw
 *   `INVALID_PAYLOAD`, `update` / `replace` fell back to
 *   `{ id, ...payload }` (losing server fields), and every action
 *   fell back to `{ id }`. New `extractCategory()` / `extractDeleteInfo()`
 *   helpers correctly unwrap every envelope shape.
 *
 * • 🔴 FIX (reorder 400): backend expects `{ order: [{ id, order }] }`.
 *   The thunk used to pass `payload` through unchanged, so a
 *   `[{ id, order }]` body was rejected with
 *   `Unexpected fields: 0, 1, …` (arrays serialise to index keys).
 *   The thunk now normalises any accepted input shape
 *   (array / `{ items }` / `{ order }` / `{ ids }`) into the
 *   backend's required shape before sending.
 *
 * • 🔴 FIX (status:"all" 400s): `initialCategoryFilters.status = "all"`
 *   was spread into params. Backend validator only accepts
 *   `"active"|"inactive"|"locked"|"deleted"`, so `"all"` → 400
 *   `CATEGORY_INVALID_QUERY`. New `sanitizeListParams()` strips
 *   `status:"all"`, `parentId:null`, `search:""`, out-of-range
 *   `limit`, invalid `sortBy` / `sortOrder` before the request is
 *   sent.
 *
 * • 🟠 FIX (`isDeleted` derivation): `normalizeCategory` now sets
 *   `isDeleted = true` when `deleted_at` / `deletedAt` is present
 *   (which is what the backend emits for soft-deleted rows when
 *   `includeDeleted=true`). `selectCategoriesTree` therefore
 *   correctly excludes soft-deleted nodes.
 *
 * • 🟠 FIX (restore): after `restoreCategory.fulfilled` the
 *   `isDeleted` flag is cleared and the id is re-added to
 *   `list.ids` / `list.total` when the current status filter
 *   would allow it. Previously the restored row stayed invisible
 *   until a full refetch.
 *
 * • 🟢 ADDED: `buildListParams(filters, pagination)` — exported
 *   helper for callers who want to hand-build the params object.
 * • 🟢 ADDED: `fetchCategoriesFromState()` thunk — the common case
 *   (read filters + pagination from state, then fetch).
 * • 🟢 ADDED: `selectListPage`, `selectListLimit`,
 *   `selectCurrentError`, `selectIsCurrentLoading`.
 * • 🟢 CHANGED: `initialCategoryFilters.parentId` semantics.
 *     `null` → no parent filter (previously meant root-only,
 *              which made search only cover root categories).
 *     `"root"` → root-only (sent to backend as `parentId=null`).
 *     uuid → children of that uuid.
 * • 🟢 CHANGED: usage docstring — corrected `hardDeleteCategory`
 *     example (`{ reason }` only, no `confirm`), added
 *     `fetchCategoriesFromState` / `buildListParams` examples,
 *     documented the `parentId` semantics.
 * ============================================================================
 */

import {
  createSlice,
  createAsyncThunk,
  createSelector,
} from "@reduxjs/toolkit";

import superAdminCategoryApi, {
  CategoryApiError,
} from "../../../api/super_admin/superAdminCategoryApi";

/* ============================================================================
 * CONSTANTS + HELPERS
 * ==========================================================================*/

export const SLICE_NAME = "superAdminCategory";
export const STORE_KEY = "superAdminCategory";

/** MUST match validateSuperAdminCategoryInput.LIMITS.list.limit.max */
const BACKEND_LIMIT_MAX = 200;
const BACKEND_LIMIT_MIN = 1;

/** MUST match ALLOWED_SORT_COLUMNS in the validator. */
const VALID_SORT_BY = Object.freeze([
  "order",
  "createdAt",
  "updatedAt",
  "name",
  "level",
]);

const VALID_SORT_ORDER = Object.freeze(["asc", "desc"]);

/** MUST match ALLOWED_CATEGORY_STATUS in the validator. */
const VALID_STATUS = Object.freeze(["active", "inactive", "locked", "deleted"]);

export const MUTATION_KEYS = Object.freeze([
  "create",
  "update",
  "replace",
  "remove",
  "restore",
  "unlock",
  "activate",
  "deactivate",
  "hardDelete",
  "reorder",
]);

export const LIST_STATUS = Object.freeze({
  IDLE: "idle",
  LOADING: "loading",
  SUCCEEDED: "succeeded",
  FAILED: "failed",
});

function makeMutationEntry() {
  return { status: LIST_STATUS.IDLE, error: null, requestId: null };
}

function makeInitialMutations() {
  const out = {};
  for (const key of MUTATION_KEYS) out[key] = makeMutationEntry();
  return out;
}

/* ----------------------------------------------------------------------------
 * Envelope unwrappers
 * --------------------------------------------------------------------------*/

/** Pull an array of items out of any backend envelope. */
function extractItems(res) {
  if (Array.isArray(res)) return res;
  if (!res || typeof res !== "object") return [];
  if (Array.isArray(res.data)) return res.data;
  if (Array.isArray(res.items)) return res.items;
  if (Array.isArray(res.results)) return res.results;
  if (Array.isArray(res.rows)) return res.rows;
  if (res.data && typeof res.data === "object") {
    if (Array.isArray(res.data.items)) return res.data.items;
    if (Array.isArray(res.data.results)) return res.data.results;
    if (Array.isArray(res.data.rows)) return res.data.rows;
    if (Array.isArray(res.data.docs)) return res.data.docs;
  }
  return [];
}

/** Pull a total count out of any backend envelope. */
function extractTotal(res, fallback = null) {
  if (!res || typeof res !== "object") return fallback;
  const candidates = [
    res.total,
    res.count,
    res.pagination && res.pagination.total,
    res.meta && res.meta.total,
    res.data && res.data.total,
    res.data && res.data.pagination && res.data.pagination.total,
    res.data && res.data.meta && res.data.meta.total,
  ];
  for (const c of candidates) {
    if (typeof c === "number" && Number.isFinite(c)) return c;
    if (typeof c === "string" && c.trim() !== "" && !Number.isNaN(Number(c))) {
      return Number(c);
    }
  }
  return fallback;
}

/** Extract an id from a raw category payload (handles `id` / `_id` / `categoryId`). */
function categoryIdOf(cat) {
  if (!cat || typeof cat !== "object") return null;
  return cat.id ?? cat._id ?? cat.categoryId ?? null;
}

/**
 * Return a category with a guaranteed `id` and a derived `isDeleted`
 * flag (from `deleted_at` / `deletedAt`).
 */
function normalizeCategory(raw) {
  if (!raw || typeof raw !== "object") return null;
  const id = categoryIdOf(raw);
  if (id === null || id === undefined) return null;
  const normalized = { ...raw, id };
  if (raw.deleted_at != null || raw.deletedAt != null) {
    normalized.isDeleted = true;
  }
  return normalized;
}

/**
 * Unwrap a category from any backend envelope:
 *   { success, code, data: { category } }  → category
 *   { success, code, data: category }      → category
 *   category                               → category
 */
function extractCategory(data) {
  if (!data || typeof data !== "object") return null;
  if (data.data && typeof data.data === "object") {
    if (data.data.category && typeof data.data.category === "object") {
      return normalizeCategory(data.data.category);
    }
    return normalizeCategory(data.data);
  }
  return normalizeCategory(data);
}

/**
 * Unwrap delete-style responses:
 *   { success, code, data: { deleted_id, deleted_by, deleted_at, reason } }
 */
function extractDeleteInfo(data) {
  if (!data || typeof data !== "object") return null;
  const d = data.data && typeof data.data === "object" ? data.data : data;
  if (!d || typeof d !== "object") return null;
  return {
    deleted_id: d.deleted_id ?? null,
    deleted_by: d.deleted_by ?? null,
    deleted_at: d.deleted_at ?? null,
    reason: d.reason ?? null,
  };
}

/** Convert a thrown error (axios or CategoryApiError) into a serialisable thunk error. */
function toThunkError(err) {
  if (err instanceof CategoryApiError) {
    return {
      code: err.code || "CATEGORY_API_ERROR",
      message: err.message || "Request failed.",
      status: err.status || 0,
      details: err.details || null,
      requestId: err.requestId || null,
    };
  }
  return {
    code: err?.code || "UNKNOWN_ERROR",
    message: err?.message || "Something went wrong.",
    status: err?.status || 0,
    details: err?.details || null,
    requestId: err?.requestId ?? null,
  };
}

/* ----------------------------------------------------------------------------
 * Param sanitisation / building
 * --------------------------------------------------------------------------*/

/**
 * Strip or normalise list params so the backend validator never
 * rejects them. Idempotent.
 *
 *   status: "all" / ""         → removed
 *   status: <one of 4 valid>   → kept
 *   parentId: null / undefined → removed
 *   parentId: "root"           → "null"  (backend root filter)
 *   parentId: uuid             → kept
 *   search: ""                 → removed
 *   limit: out of range        → clamped to [1, 200]
 *   page: out of range         → clamped to >= 1
 *   sortBy: invalid            → removed
 *   sortOrder: invalid         → removed
 */
function sanitizeListParams(params) {
  const out = { ...(params || {}) };

  /* status */
  if (out.status === "all" || out.status === "" || out.status === null) {
    delete out.status;
  } else if (typeof out.status === "string") {
    const s = out.status.trim().toLowerCase();
    if (VALID_STATUS.includes(s)) out.status = s;
    else delete out.status;
  } else {
    delete out.status;
  }

  /* parentId */
  if (out.parentId === null || out.parentId === undefined || out.parentId === "") {
    delete out.parentId;
  } else if (out.parentId === "root") {
    out.parentId = "null";
  } else if (typeof out.parentId === "string") {
    /* passthrough — backend validates UUID or literal "null" */
  } else {
    delete out.parentId;
  }

  /* search */
  if (out.search === undefined || out.search === null || out.search === "") {
    delete out.search;
  }

  /* page */
  if (out.page !== undefined && out.page !== null && out.page !== "") {
    const n = Number(out.page);
    if (Number.isFinite(n)) out.page = Math.max(1, Math.floor(n));
    else delete out.page;
  } else {
    delete out.page;
  }

  /* limit */
  if (out.limit !== undefined && out.limit !== null && out.limit !== "") {
    const n = Number(out.limit);
    if (Number.isFinite(n)) {
      out.limit = Math.max(
        BACKEND_LIMIT_MIN,
        Math.min(BACKEND_LIMIT_MAX, Math.floor(n))
      );
    } else {
      delete out.limit;
    }
  } else {
    delete out.limit;
  }

  /* sortBy */
  if (out.sortBy !== undefined && out.sortBy !== null && out.sortBy !== "") {
    const s = String(out.sortBy).trim();
    if (VALID_SORT_BY.includes(s)) out.sortBy = s;
    else delete out.sortBy;
  } else {
    delete out.sortBy;
  }

  /* sortOrder */
  if (out.sortOrder !== undefined && out.sortOrder !== null && out.sortOrder !== "") {
    const s = String(out.sortOrder).trim().toLowerCase();
    if (VALID_SORT_ORDER.includes(s)) out.sortOrder = s;
    else delete out.sortOrder;
  } else {
    delete out.sortOrder;
  }

  /* includeDeleted */
  if (out.includeDeleted !== undefined) {
    out.includeDeleted = Boolean(out.includeDeleted);
  }

  return out;
}

/**
 * Build a backend-safe params object from the slice's filters
 * object and optional pagination overrides.
 *
 *   buildListParams({ status: "all", parentId: null }, { page: 2, limit: 20 })
 *     → { page: 2, limit: 20 }
 *
 *   buildListParams({ status: "active", parentId: "root" }, { page: 1 })
 *     → { page: 1, status: "active", parentId: "null" }
 */
export function buildListParams(filters, pagination = {}) {
  const f = filters || {};
  const p = pagination || {};
  const params = {};

  if (p.page !== undefined) params.page = p.page;
  if (p.limit !== undefined) params.limit = p.limit;

  if (f.search) params.search = f.search;
  if (f.status && f.status !== "all") params.status = f.status;
  if (f.parentId !== null && f.parentId !== undefined) {
    params.parentId = f.parentId === "root" ? "null" : f.parentId;
  }
  if (f.sortBy) params.sortBy = f.sortBy;
  if (f.sortOrder) params.sortOrder = f.sortOrder;
  if (f.includeDeleted) params.includeDeleted = true;

  return sanitizeListParams(params);
}

/* ----------------------------------------------------------------------------
 * Reorder input normalisation
 * --------------------------------------------------------------------------*/

/** Flatten any supported reorder input into `[{ id, order }]`. */
function extractReorderItems(payload) {
  if (Array.isArray(payload)) return payload;
  if (!payload || typeof payload !== "object") return [];
  if (Array.isArray(payload.items)) return payload.items;
  if (Array.isArray(payload.order)) {
    return payload.order.map((it, i) =>
      typeof it === "string" || typeof it === "number"
        ? { id: it, order: i }
        : it
    );
  }
  if (Array.isArray(payload.ids)) {
    return payload.ids.map((id, i) => ({ id, order: i }));
  }
  return [];
}

function normalizeReorderItem(it, index) {
  if (typeof it === "string" || typeof it === "number") {
    return { id: it, order: index };
  }
  if (it && typeof it === "object") {
    const id = it.id ?? it.categoryId ?? null;
    if (id === null || id === undefined) return null;
    return { id, order: typeof it.order === "number" ? it.order : index };
  }
  return null;
}

function normalizeReorderItems(payload) {
  return extractReorderItems(payload)
    .map((it, i) => normalizeReorderItem(it, i))
    .filter(Boolean);
}

function sortIdsByOrder(ids, byId) {
  return [...ids].sort((a, b) => {
    const oa = byId[a]?.order ?? Number.MAX_SAFE_INTEGER;
    const ob = byId[b]?.order ?? Number.MAX_SAFE_INTEGER;
    return oa - ob;
  });
}

/* ============================================================================
 * INITIAL STATE
 * ==========================================================================*/

/**
 * parentId semantics:
 *   null      → no parent filter (all categories)
 *   "root"    → root-only (backend receives parentId=null)
 *   <uuid>    → children of that parent
 */
export const initialCategoryFilters = Object.freeze({
  search: "",
  status: "all", // "all" | "active" | "inactive" | "locked" | "deleted"
  parentId: null,
  sortBy: "order",
  sortOrder: "asc",
  includeDeleted: false,
});

export const initialState = {
  byId: {},
  allIds: [],

  list: {
    ids: [],
    status: LIST_STATUS.IDLE,
    error: null,
    requestId: null,
    previousStatus: null,
    total: 0,
    page: 1,
    limit: 20,
    totalPages: 0,
    hasMore: false,
    lastFetchedAt: null,
  },

  filters: { ...initialCategoryFilters },

  current: {
    id: null,
    status: LIST_STATUS.IDLE,
    error: null,
    requestId: null,
    previousStatus: null,
  },

  mutations: makeInitialMutations(),

  error: null,
  lastAction: null,
};

/* ============================================================================
 * THUNKS
 * ==========================================================================*/

/* -------------------- list -------------------------------------------------*/
/**
 * fetchCategories(args)
 *   args.params  – backend-shaped params (page, limit, status, search, …)
 *                  `status:"all"`, `parentId:null`, `search:""` are stripped
 *                  automatically; `limit` is clamped to [1, 200].
 *   args.signal  – optional AbortSignal (in addition to `.abort()` on the thunk)
 *
 * Stale responses are dropped: only the latest requestId's
 * fulfilled/rejected action is applied to state.
 */
export const fetchCategories = createAsyncThunk(
  `${SLICE_NAME}/fetchCategories`,
  async (args = {}, { signal, rejectWithValue }) => {
    const rawParams = args.params || args || {};
    const params = sanitizeListParams(rawParams);
    const effectiveSignal = args.signal || signal;
    try {
      const data = await superAdminCategoryApi.list(params, {
        signal: effectiveSignal,
      });
      const items = extractItems(data).map(normalizeCategory).filter(Boolean);
      const total = extractTotal(data, items.length);
      const page = Number(params.page) || 1;
      const limit = Number(params.limit) || null;
      return { items, total, page, limit };
    } catch (err) {
      if (err?.code === "REQUEST_CANCELLED") {
        return rejectWithValue({
          aborted: true,
          code: "REQUEST_CANCELLED",
          message: "Request was cancelled.",
        });
      }
      return rejectWithValue(toThunkError(err));
    }
  }
);

/**
 * fetchCategoriesFromState()
 * Convenience thunk — reads `filters` + `list.{page,limit}` from state
 * and dispatches `fetchCategories` with the correct params.
 *
 *   dispatch(fetchCategoriesFromState());
 */
export const fetchCategoriesFromState = () => (dispatch, getState) => {
  const state = getState()[STORE_KEY] || initialState;
  const params = buildListParams(state.filters, {
    page: state.list.page,
    limit: state.list.limit,
  });
  return dispatch(fetchCategories({ params }));
};

/* -------------------- get one ---------------------------------------------*/
export const fetchCategoryById = createAsyncThunk(
  `${SLICE_NAME}/fetchCategoryById`,
  async (id, { rejectWithValue }) => {
    try {
      const data = await superAdminCategoryApi.getById(id);
      const cat = extractCategory(data);
      if (!cat) {
        throw new CategoryApiError("Invalid category payload.", {
          code: "INVALID_PAYLOAD",
        });
      }
      return cat;
    } catch (err) {
      return rejectWithValue(toThunkError(err));
    }
  }
);

/* -------------------- create ----------------------------------------------*/
export const createCategory = createAsyncThunk(
  `${SLICE_NAME}/createCategory`,
  async (payload, { rejectWithValue }) => {
    try {
      const data = await superAdminCategoryApi.create(payload);
      const cat = extractCategory(data);
      if (!cat) {
        throw new CategoryApiError("Invalid category payload.", {
          code: "INVALID_PAYLOAD",
        });
      }
      return cat;
    } catch (err) {
      return rejectWithValue(toThunkError(err));
    }
  }
);

/* -------------------- update (PATCH) --------------------------------------*/
export const updateCategory = createAsyncThunk(
  `${SLICE_NAME}/updateCategory`,
  async ({ id, payload }, { rejectWithValue }) => {
    try {
      const data = await superAdminCategoryApi.update(id, payload);
      const cat = extractCategory(data) ?? { id, ...payload };
      return cat;
    } catch (err) {
      return rejectWithValue({ id, ...toThunkError(err) });
    }
  }
);

/* -------------------- replace (PUT) ---------------------------------------*/
export const replaceCategory = createAsyncThunk(
  `${SLICE_NAME}/replaceCategory`,
  async ({ id, payload }, { rejectWithValue }) => {
    try {
      const data = await superAdminCategoryApi.replace(id, payload);
      const cat = extractCategory(data) ?? { id, ...payload };
      return cat;
    } catch (err) {
      return rejectWithValue({ id, ...toThunkError(err) });
    }
  }
);

/* -------------------- soft delete -----------------------------------------*/
export const removeCategory = createAsyncThunk(
  `${SLICE_NAME}/removeCategory`,
  async (id, { rejectWithValue }) => {
    try {
      const data = await superAdminCategoryApi.remove(id);
      const serverData = extractDeleteInfo(data);
      return { id, serverData };
    } catch (err) {
      return rejectWithValue({ id, ...toThunkError(err) });
    }
  }
);

/* -------------------- admin actions ---------------------------------------*/
function makeActionThunk(name, apiFn) {
  return createAsyncThunk(
    `${SLICE_NAME}/${name}`,
    async (id, { rejectWithValue }) => {
      try {
        const data = await apiFn(id);
        const cat = extractCategory(data) ?? { id };
        return cat;
      } catch (err) {
        return rejectWithValue({ id, ...toThunkError(err) });
      }
    }
  );
}

export const restoreCategory = makeActionThunk(
  "restoreCategory",
  superAdminCategoryApi.restore
);
export const unlockCategory = makeActionThunk(
  "unlockCategory",
  superAdminCategoryApi.unlock
);
export const activateCategory = makeActionThunk(
  "activateCategory",
  superAdminCategoryApi.activate
);
export const deactivateCategory = makeActionThunk(
  "deactivateCategory",
  superAdminCategoryApi.deactivate
);

/* -------------------- hard delete -----------------------------------------*/
/**
 * hardDeleteCategory({ id, payload })
 *   payload MUST contain `reason` (backend validateHardDeleteBody
 *   rejects any other field). Do NOT send `confirm` — it will 400.
 */
export const hardDeleteCategory = createAsyncThunk(
  `${SLICE_NAME}/hardDeleteCategory`,
  async ({ id, payload }, { rejectWithValue }) => {
    try {
      const data = await superAdminCategoryApi.hardDelete(id, payload);
      const serverData = extractDeleteInfo(data);
      return { id, serverData };
    } catch (err) {
      return rejectWithValue({ id, ...toThunkError(err) });
    }
  }
);

/* -------------------- reorder ---------------------------------------------*/
/**
 * reorderCategories({ payload, previous })
 *   payload   – array / { items } / { order } / { ids } — normalised
 *               to backend `{ order: [{ id, order }] }` before send
 *   previous  – { [id]: order } snapshot used to roll back on failure
 *
 * Prefer `reorderCategoriesWithRollback(payload)` so `previous` is
 * captured automatically.
 */
export const reorderCategories = createAsyncThunk(
  `${SLICE_NAME}/reorderCategories`,
  async (args, { rejectWithValue }) => {
    const rawPayload = args && args.payload !== undefined ? args.payload : args;
    const previous = (args && args.previous) || null;

    /* Normalise to [{ id, order }] */
    const items = normalizeReorderItems(rawPayload);

    if (items.length === 0) {
      return rejectWithValue({
        code: "CATEGORY_INVALID_REORDER",
        message: "No valid reorder items provided.",
        status: 400,
        details: null,
        requestId: null,
        previous,
      });
    }

    try {
      /* Backend expects `{ order: [{ id, order }] }`. */
      const data = await superAdminCategoryApi.reorder({ order: items });
      return { serverData: data?.data ?? data ?? null, items };
    } catch (err) {
      return rejectWithValue({ previous, ...toThunkError(err) });
    }
  }
);

/**
 * Thunk helper that snapshots the current order before dispatching.
 */
export const reorderCategoriesWithRollback =
  (payload) => (dispatch, getState) => {
    const state = getState()[STORE_KEY];
    const items = normalizeReorderItems(payload);

    const previous = {};
    for (const item of items) {
      const current = state.byId[item.id];
      if (current) previous[item.id] = current.order;
    }
    return dispatch(reorderCategories({ payload: items, previous }));
  };

/* ============================================================================
 * SLICE
 * ==========================================================================*/

const superAdminCategorySlice = createSlice({
  name: SLICE_NAME,
  initialState,

  reducers: {
    /* ------------------------- filters / pagination ---------------------- */
    setFilters(state, action) {
      state.filters = { ...state.filters, ...(action.payload || {}) };
      state.list.page = 1;
      state.lastAction = "setFilters";
    },
    resetFilters(state) {
      state.filters = { ...initialCategoryFilters };
      state.list.page = 1;
      state.lastAction = "resetFilters";
    },
    setPage(state, action) {
      const next = Math.max(1, Number(action.payload) || 1);
      state.list.page = next;
      state.lastAction = "setPage";
    },
    setLimit(state, action) {
      const n = Number(action.payload) || 20;
      state.list.limit = Math.max(
        BACKEND_LIMIT_MIN,
        Math.min(BACKEND_LIMIT_MAX, Math.floor(n))
      );
      state.list.page = 1;
      state.lastAction = "setLimit";
    },

    /* ------------------------- current item ----------------------------- */
    clearCurrent(state) {
      state.current = {
        id: null,
        status: LIST_STATUS.IDLE,
        error: null,
        requestId: null,
        previousStatus: null,
      };
      state.lastAction = "clearCurrent";
    },

    /* ------------------------- list reset -------------------------------- */
    clearList(state) {
      state.list.ids = [];
      state.list.total = 0;
      state.list.totalPages = 0;
      state.list.hasMore = false;
      state.list.status = LIST_STATUS.IDLE;
      state.list.error = null;
      state.list.requestId = null;
      state.list.previousStatus = null;
      state.list.lastFetchedAt = null;
      state.lastAction = "clearList";
    },

    /* ------------------------- manual upsert (websocket) ----------------- */
    upsertCategory(state, action) {
      const cat = normalizeCategory(action.payload);
      if (!cat) return;
      state.byId[cat.id] = { ...(state.byId[cat.id] || {}), ...cat };
      if (!state.allIds.includes(cat.id)) state.allIds.push(cat.id);
      if (!state.list.ids.includes(cat.id)) state.list.ids.push(cat.id);
      state.lastAction = "upsertCategory";
    },

    /* ------------------------- error handling ---------------------------- */
    clearError(state, action) {
      const key = action.payload;
      if (!key) {
        state.error = null;
        state.list.error = null;
        state.current.error = null;
        for (const k of MUTATION_KEYS) state.mutations[k].error = null;
      } else if (key === "list") {
        state.list.error = null;
      } else if (key === "current") {
        state.current.error = null;
      } else if (state.mutations[key]) {
        state.mutations[key].error = null;
      }
      state.lastAction = "clearError";
    },

    /* ------------------------- full reset -------------------------------- */
    resetState() {
      return {
        ...initialState,
        byId: {},
        allIds: [],
        list: { ...initialState.list, ids: [] },
        filters: { ...initialCategoryFilters },
        current: { ...initialState.current },
        mutations: makeInitialMutations(),
        lastAction: "resetState",
      };
    },
  },

  /* ========================================================================
   * EXTRA REDUCERS
   * ======================================================================*/
  extraReducers: (builder) => {
    /* ---------------------------- LIST --------------------------------- */
    builder
      .addCase(fetchCategories.pending, (state, action) => {
        state.list.previousStatus = state.list.status;
        state.list.status = LIST_STATUS.LOADING;
        state.list.error = null;
        state.list.requestId = action.meta.requestId;
        state.lastAction = "fetchCategories/pending";
      })
      .addCase(fetchCategories.fulfilled, (state, action) => {
        if (state.list.requestId !== action.meta.requestId) return; // stale
        const { items, total, page, limit } = action.payload;

        for (const cat of items) {
          state.byId[cat.id] = { ...(state.byId[cat.id] || {}), ...cat };
          if (!state.allIds.includes(cat.id)) state.allIds.push(cat.id);
        }

        state.list.ids = items.map((c) => c.id);
        state.list.total = total;
        state.list.page = page;
        state.list.limit = limit ?? state.list.limit;
        state.list.totalPages = limit ? Math.max(1, Math.ceil(total / limit)) : 0;
        state.list.hasMore = limit ? page * limit < total : false;
        state.list.status = LIST_STATUS.SUCCEEDED;
        state.list.error = null;
        state.list.previousStatus = null;
        state.list.lastFetchedAt = Date.now();
        state.list.requestId = null;
        state.lastAction = "fetchCategories/fulfilled";
      })
      .addCase(fetchCategories.rejected, (state, action) => {
        if (state.list.requestId !== action.meta.requestId) return; // stale

        if (action.payload && action.payload.aborted) {
          state.list.status = state.list.previousStatus || LIST_STATUS.IDLE;
          state.list.previousStatus = null;
          state.list.requestId = null;
          state.lastAction = "fetchCategories/aborted";
          return;
        }

        state.list.status = LIST_STATUS.FAILED;
        state.list.error =
          action.payload || {
            code: "LIST_FETCH_FAILED",
            message: "Failed to load categories.",
          };
        state.list.previousStatus = null;
        state.list.requestId = null;
        state.lastAction = "fetchCategories/rejected";
      });

    /* ---------------------------- CURRENT ------------------------------ */
    builder
      .addCase(fetchCategoryById.pending, (state, action) => {
        state.current.previousStatus = state.current.status;
        state.current.id = action.meta.arg;
        state.current.status = LIST_STATUS.LOADING;
        state.current.error = null;
        state.current.requestId = action.meta.requestId;
        state.lastAction = "fetchCategoryById/pending";
      })
      .addCase(fetchCategoryById.fulfilled, (state, action) => {
        if (state.current.requestId !== action.meta.requestId) return; // stale
        const cat = action.payload;
        state.byId[cat.id] = { ...(state.byId[cat.id] || {}), ...cat };
        if (!state.allIds.includes(cat.id)) state.allIds.push(cat.id);
        state.current.id = cat.id;
        state.current.status = LIST_STATUS.SUCCEEDED;
        state.current.error = null;
        state.current.previousStatus = null;
        state.current.requestId = null;
        state.lastAction = "fetchCategoryById/fulfilled";
      })
      .addCase(fetchCategoryById.rejected, (state, action) => {
        if (state.current.requestId !== action.meta.requestId) return; // stale
        state.current.status = LIST_STATUS.FAILED;
        state.current.error =
          action.payload || {
            code: "CATEGORY_FETCH_FAILED",
            message: "Failed to load category.",
          };
        state.current.previousStatus = null;
        state.current.requestId = null;
        state.lastAction = "fetchCategoryById/rejected";
      });

    /* ---------------------------- CREATE ------------------------------- */
    builder
      .addCase(createCategory.pending, (state, action) => {
        state.mutations.create.status = LIST_STATUS.LOADING;
        state.mutations.create.error = null;
        state.mutations.create.requestId = action.meta.requestId;
        state.lastAction = "createCategory/pending";
      })
      .addCase(createCategory.fulfilled, (state, action) => {
        state.mutations.create.status = LIST_STATUS.SUCCEEDED;
        state.mutations.create.requestId = null;

        const cat = action.payload;
        state.byId[cat.id] = { ...(state.byId[cat.id] || {}), ...cat };
        if (!state.allIds.includes(cat.id)) state.allIds.push(cat.id);

        /* Prepend only when the current view's filters would not
           filter the new category out. */
        const f = state.filters;
        const cannotVerify =
          Boolean(f.search) ||
          (f.status && f.status !== "all") ||
          (f.parentId !== null && f.parentId !== undefined && f.parentId !== "root") ||
          f.includeDeleted;

        if (!cannotVerify && !state.list.ids.includes(cat.id)) {
          state.list.ids.unshift(cat.id);
          state.list.total += 1;
          state.list.lastFetchedAt = Date.now();
        }
        state.lastAction = "createCategory/fulfilled";
      })
      .addCase(createCategory.rejected, (state, action) => {
        state.mutations.create.status = LIST_STATUS.FAILED;
        state.mutations.create.error =
          action.payload || {
            code: "CATEGORY_CREATE_FAILED",
            message: "Failed to create category.",
          };
        state.mutations.create.requestId = null;
        state.lastAction = "createCategory/rejected";
      });

    /* ---------------------------- UPDATE ------------------------------- */
    builder
      .addCase(updateCategory.pending, (state, action) => {
        state.mutations.update.status = LIST_STATUS.LOADING;
        state.mutations.update.error = null;
        state.mutations.update.requestId = action.meta.requestId;
        state.lastAction = "updateCategory/pending";
      })
      .addCase(updateCategory.fulfilled, (state, action) => {
        state.mutations.update.status = LIST_STATUS.SUCCEEDED;
        state.mutations.update.requestId = null;

        const cat = action.payload;
        state.byId[cat.id] = { ...(state.byId[cat.id] || {}), ...cat };
        if (!state.allIds.includes(cat.id)) state.allIds.push(cat.id);
        state.lastAction = "updateCategory/fulfilled";
      })
      .addCase(updateCategory.rejected, (state, action) => {
        state.mutations.update.status = LIST_STATUS.FAILED;
        state.mutations.update.error =
          action.payload || {
            code: "CATEGORY_UPDATE_FAILED",
            message: "Failed to update category.",
          };
        state.mutations.update.requestId = null;
        state.lastAction = "updateCategory/rejected";
      });

    /* ---------------------------- REPLACE ------------------------------ */
    builder
      .addCase(replaceCategory.pending, (state, action) => {
        state.mutations.replace.status = LIST_STATUS.LOADING;
        state.mutations.replace.error = null;
        state.mutations.replace.requestId = action.meta.requestId;
        state.lastAction = "replaceCategory/pending";
      })
      .addCase(replaceCategory.fulfilled, (state, action) => {
        state.mutations.replace.status = LIST_STATUS.SUCCEEDED;
        state.mutations.replace.requestId = null;

        const cat = action.payload;
        state.byId[cat.id] = { ...(state.byId[cat.id] || {}), ...cat };
        if (!state.allIds.includes(cat.id)) state.allIds.push(cat.id);
        state.lastAction = "replaceCategory/fulfilled";
      })
      .addCase(replaceCategory.rejected, (state, action) => {
        state.mutations.replace.status = LIST_STATUS.FAILED;
        state.mutations.replace.error =
          action.payload || {
            code: "CATEGORY_REPLACE_FAILED",
            message: "Failed to replace category.",
          };
        state.mutations.replace.requestId = null;
        state.lastAction = "replaceCategory/rejected";
      });

    /* ---------------------------- REMOVE ------------------------------- */
    builder
      .addCase(removeCategory.pending, (state, action) => {
        state.mutations.remove.status = LIST_STATUS.LOADING;
        state.mutations.remove.error = null;
        state.mutations.remove.requestId = action.meta.requestId;
        state.lastAction = "removeCategory/pending";
      })
      .addCase(removeCategory.fulfilled, (state, action) => {
        state.mutations.remove.status = LIST_STATUS.SUCCEEDED;
        state.mutations.remove.requestId = null;

        const { id, serverData } = action.payload;
        state.list.ids = state.list.ids.filter((x) => x !== id);
        state.list.total = Math.max(0, state.list.total - 1);

        if (state.byId[id]) {
          state.byId[id] = { ...state.byId[id], isDeleted: true };
          if (serverData?.deleted_at) {
            state.byId[id].deleted_at = serverData.deleted_at;
          }
        }
        state.lastAction = "removeCategory/fulfilled";
      })
      .addCase(removeCategory.rejected, (state, action) => {
        state.mutations.remove.status = LIST_STATUS.FAILED;
        state.mutations.remove.error =
          action.payload || {
            code: "CATEGORY_REMOVE_FAILED",
            message: "Failed to remove category.",
          };
        state.mutations.remove.requestId = null;
        state.lastAction = "removeCategory/rejected";
      });

    /* ---------------------------- RESTORE ------------------------------ */
    builder
      .addCase(restoreCategory.pending, (state, action) => {
        state.mutations.restore.status = LIST_STATUS.LOADING;
        state.mutations.restore.error = null;
        state.mutations.restore.requestId = action.meta.requestId;
        state.lastAction = "restoreCategory/pending";
      })
      .addCase(restoreCategory.fulfilled, (state, action) => {
        state.mutations.restore.status = LIST_STATUS.SUCCEEDED;
        state.mutations.restore.requestId = null;

        const cat = action.payload;
        state.byId[cat.id] = { ...(state.byId[cat.id] || {}), ...cat };
        delete state.byId[cat.id].isDeleted;
        state.byId[cat.id].deleted_at = null;

        if (!state.allIds.includes(cat.id)) state.allIds.push(cat.id);

        /* Re-add to the visible list when the current status filter
           would allow active rows. */
        const statusFilter = state.filters.status;
        const visibleUnderStatus =
          !statusFilter ||
          statusFilter === "all" ||
          statusFilter === "active" ||
          statusFilter === "inactive";

        if (visibleUnderStatus && !state.list.ids.includes(cat.id)) {
          state.list.ids.push(cat.id);
          state.list.total += 1;
        }
        state.lastAction = "restoreCategory/fulfilled";
      })
      .addCase(restoreCategory.rejected, (state, action) => {
        state.mutations.restore.status = LIST_STATUS.FAILED;
        state.mutations.restore.error =
          action.payload || {
            code: "CATEGORY_RESTORE_FAILED",
            message: "Failed to restore category.",
          };
        state.mutations.restore.requestId = null;
        state.lastAction = "restoreCategory/rejected";
      });

    /* ---------------------------- UNLOCK ------------------------------- */
    builder
      .addCase(unlockCategory.pending, (state, action) => {
        state.mutations.unlock.status = LIST_STATUS.LOADING;
        state.mutations.unlock.error = null;
        state.mutations.unlock.requestId = action.meta.requestId;
        state.lastAction = "unlockCategory/pending";
      })
      .addCase(unlockCategory.fulfilled, (state, action) => {
        state.mutations.unlock.status = LIST_STATUS.SUCCEEDED;
        state.mutations.unlock.requestId = null;
        const cat = action.payload;
        state.byId[cat.id] = { ...(state.byId[cat.id] || {}), ...cat };
        state.lastAction = "unlockCategory/fulfilled";
      })
      .addCase(unlockCategory.rejected, (state, action) => {
        state.mutations.unlock.status = LIST_STATUS.FAILED;
        state.mutations.unlock.error =
          action.payload || {
            code: "CATEGORY_UNLOCK_FAILED",
            message: "Failed to unlock category.",
          };
        state.mutations.unlock.requestId = null;
        state.lastAction = "unlockCategory/rejected";
      });

    /* ---------------------------- ACTIVATE ----------------------------- */
    builder
      .addCase(activateCategory.pending, (state, action) => {
        state.mutations.activate.status = LIST_STATUS.LOADING;
        state.mutations.activate.error = null;
        state.mutations.activate.requestId = action.meta.requestId;
        state.lastAction = "activateCategory/pending";
      })
      .addCase(activateCategory.fulfilled, (state, action) => {
        state.mutations.activate.status = LIST_STATUS.SUCCEEDED;
        state.mutations.activate.requestId = null;
        const cat = action.payload;
        state.byId[cat.id] = { ...(state.byId[cat.id] || {}), ...cat };
        state.lastAction = "activateCategory/fulfilled";
      })
      .addCase(activateCategory.rejected, (state, action) => {
        state.mutations.activate.status = LIST_STATUS.FAILED;
        state.mutations.activate.error =
          action.payload || {
            code: "CATEGORY_ACTIVATE_FAILED",
            message: "Failed to activate category.",
          };
        state.mutations.activate.requestId = null;
        state.lastAction = "activateCategory/rejected";
      });

    /* ---------------------------- DEACTIVATE --------------------------- */
    builder
      .addCase(deactivateCategory.pending, (state, action) => {
        state.mutations.deactivate.status = LIST_STATUS.LOADING;
        state.mutations.deactivate.error = null;
        state.mutations.deactivate.requestId = action.meta.requestId;
        state.lastAction = "deactivateCategory/pending";
      })
      .addCase(deactivateCategory.fulfilled, (state, action) => {
        state.mutations.deactivate.status = LIST_STATUS.SUCCEEDED;
        state.mutations.deactivate.requestId = null;
        const cat = action.payload;
        state.byId[cat.id] = { ...(state.byId[cat.id] || {}), ...cat };
        state.lastAction = "deactivateCategory/fulfilled";
      })
      .addCase(deactivateCategory.rejected, (state, action) => {
        state.mutations.deactivate.status = LIST_STATUS.FAILED;
        state.mutations.deactivate.error =
          action.payload || {
            code: "CATEGORY_DEACTIVATE_FAILED",
            message: "Failed to deactivate category.",
          };
        state.mutations.deactivate.requestId = null;
        state.lastAction = "deactivateCategory/rejected";
      });

    /* ---------------------------- HARD-DELETE -------------------------- */
    builder
      .addCase(hardDeleteCategory.pending, (state, action) => {
        state.mutations.hardDelete.status = LIST_STATUS.LOADING;
        state.mutations.hardDelete.error = null;
        state.mutations.hardDelete.requestId = action.meta.requestId;
        state.lastAction = "hardDeleteCategory/pending";
      })
      .addCase(hardDeleteCategory.fulfilled, (state, action) => {
        state.mutations.hardDelete.status = LIST_STATUS.SUCCEEDED;
        state.mutations.hardDelete.requestId = null;

        const { id } = action.payload;
        state.list.ids = state.list.ids.filter((x) => x !== id);
        state.allIds = state.allIds.filter((x) => x !== id);
        delete state.byId[id];
        state.list.total = Math.max(0, state.list.total - 1);
        if (state.current.id === id) state.current.id = null;
        state.lastAction = "hardDeleteCategory/fulfilled";
      })
      .addCase(hardDeleteCategory.rejected, (state, action) => {
        state.mutations.hardDelete.status = LIST_STATUS.FAILED;
        state.mutations.hardDelete.error =
          action.payload || {
            code: "CATEGORY_HARD_DELETE_FAILED",
            message: "Failed to permanently delete category.",
          };
        state.mutations.hardDelete.requestId = null;
        state.lastAction = "hardDeleteCategory/rejected";
      });

    /* ---------------------------- REORDER ------------------------------ */
    builder
      .addCase(reorderCategories.pending, (state, action) => {
        state.mutations.reorder.status = LIST_STATUS.LOADING;
        state.mutations.reorder.error = null;
        state.mutations.reorder.requestId = action.meta.requestId;
        state.lastAction = "reorderCategories/pending";

        /* Optimistic update. */
        const arg = action.meta.arg;
        const raw = arg && arg.payload !== undefined ? arg.payload : arg;
        const items = normalizeReorderItems(raw);

        for (const item of items) {
          if (state.byId[item.id]) {
            state.byId[item.id] = {
              ...state.byId[item.id],
              order: item.order,
            };
          }
        }
        if (state.filters.sortBy === "order") {
          state.list.ids = sortIdsByOrder(state.list.ids, state.byId);
        }
      })
      .addCase(reorderCategories.fulfilled, (state, action) => {
        if (state.mutations.reorder.requestId !== action.meta.requestId) return; // stale
        state.mutations.reorder.status = LIST_STATUS.SUCCEEDED;
        state.mutations.reorder.requestId = null;
        state.lastAction = "reorderCategories/fulfilled";
      })
      .addCase(reorderCategories.rejected, (state, action) => {
        if (state.mutations.reorder.requestId !== action.meta.requestId) return; // stale
        state.mutations.reorder.status = LIST_STATUS.FAILED;
        state.mutations.reorder.error =
          action.payload || {
            code: "CATEGORY_REORDER_FAILED",
            message: "Failed to reorder categories.",
          };
        state.mutations.reorder.requestId = null;

        /* Rollback if a `previous` snapshot was provided. */
        const previous = action.payload && action.payload.previous;
        if (previous && typeof previous === "object") {
          for (const [id, order] of Object.entries(previous)) {
            if (state.byId[id]) {
              state.byId[id] = { ...state.byId[id], order };
            }
          }
          if (state.filters.sortBy === "order") {
            state.list.ids = sortIdsByOrder(state.list.ids, state.byId);
          }
        }
        state.lastAction = "reorderCategories/rejected";
      });
  },
});

/* ============================================================================
 * ACTIONS
 * ==========================================================================*/

export const {
  setFilters,
  resetFilters,
  setPage,
  setLimit,
  clearCurrent,
  clearList,
  upsertCategory,
  clearError,
  resetState,
} = superAdminCategorySlice.actions;

/* ============================================================================
 * SELECTORS
 * ==========================================================================*/

const selectSlice = (state) => state[STORE_KEY] || initialState;

export const selectById = (state) => selectSlice(state).byId;
export const selectAllIds = (state) => selectSlice(state).allIds;
export const selectListIds = (state) => selectSlice(state).list.ids;
export const selectFilters = (state) => selectSlice(state).filters;
export const selectListMeta = (state) => selectSlice(state).list;
export const selectListStatus = (state) => selectSlice(state).list.status;
export const selectListError = (state) => selectSlice(state).list.error;
export const selectListPage = (state) => selectSlice(state).list.page;
export const selectListLimit = (state) => selectSlice(state).list.limit;
export const selectCurrentState = (state) => selectSlice(state).current;
export const selectCurrentError = (state) => selectSlice(state).current.error;
export const selectMutationsState = (state) => selectSlice(state).mutations;

export const selectIsListLoading = (state) =>
  selectSlice(state).list.status === LIST_STATUS.LOADING;

export const selectIsCurrentLoading = (state) =>
  selectSlice(state).current.status === LIST_STATUS.LOADING;

export const selectHasMore = (state) => selectSlice(state).list.hasMore;

export const selectListTotal = (state) => selectSlice(state).list.total;

export const selectCategories = createSelector(
  [selectListIds, selectById],
  (ids, byId) => ids.map((id) => byId[id]).filter(Boolean)
);

export const selectAllCategoriesEverSeen = createSelector(
  [selectAllIds, selectById],
  (ids, byId) => ids.map((id) => byId[id]).filter(Boolean)
);

export const selectCategoryById = (state, id) =>
  id !== null && id !== undefined ? selectById(state)[id] || null : null;

export const selectCurrentCategory = createSelector(
  [selectCurrentState, selectById],
  (current, byId) =>
    current.id !== null && current.id !== undefined
      ? byId[current.id] || null
      : null
);

export const selectMutation = (key) => (state) =>
  selectMutationsState(state)[key] || makeMutationEntry();

export const selectIsAnyMutationLoading = (state) => {
  const m = selectMutationsState(state);
  return MUTATION_KEYS.some((k) => m[k] && m[k].status === LIST_STATUS.LOADING);
};

/**
 * Builds a nested tree from the current flat list.
 * Children are sorted by `order`. Soft-deleted nodes are excluded.
 */
export const selectCategoriesTree = createSelector(
  [selectCategories],
  (categories) => {
    const byParent = new Map();
    for (const cat of categories) {
      if (cat.isDeleted) continue;
      const pid = cat.parentId ?? null;
      if (!byParent.has(pid)) byParent.set(pid, []);
      byParent.get(pid).push(cat);
    }
    for (const arr of byParent.values()) {
      arr.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    }
    const build = (parentId) => {
      const children = byParent.get(parentId) || [];
      return children.map((c) => ({ ...c, children: build(c.id) }));
    };
    return build(null);
  }
);

/** Counts by status (best-effort, based on whatever the server returns). */
export const selectCategoryStats = createSelector(
  [selectAllCategoriesEverSeen],
  (categories) => {
    const stats = {
      total: 0,
      active: 0,
      inactive: 0,
      deleted: 0,
      locked: 0,
      root: 0,
      withChildren: 0,
    };
    const childParents = new Set();
    for (const cat of categories) {
      stats.total += 1;
      if (cat.isDeleted) stats.deleted += 1;
      else if (cat.status === "active" || cat.isActive === true) stats.active += 1;
      else if (cat.status === "inactive" || cat.isActive === false) stats.inactive += 1;

      if (cat.isLocked || cat.lockedUntil) stats.locked += 1;
      if (cat.parentId === null || cat.parentId === undefined) stats.root += 1;
      else childParents.add(cat.parentId);
    }
    stats.withChildren = childParents.size;
    return stats;
  }
);

/* ============================================================================
 * DEFAULT EXPORT + RE-EXPORTS
 * ==========================================================================*/

export const superAdminCategoryReducer = superAdminCategorySlice.reducer;
export const superAdminCategorySliceName = SLICE_NAME;
export { superAdminCategorySlice };
export default superAdminCategorySlice.reducer;

/* ============================================================================
 * USAGE
 * ----------------------------------------------------------------------------
 *
 *  // store.js
 *  import superAdminCategoryReducer from
 *    "./slices/super_admin/superAdminCategorySlice";
 *  const store = configureStore({
 *    reducer: { superAdminCategory: superAdminCategoryReducer },
 *  });
 *
 *  // Component — list with pagination
 *  const dispatch = useDispatch();
 *  const items = useSelector(selectCategories);
 *  const meta  = useSelector(selectListMeta);
 *  const tree  = useSelector(selectCategoriesTree);
 *  const filters = useSelector(selectFilters);
 *
 *  // Simplest — read filters + page from state:
 *  useEffect(() => {
 *    dispatch(fetchCategoriesFromState());
 *  }, [dispatch, filters, meta.page, meta.limit]);
 *
 *  // Or hand-build params with the exported helper:
 *  dispatch(fetchCategories({
 *    params: buildListParams(filters, { page: meta.page, limit: meta.limit }),
 *  }));
 *
 *  // Create
 *  await dispatch(createCategory({ name: "Watches", parentId: null })).unwrap();
 *
 *  // Update
 *  await dispatch(updateCategory({
 *    id: category.id,
 *    payload: { name: "Fine Watches" },
 *  })).unwrap();
 *
 *  // Soft delete
 *  await dispatch(removeCategory(category.id)).unwrap();
 *
 *  // Hard delete — `payload` MUST contain ONLY `reason`
 *  await dispatch(hardDeleteCategory({
 *    id: category.id,
 *    payload: { reason: "spam" },
 *  })).unwrap();
 *
 *  // Reorder (optimistic + rollback on failure)
 *  dispatch(reorderCategoriesWithRollback([
 *    { id: a.id, order: 1 },
 *    { id: b.id, order: 2 },
 *  ]));
 *
 *  // Filters — `parentId: "root"` = show only root categories
 *  dispatch(setFilters({ search: "wat", status: "active" }));
 *  dispatch(setFilters({ parentId: "root" }));     // drill up to roots
 *  dispatch(setFilters({ parentId: someId }));     // drill into children
 *  dispatch(resetFilters());
 *  dispatch(setPage(2));
 *
 *  // Cleanup
 *  dispatch(clearCurrent());
 *  dispatch(clearList());
 *  dispatch(resetState());
 * ==========================================================================*/