"use strict";

/* =========================================================
   SJR CROWNIA
   MODERATOR SELLER SLICE

   FILE:
   src/store/moderator/moderatorSellerSlice.js

   PURPOSE
   ---------------------------------------------------------
   Redux Toolkit slice for the moderator seller moderation
   surface. Wraps moderatorSellerApi.js.

   CONTRACT
   ---------------------------------------------------------
   • Normalized state: sellers stored by id, ordered ids
     kept in `ids` so list order is preserved.
   • Every thunk records the API's structured error shape
     (code, field, status, retryAfter) as a plain object.
   • Per-action loading flags so the UI can disable the
     exact button being pressed, not the whole page.
   • List response also carries pagination.

   ✅ FIXES IN THIS REVISION
   ---------------------------------------------------------
   • (already correct from previous revision) `slice` →
     `moderatorSellerSlice` in the actions block; safeJson
     hoisted above serializeError; deep clone in reset;
     mutation-loading cleanup; authoritative `ids` on list
     reload.
   • upsertModeratorSeller now bumps pagination.total when
     inserting a NEW id (previously only merged). Without
     this, websocket-pushed sellers left the counter stale.
   • removeModeratorSeller only decrements pagination.total
     when the id was actually present in `ids`. Previously
     a double-dispatch, or an id the client didn't have,
     could underflow the counter below zero.
   • Doc note on lastMutationSuccess.message: this is a
     client-generated fallback, not the backend's message.
     moderatorSellerApi strips the envelope ({ success,
     data:{seller}, message }) down to the seller before
     returning, so the server message is not available
     here. Callers that need it should extend the API to
     return { seller, message }.
   • Doc note on selectModeratorSellerById and
     selectModeratorSellersByIds: neither is memoized.
     Use makeSelectModeratorSellerRow for React rows.
========================================================= */

import { createSlice, createAsyncThunk, createSelector } from "@reduxjs/toolkit";

import moderatorSellerApi, {
  ModeratorSellerApiError,
} from "../../../api/moderator/moderatorSellerApi.js";

/* =========================================================
   CONSTANTS
========================================================= */

export const SELLER_STATUS = Object.freeze({
  PENDING: "pending",
  APPROVED: "approved",
  REJECTED: "rejected",
  SUSPENDED: "suspended",
  INACTIVE: "inactive",
});

const SLICE_NAME = "moderatorSeller";

const REASON_MAX_LENGTH = 500;

/* =========================================================
   HELPERS — declared FIRST so serializeError can use them
========================================================= */

const safeJson = (value) => {
  try {
    return JSON.parse(JSON.stringify(value));
  } catch {
    return null;
  }
};

const isPlainObject = (v) =>
  v !== null && typeof v === "object" && !Array.isArray(v);

const toIdString = (value) => {
  if (value === undefined || value === null) return null;
  const s = String(value).trim();
  return s || null;
};

const pickSellerId = (seller) => {
  if (!seller || typeof seller !== "object") return null;
  return toIdString(
    seller.id ??
      seller.sellerId ??
      seller.seller_id ??
      seller._id ??
      seller.uuid
  );
};

const normalizeReason = (reason) => {
  if (typeof reason !== "string") return "";
  return reason.trim().slice(0, REASON_MAX_LENGTH);
};

const mergeSeller = (existing, incoming) => {
  if (!existing) return incoming;
  if (!incoming) return existing;
  return { ...existing, ...incoming };
};

/* =========================================================
   ERROR SERIALIZATION
   ---------------------------------------------------------
   Redux state must be serializable — do not put the raw
   Error object or `response` body into state. Extract the
   primitives the UI needs.
========================================================= */

const serializeError = (err) => {
  if (!err) return null;

  const isApi = err instanceof ModeratorSellerApiError;

  return {
    name: err.name || "Error",
    message: err.message || "Request failed.",
    code: err.code || null,
    status: err.status ?? null,
    field: err.field || null,
    authError: err.authError === true,
    isTimeout: err.isTimeout === true,
    retryAfterSeconds:
      typeof err.retryAfterSeconds === "number"
        ? err.retryAfterSeconds
        : null,
    details: isApi && err.details ? safeJson(err.details) : null,
    errors:
      isApi && Array.isArray(err.errors)
        ? err.errors.map((e) => ({
            field: e?.field ?? null,
            message: e?.message ?? null,
            code: e?.code ?? null,
          }))
        : null,
  };
};

/* =========================================================
   THUNK ARG VALIDATION
   ---------------------------------------------------------
   Fail fast in the thunk itself when the caller passes
   garbage, so the UI gets a normal rejected action instead
   of an uncaught exception.
========================================================= */

const requireId = (id, field = "id") => {
  const s = toIdString(id);
  if (!s) {
    throw new ModeratorSellerApiError(`Seller ${field} is required.`, {
      code: "INVALID_ARGUMENT",
      field,
    });
  }
  return s;
};

/* =========================================================
   ASYNC THUNKS
========================================================= */

/* -----------------------------------------
   FETCH LIST
----------------------------------------- */
export const fetchModeratorSellers = createAsyncThunk(
  `${SLICE_NAME}/fetchList`,
  async (arg = {}, { signal, rejectWithValue }) => {
    try {
      const { sellers, pagination } = await moderatorSellerApi.listSellers(
        isPlainObject(arg) ? arg : {},
        { signal }
      );
      return { sellers, pagination, query: isPlainObject(arg) ? arg : {} };
    } catch (err) {
      return rejectWithValue(serializeError(err));
    }
  },
  {
    condition: (_arg, { getState }) => {
      const state = getState()?.[SLICE_NAME];
      return !state?.listLoading;
    },
  }
);

/* -----------------------------------------
   FETCH ONE
----------------------------------------- */
export const fetchModeratorSellerById = createAsyncThunk(
  `${SLICE_NAME}/fetchOne`,
  async (id, { signal, rejectWithValue }) => {
    try {
      const safeId = requireId(id);
      const seller = await moderatorSellerApi.getSeller(safeId, { signal });
      return { seller, requestedId: safeId };
    } catch (err) {
      return rejectWithValue(serializeError(err));
    }
  }
);

/* -----------------------------------------
   APPROVE
----------------------------------------- */
export const approveModeratorSeller = createAsyncThunk(
  `${SLICE_NAME}/approve`,
  async (id, { signal, rejectWithValue }) => {
    try {
      const safeId = requireId(id);
      const seller = await moderatorSellerApi.approveSeller(safeId, { signal });
      return { seller, requestedId: safeId, action: "approve" };
    } catch (err) {
      return rejectWithValue(serializeError(err));
    }
  }
);

/* -----------------------------------------
   REJECT
----------------------------------------- */
export const rejectModeratorSeller = createAsyncThunk(
  `${SLICE_NAME}/reject`,
  async (arg, { signal, rejectWithValue }) => {
    try {
      const payload = isPlainObject(arg) ? arg : { id: arg };
      const safeId = requireId(payload.id);
      const reason = normalizeReason(payload.reason);
      const seller = await moderatorSellerApi.rejectSeller(
        safeId,
        reason ? { reason } : {},
        { signal }
      );
      return { seller, requestedId: safeId, action: "reject", reason };
    } catch (err) {
      return rejectWithValue(serializeError(err));
    }
  }
);

/* -----------------------------------------
   SUSPEND
----------------------------------------- */
export const suspendModeratorSeller = createAsyncThunk(
  `${SLICE_NAME}/suspend`,
  async (arg, { signal, rejectWithValue }) => {
    try {
      const payload = isPlainObject(arg) ? arg : { id: arg };
      const safeId = requireId(payload.id);
      const reason = normalizeReason(payload.reason);
      const seller = await moderatorSellerApi.suspendSeller(
        safeId,
        reason ? { reason } : {},
        { signal }
      );
      return { seller, requestedId: safeId, action: "suspend", reason };
    } catch (err) {
      return rejectWithValue(serializeError(err));
    }
  }
);

/* -----------------------------------------
   REACTIVATE
----------------------------------------- */
export const reactivateModeratorSeller = createAsyncThunk(
  `${SLICE_NAME}/reactivate`,
  async (id, { signal, rejectWithValue }) => {
    try {
      const safeId = requireId(id);
      const seller = await moderatorSellerApi.reactivateSeller(safeId, {
        signal,
      });
      return { seller, requestedId: safeId, action: "reactivate" };
    } catch (err) {
      return rejectWithValue(serializeError(err));
    }
  }
);

/* =========================================================
   INITIAL STATE FACTORY
========================================================= */

const createInitialState = () => ({
  /* Normalized store */
  byId: {},
  ids: [],

  /* List metadata */
  listLoading: false,
  listLoaded: false,
  listError: null,
  lastQuery: null,
  pagination: {
    total: 0,
    page: 1,
    limit: 20,
    totalPages: 0,
  },

  /* Per-seller fetches */
  detailLoadingById: {},
  detailErrorById: {},

  /* Per-seller mutation flags, keyed by `${action}:${id}` */
  mutationLoadingByKey: {},

  /* Last error of any mutation (single slot for toast display) */
  lastMutationError: null,

  /*
   * lastMutationSuccess.message is a CLIENT-GENERATED
   * fallback. moderatorSellerApi strips the backend's
   * envelope ({ success, data:{seller}, message }) down to
   * the seller before returning, so the server's message is
   * not available here. Callers that need the exact server
   * text must extend the API to return { seller, message }.
   */
  lastMutationSuccess: null,

  /* Which seller/action the last successful mutation touched */
  lastActionAt: null,
});

const initialState = createInitialState();

/* =========================================================
   SLICE
========================================================= */

const moderatorSellerSlice = createSlice({
  name: SLICE_NAME,
  initialState,
  reducers: {
    clearModeratorSellerListError(state) {
      state.listError = null;
    },

    clearModeratorSellerDetailError(state, action) {
      const id = toIdString(action.payload);
      if (!id) return;
      delete state.detailErrorById[id];
    },

    clearModeratorSellerMutationFeedback(state) {
      state.lastMutationError = null;
      state.lastMutationSuccess = null;
    },

    /*
     * Manually upsert a seller (websocket, cross-slice).
     * Increments pagination.total ONLY when inserting a
     * NEW id — merging an existing id must not double-count.
     */
    upsertModeratorSeller(state, action) {
      const seller = action.payload;
      const id = pickSellerId(seller);
      if (!id) return;

      const existedBefore = Boolean(state.byId[id]);
      state.byId[id] = mergeSeller(state.byId[id], seller);

      if (!state.ids.includes(id)) {
        state.ids.unshift(id);
      }
      if (!existedBefore) {
        state.pagination.total = Math.max(0, state.pagination.total + 1);
      }
    },

    /*
     * Remove a seller from local state.
     * Decrements pagination.total ONLY when the id was
     * actually in `ids` — guards against double-dispatch
     * and against ids the client never held.
     */
    removeModeratorSeller(state, action) {
      const id = toIdString(action.payload);
      if (!id) return;

      const wasPresent = state.ids.includes(id);

      delete state.byId[id];
      delete state.detailLoadingById[id];
      delete state.detailErrorById[id];
      state.ids = state.ids.filter((x) => x !== id);

      for (const key of Object.keys(state.mutationLoadingByKey)) {
        if (key.endsWith(`:${id}`)) {
          delete state.mutationLoadingByKey[key];
        }
      }

      if (wasPresent) {
        state.pagination.total = Math.max(0, state.pagination.total - 1);
      }
    },

    resetModeratorSellerSlice() {
      return createInitialState();
    },
  },

  extraReducers: (builder) => {
    /* =========================================
       FETCH LIST
    ========================================= */

    builder.addCase(fetchModeratorSellers.pending, (state, action) => {
      state.listLoading = true;
      state.listError = null;
      state.lastQuery = isPlainObject(action.meta.arg) ? action.meta.arg : {};
    });

    builder.addCase(fetchModeratorSellers.fulfilled, (state, action) => {
      state.listLoading = false;
      state.listLoaded = true;
      state.listError = null;

      const { sellers, pagination, query } = action.payload;

      const nextById = {};
      const nextIds = [];
      for (const seller of sellers) {
        const id = pickSellerId(seller);
        if (!id) continue;
        nextById[id] = seller;
        nextIds.push(id);
      }
      state.byId = nextById;
      state.ids = nextIds;

      for (const key of Object.keys(state.mutationLoadingByKey)) {
        const id = key.slice(key.lastIndexOf(":") + 1);
        if (!nextById[id]) {
          delete state.mutationLoadingByKey[key];
        }
      }

      if (pagination && typeof pagination === "object") {
        state.pagination = {
          total: Number(pagination.total ?? sellers.length) || 0,
          page: Number(pagination.page ?? query?.page ?? 1) || 1,
          limit: Number(pagination.limit ?? query?.limit ?? 20) || 20,
          totalPages: Number(pagination.totalPages ?? 0) || 0,
        };
      } else {
        state.pagination = {
          total: sellers.length,
          page: Number(query?.page ?? 1) || 1,
          limit: Number(query?.limit ?? sellers.length) || sellers.length,
          totalPages: 1,
        };
      }
    });

    builder.addCase(fetchModeratorSellers.rejected, (state, action) => {
      state.listLoading = false;
      state.listError =
        action.payload ?? {
          message: action.error?.message || "Failed to load sellers.",
          code: action.error?.name || "FETCH_LIST_FAILED",
        };
    });

    /* =========================================
       FETCH ONE
    ========================================= */

    builder.addCase(fetchModeratorSellerById.pending, (state, action) => {
      const id = toIdString(action.meta.arg);
      if (!id) return;
      state.detailLoadingById[id] = true;
      delete state.detailErrorById[id];
    });

    builder.addCase(fetchModeratorSellerById.fulfilled, (state, action) => {
      const { seller, requestedId } = action.payload;
      const id = pickSellerId(seller) || requestedId;
      if (!id) return;

      state.detailLoadingById[id] = false;
      delete state.detailErrorById[id];

      state.byId[id] = mergeSeller(state.byId[id], seller);
      if (!state.ids.includes(id)) {
        state.ids.unshift(id);
      }
    });

    builder.addCase(fetchModeratorSellerById.rejected, (state, action) => {
      const id = toIdString(action.meta.arg);
      if (!id) return;
      state.detailLoadingById[id] = false;
      state.detailErrorById[id] =
        action.payload ?? {
          message: action.error?.message || "Failed to load seller.",
          code: action.error?.name || "FETCH_ONE_FAILED",
        };
    });

    /* =========================================
       GENERIC MUTATION LIFECYCLE
    ========================================= */

    const mutationThunks = [
      { thunk: approveModeratorSeller, key: "approve" },
      { thunk: rejectModeratorSeller, key: "reject" },
      { thunk: suspendModeratorSeller, key: "suspend" },
      { thunk: reactivateModeratorSeller, key: "reactivate" },
    ];

    for (const { thunk, key } of mutationThunks) {
      const type = thunk.typePrefix; // e.g. "moderatorSeller/approve"

      /* ---- pending ---- */
      builder.addCase(`${type}/pending`, (state, action) => {
        const id = toIdString(action.meta.arg?.id ?? action.meta.arg);
        if (!id) return;
        state.mutationLoadingByKey[`${key}:${id}`] = true;
        state.lastMutationError = null;
        state.lastMutationSuccess = null;
      });

      /* ---- fulfilled ---- */
      builder.addCase(`${type}/fulfilled`, (state, action) => {
        const { seller, requestedId } = action.payload;
        const id = pickSellerId(seller) || requestedId;
        if (!id) return;

        delete state.mutationLoadingByKey[`${key}:${id}`];

        state.byId[id] = mergeSeller(state.byId[id], seller);
        if (!state.ids.includes(id)) {
          state.ids.unshift(id);
        }

        state.lastMutationSuccess = {
          action: key,
          id,
          message: seller?.message || `Seller ${key}d successfully.`,
        };
        state.lastActionAt = Date.now();
      });

      /* ---- rejected ---- */
      builder.addCase(`${type}/rejected`, (state, action) => {
        const id = toIdString(action.meta.arg?.id ?? action.meta.arg);
        if (id) {
          delete state.mutationLoadingByKey[`${key}:${id}`];
        }
        state.lastMutationError = {
          action: key,
          id: id || null,
          error:
            action.payload ?? {
              message: action.error?.message || `Failed to ${key} seller.`,
              code: action.error?.name || `${key.toUpperCase()}_FAILED`,
            },
        };
      });
    }
  },
});

/* =========================================================
   ACTIONS
========================================================= */

export const {
  clearModeratorSellerListError,
  clearModeratorSellerDetailError,
  clearModeratorSellerMutationFeedback,
  upsertModeratorSeller,
  removeModeratorSeller,
  resetModeratorSellerSlice,
} = moderatorSellerSlice.actions;

/* =========================================================
   BASE SELECTORS
========================================================= */

const selectSlice = (state) => state?.[SLICE_NAME] ?? initialState;

export const selectModeratorSellerState = selectSlice;

/*
 * NOTE: selectModeratorSellerById is NOT memoized — it is
 * a plain lookup. Using it inside useSelector causes every
 * row to re-render on any slice change. Use
 * makeSelectModeratorSellerRow for per-row memoization.
 */
export const selectModeratorSellerById = (state, id) => {
  const sid = toIdString(id);
  if (!sid) return null;
  return selectSlice(state).byId[sid] || null;
};

export const selectModeratorSellerIds = (state) => selectSlice(state).ids;

export const selectModeratorSellerCount = (state) => selectSlice(state).ids.length;

export const selectModeratorSellerList = createSelector(
  [selectSlice],
  (sliceState) =>
    sliceState.ids.map((id) => sliceState.byId[id]).filter(Boolean)
);

/* Not memoized — see doc note above. */
export const selectModeratorSellersByIds = (state, ids) => {
  const sliceState = selectSlice(state);
  if (!Array.isArray(ids)) return [];
  return ids.map((id) => sliceState.byId[toIdString(id)]).filter(Boolean);
};

export const selectModeratorSellersByStatus = createSelector(
  [selectModeratorSellerList, (_state, status) => status],
  (sellers, status) => {
    if (!status) return sellers;
    const target = String(status).toLowerCase();
    return sellers.filter(
      (s) =>
        String(s?.status || s?.sellerStatus || "").toLowerCase() === target
    );
  }
);

export const selectPendingModeratorSellers = createSelector(
  [selectModeratorSellerList],
  (sellers) =>
    sellers.filter(
      (s) => String(s?.status || "").toLowerCase() === SELLER_STATUS.PENDING
    )
);

export const selectModeratorSellerListLoading = (state) =>
  selectSlice(state).listLoading;
export const selectModeratorSellerListLoaded = (state) =>
  selectSlice(state).listLoaded;
export const selectModeratorSellerListError = (state) =>
  selectSlice(state).listError;
export const selectModeratorSellerPagination = (state) =>
  selectSlice(state).pagination;
export const selectModeratorSellerLastQuery = (state) =>
  selectSlice(state).lastQuery;

export const selectModeratorSellerDetailLoading = (state, id) => {
  const sid = toIdString(id);
  if (!sid) return false;
  return Boolean(selectSlice(state).detailLoadingById[sid]);
};

export const selectModeratorSellerDetailError = (state, id) => {
  const sid = toIdString(id);
  if (!sid) return null;
  return selectSlice(state).detailErrorById[sid] || null;
};

export const selectModeratorSellerMutationLoading = (state, action, id) => {
  const sid = toIdString(id);
  if (!sid || !action) return false;
  return Boolean(selectSlice(state).mutationLoadingByKey[`${action}:${sid}`]);
};

export const selectModeratorSellerAnyMutationLoading = (state, id) => {
  const sid = toIdString(id);
  if (!sid) return false;
  const map = selectSlice(state).mutationLoadingByKey;
  for (const key of Object.keys(map)) {
    if (key.endsWith(`:${sid}`) && map[key]) return true;
  }
  return false;
};

export const selectAnyModeratorSellerMutationLoading = (state) => {
  const map = selectSlice(state).mutationLoadingByKey;
  for (const key of Object.keys(map)) {
    if (map[key]) return true;
  }
  return false;
};

export const selectModeratorSellerLastMutationError = (state) =>
  selectSlice(state).lastMutationError;
export const selectModeratorSellerLastMutationSuccess = (state) =>
  selectSlice(state).lastMutationSuccess;
export const selectModeratorSellerLastActionAt = (state) =>
  selectSlice(state).lastActionAt;

/* =========================================================
   CONVENIENCE: STABLE PER-SELLER VIEW OBJECT
   ---------------------------------------------------------
   Usage:
     const selectRow = useMemo(makeSelectModeratorSellerRow, []);
     const { seller, loading } = useSelector((s) => selectRow(s, id));
========================================================= */

export const makeSelectModeratorSellerRow = () =>
  createSelector(
    [
      (state, id) => selectModeratorSellerById(state, id),
      (state, id) => selectModeratorSellerMutationLoading(state, "approve", id),
      (state, id) => selectModeratorSellerMutationLoading(state, "reject", id),
      (state, id) =>
        selectModeratorSellerMutationLoading(state, "suspend", id),
      (state, id) =>
        selectModeratorSellerMutationLoading(state, "reactivate", id),
    ],
    (seller, approving, rejecting, suspending, reactivating) => ({
      seller,
      loading: {
        approving,
        rejecting,
        suspending,
        reactivating,
        any: approving || rejecting || suspending || reactivating,
      },
    })
  );

/* =========================================================
   EXPORTS
========================================================= */

export { SLICE_NAME, REASON_MAX_LENGTH, serializeError };

export default moderatorSellerSlice.reducer;